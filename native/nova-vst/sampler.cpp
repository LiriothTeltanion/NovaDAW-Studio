// «Nova Sonoteca»: the recorded instruments of the app, note by note, with their ways of playing.
#include "fx.h"

namespace nova {
namespace {

using Names = std::vector<std::string>;
#define NUMBERS(X) \
  X(octave, "Octava", "Instrumento", "n", -2, 2, 0, 0) X(pair, "Doblar", "Instrumento", "%", 0, 1, 0, 0) X(section, "Sección", "Instrumento", "%", 0, 1, 0, 0) X(legato, "Ligado", "Instrumento", "%", 0, 1, 0, 0) \
  X(drift, "Vida", "Instrumento", "cents", 0, 30, 3, 0) X(begin, "Comienzo", "Instrumento", "s", 0, 0.3, 0, 0) \
  X(attack, "Ataque", "Volumen", "s", 0.002, 4, 0.003, 1) X(decay, "Caída", "Volumen", "s", 0.02, 4, 0.5, 1) X(sustain, "Sostén", "Volumen", "%", 0, 1, 1, 0) X(release, "Final", "Volumen", "s", 0.02, 6, 0.2, 1) \
  X(velSens, "Fuerza", "Volumen", "%", 0, 1, 0.8, 0) X(level, "Nivel", "Volumen", "×", 0.02, 12, 1, 1) \
  X(cutoff, "Corte", "Tono", "Hz", 80, 18000, 14000, 1) X(resonance, "Resonancia", "Tono", "", 0.1, 12, 0.7, 1) X(body, "Cuerpo", "Tono", "dB", -15, 15, 0, 0) X(air, "Aire", "Tono", "dB", -15, 15, 0, 0) X(drive, "Saturar", "Tono", "%", 0, 1, 0, 0) \
  X(lfoRate, "Velocidad", "Vibrato", "Hz", 0.1, 12, 5, 1) X(lfoDepth, "Cantidad", "Vibrato", "%", 0, 1, 0, 0) \
  X(amp, "Amplificador", "Calor", "%", 0, 1, 0, 0) X(warm, "Calor", "Calor", "%", 0, 1, 0, 0) X(warmTone, "Tono", "Calor", "%", 0, 1, 0.5, 0) \
  X(wide, "Conjunto", "Conjunto", "%", 0, 1, 0, 0) X(wideRate, "Velocidad", "Conjunto", "Hz", 0.05, 6, 0.5, 1) \
  X(echo, "Eco", "Eco", "%", 0, 1, 0, 0) X(echoBack, "Repetir", "Eco", "%", 0, 0.9, 0.35, 0) X(echoTone, "Tono", "Eco", "%", 0, 1, 0.45, 0) \
  X(room, "Sala", "Sala", "%", 0, 1, 0.12, 0) X(roomSize, "Tamaño", "Sala", "s", 0.3, 8, 1.8, 1) X(roomTone, "Tono", "Sala", "%", 0, 1, 0.5, 0) \
  X(out, "Ajuste", "Salida", "dB", -30, 24, 0, 0) X(volume, "Volumen", "Fijo", "dB", -60, 6, 0, 0)
enum Id {
  c_inst, c_art, c_target, c_echoTime, c_roomType,
#define X(id, ...) p_##id,
  NUMBERS(X)
#undef X
  COUNT
};

struct Bank {
  std::atomic<int> users{0};
  std::unique_ptr<Pack> pack;
  int index = -1;
  std::vector<std::string> arts;
  std::vector<bool> brief; // ways of playing that end by themselves
};

struct Part { // one recording that sounds inside a note
  const Zone* z = nullptr;
  double pos = 0, rate = 1, l = 1, r = 1;
  int wait = 0;
};
struct Note {
  static constexpr int PARTS = 7;
  bool on = false, held = false, pedal = false, brief = false;
  int key = 0, id = -1, stage = 0, parts = 0;
  uint64_t born = 0;
  Bank* bank = nullptr;
  Part part[PARTS];
  double env = 0, peak = 0, time = 0, vel = 0.8, bend = 0, lfo = 0, quick = 0;
  Biquad low, body, air;
  Saturator dirt;
};

class Sampler final : public Engine {
  static constexpr int NOTES = 48, MOST = 40, STEP = 16;
  std::array<Note, NOTES> notes;
  Shelf<Bank> banks;
  std::vector<std::wstring> files;
  Loader loader;
  Random random{77};
  std::string art;
  mutable std::mutex lock;
  std::atomic<int> loaded{0}, total{0};
  double v[COUNT] = {}, wheel = 0, bend = 0;
  bool sustain = false;
  int seen = -1, lastTake[128] = {};
  uint64_t age = 0;
  double before = 0;
  Amp amp;
  Warm warm;
  Wide wide;
  Echo echo;
  Reverb room;
  Center center;

  void tick(std::atomic<bool>& quit) {
    banks.sweep();
    const int want = int(at(c_inst));
    if (const Bank* b = banks.get(); (b && b->index == want) || want >= int(files.size())) return;
    auto next = std::make_unique<Bank>();
    next->index = want;
    next->pack = openPack(files[size_t(want)]);
    if (!next->pack) next->pack = std::make_unique<Pack>();
    for (const auto& [id, name] : next->pack->groups) { next->arts.push_back(id); next->brief.push_back(next->pack->set.count("brief." + id) > 0); (void)name; }
    loaded = 0;
    total = int(next->pack->zones.size());
    Bank* b = banks.publish(std::move(next));
    fillPack(*b->pack, [&] { loaded = b->pack->done.load(); return quit || int(at(c_inst)) != want; });
    loaded = b->pack->done.load();
    if (int(at(c_inst)) != want && !quit) b->index = -1;
  }

 public:
  Sampler() {
    Param inst;
    inst.id = "instrumento"; inst.name = "Instrumento"; inst.group = "Instrumento";
    for (const auto& line : split(readText(resources() + L"instrumentos.txt"), '\n')) { const auto f = split(line, '|'); if (f.size() >= 2) { files.push_back(resources() + nova::wide(f[0])); inst.options.push_back(f[1]); } }
    if (inst.options.empty()) inst.options.push_back("Sin instrumentos");
    params.push_back(std::move(inst));
    const auto choice = [this](const char* id, const char* name, const char* group, Names o, int def) { Param p; p.id = id; p.name = name; p.group = group; p.options = std::move(o); p.def = def; params.push_back(std::move(p)); };
    const auto value = [this](const char* id, const char* name, const char* group, const char* unit, double lo, double hi, double def, bool log) { Param p; p.id = id; p.name = name; p.group = group; p.unit = unit; p.lo = lo; p.hi = hi; p.def = def; p.log = log; params.push_back(std::move(p)); };
    choice("toque", "Toque", "Instrumento", {"1", "2", "3", "4", "5", "6", "7", "8"}, 0);
    choice("lfoTarget", "Destino", "Vibrato", {"Tono", "Volumen"}, 0);
    choice("echoTime", "Tiempo", "Eco", {"1/16", "1/8", "1/8.", "1/4", "1/4.", "1/2"}, 2);
    choice("roomType", "Tipo", "Sala", {"Sala", "Placa", "Catedral", "Abismo"}, 0);
#define X(id, name, group, unit, lo, hi, def, log) value(#id, name, group, unit, lo, hi, def, log);
    NUMBERS(X)
#undef X
    seal();
    readPresets(resources() + L"sonidos.txt");
    if (!presets.empty()) usePreset(0);
    loader.start([this](std::atomic<bool>& quit) { tick(quit); });
  }
  ~Sampler() override { loader.stop(); for (auto& n : notes) drop(n); }

  std::string extra() const override { std::lock_guard<std::mutex> hold(lock); return art; }
  void setExtra(const std::string& t) override { std::lock_guard<std::mutex> hold(lock); art = t; }
  std::string status() const override {
    const int t = total, n = loaded;
    if (n < t) return "Cargando " + std::to_string(t ? n * 100 / t : 0) + " %";
    const Bank* b = banks.get(); // the loader keeps it for a second at least after replacing it
    const size_t a = size_t(at(c_art));
    return b && b->pack && !b->pack->groups.empty() ? b->pack->groups[std::min(a, b->pack->groups.size() - 1)].second : "";
  }
  bool ready() const override {
    if (files.empty()) return true;
    const Bank* b = banks.get();
    return b && b->index == int(at(c_inst)) && (b->pack->zones.empty() || b->pack->ready);
  }
  void prepare(double sr, int block) override {
    Engine::prepare(sr, block);
    for (auto& n : notes) drop(n);
    amp.prepare(sr); warm.prepare(sr); wide.prepare(sr); echo.prepare(sr); room.prepare(sr); center.prepare(sr, 5);
    snap();
  }
  void reset() override { prepare(rate, 0); for (auto& h : held) h = false; sustain = false; before = 0; }
  void snap() { for (int i = 0; i < COUNT; i++) v[i] = at(i); }
  void drop(Note& n) { if (n.on && n.bank) n.bank->users--; n.on = false; n.bank = nullptr; }

  // ---------- choosing recordings ----------

  /** One recording for a note: the nearest one, in the strength asked for, and not the same as the last time. */
  const Zone* pick(const Bank& b, const std::string& way, double key, double vel, int avoid) {
    const Zone* best[8];
    int n = 0;
    double near = 1e9;
    for (const Zone& z : b.pack->zones) {
      if (z.group != way || !z.ready.load(std::memory_order_acquire)) continue;
      const double off = key < z.lo ? z.lo - key : key > z.hi ? key - z.hi : 0, hard = vel < z.v0 ? z.v0 - vel : vel >= z.v1 ? vel - z.v1 + 0.001 : 0;
      const double d = off * 10 + hard * 5 + std::fabs(key - z.key) * 0.001;
      if (d < near - 0.0005) { near = d; n = 0; }
      if (d < near + 0.0005 && n < 8) best[n++] = &z;
    }
    if (!n) return nullptr;
    int i = int(random() * n);
    if (n > 1 && best[i]->take == avoid) i = (i + 1) % n;
    return best[i];
  }
  void add(Note& n, const Zone* z, double key, double cents, double pan, double level, double late) {
    if (!z || n.parts >= Note::PARTS) return;
    Part& p = n.part[n.parts++];
    p.z = z;
    p.rate = std::exp2((key - z->key + (cents + z->tune) / 100) / 12) * z->sound.rate / rate;
    p.pos = std::min(z->sound.frames * 0.5, v[p_begin] * z->sound.rate);
    p.wait = int(late * rate);
    const double x = (clamp(pan, -1, 1) + 1) * PI / 4, g = z->gain * level;
    p.l = std::fabs(pan) < 0.005 ? g : g * std::cos(x) * std::sqrt(2.0);
    p.r = std::fabs(pan) < 0.005 ? g : g * std::sin(x) * std::sqrt(2.0);
  }

  void noteOn(int key, double velocity, int id) override {
    if (revision != seen) { seen = revision; snap(); }
    held[key & 127] = true;
    hits[key & 127]++;
    Bank* b = banks.get();
    if (!b || b->arts.empty()) return;
    const size_t a = std::min(size_t(at(c_art)), b->arts.size() - 1);
    const double vel = clamp(velocity, 0.05, 1), pitch = key + 12 * std::round(v[p_octave]);
    Note *spare = nullptr, *oldest = nullptr;
    bool joined = false;
    int busy = 0;
    for (auto& n : notes) {
      if (!n.on) { if (!spare) spare = &n; continue; }
      busy++;
      if (v[p_legato] > 0.01 && (n.held || n.pedal)) { joined = std::fabs(before - pitch) <= 12 && before != pitch; n.held = n.pedal = false; n.quick = 0.04 + 0.05 * v[p_legato]; n.stage = 2; }
      else if (n.key == key && n.stage < 2) { n.quick = 0.05; n.stage = 2; }
      if (!oldest || n.born < oldest->born) oldest = &n;
    }
    if (busy >= MOST && oldest) { oldest->quick = 0.01; oldest->stage = 2; }
    if (!spare) { drop(*oldest); spare = oldest; }
    Note& n = *spare;
    n = Note{};
    const std::string& way = b->arts[a];
    const Zone* z = pick(*b, way, pitch, vel, lastTake[key & 127]);
    if (!z) return;
    lastTake[key & 127] = z->take;
    const double off = (random() * 2 - 1) * v[p_drift];
    const bool two = v[p_pair] > 0.01;
    add(n, z, pitch, off, two ? -0.85 * v[p_pair] : 0, two ? 0.8 : 1, 0);
    // A second player: another recording when there is one, a little later and never quite in tune.
    if (two) { const Zone* y = pick(*b, way, pitch + 1, vel, z->take); add(n, y, pitch, (random() * 2 - 1) * std::max(4.0, v[p_drift]) + 3, 0.85 * v[p_pair], 0.8, 0.008 + random() * 0.014); }
    // And a whole section around them.
    if (v[p_section] > 0.01) {
      static constexpr double SEAT[4] = {-0.7, 0.65, -0.35, 0.4};
      for (int i = 0; i < 4; i++) add(n, pick(*b, way, pitch + (i % 2 ? -1 - i / 2 : 1 + i / 2), vel, -1), pitch, (random() * 2 - 1) * 9 + (i % 2 ? 4 : -4), SEAT[i], v[p_section] * 0.55, 0.004 + random() * 0.03);
      for (int i = 0; i < n.parts; i++) { n.part[i].l /= 1 + v[p_section] * 0.45; n.part[i].r /= 1 + v[p_section] * 0.45; }
    }
    n.bank = b;
    b->users++;
    n.on = n.held = true;
    n.brief = b->brief[a];
    n.key = key; n.id = id; n.born = ++age; n.vel = vel;
    n.peak = v[p_level] * (1 - v[p_velSens] + v[p_velSens] * std::pow(vel, 1.4));
    if (joined) { n.bend = (before - pitch) * 60 * v[p_legato]; for (int i = 0; i < n.parts; i++) n.part[i].pos += 0.07 * v[p_legato] * n.part[i].z->sound.rate; }
    before = pitch;
  }
  void noteOff(int key, int id) override {
    held[key & 127] = false;
    for (auto& n : notes) if (n.on && n.held && n.key == key && (id < 0 || n.id < 0 || n.id == id)) { n.held = false; if (sustain) n.pedal = true; else if (!n.brief) n.stage = 2; }
  }
  void control(int cc, double x) override {
    if (cc == 1) wheel = x;
    else if (cc == 129) bend = (x * 2 - 1) * 200;
    else if (cc == 64) {
      sustain = x >= 0.5;
      if (!sustain) for (auto& n : notes) if (n.pedal) { n.pedal = false; if (!n.held && !n.brief) n.stage = 2; }
    } else if (cc == 120 || cc == 123) for (auto& n : notes) if (n.on) n.stage = 2;
  }

  // ---------- sound ----------

  void play(Note& n, double* L, double* R, int m) {
    const double dt = m / rate;
    double l[STEP] = {}, r[STEP] = {};
    // Vibrato comes in once the note stands; the wheel asks for more.
    const double depth = clamp(v[p_lfoDepth] + wheel * 0.5, 0, 1);
    n.lfo += v[p_lfoRate] * dt;
    n.lfo -= std::floor(n.lfo);
    const double wave = std::sin(2 * PI * n.lfo);
    const bool tone = at(c_target) < 0.5;
    if (n.bend != 0) { n.bend *= std::exp(-dt / 0.028); if (std::fabs(n.bend) < 0.5) n.bend = 0; }
    const double cents = bend + n.bend + (tone ? wave * depth * 60 * clamp((n.time - 0.12) / 0.38, 0, 1) : 0), turn = cents != 0 ? std::exp2(cents / 1200) : 1;
    const double sway = tone ? 1 : 1 - depth * 0.4 + depth * 0.4 * wave;
    bool alive = false;
    for (int k = 0; k < n.parts; k++) {
      Part& p = n.part[k];
      const Sound& s = p.z->sound;
      const int16_t* d = s.data.data();
      const bool stereo = s.channels == 2, loop = p.z->le > p.z->ls && p.z->ls >= 0;
      const double end = loop ? std::min(p.z->le * s.rate, double(s.frames)) : double(s.frames), back = loop ? (p.z->le - p.z->ls) * s.rate : 0, step = p.rate * turn;
      const double gl = p.l / 32768, gr = p.r / 32768;
      for (int i = 0; i < m; i++) {
        if (p.wait > 0) { p.wait--; continue; }
        if (p.pos >= end) { if (!loop) break; p.pos -= back; }
        const size_t j = size_t(p.pos), a = j ? j - 1 : 0;
        const double f = p.pos - double(j);
        if (stereo) { l[i] += cubic(d[a * 2], d[j * 2], d[j * 2 + 2], d[j * 2 + 4], f) * gl; r[i] += cubic(d[a * 2 + 1], d[j * 2 + 1], d[j * 2 + 3], d[j * 2 + 5], f) * gr; }
        else { const double y = cubic(d[a], d[j], d[j + 1], d[j + 2], f); l[i] += y * gl; r[i] += y * gr; }
        p.pos += step;
      }
      if (loop || p.wait > 0 || p.pos < end) alive = true;
    }
    if (!alive) { drop(n); return; }
    double* ch[2] = {l, r};
    if (v[p_drive] > 0.01) { n.dirt.set(v[p_drive]); const double trim = 1 - v[p_drive] * 0.5; for (int c = 0; c < 2; c++) for (int i = 0; i < m; i++) ch[c][i] = n.dirt.run(c, ch[c][i]) * trim; }
    if (std::fabs(v[p_body]) > 0.05) { n.body.set(Biquad::SHELF_LOW, 240, 0.7, rate, v[p_body]); for (int c = 0; c < 2; c++) for (int i = 0; i < m; i++) ch[c][i] = n.body.run(c, ch[c][i]); }
    if (std::fabs(v[p_air]) > 0.05) { n.air.set(Biquad::SHELF_HIGH, 4500, 0.7, rate, v[p_air]); for (int c = 0; c < 2; c++) for (int i = 0; i < m; i++) ch[c][i] = n.air.run(c, ch[c][i]); }
    if (v[p_cutoff] < 13900) { n.low.set(Biquad::LOW, v[p_cutoff] * (0.55 + 0.45 * n.vel), v[p_resonance], rate); for (int c = 0; c < 2; c++) for (int i = 0; i < m; i++) ch[c][i] = n.low.run(c, ch[c][i]); }
    const double up = 1 / (std::max(0.002, n.bend != 0 ? std::max(v[p_attack], 0.03) : v[p_attack]) * rate), fall = 1 - std::exp(-3 / (v[p_decay] * rate)), leave = 1 - std::exp(-4 / (std::max(0.01, n.quick > 0 ? n.quick : v[p_release]) * rate));
    for (int i = 0; i < m; i++) {
      if (n.stage == 0) { n.env += up; if (n.env >= 1) { n.env = 1; n.stage = 1; } }
      else if (n.stage == 1) n.env += (v[p_sustain] - n.env) * fall;
      else n.env -= n.env * leave;
      const double g = n.env * n.peak * sway;
      L[i] += l[i] * g; R[i] += r[i] * g;
    }
    n.time += dt;
    if (n.stage == 2 && n.env < 3e-5) drop(n);
  }

  bool envelope(const std::string& group, double (&a)[4]) const override {
    if (group != "Volumen") return false;
    a[0] = at(p_attack); a[1] = at(p_decay); a[2] = at(p_sustain); a[3] = at(p_release);
    return true;
  }
  bool curve(const std::string& group, double hz, double& g) const override {
    if (group != "Tono") return false;
    Biquad low, warmth, light;
    low.set(Biquad::LOW, at(p_cutoff), at(p_resonance), 48000);
    warmth.set(Biquad::SHELF_LOW, 240, 0.7, 48000, at(p_body));
    light.set(Biquad::SHELF_HIGH, 4500, 0.7, 48000, at(p_air));
    g = low.gainAt(hz, 48000) + warmth.gainAt(hz, 48000) + light.gainAt(hz, 48000);
    return true;
  }

  void render(double* const* out, int n) override {
    if (revision != seen) { seen = revision; snap(); }
    const double follow = 1 - std::exp(-STEP / (0.012 * rate));
    for (int done = 0; done < n; done += STEP) {
      const int m = std::min(STEP, n - done);
      double *l = out[0] + done, *r = out[1] + done;
      std::fill(l, l + m, 0);
      std::fill(r, r + m, 0);
      for (int i = 0; i < COUNT; i++) v[i] = i <= c_roomType ? at(i) : v[i] + (at(i) - v[i]) * follow;
      for (auto& x : notes) if (x.on) play(x, l, r, m);
      amp.run(l, r, m, v[p_amp]);
      warm.run(l, r, m, v[p_warm], 0, v[p_warmTone]);
      wide.run(l, r, m, v[p_wide], v[p_wideRate]);
      static constexpr double BEAT[6] = {0.25, 0.5, 0.75, 1, 1.5, 2};
      echo.run(l, r, m, v[p_echo], BEAT[int(v[c_echoTime])] * 60 / std::max(20.0, transport.bpm), v[p_echoBack], v[p_echoTone], 0.25);
      if (v[p_room] > 0.004) {
        double a[STEP], b[STEP];
        static constexpr double SIZE[4] = {0.22, 0.4, 0.85, 1}, DARK[4] = {0.55, 0.2, 0.62, 0.95};
        const int kind = int(v[c_roomType]);
        room.run(l, r, a, b, m, SIZE[kind], v[p_roomSize], clamp(DARK[kind] + (0.5 - v[p_roomTone]) * 0.9, 0, 1));
        for (int i = 0; i < m; i++) { l[i] += a[i] * 0.85 * v[p_room]; r[i] += b[i] * 0.85 * v[p_room]; }
      }
      const double gain = db(v[p_out]) * (v[p_volume] <= -59.9 ? 0 : db(v[p_volume])) * 0.35;
      for (int i = 0; i < m; i++) { l[i] = ceiling(center.run(0, l[i]) * gain); r[i] = ceiling(center.run(1, r[i]) * gain); }
    }
  }
};

}  // namespace

std::unique_ptr<Engine> makeEngine() { return std::make_unique<Sampler>(); }
const char* pluginName() { return "Nova Sonoteca"; }
const char* pluginKind() { return "Instrument|Sampler"; }

}  // namespace nova
