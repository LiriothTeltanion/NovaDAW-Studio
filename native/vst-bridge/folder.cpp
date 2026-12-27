// The standard Windows window to choose a folder. Only its answer leaves this process.
#include "common.h"

#include <windows.h>
#include <shobjidl.h>

namespace nova {

int askFolder ()
{
	IFileOpenDialog* dialog = nullptr;
	if (FAILED (CoCreateInstance (CLSID_FileOpenDialog, nullptr, CLSCTX_INPROC_SERVER, IID_IFileOpenDialog, reinterpret_cast<void**> (&dialog)))) return 1;
	DWORD options = 0;
	dialog->GetOptions (&options);
	dialog->SetOptions (options | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST | FOS_NOCHANGEDIR);
	dialog->SetTitle (L"Carpeta con plugins VST3 · Nova DAW");
	IShellItem* item = nullptr;
	PWSTR path = nullptr;
	if (SUCCEEDED (dialog->Show (nullptr)) && SUCCEEDED (dialog->GetResult (&item)) && SUCCEEDED (item->GetDisplayName (SIGDN_FILESYSPATH, &path))) {
		std::string text (WideCharToMultiByte (CP_UTF8, 0, path, -1, nullptr, 0, nullptr, nullptr), '\0');
		WideCharToMultiByte (CP_UTF8, 0, path, -1, text.data (), static_cast<int> (text.size ()), nullptr, nullptr);
		text.pop_back ();
		say ("{\"type\":\"folder\",\"path\":" + quote (text) + "}");
		CoTaskMemFree (path);
	} else say ("{\"type\":\"folder\",\"path\":null}");
	if (item) item->Release ();
	dialog->Release ();
	return 0;
}

} // namespace nova
