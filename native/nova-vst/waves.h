// Band-limited waves shared by every instance: classic shapes, the ends of the morphing tables and the operator waves.
#pragma once
#include "nova.h"

namespace nova {

constexpr int WAVE = 4096;
constexpr int WAVE_MASK = WAVE - 1;

/** One period in several versions, a third of an octave apart, so that no harmonic goes past the limit of the ear. */
struct Wave {
  std::vector<int> tops;                 // from most harmonics to least
  std::vector<std::vector<float>> maps;  // WAVE + 1 samples each
  const float* pick(double most) const {
    size_t i = 0;
    while (i + 1 < tops.size() && tops[i] > most) i++;
    return maps[i].data();
  }
};
inline double look(const float* w, double phase) { // phase in 0…1
  const double x = phase * WAVE;
  const int i = int(x);
  const double f = x - i, a = w[i & WAVE_MASK];
  return a + (w[(i & WAVE_MASK) + 1] - a) * f;
}

enum Shape { SINE, TRIANGLE, SAW, SQUARE };
enum { TABLES = 6, OP_WAVES = 7 };
struct Library {
  Wave classic[4];
  Wave table[TABLES][2];
  std::vector<float> op[OP_WAVES][5]; // 1, 2, 4, 8 and 16 harmonics
};
const Library& waves();

}  // namespace nova
