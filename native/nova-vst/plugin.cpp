// The VST3 side of the Nova instruments: what a host sees. The sound is in the engine and the window in gui.cpp.
// One 64-bit component with its controller inside; plays 32 and 64-bit audio at any rate and any block size.
#include "public.sdk/source/vst/vstsinglecomponenteffect.h"

#include "base/source/fstreamer.h"
#include "pluginterfaces/base/ibstream.h"
#include "pluginterfaces/vst/ivstevents.h"
#include "pluginterfaces/vst/ivstmidicontrollers.h"
#include "pluginterfaces/vst/ivstparameterchanges.h"
#include "pluginterfaces/vst/ivstprocesscontext.h"
#include "public.sdk/source/main/pluginfactory.h"
#include "gui.h"
#include <windows.h>

#ifndef NOVA_UID
#error "NOVA_UID must hold the four numbers of the class id"
#endif

using namespace Steinberg;
using namespace Steinberg::Vst;

namespace {

constexpr char VERSION[] = "1.0.0";
constexpr ParamID PRESET = 9000, BYPASS = 9001, CONTROL = 9100; // the wheels and pedals come right after CONTROL
/** Controllers that the instruments understand, each one as a hidden parameter: that is how VST3 brings MIDI. */
struct Wheel { CtrlNumber midi; int engine; const char16_t* name; double rest; };
const Wheel WHEELS[] = {{kPitchBend, 129, u"Pitch bend", 0.5}, {kCtrlModWheel, 1, u"Modulation", 0}, {kAfterTouch, 128, u"Pressure", 0}, {kCtrlSustainOnOff, 64, u"Sustain", 0}, {kCtrlAllSoundsOff, 120, u"All sound off", 0}, {kCtrlAllNotesOff, 123, u"All notes off", 0}};
constexpr int WHEEL_COUNT = int(std::size(WHEELS));

void put(TChar* to, const std::string& from) {
  const std::wstring w = nova::wide(from);
  const size_t n = std::min<size_t>(w.size(), 127);
  memcpy(to, w.data(), n * 2);
  to[n] = 0;
}

/** A setting of the engine as the host sees it: normalised, with its text and unit. */
class Setting final : public Parameter {
  const nova::Param& p;
 public:
  Setting(const nova::Param& param, ParamID tag) : p(param) {
    put(info.title, p.group == "Fijo" || p.group == "Fijo ritmo" || p.name.find("·") != std::string::npos ? p.name : p.group + " · " + p.name);
    put(info.shortTitle, p.name);
    put(info.units, p.options.empty() && p.unit != "%" && p.unit != "×" ? p.unit : "");
    info.id = tag;
    info.stepCount = p.options.empty() ? 0 : p.steps();
    info.flags = ParameterInfo::kCanAutomate | (p.options.empty() ? 0 : ParameterInfo::kIsList);
    info.defaultNormalizedValue = p.toNorm(p.def);
    info.unitId = kRootUnitId;
    setNormalized(info.defaultNormalizedValue);
  }
  void toString(ParamValue n, String128 text) const override {
    const double v = p.toPlain(n);
    put(text, p.options.empty() ? p.text(v) : p.options[size_t(v)]);
  }
  bool fromString(const TChar* text, ParamValue& n) const override {
    const std::string s = nova::narrow(reinterpret_cast<const wchar_t*>(text));
    for (size_t i = 0; i < p.options.size(); i++) if (p.options[i] == s) { n = p.toNorm(double(i)); return true; }
    if (!p.options.empty() || s.empty()) return false;
    n = p.toNorm(nova::number(s, p.def) / (p.unit == "%" ? 100 : 1));
    return true;
  }
  ParamValue toPlain(ParamValue n) const override { return p.toPlain(n); }
  ParamValue toNormalized(ParamValue v) const override { return p.toNorm(v); }
};

class Instrument final : public SingleComponentEffect, public IMidiMapping, public nova::Host {
  std::unique_ptr<nova::Engine> engine;
  std::mutex choosing; // the host and the window may ask for a preset at the same time
  std::vector<double> scratch;
  double clock = 0;
  int taps[8] = {}, tapLeft[8] = {}; // keys pressed for a moment from the window
  double zoom = 1;
  std::atomic<bool> bypass{false};
  uint32_t sketch = 0;
  static constexpr int kept_ = 1024;
  double kept[2][kept_] = {};

  /** Something that happens inside a block. */
  struct Happening { int at; enum Kind { ON, OFF, WHEEL } kind; int key; double value; int id; };
  std::array<Happening, 4096> happenings;
  int count = 0;
  void add(const Happening& h) {
    if (count == int(happenings.size())) return;
    // Hosts give notes in order, and controllers in order; both lists are merged here.
    int i = count++;
    while (i > 0 && happenings[size_t(i - 1)].at > h.at) { happenings[size_t(i)] = happenings[size_t(i - 1)]; i--; }
    happenings[size_t(i)] = h;
  }

  void choose(int i) {
    std::lock_guard<std::mutex> hold(choosing);
    if (i != engine->preset.load() || engine->revision.load() == 0) engine->usePreset(i);
  }
  /** What the host reads from the controller, brought up to date with the engine. */
  void mirror() {
    for (size_t i = 0; i < engine->params.size(); i++) SingleComponentEffect::setParamNormalized(ParamID(i), engine->params[i].toNorm(engine->at(int(i))));
    if (engine->presets.size() > 1) SingleComponentEffect::setParamNormalized(PRESET, double(engine->preset.load()) / double(engine->presets.size() - 1));
    if (engine->effect()) SingleComponentEffect::setParamNormalized(BYPASS, bypass ? 1 : 0);
  }

 public:
  Instrument() {
    processContextRequirements.needTempo().needProjectTimeMusic().needTransportState();
  }
  static FUnknown* create(void*) { return static_cast<IAudioProcessor*>(new Instrument); }

  // ---------- life ----------

  tresult PLUGIN_API initialize(FUnknown* context) override {
    const tresult ok = SingleComponentEffect::initialize(context);
    if (ok != kResultOk) return ok;
    engine = nova::makeEngine();
    if (engine->effect()) addAudioInput(STR16("Entrada"), SpeakerArr::kStereo); else addEventInput(STR16("MIDI"), 16);
    const auto names = engine->busNames();
    for (int b = 0; b < engine->buses(); b++) { String128 name; put(name, names[size_t(b)]); addAudioOutput(name, SpeakerArr::kStereo, b ? kAux : kMain, b ? 0 : BusInfo::kDefaultActive); }
    for (size_t i = 0; i < engine->params.size(); i++) parameters.addParameter(new Setting(engine->params[i], ParamID(i)));
    if (!engine->presets.empty()) {
      auto* list = new StringListParameter(STR16("Sonido"), PRESET, nullptr, ParameterInfo::kIsList | ParameterInfo::kIsProgramChange);
      for (auto& p : engine->presets) { String128 name; put(name, p.name); list->appendString(name); }
      parameters.addParameter(list);
    }
    if (engine->effect()) parameters.addParameter(STR16("Bypass"), nullptr, 1, 0, ParameterInfo::kCanAutomate | ParameterInfo::kIsBypass, BYPASS);
    else for (int i = 0; i < WHEEL_COUNT; i++) parameters.addParameter(reinterpret_cast<const TChar*>(WHEELS[i].name), nullptr, 0, WHEELS[i].rest, ParameterInfo::kIsHidden, CONTROL + ParamID(i));
    mirror();
    return kResultOk;
  }
  tresult PLUGIN_API terminate() override { engine.reset(); return SingleComponentEffect::terminate(); }

  tresult PLUGIN_API setupProcessing(ProcessSetup& setup) override {
    scratch.assign(size_t(nova::BUSES) * 2 * 512, 0);
    engine->prepare(setup.sampleRate, 512);
    clock = 0;
    return SingleComponentEffect::setupProcessing(setup);
  }
  tresult PLUGIN_API setActive(TBool on) override {
    if (on) { engine->reset(); for (int& t : tapLeft) t = 0; }
    return SingleComponentEffect::setActive(on);
  }
  tresult PLUGIN_API setProcessing(TBool) override { return kResultOk; }
  tresult PLUGIN_API canProcessSampleSize(int32 size) override { return size == kSample32 || size == kSample64 ? kResultTrue : kResultFalse; }
  uint32 PLUGIN_API getLatencySamples() override { return uint32(engine->latency()); }
  uint32 PLUGIN_API getTailSamples() override { return uint32(processSetup.sampleRate * 8); }
  /** Stereo everywhere; an effect also fits in a mono track. */
  tresult PLUGIN_API setBusArrangements(SpeakerArrangement* in, int32 ins, SpeakerArrangement* outs, int32 count_) override {
    const auto fits = [&](SpeakerArrangement a) { return a == SpeakerArr::kStereo || (engine->effect() && a == SpeakerArr::kMono); };
    if (ins != (engine->effect() ? 1 : 0) || count_ < 1 || count_ > engine->buses()) return kResultFalse;
    if (ins && !fits(in[0])) return kResultFalse;
    for (int32 i = 0; i < count_; i++) if (!fits(outs[i])) return kResultFalse;
    return engine->effect() ? SingleComponentEffect::setBusArrangements(in, ins, outs, count_) : kResultTrue;
  }
  tresult PLUGIN_API getMidiControllerAssignment(int32 bus, int16, CtrlNumber cc, ParamID& id) override {
    if (bus != 0) return kResultFalse;
    for (int i = 0; i < WHEEL_COUNT; i++) if (WHEELS[i].midi == cc) { id = CONTROL + ParamID(i); return kResultTrue; }
    return kResultFalse;
  }

  // ---------- memory of the song ----------

  tresult PLUGIN_API getState(IBStream* stream) override {
    const std::string text = engine->save() + (bypass ? "bypass 1\n" : "");
    IBStreamer s(stream, kLittleEndian);
    return s.writeInt32u(uint32(text.size())) && s.writeRaw(text.data(), TSize(text.size())) == TSize(text.size()) ? kResultOk : kResultFalse;
  }
  tresult PLUGIN_API setState(IBStream* stream) override {
    IBStreamer s(stream, kLittleEndian);
    uint32 size = 0;
    if (!s.readInt32u(size) || size > 4'000'000) return kResultFalse;
    std::string text(size, 0);
    if (s.readRaw(text.data(), TSize(size)) != TSize(size)) return kResultFalse;
    { std::lock_guard<std::mutex> hold(choosing); engine->load(text); }
    bypass = text.find("\nbypass 1\n") != std::string::npos;
    mirror();
    if (componentHandler) componentHandler->restartComponent(kParamValuesChanged);
    return kResultOk;
  }
  tresult PLUGIN_API setComponentState(IBStream*) override { mirror(); return kResultOk; }

  tresult PLUGIN_API setParamNormalized(ParamID tag, ParamValue v) override {
    const tresult ok = SingleComponentEffect::setParamNormalized(tag, v);
    if (tag < engine->params.size()) engine->put(int(tag), engine->params[tag].toPlain(v));
    else if (tag == BYPASS) bypass = v > 0.5;
    else if (tag == PRESET && engine->presets.size() > 1) {
      const int i = int(std::lround(v * double(engine->presets.size() - 1)));
      if (i != engine->preset.load()) { choose(i); mirror(); if (componentHandler) componentHandler->restartComponent(kParamValuesChanged); }
    }
    return ok;
  }

  // ---------- what the window asks for ----------

  void begin(int i) override { beginEdit(ParamID(i)); }
  void change(int i, double n) override { SingleComponentEffect::setParamNormalized(ParamID(i), n); engine->put(i, engine->params[size_t(i)].toPlain(n)); performEdit(ParamID(i), n); }
  void finish(int i) override { endEdit(ParamID(i)); }
  void preset(int i) override {
    choose(i);
    mirror();
    if (engine->presets.size() > 1) { beginEdit(PRESET); performEdit(PRESET, double(i) / double(engine->presets.size() - 1)); endEdit(PRESET); }
    if (componentHandler) componentHandler->restartComponent(kParamValuesChanged);
    if (componentHandler2) componentHandler2->setDirty(true);
  }
  double scale() const override { return zoom; }
  void scale(double z) override { zoom = z; }

  IPlugView* PLUGIN_API createView(FIDString name) override { return name && !strcmp(name, ViewType::kEditor) ? nova::makeView(*engine, *this, static_cast<IEditController*>(this)) : nullptr; }

  // ---------- sound ----------

  /** What the host sends to an effect, in the numbers of the engine. A mono track goes to both sides. */
  void listen(ProcessData& data, int32 from, int32 n) {
    for (int ch = 0; ch < 2; ch++) {
      double* to = engine->input[ch];
      std::fill_n(to, n, 0.0);
      if (data.numInputs < 1 || data.inputs[0].numChannels < 1) continue;
      const int32 source = std::min<int32>(ch, data.inputs[0].numChannels - 1);
      if (data.symbolicSampleSize == kSample64) { if (auto** b = data.inputs[0].channelBuffers64; b && b[source]) for (int32 i = 0; i < n; i++) to[i] = b[source][from + i]; }
      else if (auto** b = data.inputs[0].channelBuffers32; b && b[source]) for (int32 i = 0; i < n; i++) to[i] = b[source][from + i];
    }
  }

  tresult PLUGIN_API process(ProcessData& data) override {
    count = 0;
    if (data.inputParameterChanges) {
      const int32 queues = data.inputParameterChanges->getParameterCount();
      for (int32 q = 0; q < queues; q++) {
        IParamValueQueue* line = data.inputParameterChanges->getParameterData(q);
        if (!line) continue;
        const ParamID tag = line->getParameterId();
        const int32 points = line->getPointCount();
        int32 at = 0;
        ParamValue v = 0;
        if (tag >= CONTROL && tag < CONTROL + ParamID(WHEEL_COUNT)) {
          for (int32 i = 0; i < points; i++) if (line->getPoint(i, at, v) == kResultTrue) add({at, Happening::WHEEL, WHEELS[tag - CONTROL].engine, v, -1});
        } else if (points > 0 && line->getPoint(points - 1, at, v) == kResultTrue) {
          if (tag < engine->params.size()) engine->put(int(tag), engine->params[tag].toPlain(v));
          else if (tag == PRESET && engine->presets.size() > 1) choose(int(std::lround(v * double(engine->presets.size() - 1))));
          else if (tag == BYPASS) bypass = v > 0.5;
        }
      }
    }
    if (data.inputEvents) {
      const int32 n = data.inputEvents->getEventCount();
      Event e;
      for (int32 i = 0; i < n; i++) {
        if (data.inputEvents->getEvent(i, e) != kResultOk) continue;
        if (e.type == Event::kNoteOnEvent && e.noteOn.velocity > 0) add({e.sampleOffset, Happening::ON, e.noteOn.pitch, e.noteOn.velocity, e.noteOn.noteId});
        else if (e.type == Event::kNoteOnEvent) add({e.sampleOffset, Happening::OFF, e.noteOn.pitch, 0, e.noteOn.noteId});
        else if (e.type == Event::kNoteOffEvent) add({e.sampleOffset, Happening::OFF, e.noteOff.pitch, 0, e.noteOff.noteId});
      }
    }
    if (data.numSamples <= 0 || data.numOutputs == 0 || scratch.empty()) return kResultOk;

    // Bouncing goes faster than reading sounds from the disk: wait for them instead of leaving holes.
    if (processSetup.processMode == kOffline) for (int i = 0; i < 15000 && !engine->ready(); i++) Sleep(2);

    auto& song = engine->transport;
    const ProcessContext* c = data.processContext;
    if (c && (c->state & ProcessContext::kTempoValid) && c->tempo > 0) song.bpm = c->tempo;
    song.playing = c && (c->state & ProcessContext::kPlaying);
    if (c && (c->state & ProcessContext::kProjectTimeMusicValid)) clock = c->projectTimeMusic;

    for (nova::Tap t; engine->taps.pop(t);) {
      int slot = 0;
      for (int i = 0; i < 8; i++) if (tapLeft[i] <= 0) { slot = i; break; }
      if (t.vel <= 0) { engine->noteOff(t.key, -2 - t.key); continue; }
      engine->noteOn(t.key, t.vel, -2 - t.key);
      taps[slot] = t.key;
    }

    const double beat = song.bpm / 60 / processSetup.sampleRate;
    double* out[nova::BUSES * 2];
    for (int i = 0; i < nova::BUSES * 2; i++) out[i] = scratch.data() + size_t(i) * 512;
    float top[2] = {};
    int next = 0;
    for (int32 done = 0; done < data.numSamples;) {
      while (next < count && happenings[size_t(next)].at <= done) {
        const Happening& h = happenings[size_t(next++)];
        if (h.kind == Happening::ON) engine->noteOn(h.key, h.value, h.id);
        else if (h.kind == Happening::OFF) engine->noteOff(h.key, h.id);
        else if (h.key < 120 || h.key > 123 || h.value > 0) engine->control(h.key, h.value);
      }
      int32 until = std::min<int32>(data.numSamples, done + 512);
      if (next < count) until = std::min<int32>(until, std::max<int32>(done + 1, happenings[size_t(next)].at));
      const int32 n = until - done;
      song.ppq = clock + done * beat;
      if (engine->effect()) listen(data, done, n);
      engine->render(out, n);
      if (engine->effect()) for (int ch = 0; ch < 2; ch++) { // the untouched sound, as late as the treated one, so that switching it off moves nothing
        const int late = engine->latency();
        if (bypass) for (int32 i = 0; i < n; i++) out[ch][i] = i < late ? kept[ch][size_t(kept_ - late + i)] : engine->input[ch][i - late];
        std::memmove(kept[ch], kept[ch] + n, sizeof(double) * size_t(kept_ - n));
        std::copy_n(engine->input[ch], n, kept[ch] + kept_ - n);
      }
      // One of every few samples, for the drawing of the window.
      const uint32_t jump = uint32_t(std::max(1.0, processSetup.sampleRate / 12000));
      for (int32 i = 0; i < n; i++) if (++sketch >= jump) {
        sketch = 0;
        const uint32_t w = engine->scopeAt.load(std::memory_order_relaxed);
        engine->scope[w % nova::Engine::SCOPE].store(float((out[0][i] + out[1][i]) * 0.5), std::memory_order_relaxed);
        engine->scopeAt.store(w + 1, std::memory_order_release);
      }
      for (int32 b = 0; b < data.numOutputs; b++) {
        AudioBusBuffers& bus = data.outputs[b];
        for (int32 ch = 0; ch < bus.numChannels; ch++) {
          const double* from = b < engine->buses() && ch < 2 ? out[b * 2 + ch] : nullptr;
          if (bus.numChannels == 1 && from) for (int32 i = 0; i < n; i++) out[b * 2][i] = (out[b * 2][i] + out[b * 2 + 1][i]) * 0.5;
          if (data.symbolicSampleSize == kSample64) {
            Sample64* to = bus.channelBuffers64 ? bus.channelBuffers64[ch] : nullptr;
            if (to) for (int32 i = 0; i < n; i++) to[done + i] = from ? from[i] : 0;
          } else {
            Sample32* to = bus.channelBuffers32 ? bus.channelBuffers32[ch] : nullptr;
            if (to) for (int32 i = 0; i < n; i++) to[done + i] = from ? Sample32(from[i]) : 0;
          }
        }
      }
      for (int b = 0; b < engine->buses(); b++) for (int ch = 0; ch < 2; ch++) for (int32 i = 0; i < n; i++) top[ch] = std::max(top[ch], float(std::fabs(out[b * 2 + ch][i])));
      done = until;
    }
    if (song.playing) clock += data.numSamples * beat;
    for (int32 b = 0; b < data.numOutputs; b++) data.outputs[b].silenceFlags = 0;
    for (int ch = 0; ch < 2; ch++) if (top[ch] > engine->peak[ch].load(std::memory_order_relaxed)) engine->peak[ch].store(top[ch], std::memory_order_relaxed);
    return kResultOk;
  }

  OBJ_METHODS(Instrument, SingleComponentEffect)
  DEFINE_INTERFACES
    DEF_INTERFACE(IMidiMapping)
  END_DEFINE_INTERFACES(SingleComponentEffect)
  REFCOUNT_METHODS(SingleComponentEffect)
};

}  // namespace

// The macro needs the four numbers already apart.
#define NOVA_INLINE(...) INLINE_UID(__VA_ARGS__)

BEGIN_FACTORY_DEF("Kevin Cusnir", "https://github.com/LiriothTeltanion/NovaDAW-Studio", "")
  DEF_CLASS2(NOVA_INLINE(NOVA_UID), PClassInfo::kManyInstances, kVstAudioEffectClass, NOVA_NAME, 0, NOVA_KIND, VERSION, kVstVersionString, Instrument::create)
END_FACTORY
