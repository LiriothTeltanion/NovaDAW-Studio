// One VST3 plugin loaded in this process: life cycle, state, events and block processing.
// There is no audio or MIDI device code anywhere in this helper: it only computes samples.
#pragma once

#include "pluginterfaces/base/funknownimpl.h"
#include "pluginterfaces/gui/iplugview.h"
#include "pluginterfaces/vst/ivstaudioprocessor.h"
#include "pluginterfaces/vst/ivstcomponent.h"
#include "pluginterfaces/vst/ivsteditcontroller.h"
#include "pluginterfaces/vst/ivstmidicontrollers.h"
#include "pluginterfaces/vst/ivstnoteexpression.h"
#include "pluginterfaces/vst/ivstprocesscontext.h"
#include "pluginterfaces/vst/ivstunits.h"
#include "public.sdk/source/vst/hosting/connectionproxy.h"
#include "public.sdk/source/vst/hosting/eventlist.h"
#include "public.sdk/source/vst/hosting/hostclasses.h"
#include "public.sdk/source/vst/hosting/module.h"
#include "public.sdk/source/vst/hosting/parameterchanges.h"
#include "public.sdk/source/vst/hosting/processdata.h"

#include <atomic>
#include <functional>
#include <mutex>
#include <string>
#include <vector>

namespace nova {

using Bytes = std::vector<char>;

struct ParamEdit {
	Steinberg::Vst::ParamID id;
	double value;
	int offset;
};

/** One control of the plugin as it describes it. */
struct Parameter {
	Steinberg::Vst::ParamID id;
	std::string title, units, group;
	int steps, flags;
	double initial;
};

/** A sound that the plugin itself offers in a program list, and the parameter that selects it. */
struct Program {
	Steinberg::Vst::ParamID param;
	double value;
	std::string name;
};

/** Receives what the plugin tells its host. Edits travel from the window to the audio thread. */
class Handler final
    : public Steinberg::U::Implements<Steinberg::U::Directly<Steinberg::Vst::IComponentHandler,
                                                             Steinberg::Vst::IComponentHandler2>> {
public:
	Steinberg::tresult PLUGIN_API beginEdit (Steinberg::Vst::ParamID) override { return Steinberg::kResultOk; }
	Steinberg::tresult PLUGIN_API performEdit (Steinberg::Vst::ParamID id, Steinberg::Vst::ParamValue value) override;
	Steinberg::tresult PLUGIN_API endEdit (Steinberg::Vst::ParamID) override { return Steinberg::kResultOk; }
	Steinberg::tresult PLUGIN_API restartComponent (Steinberg::int32 flags) override;
	Steinberg::tresult PLUGIN_API setDirty (Steinberg::TBool) override { changed = true; return Steinberg::kResultOk; }
	Steinberg::tresult PLUGIN_API requestOpenEditor (Steinberg::FIDString) override { return Steinberg::kResultFalse; }
	Steinberg::tresult PLUGIN_API startGroupEdit () override { return Steinberg::kResultOk; }
	Steinberg::tresult PLUGIN_API finishGroupEdit () override { return Steinberg::kResultOk; }

	void take (std::vector<ParamEdit>& out);
	/** A change made from outside the plugin's own window: it travels the same way. */
	void push (Steinberg::Vst::ParamID id, double value) { performEdit (id, value); }

	std::atomic<bool> changed {false};
	std::atomic<int> restart {0};

private:
	std::mutex lock;
	std::vector<ParamEdit> edits;
};

class Plugin {
public:
	~Plugin ();

	static VST3::Hosting::Module::Ptr load (const std::string& path, std::string& error);

	/** Create the class and connect its two halves. */
	bool create (const VST3::Hosting::Module::Ptr& module, const std::string& classId, std::string& error);
	bool setState (const Bytes& data);
	Bytes state ();

	bool setup (bool offline, double rate, int block, std::string& error);
	void start ();
	void stop ();
	/** Apply what the plugin asked for (new latency, new buses…). Call it on the main thread. */
	void obeyRestart ();

	// Events for the next block. Offsets are relative to it.
	void noteOn (int offset, int pitch, float velocity, int id, float cents, int length);
	void noteOff (int offset, int pitch, int id);
	void control (int offset, int controller, double value); // 0..127, 128 pressure, 129 pitch bend
	void express (int offset, int id, unsigned type, double value); // one note, VST3 note expression
	void param (int offset, Steinberg::Vst::ParamID id, double value) { pending.push_back ({id, value, offset}); }

	/** Compute one block. `in` and `out` are interleaved stereo; `in` may be null. */
	void process (int frames, const float* in, float* out);
	/** Hand meters and program changes over to the window. Main thread. */
	void syncController ();

	Steinberg::IPlugView* view () { return controller ? controller->createView (Steinberg::Vst::ViewType::kEditor) : nullptr; }
	int latency () { return processor ? static_cast<int> (processor->getLatencySamples ()) : 0; }
	unsigned tail () { return processor ? processor->getTailSamples () : 0; }
	int inputs () const { return audioIn; }
	int outputs () const { return audioOut; }
	int params () { return controller ? controller->getParameterCount () : 0; }

	/** The pitch wheel is connected to something. */
	bool wheel ();
	/** What single notes can receive (VST3 note expression). */
	std::vector<unsigned> expressions ();
	/** Its controls, without the hidden ones nor the places it keeps for MIDI. */
	std::vector<Parameter> parameters ();
	std::string valueText (Steinberg::Vst::ParamID id, double value);
	double value (Steinberg::Vst::ParamID id) { return controller ? controller->getParamNormalized (id) : 0; }
	/** Move a control: its window half at once, its sound half in the next block. */
	void set (Steinberg::Vst::ParamID id, double value);
	std::vector<Program> programs (size_t most);

	Steinberg::Vst::ProcessContext context {};
	Handler handler;
	std::string vendor, name;

private:
	bool arrange ();
	void buses (bool on);

	VST3::Hosting::Module::Ptr module;
	Steinberg::FUID uid;
	Steinberg::IPtr<Steinberg::Vst::IComponent> component;
	Steinberg::IPtr<Steinberg::Vst::IAudioProcessor> processor;
	Steinberg::IPtr<Steinberg::Vst::IEditController> controller;
	Steinberg::IPtr<Steinberg::Vst::IMidiMapping> midi;
	Steinberg::IPtr<Steinberg::Vst::ConnectionProxy> toController, toComponent;
	bool single = false;

	std::mutex processing; // held while a block is computed or the plugin is reconfigured
	Steinberg::Vst::ProcessSetup setupInfo {};
	Steinberg::Vst::HostProcessData data;
	Steinberg::Vst::EventList events {8192};
	Steinberg::Vst::ParameterChanges inChanges, outChanges;
	std::vector<ParamEdit> pending, taken;
	std::mutex outLock;
	std::vector<ParamEdit> outEdits;
	int audioIn = 0, audioOut = 0;
	bool active = false;
};

/** Host object handed to every plugin. */
Steinberg::FUnknown* hostContext ();

} // namespace nova
