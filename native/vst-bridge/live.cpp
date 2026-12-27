// A plugin that stays loaded: notes in real time, and its own window when somebody asks for it.
// Standard input: the job, then one command per line. Standard output: JSON lines.
// File descriptor 3: interleaved stereo 32-bit float audio. The browser plays it; nothing here opens a device.
// The effects of the same track can follow the plugin in this process, so that the keys are heard through them.
// With «stream 1» the plugin is an effect and its input arrives in file descriptor 4, as it is played.
#include "common.h"
#include "picture.h"

#include "pluginterfaces/gui/iplugviewcontentscalesupport.h"

#include <windows.h>
#include <dwmapi.h>

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cwchar>
#include <deque>
#include <io.h>
#include <memory>
#include <sstream>
#include <thread>
#include <utility>
#include <xmmintrin.h>

using namespace Steinberg;

namespace nova {

namespace {

constexpr UINT WM_COMMAND_LINE = WM_APP + 1;
constexpr int BLOCK = 256;

struct Live;
Live* self = nullptr;

class Frame final : public U::Implements<U::Directly<IPlugFrame>> {
public:
	tresult PLUGIN_API resizeView (IPlugView* view, ViewRect* size) override;
};

struct Live {
	Job job;
	Plugin plugin;
	std::vector<std::unique_ptr<Plugin>> chain; // effects after it
	IPtr<IPlugView> view;
	Frame frame;
	HWND window = nullptr, messages = nullptr;
	bool sizing = false, dirty = false;
	bool streaming = false;
	bool aside = false; // the window is only for its picture: it never takes the focus or the taskbar
	std::atomic<bool> stop {false}, playing {false};
	std::mutex lock;
	std::deque<std::string> commands; // for the window thread
	std::vector<NoteEvent> notes;     // for the audio thread
	std::vector<int> held;
	std::vector<float> loop;          // what an effect hears while its window is open

	void audio ();
	void stream ();
	void after (std::vector<float>& out, int frames);
	void parameters ();
	void values (std::istringstream& ids);
	int latency ();
	void note (const std::string& line);
	void command (const std::string& line);
	void tick ();
	void save (const std::string& path, const std::string& tag);
	void prepare ();
	bool attach ();
	void show ();
	void hide ();
	void fit (int width, int height);
};

std::wstring wide (const std::string& s)
{
	std::wstring w (MultiByteToWideChar (CP_UTF8, 0, s.data (), static_cast<int> (s.size ()), nullptr, 0), L'\0');
	MultiByteToWideChar (CP_UTF8, 0, s.data (), static_cast<int> (s.size ()), w.data (), static_cast<int> (w.size ()));
	return w;
}

/** Give the client area this size, in physical pixels. */
void Live::fit (int width, int height)
{
	RECT r {0, 0, width, height};
	const auto style = static_cast<DWORD> (GetWindowLongPtrW (window, GWL_STYLE));
	AdjustWindowRectExForDpi (&r, style, FALSE, 0, GetDpiForWindow (window));
	sizing = true;
	SetWindowPos (window, nullptr, 0, 0, r.right - r.left, r.bottom - r.top, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE);
	sizing = false;
}

tresult PLUGIN_API Frame::resizeView (IPlugView* view, ViewRect* size)
{
	if (!view || !size || !self) return kInvalidArgument;
	self->fit (size->getWidth (), size->getHeight ());
	ViewRect r (0, 0, size->getWidth (), size->getHeight ());
	view->onSize (&r);
	return kResultTrue;
}

LRESULT CALLBACK onWindow (HWND w, UINT message, WPARAM wp, LPARAM lp)
{
	if (self && w == self->window) switch (message) {
		case WM_CLOSE:
			self->hide ();
			return 0;
		case WM_ERASEBKGND:
			return 1;
		case WM_SIZE:
			if (self->view && !self->sizing && wp != SIZE_MINIMIZED) {
				RECT c;
				GetClientRect (w, &c);
				ViewRect size (0, 0, c.right, c.bottom);
				self->view->checkSizeConstraint (&size);
				if (size.getWidth () != c.right || size.getHeight () != c.bottom) self->fit (size.getWidth (), size.getHeight ());
				self->view->onSize (&size);
			}
			return 0;
		case WM_DPICHANGED:
			if (self->view) if (auto scale = U::cast<IPlugViewContentScaleSupport> (self->view)) scale->setContentScaleFactor (HIWORD (wp) / 96.f);
			return 0;
		case WM_ACTIVATE:
			if (self->view) self->view->onFocus (LOWORD (wp) != WA_INACTIVE);
			break;
	}
	return DefWindowProcW (w, message, wp, lp);
}

LRESULT CALLBACK onMessage (HWND w, UINT message, WPARAM wp, LPARAM lp)
{
	if (self && message == WM_COMMAND_LINE) {
		for (;;) {
			std::string line;
			{
				std::lock_guard<std::mutex> hold (self->lock);
				if (self->commands.empty ()) break;
				line = self->commands.front ();
				self->commands.pop_front ();
			}
			self->command (line);
		}
		return 0;
	}
	if (self && message == WM_TIMER) {
		self->tick ();
		return 0;
	}
	return DefWindowProcW (w, message, wp, lp);
}

/** The effects of the track, one after the other. */
void Live::after (std::vector<float>& out, int frames)
{
	static thread_local std::vector<float> wet (BLOCK * 2);
	for (auto& fx : chain) {
		fx->process (frames, out.data (), wet.data ());
		out.swap (wet);
	}
}

int Live::latency ()
{
	int n = plugin.latency ();
	for (auto& fx : chain) n += fx->latency ();
	return n;
}

/** What the page plays goes in and comes out at once: its own audio clock is the only one. */
void Live::stream ()
{
	SetThreadPriority (GetCurrentThread (), THREAD_PRIORITY_TIME_CRITICAL);
	_mm_setcsr (_mm_getcsr () | 0x8040);
	constexpr int frames = 128;
	constexpr size_t bytes = frames * 8;
	std::vector<float> in (BLOCK * 2), out (BLOCK * 2);
	size_t have = 0;
	while (!stop) {
		const int n = _read (4, reinterpret_cast<char*> (in.data ()) + have, static_cast<unsigned> (bytes - have));
		if (n <= 0) return;
		if ((have += static_cast<size_t> (n)) < bytes) continue;
		have = 0;
		plugin.process (frames, in.data (), out.data ());
		after (out, frames);
		if (_write (3, out.data (), static_cast<unsigned> (bytes)) < 0) return;
	}
}

/** Blocks at the pace of the clock. The browser smooths the small differences with its own clock. */
void Live::audio ()
{
	SetThreadPriority (GetCurrentThread (), THREAD_PRIORITY_TIME_CRITICAL);
	_mm_setcsr (_mm_getcsr () | 0x8040);
	HANDLE timer = CreateWaitableTimerExW (nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
	const double rate = plugin.context.sampleRate;
	std::vector<float> in (BLOCK * 2), out (BLOCK * 2);
	std::vector<NoteEvent> mine;
	double due = now ();
	size_t at = 0;
	while (!stop) {
		{
			std::lock_guard<std::mutex> hold (lock);
			mine.swap (notes);
		}
		for (const auto& e : mine) {
			if (e.kind == NoteEvent::on) plugin.noteOn (0, e.number, static_cast<float> (e.value), e.id, 0, 0);
			else if (e.kind == NoteEvent::off) plugin.noteOff (0, e.number, e.id);
			else plugin.control (0, e.number, e.value);
		}
		mine.clear ();
		const bool feed = playing && !loop.empty ();
		if (feed) for (auto& x : in) {
			x = loop[at];
			at = (at + 1) % loop.size ();
		}
		plugin.process (BLOCK, feed ? in.data () : nullptr, out.data ());
		after (out, BLOCK);
		if (!aside && _write (3, out.data (), static_cast<unsigned> (out.size () * 4)) < 0) std::this_thread::sleep_for (std::chrono::milliseconds (1));
		due += BLOCK / rate;
		const double left = due - now ();
		if (left < -0.25) due = now (); // it fell behind: do not rush to catch up
		else if (left > 0) {
			LARGE_INTEGER wait;
			wait.QuadPart = -static_cast<long long> (left * 1e7);
			if (timer && SetWaitableTimer (timer, &wait, 0, nullptr, nullptr, FALSE)) WaitForSingleObject (timer, 100);
			else Sleep (1);
		}
	}
	if (timer) CloseHandle (timer);
}

void Live::note (const std::string& line)
{
	std::istringstream in (line);
	std::string word;
	NoteEvent e {};
	in >> word >> e.number;
	std::lock_guard<std::mutex> hold (lock);
	if (word == "on") {
		in >> e.value;
		e.kind = NoteEvent::on;
		held.push_back (e.number);
	} else if (word == "off") {
		e.kind = NoteEvent::off;
		held.erase (std::remove (held.begin (), held.end (), e.number), held.end ());
	} else {
		in >> e.value;
		e.kind = NoteEvent::cc;
	}
	e.id = e.number + 1;
	if (word == "quiet") {
		for (const int pitch : held) {
			NoteEvent off {};
			off.kind = NoteEvent::off;
			off.number = pitch;
			off.id = pitch + 1;
			notes.push_back (off);
		}
		held.clear ();
	} else notes.push_back (e);
}

void Live::save (const std::string& path, const std::string& tag)
{
	std::this_thread::sleep_for (std::chrono::milliseconds (30)); // the last edits reach the sound half first
	const auto bytes = plugin.state ();
	bool ok = false;
	if (!bytes.empty ()) if (FILE* f = _wfopen (wide (path).c_str (), L"wb")) {
		ok = std::fwrite (bytes.data (), 1, bytes.size (), f) == bytes.size ();
		ok = std::fclose (f) == 0 && ok;
	}
	say (std::string ("{\"type\":\"state\",\"ok\":") + (ok ? "true" : "false") + ",\"tag\":" + quote (tag) + "}");
}

void Live::command (const std::string& line)
{
	if (line == "quit") {
		hide ();
		stop = true;
		PostQuitMessage (0);
	} else if (line == "hide") hide ();
	else if (line == "show") show ();
	else if (line == "front" && window) {
		if (IsIconic (window)) ShowWindow (window, SW_RESTORE);
		SetWindowPos (window, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE);
		SetWindowPos (window, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE);
		SetForegroundWindow (window);
	} else if (line == "params") parameters ();
	else if (line.rfind ("read ", 0) == 0) {
		std::istringstream ids (line.substr (5));
		values (ids);
	} else if (line.rfind ("set ", 0) == 0) {
		std::istringstream in (line.substr (4));
		unsigned id = 0;
		double value = 0;
		in >> id >> value;
		plugin.set (id, value);
		std::istringstream ids (std::to_string (id));
		values (ids);
	} else if (line.rfind ("names ", 0) == 0) {
		const auto id = static_cast<Vst::ParamID> (std::strtoul (line.c_str () + 6, nullptr, 10));
		for (const auto& p : plugin.parameters ()) if (p.id == id && p.steps > 0 && p.steps < 256) {
			std::string list;
			for (int i = 0; i <= p.steps; i++) list += (i ? "," : "") + quote (plugin.valueText (id, static_cast<double> (i) / p.steps));
			say ("{\"type\":\"names\",\"id\":" + std::to_string (id) + ",\"list\":[" + list + "]}");
		}
	} else if (line == "play" || line == "pause") playing = line == "play";
	else if (line.rfind ("save ", 0) == 0) save (job.get ("save"), line.substr (5));
}

/** Every control with its name, its unit, its place and its present value, a few hundred per line. */
void Live::parameters ()
{
	const auto all = plugin.parameters ();
	for (size_t from = 0; from == 0 || from < all.size (); from += 200) {
		std::string list;
		for (size_t i = from; i < std::min (all.size (), from + 200); i++) {
			const auto& p = all[i];
			const double v = plugin.value (p.id);
			list += (list.empty () ? "[" : ",[") + std::to_string (p.id) + "," + quote (p.title) + "," + quote (p.units) + "," + quote (p.group) + "," + std::to_string (p.steps) + "," + number (p.initial) + "," + number (v) + "," + quote (plugin.valueText (p.id, v)) + "]";
		}
		say ("{\"type\":\"params\",\"from\":" + std::to_string (from) + ",\"total\":" + std::to_string (all.size ()) + ",\"list\":[" + list + "]}");
	}
}

void Live::values (std::istringstream& ids)
{
	std::string list;
	for (unsigned id; ids >> id;) {
		const double v = plugin.value (id);
		list += (list.empty () ? "[" : ",[") + std::to_string (id) + "," + number (v) + "," + quote (plugin.valueText (id, v)) + "]";
	}
	say ("{\"type\":\"values\",\"list\":[" + list + "]}");
}

void Live::tick ()
{
	plugin.syncController ();
	plugin.obeyRestart ();
	for (auto& fx : chain) {
		fx->syncController ();
		fx->obeyRestart ();
	}
	if (plugin.handler.changed.exchange (false)) dirty = true;
	else if (dirty) { // tell it once, when the hand rests
		dirty = false;
		say ("{\"type\":\"changed\"}");
	}
}

/** Take the window away and keep playing. What the hand chose is saved first. */
void Live::hide ()
{
	if (!window) return;
	save (job.get ("save"), "close");
	playing = false;
	ShowWindow (window, SW_HIDE);
	if (view) {
		view->setFrame (nullptr);
		view->removed ();
		view = nullptr;
	}
	DestroyWindow (std::exchange (window, nullptr));
	say ("{\"type\":\"window\",\"open\":false}");
}

void Live::show ()
{
	if (window) return command ("front");
	if (!attach ()) {
		view = nullptr;
		if (window) DestroyWindow (std::exchange (window, nullptr));
		say ("{\"type\":\"window\",\"open\":false,\"error\":\"no window\"}");
		return;
	}
	plugin.handler.changed = false; // what it says while opening is not an edit
	dirty = false;
	say (std::string ("{\"type\":\"window\",\"open\":true,\"visible\":") + (aside || IsWindowVisible (window) ? "true" : "false") + "}");
}

void Live::prepare ()
{
	WNDCLASSEXW c {};
	c.cbSize = sizeof c;
	c.hInstance = GetModuleHandleW (nullptr);
	c.hCursor = LoadCursorW (nullptr, IDC_ARROW);
	c.hbrBackground = static_cast<HBRUSH> (GetStockObject (BLACK_BRUSH));
	c.lpfnWndProc = onWindow;
	c.lpszClassName = L"NovaVstWindow";
	RegisterClassExW (&c);
	c.lpfnWndProc = onMessage;
	c.lpszClassName = L"NovaVstMessages";
	RegisterClassExW (&c);
	messages = CreateWindowExW (0, L"NovaVstMessages", L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, c.hInstance, nullptr);
}

bool Live::attach ()
{
	view = owned (plugin.view ());
	if (!view || view->isPlatformTypeSupported (kPlatformTypeHWND) != kResultTrue) return false;
	const DWORD style = view->canResize () == kResultTrue ? WS_OVERLAPPEDWINDOW : WS_OVERLAPPEDWINDOW & ~(WS_THICKFRAME | WS_MAXIMIZEBOX);
	const auto title = wide (job.get ("title").empty () ? plugin.name : job.get ("title"));
	window = CreateWindowExW (aside ? WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE : 0, L"NovaVstWindow", title.c_str (), style | WS_CLIPCHILDREN, CW_USEDEFAULT, CW_USEDEFAULT, 900, 600, nullptr, nullptr, GetModuleHandleW (nullptr), nullptr);
	if (!window) return false;
	view->setFrame (&frame);
	if (auto scale = U::cast<IPlugViewContentScaleSupport> (view)) scale->setContentScaleFactor (static_cast<float> (GetDpiForWindow (window)) / 96.f);
	ViewRect size {};
	if (view->getSize (&size) == kResultTrue && size.getWidth () > 0) fit (size.getWidth (), size.getHeight ());
	if (view->attached (window, kPlatformTypeHWND) != kResultTrue) return false;
	if (view->getSize (&size) == kResultTrue && size.getWidth () > 0) fit (size.getWidth (), size.getHeight ());

	if (aside) { // drawn by the system as any other window, but kept out of sight
		BOOL yes = TRUE;
		DwmSetWindowAttribute (window, DWMWA_CLOAK, &yes, sizeof yes);
		SetWindowPos (window, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE);
		ShowWindow (window, SW_SHOWNOACTIVATE);
		return true;
	}

	// Whole on the screen, centred.
	RECT r;
	GetWindowRect (window, &r);
	MONITORINFO m {};
	m.cbSize = sizeof m;
	GetMonitorInfoW (MonitorFromWindow (window, MONITOR_DEFAULTTOPRIMARY), &m);
	const int x = std::max (m.rcWork.left, (m.rcWork.left + m.rcWork.right - (r.right - r.left)) / 2);
	const int y = std::max (m.rcWork.top, (m.rcWork.top + m.rcWork.bottom - (r.bottom - r.top)) / 2);
	SetWindowPos (window, nullptr, x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER);
	ShowWindow (window, SW_SHOW);
	// Windows gives the first call the show state of the process, and the server starts this one hidden.
	if (!IsWindowVisible (window)) ShowWindow (window, SW_SHOW);
	command ("front");
	return true;
}

/** Load what the job says and leave it ready to sound. */
bool begin (Live& live, std::string& error)
{
	auto module = Plugin::load (live.job.get ("module"), error);
	if (!module || !live.plugin.create (module, live.job.get ("class"), error)) return false;
	if (const auto path = live.job.get ("state"); !path.empty ()) {
		const auto bytes = readFile (path);
		if (bytes.empty () || !live.plugin.setState (bytes)) {
			error = "the saved sound could not be loaded";
			return false;
		}
	}
	live.plugin.context.tempo = live.job.number ("tempo", 120);
	if (!live.plugin.setup (false, live.job.number ("rate", 48000), BLOCK, error)) return false;
	if (const auto raw = readFile (live.job.get ("input")); raw.size () >= 8) {
		const auto* x = reinterpret_cast<const float*> (raw.data ());
		live.loop.assign (x, x + raw.size () / 8 * 2);
	}
	live.plugin.start ();
	for (int i = 0;; i++) {
		const auto key = "fx" + std::to_string (i);
		if (live.job.get (key + "module").empty ()) break;
		auto fx = std::make_unique<Plugin> ();
		auto from = Plugin::load (live.job.get (key + "module"), error);
		if (!from || !fx->create (from, live.job.get (key + "class"), error)) return false;
		if (const auto bytes = readFile (live.job.get (key + "state")); !bytes.empty ()) fx->setState (bytes);
		fx->context.tempo = live.plugin.context.tempo;
		if (!fx->setup (false, live.job.number ("rate", 48000), BLOCK, error)) return false;
		fx->start ();
		live.chain.push_back (std::move (fx));
	}
	live.prepare ();
	return true;
}

} // namespace

int live ()
{
	self = new Live;
	auto& live = *self;
	if (!readJob (live.job)) return 2;
	const auto fail = [] (const std::string& text) {
		say ("{\"type\":\"error\",\"error\":" + quote (text) + "}");
		leave (1);
	};
	_setmode (3, 0x8000);
	std::string error;
	if (!begin (live, error)) fail (error);
	live.streaming = live.job.get ("stream") == "1";
	if (live.streaming) _setmode (4, 0x8000);
	std::thread sound ([&] { live.streaming ? live.stream () : live.audio (); });
	SetTimer (live.messages, 1, 40, nullptr);
	std::thread ([&] {
		std::string line;
		while (readLine (line)) {
			if (line.rfind ("on ", 0) == 0 || line.rfind ("off ", 0) == 0 || line.rfind ("cc ", 0) == 0 || line == "quiet") {
				live.note (line);
				continue;
			}
			{
				std::lock_guard<std::mutex> hold (live.lock);
				live.commands.push_back (line);
			}
			PostMessageW (live.messages, WM_COMMAND_LINE, 0, 0);
		}
		// The server is gone: nobody can use this any more.
		{
			std::lock_guard<std::mutex> hold (live.lock);
			live.commands.push_back ("quit");
		}
		PostMessageW (live.messages, WM_COMMAND_LINE, 0, 0);
	}).detach ();
	char line[80];
	std::snprintf (line, sizeof line, "{\"type\":\"open\",\"block\":%d,\"latency\":%d}", live.streaming ? 128 : BLOCK, live.latency ());
	say (line);
	if (live.job.get ("window") == "1") live.show ();

	MSG msg;
	while (GetMessageW (&msg, nullptr, 0, 0) > 0) {
		TranslateMessage (&msg);
		DispatchMessageW (&msg);
	}
	live.stop = true;
	if (!live.streaming) sound.join (); // the other one waits for audio that no longer comes
	say ("{\"type\":\"closed\"}");
	leave (0);
}

/**
 * A picture of the plugin's real window, once it stops changing. Nobody touches it.
 * Job: module, class, output (PNG) and width. Answer: size, and any other window the plugin opened by itself.
 */
int picture ()
{
	self = new Live;
	auto& live = *self;
	if (!readJob (live.job)) return 2;
	const auto fail = [] (const std::string& text) {
		say ("{\"type\":\"error\",\"error\":" + quote (text) + "}");
		leave (1);
	};
	live.aside = true;
	std::string error;
	if (!begin (live, error)) fail (error);
	std::thread ([&] { live.audio (); }).detach ();
	SetTimer (live.messages, 1, 40, nullptr);
	if (!live.attach ()) fail ("no window");
	if (live.job.get ("trial") == "1") { // only whether it opens and stays open
		for (const double until = now () + 2.5; now () < until;) {
			pump ();
			Sleep (10);
		}
		say ("{\"type\":\"trial\",\"ok\":true}");
		leave (0);
	}

	const double least = live.job.number ("settle", 2.5), most = live.job.number ("limit", 14), born = now ();
	Picture last;
	bool good = false;
	for (double next = born + least; now () < born + most;) {
		pump ();
		Sleep (10);
		if (now () < next) continue;
		next = now () + 0.6;
		Picture shot = grab (live.window);
		const bool same = shot.pixels == last.pixels;
		last = std::move (shot);
		good = varied (last);
		if (good && same) break;
	}
	auto others = openWindows (live.window);
	std::string list;
	for (const auto& title : others) list += (list.empty () ? "" : ",") + quote (title);
	const bool saved = good && savePng (last, wide (live.job.get ("output")), static_cast<int> (live.job.number ("width", 560)));
	char line[120];
	std::snprintf (line, sizeof line, "{\"type\":\"picture\",\"ok\":%s,\"width\":%d,\"height\":%d,\"windows\":[", saved ? "true" : "false", last.width, last.height);
	say (line + list + "]}");
	leave (0); // the plugin saves nothing and is never told that somebody used it
}

} // namespace nova
