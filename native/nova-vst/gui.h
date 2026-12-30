// The window of the Nova instruments, and what it needs from the plugin around it.
#pragma once
#include "nova.h"

namespace Steinberg { class IPlugView; namespace Vst { class IEditController; } }

namespace nova {

/** Whoever holds the window: it tells the song about every change made by hand. */
class Host {
 public:
  virtual ~Host() = default;
  virtual void begin(int param) = 0;
  virtual void change(int param, double norm) = 0;
  virtual void finish(int param) = 0;
  virtual void preset(int i) = 0;
  /** Size of the window that the person chose, kept while the plugin is open. */
  virtual double scale() const = 0;
  virtual void scale(double z) = 0;
};

class Window;
Steinberg::IPlugView* makeView(Engine& engine, Host& host, Steinberg::Vst::IEditController* owner);

}  // namespace nova
