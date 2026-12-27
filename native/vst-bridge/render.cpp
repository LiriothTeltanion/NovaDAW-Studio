// Offline: a list of notes, or a piece of audio, through a plugin into a 32-bit float file.
#include "common.h"

#include <algorithm>
#include <cmath>
#include <numbers>
#include <thread>
#include <utility>
#include <xmmintrin.h>

namespace nova {

namespace {

/**
 * Pitch that changes while the job plays. The wheel of the plugin does as much as it can; what is beyond its
 * range (or all of it, when it has no wheel) comes from reading its audio faster or slower, like a tape.
 * Its notes are then asked for at the moment of the tape where they will be read, so that nothing moves in time.
 */
class Glide {
public:
	Glide (const Job& job)
	    : points (job.cents), up (job.number ("up", 0)), down (job.number ("down", 0)) {}

	double cents (long long t)
	{
		while (at + 1 < points.size () && points[at + 1].first <= t) at++;
		if (points.empty () || t < points[0].first) return points.empty () ? 0 : points[0].second;
		if (at + 1 >= points.size ()) return points[at].second;
		const auto& [from, a] = points[at];
		const auto& [to, b] = points[at + 1];
		return a + (b - a) * static_cast<double> (t - from) / static_cast<double> (std::max (1LL, to - from));
	}
	double wheel (double c) const { return std::clamp (c, -down, up); }
	/** Position of the wheel, 0 to 1. */
	double position (double c) const { return 0.5 + (c > 0 && up > 0 ? 0.5 * wheel (c) / up : c < 0 && down > 0 ? 0.5 * wheel (c) / down : 0); }
	double speed (double c) const { return std::exp2 ((c - wheel (c)) / 1200); }
	bool tape () const { return std::any_of (points.begin (), points.end (), [&] (const auto& p) { return p.second != wheel (p.second); }); }
	void rewind () { at = 0; }

private:
	std::vector<std::pair<long long, double>> points;
	double up, down;
	size_t at = 0;
};

bool starting (const std::vector<NoteEvent>& events, size_t i, long long t)
{
	for (; i < events.size () && events[i].at <= t; i++) if (events[i].kind == NoteEvent::on) return true;
	return false;
}

/** The events at their place on the tape, with the wheel between them. Returns where the tape is at `body`. */
long long place (Glide& glide, std::vector<NoteEvent>& events, long long body)
{
	constexpr int step = 64;
	std::vector<NoteEvent> out;
	double tape = 0, last = glide.position (glide.cents (0));
	long long end = body;
	const bool stretched = glide.tape ();
	bool moved = last != 0.5;
	size_t next = 0;
	const long long until = std::max (body, events.empty () ? 0 : events.back ().at) + 1;
	for (long long t = 0; t < until; t++) {
		const double c = stretched ? glide.cents (t) : 0;
		if (t == body) end = std::llround (tape);
		const bool starts = moved && next < events.size () && events[next].at <= t && starting (events, next, t);
		double p = t % step == 0 || starts ? glide.position (glide.cents (t)) : last;
		if (starts && p == last) p = again (p);
		if (p != last) {
			moved = true;
			NoteEvent e {};
			e.kind = NoteEvent::cc;
			e.number = Steinberg::Vst::kPitchBend;
			e.at = std::llround (tape);
			e.value = last = p;
			out.push_back (e);
		}
		for (; next < events.size () && events[next].at <= t; next++) {
			out.push_back (events[next]);
			out.back ().at = std::llround (tape);
		}
		tape += stretched ? glide.speed (c) : 1;
	}
	std::stable_sort (out.begin (), out.end (), [] (const NoteEvent& a, const NoteEvent& b) { return a.at != b.at ? a.at < b.at : a.kind < b.kind; });
	events = std::move (out);
	return stretched ? end : body;
}

/** Read the tape at its changing speed. Sixteen points around each sample keep the high end clean. */
std::vector<float> read (Glide& glide, const std::vector<float>& tape)
{
	constexpr int half = 8;
	const auto frames = static_cast<long long> (tape.size () / 2);
	std::vector<float> out;
	out.reserve (tape.size ());
	glide.rewind ();
	double at = 0;
	for (long long t = 0; at < static_cast<double> (frames); t++) {
		const auto whole = static_cast<long long> (at);
		const double x = at - static_cast<double> (whole), speed = glide.speed (glide.cents (t));
		if (x < 1e-9 && speed == 1) {
			out.push_back (tape[whole * 2]);
			out.push_back (tape[whole * 2 + 1]);
		} else {
			const double cut = std::min (1.0, 1 / speed); // faster reading must not fold the treble back
			double left = 0, right = 0, sum = 0;
			for (int k = 1 - half; k <= half; k++) {
				const double d = k - x, w = 0.5 + 0.5 * std::cos (std::numbers::pi * d / (half + 1));
				const double h = w * (std::fabs (d) < 1e-9 ? cut : std::sin (std::numbers::pi * d * cut) / (std::numbers::pi * d));
				sum += h;
				if (whole + k < 0 || whole + k >= frames) continue;
				left += h * tape[(whole + k) * 2];
				right += h * tape[(whole + k) * 2 + 1];
			}
			out.push_back (static_cast<float> (left / sum));
			out.push_back (static_cast<float> (right / sum));
		}
		at += speed;
	}
	return out;
}

} // namespace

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
	const bool glides = !job.cents.empty ();
	const int block = std::clamp (static_cast<int> (job.number ("block", glides ? 128 : 512)), 32, 4096); // some plugins read the wheel once per block
	const auto length = static_cast<long long> (job.number ("frames", 0));
	Glide glide (job);
	const auto body = glides ? place (glide, job.events, length) : length;
	const double opening = glides ? (glide.rewind (), glide.position (glide.cents (0))) : 0.5;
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
		if (opening != 0.5) {
			plugin->control (0, Steinberg::Vst::kPitchBend, opening);
			for (int i = 0; i < 24; i++) idle ();
		}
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
	if (glides && glide.tape ()) audio = read (glide, audio);

	float peak = 0;
	for (float x : audio) peak = std::max (peak, std::fabs (x));
	// Cut the silent end, never the music. A tail that is still sounding fades out instead of clicking.
	const float floor = std::max (1e-5f, peak * 1e-4f);
	size_t last = audio.size () / 2;
	while (last > static_cast<size_t> (length) && std::fabs (audio[last * 2 - 1]) < floor && std::fabs (audio[last * 2 - 2]) < floor) last--;
	audio.resize (last * 2);
	const size_t fade = std::min (last - std::min (last, static_cast<size_t> (length)), static_cast<size_t> (rate / 5));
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
