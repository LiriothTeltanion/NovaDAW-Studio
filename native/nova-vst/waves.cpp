#include "waves.h"

namespace nova {

static Wave build(int most, const std::function<double(int)>& level, bool even) {
  static const std::vector<double> sine = [] { std::vector<double> s(WAVE); for (int i = 0; i < WAVE; i++) s[size_t(i)] = std::sin(2 * PI * i / WAVE); return s; }();
  Wave w;
  for (double t = most; ; t /= 1.26) { const int n = std::max(1, int(t)); if (w.tops.empty() || n < w.tops.back()) w.tops.push_back(n); if (n == 1) break; }
  w.maps.resize(w.tops.size());
  std::vector<double> y(WAVE, 0);
  int h = 1;
  for (size_t m = w.tops.size(); m-- > 0;) {
    for (; h <= w.tops[m]; h++) {
      const double a = level(h);
      if (a != 0) for (int i = 0; i < WAVE; i++) y[size_t(i)] += a * sine[size_t((int64_t(h) * i) & WAVE_MASK)];
    }
    w.maps[m].assign(y.begin(), y.end());
    w.maps[m].push_back(float(y[0]));
  }
  if (even) { // the whole wave reaches 1, and the versions with fewer harmonics keep the same proportions
    double peak = 0;
    for (double v : y) peak = std::max(peak, std::fabs(v));
    for (auto& map : w.maps) for (float& v : map) v = float(v / peak);
  }
  return w;
}

static double bump(int h, double f0, double center, double width) { const double x = (h * f0 - center) / width; return std::exp(-x * x); }
static double pick(int h, std::initializer_list<std::pair<int, double>> list, double other = 0) { for (auto& [k, v] : list) if (k == h) return v; return other; }

const Library& waves() {
  static const Library* all = [] {
    auto* l = new Library;
    l->classic[SINE] = build(1, [](int) { return 1.0; }, false);
    l->classic[TRIANGLE] = build(256, [](int h) { return h % 2 ? (h % 4 == 1 ? 1.0 : -1.0) * 8 / (PI * PI * h * h) : 0.0; }, false);
    l->classic[SAW] = build(1024, [](int h) { return 2 / (PI * h) * (h % 2 ? 1 : -1); }, false);
    l->classic[SQUARE] = build(1024, [](int h) { return h % 2 ? 4 / (PI * h) : 0.0; }, false);
    const std::function<double(int)> ends[TABLES][2] = {
      {[](int h) { return h == 1 ? 1 : 0.25 / (h * h); }, [](int h) { return 1.0 / h; }},
      {[](int h) { return h % 2 ? 1.0 / h : 0; }, [](int h) { return std::fabs(std::sin(h * 0.12 * PI)) * 2 / h; }},
      {[](int h) { return (0.15 + bump(h, 130, 730, 160) + 0.6 * bump(h, 130, 1090, 180)) / std::pow(h, 0.6); }, [](int h) { return (0.2 + bump(h, 130, 300, 90) + 0.9 * bump(h, 130, 2300, 320)) / std::pow(h, 0.6); }},
      {[](int h) { return pick(h, {{1, 1}, {4, 0.6}, {7, 0.5}, {9, 0.4}}); }, [](int h) { return h % 5 == 0 || h % 7 == 1 ? 1.1 / std::pow(h, 0.45) : 0.04; }},
      {[](int h) { return h <= 32 && (h & (h - 1)) == 0 ? 1 / std::sqrt(h) : 0; }, [](int h) { for (int k : {1, 3, 5, 9, 11, 17, 23, 29}) if (k == h) return 1 / std::pow(h, 0.4); return 0.0; }},
      {[](int h) { return pick(h, {{1, 1}, {2, 0.8}, {3, 0.3}}); }, [](int h) { return pick(h, {{1, 0.8}, {2, 1}, {3, 0.6}, {4, 0.8}, {6, 0.5}, {8, 0.6}, {10, 0.2}, {12, 0.2}, {16, 0.3}}); }},
    };
    for (int t = 0; t < TABLES; t++) for (int e = 0; e < 2; e++) l->table[t][e] = build(48, ends[t][e], true);
    const std::function<double(int)> ops[OP_WAVES] = {
      [](int h) { return h == 1 ? 1.0 : 0; }, [](int h) { return h % 2 ? (h % 4 == 1 ? 1.0 : -1.0) / (h * h) : 0; }, [](int h) { return 1.0 / h; }, [](int h) { return h % 2 ? 1.0 / h : 0; },
      [](int h) { return h == 1 ? 1 : h % 2 ? 0 : -0.85 / (h * h - 1.0) * 2; }, [](int h) { return pick(h, {{1, 1}, {2, 0.7}, {3, 0.5}, {4, 0.45}, {6, 0.25}, {8, 0.3}}); }, nullptr,
    };
    for (int w = 0; w < OP_WAVES; w++) for (int k = 0; k < 5; k++) {
      std::vector<double> y(WAVE + 1, 0);
      const int top = 1 << k;
      if (!ops[w]) { Random random(4801); for (int i = 0; i < WAVE; i++) y[size_t(i)] = random() * 2 - 1; }
      else {
        for (int h = 1; h <= top; h++) {
          const double a = ops[w](h) * (top > 1 ? std::cos(PI * (h - 1) / (2 * top)) : 1);
          if (a != 0) for (int i = 0; i < WAVE; i++) y[size_t(i)] += a * std::sin(2 * PI * ((h * i) % WAVE) / WAVE);
        }
        double peak = 0;
        for (double v : y) peak = std::max(peak, std::fabs(v));
        for (double& v : y) v /= peak;
      }
      y[WAVE] = y[0];
      l->op[w][k].assign(y.begin(), y.end());
    }
    return l;
  }();
  return *all;
}

}  // namespace nova
