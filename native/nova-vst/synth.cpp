// «Nova Sintes»: the ten synthesizers of the app as one instrument, with their filters, their matrix and their effects.
#include "fx.h"
#include "operators.h"

namespace nova {
namespace {

using Names = std::vector<std::string>;
const Names ENGINES = {"Clásico", "Neón", "Grave", "Prisma", "Pliegue", "Madera", "Niebla", "Operador", "Cuerda", "Válvula"};
enum { CLASICO, NEON, GRAVE, PRISMA, PLIEGUE, MADERA, NIEBLA, OPERADOR, CUERDA, VALVULA };
const Names WAVES4 = {"Seno", "Triángulo", "Sierra", "Cuadrada"};
const Names LFO5 = {"Seno", "Triángulo", "Sierra", "Cuadrada", "Azar", "Escalones"};
const Names BEATS = {"1/16", "1/8", "1/8.", "1/4", "1/4.", "1/2"};

// id, name, group, unit, lowest, highest, default, logarithmic
#define NUMBERS(X) \
  X(octave, "Octava", "Osciladores", "n", -3, 3, 0, 0) X(mix, "Mezcla", "Osciladores", "%", 0, 1, 0.5, 0) \
  X(semi2, "Semitonos 2", "Osciladores", "st", -24, 24, 0, 0) X(fine2, "Fino 2", "Osciladores", "cents", -50, 50, 7, 0) \
  X(detune, "Desafinar", "Osciladores", "cents", 0, 50, 8, 0) X(voices, "Voces", "Osciladores", "n", 1, 7, 7, 0) \
  X(spread, "Apertura", "Osciladores", "%", 0, 1, 0.5, 0) X(width, "Ancho", "Osciladores", "%", 0, 1, 0.4, 0) \
  X(sub, "Subgrave", "Osciladores", "%", 0, 1, 0, 0) X(noise, "Ruido", "Osciladores", "%", 0, 1, 0, 0) \
  X(morph, "Forma", "Tabla", "%", 0, 1, 0.3, 0) X(morphEnv, "Recorrido", "Tabla", "", -1, 1, 0.4, 0) X(morphTime, "Tiempo", "Tabla", "s", 0.02, 4, 0.6, 1) \
  X(punch, "Golpe", "808", "%", 0, 1, 0.5, 0) X(punchTime, "Caída", "808", "s", 0.01, 0.2, 0.045, 1) X(slide, "Deslizar", "808", "ms", 0, 400, 0, 0) X(grit, "Armónicos", "808", "%", 0, 1, 0.3, 0) \
  X(ratio, "Relación", "FM", "×", 0.25, 14, 2, 0) X(index, "Modulación", "FM", "%", 0, 1, 0.35, 0) X(indexDecay, "Caída", "FM", "s", 0.02, 4, 0.5, 1) \
  X(indexHold, "Mantener", "FM", "%", 0, 1, 0.3, 0) X(ratio2, "Relación 2", "FM", "×", 0.25, 16, 7, 0) X(mix2, "Segundo par", "FM", "%", 0, 1, 0, 0) \
  X(hardness, "Baqueta", "Láminas", "%", 0, 1, 0.5, 0) X(ring, "Resonancia", "Láminas", "×", 0.2, 3, 1, 0) X(tremRate, "Aspas", "Láminas", "Hz", 0, 9, 0, 0) \
  X(blur, "Difusión", "Nube", "%", 0, 1, 0.4, 0) X(color, "Color", "Nube", "%", 0, 1, 0.5, 0) \
  X(fmIndex, "Brillo", "Operadores", "×", 0, 2, 1, 0) X(fmFeedback, "Realimentar", "Operadores", "×", 0, 2, 1, 0) X(fmMetal, "Metal", "Operadores", "%", 0, 1, 0, 0) \
  X(fmTime, "Tiempos", "Operadores", "×", 0.1, 4, 1, 1) X(fmRate, "Vaivén", "Operadores", "Hz", 0.05, 40, 5, 1) X(fmDelay, "Espera", "Operadores", "s", 0, 4, 0, 0) \
  X(fmVib, "Vibrato", "Operadores", "cents", 0, 400, 0, 0) X(fmTrem, "Trémolo", "Operadores", "%", 0, 1, 0, 0) \
  X(body, "Caja", "Cuerdas", "%", 0, 1, 0.5, 0) \
  X(cutoff, "Corte", "Filtro", "Hz", 60, 18000, 1800, 1) X(resonance, "Resonancia", "Filtro", "", 0.1, 18, 1, 1) X(envAmount, "Envolvente", "Filtro", "%", 0, 1, 0.4, 0) \
  X(filterDecay, "Caída", "Filtro", "s", 0.02, 4, 0.25, 1) X(drive, "Saturar", "Filtro", "%", 0, 1, 0, 0) X(push, "Empuje", "Filtro", "%", 0, 1, 0, 0) \
  X(velTone, "Fuerza", "Filtro", "%", 0, 1, 0.45, 0) X(track, "Teclado", "Filtro", "%", 0, 1, 0, 0) \
  X(attack, "Ataque", "Volumen", "s", 0.001, 8, 0.005, 1) X(decay, "Caída", "Volumen", "s", 0.01, 8, 0.25, 1) X(sustain, "Sostén", "Volumen", "%", 0, 1, 0.6, 0) \
  X(release, "Final", "Volumen", "s", 0.01, 10, 0.25, 1) X(velSens, "Fuerza", "Volumen", "%", 0, 1, 0.6, 0) X(level, "Nivel", "Volumen", "×", 0.02, 12, 1, 1) \
  X(envA, "Ataque", "Envolvente 2", "s", 0.002, 8, 0.01, 1) X(envD, "Caída", "Envolvente 2", "s", 0.01, 8, 0.5, 1) X(envS, "Sostén", "Envolvente 2", "%", 0, 1, 0, 0) X(envR, "Final", "Envolvente 2", "s", 0.01, 8, 0.4, 1) \
  X(lfoRate, "Velocidad", "Vaivén 1", "Hz", 0.02, 20, 4, 1) X(lfoDepth, "Cantidad", "Vaivén 1", "%", 0, 1, 0, 0) \
  X(lfo2Rate, "Velocidad", "Vaivén 2", "Hz", 0.02, 20, 0.5, 1) X(lfo2Fade, "Entrada", "Vaivén 2", "s", 0, 4, 0, 0) \
  X(drift, "Deriva", "Tocar", "%", 0, 1, 0.2, 0) X(glide, "Portamento", "Tocar", "s", 0, 1, 0, 0) X(copies, "Copias", "Tocar", "n", 1, 5, 1, 0) X(copyWide, "Ancho copias", "Tocar", "%", 0, 1, 0.4, 0) \
  X(amp, "Amplificador", "Calor", "%", 0, 1, 0, 0) X(warm, "Calor", "Calor", "%", 0, 1, 0, 0) X(warmTone, "Tono", "Calor", "%", 0, 1, 0.5, 0) \
  X(wide, "Conjunto", "Conjunto", "%", 0, 1, 0, 0) X(wideRate, "Velocidad", "Conjunto", "Hz", 0.05, 6, 0.5, 1) \
  X(echo, "Eco", "Eco", "%", 0, 1, 0, 0) X(echoBack, "Repetir", "Eco", "%", 0, 0.9, 0.35, 0) X(echoTone, "Tono", "Eco", "%", 0, 1, 0.45, 0) X(echoWow, "Cinta", "Eco", "%", 0, 1, 0.25, 0) \
  X(room, "Sala", "Sala", "%", 0, 1, 0, 0) X(roomSize, "Tamaño", "Sala", "s", 0.3, 8, 2, 1) X(roomTone, "Tono", "Sala", "%", 0, 1, 0.5, 0) \
  X(out, "Ajuste", "Salida", "dB", -30, 24, 0, 0) X(volume, "Volumen", "Fijo", "dB", -60, 6, 0, 0)
// id, name, group, options, default
#define CHOICES(X) \
  X(motor, "Motor", "Motor", ENGINES, 1) X(wave, "Onda 1", "Osciladores", WAVES4, 2) X(wave2, "Onda 2", "Osciladores", WAVES4, 2) \
  X(table, "Tabla", "Tabla", (Names{"Sierra", "Hueco", "Voz", "Metal", "Digital", "Tubos"}), 0) \
  X(material, "Material", "Láminas", (Names{"Marimba", "Vibráfono", "Kalimba", "Pailas", "Vidrio", "Campana", "Balafón"}), 0) \
  X(cloud, "Nube", "Nube", (Names{"Coro", "Cuerdas", "Cristal", "Abismo", "Aire"}), 0) X(fmWave, "Onda vaivén", "Operadores", (Names{"Seno", "Triángulo", "Sierra", "Cuadrada", "Azar"}), 0) \
  X(filter, "Carácter", "Filtro", (Names{"Limpio", "Escalera", "Ácido", "Vocal", "Fase"}), 0) X(filterType, "Tipo", "Filtro", (Names{"Paso bajo", "Paso alto", "Paso banda"}), 0) \
  X(lfoWave, "Onda", "Vaivén 1", LFO5, 0) X(lfoTarget, "Destino", "Vaivén 1", (Names{"Tono", "Corte", "Volumen", "Lados"}), 1) X(lfo2Wave, "Onda", "Vaivén 2", LFO5, 0) \
  X(solo, "Una voz", "Tocar", (Names{"No", "Sí"}), 0) X(warmType, "Tipo", "Calor", (Names{"Cinta", "Válvula", "Duro"}), 0) \
  X(echoTime, "Tiempo", "Eco", BEATS, 2) X(roomType, "Tipo", "Sala", (Names{"Sala", "Placa", "Catedral", "Abismo", "Inversa"}), 0)

enum Id {
#define X(id, ...) c_##id,
  CHOICES(X)
#undef X
#define X(id, ...) p_##id,
  NUMBERS(X)
#undef X
  COUNT
};
/** The settings as the voices read them: chosen options as they are and numbers gliding to where the knobs are. */
struct Settings { double v[COUNT]; };

struct Route { int from, to, via; double amount; };
enum { LFO1, LFO2, ENV, FORCE, NOTE, LUCK, WHEEL, PRESS, SOURCES };
enum { PITCH, CUTOFF, RESONANCE, LEVEL, PAN, SHAPE, TARGETS };
struct Patch { std::atomic<int> users{0}; std::vector<Route> routes; FmPatch fm; };

// ---------- clouds ----------

constexpr int CLOUD = 131072; // 2.7 s at 48 kHz; the loop is seamless by construction
constexpr int CLOUD_LOW = 21, CLOUD_ZONES = 30;
struct Cloud {
  std::atomic<int> users{0};
  int key = -1;
  std::vector<float> zone[CLOUD_ZONES];
  std::atomic<bool> ready[CLOUD_ZONES]{};
};
void fft(std::vector<double>& re, std::vector<double>& im) {
  const size_t n = re.size();
  for (size_t i = 1, j = 0; i < n; i++) {
    size_t bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { std::swap(re[i], re[j]); std::swap(im[i], im[j]); }
  }
  std::vector<double> c(n / 2), s(n / 2);
  for (size_t k = 0; k < n / 2; k++) { c[k] = std::cos(2 * PI * double(k) / double(n)); s[k] = std::sin(2 * PI * double(k) / double(n)); }
  for (size_t size = 2; size <= n; size <<= 1) {
    const size_t half = size / 2, step = n / size;
    for (size_t i = 0; i < n; i += size) for (size_t k = 0; k < half; k++) {
      const size_t a = i + k, b = a + half;
      const double x = re[b] * c[k * step] - im[b] * s[k * step], z = re[b] * s[k * step] + im[b] * c[k * step];
      re[b] = re[a] - x; im[b] = im[a] - z;
      re[a] += x; im[a] += z;
    }
  }
}
double formant(double f, std::initializer_list<std::array<double, 3>> list) { double sum = 0; for (auto& [c, w, a] : list) sum += a * std::exp(-((f - c) / w) * ((f - c) / w)); return sum; }
double cloudLevel(int cloud, int h, double f) {
  const auto pick = [h](std::initializer_list<std::pair<int, double>> l, double other) { for (auto& [k, v] : l) if (k == h) return v; return other; };
  switch (cloud) {
    case 0: return (0.12 + formant(f, {{620, 170, 1}, {1050, 200, 0.7}, {2600, 380, 0.35}, {3300, 420, 0.2}})) / std::pow(h, 0.55);
    case 1: return (1 / std::pow(h, 1.05)) * (0.7 + formant(f, {{480, 220, 0.6}, {1400, 500, 0.7}, {2900, 700, 0.6}}));
    case 2: return pick({{1, 1}, {2, 0.5}, {4, 0.5}, {6, 0.22}, {8, 0.35}, {12, 0.18}, {16, 0.2}}, 0.01);
    case 3: return 1 / std::pow(h, 1.9) + pick({{3, 0.12}, {5, 0.08}, {7, 0.07}, {11, 0.05}}, 0);
    default: return (h == 1 ? 0.8 : 0.35 / std::pow(h, 0.7)) * (0.5 + formant(f, {{3500, 1600, 0.9}}));
  }
}
/** A spectrum with every harmonic smeared and random phases: its inverse transform is a perfect loop, and its two parts are free stereo. */
std::vector<float> makeCloud(int cloud, int midi, double blur, double color, double sr) {
  static constexpr int LETTERS[5] = {4, 7, 7, 6, 4};
  std::vector<double> re(CLOUD, 0), im(CLOUD, 0);
  const double f0 = hertz(midi), cents = 6 + blur * 90, tilt = 0.9 - color * 1.3;
  Random random(uint32_t(midi * 131 + LETTERS[cloud] * 977));
  for (int h = 1; h <= 60; h++) {
    const double f = f0 * h;
    if (f > std::min(15000.0, sr * 0.42)) break;
    const double amp = cloudLevel(cloud, h, f) * std::pow(h, -tilt);
    const double width = std::max(1.5, (std::exp2(cents / 1200) - 1) * f * std::pow(h, cloud == 4 ? 0.35 : 0.1) * CLOUD / sr), center = f * CLOUD / sr;
    for (int k = std::max(1, int(center - width * 3)); k <= center + width * 3 && k < CLOUD; k++) {
      const double a = amp / std::sqrt(width) * std::exp(-((k - center) / width) * ((k - center) / width)), p = random() * 2 * PI;
      re[size_t(k)] += a * std::cos(p);
      im[size_t(k)] += a * std::sin(p);
    }
  }
  fft(re, im);
  double power = 0;
  for (size_t i = 0; i < CLOUD; i++) power += re[i] * re[i] + im[i] * im[i];
  const double g = 0.24 / std::sqrt(power / CLOUD / 2);
  std::vector<float> out((CLOUD + 4) * 2);
  for (size_t i = 0; i < CLOUD + 4; i++) { out[i * 2] = float(re[i % CLOUD] * g); out[i * 2 + 1] = float(im[i % CLOUD] * g); }
  return out;
}

// ---------- slow signals ----------

struct Lfo {
  double phase = 0, from = 0, to = 0;
  Random random{1};
  void start(uint32_t seed) { random = Random(seed); phase = 0; from = random() * 2 - 1; to = random() * 2 - 1; }
  double step(int shape, double turns) {
    const double x = phase;
    phase += turns;
    if (phase >= 1) { phase -= std::floor(phase); from = to; to = random() * 2 - 1; }
    switch (shape) {
      case 1: return 1 - 4 * std::fabs(std::fmod(x + 0.25, 1) - 0.5);
      case 2: return 1 - 2 * x;
      case 3: return x < 0.5 ? 1 : -1;
      case 4: return from + (to - from) * (0.5 - 0.5 * std::cos(PI * x));
      case 5: return from;
      default: return std::sin(2 * PI * x);
    }
  }
};

// ---------- one voice ----------

constexpr int STEP = 16, COPIES = 5, LOOP = 8192;
constexpr double MODES[7][8][3] = { // frequency, level and seconds to fade of each way of vibrating
  {{1, 1, 0.9}, {3.93, 0.32, 0.22}, {9.4, 0.12, 0.07}}, {{1, 1, 3.6}, {3.99, 0.28, 1.3}, {10.1, 0.1, 0.35}},
  {{1, 1, 1.4}, {2.01, 0.12, 0.5}, {5.42, 0.24, 0.25}, {12.2, 0.12, 0.08}}, {{1, 1, 1.5}, {2.003, 0.75, 1.1}, {2.99, 0.3, 0.7}, {4.02, 0.24, 0.5}, {5.36, 0.1, 0.25}},
  {{1, 1, 2.6}, {2.76, 0.42, 1.5}, {5.4, 0.26, 0.8}, {8.93, 0.13, 0.4}},
  {{0.5, 0.4, 5}, {1, 1, 4}, {1.19, 0.45, 3.2}, {1.5, 0.3, 2.6}, {2, 0.6, 2.4}, {2.66, 0.32, 1.5}, {3.01, 0.24, 1.2}, {4.1, 0.16, 0.7}},
  {{1, 1, 0.6}, {2.72, 0.4, 0.28}, {4.9, 0.22, 0.14}, {7.6, 0.14, 0.06}},
};

/** Resonance added on top of a signal. */
struct Ring {
  double b0 = 0, a1 = 0, a2 = 0, amount = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  void set(double f, double q, double a, double sr) {
    const double w = 2 * PI * f / sr, alpha = std::sin(w) / (2 * q);
    b0 = alpha / (1 + alpha); a1 = -2 * std::cos(w) / (1 + alpha); a2 = (1 - alpha) / (1 + alpha); amount = a;
    x1 = x2 = y1 = y2 = 0;
  }
  double run(double x) { const double z = b0 * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = z; return x + z * amount; }
};
/** A string: noise shaped by the finger or the pick goes round two loops that lose treble at every turn. */
struct String {
  float* loop[2] = {};
  int size = 0, at = 0, made = 0, nail = 0, wait = 0, rings = 0;
  double loss = 0, rho[2] = {}, scratch = 0, gain = 1, rate = 1, pos = 0, hist[4] = {};
  Ring box[4];
  Random random{1};
  double make() {
    const int next = at == size ? 0 : at + 1;
    double y = 0;
    for (int k = 0; k < 2; k++) {
      const double older = loop[k][at], x = made < size ? loop[k][next] : rho[k] * ((1 - loss) * loop[k][next] + loss * older);
      loop[k][at] = float(x);
      y += (k ? 0.38 : 0.62) * x;
    }
    at = next;
    if (made < nail) { const double u = 1 - double(made) / nail; y += (random() * 2 - 1) * scratch * u * u; }
    made++;
    for (int i = 0; i < rings; i++) y = box[i].run(y);
    return y;
  }
  void pluck(bool guitar, double freq, double bright, double force, double seconds, double body, uint32_t take, double sr) {
    loss = 0.5 - 0.32 * bright;
    size = int(clamp(std::floor(sr / freq - loss), 2, LOOP - 2));
    rate = freq * (size + loss) / sr;
    nail = int(sr * 0.004);
    scratch = 0.1 * force * bright;
    rho[0] = std::pow(10, -3 / (seconds * freq));
    rho[1] = std::pow(10, -3 / (seconds * 0.28 * freq));
    static constexpr double BOX[2][4][3] = {{{98, 5, 1.6}, {196, 5, 1.3}, {410, 3, 0.7}, {2700, 1.2, 0.5}}, {{720, 0.8, 0.5}, {2600, 1.1, 0.9}, {}, {}}};
    rings = body > 0.01 ? (guitar ? 2 : 4) : 0;
    const auto string = [&] {
      random = Random(uint32_t(std::lround(freq * 100)) + take * 7919);
      const double a = clamp(0.06 + 0.75 * bright * (0.35 + 0.75 * force), 0.05, 1);
      double lp = 0, lp2 = 0, mean = 0;
      float* p = loop[0] + 1;
      for (int i = 0; i < size; i++) { lp += a * (random() * 2 - 1 - lp); lp2 += std::min(1.0, a * 1.6) * (lp - lp2); p[i] = float(lp2); }
      const int spot = std::max(1, int(std::lround(size * (0.11 + 0.05 * random() + (guitar ? 0 : 0.06))))); // the hand never lands on the same spot
      for (int i = size - 1; i >= spot; i--) p[i] -= 0.75f * p[i - spot];
      for (int i = 0; i < size; i++) mean += p[i] / double(size);
      loop[0][0] = loop[1][0] = 0;
      for (int i = 0; i < size; i++) loop[1][i + 1] = p[i] = float(p[i] - mean);
      at = made = 0;
      for (int i = 0; i < rings; i++) box[i].set(BOX[guitar][i][0], BOX[guitar][i][1], BOX[guitar][i][2] * body * 2, sr);
    };
    // The start of the sound is what is heard as its level: listen to it first, then play it from the beginning.
    string();
    const int n = int(sr * 0.12);
    double power = 0, peak = 1e-9;
    for (int i = 0; i < n; i++) { const double y = make(); power += y * y; peak = std::max(peak, std::fabs(y)); }
    gain = std::min(0.24 / std::sqrt(power / n + 1e-12), 2 / peak);
    string();
    pos = 0;
    std::fill(hist, hist + 4, 0);
  }
  double read(double turn) {
    if (wait > 0) { wait--; return 0; }
    pos += rate * turn;
    while (pos >= 1) { pos -= 1; hist[0] = hist[1]; hist[1] = hist[2]; hist[2] = hist[3]; hist[3] = make(); }
    return cubic(hist[0], hist[1], hist[2], hist[3], pos) * gain;
  }
};
/** A struck bar: each way of vibrating is a sine that fades by itself. */
struct Bar {
  int modes = 0, made = 0, tap = 0, soft = 0;
  double w[8], amp[8], fade[8], phase[8], hard = 0, lp = 0, gain = 1;
  Random random{1};
  void strike(int material, double midi, double hardness, double ring, uint32_t take, double sr) {
    const double f0 = hertz(midi), scale = ring * clamp(std::pow(440 / f0, 0.45), 0.35, 2.2);
    random = Random(uint32_t(std::lround(midi)) * 31 + take * 101 + 7);
    hard = hardness;
    modes = made = 0;
    lp = 0;
    double power = 0;
    for (const auto& [ratio, level, t60] : MODES[material]) {
      if (level == 0) break;
      const double f = f0 * ratio * (ratio > 1 ? 1 + (random() - 0.5) * 0.0016 : 1);
      if (f > sr * 0.42) continue;
      const double place = ratio > 1 ? 1 + (random() * 2 - 1) * 0.38 : 1; // where the mallet lands
      amp[modes] = level * place * (ratio > 1 ? (0.2 + 1.7 * hard) * std::min(1.0, (3000 + 11000 * hard) / f) : 1);
      const double seconds = t60 * scale * (0.94 + random() * 0.12), k = 2 * 6.9078 * 0.25 / seconds;
      fade[modes] = std::pow(10, -3 / (seconds * sr));
      w[modes] = 2 * PI * f / sr;
      phase[modes] = 0;
      power += amp[modes] * amp[modes] / 2 * (1 - std::exp(-k)) / k;
      modes++;
    }
    tap = int(sr * (0.018 - 0.01 * hard));
    soft = int(sr * 0.0035 * (1 - hard));
    gain = 0.22 / std::sqrt(power + 1e-9);
  }
  double read(double turn) {
    double y = 0;
    for (int m = 0; m < modes; m++) {
      if (amp[m] < 1e-6) continue;
      phase[m] += w[m] * turn;
      if (phase[m] > 2 * PI) phase[m] -= 2 * PI;
      y += std::sin(phase[m]) * amp[m];
      amp[m] *= fade[m];
    }
    if (made < tap) { const double u = 1 - double(made) / tap; lp += (0.05 + 0.8 * hard) * (random() * 2 - 1 - lp); y += lp * (0.12 + hard * 0.55) * u * u; }
    if (made < soft) y *= double(made) / soft;
    made++;
    return y * gain;
  }
};

struct Copy {
  double phase[7], cents, left, right, level;
  String string;
  Bar bar;
};
struct Shared { // what all the voices of an instance have in common
  Settings s;
  const Patch* patch = nullptr;
  double rate = 48000, wheel = 0, press = 0, bend = 0, bpm = 120;
  Random random{20261230};
};

void side(double x, double& l, double& r) { l = std::cos((x + 1) * PI / 4); r = std::sin((x + 1) * PI / 4); }

class Voice {
 public:
  bool on = false, held = false, pedal = false;
  int key = 0, id = -1;
  uint64_t born = 0;
  double freq = 440;
  std::vector<float> loops;
  Cloud* cloud = nullptr;

  void prepare() { if (loops.empty()) loops.resize(LOOP * 2 * COPIES); for (int c = 0; c < COPIES; c++) for (int k = 0; k < 2; k++) copy[c].string.loop[k] = loops.data() + (c * 2 + k) * LOOP; }

  void start(Shared& g, int midi, double velocity, int note, uint64_t age, double before, bool joined, Cloud* clouds) {
    const auto& v = g.s.v;
    drop();
    const auto luck = [&] { return g.random() * 2 - 1; };
    on = held = true;
    pedal = false;
    key = midi; id = note; born = age;
    motor = int(v[c_motor]);
    vel = clamp(velocity, 0.05, 1);
    const double life = v[p_drift];
    own = {luck() * life * 6, luck() * life * 300, 1 + luck() * life * 0.12, 1 + luck() * life * 0.3, luck()};
    const double pitch = midi + 12 * std::round(v[p_octave]);
    freq = hertz(pitch);
    time = 0;
    count = (motor == NEON || motor == PLIEGUE || motor == NIEBLA || motor == OPERADOR) ? 1 : int(std::round(v[p_copies]));
    legato = v[c_solo] > 0.5 && joined;
    glide = 0;
    if (v[p_glide] > 0.004 && before > 0 && before != freq && (v[c_solo] < 0.5 || joined) && motor != GRAVE) { glide = 1200 * std::log2(before / freq); }
    slideFrom = motor == GRAVE && v[p_slide] > 1 && joined && before > 0 ? before / freq : 0;
    muted = motor == VALVULA && vel < 0.7;
    for (int c = 0; c < count; c++) {
      Copy& k = copy[c];
      const double x = count < 2 ? 0 : double(c) / (count - 1) * 2 - 1;
      k.cents = count < 2 ? 0 : x * (3 + v[p_copyWide] * 16);
      k.level = count < 2 ? 1 : 1.1 / std::sqrt(count);
      if (count < 2) k.left = k.right = 1; else side(x * std::min(1.0, v[p_copyWide] * 1.2), k.left, k.right);
      for (double& p : k.phase) p = motor == PLIEGUE || motor == PRISMA || motor == GRAVE ? 0 : g.random();
      if (motor == CUERDA || motor == VALVULA) {
        const bool guitar = motor == VALVULA;
        const double bright = clamp(std::log(v[p_cutoff] / 80) / std::log(14000.0 / 80), 0, 1) * (muted ? 0.6 : 1);
        const double seconds = muted ? 0.16 + v[p_decay] * 0.12 : (guitar ? 2.4 : 0.6) + v[p_decay] * 2.2;
        k.string.pluck(guitar, freq, bright, muted ? vel + 0.3 : vel, seconds, v[p_body], uint32_t(g.random() * 5) + uint32_t(c) * 5, g.rate);
        k.string.wait = int(((guitar ? 0 : clamp((84 - midi) * 0.0009, 0, 0.035)) + (c ? g.random() * 0.012 : 0)) * g.rate);
        const double place = guitar ? 0 : clamp((midi - 60) / 30.0, -1, 1) * v[p_width];
        if (std::fabs(place) > 0.01) { double l, r; side(place, l, r); k.left *= l * 1.4142; k.right *= r * 1.4142; }
      } else if (motor == MADERA) {
        k.bar.strike(int(v[c_material]), pitch, clamp(v[p_hardness] * (0.35 + 0.8 * vel), 0, 1), v[p_ring], uint32_t(g.random() * 5) + uint32_t(c) * 5, g.rate);
        double l, r;
        side(clamp((midi - 66) / 26.0, -1, 1) * v[p_width], l, r);
        k.left *= l * 1.2; k.right *= r * 1.2;
      }
    }
    if (motor == NEON || motor == PLIEGUE) {
      stack = int(std::round(clamp(v[p_voices], 1, motor == PLIEGUE ? 5 : 7)));
      const double cents = 4 + v[p_spread] * 46;
      for (int i = 0; i < stack; i++) {
        const double x = stack < 2 ? 0 : double(i) / (stack - 1) * 2 - 1;
        stackCents[i] = std::copysign(std::pow(std::fabs(x), 1.4), x) * cents + (motor == NEON ? (g.random() - 0.5) * 3 : 0);
        stackL[i] = stackR[i] = 1;
        if (std::fabs(x) > 0.2 && v[p_width] >= 0.01) side(x < 0 ? -v[p_width] : v[p_width], stackL[i], stackR[i]);
      }
    }
    if (motor == OPERADOR) {
      const FmControls c{v[p_fmIndex], v[p_fmFeedback], v[p_fmMetal], v[p_fmTime], v[p_fmRate], v[p_fmDelay], v[p_fmVib], v[p_fmTrem], v[p_spread], v[p_width], int(v[c_fmWave]), int(std::round(clamp(v[p_voices], 1, 5)))};
      op.start(g.patch->fm, c, pitch, vel, g.rate, 1 + uint32_t(g.random() * 1073741824.0));
      firstIndex = std::max(0.01, v[p_fmIndex]);
    }
    if (motor == NIEBLA && clouds) {
      const int want = int(clamp(std::round((pitch - CLOUD_LOW) / 3.0), 0, CLOUD_ZONES - 1));
      int best = -1;
      for (int z = 0; z < CLOUD_ZONES; z++) if (clouds->ready[z].load(std::memory_order_acquire) && (best < 0 || std::abs(z - want) < std::abs(best - want))) best = z;
      if (best >= 0) {
        cloud = clouds;
        cloud->users++;
        zone = cloud->zone[best].data();
        zoneRate = std::exp2((pitch - (CLOUD_LOW + best * 3)) / 12);
        zonePos = g.random() * CLOUD;
      }
    }
    subPhase = 0;
    lfo[0].start(uint32_t(g.random() * 4e9)); lfo[1].start(uint32_t(g.random() * 4e9)); wander.start(uint32_t(g.random() * 4e9));
    wanderRate = 0.9 + g.random() * 0.8;
    trem = 0;
    env = 0; stage = 0; free = 0; filterEnv = 1; opened = 0; lastGain = 0; lastL = lastR = 1;
    for (auto& f : cell) f.clear();
    for (auto& s : {&dirt, &valve}) s->s.clear();
    before13.clear();
    level0.prepare(g.rate, 12);
    noise = Random(uint32_t(g.random() * 4e9));
    fresh = true;
  }
  void release() { if (stage < 2) { stage = 2; if (motor == OPERADOR) op.release(); } }
  void drop() { if (cloud) { cloud->users--; cloud = nullptr; } on = false; }
  /** Quick fade when another note needs this voice or the sound is of one voice. */
  void cut() { stage = 3; }
  bool leaving() const { return stage >= 2; }
  double loud() const { return lastGain; }

  void render(Shared& g, double* L, double* R, int n) {
    const auto& v = g.s.v;
    const double sr = g.rate, dt = n / sr;
    // ---------- matrix ----------
    double from[SOURCES];
    from[LFO1] = lfo[0].step(int(v[c_lfoWave]), v[p_lfoRate] * dt);
    from[LFO2] = lfo[1].step(int(v[c_lfo2Wave]), v[p_lfo2Rate] * dt) * (v[p_lfo2Fade] < 0.01 ? 1 : clamp(time / v[p_lfo2Fade], 0, 1));
    from[ENV] = free;
    from[FORCE] = vel; from[NOTE] = clamp((key - 60) / 24.0, -1, 1); from[LUCK] = own.luck; from[WHEEL] = g.wheel; from[PRESS] = g.press;
    double to[TARGETS] = {}, quiet = 1;
    for (const Route& r : g.patch->routes) {
      double a = r.to == PITCH ? std::copysign(r.amount * r.amount, r.amount) : r.amount;
      if (r.via >= 0) a *= from[r.via];
      const bool swings = r.from == LFO1 || r.from == LFO2 || r.from == NOTE || r.from == LUCK;
      if (r.to == LEVEL) quiet *= std::max(0.0, a > 0 ? 1 - a + a * (swings ? (from[r.from] + 1) / 2 : from[r.from]) : 1 + a * (swings ? (from[r.from] + 1) / 2 : from[r.from]));
      else to[r.to] += from[r.from] * a;
    }
    const double depth = v[p_lfoDepth];
    const int target = int(v[c_lfoTarget]);
    double cents = own.cents + g.bend + to[PITCH] * 1200 + (glide != 0 && time < v[p_glide] ? glide * (1 - time / v[p_glide]) : 0);
    if (v[p_drift] > 0.02) cents += wander.step(4, wanderRate * dt) * v[p_drift] * 5;
    double open = own.open + v[p_track] * (key - 60) * 100 + v[p_velTone] * (vel - 0.8) * 3200 + to[CUTOFF] * 4800, pan = to[PAN];
    if (target == 0) cents += depth * 100 * from[LFO1];
    else if (target == 1) open += depth * 2400 * from[LFO1];
    else if (target == 2) quiet *= 1 - depth * 0.5 + depth * 0.5 * from[LFO1];
    else pan += depth * from[LFO1];
    const double turn = std::exp2(cents / 1200);

    // ---------- sources ----------
    double l[STEP] = {}, r[STEP] = {};
    for (int c = 0; c < count; c++) source(g, copy[c], turn * (copy[c].cents != 0 ? std::exp2(copy[c].cents / 1200) : 1), to[SHAPE], l, r, n);
    const bool string = motor == CUERDA || motor == VALVULA;
    if (v[p_sub] > 0.01 && !string) for (int i = 0; i < n; i++) { subPhase += freq / 2 * turn / sr; subPhase -= std::floor(subPhase); const double y = std::sin(2 * PI * subPhase) * v[p_sub]; l[i] += y; r[i] += y; }
    if (v[p_noise] > 0.01) for (int i = 0; i < n; i++) { const double y = (noise() * 2 - 1) * v[p_noise] * 0.6; l[i] += y; r[i] += y; }

    // ---------- filter ----------
    double* ch[2] = {l, r};
    if (v[p_drive] > 0.01) {
      dirt.set(v[p_drive]);
      if (fresh) before13.set(Biquad::LOW, 13000, -3, sr);
      const double trim = 1 - v[p_drive] * 0.5;
      for (int c = 0; c < 2; c++) for (int i = 0; i < n; i++) ch[c][i] = level0.run(c, dirt.run(c, before13.run(c, ch[c][i]))) * trim;
    }
    const double swing = 1 + 14 * v[p_envAmount] * clamp(1 + v[p_velTone] * (vel - 0.8) * 1.6, 0.05, 1.5);
    const double resting = clamp(v[p_cutoff] * std::exp2(clamp(open, -7200, 7200) / 1200), 40, 20000), top = std::min(20000.0, resting * swing);
    filter(v, resting + (top - resting) * filterEnv, clamp(v[p_resonance] + to[RESONANCE] * 18, 0.1, 24), ch, n, sr);
    filterEnv *= std::exp(-dt / std::max(0.01, v[p_filterDecay] * own.pace / 2));

    // ---------- level and place ----------
    const double peak = 0.2 * v[p_level] * own.level * (1 - v[p_velSens] + v[p_velSens] * vel) * (string ? (motor == VALVULA ? 3.4 : 4.2) * (muted ? 1.15 : 1) : 1) * quiet;
    const double attack = std::max(0.003, v[p_attack] * own.pace * (legato ? 0.5 : 1)) * sr;
    const double fall = 1 - std::exp(-3 / (std::max(0.015, v[p_decay] * own.pace) * sr));
    const double leave = 1 - std::exp(-(stage == 3 ? 1 / 0.0025 : 4 / std::max(0.02, muted ? 0.05 : v[p_release])) / sr), sustain = string ? 1 : v[p_sustain];
    double pl = 1, pr = 1;
    if (std::fabs(pan) > 0.005) { side(clamp(pan, -1, 1), pl, pr); pl *= 1.4142; pr *= 1.4142; }
    if (fresh) { lastGain = peak; lastL = pl; lastR = pr; fresh = false; }
    for (int i = 0; i < n; i++) {
      if (stage == 0) { env += 1 / attack; if (env >= 1) { env = 1; stage = 1; } }
      else if (stage == 1) env += (sustain - env) * fall;
      else env -= env * leave;
      const double u = double(i + 1) / n, a = env * (lastGain + (peak - lastGain) * u);
      L[i] += l[i] * a * (lastL + (pl - lastL) * u);
      R[i] += r[i] * a * (lastR + (pr - lastR) * u);
    }
    lastGain = peak; lastL = pl; lastR = pr;
    // ---------- second envelope ----------
    if (stage >= 2) free -= free * (1 - std::exp(-3 * dt / v[p_envR]));
    else if (opened < 1) { opened = std::min(1.0, opened + dt / v[p_envA]); free = opened; }
    else free += (v[p_envS] - free) * (1 - std::exp(-3 * dt / v[p_envD]));
    time += dt;
    if ((stage >= 2 && env < 3e-5) || (motor == OPERADOR && op.finished() && time > 0.05) || (stage == 1 && sustain < 1e-4 && env < 2e-5)) drop();
  }

 private:
  Copy copy[COPIES];
  OperatorVoice op;
  struct { double cents, open, level, pace, luck; } own{};
  int motor = 0, count = 1, stack = 1, stage = 0;
  bool legato = false, muted = false, fresh = true;
  double vel = 0.8, time = 0, glide = 0, slideFrom = 0, firstIndex = 1, stackCents[7], stackL[7], stackR[7], subPhase = 0, wanderRate = 1, trem = 0;
  double env = 0, free = 0, opened = 0, filterEnv = 1, lastGain = 0, lastL = 1, lastR = 1, zoneRate = 1, zonePos = 0;
  const float* zone = nullptr;
  Lfo lfo[2], wander;
  Random noise{1};
  Biquad cell[4], before13;
  Saturator dirt, valve;
  Center level0;

  void source(Shared& g, Copy& c, double turn, double shape, double* l, double* r, int n) {
    const auto& v = g.s.v;
    const Library& w = waves();
    const double sr = g.rate, most = sr * 0.46;
    double a[STEP] = {}, b[STEP] = {};
    const auto run = [&](const float* map, double& phase, double f, double gl, double gr) {
      const double step = f / sr;
      double p = phase;
      for (int i = 0; i < n; i++) { p += step; if (p >= 1) p -= std::floor(p); const double y = look(map, p); a[i] += y * gl; b[i] += y * gr; }
      phase = p;
    };
    switch (motor) {
      case CLASICO: {
        const double f1 = freq * turn * std::exp2(-v[p_detune] / 2400), f2 = freq * turn * std::exp2((std::round(v[p_semi2]) * 100 + v[p_detune] / 2 + v[p_fine2]) / 1200);
        const double g1 = std::max(0.0, 1 - v[p_mix] * 0.9 - 0.9 * shape), g2 = std::max(0.0, 0.1 + v[p_mix] * 0.9 + 0.9 * shape);
        double l1 = 1, r1 = 1, l2 = 1, r2 = 1;
        if (v[p_width] > 0.01) { side(-v[p_width], l1, r1); side(v[p_width], l2, r2); }
        if (g1 > 0.001) run(w.classic[int(v[c_wave])].pick(most / f1), c.phase[0], f1, l1 * g1, r1 * g1);
        if (g2 > 0.11 || shape != 0) run(w.classic[int(v[c_wave2])].pick(most / f2), c.phase[1], f2, l2 * g2, r2 * g2);
        break;
      }
      case NEON: {
        const double level = 1.15 / std::sqrt(stack), second = v[p_mix] * 0.8 + 0.8 * shape;
        for (int i = 0; i < stack; i++) { const double f = freq * turn * std::exp2(stackCents[i] / 1200); run(w.classic[int(v[c_wave])].pick(most / f), c.phase[i], f, stackL[i] * level, stackR[i] * level); }
        if (second > 0.016) { const double f = freq * turn * std::exp2((std::round(v[p_semi2]) * 100 + v[p_fine2]) / 1200); run(w.classic[int(v[c_wave2])].pick(most / f), subPhase2, f, second, second); }
        break;
      }
      case PLIEGUE: {
        const double from = clamp(v[p_morph] + v[p_morphEnv], 0, 1), x = clamp(v[p_morph] + (from - v[p_morph]) * std::exp(-3 * time / v[p_morphTime]) + shape, 0, 1), level = 1.15 / std::sqrt(stack);
        const Wave* t = w.table[int(v[c_table])];
        for (int i = 0; i < stack; i++) {
          const double f = freq * turn * std::exp2(stackCents[i] / 1200), step = f / sr;
          const float *m0 = t[0].pick(most / f), *m1 = t[1].pick(most / f);
          double p = c.phase[i];
          for (int k = 0; k < n; k++) { p += step; if (p >= 1) p -= std::floor(p); const double y = look(m0, p) * (1 - x) + look(m1, p) * x; a[k] += y * stackL[i] * level; b[k] += y * stackR[i] * level; }
          c.phase[i] = p;
        }
        break;
      }
      case GRAVE: {
        const double g2 = std::max(0.0, v[p_grit] * 0.45 + 0.45 * shape), g3 = std::max(0.0, v[p_grit] * 0.28 + 0.28 * shape);
        const float* tri = w.classic[TRIANGLE].pick(most / (freq * 3));
        for (int i = 0; i < n; i++) {
          const double t = time + i / sr;
          double bend = 1;
          if (slideFrom > 0) { const double d = v[p_slide] / 1000; bend = t < d ? std::pow(slideFrom, 1 - t / d) : 1; }
          else if (v[p_punch] > 0.01) bend = t < v[p_punchTime] ? std::pow(1 + v[p_punch] * 3.2, 1 - t / v[p_punchTime]) : 1;
          const double step = freq * turn * bend / sr;
          c.phase[0] += step; c.phase[0] -= std::floor(c.phase[0]);
          c.phase[1] += step * 2; c.phase[1] -= std::floor(c.phase[1]);
          c.phase[2] += step * 3; c.phase[2] -= std::floor(c.phase[2]);
          double y = std::sin(2 * PI * c.phase[0]) + std::sin(2 * PI * c.phase[1]) * g2 + look(tri, c.phase[2]) * g3;
          if (slideFrom <= 0 && v[p_punch] > 0.05 && t < 0.012) { // the beater
            c.phase[3] += 2400 * std::pow(0.125, std::min(1.0, t / 0.01)) / sr;
            y += look(tri, c.phase[3] - std::floor(c.phase[3])) * v[p_punch] * vel * 0.5 * std::pow(1e-4, t / 0.012);
          }
          a[i] += y; b[i] += y;
        }
        break;
      }
      case PRISMA: {
        const double force = 0.35 + 0.65 * vel, tame = clamp(1.4 - freq / 2400, 0.25, 1), hold = v[p_indexHold];
        const double i1 = std::max(0.0, v[p_index] + shape) * force * tame * 7 * (hold + (1 - hold) * std::exp(-3 * time / v[p_indexDecay])), i2 = v[p_mix2] * 0.4 * force * tame * 7 * std::exp(-3 * time / 0.12);
        const double up = std::exp2(v[p_detune] * 0.2 / 1200), f1 = freq * turn * up / sr, m1 = freq * turn * v[p_ratio] / up / sr, m2 = freq * turn * v[p_ratio2] / up / sr, l1 = 1 - v[p_mix2] * 0.5, l2 = v[p_mix2] * 0.6;
        for (int i = 0; i < n; i++) {
          double y = 0;
          for (int half = 0; half < 2; half++) { // twice per sample, which keeps bright notes clean
            c.phase[0] += f1 / 2; c.phase[1] += m1 / 2;
            y += std::sin(2 * PI * c.phase[0] + i1 * (1 - std::cos(2 * PI * c.phase[1]))) * l1 / 2;
            if (l2 > 0.006) { c.phase[2] += f1 / 2; c.phase[3] += m2 / 2; y += std::sin(2 * PI * c.phase[2] + i2 * (1 - std::cos(2 * PI * c.phase[3]))) * l2 / 2; }
          }
          a[i] += y; b[i] += y;
        }
        for (double& p : c.phase) p -= std::floor(p);
        break;
      }
      case MADERA: {
        for (int i = 0; i < n; i++) a[i] = b[i] = c.bar.read(turn);
        if (v[p_tremRate] > 0.1) {
          trem += v[p_tremRate] * n / sr / count;
          const double m = 0.78 + 0.22 * std::sin(2 * PI * trem), s = 0.35 * v[p_width] * std::sin(2 * PI * trem + PI / 2);
          double x, y;
          side(s, x, y);
          for (int i = 0; i < n; i++) { a[i] *= m * x * 1.4142; b[i] *= m * y * 1.4142; }
        }
        break;
      }
      case NIEBLA: {
        if (!zone || !cloud) break;
        const double step = zoneRate * turn;
        for (int i = 0; i < n; i++) {
          const size_t k = size_t(zonePos);
          const double f = zonePos - double(k);
          const float* z = zone + k * 2;
          a[i] = cubic(z[0], z[2], z[4], z[6], f);
          b[i] = cubic(z[1], z[3], z[5], z[7], f);
          zonePos += step;
          if (zonePos >= CLOUD) zonePos -= CLOUD;
        }
        break;
      }
      case OPERADOR:
        op.bend = 1200 * std::log2(turn);
        op.reach = std::max(0.0, v[p_fmIndex] / firstIndex + shape);
        op.render(a, b, n);
        break;
      default: {
        const double pull = turn * (motor == VALVULA ? std::exp2(v[p_detune] * 0.35 / 1200) : 1);
        for (int i = 0; i < n; i++) a[i] = b[i] = c.string.read(pull);
      }
    }
    for (int i = 0; i < n; i++) { l[i] += a[i] * c.left * c.level; r[i] += b[i] * c.right * c.level; }
  }
  double subPhase2 = 0;

  void filter(const double* v, double f, double q, double* const* ch, int n, double sr) {
    static constexpr Biquad::Kind KIND[3] = {Biquad::LOW, Biquad::HIGH, Biquad::BAND};
    const Biquad::Kind kind = KIND[int(v[c_filterType])];
    const double push = v[p_push];
    switch (int(v[c_filter])) {
      case 1: { // two cells of a four-pole ladder; the peak sits in the second one, after the saturation
        cell[0].set(kind, f, kind == Biquad::BAND ? q * 0.7 : -5.3 + q * 0.25, sr);
        cell[1].set(kind, f, kind == Biquad::BAND ? q : 2.3 + (q - 0.7) * 1.05, sr);
        if (push > 0.01) valve.set(push);
        for (int c = 0; c < 2; c++) for (int i = 0; i < n; i++) { double x = cell[0].run(c, ch[c][i]); if (push > 0.01) x = valve.run(c, x); ch[c][i] = cell[1].run(c, x); }
        break;
      }
      case 2: { // the peak squashes itself: louder resonance, never a whistle that runs away
        cell[0].set(Biquad::LOW, f * 1.12, -3, sr); cell[1].set(Biquad::LOW, f, 3 + q * 1.25, sr); cell[2].set(Biquad::HIGH, 45, 0, sr);
        valve.set(0.25 + push * 0.75);
        for (int c = 0; c < 2; c++) for (int i = 0; i < n; i++) ch[c][i] = cell[2].run(c, valve.run(c, cell[1].run(c, cell[0].run(c, ch[c][i]))));
        break;
      }
      case 3: { // the shapes of a mouth as it opens: u, o, a, e, i
        static constexpr double MOUTH[5][3] = {{330, 780, 2300}, {480, 900, 2450}, {780, 1250, 2600}, {480, 1850, 2650}, {300, 2250, 3050}};
        const double x = clamp(std::log(f / 200) / std::log(45.0), 0, 1) * 4;
        const int m = std::min(3, int(x));
        for (int k = 0; k < 3; k++) cell[k].set(Biquad::BAND, MOUTH[m][k] + (MOUTH[m + 1][k] - MOUTH[m][k]) * (x - m), 4 + k * 2 + q * 0.6, sr);
        cell[3].set(Biquad::LOW, 260, 0, sr);
        for (int c = 0; c < 2; c++) for (int i = 0; i < n; i++) { const double s = ch[c][i]; ch[c][i] = cell[0].run(c, s) * 2.55 + cell[1].run(c, s) * 1.7 + cell[2].run(c, s) * 1.19 + cell[3].run(c, s) * 0.7; }
        break;
      }
      case 4: {
        static constexpr double AT[4] = {0.35, 0.8, 1.9, 4.4};
        for (int k = 0; k < 4; k++) cell[k].set(Biquad::ALL, f * AT[k], 0.35 + q * 0.12, sr);
        for (int c = 0; c < 2; c++) for (int i = 0; i < n; i++) { double x = ch[c][i]; for (auto& s : cell) x = s.run(c, x); ch[c][i] = (ch[c][i] + x) * 0.62; }
        break;
      }
      default:
        cell[0].set(kind, f, q, sr);
        if (push > 0.01) valve.set(push);
        for (int c = 0; c < 2; c++) for (int i = 0; i < n; i++) ch[c][i] = cell[0].run(c, push > 0.01 ? valve.run(c, ch[c][i]) : ch[c][i]);
    }
  }
};

// ---------- the instrument ----------

class Synth final : public Engine {
  static constexpr int VOICES = 32, MOST = 24;
  Shared g;
  std::array<Voice, VOICES> voices;
  Shelf<Patch> patches;
  Shelf<Cloud> clouds;
  std::string text;
  mutable std::mutex lock;
  Loader loader;
  int seen = -1;
  uint64_t age = 0;
  double before = 0;
  bool sustain = false;
  int keys[16] = {}, down = 0; // held notes, for sounds of one voice
  Amp amp;
  Warm warm;
  Wide wide;
  Echo echo;
  Reverb room;
  Backwards inverse;
  Center center;

  int cloudKey() const { return int(at(c_cloud)) * 100000 + int(std::lround(at(p_blur) * 20)) * 100 + int(std::lround(at(p_color) * 20)); }
  void tick(std::atomic<bool>& quit) {
    patches.sweep();
    clouds.sweep();
    if (int(at(c_motor)) != NIEBLA) return;
    const int want = cloudKey();
    const double sr = rate;
    if (const Cloud* c = clouds.get(); c && c->key == want && cloudRate == sr) return;
    auto next = std::make_unique<Cloud>();
    next->key = want;
    cloudRate = sr;
    Cloud* c = clouds.publish(std::move(next));
    for (int k = 0; k < CLOUD_ZONES; k++) { // from the middle of the keyboard outwards
      const int z = CLOUD_ZONES / 2 + (k % 2 ? -(k + 1) / 2 : k / 2);
      if (quit || cloudKey() != want) return;
      if (z < 0 || z >= CLOUD_ZONES) continue;
      c->zone[z] = makeCloud(want / 100000, CLOUD_LOW + z * 3, (want / 100 % 1000) / 20.0, (want % 100) / 20.0, sr);
      c->ready[z].store(true, std::memory_order_release);
    }
  }
  double cloudRate = 0;

 public:
  Synth() {
    const auto choice = [this](const char* id, const char* name, const char* group, Names options, int def) { Param p; p.id = id; p.name = name; p.group = group; p.options = std::move(options); p.def = def; params.push_back(std::move(p)); };
    const auto value = [this](const char* id, const char* name, const char* group, const char* unit, double lo, double hi, double def, bool log) { Param p; p.id = id; p.name = name; p.group = group; p.unit = unit; p.lo = lo; p.hi = hi; p.def = def; p.log = log; params.push_back(std::move(p)); };
#define X(id, ...) choice(#id, __VA_ARGS__);
    CHOICES(X)
#undef X
#define X(id, name, group, unit, lo, hi, def, log) value(#id, name, group, unit, lo, hi, def, log);
    NUMBERS(X)
#undef X
    seal();
    waves();
    patches.publish(std::make_unique<Patch>());
    readPresets(resources() + L"sonidos.txt");
    if (!presets.empty()) usePreset(0);
    snap();
    loader.start([this](std::atomic<bool>& quit) { tick(quit); });
  }
  ~Synth() override { loader.stop(); for (auto& v : voices) v.drop(); }

  void snap() { for (int i = 0; i < COUNT; i++) g.s.v[i] = at(i); }
  void prepare(double sr, int block) override {
    Engine::prepare(sr, block);
    g.rate = sr;
    for (auto& v : voices) { v.drop(); v.prepare(); }
    amp.prepare(sr); warm.prepare(sr); wide.prepare(sr); echo.prepare(sr); room.prepare(sr); inverse.prepare(sr); center.prepare(sr, 5);
    snap();
  }
  void reset() override { for (auto& v : voices) v.drop(); down = 0; sustain = false; for (auto& h : held) h = false; prepare(rate, 0); }
  bool ready() const override {
    if (int(at(c_motor)) != NIEBLA) return true;
    const Cloud* c = clouds.get();
    if (!c || c->key != cloudKey()) return false;
    for (const auto& r : c->ready) if (!r) return false;
    return true;
  }

  std::string extra() const override { std::lock_guard<std::mutex> hold(lock); return text; }
  /** Rows of the matrix and, after a mark, the operators: `from,to,via,amount/…#numbers`. */
  void setExtra(const std::string& t) override {
    auto p = std::make_unique<Patch>();
    const auto parts = split(t, '#');
    for (const auto& row : split(parts[0], '/')) {
      const auto f = split(row, ',');
      if (f.size() != 4 || p->routes.size() > 7) continue;
      const Route r{int(number(f[0])), int(number(f[1])), int(number(f[2], -1)), clamp(number(f[3]), -1, 1)};
      if (r.from >= 0 && r.from < SOURCES && r.to >= 0 && r.to < TARGETS && r.via < SOURCES) p->routes.push_back(r);
    }
    if (parts.size() > 1) p->fm = FmPatch::read(parts[1]);
    std::lock_guard<std::mutex> hold(lock);
    text = t;
    patches.publish(std::move(p));
  }

  void noteOn(int key, double vel, int id) override {
    if (int(at(c_motor)) != int(g.s.v[c_motor]) || revision != seen) { seen = revision; snap(); }
    g.patch = patches.get();
    const bool solo = g.s.v[c_solo] > 0.5;
    bool joined = false;
    int busy = 0;
    Voice *spare = nullptr, *oldest = nullptr;
    for (auto& v : voices) {
      if (!v.on) { if (!spare) spare = &v; continue; }
      busy++;
      if (v.held || v.pedal) joined = true;
      if (solo) v.cut();
      else if (v.key == key && (v.held || v.pedal)) v.release();
      if (!oldest || (v.leaving() && !oldest->leaving()) || (v.leaving() == oldest->leaving() && v.born < oldest->born)) oldest = &v;
    }
    if (busy >= MOST && oldest) oldest->cut();
    if (!spare) { oldest->drop(); spare = oldest; }
    spare->start(g, key, vel, id, ++age, before, joined, clouds.get());
    before = spare->freq;
    if (solo && down < 16) keys[down++] = key;
    held[key & 127] = true;
    hits[key & 127]++;
  }
  void noteOff(int key, int id) override {
    held[key & 127] = false;
    if (g.s.v[c_solo] > 0.5) { // the key before, still down, speaks again
      int n = 0;
      for (int i = 0; i < down; i++) if (keys[i] != key) keys[n++] = keys[i];
      const bool top = down && keys[down - 1] == key;
      down = n;
      if (top && n) { const int back = keys[--down]; noteOn(back, 0.8, -1); return; }
    }
    for (auto& v : voices) if (v.on && v.held && v.key == key && (id < 0 || v.id < 0 || v.id == id)) { v.held = false; if (sustain) v.pedal = true; else v.release(); }
  }
  void control(int cc, double x) override {
    if (cc == 1) g.wheel = x;
    else if (cc == 128) g.press = x;
    else if (cc == 129) g.bend = (x * 2 - 1) * 200;
    else if (cc == 64) {
      sustain = x >= 0.5;
      if (!sustain) for (auto& v : voices) if (v.pedal) { v.pedal = false; if (!v.held) v.release(); }
    } else if (cc == 120 || cc == 123) for (auto& v : voices) if (v.on) v.release();
  }

  bool envelope(const std::string& group, double (&a)[4]) const override {
    if (group == "Volumen") { a[0] = at(p_attack); a[1] = at(p_decay); a[2] = at(p_sustain); a[3] = at(p_release); return true; }
    if (group == "Envolvente 2") { a[0] = at(p_envA); a[1] = at(p_envD); a[2] = at(p_envS); a[3] = at(p_envR); return true; }
    return false;
  }
  bool curve(const std::string& group, double hz, double& g) const override {
    if (group != "Filtro") return false;
    constexpr Biquad::Kind KIND[3] = {Biquad::LOW, Biquad::HIGH, Biquad::BAND};
    Biquad f;
    f.set(KIND[int(at(c_filterType))], at(p_cutoff), at(p_resonance), 48000);
    g = f.gainAt(hz, 48000);
    return true;
  }

  void render(double* const* out, int n) override {
    if (revision != seen) { seen = revision; snap(); }
    g.patch = patches.get();
    g.bpm = transport.bpm;
    const double follow = 1 - std::exp(-STEP / (0.012 * rate));
    for (int done = 0; done < n; done += STEP) {
      const int m = std::min(STEP, n - done);
      double *l = out[0] + done, *r = out[1] + done;
      std::fill(l, l + m, 0);
      std::fill(r, r + m, 0);
      auto& v = g.s.v;
      for (int i = 0; i < c_roomType + 1; i++) v[i] = at(i);
      for (int i = c_roomType + 1; i < COUNT; i++) v[i] += (at(i) - v[i]) * follow;
      for (auto& voice : voices) if (voice.on) voice.render(g, l, r, m);
      amp.run(l, r, m, v[p_amp]);
      warm.run(l, r, m, v[p_warm], int(v[c_warmType]), v[p_warmTone]);
      wide.run(l, r, m, v[p_wide], v[p_wideRate]);
      static constexpr double BEAT[6] = {0.25, 0.5, 0.75, 1, 1.5, 2};
      echo.run(l, r, m, v[p_echo], BEAT[int(v[c_echoTime])] * 60 / std::max(20.0, g.bpm), v[p_echoBack], v[p_echoTone], v[p_echoWow]);
      double wl[STEP], wr[STEP];
      const int kind = int(v[c_roomType]);
      if (v[p_room] > 0.004) {
        if (kind == 4) inverse.run(l, r, wl, wr, m, v[p_roomSize], v[p_roomTone]);
        else {
          static constexpr double SIZE[4] = {0.22, 0.4, 0.85, 1}, DARK[4] = {0.55, 0.2, 0.62, 0.95};
          room.run(l, r, wl, wr, m, SIZE[kind], v[p_roomSize], clamp(DARK[kind] + (0.5 - v[p_roomTone]) * 0.9, 0, 1));
        }
        for (int i = 0; i < m; i++) { l[i] += wl[i] * 0.85 * v[p_room]; r[i] += wr[i] * 0.85 * v[p_room]; }
      }
      const double gain = db(v[p_out]) * (v[p_volume] <= -59.9 ? 0 : db(v[p_volume]));
      for (int i = 0; i < m; i++) { l[i] = ceiling(center.run(0, l[i]) * gain); r[i] = ceiling(center.run(1, r[i]) * gain); }
    }
  }
};

}  // namespace

std::unique_ptr<Engine> makeEngine() { return std::make_unique<Synth>(); }
const char* pluginName() { return "Nova Sintes"; }
const char* pluginKind() { return "Instrument|Synth"; }

}  // namespace nova
