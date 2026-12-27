// Offline: a list of notes, or a piece of audio, through a plugin into a 32-bit float file.
#include "common.h"

#include <algorithm>
#include <cmath>
#include <thread>
#include <xmmintrin.h>

namespace nova {

int render ()
{
	Job job;
	if (!readJob (job)) return 2;
	const auto fail = [] (const std::string& text) {
		say ("{\"type\":\"error\",\"error\":" + quote (text) + "}");
		leave (1);
	};
	const double begin = now ();
	std::string error;
	auto module = Plugin::load (job.get ("module"), error);
	if (!module) fail (error);
	auto* plugin = new Plugin;
	if (!plugin->create (module, job.get ("class"), error)) fail (error);
	if (const auto path = job.get ("state"); !path.empty ()) {
		const auto bytes = readFile (path);
		if (bytes.empty () || !plugin->setState (bytes)) fail ("the saved sound could not be loaded");
	}
	const int rate = static_cast<int> (job.number ("rate", 48000));
	const int block = std::clamp (static_cast<int> (job.number ("block", 512)), 32, 4096);
	const auto body = static_cast<long long> (job.number ("frames", 0));
	const auto most = static_cast<long long> (job.number ("tail", rate * 10.0));
	const auto start = static_cast<long long> (job.number ("start", 0));
	plugin->context.tempo = job.number ("tempo", 120);
	if (!plugin->setup (true, rate, block, error)) fail (error);
	plugin->start ();
	const double loaded = now () - begin;

	Bytes raw = readFile (job.get ("input"));
	const auto* input = reinterpret_cast<const float*> (raw.data ());
	const long long inputFrames = static_cast<long long> (raw.size () / 8);

	std::atomic<bool> settled {false}, finished {false};
	std::atomic<double> own {0};
	std::atomic<long long> position {0};
	std::vector<float> audio;
	int latency = 0;
	double settle = 0, work = 0;
	std::thread worker ([&] {
		_mm_setcsr (_mm_getcsr () | 0x8040); // denormals to zero
		std::vector<float> in (block * 2), out (block * 2);
		const auto idle = [&] {
			plugin->process (block, nullptr, out.data ());
			own = threadSeconds ();
			std::this_thread::sleep_for (std::chrono::milliseconds (5));
		};
		// Silence at normal speed while the plugin brings its samples from the disk.
		while (!settled) idle ();
		const double t = now ();
		latency = std::max (0, plugin->latency ());
		const long long least = body + latency, end = least + most;
		const bool shouldSound = std::any_of (job.events.begin (), job.events.end (), [] (const NoteEvent& e) { return e.kind == NoteEvent::on && e.value > 0; });
		for (int attempt = 0; attempt < 2; attempt++) {
			plugin->context.projectTimeSamples = start;
			plugin->context.continousTimeSamples = 0;
			plugin->context.state |= Steinberg::Vst::ProcessContext::kPlaying;
			audio.clear ();
			audio.reserve (static_cast<size_t> ((body + rate) * 2));
			// It ends when a whole second is quieter than −100 dB, or 80 dB below the loudest moment.
			long long quiet = 0;
			size_t next = 0;
			float top = 0;
			for (long long at = 0; at < end; at += block) {
				feed (*plugin, job.events, next, at, block);
				if (input) {
					std::fill (in.begin (), in.end (), 0.f);
					const long long n = std::clamp (inputFrames - at, 0LL, static_cast<long long> (block));
					if (n > 0) std::copy (input + at * 2, input + (at + n) * 2, in.begin ());
				}
				plugin->process (block, input ? in.data () : nullptr, out.data ());
				const long long skip = std::clamp (latency - at, 0LL, static_cast<long long> (block));
				audio.insert (audio.end (), out.begin () + skip * 2, out.end ());
				float loud = 0;
				for (float x : out) loud = std::max (loud, std::fabs (x));
				top = std::max (top, loud);
				quiet = loud < std::max (1e-5f, top * 1e-4f) ? quiet + block : 0;
				position = at;
				if (at + block >= least && quiet >= rate) break;
			}
			if (top > 0 || !shouldSound || attempt) break;
			// Notes went in and nothing came out: some instruments load their sound late. Wait and repeat once.
			plugin->context.state &= ~static_cast<Steinberg::uint32> (Steinberg::Vst::ProcessContext::kPlaying);
			for (const double until = now () + 4; now () < until;) idle ();
		}
		work = now () - t;
		finished = true;
	});

	Settle wait (job.number ("settle", 0.5), 60);
	double told = now ();
	while (!finished) {
		pump ();
		plugin->syncController ();
		if (!settled) {
			plugin->obeyRestart ();
			if (wait.done (own)) {
				settle = wait.seconds ();
				settled = true;
			}
		}
		if (now () - told > 0.25) {
			told = now ();
			char line[80];
			std::snprintf (line, sizeof line, "{\"type\":\"progress\",\"value\":%.3f}", body ? std::min (1.0, static_cast<double> (position) / static_cast<double> (body)) : 0);
			say (line);
		}
		std::this_thread::sleep_for (std::chrono::milliseconds (2));
	}
	worker.join ();

	float peak = 0;
	for (float x : audio) peak = std::max (peak, std::fabs (x));
	// Cut the silent end, never the music. A tail that is still sounding fades out instead of clicking.
	const float floor = std::max (1e-5f, peak * 1e-4f);
	size_t last = audio.size () / 2;
	while (last > static_cast<size_t> (body) && std::fabs (audio[last * 2 - 1]) < floor && std::fabs (audio[last * 2 - 2]) < floor) last--;
	audio.resize (last * 2);
	const size_t fade = std::min (last - std::min (last, static_cast<size_t> (body)), static_cast<size_t> (rate / 5));
	for (size_t i = 0; i < fade; i++) {
		const float gain = static_cast<float> (i) / static_cast<float> (fade);
		audio[(last - 1 - i) * 2] *= gain;
		audio[(last - 1 - i) * 2 + 1] *= gain;
	}
	if (!writeWav (job.get ("output"), audio, rate)) fail ("the audio could not be written");
	std::string windows;
	for (const auto& w : openWindows ()) windows += (windows.empty () ? "" : ",") + quote (w);
	char line[300];
	std::snprintf (line, sizeof line, "{\"type\":\"done\",\"frames\":%zu,\"latency\":%d,\"peak\":%.6f,\"load\":%.2f,\"settle\":%.2f,\"work\":%.2f,\"windows\":[", last, latency, peak, loaded, settle, work);
	say (line + windows + "]}");
	leave (0);
}

} // namespace nova
