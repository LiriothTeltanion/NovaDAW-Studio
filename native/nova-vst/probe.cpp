// Plays an instrument without a host: for the tests, to level the factory sounds and to hear them.
//   probe <resources> list
//   probe <resources> levels <rate>                      one line per preset: id, loudness, peak, processor time
//   probe <resources> play <preset> <rate> <out.f32> <seconds> <key,velocity,start,end>…
#include "nova.h"
#include <chrono>
#include <cstdio>
#include <windows.h>
using namespace nova;

struct Note { int key; double vel, start, end; };
struct Take { std::vector<double> l, r; double load = 0; };

/** A plucked string without amplifier, so that the effects have something to work on. */
static std::vector<double> guitar(double rate, size_t n) {
  std::vector<double> out(n, 0);
  const double notes[][3] = {{40, 0, 0.9}, {47, 0, 0.9}, {52, 0, 0.9}, {40, 1, 0.18}, {40, 1.25, 0.18}, {43, 1.5, 0.45}, {64, 2, 0.6}};
  Random noise(7);
  for (auto& x : notes) {
    const size_t period = size_t(rate / hertz(x[0])), from = size_t(x[1] * rate), to = std::min(n, from + size_t((x[2] + 0.1) * rate));
    std::vector<double> string(period);
    double soft = 0;
    for (double& s : string) { soft += (noise() * 2 - 1 - soft) * 0.55; s = soft; }
    for (size_t i = from, k = 0; i < to; i++, k = (k + 1) % period) { const double y = string[k]; string[k] = (y + string[(k + 1) % period]) * 0.4985; out[i] += y * 0.22 * (i > to - size_t(0.1 * rate) ? double(to - i) / (0.1 * rate) : 1); }
  }
  return out;
}

static Take play(Engine& e, double rate, double seconds, const std::vector<Note>& notes) {
  Take t;
  const size_t n = size_t(seconds * rate);
  t.l.assign(n, 0);
  t.r.assign(n, 0);
  std::vector<double> spare(size_t(BUSES) * 2 * 512);
  for (int i = 0; i < 3000 && !e.ready(); i++) Sleep(5);
  const std::vector<double> di = e.effect() ? guitar(rate, n) : std::vector<double>();
  const auto t0 = std::chrono::steady_clock::now();
  constexpr size_t BLOCK = 240;
  for (size_t at = 0; at < n; at += BLOCK) {
    const size_t m = std::min(BLOCK, n - at);
    for (const Note& x : notes) {
      const size_t on = size_t(x.start * rate), off = size_t(x.end * rate);
      if (off >= at && off < at + m) e.noteOff(x.key, -1);
      if (on >= at && on < at + m) e.noteOn(x.key, x.vel, -1);
    }
    double* out[BUSES * 2];
    for (int b = 0; b < BUSES * 2; b++) out[b] = spare.data() + size_t(b) * 512;
    if (e.effect()) for (size_t i = 0; i < m; i++) e.input[0][i] = e.input[1][i] = di[at + i];
    e.render(out, int(m));
    for (int b = 0; b < e.buses(); b++) for (size_t i = 0; i < m; i++) { t.l[at + i] += out[b * 2][i]; t.r[at + i] += out[b * 2 + 1][i]; }
  }
  t.load = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count() / seconds;
  return t;
}
/** Loudest 400 ms with the weighting that broadcasters use (K), in LUFS. */
static double loudness(const Take& t, double rate) {
  struct Two { double b0, b1, b2, a1, a2, z1 = 0, z2 = 0; double run(double x) { const double y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; return y; } };
  std::vector<double> power(t.l.size(), 0);
  for (const auto* ch : {&t.l, &t.r}) {
    const double K = std::tan(PI * 1681.97 / rate), Vh = std::pow(10, 3.99984 / 20), Vb = std::pow(Vh, 0.4996667), Q = 0.7071752, a0 = 1 + K / Q + K * K;
    Two shelf{(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0};
    const double k = std::tan(PI * 38.1355 / rate), q = 0.5003270, d = 1 + k / q + k * k;
    Two high{1, -2, 1, 2 * (k * k - 1) / d, (1 - k / q + k * k) / d};
    for (size_t i = 0; i < ch->size(); i++) { const double y = high.run(shelf.run((*ch)[i])); power[i] += y * y; }
  }
  const size_t w = size_t(rate * 0.4);
  double sum = 0, best = 0;
  for (size_t i = 0; i < power.size(); i++) { sum += power[i]; if (i >= w) sum -= power[i - w]; best = std::max(best, sum); }
  return -0.691 + 10 * std::log10(best / double(w) + 1e-12);
}

int wmain(int argc, wchar_t** argv) {
  if (argc < 3) return 1;
  std::wstring res = argv[1];
  if (res.back() != L'\\' && res.back() != L'/') res += L"/";
  setResources(res);
  auto e = makeEngine();
  const std::wstring what = argv[2];
  if (what == L"list") {
    printf("%s|%s|%d|%d\n", pluginName(), pluginKind(), int(e->params.size()), e->buses());
    for (auto& p : e->params) { printf("param|%s|%s|%s|%s|%g|%g|%g|", p.id.c_str(), p.name.c_str(), p.group.c_str(), p.unit.c_str(), p.lo, p.hi, p.def); for (auto& o : p.options) printf("%s,", o.c_str()); printf("\n"); }
    for (auto& p : e->presets) printf("preset|%s|%s|%s|%s\n", p.id.c_str(), p.name.c_str(), p.cat.c_str(), p.tags.c_str());
    return 0;
  }
  const double rate = _wtof(argv[what == L"levels" ? 3 : 4]);
  e->prepare(rate, 512);
  if (what == L"levels") {
    for (size_t i = 0; i < e->presets.size(); i++) {
      e->usePreset(int(i));
      e->reset();
      const bool low = e->presets[i].cat == "Bajos";
      const int root = low ? 33 : 57;
      std::vector<Note> notes = low ? std::vector<Note>{{33, 0.8, 0, 0.9}, {40, 0.8, 1, 1.9}} : std::vector<Note>{{root, 0.8, 0, 1.8}, {root + 7, 0.8, 0, 1.8}, {root + 12, 0.8, 0, 1.8}, {root + 15, 0.8, 0, 1.8}};
      if (std::string(pluginKind()).find("Drum") != std::string::npos) { // two bars of a plain beat
        notes = {{49, 0.8, 0, 0.1}, {45, 0.8, 1.75, 1.8}};
        for (int k = 0; k < 8; k++) { notes.push_back({42, k % 2 ? 0.55 : 0.75, k * 0.25, k * 0.25 + 0.05}); if (k % 2 == 0) notes.push_back({k % 4 ? 38 : 36, 0.85, k * 0.25, k * 0.25 + 0.05}); }
      }
      const Take t = play(*e, rate, 2.6, notes);
      double peak = 0, dc = 0;
      bool bad = false;
      for (const auto* ch : {&t.l, &t.r}) for (double x : *ch) { peak = std::max(peak, std::fabs(x)); dc += x; if (!std::isfinite(x)) bad = true; }
      printf("%s|%.2f|%.3f|%.4f|%.5f%s\n", e->presets[i].id.c_str(), loudness(t, rate), peak, t.load, dc / double(t.l.size()) / 2, bad ? "|BAD" : "");
    }
    return 0;
  }
  if (what == L"changes") { // from any sound to the next with notes held: nothing may jump or break. Prints the worst jumps.
    std::vector<std::pair<double, std::string>> jumps;
    const std::vector<double> di = e->effect() ? guitar(rate, size_t(rate * 4)) : std::vector<double>();
    std::vector<double> spare(BUSES * 2 * 512);
    double* out[BUSES * 2];
    for (int b = 0; b < BUSES * 2; b++) out[b] = spare.data() + size_t(b) * 512;
    size_t at = 0;
    const auto run = [&](double seconds) { double top = 0; for (size_t n = size_t(seconds * rate / 256); n--; at = (at + 256) % (size_t(rate * 4) - 512)) { if (e->effect()) for (int i = 0; i < 256; i++) e->input[0][i] = e->input[1][i] = di[at + size_t(i)]; e->render(out, 256); for (int b = 0; b < e->buses() * 2; b++) for (int i = 0; i < 256; i++) top = std::max(top, std::isfinite(out[b][i]) ? std::fabs(out[b][i]) : 99.0); } return top; };
    for (size_t i = 0; i + 1 < e->presets.size(); i++) {
      e->usePreset(int(i)); e->reset();
      e->noteOn(57, 0.8, -1); e->noteOn(64, 0.8, -1);
      const double before = run(0.35);
      e->usePreset(int(i + 1));
      const double after = run(0.12);
      e->noteOff(57, -1); e->noteOff(64, -1);
      jumps.push_back({after / std::max(before, 0.05), e->presets[i].id + " -> " + e->presets[i + 1].id + (after > 90 ? " BAD" : "")});
    }
    std::sort(jumps.rbegin(), jumps.rend());
    for (size_t i = 0; i < std::min<size_t>(8, jumps.size()); i++) printf("%.2f times louder|%s\n", jumps[i].first, jumps[i].second.c_str());
    return 0;
  }
  const std::string id = narrow(argv[3]);
  for (size_t i = 0; i < e->presets.size(); i++) if (e->presets[i].id == id) e->usePreset(int(i));
  e->reset();
  std::vector<Note> notes;
  for (int i = 7; i < argc; i++) { const auto f = split(narrow(argv[i]), ','); if (f.size() == 4) notes.push_back({int(number(f[0])), number(f[1]), number(f[2]), number(f[3])}); }
  const Take t = play(*e, rate, _wtof(argv[6]), notes);
  FILE* f = _wfopen(argv[5], L"wb");
  for (size_t i = 0; i < t.l.size(); i++) { const float s[2] = {float(t.l[i]), float(t.r[i])}; fwrite(s, 4, 2, f); }
  fclose(f);
  printf("%.2f LUFS, load %.4f\n", loudness(t, rate), t.load);
}
