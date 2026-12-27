// One image of a window: read it from the system, tell whether it shows something, and save it small.
#pragma once

#include <windows.h>

#include <string>
#include <vector>

namespace nova {

struct Picture {
	int width = 0, height = 0;
	std::vector<unsigned char> pixels; // BGRA, top to bottom
};

Picture grab (HWND window);
/** False for an empty window: nearly every pixel has the same colour. */
bool varied (const Picture& picture);
bool savePng (const Picture& picture, const std::wstring& path, int maxWidth);

} // namespace nova
