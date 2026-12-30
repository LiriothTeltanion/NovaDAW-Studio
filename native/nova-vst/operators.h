// Six operators that push each other's phase, sample by sample: the core of «Operador». Same rules as the app.
#pragma once
#include "waves.h"

namespace nova {

constexpr int OPS = 6;
struct OperatorSpec {
  int wave = 0;
  bool fixed = false, curveL = false, curveR = false; // true: exponential
  double ratio = 1, hz = 440, fine = 0, level = 0, vel = 0.2, rate = 0, ams = 0, out = 0, pan = 0, kbp = 60, kl = 0, kr = 0;
  double t[4] = {0.002, 0.6, 1.5, 0.25}, l[4] = {1, 0.85, 0.7, 0};
};
struct FmPatch {
  OperatorSpec ops[OPS];
  double mat[OPS][OPS] = {};
  double pt[4] = {}, pl[4] = {};
  FmPatch();
  static FmPatch read(const std::string& text);
};
struct FmControls { double index = 1, feedback = 1, metal = 0, time = 1, rate = 5, delay = 0, vib = 0, trem = 0, spread = 0, width = 0.5; int wave = 0, voices = 1; };

struct Stage4 {
  double t[4], l[4], x = 0, from = 0, pos = 0;
  int stage = 0; // 4 is the held one, 5 the end
  void start(const double* times, const double* levels, double first);
  void release() { stage = 3; from = x; pos = 0; }
  double step(double dt);
};

class OperatorVoice {
  static constexpr int BLOCK = 16, TAPS = 63, STACK = 5;
  struct Op {
    int i; bool noise, quiet; const float* table; Stage4 env;
    double f, gain0, ams, out, amp, next, x, gain, loop, left, right;
    int from[OPS]; double by[OPS]; int count;
  };
  Op ops[OPS];
  int n = 0, over = 1, voices = 1;
  bool cyclic = false, stereo = false, silent = true, released = false, bends = false;
  double sr = 48000, rate = 48000, level = 1, time = 0, lfoPhase = 0, lfoHold = 0;
  double tune[STACK], sideL[STACK], sideR[STACK], phase[STACK][OPS], last[STACK][OPS], prev[STACK][OPS];
  double swing[OPS][OPS];
  FmControls c;
  Stage4 pitch;
  Random random{1};
  double bus[OPS + 1][BLOCK * 2], nothing[BLOCK * 2] = {}, mixL[BLOCK * 2], mixR[BLOCK * 2], lineL[TAPS + BLOCK * 2], lineR[TAPS + BLOCK * 2], outL[BLOCK], outR[BLOCK];
  int at = BLOCK;
  double base[OPS][OPS]; // links as the note began, to follow the big control
  struct Limits { double link[OPS], loop[OPS]; int top[OPS]; double width; };
  Limits limits(const int* order, double room) const;
  void block();
  void byOperator(int v, double t);
  void bySample(int v, double t);
  void decimate(const double* line, double* out) const;
 public:
  double bend = 0;  // cents
  double reach = 1; // modulation, times the one it began with
  void start(const FmPatch& p, const FmControls& controls, double midi, double vel, double sampleRate, uint32_t seed);
  void release();
  bool finished() const { return silent; }
  void render(double* l, double* r, int count);
};

}  // namespace nova
