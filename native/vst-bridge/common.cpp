#include "common.h"

#include <windows.h>
#include <psapi.h>

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <mutex>
#include <sstream>
#include <thread>

namespace nova {

namespace {
std::wstring wide (const std::string& s)
{
	std::wstring w (MultiByteToWideChar (CP_UTF8, 0, s.data (), static_cast<int> (s.size ()), nullptr, 0), L'\0');
	MultiByteToWideChar (CP_UTF8, 0, s.data (), static_cast<int> (s.size ()), w.data (), static_cast<int> (w.size ()));
	return w;
}
std::string utf8 (const std::wstring& w)
{
	std::string s (WideCharToMultiByte (CP_UTF8, 0, w.data (), static_cast<int> (w.size ()), nullptr, 0, nullptr, nullptr), '\0');
	WideCharToMultiByte (CP_UTF8, 0, w.data (), static_cast<int> (w.size ()), s.data (), static_cast<int> (s.size ()), nullptr, nullptr);
	return s;
}
double seconds (const FILETIME& a, const FILETIME& b)
{
	const auto n = [] (const FILETIME& t) { return (static_cast<unsigned long long> (t.dwHighDateTime) << 32) | t.dwLowDateTime; };
	return (n (a) + n (b)) / 1e7;
}
} // namespace

double now () { return std::chrono::duration<double> (std::chrono::steady_clock::now ().time_since_epoch ()).count (); }

double Job::number (const std::string& key, double otherwise) const
{
	const auto v = get (key);
	return v.empty () ? otherwise : std::strtod (v.c_str (), nullptr);
}

bool readLine (std::string& line)
{
	if (!std::getline (std::cin, line)) return false;
	if (!line.empty () && line.back () == '\r') line.pop_back ();
	return true;
}

bool readJob (Job& job)
{
	std::string line;
	while (readLine (line)) {
		if (line == "go") {
			std::stable_sort (job.events.begin (), job.events.end (), [] (const NoteEvent& a, const NoteEvent& b) { return a.at != b.at ? a.at < b.at : a.kind < b.kind; });
			return true;
		}
		const auto cut = line.find (' ');
		if (cut == std::string::npos) continue;
		const auto key = line.substr (0, cut);
		std::istringstream in (line.substr (cut + 1));
		NoteEvent e {};
		if (key == "note") { // start end pitch velocity cents
			long long end = 0;
			double cents = 0;
			in >> e.at >> end >> e.number >> e.value >> cents;
			e.kind = NoteEvent::on;
			e.cents = static_cast<float> (cents);
			e.id = static_cast<int> (job.events.size ()) + 1;
			e.length = static_cast<int> (end - e.at);
			job.events.push_back (e);
			e.kind = NoteEvent::off;
			e.at = end;
			job.events.push_back (e);
		} else if (key == "cc" || key == "param") { // frame number value
			in >> e.at >> e.number >> e.value;
			e.kind = key == "cc" ? NoteEvent::cc : NoteEvent::param;
			job.events.push_back (e);
		} else if (key == "cents") { // frame value
			double value = 0;
			in >> e.at >> value;
			job.cents.push_back ({e.at, value});
		} else job.text[key] = line.substr (cut + 1);
	}
	return false;
}

void feed (Plugin& plugin, const std::vector<NoteEvent>& events, size_t& next, long long at, int frames)
{
	for (; next < events.size () && events[next].at < at + frames; next++) {
		const auto& e = events[next];
		const int offset = static_cast<int> (std::max (0LL, e.at - at));
		if (e.kind == NoteEvent::on) plugin.noteOn (offset, e.number, static_cast<float> (e.value), e.id, e.cents, e.length);
		else if (e.kind == NoteEvent::off) plugin.noteOff (offset, e.number, e.id);
		else if (e.kind == NoteEvent::cc) plugin.control (offset, e.number, e.value);
		else plugin.param (offset, static_cast<Steinberg::Vst::ParamID> (e.number), e.value);
	}
}

std::string quote (const std::string& text)
{
	std::string out = "\"";
	for (const unsigned char c : text) {
		if (c == '"' || c == '\\') (out += '\\') += static_cast<char> (c);
		else if (c < 0x20) {
			char code[8];
			std::snprintf (code, sizeof code, "\\u%04x", c);
			out += code;
		} else out += static_cast<char> (c);
	}
	return out + '"';
}

std::string number (double value)
{
	char text[40];
	std::snprintf (text, sizeof text, "%.6g", std::isfinite (value) ? value : 0);
	return text;
}

void say (const std::string& json)
{
	static std::mutex lock;
	std::lock_guard<std::mutex> hold (lock);
	std::fwrite (json.data (), 1, json.size (), stdout);
	std::fputc ('\n', stdout);
	std::fflush (stdout);
}

Bytes readFile (const std::string& path)
{
	Bytes out;
	if (path.empty ()) return out;
	if (FILE* f = _wfopen (wide (path).c_str (), L"rb")) {
		_fseeki64 (f, 0, SEEK_END);
		out.resize (static_cast<size_t> (_ftelli64 (f)));
		_fseeki64 (f, 0, SEEK_SET);
		out.resize (std::fread (out.data (), 1, out.size (), f));
		std::fclose (f);
	}
	return out;
}

/** 32-bit float WAV: what the plugin computed, bit by bit. */
bool writeWav (const std::string& path, const std::vector<float>& audio, int rate)
{
	FILE* f = _wfopen (wide (path).c_str (), L"wb");
	if (!f) return false;
	const auto bytes = static_cast<uint32_t> (audio.size () * 4);
	const auto u32 = [f] (uint32_t v) { std::fwrite (&v, 4, 1, f); };
	const auto u16 = [f] (uint16_t v) { std::fwrite (&v, 2, 1, f); };
	std::fwrite ("RIFF", 1, 4, f); u32 (bytes + 50);
	std::fwrite ("WAVEfmt ", 1, 8, f); u32 (18); u16 (3); u16 (2); u32 (rate); u32 (rate * 8); u16 (8); u16 (32); u16 (0);
	std::fwrite ("fact", 1, 4, f); u32 (4); u32 (bytes / 8);
	std::fwrite ("data", 1, 4, f); u32 (bytes);
	const bool ok = std::fwrite (audio.data (), 4, audio.size (), f) == audio.size ();
	return std::fclose (f) == 0 && ok;
}

// ---------- windows ----------

void pump ()
{
	MSG msg;
	while (PeekMessageW (&msg, nullptr, 0, 0, PM_REMOVE)) {
		TranslateMessage (&msg);
		DispatchMessageW (&msg);
	}
}

std::vector<std::string> openWindows (void* except)
{
	static HWND skipped;
	skipped = static_cast<HWND> (except);
	std::vector<std::string> out;
	EnumDesktopWindows (GetThreadDesktop (GetCurrentThreadId ()), [] (HWND w, LPARAM list) -> BOOL {
		DWORD pid = 0;
		GetWindowThreadProcessId (w, &pid);
		RECT r {};
		GetWindowRect (w, &r);
		if (w == skipped || pid != GetCurrentProcessId () || !IsWindowVisible (w) || r.right - r.left < 40 || r.bottom - r.top < 40) return TRUE;
		wchar_t title[200] {};
		GetWindowTextW (w, title, 200);
		reinterpret_cast<std::vector<std::string>*> (list)->push_back (utf8 (title));
		return TRUE;
	}, reinterpret_cast<LPARAM> (&out));
	return out;
}

int onHiddenDesktop ()
{
	wchar_t name[] = L"NovaVstBackground";
	HDESK desktop = CreateDesktopW (name, nullptr, nullptr, 0, GENERIC_ALL, nullptr);
	std::wstring command = GetCommandLineW ();
	command += L" --background";
	wchar_t self[MAX_PATH];
	GetModuleFileNameW (nullptr, self, MAX_PATH);
	STARTUPINFOW start {};
	start.cb = sizeof start;
	if (desktop) start.lpDesktop = name;
	start.dwFlags = STARTF_USESTDHANDLES;
	start.hStdInput = GetStdHandle (STD_INPUT_HANDLE);
	start.hStdOutput = GetStdHandle (STD_OUTPUT_HANDLE);
	start.hStdError = GetStdHandle (STD_ERROR_HANDLE);
	for (HANDLE h : {start.hStdInput, start.hStdOutput, start.hStdError}) SetHandleInformation (h, HANDLE_FLAG_INHERIT, HANDLE_FLAG_INHERIT);
	// The child dies with this process: whoever stops the job stops all of it.
	HANDLE group = CreateJobObjectW (nullptr, nullptr);
	JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits {};
	limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_SILENT_BREAKAWAY_OK;
	SetInformationJobObject (group, JobObjectExtendedLimitInformation, &limits, sizeof limits);
	PROCESS_INFORMATION child {};
	if (!CreateProcessW (self, command.data (), nullptr, nullptr, TRUE, CREATE_SUSPENDED | CREATE_NO_WINDOW, nullptr, nullptr, &start, &child)) return 90;
	AssignProcessToJobObject (group, child.hProcess);
	ResumeThread (child.hThread);
	WaitForSingleObject (child.hProcess, INFINITE);
	DWORD code = 91;
	GetExitCodeProcess (child.hProcess, &code);
	if (desktop) CloseDesktop (desktop);
	return static_cast<int> (code);
}

void leave (int code)
{
	std::fflush (stdout);
	TerminateProcess (GetCurrentProcess (), static_cast<UINT> (code));
	std::abort ();
}

// ---------- waiting for a plugin ----------

double threadSeconds ()
{
	FILETIME a, b, kernel, user;
	GetThreadTimes (GetCurrentThread (), &a, &b, &kernel, &user);
	return seconds (kernel, user);
}

double Settle::seconds () const { return std::chrono::duration<double> (std::chrono::steady_clock::now () - begin).count (); }

bool Settle::done (double own)
{
	const auto t = std::chrono::steady_clock::now ();
	if (std::chrono::duration<double> (t - last).count () < 0.1) return false;
	const double span = std::chrono::duration<double> (t - last).count ();
	last = t;
	IO_COUNTERS io {};
	GetProcessIoCounters (GetCurrentProcess (), &io);
	FILETIME a, b, kernel, user;
	GetProcessTimes (GetCurrentProcess (), &a, &b, &kernel, &user);
	const double used = nova::seconds (kernel, user) - own;
	const bool busy = cpu < 0 || used - cpu > 0.25 * span || io.ReadTransferCount - read > 65536;
	cpu = used;
	read = io.ReadTransferCount;
	calm = busy ? 0 : calm + 1;
	const double total = seconds ();
	return total >= most || (total >= least && calm >= 5);
}

} // namespace nova
