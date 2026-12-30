// Shared core of the Nova VST3 instruments: parameters, presets, sound packs and the engine interface.
// Every signal inside the instruments is a 64-bit float.
#pragma once
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <functional>
#include <map>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

namespace nova {

constexpr double PI = 3.14159265358979323846;
inline double clamp(double x, double lo, double hi) { return x < lo ? lo : x > hi ? hi : x; }
inline double db(double x) { return std::pow(10.0, x / 20.0); }
inline double hertz(double midi) { return 440.0 * std::pow(2.0, (midi - 69.0) / 12.0); }

/** The generator of the app (mulberry32), so that seeded sounds are the same in both places. */
struct Random {
  uint32_t a;
  explicit Random(uint32_t seed = 1) : a(seed) {}
  double operator()() {
    a += 0x6d2b79f5u;
    uint32_t t = a;
    t = (t ^ (t >> 15)) * (t | 1u);
    t ^= t + (t ^ (t >> 7)) * (t | 61u);
    return (t ^ (t >> 14)) / 4294967296.0;
  }
};

std::vector<std::string> split(const std::string& text, char by);
double number(const std::string& text, double fallback = 0);
std::wstring wide(const std::string& utf8);
std::string narrow(const std::wstring& text);
std::string readText(const std::wstring& path);
/** Folder with the sounds and pictures of this plugin: Contents/Resources of its bundle. */
std::wstring resources();
void setResources(const std::wstring& path);

// ---------- parameters ----------

struct Param {
  std::string id, name, group, unit;
  double lo = 0, hi = 1, def = 0;
  bool log = false;
  std::vector<std::string> options;
  int steps() const { return options.empty() ? 0 : int(options.size()) - 1; }
  double toPlain(double n) const {
    n = clamp(n, 0, 1);
    if (!options.empty()) return std::round(n * steps());
    return log ? lo * std::pow(hi / lo, n) : lo + (hi - lo) * n;
  }
  double toNorm(double v) const {
    if (!options.empty()) return steps() ? clamp(v / steps(), 0, 1) : 0;
    v = clamp(v, lo, hi);
    return log ? std::log(v / lo) / std::log(hi / lo) : (v - lo) / (hi - lo);
  }
  std::string text(double v) const;
};

struct Preset {
  std::string id, name, cat, tags, extra;
  std::vector<std::pair<int, double>> set;
};

struct Transport { bool playing = false; double bpm = 120, ppq = 0; };

/** A blow of the drummer: quarter of the loop, note and strength. */
struct Beat { double at; int key; double vel; };

/** Notes that the window plays, handed to the audio thread without locks. */
struct Tap { int key; float vel; };
class Taps {
  std::array<Tap, 64> ring{};
  std::atomic<unsigned> w{0}, r{0};
 public:
  void push(Tap t) { unsigned i = w.load(); if (i - r.load() < 64) { ring[i & 63] = t; w.store(i + 1); } }
  bool pop(Tap& t) { unsigned i = r.load(); if (i == w.load()) return false; t = ring[i & 63]; r.store(i + 1); return true; }
};

constexpr int BUSES = 8;

class Engine {
 public:
  std::vector<Param> params;
  std::unique_ptr<std::atomic<double>[]> values;
  std::vector<Preset> presets;
  std::atomic<int> preset{0};
  std::atomic<int> revision{0};      // grows when a preset changes many values at once
  std::atomic<float> peak[2]{};      // for the meter of the window
  std::atomic<uint32_t> hits[128]{}; // how many times each key has sounded
  std::atomic<bool> held[128]{};
  Taps taps;
  Transport transport;
  double rate = 48000;

  virtual ~Engine() = default;
  virtual void prepare(double sampleRate, int block) { rate = sampleRate; (void)block; }
  virtual void reset() {}
  virtual void noteOn(int key, double vel, int id) = 0;
  virtual void noteOff(int key, int id) = 0;
  virtual void control(int cc, double v) { (void)cc; (void)v; } // 64, 1, 128 pressure, 129 pitch bend
  /** Adds to nothing: writes `n` samples to out[bus * 2 + channel]. */
  virtual void render(double* const* out, int n) = 0;
  virtual void usePreset(int i);
  virtual std::string extra() const { return {}; }
  virtual void setExtra(const std::string&) {}
  virtual std::string status() const { return {}; }
  virtual int buses() const { return 1; }
  virtual std::vector<std::string> busNames() const { return {"Principal"}; }
  /** For the window: a word about one option, the name of a key, and what the drummer would play from its first bar. */
  virtual std::string hint(int param, int option) const { (void)param; (void)option; return {}; }
  virtual std::string keyName(int key) const { (void)key; return {}; }
  virtual std::vector<Beat> beats(double& length) const { length = 0; return {}; }
  // ---------- effects ----------
  virtual bool effect() const { return false; }
  virtual int latency() const { return 0; }
  /** What comes into an effect, 512 samples at a time. */
  double input[2][512] = {};

  // ---------- drawings of the window ----------
  static constexpr uint32_t SCOPE = 2048;
  std::array<std::atomic<float>, SCOPE> scope{};
  std::atomic<uint32_t> scopeAt{0};
  /** How many decibels a group of settings gives to a frequency. False when it does not change the tone. */
  virtual bool curve(const std::string& group, double hz, double& gain) const { (void)group; (void)hz; (void)gain; return false; }
  /** Attack, decay, sustain and release of a group. False when it is not an envelope. */
  virtual bool envelope(const std::string& group, double (&adsr)[4]) const { (void)group; (void)adsr; return false; }
  /** False while the sounds of the current settings are still being read. */
  virtual bool ready() const { return true; }

  double at(int i) const { return values[i].load(std::memory_order_relaxed); }
  void put(int i, double v) { values[i].store(v, std::memory_order_relaxed); }
  int find(const std::string& id) const { for (size_t i = 0; i < params.size(); i++) if (params[i].id == id) return int(i); return -1; }
  void seal() { values = std::make_unique<std::atomic<double>[]>(params.size()); for (size_t i = 0; i < params.size(); i++) put(int(i), params[i].def); }
  std::string save() const;
  void load(const std::string& text);
  void readPresets(const std::wstring& file);
};

std::unique_ptr<Engine> makeEngine();
const char* pluginName();
const char* pluginKind(); // sub-category for the host

// ---------- sound packs ----------

struct Sound { std::vector<int16_t> data; int channels = 1; double rate = 48000; uint32_t frames = 0; };
struct Zone {
  std::string group;  // piece of a kit, or articulation of an instrument
  int mic = 0;        // 0 close, 1 overheads, 2 room
  int lo = 0, hi = 127, key = 60, take = 0;
  double v0 = 0, v1 = 1, gain = 1, tune = 0, ls = -1, le = -1;
  uint64_t at = 0, size = 0;
  Sound sound;
  std::atomic<bool> ready{false};
  Zone() = default;
  Zone(Zone&& z) noexcept : group(std::move(z.group)), mic(z.mic), lo(z.lo), hi(z.hi), key(z.key), take(z.take), v0(z.v0), v1(z.v1), gain(z.gain), tune(z.tune), ls(z.ls), le(z.le), at(z.at), size(z.size), sound(std::move(z.sound)) {}
};
struct Pack {
  std::string id, name, desc, credit;
  std::map<std::string, std::string> set;            // loose settings
  std::vector<std::pair<std::string, std::string>> groups; // id, name
  std::vector<Zone> zones;
  std::wstring path;
  std::atomic<int> users{0};
  std::atomic<int> done{0};
  std::atomic<bool> ready{false};
};
/** Reads the index of a pack, without its sounds. */
std::unique_ptr<Pack> openPack(const std::wstring& file);
/** Decodes the sounds of an open pack with several threads. Blocks; stops early when `stop` says so. */
void fillPack(Pack& pack, const std::function<bool()>& stop);

/** A thread that looks every few milliseconds for something to load, so the audio thread never waits, locks or allocates. */
class Loader {
  std::atomic<bool> quit{false};
  std::thread thread;
 public:
  void start(std::function<void(std::atomic<bool>&)> tick);
  void stop();
  ~Loader() { stop(); }
};

/**
 * Things made by the loader and played by the audio thread. What is replaced waits on the shelf until no voice uses it.
 * T needs `std::atomic<int> users`.
 */
template <class T> class Shelf {
  std::atomic<T*> now{nullptr};
  std::vector<std::pair<std::unique_ptr<T>, int>> kept;
  std::mutex m; // never taken by the audio thread
 public:
  T* get() const { return now.load(std::memory_order_acquire); }
  T* publish(std::unique_ptr<T> x) { T* p = x.get(); std::lock_guard<std::mutex> hold(m); kept.emplace_back(std::move(x), 0); now.store(p, std::memory_order_release); return p; }
  /** From the loader: forget what has been out of use for a while. */
  void sweep() { std::lock_guard<std::mutex> hold(m); std::erase_if(kept, [this](auto& k) { return k.first.get() != get() && k.first->users.load() == 0 ? ++k.second > 100 : (k.second = 0, false); }); }
};

/** Cubic interpolation between four samples. */
inline double cubic(double a, double b, double c, double d, double x) {
  const double c1 = 0.5 * (c - a), c2 = a - 2.5 * b + 2 * c - 0.5 * d, c3 = 0.5 * (d - a) + 1.5 * (b - c);
  return ((c3 * x + c2) * x + c1) * x + b;
}

}  // namespace nova
