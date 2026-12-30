// «Nova Ampli»: pedals, valve amplifiers, loudspeakers and a second player, for guitars, basses, synths and voices.
#include "fx.h"

namespace nova {
namespace {

using Names = std::vector<std::string>;
#define NUMBERS(X) \
  X(gain, "Entrada", "Entrada", "dB", -24, 24, 0, 0) X(gate, "Puerta", "Entrada", "%", 0, 1, 0, 0) \
  X(push, "Pegada", "Pedal", "%", 0, 1, 0.4, 0) X(pushTone, "Tono", "Pedal", "%", 0, 1, 0.5, 0) X(pushLevel, "Nivel", "Pedal", "dB", -18, 18, 0, 0) \
  X(twin, "Doblar", "Salida", "%", 0, 1, 0, 0) X(mix, "Mezcla", "Salida", "%", 0, 1, 1, 0) X(out, "Ajuste", "Salida", "dB", -30, 24, 0, 0) \
  X(drive, "Ganancia", "Ampli", "%", 0, 1, 0.5, 0) X(low, "Graves", "Ampli", "dB", -12, 12, 0, 0) X(mid, "Medios", "Ampli", "dB", -12, 12, 0, 0) X(high, "Agudos", "Ampli", "dB", -12, 12, 0, 0) X(presence, "Presencia", "Ampli", "dB", -9, 9, 0, 0) X(power, "Potencia", "Ampli", "%", 0, 1, 0.3, 0) \
  X(mic, "Micro", "Caja", "%", 0, 1, 0.5, 0) X(far, "Distancia", "Caja", "%", 0, 1, 0.1, 0) \
  X(move, "Cantidad", "Movimiento", "%", 0, 1, 0, 0) X(moveRate, "Velocidad", "Movimiento", "Hz", 0.05, 10, 0.8, 1) \
  X(echo, "Eco", "Eco", "%", 0, 1, 0, 0) X(echoBack, "Repetir", "Eco", "%", 0, 0.9, 0.35, 0) X(echoTone, "Tono", "Eco", "%", 0, 1, 0.45, 0) \
  X(room, "Sala", "Sala", "%", 0, 1, 0, 0) X(roomSize, "Tamaño", "Sala", "s", 0.3, 8, 1.8, 1) X(roomTone, "Tono", "Sala", "%", 0, 1, 0.5, 0) \
  X(volume, "Volumen", "Fijo", "dB", -60, 12, 0, 0)
enum Id {
  c_pedal, c_model, c_cab, c_move, c_echoTime, c_roomType,
#define X(id, ...) p_##id,
  NUMBERS(X)
#undef X
  COUNT
};

/** How each amplifier is built: where it cuts the lows before the valves, what it pushes, how many valves and how hard. */
struct Model { double tight, hump, lift, from, to; int stages; double bias, soft, middle; };
constexpr Model MODELS[] = {
  {55, 1200, 2, 0.7, 5, 1, 0.1, 9000, 700},      // clean
  {90, 900, 5, 1.6, 34, 2, 0.22, 7500, 650},     // crunch
  {115, 850, 6, 4, 90, 3, 0.18, 6800, 750},      // high gain
  {150, 1100, 7, 6, 150, 3, 0.1, 7600, 550},     // modern metal
  {35, 700, 3, 1, 26, 2, 0.16, 5200, 500},       // bass
};
/** Loudspeakers as a chain of filters: [low cut, thump, its gain, box, its gain, bite, its gain, second bite, its gain, roll-off]. */
struct Cab { double cut, thump, thumpGain, box, boxGain, bite, biteGain, edge, edgeGain, roll; };
constexpr Cab CABS[] = {
  {20, 100, 0, 400, 0, 2500, 0, 4000, 0, 20000},          // none
  {82, 118, 5, 430, -5, 2700, 5.5, 4100, 3, 5400},        // 4×12 closed
  {74, 105, 4, 520, -3, 2200, 4.5, 3500, 1.5, 4700},      // 4×12 old
  {95, 150, 2, 360, -2, 3000, 5, 4600, 4, 6400},          // 2×12 open
  {130, 190, 3, 700, 2, 2400, 4, 3700, 0, 4300},          // 1×12 small
  {42, 68, 5, 330, -3, 1500, 2.5, 3200, 2, 4600},         // 8×10 bass
};

class AmpFx final : public Engine {
  static constexpr int STEP = 32;
  double v[COUNT] = {}, sr2 = 96000;
  Twice twice;
  Smooth clip[2], stage[3];
  Biquad pedalIn, pedalTone[3], tight, hump, between[3][2], tone[4], cab[7], split;
  Center center, inner;
  Line twin, dry[2], wall[2], bend[2];
  Echo echo;
  Reverb room;
  Glue sag;
  Biquad notch[4];
  double gateLevel = 0, gateOpen = 0, hold = 0, drift = 0, driftGoal = 0, spin = 0, octave = 1, lastLow = 0, comp = 0;
  Random random{41};
  double feed[2] = {};
  int lastPedal = -1, lastModel = -1;

  static Biquad made(Biquad::Kind k, double f, double q, double rate, double g = 0) { Biquad b; b.set(k, f, q, rate, g); return b; }
  static void retune(Biquad& to, Biquad::Kind k, double f, double q, double rate, double g = 0) { to.set(k, f, q, rate, g); }

  /** The filters that depend on the knobs. Also used to draw them. */
  void tones(Biquad (&t)[4], Biquad (&c)[7], double rate_, const double* x) const {
    const Model& m = MODELS[int(x[c_model])];
    t[0].set(Biquad::SHELF_LOW, 130, 0.7, rate_, x[p_low]);
    t[1].set(Biquad::PEAK, m.middle, 0.6, rate_, x[p_mid]);
    t[2].set(Biquad::SHELF_HIGH, 2600, 0.7, rate_, x[p_high]);
    t[3].set(Biquad::PEAK, 4400, 0.8, rate_, x[p_presence]);
    const Cab& k = CABS[int(x[c_cab])];
    const double near = x[p_mic] - 0.5, on = int(x[c_cab]) ? 1 : 0; // in the middle of the cone there is more edge and less body
    c[0].set(Biquad::HIGH, k.cut, 0.5, rate_);
    c[1].set(Biquad::PEAK, k.thump, 1.1, rate_, k.thumpGain - near * 3 * on);
    c[2].set(Biquad::PEAK, k.box, 0.9, rate_, k.boxGain);
    c[3].set(Biquad::PEAK, k.bite, 1.2, rate_, k.biteGain + near * 5 * on);
    c[4].set(Biquad::PEAK, k.edge, 2, rate_, k.edgeGain + near * 6 * on);
    const double roll = std::min(rate_ * 0.45, k.roll * (1 + near * 0.55 * on));
    c[5].set(Biquad::LOW, roll, 1.5, rate_);
    c[6].set(Biquad::LOW, roll * 1.12, -1, rate_);
  }

  double pedal(int ch, double x) {
    const double p = v[p_push];
    switch (int(v[c_pedal])) {
      case 1: { // green: leaves the lows out of the clipping and gives them back
        const double body = pedalIn.run(ch, x), y = clip[0].run(ch, body * (2 + p * p * 60), [](double a) { return std::tanh(a); }, [](double a) { return logcosh(a); });
        return pedalTone[0].run(ch, x - body + y * 0.55);
      }
      case 2: { // chainsaw: clipped twice, then a mountain of mids
        const double a = clip[0].run(ch, x * (12 + p * 160), [](double q) { return std::tanh(q); }, [](double q) { return logcosh(q); });
        const double b = clip[1].run(ch, pedalIn.run(ch, a) * 5, [](double q) { return std::tanh(q); }, [](double q) { return logcosh(q); });
        return pedalTone[2].run(ch, pedalTone[1].run(ch, pedalTone[0].run(ch, b))) * 0.22;
      }
      case 3: { // fuzz: lopsided and starved
        static const double z = std::tanh(0.45);
        const double y = clip[0].run(ch, x * (10 + p * 260), [](double q) { return std::tanh(q + 0.45) - z; }, [](double q) { return logcosh(q + 0.45) - z * q; });
        return pedalTone[0].run(ch, y) * 0.5;
      }
      default: return x;
    }
  }
  double valves(int ch, double x) {
    const Model& m = MODELS[int(v[c_model])];
    const double push = m.from * std::pow(m.to / m.from, v[p_drive]), z = std::tanh(m.bias);
    x = hump.run(ch, tight.run(ch, x)) * push;
    for (int k = 0; k < m.stages; k++) {
      x = stage[k].run(ch, x, [&](double a) { return std::tanh(a + m.bias) - z; }, [&](double a) { return logcosh(a + m.bias) - z * a; });
      if (k + 1 < m.stages) x = between[k][1].run(ch, between[k][0].run(ch, x)) * (k ? 2.2 : 3.4);
    }
    return x;
  }

 public:
  AmpFx() {
    const auto choice = [this](const char* id, const char* name, const char* group, Names o, int def) { Param p; p.id = id; p.name = name; p.group = group; p.options = std::move(o); p.def = def; params.push_back(std::move(p)); };
    const auto value = [this](const char* id, const char* name, const char* group, const char* unit, double lo, double hi, double def, bool log) { Param p; p.id = id; p.name = name; p.group = group; p.unit = unit; p.lo = lo; p.hi = hi; p.def = def; p.log = log; params.push_back(std::move(p)); };
    choice("pedal", "Pedal", "Pedal", {"Ninguno", "Empuje verde", "Motosierra", "Fuzz", "Octava abajo", "Compresor"}, 0);
    choice("modelo", "Ampli", "Ampli", {"Limpio", "Crujido", "Alta ganancia", "Metal moderno", "Bajo"}, 1);
    choice("caja", "Altavoz", "Caja", {"Sin caja", "4×12 cerrada", "4×12 vieja", "2×12 abierta", "1×12 pequeña", "8×10 de bajo"}, 1);
    choice("moveType", "Tipo", "Movimiento", {"Coro", "Fase", "Trémolo", "Palanca"}, 0);
    choice("echoTime", "Tiempo", "Eco", {"1/16", "1/8", "1/8.", "1/4", "1/4.", "1/2"}, 2);
    choice("roomType", "Tipo", "Sala", {"Sala", "Placa", "Catedral", "Abismo"}, 0);
#define X(id, name, group, unit, lo, hi, def, log) value(#id, name, group, unit, lo, hi, def, log);
    NUMBERS(X)
#undef X
    // In the order of the signal, with the way out next to the way in.
    seal();
    readPresets(resources() + L"sonidos.txt");
    if (!presets.empty()) usePreset(0);
  }
  bool effect() const override { return true; }
  int latency() const override { return Twice::LATE; }
  std::string extra() const override { return params[c_model].options[size_t(at(c_model))]; }

  bool curve(const std::string& group, double hz, double& g) const override {
    if (group != "Ampli" && group != "Caja") return false;
    double x[COUNT];
    for (int i = 0; i < COUNT; i++) x[i] = at(i);
    Biquad t[4], c[7];
    tones(t, c, 48000, x);
    g = 0;
    if (group == "Ampli") for (auto& f : t) g += f.gainAt(hz, 48000); else for (auto& f : c) g += f.gainAt(hz, 48000);
    return true;
  }

  void prepare(double sr, int block) override {
    Engine::prepare(sr, block);
    sr2 = sr * 2;
    for (int i = 0; i < COUNT; i++) v[i] = at(i);
    twin.size(size_t(sr * 0.1));
    for (auto& l : dry) l.size(size_t(Twice::LATE) + 8);
    for (auto& l : wall) l.size(size_t(sr * 0.05));
    for (auto& l : bend) l.size(size_t(sr * 0.06));
    echo.prepare(sr);
    room.prepare(sr);
    sag.prepare(sr);
    split.set(Biquad::LOW, 180, 0, sr);
    reset();
  }
  void reset() override {
    twice.clear();
    for (auto& s : clip) s.clear();
    for (auto& s : stage) s.clear();
    for (Biquad* b : {&pedalIn, &tight, &hump, &split}) b->clear();
    for (auto& b : pedalTone) b.clear();
    for (auto& b : tone) b.clear();
    for (auto& b : cab) b.clear();
    for (auto& b : notch) b.clear();
    for (auto& p : between) for (auto& b : p) b.clear();
    center.prepare(rate, 12);
    inner.prepare(rate, 18);
    gateLevel = gateOpen = hold = 0;
  }
  void noteOn(int, double, int) override {}
  void noteOff(int, int) override {}

  void render(double* const* out, int n) override {
    const double follow = 1 - std::exp(-STEP / (0.012 * rate));
    for (int done = 0; done < n; done += STEP) {
      const int m = std::min(STEP, n - done);
      const double *inL = input[0] + done, *inR = input[1] + done;
      double *L = out[0] + done, *R = out[1] + done, clean[2][STEP];
      double* ch[2] = {L, R};
      for (int i = 0; i < COUNT; i++) v[i] = i <= c_roomType ? at(i) : v[i] + (at(i) - v[i]) * follow;
      const Model& model = MODELS[int(v[c_model])];
      // Filters around the valves, at twice the rate.
      const int kind = int(v[c_pedal]);
      if (kind != lastPedal || int(v[c_model]) != lastModel) { // another curve and other filters: start them from rest
        lastPedal = kind; lastModel = int(v[c_model]);
        for (auto& s : clip) s.renew();
        for (auto& s : stage) s.renew();
      }
      if (kind == 1) { retune(pedalIn, Biquad::HIGH, 620, 0, sr2); retune(pedalTone[0], Biquad::LOW, 1800 * std::pow(5, v[p_pushTone]), 0, sr2); }
      else if (kind == 2) { retune(pedalIn, Biquad::HIGH, 90, 0, sr2); retune(pedalTone[0], Biquad::PEAK, 95, 0.9, sr2, 9); retune(pedalTone[1], Biquad::PEAK, 980, 1.1, sr2, 13); retune(pedalTone[2], Biquad::PEAK, 1300 + 500 * v[p_pushTone], 1.2, sr2, 4 + 9 * v[p_pushTone]); }
      else if (kind == 3) retune(pedalTone[0], Biquad::LOW, 900 * std::pow(9, v[p_pushTone]), 0, sr2);
      retune(tight, Biquad::HIGH, model.tight, 0, sr2);
      retune(hump, Biquad::PEAK, model.hump, 0.6, sr2, model.lift);
      for (int k = 0; k < 3; k++) { retune(between[k][0], Biquad::HIGH, model.tight * 0.8, 0, sr2); retune(between[k][1], Biquad::LOW, model.soft, 0, sr2); }
      tones(tone, cab, rate, v);

      const double lead = db(v[p_gain]), level = kind ? db(v[p_pushLevel]) : 1;
      const double shut = -78 + 48 * v[p_gate], rise = 1 - std::exp(-1 / (0.0015 * rate)), fall = 1 - std::exp(-1 / (0.05 * rate)), watch = std::exp(-1 / (0.012 * rate));
      for (int i = 0; i < m; i++) {
        double x[2] = {inL[i], inR[i]};
        dry[0].push(x[0]); dry[1].push(x[1]);
        clean[0][i] = dry[0].back(Twice::LATE + 1); clean[1][i] = dry[1].back(Twice::LATE + 1);
        const double loud = std::max(std::fabs(x[0]), std::fabs(x[1]));
        gateLevel = std::max(loud, gateLevel * watch);
        const double now = 20 * std::log10(gateLevel + 1e-9);
        if (now > shut + 4) hold = 0.03 * rate; else if (now > shut && gateOpen > 0.5) hold = std::max(hold, 1.0); else if (hold > 0) hold--;
        const double want = v[p_gate] < 0.005 || hold > 0 ? 1 : 0;
        gateOpen += (want - gateOpen) * (want > gateOpen ? rise : fall);
        if (kind == 4) { // an octave below: the wave flips every other cycle of its lows
          const double low = split.run(0, (x[0] + x[1]) * 0.5);
          if (low > 0 && lastLow <= 0) octave = -octave;
          lastLow = low;
          const double sub = std::fabs(low) * octave * 2.4 * v[p_push];
          for (double& s : x) s += sub;
        } else if (kind == 5) {
          const double over = std::max(0.0, now + 44 - 14 * (1 - v[p_push])) * 0.72 * v[p_push];
          comp += (over - comp) * (over > comp ? 0.004 : 0.0004);
          for (double& s : x) s *= db(-comp + 16 * v[p_push]);
        }
        for (int c = 0; c < 2; c++) {
          const double y = twice.run(c, x[c] * lead, [&](double a) { return valves(c, pedal(c, a) * level); });
          ch[c][i] = inner.run(c, y) * gateOpen;
        }
      }
      // Tone, the last valves that give way under the hand, and the loudspeaker.
      for (int c = 0; c < 2; c++) for (int i = 0; i < m; i++) { double y = ch[c][i]; for (auto& f : tone) y = f.run(c, y); ch[c][i] = y; }
      sag.run(L, R, m, v[p_power] * 0.6, 0.012, 0.12);
      const double heat = 0.5 + v[p_power] * 1.6;
      for (int c = 0; c < 2; c++) for (int i = 0; i < m; i++) {
        double y = std::tanh(ch[c][i] * heat) / heat;
        for (auto& f : cab) y = f.run(c, y);
        wall[c].push(y);
        // A microphone further away hears the floor and the wall too.
        const double back = wall[c].back(rate * (c ? 0.0117 : 0.0103)) * 0.5 - wall[c].back(rate * (c ? 0.0171 : 0.0189)) * 0.35 + wall[1 - c].back(rate * 0.0283) * 0.3;
        ch[c][i] = y * (1 - 0.3 * v[p_far]) + back * v[p_far];
      }
      movement(L, R, m);
      if (v[p_twin] > 0.004) for (int i = 0; i < m; i++) { // the second player: a little late and never quite in tune
        if ((i & 15) == 0) { if (random() < 0.0006 * 48000 / rate * 16) driftGoal = random(); drift += (driftGoal - drift) * 0.0009; }
        const double a = L[i], b = R[i], both = (a + b) * 0.5;
        twin.push(both);
        const double other = twin.back(rate * (0.013 + 0.012 * drift)), w = v[p_twin];
        L[i] = a * (1 - w) + (a * 0.98 + other * 0.14) * w;
        R[i] = b * (1 - w) + (other * 1.05 + a * 0.05) * w;
      }
      static constexpr double BEAT[6] = {0.25, 0.5, 0.75, 1, 1.5, 2};
      echo.run(L, R, m, v[p_echo], BEAT[int(v[c_echoTime])] * 60 / std::max(20.0, transport.bpm), v[p_echoBack], v[p_echoTone], 0.25);
      if (v[p_room] > 0.004) {
        double a[STEP], b[STEP];
        static constexpr double SIZE[4] = {0.22, 0.4, 0.85, 1}, DARK[4] = {0.55, 0.2, 0.62, 0.95};
        const int type = int(v[c_roomType]);
        room.run(L, R, a, b, m, SIZE[type], v[p_roomSize], clamp(DARK[type] + (0.5 - v[p_roomTone]) * 0.9, 0, 1));
        for (int i = 0; i < m; i++) { L[i] += a[i] * 0.9 * v[p_room]; R[i] += b[i] * 0.9 * v[p_room]; }
      }
      const double g = db(v[p_out]) * 0.5, last = v[p_volume] <= -59.9 ? 0 : db(v[p_volume]), wet = std::sin(v[p_mix] * PI / 2), keep = std::cos(v[p_mix] * PI / 2);
      for (int c = 0; c < 2; c++) for (int i = 0; i < m; i++) ch[c][i] = ceiling((center.run(c, ch[c][i]) * g * wet + clean[c][i] * keep) * last);
    }
  }

 private:
  void movement(double* L, double* R, int m) {
    if (v[p_move] < 0.004) { for (int i = 0; i < m; i++) { bend[0].push(L[i]); bend[1].push(R[i]); } return; }
    const double w = v[p_move];
    double* ch[2] = {L, R};
    const int type = int(v[c_move]);
    if (type == 1) for (int k = 0; k < 4; k++) notch[k].set(Biquad::ALL, 260 * std::pow(3.1, 0.5 * k + 1.1 * (0.5 + 0.5 * std::sin(2 * PI * spin))), 0.7, rate);
    for (int i = 0; i < m; i++) {
      spin += v[p_moveRate] / rate;
      spin -= std::floor(spin);
      for (int c = 0; c < 2; c++) {
        const double x = ch[c][i], wave = std::sin(2 * PI * (spin + (c ? 0.25 : 0)));
        bend[c].push(x);
        if (type == 0) ch[c][i] = x * (1 - 0.35 * w) + bend[c].back(rate * (0.011 + 0.0032 * wave)) * 0.75 * w;
        else if (type == 1) { double y = x + feed[c] * 0.45 * w; for (auto& f : notch) y = f.run(c, y); feed[c] = std::tanh(y); ch[c][i] = x + (y - x) * 0.5 * w; }
        else if (type == 2) ch[c][i] = x * (1 - w * (0.5 + 0.5 * std::sin(2 * PI * spin)));
        else ch[c][i] = bend[c].back(rate * (0.012 + 0.0095 * w * std::sin(2 * PI * spin))); // the arm of the guitar, up and down
      }
    }
  }
};

}  // namespace

std::unique_ptr<Engine> makeEngine() { return std::make_unique<AmpFx>(); }
const char* pluginName() { return "Nova Ampli"; }
const char* pluginKind() { return "Fx|Distortion"; }

}  // namespace nova
