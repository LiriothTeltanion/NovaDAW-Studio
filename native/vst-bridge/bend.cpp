// How far the pitch wheel of a plugin goes. Nobody can be asked: it is in each sound. So the same note is
// computed with the wheel in the middle, at the top and at the bottom, and the three spectra are compared.
#include "common.h"

#include <algorithm>
#include <cmath>
#include <complex>
#include <numbers>
#include <thread>

using namespace Steinberg;

namespace nova {

namespace {

constexpr int rate = 48000, block = 256;
constexpr size_t window = 32768;
constexpr double grid = 5, reach = 2600; // cents: step of the comparison and furthest range it looks for

void fft (std::vector<std::complex<double>>& a)
{
	const size_t n = a.size ();
	for (size_t i = 1, j = 0; i < n; i++) {
		size_t bit = n >> 1;
		for (; j & bit; bit >>= 1) j ^= bit;
		j ^= bit;
		if (i < j) std::swap (a[i], a[j]);
	}
	for (size_t len = 2; len <= n; len <<= 1) {
		const auto turn = std::polar (1.0, -2 * std::numbers::pi / static_cast<double> (len));
		for (size_t i = 0; i < n; i += len) {
			std::complex<double> w = 1;
			for (size_t k = 0; k < len / 2; k++, w *= turn) {
				const auto u = a[i + k], v = a[i + k + len / 2] * w;
				a[i + k] = u + v;
				a[i + k + len / 2] = u - v;
			}
		}
	}
}

/** Loudness along a musical scale: 0 below −50 dB of its loudest point, 1 at that point. */
std::vector<double> spectrum (const std::vector<float>& mono)
{
	std::vector<std::complex<double>> a (window);
	for (size_t i = 0; i < window; i++) a[i] = mono[i] * (0.5 - 0.5 * std::cos (2 * std::numbers::pi * static_cast<double> (i) / window));
	fft (a);
	std::vector<double> out (static_cast<size_t> (9000 / grid));
	double top = 1e-9;
	for (size_t i = 0; i < out.size (); i++) {
		const double bin = 50 * std::exp2 (static_cast<double> (i) * grid / 1200) * window / rate;
		const auto b = static_cast<size_t> (bin);
		if (b + 1 >= window / 2) break;
		const double x = bin - static_cast<double> (b);
		out[i] = std::abs (a[b]) * (1 - x) + std::abs (a[b + 1]) * x;
		top = std::max (top, out[i]);
	}
	for (auto& v : out) v = std::max (0.0, 1 + 20 * std::log10 (v / top + 1e-12) / 50);
	return out;
}

/** Cents between two spectra of the same sound, or 0 when they are not alike at any distance. */
double distance (const std::vector<double>& a, const std::vector<double>& b)
{
	const int most = static_cast<int> (reach / grid), n = static_cast<int> (a.size ());
	std::vector<double> score (static_cast<size_t> (most) * 2 + 1);
	double best = -1;
	int where = 0;
	for (int s = -most; s <= most; s++) {
		double ab = 0, aa = 1e-9, bb = 1e-9;
		for (int i = std::max (0, -s); i < std::min (n, n - s); i++) {
			ab += a[i] * b[i + s];
			aa += a[i] * a[i];
			bb += b[i + s] * b[i + s];
		}
		const double v = score[s + most] = ab / std::sqrt (aa * bb);
		if (v > best) {
			best = v;
			where = s;
		}
	}
	if (best < 0.55) return 0;
	double cents = where * grid;
	if (std::abs (where) < most) {
		const double l = score[where + most - 1], m = best, r = score[where + most + 1], bow = l - 2 * m + r;
		if (bow < 0) cents += grid * 0.5 * (l - r) / bow;
	}
	const double semitone = std::round (cents / 100) * 100;
	return std::fabs (cents - semitone) < 15 ? semitone : cents; // makers use whole semitones
}

} // namespace

int bend ()
{
	Job job;
	if (!readJob (job)) return 2;
	const auto fail = [] (const std::string& text) {
		say ("{\"type\":\"error\",\"error\":" + quote (text) + "}");
		leave (1);
	};
	std::string error;
	auto module = Plugin::load (job.get ("module"), error);
	if (!module) fail (error);
	auto* plugin = new Plugin;
	if (!plugin->create (module, job.get ("class"), error)) fail (error);
	if (const auto path = job.get ("state"); !path.empty ()) {
		const auto bytes = readFile (path);
		if (bytes.empty () || !plugin->setState (bytes)) fail ("the saved sound could not be loaded");
	}
	if (!plugin->wheel ()) {
		say ("{\"type\":\"bend\",\"up\":0,\"down\":0}");
		leave (0);
	}
	if (!plugin->setup (true, rate, block, error)) fail (error);
	plugin->start ();
	std::atomic<bool> settled {false}, finished {false};
	std::atomic<double> own {0};
	Range range;
	std::thread audio ([&] {
		std::vector<float> out (block * 2);
		while (!settled) {
			plugin->process (block, nullptr, out.data ());
			own = threadSeconds ();
			std::this_thread::sleep_for (std::chrono::milliseconds (5));
		}
		const auto note = [&] (double wheel, int id) {
			std::vector<float> mono;
			plugin->control (0, Vst::kPitchBend, wheel);
			for (int n = 0; n < rate / 5 / block; n++) plugin->process (block, nullptr, out.data ());
			plugin->control (0, Vst::kPitchBend, again (wheel));
			plugin->noteOn (0, 60, 0.8f, id, 0, rate);
			for (int n = 0; n < rate / block; n++) {
				plugin->process (block, nullptr, out.data ());
				if (n * block >= rate / 4) for (int i = 0; i < block; i++) mono.push_back (0.5f * (out[i * 2] + out[i * 2 + 1]));
			}
			plugin->noteOff (0, 60, id);
			for (int n = 0, calm = 0; n < rate * 3 / block && calm < 40; n++) {
				plugin->process (block, nullptr, out.data ());
				calm = std::all_of (out.begin (), out.end (), [] (float x) { return std::fabs (x) < 1e-4f; }) ? calm + 1 : 0;
			}
			mono.resize (window);
			return spectrum (mono);
		};
		const auto middle = note (0.5, 1);
		range.up = std::max (0.0, distance (middle, note (1, 2)));
		range.down = std::max (0.0, -distance (middle, note (0, 3)));
		finished = true;
	});
	Settle wait (0.6, 40);
	while (!finished) {
		pump ();
		plugin->syncController ();
		if (!settled) {
			plugin->obeyRestart ();
			settled = wait.done (own);
		}
		std::this_thread::sleep_for (std::chrono::milliseconds (2));
	}
	audio.join ();
	char line[80];
	std::snprintf (line, sizeof line, "{\"type\":\"bend\",\"up\":%.1f,\"down\":%.1f}", range.up, range.down);
	say (line);
	leave (0);
}

} // namespace nova
