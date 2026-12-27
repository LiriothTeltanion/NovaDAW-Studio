#include "picture.h"

#include <wincodec.h>

#include <algorithm>
#include <cstring>
#include <map>

namespace nova {

Picture grab (HWND window)
{
	Picture out;
	RECT r {};
	GetClientRect (window, &r);
	if (r.right < 1 || r.bottom < 1) return out;
	HDC screen = GetDC (nullptr);
	HDC memory = CreateCompatibleDC (screen);
	BITMAPINFO info {};
	info.bmiHeader.biSize = sizeof info.bmiHeader;
	info.bmiHeader.biWidth = r.right;
	info.bmiHeader.biHeight = -r.bottom;
	info.bmiHeader.biPlanes = 1;
	info.bmiHeader.biBitCount = 32;
	void* bits = nullptr;
	HBITMAP bitmap = CreateDIBSection (memory, &info, DIB_RGB_COLORS, &bits, nullptr, 0);
	if (bitmap) {
		HGDIOBJ old = SelectObject (memory, bitmap);
		if (PrintWindow (window, memory, PW_CLIENTONLY | 2 /* PW_RENDERFULLCONTENT */)) {
			GdiFlush ();
			out.width = r.right;
			out.height = r.bottom;
			out.pixels.resize (static_cast<size_t> (r.right) * r.bottom * 4);
			std::memcpy (out.pixels.data (), bits, out.pixels.size ());
			for (size_t i = 3; i < out.pixels.size (); i += 4) out.pixels[i] = 255;
		}
		SelectObject (memory, old);
		DeleteObject (bitmap);
	}
	DeleteDC (memory);
	ReleaseDC (nullptr, screen);
	return out;
}

bool varied (const Picture& picture)
{
	std::map<unsigned, int> seen;
	int total = 0, most = 0;
	for (size_t i = 0; i + 3 < picture.pixels.size (); i += 4 * 37) {
		const unsigned colour = picture.pixels[i] >> 3 << 10 | picture.pixels[i + 1] >> 3 << 5 | picture.pixels[i + 2] >> 3;
		most = std::max (most, ++seen[colour]);
		total += 1;
	}
	return total > 0 && seen.size () > 12 && most < total * 0.97;
}

bool savePng (const Picture& picture, const std::wstring& path, int maxWidth)
{
	IWICImagingFactory* factory = nullptr;
	if (FAILED (CoCreateInstance (CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER, IID_IWICImagingFactory, reinterpret_cast<void**> (&factory)))) return false;
	const UINT width = std::min (maxWidth, picture.width);
	const UINT height = std::max (1, static_cast<int> (static_cast<long long> (picture.height) * width / picture.width));
	IWICBitmap* source = nullptr;
	IWICBitmapScaler* scaler = nullptr;
	IWICStream* stream = nullptr;
	IWICBitmapEncoder* encoder = nullptr;
	IWICBitmapFrameEncode* frame = nullptr;
	WICPixelFormatGUID format = GUID_WICPixelFormat24bppBGR;
	const bool ok = SUCCEEDED (factory->CreateBitmapFromMemory (picture.width, picture.height, GUID_WICPixelFormat32bppBGR, picture.width * 4, static_cast<UINT> (picture.pixels.size ()), const_cast<BYTE*> (picture.pixels.data ()), &source))
		&& SUCCEEDED (factory->CreateBitmapScaler (&scaler))
		&& SUCCEEDED (scaler->Initialize (source, width, height, WICBitmapInterpolationModeFant))
		&& SUCCEEDED (factory->CreateStream (&stream))
		&& SUCCEEDED (stream->InitializeFromFilename (path.c_str (), GENERIC_WRITE))
		&& SUCCEEDED (factory->CreateEncoder (GUID_ContainerFormatPng, nullptr, &encoder))
		&& SUCCEEDED (encoder->Initialize (stream, WICBitmapEncoderNoCache))
		&& SUCCEEDED (encoder->CreateNewFrame (&frame, nullptr))
		&& SUCCEEDED (frame->Initialize (nullptr))
		&& SUCCEEDED (frame->SetSize (width, height))
		&& SUCCEEDED (frame->SetPixelFormat (&format))
		&& SUCCEEDED (frame->WriteSource (scaler, nullptr))
		&& SUCCEEDED (frame->Commit ())
		&& SUCCEEDED (encoder->Commit ());
	for (IUnknown* x : std::initializer_list<IUnknown*> {frame, encoder, stream, scaler, source, factory}) if (x) x->Release ();
	return ok;
}

} // namespace nova
