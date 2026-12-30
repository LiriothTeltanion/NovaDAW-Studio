#include "nova.h"
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cstdio>
#include <cstdlib>
#define STB_VORBIS_NO_PUSHDATA_API
#define STB_VORBIS_NO_STDIO
#include "stb_vorbis.c"
#undef L
#undef C
#undef R

namespace nova {

std::vector<std::string> split(const std::string& text, char by) {
  std::vector<std::string> out;
  size_t at = 0;
  for (;;) {
    const size_t next = text.find(by, at);
    out.push_back(text.substr(at, next == std::string::npos ? next : next - at));
    if (next == std::string::npos) return out;
    at = next + 1;
  }
}
/** Reads a number with a point whatever the language of the host is. */
double number(const std::string& text, double fallback) {
  const char* p = text.c_str();
  while (*p == ' ') p++;
  double sign = 1, v = 0;
  bool any = false;
  if (*p == '-') { sign = -1; p++; } else if (*p == '+') p++;
  while (*p >= '0' && *p <= '9') { v = v * 10 + (*p++ - '0'); any = true; }
  if (*p == '.') { p++; double k = 0.1; while (*p >= '0' && *p <= '9') { v += (*p++ - '0') * k; k *= 0.1; any = true; } }
  if (any && (*p == 'e' || *p == 'E')) {
    p++;
    int s = 1, e = 0;
    if (*p == '-') { s = -1; p++; } else if (*p == '+') p++;
    while (*p >= '0' && *p <= '9') e = e * 10 + (*p++ - '0');
    v *= std::pow(10.0, s * e);
  }
  return any ? sign * v : fallback;
}
std::wstring wide(const std::string& s) {
  const int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), int(s.size()), nullptr, 0);
  std::wstring out(n, 0);
  MultiByteToWideChar(CP_UTF8, 0, s.data(), int(s.size()), out.data(), n);
  return out;
}
std::string narrow(const std::wstring& s) {
  const int n = WideCharToMultiByte(CP_UTF8, 0, s.data(), int(s.size()), nullptr, 0, nullptr, nullptr);
  std::string out(n, 0);
  WideCharToMultiByte(CP_UTF8, 0, s.data(), int(s.size()), out.data(), n, nullptr, nullptr);
  return out;
}

static std::wstring folder;
void setResources(const std::wstring& path) { folder = path; }
std::wstring resources() {
  if (!folder.empty()) return folder;
  HMODULE self = nullptr;
  GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, reinterpret_cast<LPCWSTR>(&resources), &self);
  std::wstring path(4096, 0);
  path.resize(GetModuleFileNameW(self, path.data(), 4096));
  // …/Name.vst3/Contents/x86_64-win/Name.vst3
  for (int i = 0; i < 2; i++) path.resize(path.find_last_of(L"\\/"));
  return folder = path + L"\\Resources\\";
}

struct File {
  HANDLE h;
  explicit File(const std::wstring& path) : h(CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, FILE_FLAG_SEQUENTIAL_SCAN, nullptr)) {}
  ~File() { if (ok()) CloseHandle(h); }
  bool ok() const { return h != INVALID_HANDLE_VALUE; }
  uint64_t size() const { LARGE_INTEGER n{}; GetFileSizeEx(h, &n); return uint64_t(n.QuadPart); }
  bool read(uint64_t at, void* to, uint32_t n) const {
    OVERLAPPED o{};
    o.Offset = DWORD(at);
    o.OffsetHigh = DWORD(at >> 32);
    DWORD got = 0;
    return ReadFile(h, to, n, &got, &o) && got == n;
  }
};
std::string readText(const std::wstring& path) {
  File f(path);
  if (!f.ok()) return {};
  std::string out(size_t(f.size()), 0);
  if (!out.empty()) f.read(0, out.data(), uint32_t(out.size()));
  return out;
}

std::string Param::text(double v) const {
  if (!options.empty()) return options[size_t(clamp(std::round(v), 0, steps()))];
  char s[64];
  if (unit == "%") snprintf(s, sizeof s, "%d %%", int(std::lround(v * 100)));
  else if (unit == "Hz") v >= 1000 ? snprintf(s, sizeof s, "%.1f kHz", v / 1000) : snprintf(s, sizeof s, v < 20 ? "%.2f Hz" : "%.0f Hz", v);
  else if (unit == "s") v < 1 ? snprintf(s, sizeof s, "%.0f ms", v * 1000) : snprintf(s, sizeof s, "%.2f s", v);
  else if (unit == "pan") std::fabs(v) < 0.01 ? snprintf(s, sizeof s, "Centro") : snprintf(s, sizeof s, "%d %s", int(std::lround(std::fabs(v) * 100)), v < 0 ? "izq." : "der.");
  else if (unit == "dB") v <= lo + 0.01 && lo <= -50 ? snprintf(s, sizeof s, "Nada") : snprintf(s, sizeof s, "%+.1f dB", v);
  else if (unit == "n") snprintf(s, sizeof s, "%d", int(std::lround(v)));
  else if (unit == "st") snprintf(s, sizeof s, "%+.0f st", v);
  else snprintf(s, sizeof s, "%.2f%s%s", v, unit.empty() ? "" : " ", unit.c_str());
  return s;
}

void Engine::usePreset(int i) {
  if (i < 0 || i >= int(presets.size())) return;
  preset = i;
  for (size_t k = 0; k < params.size(); k++) if (params[k].group != "Fijo") put(int(k), params[k].def);
  for (auto& [k, v] : presets[i].set) put(k, v);
  setExtra(presets[i].extra);
  revision++;
}
std::string Engine::save() const {
  std::string out = "nova 1\n";
  const int i = preset.load();
  if (i >= 0 && i < int(presets.size())) out += "preset " + presets[i].id + "\n";
  char s[96];
  for (size_t k = 0; k < params.size(); k++) { snprintf(s, sizeof s, "%s=%.9g\n", params[k].id.c_str(), at(int(k))); for (char* c = s; *c; c++) if (*c == ',') *c = '.'; out += s; }
  out += "extra " + extra() + "\n";
  return out;
}
void Engine::load(const std::string& text) {
  if (text.compare(0, 5, "nova ") != 0) return;
  for (const auto& line : split(text, '\n')) {
    if (line.compare(0, 7, "preset ") == 0) {
      for (size_t i = 0; i < presets.size(); i++) if (presets[i].id == line.substr(7)) { preset = int(i); setExtra(presets[i].extra); }
    } else if (line.compare(0, 6, "extra ") == 0) setExtra(line.substr(6));
    else if (const size_t e = line.find('='); e != std::string::npos) {
      const int k = find(line.substr(0, e));
      if (k >= 0) put(k, clamp(number(line.substr(e + 1), params[k].def), params[k].options.empty() ? params[k].lo : 0, params[k].options.empty() ? params[k].hi : params[k].steps()));
    }
  }
  revision++;
}
/** One preset per line: id|name|family|tags|key=value;…|extra. Options are written with their name. */
void Engine::readPresets(const std::wstring& file) {
  for (const auto& line : split(readText(file), '\n')) {
    const auto f = split(line, '|');
    if (f.size() < 5 || f[0].empty()) continue;
    Preset p{f[0], f[1], f[2], f[3], f.size() > 5 ? f[5] : "", {}};
    for (const auto& pair : split(f[4], ';')) {
      const size_t e = pair.find('=');
      if (e == std::string::npos) continue;
      const int k = find(pair.substr(0, e));
      if (k < 0) continue;
      const std::string v = pair.substr(e + 1);
      if (params[k].options.empty()) p.set.emplace_back(k, clamp(number(v), params[k].lo, params[k].hi));
      else for (size_t o = 0; o < params[k].options.size(); o++) if (params[k].options[o] == v) p.set.emplace_back(k, double(o));
    }
    presets.push_back(std::move(p));
  }
}

// ---------- packs ----------

static void decode(const std::vector<uint8_t>& raw, Sound& s) {
  int error = 0;
  stb_vorbis* v = stb_vorbis_open_memory(raw.data(), int(raw.size()), &error, nullptr);
  if (!v) return;
  const stb_vorbis_info info = stb_vorbis_get_info(v);
  s.channels = std::min(2, info.channels);
  s.rate = info.sample_rate;
  s.frames = stb_vorbis_stream_length_in_samples(v);
  s.data.assign(size_t(s.frames + 4) * s.channels, 0); // four silent frames keep the interpolation inside
  size_t at = 0;
  while (at < s.frames) {
    const int got = stb_vorbis_get_samples_short_interleaved(v, s.channels, s.data.data() + at * s.channels, int((s.frames - at) * s.channels));
    if (got <= 0) break;
    at += size_t(got);
  }
  stb_vorbis_close(v);
}

std::unique_ptr<Pack> openPack(const std::wstring& path) {
  File file(path);
  char magic[12];
  if (!file.ok() || !file.read(0, magic, 12) || std::memcmp(magic, "NOVAPAK1", 8) != 0) return nullptr;
  uint32_t length;
  std::memcpy(&length, magic + 8, 4);
  if (length > file.size()) return nullptr;
  std::string text(length, 0);
  if (!file.read(12, text.data(), length)) return nullptr;
  auto pack = std::make_unique<Pack>();
  pack->path = path;
  for (const auto& line : split(text, '\n')) {
    const auto f = split(line, '|');
    if (f[0] == "pack" && f.size() > 4) { pack->id = f[1]; pack->name = f[2]; pack->desc = f[3]; pack->credit = f[4]; }
    else if (f[0] == "set" && f.size() > 2) pack->set[f[1]] = f[2];
    else if (f[0] == "group" && f.size() > 2) pack->groups.emplace_back(f[1], f[2]);
    else if (f[0] == "z" && f.size() > 14) {
      Zone z;
      z.group = f[1]; z.mic = int(number(f[2])); z.lo = int(number(f[3])); z.hi = int(number(f[4])); z.key = int(number(f[5]));
      z.v0 = number(f[6]); z.v1 = number(f[7]); z.take = int(number(f[8])); z.gain = number(f[9]); z.tune = number(f[10]);
      z.ls = number(f[11]); z.le = number(f[12]); z.at = uint64_t(number(f[13])) + 12 + length; z.size = uint64_t(number(f[14]));
      pack->zones.push_back(std::move(z));
    }
  }
  return pack;
}

void fillPack(Pack& pack, const std::function<bool()>& stop) {
  File file(pack.path);
  if (!file.ok()) return;
  std::atomic<size_t> next{0};
  const auto work = [&] {
    std::vector<uint8_t> raw;
    for (size_t i; (i = next++) < pack.zones.size();) {
      if (stop()) return;
      Zone& z = pack.zones[i];
      raw.resize(size_t(z.size));
      if (file.read(z.at, raw.data(), uint32_t(z.size))) decode(raw, z.sound);
      if (z.sound.frames) z.ready.store(true, std::memory_order_release);
      pack.done++;
    }
  };
  std::vector<std::thread> crew;
  const int count = int(clamp(std::thread::hardware_concurrency() / 2.0, 1, 6));
  for (int i = 0; i < count; i++) crew.emplace_back(work);
  for (auto& t : crew) t.join();
  if (!stop()) pack.ready = true;
}

void Loader::start(std::function<void(std::atomic<bool>&)> tick) {
  thread = std::thread([this, tick = std::move(tick)] {
    while (!quit) { tick(quit); Sleep(12); }
  });
}
void Loader::stop() {
  quit = true;
  if (thread.joinable()) thread.join();
}

}  // namespace nova
