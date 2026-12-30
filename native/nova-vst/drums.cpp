// «Nova Batería»: recorded kits with their microphones, a drummer that plays with the song and separate outputs.
#include "fx.h"

namespace nova {
namespace {

using Names = std::vector<std::string>;

// ---------- what each note plays ----------

enum Channel { KICK, SNARE, HATS, TOMS, CYMBALS, HANDS, CHANNELS };
const char* const CHANNEL_NAMES[CHANNELS] = {"Bombo", "Caja", "Charles", "Toms", "Platos", "Manos"};
/** Note · name · channel · pieces that can play it, the first one that the kit has. General MIDI where it says something. */
struct Pad { int key; const char* name; Channel channel; const char* pieces; };
const Pad PADS[] = {
  {24, "Caja apagada", SNARE, "caja-apagada>rim>snare"}, {25, "Caja grave", SNARE, "caja-grave>snare"}, {26, "Charles medio", HATS, "charles-medio>openhat"}, {27, "Caja aguda", SNARE, "caja-aguda>rimshot>snare"},
  {28, "China derecha", CYMBALS, "china-grande>china>crash-corto>crash"}, {29, "Crash cortado", CYMBALS, "crash-chispa>splash>crash"}, {30, "Ride grande", CYMBALS, "ride-grande>ride"}, {31, "Baqueta", HANDS, "bloque-alto>rim"},
  {33, "Tom hondo", TOMS, "tom-hondo>tom-suelo>tom"}, {34, "Bombo roto", KICK, "bombo-roto>kick"}, {35, "Bombo izquierdo", KICK, "bombo-izquierdo>kick"}, {36, "Bombo", KICK, "kick"}, {37, "Aro", SNARE, "rim"}, {38, "Caja", SNARE, "snare"},
  {39, "Palmas", HANDS, "clap>palmas-capas"}, {40, "Caja al aro", SNARE, "rimshot>caja-borde>snare"}, {41, "Tom de suelo 2", TOMS, "tom-hondo>tom-suelo>tom"}, {42, "Charles", HATS, "hat"}, {43, "Tom de suelo", TOMS, "tom-suelo>tom"},
  {44, "Charles con pie", HATS, "hat-pie>hat"}, {45, "Tom medio", TOMS, "tom-medio>tom"}, {46, "Charles abierto", HATS, "openhat"}, {47, "Tom medio", TOMS, "tom-medio>tom"}, {48, "Tom agudo", TOMS, "tom"}, {49, "Crash", CYMBALS, "crash"},
  {50, "Tom agudo", TOMS, "tom"}, {51, "Ride", CYMBALS, "ride"}, {52, "China", CYMBALS, "china>crash-corto>crash"}, {53, "Campana", CYMBALS, "campana-ride>ride"}, {54, "Pandereta", HANDS, "pandereta"}, {55, "Splash", CYMBALS, "splash>crash-corto>crash"},
  {56, "Cencerro", HANDS, "cowbell"}, {57, "Crash 2", CYMBALS, "crash-corto>crash"}, {58, "Vibraslap", HANDS, "vibraslap"}, {59, "Ride 2", CYMBALS, "ride-grande>ride"}, {60, "Bongó agudo", HANDS, "bongo-alto"}, {61, "Bongó grave", HANDS, "bongo-bajo"},
  {62, "Conga apagada", HANDS, "conga-apagada"}, {63, "Conga", HANDS, "conga"}, {64, "Tumba", HANDS, "tumba"}, {65, "Timbal", HANDS, "timbal-alto"}, {66, "Chasquido", HANDS, "chasquido"}, {67, "Agogó agudo", HANDS, "agogo"}, {68, "Agogó grave", HANDS, "agogo-bajo"},
  {69, "Cabasa", HANDS, "cabasa"}, {70, "Shaker", HANDS, "perc"}, {71, "Palma sola", HANDS, "palma-sola"}, {72, "Palma abierta", HANDS, "palma-abierta"}, {73, "Güiro", HANDS, "guiro"}, {76, "Caja china aguda", HANDS, "bloque-alto"}, {77, "Caja china grave", HANDS, "bloque-bajo"},
  {78, "Cuica", HANDS, "cuica"}, {81, "Triángulo", HANDS, "triangulo"}, {83, "Cascabel", HANDS, "cascabel"},
};

// ---------- settings ----------

#define PER_CHANNEL(X) X(level, "Nivel", "dB", -60, 9, 0) X(pan, "Lado", "pan", -1, 1, 0) X(tune, "Afinar", "semitonos", -12, 12, 0) X(decay, "Duración", "×", 0.1, 1.6, 1) \
  X(tone, "Brillo", "", -1, 1, 0) X(hit, "Pegada", "%", 0, 1, 0) X(body, "Cuerpo", "%", 0, 1, 0) X(send, "Sala", "×", 0, 2, 1)
#define WHOLE(X) \
  X(cerca, "Cercanos", "Micros", "%", 0, 1.5, 1, 0) X(aire, "Aéreos", "Micros", "%", 0, 1.5, 0.75, 0) X(sala, "Sala", "Micros", "%", 0, 1.5, 0.35, 0) \
  X(aplaste, "Aplastada", "Micros", "%", 0, 1.5, 0, 0) X(corte, "Cortar sala", "Micros", "%", 0, 1, 0, 0) \
  X(glue, "Pegar", "Mezcla", "%", 0, 1, 0.2, 0) X(drive, "Saturar", "Mezcla", "%", 0, 1, 0, 0) X(reverb, "Reverb", "Mezcla", "%", 0, 1, 0, 0) X(size, "Tamaño", "Mezcla", "s", 0.3, 6, 1.6, 1) X(adjust, "Ajuste", "Mezcla", "dB", -24, 24, 0, 0) \
  X(human, "Vivo", "Mezcla", "%", 0, 1, 0.5, 0) X(force, "Dinámica", "Mezcla", "", 0.3, 2, 1, 0) \
  X(power, "Fuerza", "Ritmo", "%", 0, 1, 0.75, 0) X(shuffle, "Balanceo", "Ritmo", "%", 0, 1, 0, 0) X(volume, "Volumen", "Fijo", "dB", -60, 6, 0, 0)

enum Id {
  c_kit, c_outs, c_groove, c_play, c_amount, c_fill,
#define X(id, ...) p_##id,
  WHOLE(X)
#undef X
  FIRST,
#define X(id, ...) k_##id,
  k_begin = -1, PER_CHANNEL(X) k_COUNT
#undef X
};

/** Where the hits of one piece are: strengths from soft to hard, each with its takes, each with up to three microphones. */
struct Piece {
  struct Take { const Zone* mic[3] = {}; };
  struct Layer { double v0, v1; std::vector<Take> takes; };
  std::vector<Layer> layers;
  double gain = 1;
};
struct Kit {
  std::atomic<int> users{0};
  std::unique_ptr<Pack> pack[2]; // the kit, and the hand percussion that goes with all of them
  std::map<std::string, Piece> pieces;
  const Piece* pad[128] = {};
  Channel channel[128] = {};
  int index = -1;
  bool room = false;
};

struct Step { double at; int key; double vel; }; // in quarter notes
struct Groove { std::string id, name, family, desc; double low = 90, high = 120, length = 8; std::vector<Step> part[4]; }; // plain, varied, busy, with a fill

struct Hit {
  const Zone* z[3] = {};
  Kit* kit = nullptr;
  int key = 0, channel = 0;
  bool on = false;
  double pos[3], rate[3], gain[3], time, fade, leave, shelf[3][2], tone, bright, hit, tail, gate;
  uint64_t born = 0;
};

class Drums final : public Engine {
  static constexpr int HITS = 96, STEP = 32;
  std::array<Hit, HITS> hitsNow;
  Shelf<Kit> kits;
  std::vector<std::wstring> files;
  std::vector<Groove> grooves;
  Loader loader;
  Random random{1230};
  uint64_t age = 0;
  std::string art;
  mutable std::mutex lock;
  int lastTake[128] = {};
  std::atomic<int> loaded{0}, total{0};
  // mix
  Biquad tilt[CHANNELS], bump[CHANNELS], thin;
  Glue glue, press;
  Reverb room, hall;
  Warm warm;
  Center center;
  double s[CHANNELS][8] = {}, w[FIRST] = {};
  // drummer
  double clock = 0, position = 0;
  bool was = false;

  int channelParam(int c, int k) const { return FIRST + c * k_COUNT + k; }

  // ---------- loading ----------

  static void addPack(Kit& kit, const Pack& pack) {
    const auto before = kit.pieces; // what the kit already has is not mixed with the percussion that comes with it
    for (const Zone& z : pack.zones) {
      if (before.count(z.group)) continue;
      Piece& p = kit.pieces[z.group];
      const auto g = pack.set.find("gain." + z.group);
      if (g != pack.set.end()) p.gain = number(g->second, 1);
      auto layer = std::find_if(p.layers.begin(), p.layers.end(), [&](auto& l) { return std::fabs(l.v0 - z.v0) < 1e-4; });
      if (layer == p.layers.end()) layer = p.layers.insert(p.layers.end(), {z.v0, z.v1, {}});
      if (int(layer->takes.size()) <= z.take) layer->takes.resize(size_t(z.take) + 1);
      layer->takes[size_t(z.take)].mic[clampMic(z.mic)] = &z;
      if (z.mic == 2) kit.room = true;
    }
    for (auto& [id, p] : kit.pieces) {
      std::sort(p.layers.begin(), p.layers.end(), [](auto& a, auto& b) { return a.v0 < b.v0; });
      for (auto& l : p.layers) std::erase_if(l.takes, [](auto& t) { return !t.mic[0] && !t.mic[1] && !t.mic[2]; });
    }
  }
  static int clampMic(int m) { return m < 0 ? 0 : m > 2 ? 2 : m; }
  void tick(std::atomic<bool>& quit) {
    kits.sweep();
    const int want = int(at(c_kit));
    if (const Kit* k = kits.get(); (k && k->index == want) || want >= int(files.size())) return;
    auto next = std::make_unique<Kit>();
    next->index = want;
    next->pack[0] = openPack(files[size_t(want)]);
    next->pack[1] = openPack(resources() + L"manos.nova");
    for (auto& p : next->pack) if (p) addPack(*next, *p);
    for (const Pad& pad : PADS) {
      next->channel[pad.key] = pad.channel;
      for (const auto& id : split(pad.pieces, '>')) if (auto it = next->pieces.find(id); it != next->pieces.end() && !it->second.layers.empty()) { next->pad[pad.key] = &it->second; break; }
    }
    loaded = 0;
    total = 0;
    for (auto& p : next->pack) if (p) total += int(p->zones.size());
    Kit* k = kits.publish(std::move(next));
    const auto stop = [&] { loaded = (k->pack[0] ? k->pack[0]->done.load() : 0) + (k->pack[1] ? k->pack[1]->done.load() : 0); return quit || int(at(c_kit)) != want; };
    for (auto& p : k->pack) if (p) fillPack(*p, stop);
    stop();
    if (int(at(c_kit)) != want && !quit) k->index = -1; // left half way: it will be read again if it is wanted
  }
  void readGrooves() {
    Param p;
    p.id = "ritmo"; p.name = "Ritmo"; p.group = "Ritmo";
    for (const auto& line : split(readText(resources() + L"ritmos.txt"), '\n')) {
      const auto f = split(line, '|');
      if (f.size() < 11) continue;
      Groove g{f[0], f[1], f[2], f[3], number(f[4]), number(f[5]), number(f[6]), {}};
      for (size_t k = 0; k < 4; k++) for (const auto& e : split(f[7 + k], ';')) { const auto n = split(e, ','); if (n.size() == 3) g.part[k].push_back({number(n[0]), int(number(n[1])), number(n[2])}); }
      p.options.push_back(g.name);
      grooves.push_back(std::move(g));
    }
    if (p.options.empty()) { p.options.push_back("Ninguno"); grooves.push_back({}); }
    params.push_back(std::move(p));
  }

 public:
  Drums() {
    Param kit;
    kit.id = "kit"; kit.name = "Batería"; kit.group = "Batería";
    for (const auto& line : split(readText(resources() + L"baterias.txt"), '\n')) { const auto f = split(line, '|'); if (f.size() >= 2) { files.push_back(resources() + wide(f[0])); kit.options.push_back(f[1]); } }
    if (kit.options.empty()) kit.options.push_back("Sin baterías");
    params.push_back(std::move(kit));
    const auto choice = [this](const char* id, const char* name, const char* group, Names o, int def) { Param p; p.id = id; p.name = name; p.group = group; p.options = std::move(o); p.def = def; params.push_back(std::move(p)); };
    const auto value = [this](std::string id, std::string name, std::string group, const char* unit, double lo, double hi, double def, bool log) { Param p; p.id = std::move(id); p.name = std::move(name); p.group = std::move(group); p.unit = unit; p.lo = lo; p.hi = hi; p.def = def; p.log = log; params.push_back(std::move(p)); };
    choice("salidas", "Salidas", "Fijo", {"Todo junto", "Separadas"}, 0);
    readGrooves();
    choice("tocar", "Baterista", "Ritmo", {"Callado", "Con la canción", "Siempre"}, 0);
    choice("cantidad", "Complejidad", "Ritmo", {"Sencillo", "Con adornos", "Cargado"}, 1);
    choice("remate", "Remate", "Ritmo", {"Nunca", "Cada 2 vueltas", "Cada 4 vueltas"}, 2);
#define X(id, name, group, unit, lo, hi, def, log) value(#id, name, group, unit, lo, hi, def, log);
    WHOLE(X)
#undef X
    for (int c = 0; c < CHANNELS; c++) {
#define X(id, name, unit, lo, hi, def) value(std::string(#id) + char('1' + c), std::string(CHANNEL_NAMES[c]) + " · " + name, CHANNEL_NAMES[c], unit, lo, hi, def, false);
      PER_CHANNEL(X)
#undef X
    }
    // The drummer and the outputs belong to the song, not to the sound.
    for (auto& p : params) if (p.group == "Ritmo") p.group = "Fijo ritmo";
    seal();
    readPresets(resources() + L"estilos.txt");
    if (!presets.empty()) usePreset(0);
    loader.start([this](std::atomic<bool>& quit) { tick(quit); });
  }
  ~Drums() override { loader.stop(); for (auto& h : hitsNow) end(h); }

  void usePreset(int i) override {
    if (i < 0 || i >= int(presets.size())) return;
    std::vector<double> keep;
    for (size_t k = 0; k < params.size(); k++) keep.push_back(at(int(k)));
    Engine::usePreset(i);
    for (size_t k = 0; k < params.size(); k++) if (params[k].group == "Fijo ritmo") put(int(k), keep[k]);
  }
  std::string extra() const override { std::lock_guard<std::mutex> hold(lock); return art; }
  void setExtra(const std::string& t) override { std::lock_guard<std::mutex> hold(lock); art = t; }
  std::string status() const override { const int t = total, n = loaded; return n < t ? "Cargando " + std::to_string(t ? n * 100 / t : 0) + " %" : ""; }
  bool ready() const override {
    if (files.empty()) return true;
    const Kit* k = kits.get();
    if (!k || k->index != int(at(c_kit))) return false;
    for (const auto& p : k->pack) if (p && !p->ready) return false;
    return true;
  }
  int buses() const override { return 8; }
  std::vector<std::string> busNames() const override { return {"Mezcla", "Bombo", "Caja", "Charles", "Toms", "Platos", "Manos", "Sala"}; }

  std::string hint(int param, int option) const override {
    if (param == c_groove && option >= 0 && option < int(grooves.size())) { const Groove& g = grooves[size_t(option)]; return g.family + "|" + std::to_string(int(g.low)) + "–" + std::to_string(int(g.high)); }
    return {};
  }
  std::string keyName(int key) const override { for (const Pad& p : PADS) if (p.key == key) return p.name; return {}; }
  std::vector<Beat> beats(double& length) const override {
    const Groove& g = grooves[size_t(clamp(at(c_groove), 0, double(grooves.size() - 1)))];
    const int turns = int(at(c_fill)) == 0 ? 1 : int(at(c_fill)) == 1 ? 2 : 4;
    const double swing = at(p_shuffle) * 0.083;
    length = g.length * turns;
    std::vector<Beat> out;
    for (int t = 0; t < turns; t++) for (const Step& x : g.part[turns > 1 && t == turns - 1 ? 3 : int(at(c_amount))]) {
      const double odd = std::fabs(std::fmod(x.at * 4 + 0.001, 2) - 1) < 0.02 ? swing : 0;
      out.push_back({t * g.length + x.at + odd, x.key, clamp(x.vel * (0.45 + 0.75 * at(p_power)), 0.05, 1)});
    }
    return out;
  }

  void prepare(double sr, int block) override {
    Engine::prepare(sr, block);
    for (auto& h : hitsNow) end(h);
    glue.prepare(sr); press.prepare(sr); room.prepare(sr); hall.prepare(sr); warm.prepare(sr); center.prepare(sr, 5);
    thin.set(Biquad::HIGH, 85, 0, sr);
    snap();
  }
  void reset() override { prepare(rate, 0); for (auto& h : held) h = false; clock = 0; was = false; }
  void snap() { for (int i = 0; i < FIRST; i++) w[i] = at(i); for (int c = 0; c < CHANNELS; c++) for (int k = 0; k < k_COUNT; k++) s[c][k] = at(channelParam(c, k)); }

  // ---------- one hit ----------

  void end(Hit& h) { if (h.on && h.kit) h.kit->users--; h.on = false; h.kit = nullptr; }

  void noteOn(int key, double vel, int) override { strike(key, vel); held[key & 127] = true; }
  void noteOff(int key, int) override { held[key & 127] = false; }
  void control(int cc, double x) override {
    if (cc == 120 || cc == 123) for (auto& h : hitsNow) if (h.on) h.leave = 0.02;
    (void)x;
  }

  void strike(int key, double velocity) {
    Kit* kit = kits.get();
    if (!kit || key < 0 || key > 127 || !kit->pad[key]) return;
    const Piece& p = *kit->pad[key];
    const int c = kit->channel[key];
    const double life = w[p_human];
    const double vel = clamp(std::pow(clamp(velocity, 0.01, 1), w[p_force]), 0.01, 1);
    // A little of the hits beside this strength, so that two equal notes are never the same recording.
    const double pick = clamp(vel + (random() * 2 - 1) * 0.07 * life, 0.01, 0.999);
    const Piece::Layer* layer = &p.layers.back();
    for (const auto& l : p.layers) if (pick >= l.v0 && pick < l.v1) { layer = &l; break; }
    if (layer->takes.empty()) return;
    int take = int(random() * double(layer->takes.size()));
    if (take == lastTake[key] && layer->takes.size() > 1) take = (take + 1) % int(layer->takes.size());
    lastTake[key] = take;
    // A closed hat silences the open one, and a cymbal grabbed by hand, itself.
    if (c == HATS && key != 46 && key != 26) for (auto& h : hitsNow) if (h.on && h.channel == HATS && (h.key == 46 || h.key == 26)) h.leave = key == 44 ? 0.02 : 0.012;
    // Skins do not add up: what was still ringing gives way to the new blow.
    if (c != CYMBALS && c != HANDS) for (auto& h : hitsNow) if (h.on && h.key == key && h.leave == 0) h.leave = c == KICK ? 0.03 : 0.09;
    Hit* spare = nullptr;
    for (auto& h : hitsNow) { if (!h.on) { spare = &h; break; } if (!spare || h.born < spare->born) spare = &h; }
    end(*spare);
    Hit& h = *spare;
    h = Hit{};
    bool any = false;
    for (int m = 0; m < 3; m++) {
      const Zone* z = layer->takes[size_t(take)].mic[m];
      if (!z || !z->ready.load(std::memory_order_acquire)) continue;
      h.z[m] = z;
      h.pos[m] = 0;
      h.rate[m] = z->sound.rate / rate;
      h.gain[m] = z->gain;
      any = true;
    }
    if (!any) return;
    h.kit = kit;
    kit->users++;
    h.on = true;
    h.key = key;
    h.channel = c;
    h.born = ++age;
    h.tone = 0.9 * std::pow(vel, 1.6) * p.gain * (1 + (random() * 2 - 1) * 0.08 * life);
    h.tail = std::exp2((random() * 2 - 1) * 9 * life / 1200); // a few cents
    h.bright = (random() * 2 - 1) * 1.2 * life;
    hits[key & 127]++;
  }

  // ---------- the drummer ----------

  void drum(int n) {
    const int mode = int(at(c_play));
    const bool rolling = mode == 2 || (mode == 1 && transport.playing);
    if (!rolling) { was = false; clock = 0; return; }
    const Groove& g = grooves[size_t(clamp(at(c_groove), 0, double(grooves.size() - 1)))];
    if (g.length <= 0) return;
    const double beats = n / rate * transport.bpm / 60, from = transport.playing ? position : clock, to = from + beats;
    const int every = int(at(c_fill)) == 0 ? 0 : int(at(c_fill)) == 1 ? 2 : 4;
    const double swing = at(p_shuffle) * 0.083;
    for (double turn = std::floor((from - 1) / g.length); turn * g.length < to; turn++) {
      if (turn < 0) continue;
      const bool last = every && (int64_t(turn) + 1) % every == 0;
      for (const Step& x : g.part[last ? 3 : int(at(c_amount))]) {
        const double odd = std::fabs(std::fmod(x.at * 4 + 0.001, 2) - 1) < 0.02 ? swing : 0;
        const double t = turn * g.length + x.at + odd;
        if (t >= from && t < to) queue(x.key, clamp(x.vel * (0.45 + 0.75 * at(p_power)) * (1 + (random() * 2 - 1) * 0.1 * w[p_human]), 0.05, 1), (t - from) / beats * n);
      }
    }
    clock = to;
  }
  struct Due { int key; double vel; int at; };
  std::array<Due, 32> due;
  int dues = 0;
  void queue(int key, double vel, double at) { if (dues < 32) due[size_t(dues++)] = {key, vel, int(at)}; }

  void render(double* const* out, int n) override {
    const double follow = 1 - std::exp(-STEP / (0.015 * rate));
    position = transport.ppq;
    const bool apart = at(c_outs) > 0.5;
    for (int done = 0; done < n; done += STEP) {
      const int m = std::min(STEP, n - done);
      for (int i = 0; i < FIRST; i++) w[i] = i < p_cerca ? at(i) : w[i] + (at(i) - w[i]) * follow;
      for (int c = 0; c < CHANNELS; c++) for (int k = 0; k < k_COUNT; k++) s[c][k] += (at(channelParam(c, k)) - s[c][k]) * follow;
      dues = 0;
      drum(m);
      position += m / rate * transport.bpm / 60;
      for (int i = 0; i < dues; i++) strike(due[size_t(i)].key, due[size_t(i)].vel); // to the nearest 0.7 ms

      double ch[CHANNELS][2][STEP] = {}, amb[2][STEP] = {}, raw[2][STEP] = {}, dry[2][STEP] = {};
      for (auto& h : hitsNow) if (h.on) play(h, ch[h.channel], amb, raw, dry, m);

      // Channels: a tilt of the highs, some body, level and place.
      static constexpr double BODY[CHANNELS] = {62, 190, 400, 105, 500, 250};
      double mix[2][STEP] = {}, wet[2][STEP] = {};
      for (int c = 0; c < CHANNELS; c++) {
        const double* v = s[c];
        const double g = v[k_level] <= -59.9 ? 0 : db(v[k_level]);
        const double x = (v[k_pan] + 1) * PI / 4, l = g * std::min(1.0, std::cos(x) * std::sqrt(2.0)), r = g * std::min(1.0, std::sin(x) * std::sqrt(2.0));
        const bool toned = std::fabs(v[k_tone]) > 0.01, bodied = v[k_body] > 0.01;
        if (toned) tilt[c].set(Biquad::SHELF_HIGH, c == KICK ? 2200 : 4000, 0.7, rate, v[k_tone] * 12);
        if (bodied) bump[c].set(Biquad::PEAK, BODY[c], 0.9, rate, v[k_body] * 9);
        for (int i = 0; i < m; i++) {
          double a = ch[c][0][i], b = ch[c][1][i];
          if (toned) { a = tilt[c].run(0, a); b = tilt[c].run(1, b); }
          if (bodied) { a = bump[c].run(0, a); b = bump[c].run(1, b); }
          a *= l; b *= r;
          ch[c][0][i] = a; ch[c][1][i] = b;
          mix[0][i] += a; mix[1][i] += b;
          const double e = (c == KICK ? 0.25 : c == HATS ? 0.5 : 1) * v[k_send];
          wet[0][i] += a * e; wet[1][i] += b * e;
        }
      }
      // Kits recorded without room microphones get a room worked out here.
      const Kit* kit = kits.get();
      if (kit && !kit->room && (w[p_sala] > 0.004 || w[p_aplaste] > 0.004)) {
        double a[STEP], b[STEP];
        room.run(dry[0], dry[1], a, b, m, 0.12, 0.55, 0.35);
        for (int i = 0; i < m; i++) { amb[0][i] += a[i] * w[p_sala] * 1.6; amb[1][i] += b[i] * w[p_sala] * 1.6; raw[0][i] += a[i] * 1.6; raw[1][i] += b[i] * 1.6; }
      }
      if (w[p_aplaste] > 0.004) {
        for (int i = 0; i < m; i++) { raw[0][i] = thin.run(0, raw[0][i]); raw[1][i] = thin.run(1, raw[1][i]); }
        squash(raw[0], raw[1], m);
        for (int i = 0; i < m; i++) { amb[0][i] += raw[0][i] * w[p_aplaste]; amb[1][i] += raw[1][i] * w[p_aplaste]; }
      }
      for (int c = 0; c < 2; c++) for (int i = 0; i < m; i++) mix[c][i] += amb[c][i];
      glue.run(mix[0], mix[1], m, w[p_glue], 0.012, 0.11);
      warm.run(mix[0], mix[1], m, w[p_drive], 0, 0.55);
      double a[STEP] = {}, b[STEP] = {};
      if (w[p_reverb] > 0.004) { hall.run(wet[0], wet[1], a, b, m, 0.5, w[p_size], 0.45); for (int i = 0; i < m; i++) { a[i] *= w[p_reverb]; b[i] *= w[p_reverb]; mix[0][i] += a[i]; mix[1][i] += b[i]; } }
      const double gain = (w[p_volume] <= -59.9 ? 0 : db(w[p_volume])) * db(w[p_adjust]);
      for (int o = 0; o < BUSES * 2; o++) if (out[o]) std::fill(out[o] + done, out[o] + done + m, 0);
      for (int i = 0; i < m; i++) { out[0][done + i] = ceiling(center.run(0, mix[0][i]) * gain); out[1][done + i] = ceiling(center.run(1, mix[1][i]) * gain); }
      if (apart) {
        for (int c = 0; c < CHANNELS; c++) for (int k = 0; k < 2; k++) for (int i = 0; i < m; i++) out[(c + 1) * 2 + k][done + i] = ch[c][k][i] * gain;
        for (int i = 0; i < m; i++) { out[14][done + i] = (amb[0][i] + a[i]) * gain; out[15][done + i] = (amb[1][i] + b[i]) * gain; }
        std::fill(out[0] + done, out[0] + done + m, 0);
        std::fill(out[1] + done, out[1] + done + m, 0);
      }
    }
  }

 private:
  /** A compressor that never lets go, on the room only: small sounds come up between the blows. */
  double envelope = 0;
  void squash(double* a, double* b, int n) {
    const double fast = 1 - std::exp(-1 / (0.004 * rate)), slow = 1 - std::exp(-1 / (0.16 * rate));
    for (int i = 0; i < n; i++) {
      const double level = 20 * std::log10(std::max(std::fabs(a[i]), std::fabs(b[i])) + 1e-9), over = std::max(0.0, level + 38) * 0.93;
      envelope += (over - envelope) * (over > envelope ? fast : slow);
      const double g = db(17 - envelope);
      a[i] *= g; b[i] *= g;
    }
  }

  void play(Hit& h, double (*ch)[STEP], double (*amb)[STEP], double (*raw)[STEP], double (*dry)[STEP], int n) {
    const double* v = s[h.channel];
    const double tune = std::exp2(v[k_tune] / 12) * h.tail, mic[3] = {w[p_cerca], w[p_aire], w[p_sala]};
    const double decay = v[k_decay], cut = 0.44 - 0.32 * w[p_corte];
    bool alive = false;
    double level[STEP], door[STEP];
    double longest = 0;
    for (const Zone* z : h.z) if (z) longest = std::max(longest, z->sound.frames / z->sound.rate);
    const double fall = decay < 0.99 ? 1 / std::max(0.02, longest * 0.16 * decay) : 0, hold = 0.02 + 0.1 * decay;
    for (int i = 0; i < n; i++) {
      const double t = h.time + i / rate;
      double g = h.tone;
      if (fall > 0 && t > hold) g *= std::exp(-(t - hold) * fall);
      if (v[k_hit] > 0.01) g *= 1 + v[k_hit] * (2.2 * std::exp(-t / 0.006) - 0.25 * (1 - std::exp(-t / 0.02))); // more stick, a little less of the rest
      if (h.leave > 0) { h.fade += 1 / (h.leave * rate); g *= std::exp(-4 * h.fade); }
      level[i] = g;
      door[i] = w[p_corte] > 0.01 && h.channel != CYMBALS && t > cut ? std::exp(-(t - cut) / 0.007) : 1;
    }
    h.time += n / rate;
    if (h.fade > 2.2) { end(h); return; }
    for (int m = 0; m < 3; m++) {
      const Zone* z = h.z[m];
      if (!z) continue;
      const Sound& sound = z->sound;
      const int16_t* d = sound.data.data();
      const double step = h.rate[m] * tune, g = h.gain[m] / 32768.0, end = double(sound.frames);
      double pos = h.pos[m];
      const bool stereo = sound.channels == 2, simple = h.kit && !h.kit->room && m < 2;
      const double send = v[k_send];
      for (int i = 0; i < n && pos < end; i++, pos += step) {
        const size_t k = size_t(pos), a = k ? k - 1 : 0;
        const double f = pos - double(k);
        double l, r;
        if (stereo) { l = cubic(d[a * 2], d[k * 2], d[k * 2 + 2], d[k * 2 + 4], f); r = cubic(d[a * 2 + 1], d[k * 2 + 1], d[k * 2 + 3], d[k * 2 + 5], f); }
        else l = r = cubic(d[a], d[k], d[k + 1], d[k + 2], f);
        l *= g * level[i]; r *= g * level[i];
        if (m == 2) {
          l *= door[i] * send; r *= door[i] * send;
          amb[0][i] += l * mic[2]; amb[1][i] += r * mic[2];
          raw[0][i] += l; raw[1][i] += r;
        } else {
          ch[0][i] += l * mic[m]; ch[1][i] += r * mic[m];
          if (simple) { const double e = (m ? 1 : 0.35) * send * door[i]; dry[0][i] += l * e; dry[1][i] += r * e; }
        }
      }
      h.pos[m] = pos;
      if (pos < end) alive = true;
    }
    if (!alive) end(h);
  }
};

}  // namespace

std::unique_ptr<Engine> makeEngine() { return std::make_unique<Drums>(); }
const char* pluginName() { return "Nova Batería"; }
const char* pluginKind() { return "Instrument|Drum"; }

}  // namespace nova
