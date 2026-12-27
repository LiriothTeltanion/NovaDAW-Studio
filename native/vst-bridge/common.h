// Shared by the modes of the helper: reading a job, answering in JSON lines, files and the hidden desktop.
#pragma once

#include "plugin.h"

#include <chrono>
#include <map>
#include <string>
#include <vector>

namespace nova {

struct NoteEvent {
	long long at; // frames from the start of the audio
	enum Kind { off, on, cc, param } kind; // at the same moment a note ends before the next one starts
	int number = 0, id = 0, length = 0;
	double value = 0;
	float cents = 0;
};

struct Job {
	std::map<std::string, std::string> text;
	std::vector<NoteEvent> events;
	std::string get (const std::string& key) const { auto i = text.find (key); return i == text.end () ? "" : i->second; }
	double number (const std::string& key, double otherwise) const;
};

bool readLine (std::string& line);
/** Lines «key value» and events until «go». */
bool readJob (Job& job);
/** Fill the event queue of the plugin with what happens in the next `frames`. */
void feed (Plugin& plugin, const std::vector<NoteEvent>& events, size_t& next, long long at, int frames);

std::string quote (const std::string& text);
void say (const std::string& json);

Bytes readFile (const std::string& path);
bool writeWav (const std::string& path, const std::vector<float>& interleaved, int rate);

/** Titles of the windows that this process shows right now. */
std::vector<std::string> openWindows (void* except = nullptr);
/** Run this same mode again on a desktop nobody sees, so that a background job never takes the screen. */
int onHiddenDesktop ();

void pump ();
/** End the process even when a plugin does not want to close. */
[[noreturn]] void leave (int code);

/** Tells when a plugin has finished loading in the background: it stops reading files and using the processor. */
class Settle {
public:
	explicit Settle (double minimum, double maximum) : least (minimum), most (maximum) {}
	/** Call it often. `own` is the processor time of the audio thread, which does not count. */
	bool done (double own);
	double seconds () const;

private:
	std::chrono::steady_clock::time_point begin = std::chrono::steady_clock::now (), last = begin;
	double least, most, cpu = -1;
	unsigned long long read = 0;
	int calm = 0;
};
double threadSeconds ();
double now ();

int scan (const std::string& path, const std::string& classId);
int render ();
int live ();
int picture ();
int askFolder ();

} // namespace nova
