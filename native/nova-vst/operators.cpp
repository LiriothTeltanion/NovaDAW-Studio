#include "operators.h"

namespace nova {

static constexpr double RANGE = 12, SAFE = WAVE * 512.0, NOISE_CYCLES = 128;
static double levelGain(double x) {
  static const double low = std::exp2(-RANGE);
  return x <= 0 ? 0 : (std::exp2((x - 1) * RANGE) - low) / (1 - low);
}

FmPatch::FmPatch() { ops[0].level = ops[0].out = 1; ops[1].level = 0.7; ops[1].ratio = 2; mat[1][0] = 1; }

/** 188 numbers separated by commas: six operators of 24, the 36 links, and 4 times and 4 levels of pitch. */
FmPatch FmPatch::read(const std::string& text) {
  FmPatch p;
  const auto f = split(text, ',');
  if (f.size() != OPS * 24 + OPS * OPS + 8) return p;
  size_t at = 0;
  const auto next = [&] { return number(f[at++]); };
  for (auto& o : p.ops) {
    o.wave = int(clamp(next(), 0, OP_WAVES - 1));
    for (bool* b : {&o.fixed, &o.curveL, &o.curveR}) *b = next() > 0.5;
    for (double* v : {&o.ratio, &o.hz, &o.fine, &o.level, &o.vel, &o.rate, &o.ams, &o.out, &o.pan, &o.kbp, &o.kl, &o.kr}) *v = next();
    for (double& t : o.t) t = next();
    for (double& l : o.l) l = next();
  }
  for (auto& row : p.mat) for (double& v : row) v = next();
  for (double& t : p.pt) t = next();
  for (double& l : p.pl) l = next();
  return p;
}

void Stage4::start(const double* times, const double* levels, double first) {
  std::copy(times, times + 4, t);
  std::copy(levels, levels + 4, l);
  x = from = first;
  pos = 0;
  stage = 0;
}
/** Rising goes fast at first, falling is even: both sound natural in decibels. */
double Stage4::step(double dt) {
  while (stage < 4) {
    const double length = t[stage], to = l[stage];
    pos += dt;
    if (pos < length) {
      const double u = pos / length;
      return x = from + (to - from) * (to > from ? 1 - (1 - u) * (1 - u) * (1 - u) : u);
    }
    dt = pos - length;
    x = from = to;
    pos = 0;
    stage = stage == 2 ? 4 : stage == 3 ? 5 : stage + 1;
  }
  return x;
}

/** Louder or softer with the distance to the break point; exponential curves start slowly. */
static double keyLevel(const OperatorSpec& o, double midi) {
  const double d = midi - o.kbp, third = std::fabs(d) / 3;
  return (d < 0 ? o.kl : o.kr) * ((d < 0 ? o.curveL : o.curveR) ? 4 * (std::exp2(third / 5) - 1) : 8 * third) / 96;
}

/** How much modulation fits before sidebands fold back into the audible band; a note gives up index only beyond that. */
OperatorVoice::Limits OperatorVoice::limits(const int* order, double room) const {
  Limits out{};
  const double ceiling = sr * 1.4;
  double slope[OPS] = {}, width[OPS] = {};
  for (int k = 0; k < OPS; k++) { out.link[k] = out.loop[k] = 1; out.top[k] = 1; }
  for (int q = 0; q < n; q++) {
    const int i = order[q];
    const Op& o = ops[q];
    double x[OPS], from[OPS], wide[OPS];
    int mods = 0;
    for (int e = 0; e < n; e++) {
      const int a = order[e];
      if (a == i || !(swing[a][i] > 0)) continue;
      x[mods] = 2 * PI * swing[a][i] * room * ops[e].gain0;
      from[mods] = slope[a] > 0 ? slope[a] : ops[e].f;
      wide[mods++] = width[a] > 0 ? width[a] : ops[e].f;
    }
    // Sidebands fade out a little after the index: J_n(x) is inaudible from about x + 2.4·∛x + 1.5.
    const auto reachOf = [&](double k) { double sum = o.f; for (int m = 0; m < mods; m++) sum += (x[m] * k + 2.4 * std::cbrt(x[m] * k)) * from[m] + 1.5 * wide[m]; return sum; };
    const bool pure = o.loop < 0; // sine and noise keep one harmonic (marked while starting)
    int top = pure ? 1 : 16;
    while (top > 1 && !(top * reachOf(1) < sr * 0.42)) top /= 2;
    if (reachOf(1) > ceiling) {
      double lo = 0, hi = 1;
      for (int s = 0; s < 12; s++) { const double mid = (lo + hi) / 2; (reachOf(mid) > ceiling ? hi : lo) = mid; }
      out.link[i] = lo;
    }
    out.top[i] = top;
    out.loop[i] = clamp(1.25 - o.f / 5200, 0.12, 1);
    const double fed = o.f * swing[i][i] * o.gain0 * out.loop[i];
    slope[i] = o.f * std::sqrt(top) + fed * 3;
    for (int m = 0; m < mods; m++) slope[i] += x[m] * out.link[i] * from[m];
    width[i] = top * reachOf(out.link[i]) + fed * 40;
    out.width = std::max(out.width, width[i]);
  }
  return out;
}

void OperatorVoice::start(const FmPatch& p, const FmControls& controls, double midi, double vel, double sampleRate, uint32_t seed) {
  static constexpr double METAL[OPS] = {0, 0.071, 0.113, 0.191, 0.307, 0.433};
  c = controls;
  sr = sampleRate;
  random = Random(seed);
  voices = int(clamp(c.voices, 1, STACK));
  const double f0 = hertz(midi), width = c.spread > 0 ? c.width : 0;
  for (int a = 0; a < OPS; a++) for (int b = 0; b < OPS; b++) swing[a][b] = a == b ? p.mat[a][b] * p.mat[a][b] * c.feedback : p.mat[a][b] * 2 * c.index;

  double gain[OPS];
  for (int i = 0; i < OPS; i++) gain[i] = p.ops[i].level > 0 ? levelGain(clamp(p.ops[i].level + p.ops[i].vel * (vel - 0.8) * 0.42 + keyLevel(p.ops[i], midi), 0, 1.04)) : 0;
  // Only operators that can be heard, straight or through others.
  bool heard[OPS] = {};
  for (int i = 0; i < OPS; i++) heard[i] = p.ops[i].out > 0 && gain[i] > 0;
  for (int pass = 0; pass < OPS; pass++) for (int a = 0; a < OPS; a++) for (int b = 0; b < OPS; b++) if (heard[b] && a != b && swing[a][b] > 0 && gain[a] > 0) heard[a] = true;
  // Modulators first. Operators that modulate each other in a circle need one-sample steps instead.
  int order[OPS];
  bool left[OPS];
  std::copy(heard, heard + OPS, left);
  n = 0;
  cyclic = false;
  for (;;) {
    int first = -1, any = -1;
    for (int i = OPS - 1; i >= 0; i--) {
      if (!left[i]) continue;
      if (any < 0) any = i;
      bool free = true;
      for (int a = 0; a < OPS; a++) if (left[a] && a != i && swing[a][i] > 0) free = false;
      if (free) { first = i; break; }
    }
    if (any < 0) break;
    if (first < 0) { cyclic = true; first = any; }
    order[n++] = first;
    left[first] = false;
  }
  for (int q = 0; q < n; q++) {
    const OperatorSpec& s = p.ops[order[q]];
    Op& o = ops[q];
    const int i = o.i = order[q];
    const double bent = s.out > 0 ? 1 : 1 + c.metal * METAL[i];
    o.f = (s.fixed ? s.hz : f0 * s.ratio * bent) * std::exp2(s.fine / 1200);
    o.gain0 = gain[i];
    o.loop = s.wave == 0 || s.wave == 6 ? -1 : 0;
  }
  const Limits fit = limits(order, 1);
  // Notes whose sidebands stay low need no oversampling: half the work, same sound.
  over = fit.width < sr * 0.4 ? 1 : 2;
  rate = sr * over;
  stereo = voices > 1 && width > 0;
  for (int q = 0; q < n; q++) {
    const int i = order[q];
    const OperatorSpec& s = p.ops[i];
    Op& o = ops[q];
    o.noise = s.wave == 6;
    o.table = waves().op[s.wave][int(std::lround(std::log2(fit.top[i])))].data();
    const double quick = std::exp2(-s.rate * 7 * clamp(midi / 3 - 7, 0, 31) / 32);
    double t[4];
    for (int k = 0; k < 4; k++) t[k] = s.t[k] * quick * (k ? c.time : 1);
    o.env.start(t, s.l, s.l[3] > 0 ? s.l[3] : 0);
    o.ams = s.ams; o.out = s.out; o.amp = o.next = o.gain = 0; o.x = -1; o.quiet = false;
    o.loop = swing[i][i] * 0.5 * fit.loop[i] * WAVE;
    o.left = s.out * std::cos((s.pan + 1) * PI / 4) * std::sqrt(2.0);
    o.right = s.out * std::sin((s.pan + 1) * PI / 4) * std::sqrt(2.0);
    if (s.out > 0 && s.pan != 0) stereo = true;
    o.count = 0;
    for (int e = 0; e < n; e++) if (e != q && swing[order[e]][i] > 0) { o.from[o.count] = order[e]; base[i][o.count] = swing[order[e]][i] * fit.link[i] * WAVE / (o.noise ? NOISE_CYCLES : 1); o.by[o.count] = base[i][o.count]; o.count++; }
  }
  const double cents = 4 + c.spread * 46;
  for (int v = 0; v < voices; v++) {
    const double x = voices < 2 ? 0 : double(v) / (voices - 1) * 2 - 1;
    tune[v] = std::exp2(std::copysign(std::pow(std::fabs(x), 1.4), x) * cents / 1200);
    sideL[v] = std::cos((x * width + 1) * PI / 4) * std::sqrt(2.0);
    sideR[v] = std::sin((x * width + 1) * PI / 4) * std::sqrt(2.0);
    for (int i = 0; i < OPS; i++) { phase[v][i] = v ? random() * WAVE : 0; last[v][i] = prev[v][i] = 0; }
  }
  level = 1 / std::sqrt(voices);
  bends = false;
  double pt[4];
  for (int k = 0; k < 4; k++) { pt[k] = p.pt[k] * c.time; if (p.pl[k] != 0) bends = true; }
  pitch.start(pt, p.pl, p.pl[3]);
  std::fill(std::begin(lineL), std::end(lineL), 0);
  std::fill(std::begin(lineR), std::end(lineR), 0);
  std::memset(bus, 0, sizeof bus);
  at = BLOCK;
  time = lfoPhase = bend = 0;
  lfoHold = random() * 2 - 1;
  reach = 1;
  released = false;
  silent = n == 0;
}

void OperatorVoice::release() {
  if (released) return;
  released = true;
  for (int q = 0; q < n; q++) ops[q].env.release();
  pitch.release();
}

void OperatorVoice::block() {
  const int m = BLOCK * over;
  std::fill(mixL, mixL + m, 0);
  if (stereo) std::fill(mixR, mixR + m, 0);
  if (!silent) {
    const double dt = BLOCK / sr;
    double wobble = 0;
    if (c.vib > 0 || c.trem > 0) {
      lfoPhase += dt * c.rate;
      if (lfoPhase >= 1) { lfoPhase -= std::floor(lfoPhase); lfoHold = random() * 2 - 1; }
      const double x = lfoPhase;
      wobble = c.wave == 3 ? (x < 0.5 ? 1 : -1) : c.wave == 2 ? 1 - 2 * x : c.wave == 1 ? 1 - 4 * std::fabs(std::fmod(x + 0.25, 1) - 0.5) : c.wave == 4 ? lfoHold : std::sin(2 * PI * x);
      if (c.delay > 0) wobble *= clamp((time - c.delay) / (c.delay * 0.5 + 0.05), 0, 1);
    }
    time += dt;
    const double cents = bend + c.vib * wobble + (bends ? pitch.step(dt) * 100 : 0), t = cents != 0 ? std::exp2(cents / 1200) : 1;
    const double dip = c.trem * (0.5 - 0.5 * wobble), push = clamp(reach, 0, 4);
    bool heard = false;
    for (int q = 0; q < n; q++) {
      Op& o = ops[q];
      const double x = o.env.step(dt);
      if (x != o.x) { o.x = x; o.gain = levelGain(x) * o.gain0; }
      o.next = o.gain * (1 - dip * o.ams);
      for (int e = 0; e < o.count; e++) o.by[e] = base[o.i][e] * push;
      if (o.out > 0 && (o.next > 0 || o.amp > 0 || o.env.stage < 3 || o.env.l[3] > 0)) heard = true;
    }
    silent = !heard;
    for (int v = 0; v < voices; v++) cyclic ? bySample(v, t) : byOperator(v, t);
    for (int q = 0; q < n; q++) ops[q].amp = ops[q].next;
  }
  if (over == 1) {
    std::copy(mixL, mixL + BLOCK, outL);
    if (stereo) std::copy(mixR, mixR + BLOCK, outR);
  } else {
    std::memmove(lineL, lineL + m, sizeof(double) * TAPS);
    std::copy(mixL, mixL + m, lineL + TAPS);
    decimate(lineL, outL);
    if (stereo) {
      std::memmove(lineR, lineR + m, sizeof(double) * TAPS);
      std::copy(mixR, mixR + m, lineR + TAPS);
      decimate(lineR, outR);
    }
  }
  at = 0;
}

/** Each operator writes a whole block, then feeds the next ones. */
void OperatorVoice::byOperator(int v, double t) {
  const int m = BLOCK * over;
  for (int q = 0; q < n; q++) {
    Op& o = ops[q];
    const int i = o.i;
    double* out = bus[i];
    const float* wave = o.table;
    const double step = o.f * t * tune[v] / rate / (o.noise ? NOISE_CYCLES : 1) * WAVE, grow = (o.next - o.amp) / m;
    double ph = phase[v][i] + SAFE, amp = o.amp;
    if (amp == 0 && o.next == 0) { // an operator that has died away only keeps its place
      std::fill(out, out + m, 0);
      ph += step * m;
      phase[v][i] = ph - std::floor(ph / WAVE) * WAVE;
      last[v][i] = prev[v][i] = 0;
      continue;
    }
    const double* mod = nothing;
    if (o.count) {
      double* sum = bus[OPS];
      for (int k = 0; k < m; k++) sum[k] = bus[o.from[0]][k] * o.by[0];
      for (int e = 1; e < o.count; e++) for (int k = 0; k < m; k++) sum[k] += bus[o.from[e]][k] * o.by[e];
      mod = sum;
    }
    double y1 = last[v][i], y2 = prev[v][i];
    const double loop = o.loop;
    for (int k = 0; k < m; k++) {
      ph += step;
      amp += grow;
      const double x = ph + mod[k] + (y1 + y2) * loop;
      const int64_t j = int64_t(x);
      const double a = wave[j & WAVE_MASK];
      y2 = y1;
      y1 = (a + (x - double(j)) * (wave[(j & WAVE_MASK) + 1] - a)) * amp;
      out[k] = y1;
    }
    last[v][i] = y1;
    prev[v][i] = y2;
    phase[v][i] = ph - std::floor(ph / WAVE) * WAVE;
    if (!(o.out > 0)) continue;
    const double l = level * o.left * (stereo ? sideL[v] : 1), r = level * o.right * sideR[v];
    for (int k = 0; k < m; k++) mixL[k] += out[k] * l;
    if (stereo) for (int k = 0; k < m; k++) mixR[k] += out[k] * r;
  }
}

/** Free links may loop back; operators then read what the others did one sample ago. */
void OperatorVoice::bySample(int v, double t) {
  const int m = BLOCK * over;
  for (int k = 0; k < m; k++) {
    double l = 0, r = 0;
    for (int q = 0; q < n; q++) {
      Op& o = ops[q];
      const int i = o.i;
      double x = SAFE + (phase[v][i] += o.f * t * tune[v] / rate / (o.noise ? NOISE_CYCLES : 1) * WAVE) + (last[v][i] + prev[v][i]) * o.loop;
      for (int e = 0; e < o.count; e++) x += last[v][o.from[e]] * o.by[e];
      const int64_t j = int64_t(x);
      const double a = o.table[j & WAVE_MASK], y = (a + (x - double(j)) * (o.table[(j & WAVE_MASK) + 1] - a)) * (o.amp + (o.next - o.amp) * (k + 1) / m);
      prev[v][i] = last[v][i];
      last[v][i] = y;
      l += y * o.left;
      r += y * o.right;
    }
    mixL[k] += l * level * (stereo ? sideL[v] : 1);
    if (stereo) mixR[k] += r * level * sideR[v];
  }
  for (int i = 0; i < OPS; i++) phase[v][i] -= std::floor(phase[v][i] / WAVE) * WAVE;
}

/** Halfband low-pass (63 taps, Kaiser) that brings the double rate back to the one of the host. */
void OperatorVoice::decimate(const double* line, double* out) const {
  static const std::array<double, 16> half = [] {
    const auto bessel = [](double x) { double sum = 1, term = 1; for (int k = 1; k < 30; k++) { term *= (x / (2 * k)) * (x / (2 * k)); sum += term; } return sum; };
    std::array<double, 16> h{};
    double sum = 0.5;
    for (int j = 0; j < 16; j++) { const int k = 2 * j + 1; h[size_t(j)] = std::sin(PI * k / 2) / (PI * k) * bessel(8 * std::sqrt(1 - (k / 32.0) * (k / 32.0))) / bessel(8); sum += 2 * h[size_t(j)]; }
    for (double& v : h) v /= sum;
    return h;
  }();
  for (int k = 0; k < BLOCK; k++) {
    const double* mid = line + 2 * k + 33;
    double y = mid[0] * 0.5;
    for (int j = 0; j < 16; j++) y += half[size_t(j)] * (mid[-2 * j - 1] + mid[2 * j + 1]);
    out[k] = y;
  }
}

/** The result does not depend on how the calls are cut. */
void OperatorVoice::render(double* l, double* r, int count) {
  for (int i = 0; i < count; i++) {
    if (at == BLOCK) block();
    l[i] = outL[at];
    r[i] = stereo ? outR[at] : outL[at];
    at++;
  }
}

}  // namespace nova
