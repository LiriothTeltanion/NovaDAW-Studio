#include "plugin.h"

#include "public.sdk/source/common/memorystream.h"
#include "public.sdk/source/vst/utility/stringconvert.h"
#include "public.sdk/source/vst/vstpresetfile.h"

#include <algorithm>
#include <cmath>
#include <cstring>

using namespace Steinberg;
using namespace Steinberg::Vst;

namespace nova {

namespace {
class Host final : public HostApplication {
public:
	tresult PLUGIN_API getName (String128 text) override
	{
		return StringConvert::convert (std::string ("Nova DAW"), text) ? kResultTrue : kInternalError;
	}
};
} // namespace

FUnknown* hostContext ()
{
	static Host* host = new Host; // lives as long as the process: some plugins keep it after they close
	return host;
}

// ---------- what the plugin asks for ----------

tresult PLUGIN_API Handler::performEdit (ParamID id, ParamValue value)
{
	std::lock_guard<std::mutex> hold (lock);
	edits.push_back ({id, value, 0});
	changed = true;
	return kResultOk;
}

tresult PLUGIN_API Handler::restartComponent (int32 flags)
{
	restart |= flags;
	if (flags & (kParamValuesChanged | kReloadComponent)) changed = true;
	return kResultOk;
}

void Handler::take (std::vector<ParamEdit>& out)
{
	std::lock_guard<std::mutex> hold (lock);
	out.insert (out.end (), edits.begin (), edits.end ());
	edits.clear ();
}

// ---------- life cycle ----------

VST3::Hosting::Module::Ptr Plugin::load (const std::string& path, std::string& error)
{
	auto module = VST3::Hosting::Module::create (path, error);
	if (module) module->getFactory ().setHostContext (hostContext ());
	return module;
}

bool Plugin::create (const VST3::Hosting::Module::Ptr& from, const std::string& classId, std::string& error)
{
	module = from;
	const auto id = VST3::UID::fromString (classId);
	if (!id) {
		error = "bad class id";
		return false;
	}
	uid = FUID::fromTUID (id->data ());
	const auto& factory = module->getFactory ();
	for (const auto& info : factory.classInfos ()) {
		if (info.ID () != *id) continue;
		name = info.name ();
		vendor = info.vendor ();
	}
	component = factory.createInstance<IComponent> (*id);
	if (!component) {
		error = "the plugin could not be created";
		return false;
	}
	if (component->initialize (hostContext ()) != kResultOk) {
		component = nullptr;
		error = "the plugin refused to start";
		return false;
	}
	processor = U::cast<IAudioProcessor> (component);
	if (!processor) {
		error = "the plugin has no audio part";
		return false;
	}
	controller = U::cast<IEditController> (component);
	single = controller != nullptr;
	if (!controller) {
		TUID cid {};
		if (component->getControllerClassId (cid) == kResultTrue) controller = factory.createInstance<IEditController> (VST3::UID (cid));
		if (controller && controller->initialize (hostContext ()) != kResultOk) controller = nullptr;
	}
	if (controller) {
		controller->setComponentHandler (&handler);
		midi = U::cast<IMidiMapping> (controller);
	}
	auto a = U::cast<IConnectionPoint> (component);
	auto b = U::cast<IConnectionPoint> (controller);
	if (!single && a && b) {
		toController = owned (new ConnectionProxy (a));
		toComponent = owned (new ConnectionProxy (b));
		toController->connect (b);
		toComponent->connect (a);
	}
	// The window half starts from what the sound half has.
	if (controller) {
		MemoryStream stream;
		if (component->getState (&stream) == kResultOk) {
			stream.seek (0, IBStream::kIBSeekSet, nullptr);
			controller->setComponentState (&stream);
		}
	}
	audioIn = component->getBusCount (kAudio, kInput);
	audioOut = component->getBusCount (kAudio, kOutput);
	return true;
}

Plugin::~Plugin ()
{
	stop ();
	if (toController) toController->disconnect ();
	if (toComponent) toComponent->disconnect ();
	toController = toComponent = nullptr;
	midi = nullptr;
	if (controller) {
		controller->setComponentHandler (nullptr);
		if (!single) controller->terminate ();
	}
	data.unprepare ();
	processor = nullptr;
	if (component) component->terminate ();
	controller = nullptr;
	component = nullptr;
}

bool Plugin::setState (const Bytes& bytes)
{
	if (bytes.empty () || !component) return false;
	MemoryStream stream (const_cast<char*> (bytes.data ()), static_cast<TSize> (bytes.size ()));
	return PresetFile::loadPreset (&stream, uid, component, controller);
}

Bytes Plugin::state ()
{
	MemoryStream stream;
	if (!component || !PresetFile::savePreset (&stream, uid, component, controller)) return {};
	return Bytes (stream.getData (), stream.getData () + stream.getSize ());
}

// ---------- processing ----------

/** Stereo in and out when the plugin accepts it; otherwise whatever it prefers. */
bool Plugin::arrange ()
{
	std::vector<SpeakerArrangement> in (audioIn, SpeakerArr::kStereo), out (audioOut, SpeakerArr::kStereo);
	// Only the first bus of each side matters; the rest keep their own layout.
	for (int i = 1; i < audioIn; i++) processor->getBusArrangement (kInput, i, in[i]);
	for (int i = 1; i < audioOut; i++) processor->getBusArrangement (kOutput, i, out[i]);
	return processor->setBusArrangements (in.data (), audioIn, out.data (), audioOut) == kResultTrue;
}

void Plugin::buses (bool on)
{
	if (audioIn) component->activateBus (kAudio, kInput, 0, on);
	if (audioOut) component->activateBus (kAudio, kOutput, 0, on);
	if (component->getBusCount (kEvent, kInput)) component->activateBus (kEvent, kInput, 0, on);
}

bool Plugin::setup (bool offline, double rate, int block, std::string& error)
{
	if (processor->canProcessSampleSize (kSample32) != kResultTrue) {
		error = "the plugin does not work with 32-bit float audio";
		return false;
	}
	setupInfo = {offline ? kOffline : kRealtime, kSample32, block, rate};
	arrange ();
	if (processor->setupProcessing (setupInfo) != kResultOk) {
		error = "the plugin refused the sample rate";
		return false;
	}
	if (!audioOut) {
		error = "the plugin has no audio output";
		return false;
	}
	buses (true);
	data.prepare (*component, block, kSample32);
	data.processMode = setupInfo.processMode;
	data.inputEvents = &events;
	data.inputParameterChanges = &inChanges;
	data.outputParameterChanges = &outChanges;
	data.processContext = &context;
	context.sampleRate = rate;
	context.timeSigNumerator = context.timeSigDenominator = 4;
	if (context.tempo <= 0) context.tempo = 120;
	return true;
}

void Plugin::start ()
{
	if (active || !component) return;
	component->setActive (true);
	processor->setProcessing (true); // several plugins answer «not implemented»: that is fine
	active = true;
}

void Plugin::stop ()
{
	if (!active) return;
	processor->setProcessing (false);
	component->setActive (false);
	active = false;
}

void Plugin::obeyRestart ()
{
	const int flags = handler.restart.exchange (0);
	if (!(flags & (kReloadComponent | kIoChanged | kLatencyChanged))) return;
	std::lock_guard<std::mutex> hold (processing);
	const bool was = active;
	stop ();
	if (flags & (kIoChanged | kReloadComponent)) {
		audioIn = component->getBusCount (kAudio, kInput);
		audioOut = component->getBusCount (kAudio, kOutput);
		processor->setupProcessing (setupInfo);
		buses (true);
		data.unprepare ();
		data.prepare (*component, setupInfo.maxSamplesPerBlock, kSample32);
	}
	if (was) start ();
}

void Plugin::noteOn (int offset, int pitch, float velocity, int id, float cents, int length)
{
	Event e {};
	e.sampleOffset = offset;
	e.ppqPosition = context.projectTimeMusic;
	e.type = Event::kNoteOnEvent;
	e.noteOn = {0, static_cast<int16> (pitch), cents, velocity, length, id};
	events.addEvent (e);
}

void Plugin::noteOff (int offset, int pitch, int id)
{
	Event e {};
	e.sampleOffset = offset;
	e.ppqPosition = context.projectTimeMusic;
	e.type = Event::kNoteOffEvent;
	e.noteOff = {0, static_cast<int16> (pitch), 0.f, id, 0.f};
	events.addEvent (e);
}

void Plugin::control (int offset, int number, double value)
{
	ParamID id = kNoParamId;
	if (midi && midi->getMidiControllerAssignment (0, 0, static_cast<CtrlNumber> (number), id) == kResultTrue && id != kNoParamId) param (offset, id, value);
}

void Plugin::process (int frames, const float* in, float* out)
{
	std::lock_guard<std::mutex> hold (processing);
	std::fill (out, out + frames * 2, 0.f);
	if (!active) {
		events.clear ();
		return;
	}
	taken.clear ();
	handler.take (taken);
	taken.insert (taken.end (), pending.begin (), pending.end ());
	pending.clear ();
	inChanges.clearQueue ();
	outChanges.clearQueue ();
	for (const auto& p : taken) {
		int32 index = 0;
		if (auto* queue = inChanges.addParameterData (p.id, index)) queue->addPoint (std::min (p.offset, frames - 1), p.value, index);
	}
	data.numSamples = frames;
	context.state = (context.state & ProcessContext::kPlaying) | ProcessContext::kTempoValid | ProcessContext::kTimeSigValid | ProcessContext::kProjectTimeMusicValid | ProcessContext::kBarPositionValid | ProcessContext::kContTimeValid;
	context.projectTimeMusic = context.projectTimeSamples / context.sampleRate * context.tempo / 60.0;
	context.barPositionMusic = std::floor (context.projectTimeMusic / 4) * 4;

	for (int32 b = 0; b < data.numInputs; b++) {
		auto& bus = data.inputs[b];
		bus.silenceFlags = 0;
		for (int32 c = 0; c < bus.numChannels; c++) std::fill (bus.channelBuffers32[c], bus.channelBuffers32[c] + frames, 0.f);
		if (b || !in) continue;
		for (int i = 0; i < frames; i++) {
			if (bus.numChannels == 1) bus.channelBuffers32[0][i] = 0.5f * (in[i * 2] + in[i * 2 + 1]);
			else for (int c = 0; c < 2; c++) bus.channelBuffers32[c][i] = in[i * 2 + c];
		}
	}
	for (int32 b = 0; b < data.numOutputs; b++) {
		auto& bus = data.outputs[b];
		bus.silenceFlags = 0;
		for (int32 c = 0; c < bus.numChannels; c++) std::fill (bus.channelBuffers32[c], bus.channelBuffers32[c] + frames, 0.f);
	}

	processor->process (data);
	events.clear ();

	const auto& bus = data.outputs[0];
	if (bus.numChannels > 0) {
		const float* left = bus.channelBuffers32[0];
		const float* right = bus.numChannels > 1 ? bus.channelBuffers32[1] : left;
		for (int i = 0; i < frames; i++) {
			out[i * 2] = std::isfinite (left[i]) ? left[i] : 0.f;
			out[i * 2 + 1] = std::isfinite (right[i]) ? right[i] : 0.f;
		}
	}
	context.continousTimeSamples += frames;
	if (context.state & ProcessContext::kPlaying) context.projectTimeSamples += frames;

	if (const int32 n = outChanges.getParameterCount ()) {
		std::lock_guard<std::mutex> keep (outLock);
		if (outEdits.size () > 4096) outEdits.clear ();
		for (int32 i = 0; i < n; i++) {
			auto* queue = outChanges.getParameterData (i);
			int32 offset = 0;
			ParamValue value = 0;
			if (queue && queue->getPointCount () > 0 && queue->getPoint (queue->getPointCount () - 1, offset, value) == kResultTrue) outEdits.push_back ({queue->getParameterId (), value, 0});
		}
	}
}

void Plugin::syncController ()
{
	std::vector<ParamEdit> list;
	{
		std::lock_guard<std::mutex> keep (outLock);
		list.swap (outEdits);
	}
	if (controller) for (const auto& p : list) controller->setParamNormalized (p.id, p.value);
}

} // namespace nova
