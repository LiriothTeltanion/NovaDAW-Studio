// nova-vst: helper that runs one VST3 plugin for Nova DAW.
//   nova-vst scan <file> [class]   what is inside, or whether one class works
//   nova-vst render                offline audio; the job comes on standard input
//   nova-vst bend                  how far its pitch wheel goes, measured on its own sound
//   nova-vst picture               one image of its window, taken without showing it
//   nova-vst folder                Windows asks for a folder; its path is the answer
//   nova-vst live                  notes in real time, with the plugin's own window when asked
#include "common.h"

#include <windows.h>
#include <ole2.h>

#include <cstdio>
#include <fcntl.h>
#include <io.h>

int wmain (int argc, wchar_t** argv)
{
	SetErrorMode (SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX | SEM_NOOPENFILEERRORBOX);
	SetUnhandledExceptionFilter ([] (EXCEPTION_POINTERS* info) -> LONG {
		const auto* at = static_cast<const char*> (info->ExceptionRecord->ExceptionAddress);
		HMODULE where = nullptr;
		char name[MAX_PATH] = "?";
		GetModuleHandleExA (GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, at, &where);
		if (where) GetModuleFileNameA (where, name, MAX_PATH);
		std::fprintf (stderr, "crash %08lx in %s+%llx\n", info->ExceptionRecord->ExceptionCode, name, static_cast<unsigned long long> (at - reinterpret_cast<const char*> (where)));
		TerminateProcess (GetCurrentProcess (), 70);
		return EXCEPTION_EXECUTE_HANDLER;
	});
	std::vector<std::string> args;
	bool background = false;
	for (int i = 1; i < argc; i++) {
		std::wstring w = argv[i];
		if (w == L"--background") {
			background = true;
			continue;
		}
		std::string s (WideCharToMultiByte (CP_UTF8, 0, w.data (), static_cast<int> (w.size ()), nullptr, 0, nullptr, nullptr), '\0');
		WideCharToMultiByte (CP_UTF8, 0, w.data (), static_cast<int> (w.size ()), s.data (), static_cast<int> (s.size ()), nullptr, nullptr);
		args.push_back (s);
	}
	const std::string mode = args.empty () ? "" : args[0];
	if (mode != "live" && mode != "scan" && mode != "render" && mode != "picture" && mode != "folder" && mode != "bend") {
		std::puts ("nova-vst scan <file> [class] | render | live | picture | bend | folder");
		return 2;
	}
	// Some editors draw nothing on a hidden desktop: «picture aside» uses the real one, with the window cloaked.
	const bool aside = mode == "picture" && args.size () > 1 && args[1] == "aside";
	if (mode != "live" && mode != "folder" && !aside && !background) return nova::onHiddenDesktop ();
	_setmode (_fileno (stdout), _O_BINARY);
	SetProcessDpiAwarenessContext (DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
	OleInitialize (nullptr);
	if (mode == "scan") return args.size () > 1 ? nova::scan (args[1], args.size () > 2 ? args[2] : "") : 2;
	if (mode == "render") return nova::render ();
	if (mode == "folder") return nova::askFolder ();
	if (mode == "bend") return nova::bend ();
	if (mode == "picture") return nova::picture ();
	return nova::live ();
}
