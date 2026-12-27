// What a plugin file contains and whether it really makes a sound here.
#include "common.h"

#include <algorithm>
#include <cmath>
#include <atomic>
#include <thread>

using namespace Steinberg;

namespace nova {

static std::string list (const std::vector<std::string>& items)
{
	std::string out = "[";
	for (const auto& x : items) out += (out.size () > 1 ? "," : "") + quote (x);
	return out + "]";
}

int scan (const std::string& path, const std::string& classId)
{
	std::string error;
	const double begin = now ();
	auto module = Plugin::load (path, error);
	if (!module) {
		say ("{\"type\":\"error\",\"error\":" + quote (error) + "}");
		return 1;
	}
	if (classId.empty ()) {
		const auto vendor = module->getFactory ().info ().vendor ();
		for (const auto& c : module->getFactory ().classInfos ()) {
			if (c.category () != kVstAudioEffectClass) continue;
			const auto& subs = c.subCategories ();
			const bool instrument = std::find (subs.begin (), subs.end (), "Instrument") != subs.end ();
			say ("{\"type\":\"class\",\"id\":" + quote (c.ID ().toString ()) + ",\"name\":" + quote (c.name ()) + ",\"vendor\":" + quote (c.vendor ().empty () ? vendor : c.vendor ()) + ",\"version\":" + quote (c.version ()) + ",\"kind\":" + (instrument ? "\"instrument\"" : "\"effect\"") + ",\"categories\":" + list (subs) + "}");
		}
		say ("{\"type\":\"done\"}");
		leave (0);
	}

	// Try it for real: one note, or noise through an effect.
	constexpr int block = 512, rate = 48000;
	auto* plugin = new Plugin;
	if (!plugin->create (module, classId, error) || !plugin->setup (false, rate, block, error)) {
		say ("{\"type\":\"error\",\"error\":" + quote (error) + ",\"windows\":" + list (openWindows ()) + "}");
		leave (1);
	}
	const double created = now () - begin;
	plugin->start ();
	bool instrument = false;
	for (const auto& c : module->getFactory ().classInfos ()) if (c.ID ().toString () == classId) {
		const auto& subs = c.subCategories ();
		instrument = std::find (subs.begin (), subs.end (), "Instrument") != subs.end ();
	}
	std::atomic<bool> finished {false}, settled {false};
	std::atomic<double> own {0};
	double peak = 0, settle = 0;
	std::thread audio ([&] {
		std::vector<float> in (block * 2), out (block * 2);
		while (!settled) {
			plugin->process (block, nullptr, out.data ());
			own = threadSeconds ();
			std::this_thread::sleep_for (std::chrono::milliseconds (5));
		}
		unsigned seed = 1;
		for (int n = 0; n < rate * 2 / block; n++) {
			if (n == 0 && instrument) plugin->noteOn (0, 60, 0.8f, 1, 0, rate);
			if (n == rate / block && instrument) plugin->noteOff (0, 60, 1);
			for (auto& x : in) x = instrument ? 0.f : (static_cast<int> ((seed = seed * 1664525u + 1013904223u) >> 16) - 32768) / 131072.f;
			plugin->process (block, in.data (), out.data ());
			for (float x : out) peak = std::max<double> (peak, std::fabs (x));
			std::this_thread::sleep_for (std::chrono::milliseconds (3));
		}
		finished = true;
	});
	Settle wait (0.6, 30);
	while (!finished) {
		pump ();
		plugin->syncController ();
		plugin->obeyRestart ();
		if (!settled && wait.done (own)) {
			settle = wait.seconds ();
			settled = true;
		}
		std::this_thread::sleep_for (std::chrono::milliseconds (5));
	}
	audio.join ();
	std::string more = std::string (",\"wheel\":") + (plugin->wheel () ? "true" : "false") + ",\"expression\":[";
	for (const auto type : plugin->expressions ()) more += (more.back () == '[' ? "" : ",") + std::to_string (type);
	more += "],\"programs\":["; // sounds it offers by name, if any
	for (const auto& p : plugin->programs (8)) more += (more.back () == '[' ? "" : ",") + quote (p.name);
	more += "]";
	char numbers[400];
	std::snprintf (numbers, sizeof numbers, "\"peak\":%.6f,\"load\":%.2f,\"settle\":%.2f,\"latency\":%d,\"tail\":%u,\"inputs\":%d,\"outputs\":%d,\"params\":%d,\"state\":%zu", peak, created, settle, plugin->latency (), plugin->tail (), plugin->inputs (), plugin->outputs (), plugin->params (), plugin->state ().size ());
	say (std::string ("{\"type\":\"probe\",") + numbers + more + ",\"windows\":" + list (openWindows ()) + "}");
	leave (0);
}

} // namespace nova
