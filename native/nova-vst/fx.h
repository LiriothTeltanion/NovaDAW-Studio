// Effects shared by the instruments. Everything runs in 64-bit floats.
#pragma once
#include "nova.h"

namespace nova {

/** Second-order filter with the same formulas browsers use, so patches keep their tone. */
struct Biquad {
  double b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  double z[2][2] = {};
  enum Kind { LOW, HIGH, BAND, SHELF_HIGH, SHELF_LOW, PEAK, ALL };
  void set(Kind kind, double f, double q, double rate, double gain = 0) {
    f = clamp(f, 10, rate * 0.49);
    const double w = 2 * PI * f / rate, c = std::cos(w), s = std::sin(w);
    double a0 = 1;
    if (kind == LOW || kind == HIGH) {
      const double alpha = s / (2 * std::pow(10.0, q / 20));
      const double k = kind == LOW ? 1 - c : 1 + c;
      b0 = b2 = k / 2; b1 = kind == LOW ? k : -k;
      a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha;
    } else if (kind == BAND) {
      const double alpha = s / (2 * std::max(0.05, q));
      b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha;
    } else if (kind == ALL) {
      const double alpha = s / (2 * std::max(0.05, q));
      b0 = 1 - alpha; b1 = -2 * c; b2 = 1 + alpha; a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha;
    } else if (kind == PEAK) {
      const double A = std::pow(10.0, gain / 40), alpha = s / (2 * std::max(0.05, q));
      b0 = 1 + alpha * A; b1 = -2 * c; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * c; a2 = 1 - alpha / A;
    } else {
      const double A = std::pow(10.0, gain / 40), sq = 2 * std::sqrt(A) * s / 2 * std::sqrt(2.0);
      const double m = kind == SHELF_HIGH ? 1 : -1;
      b0 = A * ((A + 1) + m * (A - 1) * c + sq); b1 = -2 * m * A * ((A - 1) + m * (A + 1) * c); b2 = A * ((A + 1) + m * (A - 1) * c - sq);
      a0 = (A + 1) - m * (A - 1) * c + sq; a1 = 2 * m * ((A - 1) - m * (A + 1) * c); a2 = (A + 1) - m * (A - 1) * c - sq;
    }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  }
  double run(int ch, double x) {
    const double y = b0 * x + z[ch][0];
    z[ch][0] = b1 * x - a1 * y + z[ch][1];
    z[ch][1] = b2 * x - a2 * y;
    return y;
  }
  void clear() { std::memset(z, 0, sizeof z); }
  /** Decibels at a frequency, for the drawings. */
  double gainAt(double f, double rate) const {
    const double w = 2 * PI * f / rate, c1 = std::cos(w), s1 = std::sin(w), c2 = std::cos(2 * w), s2 = std::sin(2 * w);
    const double nr = b0 + b1 * c1 + b2 * c2, ni = b1 * s1 + b2 * s2, dr = 1 + a1 * c1 + a2 * c2, di = a1 * s1 + a2 * s2;
    return 10 * std::log10((nr * nr + ni * ni + 1e-20) / (dr * dr + di * di + 1e-20));
  }
};

struct Line {
  std::vector<double> y;
  size_t at = 0;
  void size(size_t n) { y.assign(std::max<size_t>(n, 4), 0); at = 0; }
  void push(double x) { y[at] = x; if (++at == y.size()) at = 0; }
  /** `d` samples ago, between samples too. 1 is the last one written. */
  double back(double d) const {
    const double n = double(y.size());
    d = clamp(d, 1, n - 2);
    const size_t i = size_t(d);
    const double f = d - double(i);
    const size_t a = (at + y.size() - i) % y.size(), b = (a + y.size() - 1) % y.size();
    return y[a] + (y[b] - y[a]) * f;
  }
};

/** Takes away what does not move: uneven distortion leaves the wave off its centre. */
struct Center {
  double x[2] = {}, y[2] = {}, k = 0.999;
  void prepare(double sr, double f) { k = std::exp(-2 * PI * f / sr); x[0] = x[1] = y[0] = y[1] = 0; }
  double run(int ch, double in) { y[ch] = in - x[ch] + k * y[ch]; x[ch] = in; return y[ch]; }
};

/** ln(cosh x), the area under tanh. */
inline double logcosh(double x) { x = std::fabs(x); return x - 0.6931471805599453 + std::log1p(std::exp(-2 * x)); }
/**
 * A curve applied to the area between two samples instead of to each sample: distortion without the harsh foldback of
 * digital clipping, at the rate of the host. `f` is the curve and `F` the area under it.
 */
struct Smooth {
  double x[2] = {}, area[2] = {};
  bool stale[2] = {true, true};
  template <class C, class A> double run(int ch, double in, const C& f, const A& F) {
    if (stale[ch]) { area[ch] = F(x[ch]); stale[ch] = false; }
    const double now = F(in), d = in - x[ch];
    const double y = std::fabs(d) < 1e-6 ? f((in + x[ch]) / 2) : (now - area[ch]) / d;
    x[ch] = in;
    area[ch] = now;
    return y;
  }
  /** The curve changed: the area kept from the old one means nothing now, and using it would sound like a gunshot. */
  void renew() { stale[0] = stale[1] = true; }
  void clear() { x[0] = x[1] = 0; renew(); }
};
/** Soft and slightly uneven clipping, like a valve. */
struct Saturator {
  Smooth s;
  double k = 1, bias = 0, zero = 0, top = 1, was = -1;
  void set(double amount) {
    if (amount == was) return;
    was = amount;
    s.renew();
    k = 1 + amount * 11;
    bias = 0.12 * std::min(1.0, amount * 2);
    zero = std::tanh(k * bias);
    top = std::tanh(k * (1 + bias)) - zero;
  }
  double run(int ch, double x) {
    return s.run(ch, x, [this](double v) { return (std::tanh(k * (v + bias)) - zero) / top; }, [this](double v) { return (logcosh(k * (v + bias)) / k - zero * v) / top; });
  }
};

/** Tape, valve or hard clipping, with a bump in the lows and a tilt of the highs. */
struct Warm {
  Smooth s;
  Biquad bump, air;
  double rate = 48000, amount = -1, tone = -1, push = 1, trim = 1;
  int type = -1;
  void prepare(double sr) { rate = sr; amount = -1; s.clear(); bump.clear(); air.clear(); }
  void run(double* a, double* b, int n, double x, int kind, double light) {
    if (x < 0.004) { amount = -1; return; }
    if (x != amount || kind != type || light != tone) {
      if (kind != type) s.renew();
      amount = x; type = kind; tone = light;
      push = 1 + 7 * x * x + x;
      trim = std::pow(push, -0.85);
      bump.set(Biquad::PEAK, 95, 0.8, rate, kind == 0 ? 2.5 * x : 0);
      air.set(Biquad::SHELF_HIGH, 6500, 0.7, rate, (light - 0.5) * 14 - (kind == 0 ? 4 * x : 0));
    }
    double* ch[2] = {a, b};
    for (int c = 0; c < 2; c++) for (int i = 0; i < n; i++) {
      const double in = ch[c][i] * push;
      double y;
      if (kind == 0) y = s.run(c, in, [](double v) { return std::tanh(1.1 * v) / 1.1; }, [](double v) { return logcosh(1.1 * v) / 1.21; });
      else if (kind == 1) {
        static const double z = std::tanh(0.252), slope = 1.4 * (1 - z * z);
        y = s.run(c, in, [](double v) { return (std::tanh(1.4 * (v + 0.18)) - z) / slope; }, [](double v) { return (logcosh(1.4 * (v + 0.18)) / 1.4 - z * v) / slope; });
      } else {
        y = s.run(c, in, [](double v) { const double w = std::fabs(1.7 * v); return (w < 0.6 ? 1.7 * v : std::copysign(0.6 + 0.35 * std::tanh((w - 0.6) / 0.35), v)) / 1.7; },
          [](double v) { const double w = std::fabs(1.7 * v); return (w < 0.6 ? w * w / 2 : 0.18 + 0.6 * (w - 0.6) + 0.1225 * logcosh((w - 0.6) / 0.35)) / 2.89; });
      }
      ch[c][i] = air.run(c, bump.run(c, y)) * trim;
    }
  }
};

/** Three lines that drift a third of a turn apart: thick, and with no beat of their own. */
struct Wide {
  Line line;
  Line right;
  double phase = 0, fast = 0, rate = 48000;
  void prepare(double sr) { rate = sr; line.size(size_t(sr * 0.05)); right.size(size_t(sr * 0.05)); }
  void run(double* a, double* b, int n, double amount, double speed) {
    if (amount < 0.004) return;
    static const double side[3][2] = {{std::cos(0.15 * PI / 4), std::sin(0.15 * PI / 4)}, {0.7071, 0.7071}, {std::cos(1.85 * PI / 4), std::sin(1.85 * PI / 4)}};
    for (int i = 0; i < n; i++) {
      line.push(a[i]); right.push(b[i]);
      phase += speed / rate; phase -= std::floor(phase);
      fast += speed * 7.3 / rate; fast -= std::floor(fast);
      double l = 0, r = 0;
      for (int k = 0; k < 3; k++) {
        const double d = (0.011 + k * 0.0035 + 0.0021 * std::sin(2 * PI * (phase + k / 3.0)) + 0.00028 * std::sin(2 * PI * (fast + k / 3.0))) * rate;
        const double x = line.back(d), y = right.back(d), m = (x + y) * 0.7071;
        l += (m * 0.7 + x * 0.3) * side[k][0]; r += (m * 0.7 + y * 0.3) * side[k][1];
      }
      a[i] = a[i] * (1 - 0.4 * amount) + l * 0.62 * amount;
      b[i] = b[i] * (1 - 0.4 * amount) + r * 0.62 * amount;
    }
  }
};

/** Two tape heads that answer each other, left and right. */
struct Echo {
  Line line[2];
  Biquad dark, thin;
  double rate = 48000, time = 0, slow = 0, fast = 0, tone = -1, tail[2] = {};
  void prepare(double sr) { rate = sr; for (auto& l : line) l.size(size_t(sr * 4)); thin.set(Biquad::HIGH, 130, -3, sr); tone = -1; tail[0] = tail[1] = 0; dark.clear(); thin.clear(); time = 0; }
  void run(double* a, double* b, int n, double amount, double seconds, double feed, double light, double wow) {
    seconds = clamp(seconds, 0.02, 3.9);
    if (time == 0) time = seconds;
    if (light != tone) { tone = light; dark.set(Biquad::LOW, 700 * std::pow(14, light), -3, rate); }
    for (int i = 0; i < n; i++) {
      time += (seconds - time) * 0.0003; // glides like a tape when the tempo moves
      slow += 0.55 / rate; slow -= std::floor(slow);
      fast += 5.7 / rate; fast -= std::floor(fast);
      const double d = (time + wow * 2.5 * (0.0011 * std::sin(2 * PI * slow) + 0.00012 * std::sin(2 * PI * fast))) * rate;
      const double x = std::tanh(thin.run(0, dark.run(0, line[0].back(d)))), y = std::tanh(thin.run(1, dark.run(1, line[1].back(d))));
      line[0].push((a[i] + b[i]) * 0.5 * 0.7 * (amount > 0.004 ? 1 : 0) + y * feed);
      line[1].push(x * feed);
      const double wet = 0.95 * amount;
      a[i] += (x * 0.98 + y * 0.195) * wet * 1.2;
      b[i] += (y * 0.98 + x * 0.195) * wet * 1.2;
    }
  }
};

/** High-gain amplifier: tight lows and pushed mids, the valves, and a cabinet of four speakers after them. */
struct Amp {
  Smooth s;
  Biquad pre[2], post[5];
  double k = 1, trim = 1;
  void prepare(double sr) {
    pre[0].set(Biquad::HIGH, 105, 0.7, sr); pre[1].set(Biquad::PEAK, 850, 0.7, sr, 6);
    post[0].set(Biquad::HIGH, 75, 0.8, sr); post[1].set(Biquad::PEAK, 420, 0.9, sr, -5); post[2].set(Biquad::PEAK, 2600, 0.9, sr, 4);
    post[3].set(Biquad::LOW, 5200, 0.8, sr); post[4].set(Biquad::LOW, 6200, 0.6, sr);
    for (auto& f : pre) f.clear();
    for (auto& f : post) f.clear();
    s.clear();
  }
  void run(double* a, double* b, int n, double amount) {
    if (amount < 0.01) return;
    const double drive = 2 + amount * amount * 58;
    double* ch[2] = {a, b};
    for (int c = 0; c < 2; c++) for (int i = 0; i < n; i++) {
      double x = pre[1].run(c, pre[0].run(c, ch[c][i])) * drive;
      static const double z = std::tanh(0.2);
      x = s.run(c, x, [](double v) { return std::tanh(v + 0.2) - z; }, [](double v) { return logcosh(v + 0.2) - z * v; });
      for (auto& f : post) x = f.run(c, x);
      ch[c][i] = x * 0.2;
    }
  }
};

/** Room made of eight lines that feed each other, with their echoes smeared first. */
struct Reverb {
  static constexpr int N = 8;
  Line lines[N], smear[2][4], pre[2];
  double low[N] = {}, base[N] = {}, phase = 0, rate = 48000;
  Biquad cut;
  void prepare(double sr) {
    rate = sr;
    const double ms[N] = {31.1, 36.7, 41.3, 47.9, 53.1, 61.7, 67.3, 73.9};
    for (int i = 0; i < N; i++) { base[i] = ms[i] * sr / 1000; lines[i].size(size_t(base[i] * 2.4 + 64)); low[i] = 0; }
    const double ap[4] = {4.7, 7.3, 11.9, 17.1};
    for (int c = 0; c < 2; c++) { for (int k = 0; k < 4; k++) smear[c][k].size(size_t(ap[k] * (c ? 1.09 : 1) * sr / 1000) + 2); pre[c].size(size_t(sr * 0.12)); }
    cut.set(Biquad::HIGH, 160, 0, sr);
  }
  static double pass(Line& l, double x, double g) {
    const double d = l.y[l.at], v = x + d * g;
    l.push(v);
    return d - v * g;
  }
  /** Writes the room only: size 0…1, seconds to fade, dark 0…1. */
  void run(const double* a, const double* b, double* outL, double* outR, int n, double size, double seconds, double dark) {
    const double scale = 0.45 + 1.5 * size, damp = 0.15 + 0.6 * dark;
    double gain[N];
    for (int i = 0; i < N; i++) gain[i] = std::pow(10.0, -3 * base[i] * scale / rate / std::max(0.1, seconds));
    for (int s = 0; s < n; s++) {
      pre[0].push(cut.run(0, a[s])); pre[1].push(cut.run(1, b[s]));
      double x = pre[0].back(rate * (0.004 + 0.02 * size)), y = pre[1].back(rate * (0.005 + 0.02 * size));
      for (int k = 0; k < 4; k++) { x = pass(smear[0][k], x, 0.62); y = pass(smear[1][k], y, 0.62); }
      phase += 0.37 / rate;
      if (phase >= 1) phase -= 1;
      const double sway = std::sin(2 * PI * phase) * rate * 0.00032;
      double v[N], sum = 0;
      for (int i = 0; i < N; i++) {
        const double t = lines[i].back(base[i] * scale + (i & 1 ? sway : -sway) + 8);
        low[i] += (t - low[i]) * (1 - damp);
        v[i] = low[i] * gain[i];
        sum += v[i];
      }
      for (int i = 0; i < N; i++) lines[i].push((i & 1 ? y : x) * 0.4 + v[i] - sum * 0.25);
      outL[s] = (v[0] - v[2] + v[4] - v[6]) * 0.9 + v[1] * 0.25;
      outR[s] = (v[1] - v[3] + v[5] - v[7]) * 0.9 + v[0] * 0.25;
    }
  }
};

/** A room that grows instead of fading: echoes that get louder and stop at once. */
struct Backwards {
  static constexpr int TAPS = 40;
  Line line[2];
  Biquad tone;
  double rate = 48000, place[2][TAPS], sign[2][TAPS];
  void prepare(double sr) {
    rate = sr;
    for (auto& l : line) l.size(size_t(sr * 4.2));
    Random random(911);
    for (int c = 0; c < 2; c++) for (int k = 0; k < TAPS; k++) { place[c][k] = (k + random()) / TAPS; sign[c][k] = random() < 0.5 ? -1 : 1; }
  }
  void run(const double* a, const double* b, double* outL, double* outR, int n, double seconds, double light) {
    tone.set(Biquad::LOW, 1500 * std::pow(8, light), 0, rate);
    const double span = std::min(4.0, seconds * 0.6) * rate;
    for (int i = 0; i < n; i++) {
      line[0].push(a[i]); line[1].push(b[i]);
      double* out[2] = {outL, outR};
      for (int c = 0; c < 2; c++) {
        double y = 0;
        for (int k = 0; k < TAPS; k++) y += line[(k + c) & 1].back(1 + place[c][k] * span) * sign[c][k] * std::pow(place[c][k], 2.4);
        out[c][i] = tone.run(c, y) * 0.3;
      }
    }
  }
};

/** Bus compressor with one amount: threshold, ratio and make-up move together. */
struct Glue {
  double env = 0, rate = 48000;
  void prepare(double sr) { rate = sr; env = 0; }
  void run(double* a, double* b, int n, double amount, double attack = 0.006, double release = 0.09) {
    if (amount < 0.005) return;
    const double threshold = -10 - 20 * amount, ratio = 1.5 + 4 * amount, up = db(-threshold * (1 - 1 / ratio) * 0.42);
    const double fast = 1 - std::exp(-1 / (attack * rate)), slow = 1 - std::exp(-1 / (release * rate));
    for (int i = 0; i < n; i++) {
      const double level = 20 * std::log10(std::max(std::fabs(a[i]), std::fabs(b[i])) + 1e-9);
      const double over = std::max(0.0, level - threshold) * (1 - 1 / ratio);
      env += (over - env) * (over > env ? fast : slow);
      const double g = db(-env) * up;
      a[i] *= g; b[i] *= g;
    }
  }
};

/** Runs something at twice the rate, so that hard distortion does not fold back into the music. 23 samples late. */
struct Twice {
  static constexpr int TAPS = 47, MID = 23, LATE = 23;
  double h[TAPS], up[2][24] = {}, down[2][TAPS] = {};
  Twice() {
    double sum = 0;
    for (int i = 0; i < TAPS; i++) {
      const double x = (i - MID) / 2.0, w = 0.42 - 0.5 * std::cos(2 * PI * (i + 0.5) / TAPS) + 0.08 * std::cos(4 * PI * (i + 0.5) / TAPS);
      h[i] = (i == MID ? 1 : std::sin(PI * x) / (PI * x)) * 0.5 * w;
      if (i != MID && (i - MID) % 2 == 0) h[i] = 0;
      sum += h[i];
    }
    for (double& x : h) x /= sum;
  }
  void clear() { std::memset(up, 0, sizeof up); std::memset(down, 0, sizeof down); }
  template <class F> double run(int ch, double in, F&& f) {
    double* u = up[ch];
    std::memmove(u + 1, u, sizeof(double) * 23);
    u[0] = in;
    double even = 0;
    for (int k = 0; k < 24; k++) even += h[k * 2] * u[k];
    double* d = down[ch];
    std::memmove(d + 2, d, sizeof(double) * (TAPS - 2));
    d[1] = f(even * 2);
    d[0] = f(u[11] * h[MID] * 2);
    double y = d[MID] * h[MID];
    for (int k = 0; k < 24; k++) y += h[k * 2] * d[k * 2];
    return y;
  }
};

inline double saturate(double x, double amount) { // same curve as the app: tanh with its own level
  const double k = 1 + amount * 30;
  return std::tanh(k * x) / std::tanh(k);
}
/** Leaves everything under 0.8 alone and bends the rest, never past 1. */
inline double ceiling(double x) {
  const double a = std::fabs(x);
  return a < 0.8 ? x : std::copysign(0.8 + 0.2 * std::tanh((a - 0.8) / 0.2), x);
}

}  // namespace nova
