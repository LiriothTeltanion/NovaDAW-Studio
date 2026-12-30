// «Nova Espacio»: echoes, rooms that never end, octaves that rise inside them and a guitar arm for anything.
#include "fx.h"

namespace nova {
namespace {

using Names = std::vector<std::string>;
#define NUMBERS(X) \
  X(echo, "Eco", "Eco", "%", 0, 1, 0.3, 0) X(echoBack, "Repetir", "Eco", "%", 0, 0.95, 0.4, 0) X(echoTone, "Tono", "Eco", "%", 0, 1, 0.5, 0) X(echoWow, "Cinta", "Eco", "%", 0, 1, 0.2, 0) \
  X(room, "Sala", "Sala", "%", 0, 1, 0.5, 0) X(roomSize, "Tamaño", "Sala", "s", 0.3, 20, 3, 1) X(roomTone, "Tono", "Sala", "%", 0, 1, 0.5, 0) X(roomWait, "Espera", "Sala", "ms", 0, 250, 12, 0) \
  X(shine, "Brillo", "Octavas", "%", 0, 1, 0, 0) X(shineBack, "Vuelta", "Octavas", "%", 0, 0.95, 0.4, 0) \
  X(arm, "Cantidad", "Palanca", "%", 0, 1, 0, 0) X(armRate, "Velocidad", "Palanca", "Hz", 0.05, 8, 0.6, 1) \
  X(wide, "Conjunto", "Conjunto", "%", 0, 1, 0, 0) X(wideRate, "Velocidad", "Conjunto", "Hz", 0.05, 6, 0.5, 1) \
  X(warm, "Calor", "Calor", "%", 0, 1, 0, 0) X(warmTone, "Tono", "Calor", "%", 0, 1, 0.5, 0) \
  X(duck, "Agachar", "Salida", "%", 0, 1, 0, 0) X(low, "Sin graves", "Salida", "Hz", 20, 800, 120, 1) X(mix, "Mezcla", "Salida", "%", 0, 1, 0.4, 0) X(out, "Ajuste", "Salida", "dB", -30, 24, 0, 0) \
  X(volume, "Volumen", "Fijo", "dB", -60, 12, 0, 0)
enum Id {
  c_echoTime, c_roomType, c_freeze, c_shine, c_warmType,
#define X(id, ...) p_##id,
  NUMBERS(X)
#undef X
  COUNT
};

/** Plays what just went by at another speed, with two heads that take turns. */
struct Shift {
  Line line;
  double at = 0, rate = 48000;
  void prepare(double sr) { rate = sr; line.size(size_t(sr * 0.2)); at = 0; }
  double run(double x, double ratio) {
    line.push(x);
    const double span = rate * 0.085;
    at += (1 - ratio) / span;
    at -= std::floor(at);
    double y = 0;
    for (int k = 0; k < 2; k++) { double p = at + k * 0.5; p -= std::floor(p); y += line.back(2 + p * span) * std::sin(PI * p) * std::sin(PI * p); }
    return y;
  }
};

class Space final : public Engine {
  static constexpr int STEP = 32;
  double v[COUNT] = {};
  Echo echo;
  Reverb room;
  Backwards backwards;
  Shift shift[2];
  Biquad cut, dark, air;
  Center center;
  Wide wide;
  Warm warm;
  Line arm[2], wait[2];
  double spin = 0, follow = 0, last[2][STEP] = {}, frozen = 0;

 public:
  Space() {
    const auto choice = [this](const char* id, const char* name, const char* group, Names o, int def) { Param p; p.id = id; p.name = name; p.group = group; p.options = std::move(o); p.def = def; params.push_back(std::move(p)); };
    const auto value = [this](const char* id, const char* name, const char* group, const char* unit, double lo, double hi, double def, bool log) { Param p; p.id = id; p.name = name; p.group = group; p.unit = unit; p.lo = lo; p.hi = hi; p.def = def; p.log = log; params.push_back(std::move(p)); };
    choice("echoTime", "Tiempo", "Eco", {"1/16", "1/8t", "1/8", "1/8.", "1/4", "1/4.", "1/2", "1/1"}, 3);
    choice("roomType", "Tipo", "Sala", {"Sala", "Placa", "Catedral", "Abismo", "Al revés"}, 2);
    choice("congelar", "Congelar", "Octavas", {"No", "Sí"}, 0);
    choice("shineType", "Intervalo", "Octavas", {"Octava arriba", "Quinta arriba", "Octava abajo"}, 0);
    choice("warmType", "Tipo", "Calor", {"Cinta", "Válvula", "Duro"}, 0);
#define X(id, name, group, unit, lo, hi, def, log) value(#id, name, group, unit, lo, hi, def, log);
    NUMBERS(X)
#undef X
    seal();
    readPresets(resources() + L"sonidos.txt");
    if (!presets.empty()) usePreset(0);
  }
  bool effect() const override { return true; }
  std::string extra() const override { return params[c_roomType].options[size_t(at(c_roomType))]; }

  void prepare(double sr, int block) override {
    Engine::prepare(sr, block);
    for (int i = 0; i < COUNT; i++) v[i] = at(i);
    echo.prepare(sr); room.prepare(sr); backwards.prepare(sr); wide.prepare(sr); warm.prepare(sr);
    for (int c = 0; c < 2; c++) { shift[c].prepare(sr); arm[c].size(size_t(sr * 0.06)); wait[c].size(size_t(sr * 0.3)); }
    reset();
  }
  void reset() override {
    center.prepare(rate, 8);
    cut.clear(); dark.clear(); air.clear();
    dark.set(Biquad::LOW, 7200, 0, rate);
    follow = 0;
    std::memset(last, 0, sizeof last);
  }
  void noteOn(int, double, int) override {}
  void noteOff(int, int) override {}

  void render(double* const* out, int n) override {
    const double glide = 1 - std::exp(-STEP / (0.012 * rate));
    for (int done = 0; done < n; done += STEP) {
      const int m = std::min(STEP, n - done);
      const double* in[2] = {input[0] + done, input[1] + done};
      double *L = out[0] + done, *R = out[1] + done, x[2][STEP], e[2][STEP], r[2][STEP] = {};
      double* ch[2] = {L, R};
      for (int i = 0; i < COUNT; i++) v[i] = i <= c_warmType ? at(i) : v[i] + (at(i) - v[i]) * glide;
      cut.set(Biquad::HIGH, v[p_low], -3, rate);
      const double depth = v[p_arm] * v[p_arm];
      for (int i = 0; i < m; i++) {
        spin += v[p_armRate] / rate;
        spin -= std::floor(spin);
        for (int c = 0; c < 2; c++) { arm[c].push(cut.run(c, in[c][i])); x[c][i] = depth > 1e-4 ? arm[c].back(rate * (0.016 + 0.0135 * depth * std::sin(2 * PI * (spin + c * 0.04)))) : arm[c].back(1); }
      }
      wide.run(x[0], x[1], m, v[p_wide], v[p_wideRate]);
      warm.run(x[0], x[1], m, v[p_warm], int(v[c_warmType]), v[p_warmTone]);
      std::memcpy(e, x, sizeof e);
      static constexpr double BEAT[8] = {0.25, 1.0 / 3, 0.5, 0.75, 1, 1.5, 2, 4};
      echo.run(e[0], e[1], m, v[p_echo], BEAT[int(v[c_echoTime])] * 60 / std::max(20.0, transport.bpm), v[p_echoBack], v[p_echoTone], v[p_echoWow]);

      // The room hears the sound, its echoes and its own tail an octave away.
      const bool freeze = v[c_freeze] > 0.5;
      frozen += ((freeze ? 1 : 0) - frozen) * 0.02;
      static constexpr double RATIO[3] = {2, 1.5, 0.5};
      double w[2][STEP];
      for (int c = 0; c < 2; c++) for (int i = 0; i < m; i++) {
        const double tail = v[p_shine] > 0.004 ? dark.run(c, shift[c].run(std::tanh(last[c][i] * v[p_shineBack] + x[c][i] * 0.5), RATIO[int(v[c_shine])])) * v[p_shine] * 1.3 : 0;
        wait[c].push(e[c][i] * (1 - frozen) + tail * (1 - frozen));
        w[c][i] = wait[c].back(1 + v[p_roomWait] * 0.001 * rate);
      }
      const int type = int(v[c_roomType]);
      if (type == 4) backwards.run(w[0], w[1], r[0], r[1], m, v[p_roomSize], v[p_roomTone]);
      else {
        static constexpr double SIZE[4] = {0.22, 0.4, 0.85, 1}, DARK[4] = {0.55, 0.2, 0.62, 0.95};
        room.run(w[0], w[1], r[0], r[1], m, SIZE[type], freeze ? 1e4 : v[p_roomSize], freeze ? 0 : clamp(DARK[type] + (0.5 - v[p_roomTone]) * 0.9, 0, 1));
      }
      std::memcpy(last, r, sizeof last);
      const double g = db(v[p_out]), end = v[p_volume] <= -59.9 ? 0 : db(v[p_volume]), wet = std::sin(v[p_mix] * PI / 2), keep = std::cos(v[p_mix] * PI / 2);
      const double up = 1 - std::exp(-1 / (0.004 * rate)), down = 1 - std::exp(-1 / (0.25 * rate));
      for (int i = 0; i < m; i++) {
        const double loud = std::min(1.0, (std::fabs(in[0][i]) + std::fabs(in[1][i])) * 2.4);
        follow += (loud - follow) * (loud > follow ? up : down);
        const double leave = 1 - v[p_duck] * 0.92 * follow; // steps aside while the source speaks
        for (int c = 0; c < 2; c++) {
          const double y = ((e[c][i] - x[c][i]) + (v[p_echo] < 0.004 && v[p_room] < 0.004 ? x[c][i] : 0) + r[c][i] * v[p_room] * 1.25) * leave;
          // The arm, the chorus and the warmth change the sound itself, so part of it comes through with them.
          const double self = x[c][i] * clamp(v[p_arm] + v[p_wide] + v[p_warm], 0, 1) * 0.7;
          ch[c][i] = ceiling((center.run(c, y + self) * g * wet + in[c][i] * keep) * end);
        }
      }
    }
  }
};

}  // namespace

std::unique_ptr<Engine> makeEngine() { return std::make_unique<Space>(); }
const char* pluginName() { return "Nova Espacio"; }
const char* pluginKind() { return "Fx|Reverb"; }

}  // namespace nova
