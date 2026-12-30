// The window of the Nova instruments: glass over a picture, drawn with Direct2D. It is laid out in a fixed drawing of
// WIDE × HIGH and scaled as a whole, so it looks the same at any size and on any screen.
#include "gui.h"

#include "pluginterfaces/gui/iplugviewcontentscalesupport.h"
#include "public.sdk/source/common/pluginview.h"
#include "public.sdk/source/vst/vsteditcontroller.h"

#include <d2d1.h>
#include <d2d1helper.h>
#include <dwrite.h>
#include <shlobj.h>
#include <wincodec.h>
#include <windowsx.h>

namespace nova {
namespace {

constexpr float WIDE = 1180, HIGH = 760;

template <class T> struct Com {
  T* p = nullptr;
  Com() = default;
  Com(const Com&) = delete;
  Com& operator=(const Com&) = delete;
  Com(Com&& o) noexcept : p(o.p) { o.p = nullptr; }
  ~Com() { drop(); }
  void drop() { if (p) { p->Release(); p = nullptr; } }
  T** in() { drop(); return &p; }
  T* operator->() const { return p; }
  explicit operator bool() const { return p != nullptr; }
};
struct Box {
  float x = 0, y = 0, w = 0, h = 0;
  bool has(float px, float py) const { return px >= x && py >= y && px < x + w && py < y + h; }
  D2D1_RECT_F rect() const { return D2D1::RectF(x, y, x + w, y + h); }
  Box in(float d) const { return {x + d, y + d, w - 2 * d, h - 2 * d}; }
};
using Color = D2D1_COLOR_F;
Color rgb(uint32_t v, float a = 1) { return D2D1::ColorF(v, a); }
Color fade(Color c, float a) { c.a *= a; return c; }
Color blend(Color a, Color b, float t) { return {a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, a.a + (b.a - a.a) * t}; }
const Color INK = rgb(0xf4f1ff), SOFT = rgb(0xf4f1ff, 0.66f), DIM = rgb(0xf4f1ff, 0.42f);

HINSTANCE self() {
  HMODULE m = nullptr;
  GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, reinterpret_cast<LPCWSTR>(&self), &m);
  return m;
}
/** Capitals and accents do not matter in a search. */
std::wstring plain(const std::wstring& s) {
  std::wstring out(s.size() * 3 + 1, 0);
  const int n = NormalizeString(NormalizationD, s.data(), int(s.size()), out.data(), int(out.size()));
  out.resize(size_t(std::max(0, n)));
  std::erase_if(out, [](wchar_t c) { return c >= 0x300 && c <= 0x36f; });
  if (!out.empty()) CharLowerBuffW(out.data(), DWORD(out.size()));
  return out;
}
enum { SOUND, MOTION, EFFECTS };
const char* const PAGES[3] = {"Sonido", "Movimiento", "Efectos"};
/** Page of the window for each group of settings. The names that are not here go to the first one. */
int pageOf(const std::string& group) {
  for (const char* g : {"Vaivén 1", "Vaivén 2", "Envolvente 2", "Tocar"}) if (group == g) return MOTION;
  for (const char* g : {"Calor", "Conjunto", "Eco", "Sala", "Salida"}) if (group == g) return EFFECTS;
  return SOUND;
}
/** Words of a sound that say how it feels and not what music it is for. */
bool feeling(const std::string& tag) {
  for (const char* t : {"cálido", "brillante", "oscuro", "suave", "agresivo", "sucio", "limpio", "ancho", "corto", "largo", "con movimiento", "expresivo", "voz", "solo", "lead", "mezcla", "sintes", "clásico"}) if (tag == t) return true;
  return false;
}
/** Sounds marked with a star, one file per instrument. They belong to the person, not to the song. */
std::wstring starFile() {
  wchar_t* base = nullptr;
  std::wstring out;
  if (SUCCEEDED(SHGetKnownFolderPath(FOLDERID_RoamingAppData, 0, nullptr, &base))) { out = std::wstring(base) + L"\\Nova Instruments"; CreateDirectoryW(out.c_str(), nullptr); out += L"\\" + wide(pluginName()) + L".txt"; }
  CoTaskMemFree(base);
  return out;
}
/** Groups that only make sense with one of the engines of «Nova Sintes». */
bool belongs(const std::string& group, const std::string& motor) {
  static const std::pair<const char*, const char*> ONLY[] = {{"Tabla", "Pliegue"}, {"Láminas", "Madera"}, {"Nube", "Niebla"}, {"Operadores", "Operador"}, {"808", "Grave"}, {"FM", "Prisma"}, {"Cuerdas", "Cuerda,Válvula"}, {"Osciladores", "Clásico,Neón,Grave,Pliegue"}};
  for (auto& [g, m] : ONLY) if (group == g) return std::string(m).find(motor) != std::string::npos;
  return true;
}

}  // namespace

class Window {
  Engine& engine;
  Host& host;
  HWND hwnd = nullptr;
  Com<ID2D1Factory> d2d;
  Com<IDWriteFactory> write;
  Com<IWICImagingFactory> wic;
  Com<ID2D1HwndRenderTarget> rt;
  Com<ID2D1SolidColorBrush> brush;
  Com<ID2D1StrokeStyle> round;
  Com<IDWriteTextFormat> fonts[6];
  std::map<std::string, Com<ID2D1Bitmap>> pictures;

  struct Look { std::string picture; Color color = rgb(0x3ef0ff); std::string text; };
  struct Spot { std::string picture; int key; float cx, cy, rx, ry, turn; };
  std::map<std::string, Look> looks;
  std::vector<Spot> spots;
  const bool drums, sampler, effect;
  const int motor, groove, volume;

  // what can be touched
  struct Item { enum Kind { KNOB, CHOICE } kind; int param; Box box; };
  struct Card { std::string title; Box box, graph; };
  std::vector<Item> items;
  std::vector<Card> cards;
  struct Button { int id; Box box; };
  std::vector<Button> buttons;
  enum { PREVIOUS = 1, NEXT, SIZE, DRAG, DICE, STYLE, BEATS, STARS = 99, FAMILY = 100, PAGE = 200 };

  Box list, keys, stage, beatList;
  float scroll = 0, beatScroll = 0;
  std::vector<int> shown;
  std::vector<std::string> families;
  std::string family, style, beatFamily;
  std::vector<std::string> styles, beatFamilies;
  std::vector<int> beats;
  std::vector<std::string> stars;
  bool starred = false;
  std::wstring search;
  bool typing = false;
  int page = SOUND;
  /** A list on top of everything: the options of a setting, or a filter. */
  struct { Box box; float scroll = 0; std::vector<std::string> names; int now = 0, param = -1; std::function<void(int)> pick; } open;

  int hover = -1, turning = -1, pressed = -1, hoverKey = -1, hoverRow = -1, hoverButton = 0;
  float startY = 0, startX = 0;
  double startNorm = 0;
  bool dragging = false;
  float mx = -1, my = -1;

  // what is on the screen, to draw only when it changes
  std::vector<double> seen;
  uint32_t blows[128] = {};
  float glow[128] = {}, level[2] = {};
  int seenPreset = -1, seenMotor = -1;
  std::string seenStatus, seenExtra;
  bool dirty = true, still = false;

 public:
  std::function<void(double)> resize;

  Window(Engine& e, Host& h) : engine(e), host(h), drums(e.find("ritmo") >= 0), sampler(e.find("instrumento") >= 0), effect(e.effect()), motor(e.find("motor")), groove(e.find("ritmo")), volume(e.find("volume")) {
    D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, d2d.in());
    DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED, __uuidof(IDWriteFactory), reinterpret_cast<IUnknown**>(write.in()));
    CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(wic.in()));
    const float SIZES[6] = {10.5f, 12, 13.5f, 16, 22, 34};
    const DWRITE_FONT_WEIGHT WEIGHTS[6] = {DWRITE_FONT_WEIGHT_NORMAL, DWRITE_FONT_WEIGHT_NORMAL, DWRITE_FONT_WEIGHT_NORMAL, DWRITE_FONT_WEIGHT_SEMI_BOLD, DWRITE_FONT_WEIGHT_SEMI_BOLD, DWRITE_FONT_WEIGHT_BOLD};
    for (int i = 0; i < 6; i++) {
      write->CreateTextFormat(L"Segoe UI Variable Text", nullptr, WEIGHTS[i], DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_STRETCH_NORMAL, SIZES[i], L"es", fonts[i].in());
      fonts[i]->SetWordWrapping(DWRITE_WORD_WRAPPING_NO_WRAP);
      Com<IDWriteInlineObject> dots;
      write->CreateEllipsisTrimmingSign(fonts[i].p, dots.in());
      const DWRITE_TRIMMING trim = {DWRITE_TRIMMING_GRANULARITY_CHARACTER, 0, 0};
      fonts[i]->SetTrimming(&trim, dots.p);
      fonts[i]->SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_CENTER);
    }
    D2D1_STROKE_STYLE_PROPERTIES s = D2D1::StrokeStyleProperties(D2D1_CAP_STYLE_ROUND, D2D1_CAP_STYLE_ROUND, D2D1_CAP_STYLE_ROUND, D2D1_LINE_JOIN_ROUND);
    d2d->CreateStrokeStyle(s, nullptr, 0, round.in());
    for (const auto& line : split(readText(resources() + L"aspecto.txt"), '\n')) { const auto f = split(line, '|'); if (f.size() >= 4) looks[f[0]] = {f[1], rgb(uint32_t(strtoul(f[2].c_str(), nullptr, 16))), f[3]}; }
    for (const auto& line : split(readText(resources() + L"golpes.txt"), '\n')) { const auto f = split(line, '|'); if (f.size() >= 7) spots.push_back({f[0], int(number(f[1])), float(number(f[2])), float(number(f[3])), float(number(f[4])), float(number(f[5])), float(number(f[6]))}); }
    for (const auto& p : engine.presets) if (std::find(families.begin(), families.end(), p.cat) == families.end()) families.push_back(p.cat);
    std::map<std::string, int> words;
    if (!drums && !sampler) for (const auto& p : engine.presets) for (auto t : split(p.tags, ',')) { while (!t.empty() && t[0] == ' ') t.erase(0, 1); if (!t.empty() && !feeling(t)) words[t]++; }
    for (const auto& [t, n] : words) if (n >= (effect ? 1 : 2)) styles.push_back(t);
    if (drums) for (int i = 0; i <= engine.params[size_t(groove)].steps(); i++) { const std::string f = split(engine.hint(groove, i) + "|", '|')[0]; if (std::find(beatFamilies.begin(), beatFamilies.end(), f) == beatFamilies.end()) beatFamilies.push_back(f); }
    for (const auto& line : split(readText(starFile()), '\n')) if (!line.empty()) stars.push_back(line);
    BOOL moves = TRUE;
    SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, &moves, 0);
    still = !moves;
    for (int k = 0; k < 128; k++) blows[k] = engine.hits[k].load();
    filter();
    sift();
    layout();
  }
  ~Window() { if (hwnd) { KillTimer(hwnd, 1); SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0); DestroyWindow(hwnd); } }

  bool attach(HWND parent, int w, int h) {
    static const std::wstring NAME = L"NovaInstrument" + std::to_wstring(reinterpret_cast<uintptr_t>(self()));
    WNDCLASSEXW c = {};
    c.cbSize = sizeof c;
    c.style = CS_DBLCLKS;
    c.lpfnWndProc = proc;
    c.hInstance = self();
    c.hCursor = LoadCursor(nullptr, IDC_ARROW);
    c.lpszClassName = NAME.c_str();
    RegisterClassExW(&c);
    hwnd = CreateWindowExW(0, NAME.c_str(), L"Nova", WS_CHILD | WS_VISIBLE | WS_CLIPCHILDREN | WS_CLIPSIBLINGS, 0, 0, w, h, parent, nullptr, self(), this);
    if (!hwnd) return false;
    SetTimer(hwnd, 1, 16, nullptr);
    return true;
  }
  void size(int w, int h) { if (hwnd) SetWindowPos(hwnd, nullptr, 0, 0, w, h, SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOMOVE); }

 private:
  // ---------- places ----------

  void filter() {
    shown.clear();
    const std::wstring want = plain(search);
    for (size_t i = 0; i < engine.presets.size(); i++) {
      const Preset& p = engine.presets[i];
      if (starred && !star(p.id)) continue;
      if (!style.empty() && (", " + p.tags + ",").find(", " + style + ",") == std::string::npos) continue;
      if (want.empty() ? family.empty() || p.cat == family : plain(wide(p.name + " " + p.cat + " " + p.tags)).find(want) != std::wstring::npos) shown.push_back(int(i));
    }
    scroll = 0;
    dirty = true;
  }
  bool star(const std::string& id) const { return std::find(stars.begin(), stars.end(), id) != stars.end(); }
  void mark(const std::string& id) {
    if (star(id)) std::erase(stars, id); else stars.push_back(id);
    std::string all;
    for (const auto& x : stars) all += x + "\n";
    if (HANDLE f = CreateFileW(starFile().c_str(), GENERIC_WRITE, FILE_SHARE_READ, nullptr, CREATE_ALWAYS, 0, nullptr); f != INVALID_HANDLE_VALUE) { DWORD n = 0; WriteFile(f, all.data(), DWORD(all.size()), &n, nullptr); CloseHandle(f); }
    dirty = true;
  }
  /** Rhythms of the chosen family. */
  void sift() {
    beats.clear();
    if (drums) for (int i = 0; i <= engine.params[size_t(groove)].steps(); i++) if (beatFamily.empty() || split(engine.hint(groove, i) + "|", '|')[0] == beatFamily) beats.push_back(i);
    beatScroll = 0;
    dirty = true;
  }
  std::string motorName() const { return motor >= 0 ? engine.params[size_t(motor)].options[size_t(engine.at(motor))] : ""; }
  Look look() const {
    std::string key = motor >= 0 ? motorName() : engine.extra();
    Look l;
    if (drums) { // the style says the picture and its own colour
      const auto f = split(key, ',');
      if (f.size() >= 2 && f[1].size() == 7) l.color = rgb(uint32_t(strtoul(f[1].c_str() + 1, nullptr, 16)));
      l.picture = f.empty() || f[0].empty() ? "kit-estudio" : f[0];
      return l;
    }
    const auto it = looks.find(key);
    return it != looks.end() ? it->second : looks.empty() ? l : looks.begin()->second;
  }

  /** Cards with their settings in rows that fill the width. What is left over draws the curve of the card, or gives it air. */
  void flow(const std::vector<std::string>& groups, Box area, float cell, float row) {
    struct Plan { std::string group; std::vector<int> own; int cells = 0; bool drawn = false; };
    std::vector<std::vector<Plan>> rows(1);
    float used = 0;
    constexpr float GAP = 10, SIDE = 16;
    for (const auto& g : groups) {
      Plan p{g, {}, 0, false};
      for (size_t i = 0; i < engine.params.size(); i++) if (engine.params[i].group == g && int(i) != volume) { p.own.push_back(int(i)); p.cells += engine.params[i].options.empty() ? 1 : 2; }
      if (p.own.empty()) continue;
      double gain = 0, adsr[4];
      p.drawn = engine.curve(g, 1000, gain) || engine.envelope(g, adsr);
      const float w = float(p.cells) * cell + SIDE;
      if (!rows.back().empty() && used + GAP + w > area.w + 1) { rows.emplace_back(); used = 0; }
      used += (rows.back().empty() ? 0 : GAP) + w;
      rows.back().push_back(std::move(p));
    }
    const float h = 24 + row + 4;
    float y = area.y;
    for (const auto& line : rows) {
      float x = area.x, need = GAP * float(line.size() - 1);
      int cells = 0, drawn = 0;
      for (const auto& p : line) { need += float(p.cells) * cell + SIDE; cells += p.cells; drawn += p.drawn; }
      const float spare = std::max(0.0f, area.w - need);
      const float art = drawn && spare > 80 * float(drawn) ? std::max(80.0f, spare * 0.65f / float(drawn)) : 0, wide_ = cell + std::min(110.0f, (spare - art * float(drawn)) / float(std::max(1, cells)));
      for (const auto& p : line) {
        const float extra = p.drawn && art > 60 ? art : 0, w = float(p.cells) * wide_ + SIDE + extra;
        cards.push_back({p.group, {x, y, w, h}, extra ? Box{x + w - extra + 4, y + 14, extra - 18, h - 28} : Box{}});
        float cx = x + 8;
        for (int i : p.own) { const int span = engine.params[size_t(i)].options.empty() ? 1 : 2; items.push_back({span == 2 ? Item::CHOICE : Item::KNOB, i, {cx, y + 24, wide_ * float(span), row}}); cx += wide_ * float(span); }
        x += w + GAP;
      }
      y += h + GAP;
    }
  }

  void layout() {
    items.clear();
    cards.clear();
    buttons.clear();
    const float left = 274, right = WIDE - 12;
    keys = {12, HIGH - 76, WIDE - 24, 64};
    buttons.push_back({PREVIOUS, {390, 14, 34, 34}});
    buttons.push_back({NEXT, {764, 14, 34, 34}});
    buttons.push_back({DICE, {804, 14, 52, 34}});
    buttons.push_back({SIZE, {WIDE - 48, 14, 34, 34}});
    if (!styles.empty()) buttons.push_back({STYLE, {172, 76, 80, 28}});
    items.push_back({Item::KNOB, volume, {964, 10, 54, 48}});
    // Browser
    float x = 22, y = 114;
    int id = FAMILY;
    buttons.push_back({STARS, {x, y, 28, 24}});
    x += 34;
    for (size_t i = 0; i <= families.size(); i++) {
      const float w = i ? measure(families[i - 1], 1) + 18 : 50;
      if (x + w > 252) { x = 22; y += 28; }
      buttons.push_back({id++, {x, y, w, 24}});
      x += w + 6;
    }
    list = {12, y + 34, 250, keys.y - 12 - (y + 34)};

    std::vector<std::string> groups;
    for (const auto& p : engine.params) if (p.group != "Fijo" && p.group != "Fijo ritmo" && p.group != "Motor" && std::find(groups.begin(), groups.end(), p.group) == groups.end()) groups.push_back(p.group);
    if (drums) {
      stage = {left, 68, 546, 364};
      const Box side = {left + 556, 68, right - left - 556, 364};
      buttons.push_back({BEATS, {side.x + side.w - 178, side.y + 5, 168, 22}});
      cards.push_back({"Baterista", side, {}});
      beatList = {side.x + 8, side.y + 32, side.w - 16, 156};
      const char* ids[] = {"tocar", "cantidad", "remate"};
      const float w = (side.w - 16) / 3;
      for (int i = 0; i < 3; i++) items.push_back({Item::CHOICE, engine.find(ids[i]), {side.x + 8 + w * float(i), side.y + 190, w, 58}});
      items.push_back({Item::KNOB, engine.find("power"), {side.x + 12, side.y + 262, 58, 84}});
      items.push_back({Item::KNOB, engine.find("shuffle"), {side.x + 70, side.y + 262, 58, 84}});
      buttons.push_back({DRAG, {side.x + 136, side.y + 256, side.w - 146, 98}});
      items.push_back({Item::CHOICE, engine.find("kit"), {stage.x + 12, stage.y + stage.h - 60, 180, 54}});
      items.push_back({Item::CHOICE, engine.find("salidas"), {stage.x + stage.w - 172, stage.y + stage.h - 60, 160, 54}});
      // One strip per channel, then the microphones and the mix.
      const float top = 442, tall = keys.y - 12 - top, cell = 53, row = (tall - 26) / 4;
      float cx = left;
      for (const char* g : {"Bombo", "Caja", "Charles", "Toms", "Platos", "Manos", "Micros", "Mezcla"}) {
        std::vector<int> own;
        for (size_t i = 0; i < engine.params.size(); i++) if (engine.params[i].group == g) own.push_back(int(i));
        const float wide_ = (right - left - 7 * 6) / 8;
        cards.push_back({g, {cx, top, wide_, tall}, {}});
        for (size_t i = 0; i < own.size(); i++) items.push_back({Item::KNOB, own[i], {cx + (wide_ - 2 * cell) / 2 + cell * float(i % 2), top + 22 + row * float(i / 2), cell, row}});
        cx += wide_ + 6;
      }
      return;
    }
    const std::string now = motorName();
    std::erase_if(groups, [&](auto& g) { return !belongs(g, now); });
    if (effect) { // in the order of the signal, with the way out next to the way in
      static const std::vector<std::string> ORDER = {"Entrada", "Pedal", "Salida", "Ampli", "Caja", "Movimiento", "Eco", "Sala", "Octavas", "Palanca", "Conjunto", "Calor"};
      std::stable_sort(groups.begin(), groups.end(), [](auto& a, auto& b) { return std::find(ORDER.begin(), ORDER.end(), a) < std::find(ORDER.begin(), ORDER.end(), b); });
    } else {
      std::vector<int> used;
      for (int p : {SOUND, MOTION, EFFECTS}) if (std::any_of(groups.begin(), groups.end(), [&](auto& g) { return pageOf(g) == p; })) used.push_back(p);
      const float w = 126;
      for (size_t i = 0; i < used.size(); i++) buttons.push_back({PAGE + used[i], {left + (w + 6) * float(i), 262, w, 28}});
      std::erase_if(groups, [&](auto& g) { return pageOf(g) != page; });
    }
    stage = {left, 68, right - left, 184};
    const float top = effect ? 264 : 300;
    flow(groups, {left, top, right - left, keys.y - 12 - top}, effect ? 56 : 62, 84);
    if (motor >= 0) items.push_back({Item::CHOICE, motor, {stage.x + stage.w - 176, stage.y + 118, 164, 58}});
  }

  // ---------- drawing ----------

  float measure(const std::string& s, int font) const {
    const std::wstring w = wide(s);
    Com<IDWriteTextLayout> l;
    if (FAILED(write->CreateTextLayout(w.data(), UINT32(w.size()), fonts[font].p, 1000, 40, l.in()))) return 60;
    DWRITE_TEXT_METRICS m;
    l->GetMetrics(&m);
    return m.width;
  }
  void text(const std::wstring& s, Box b, int font, Color c, int align = 0) {
    fonts[font]->SetTextAlignment(align == 1 ? DWRITE_TEXT_ALIGNMENT_CENTER : align == 2 ? DWRITE_TEXT_ALIGNMENT_TRAILING : DWRITE_TEXT_ALIGNMENT_LEADING);
    brush->SetColor(c);
    rt->DrawText(s.data(), UINT32(s.size()), fonts[font].p, b.rect(), brush.p, D2D1_DRAW_TEXT_OPTIONS_CLIP);
  }
  void text(const std::string& s, Box b, int font, Color c, int align = 0) { text(wide(s), b, font, c, align); }
  void fill(Box b, float r, Color c) { brush->SetColor(c); rt->FillRoundedRectangle(D2D1::RoundedRect(b.rect(), r, r), brush.p); }
  void line(Box b, float r, Color c, float w = 1) { brush->SetColor(c); rt->DrawRoundedRectangle(D2D1::RoundedRect(b.in(w / 2).rect(), r, r), brush.p, w); }
  /** A pane of glass: lets the picture through, with a lit edge above. */
  void glass(Box b, float r = 12, float body = 0.34f) {
    fill(b, r, rgb(0x0c0a18, body));
    fill(b, r, rgb(0xffffff, 0.055f));
    line(b, r, rgb(0xffffff, 0.13f));
    brush->SetColor(rgb(0xffffff, 0.26f));
    rt->DrawLine({b.x + r, b.y + 0.5f}, {b.x + b.w - r, b.y + 0.5f}, brush.p, 1);
  }
  ID2D1Bitmap* picture(const std::string& name) {
    auto it = pictures.find(name);
    if (it != pictures.end()) return it->second.p;
    Com<ID2D1Bitmap>& out = pictures[name];
    Com<IWICBitmapDecoder> decoder;
    Com<IWICBitmapFrameDecode> frame;
    Com<IWICFormatConverter> convert;
    if (wic && SUCCEEDED(wic->CreateDecoderFromFilename((resources() + wide(name) + L".jpg").c_str(), nullptr, GENERIC_READ, WICDecodeMetadataCacheOnDemand, decoder.in())) && SUCCEEDED(decoder->GetFrame(0, frame.in())) && SUCCEEDED(wic->CreateFormatConverter(convert.in())) && SUCCEEDED(convert->Initialize(frame.p, GUID_WICPixelFormat32bppPBGRA, WICBitmapDitherTypeNone, nullptr, 0, WICBitmapPaletteTypeCustom)))
      rt->CreateBitmapFromWicBitmap(convert.p, nullptr, out.in());
    return out.p;
  }
  /** A picture that covers a box without stretching. Returns where the whole of it would be. */
  Box cover(ID2D1Bitmap* b, Box to, float down, float opacity = 1) {
    if (!b) return to;
    const auto s = b->GetSize();
    const float k = std::max(to.w / s.width, to.h / s.height), w = to.w / k, h = to.h / k, x = (s.width - w) / 2, y = (s.height - h) * down;
    rt->DrawBitmap(b, to.rect(), opacity, D2D1_BITMAP_INTERPOLATION_MODE_LINEAR, D2D1::RectF(x, y, x + w, y + h));
    return {to.x - x * k, to.y - y * k, s.width * k, s.height * k};
  }
  void rounded(Box b, float r, const std::function<void()>& paint) {
    Com<ID2D1RoundedRectangleGeometry> shape;
    d2d->CreateRoundedRectangleGeometry(D2D1::RoundedRect(b.rect(), r, r), shape.in());
    Com<ID2D1Layer> layer;
    rt->CreateLayer(layer.in());
    rt->PushLayer(D2D1::LayerParameters(b.rect(), shape.p), layer.p);
    paint();
    rt->PopLayer();
  }
  void arc(float cx, float cy, float r, float from, float to, Color c, float w) {
    if (to - from < 0.004f) return;
    Com<ID2D1PathGeometry> path;
    d2d->CreatePathGeometry(path.in());
    Com<ID2D1GeometrySink> sink;
    path->Open(sink.in());
    const auto at = [&](float a) { return D2D1::Point2F(cx + r * std::sin(a), cy - r * std::cos(a)); };
    sink->BeginFigure(at(from), D2D1_FIGURE_BEGIN_HOLLOW);
    sink->AddArc(D2D1::ArcSegment(at(to), {r, r}, 0, D2D1_SWEEP_DIRECTION_CLOCKWISE, to - from > float(PI) ? D2D1_ARC_SIZE_LARGE : D2D1_ARC_SIZE_SMALL));
    sink->EndFigure(D2D1_FIGURE_END_OPEN);
    sink->Close();
    brush->SetColor(c);
    rt->DrawGeometry(path.p, brush.p, w, round.p);
  }

  /** A curve with the colour of the sound under it. */
  void curve(const std::vector<D2D1_POINT_2F>& points, Box b, Color c, float w = 1.8f, float body = 0.2f) {
    if (points.size() < 2) return;
    for (int pass = body > 0 ? 0 : 1; pass < 2; pass++) {
      Com<ID2D1PathGeometry> path;
      d2d->CreatePathGeometry(path.in());
      Com<ID2D1GeometrySink> sink;
      path->Open(sink.in());
      if (pass == 0) { sink->BeginFigure({points.front().x, b.y + b.h}, D2D1_FIGURE_BEGIN_FILLED); sink->AddLines(points.data(), UINT32(points.size())); sink->AddLine({points.back().x, b.y + b.h}); sink->EndFigure(D2D1_FIGURE_END_CLOSED); }
      else { sink->BeginFigure(points[0], D2D1_FIGURE_BEGIN_HOLLOW); sink->AddLines(points.data() + 1, UINT32(points.size() - 1)); sink->EndFigure(D2D1_FIGURE_END_OPEN); }
      sink->Close();
      brush->SetColor(pass ? c : fade(c, body));
      if (pass) rt->DrawGeometry(path.p, brush.p, w, round.p); else rt->FillGeometry(path.p, brush.p);
    }
  }
  /** What a card does: the tone it gives or the shape of the note. */
  void graph(const Card& card, Color accent) {
    const Box b = card.graph;
    if (b.w < 20) return;
    fill(b, 8, rgb(0x05040c, 0.42f));
    line(b, 8, rgb(0xffffff, 0.09f));
    std::vector<D2D1_POINT_2F> points;
    double adsr[4], g = 0;
    if (engine.envelope(card.title, adsr)) {
      const auto size = [](double s) { return float(std::pow(clamp(s, 0.001, 8) / 8, 0.36)); };
      const float w = b.w - 16, k = w / 3.6f, x0 = b.x + 8, base_ = b.y + b.h - 7, tall = b.h - 16, hold = base_ - tall * float(adsr[2]);
      float x = x0;
      points.push_back({x, base_});
      x += size(adsr[0]) * k;
      points.push_back({x, base_ - tall});
      const float d = size(adsr[1]) * k;
      for (int i = 1; i <= 10; i++) { const float t = float(i) / 10; points.push_back({x + d * t, hold - (hold - base_ + tall) * std::exp(-4 * t)}); }
      x += d + k * 0.6f;
      points.push_back({x, hold});
      const float r = size(adsr[3]) * k;
      for (int i = 1; i <= 10; i++) { const float t = float(i) / 10; points.push_back({x + r * t, base_ - (base_ - hold) * std::exp(-4 * t)}); }
      curve(points, {b.x, b.y, b.w, b.h - 7}, accent);
      return;
    }
    const Box in = b.in(4);
    brush->SetColor(rgb(0xffffff, 0.08f));
    for (double hz : {100.0, 1000.0, 10000.0}) { const float x = in.x + in.w * float(std::log(hz / 30) / std::log(18000.0 / 30)); rt->DrawLine({x, in.y}, {x, in.y + in.h}, brush.p, 1); }
    rt->DrawLine({in.x, in.y + in.h * 0.4f}, {in.x + in.w, in.y + in.h * 0.4f}, brush.p, 1);
    rt->PushAxisAlignedClip(in.rect(), D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
    for (int i = 0; i <= 90; i++) { engine.curve(card.title, 30 * std::pow(600.0, i / 90.0), g); points.push_back({in.x + in.w * float(i) / 90, in.y + in.h * float(clamp(0.4 - g / 45, -0.1, 1.05))}); }
    curve(points, in, accent);
    rt->PopAxisAlignedClip();
  }
  /** The last moments of the sound. Starts where the wave goes up, so that a held note stands still. */
  void wave(Box b, Color accent, float tall, float w) {
    constexpr uint32_t SHOW = 700, ALL = Engine::SCOPE;
    const uint32_t end = engine.scopeAt.load(std::memory_order_acquire);
    if (end < ALL || loudness < 0.002f) { brush->SetColor(fade(accent, 0.35f)); rt->DrawLine({b.x, b.y + b.h / 2}, {b.x + b.w, b.y + b.h / 2}, brush.p, 1.2f); return; }
    const auto at = [&](uint32_t i) { return engine.scope[i % ALL].load(std::memory_order_relaxed); };
    uint32_t from = end - SHOW - 600;
    for (uint32_t i = 0; i < 560; i++) if (at(from + i) < 0 && at(from + i + 1) >= 0) { from += i; break; }
    std::vector<D2D1_POINT_2F> points;
    const float up = std::min(6.0f, 0.9f / std::max(0.05f, loudness));
    for (uint32_t i = 0; i < SHOW; i += 3) points.push_back({b.x + b.w * float(i) / float(SHOW - 1), b.y + b.h / 2 - float(clamp(at(from + i) * up, -1, 1)) * b.h * 0.5f * tall});
    curve(points, b, fade(accent, 0.25f), w * 3.4f, 0);
    curve(points, b, accent, w, 0);
  }
  float loudness = 0;

  std::string label(const Param& p) const { const size_t dot = p.name.find("· "); return dot == std::string::npos ? p.name : p.name.substr(dot + 3); }

  void knob(const Item& it, Color accent) {
    const Param& p = engine.params[size_t(it.param)];
    const float n = float(p.toNorm(engine.at(it.param)));
    const bool hot = hover == it.param || turning == it.param, small = it.box.h < 60;
    const float r = std::min({it.box.w * 0.34f, (it.box.h - 18) * 0.44f, 20.0f}), cx = it.box.x + it.box.w / 2, cy = it.box.y + r + 5;
    constexpr float SWEEP = 2.36f;
    arc(cx, cy, r + 2.5f, -SWEEP, SWEEP, rgb(0xffffff, 0.14f), 3);
    const float angle = -SWEEP + 2 * SWEEP * n;
    // Settings with a middle start from it; the rest, from the left.
    const float rest = p.lo < 0 && p.hi > 0 && p.unit != "dB" ? -SWEEP + 2 * SWEEP * float(p.toNorm(0)) : -SWEEP;
    if (hot) arc(cx, cy, r + 2.5f, std::min(rest, angle), std::max(rest, angle), fade(accent, 0.3f), 7);
    arc(cx, cy, r + 2.5f, std::min(rest, angle), std::max(rest, angle), accent, 3);
    brush->SetColor(rgb(0x000000, 0.35f));
    rt->FillEllipse(D2D1::Ellipse({cx, cy + 1.5f}, r - 1, r - 1), brush.p);
    brush->SetColor(hot ? rgb(0x3a3450) : rgb(0x2a2540));
    rt->FillEllipse(D2D1::Ellipse({cx, cy}, r - 1.5f, r - 1.5f), brush.p);
    brush->SetColor(rgb(0xffffff, 0.2f));
    rt->DrawEllipse(D2D1::Ellipse({cx, cy}, r - 1.8f, r - 1.8f), brush.p, 1);
    brush->SetColor(INK);
    rt->DrawLine({cx + std::sin(angle) * r * 0.35f, cy - std::cos(angle) * r * 0.35f}, {cx + std::sin(angle) * (r - 4), cy - std::cos(angle) * (r - 4)}, brush.p, 2.2f, round.p);
    const Box under = {it.box.x - 4, cy + r + (small ? 0.5f : 3), it.box.w + 8, 15};
    text(hot ? p.text(engine.at(it.param)) : label(p), under, 0, hot ? INK : SOFT, 1);
  }
  void choice(const Item& it, Color accent) {
    const Param& p = engine.params[size_t(it.param)];
    const bool hot = hover == it.param || open.param == it.param;
    const Box b = {it.box.x + 3, it.box.y + it.box.h / 2 - 4, it.box.w - 6, 26};
    text(label(p), {b.x, b.y - 18, b.w, 15}, 0, SOFT);
    fill(b, 7, rgb(0x05040c, 0.5f));
    line(b, 7, hot ? accent : rgb(0xffffff, 0.18f));
    text(p.options[size_t(clamp(engine.at(it.param), 0, p.steps()))], {b.x + 8, b.y, b.w - 24, b.h}, 1, INK);
    chevron(b.x + b.w - 13, b.y + 13, SOFT);
  }
  void chevron(float x, float y, Color c, float dx = 0, float dy = 1) {
    brush->SetColor(c);
    const D2D1_POINT_2F tip = {x + dx * 2.5f, y + dy * 2.5f}, a = {x - dx * 2.5f - dy * 4, y - dy * 2.5f - dx * 4}, b = {x - dx * 2.5f + dy * 4, y - dy * 2.5f + dx * 4};
    rt->DrawLine(a, tip, brush.p, 1.6f, round.p);
    rt->DrawLine(b, tip, brush.p, 1.6f, round.p);
  }

  const Preset* preset() const { const int i = engine.preset.load(); return i >= 0 && i < int(engine.presets.size()) ? &engine.presets[size_t(i)] : nullptr; }

  void paintTop(Color accent) {
    glass({12, 7, WIDE - 24, 52});
    text(L"KC ✦ LT", {26, 7, 70, 50}, 0, DIM);
    text(std::string(pluginName()), {84, 7, 220, 50}, 3, INK);
    fill({430, 15, 328, 32}, 9, rgb(0x05040c, 0.45f));
    if (const Preset* p = preset()) { text(p->name, {444, 15, 200, 32}, 2, INK); text(p->cat, {620, 15, 126, 32}, 1, SOFT, 2); }
    for (const Button& b : buttons) if (b.id == PREVIOUS || b.id == NEXT || b.id == SIZE || b.id == DICE) {
      const bool hot = hoverButton == b.id;
      fill(b.box, 9, rgb(0xffffff, hot ? 0.18f : 0.07f));
      if (b.id == SIZE) text(L"Aa", b.box, 1, INK, 1); else if (b.id == DICE) text(L"Azar", b.box, 1, INK, 1); else chevron(b.box.x + 17, b.box.y + 17, INK, b.id == NEXT ? 1.0f : -1.0f, 0);
    }
    const std::string s = engine.status();
    if (!s.empty()) text(s, {862, 15, 100, 32}, 1, s.compare(0, 8, "Cargando") ? SOFT : accent, 1);
    for (int ch = 0; ch < 2; ch++) {
      const Box m = {1026, 26 + float(ch) * 9, 94, 5};
      fill(m, 2.5f, rgb(0xffffff, 0.12f));
      const float db_ = level[ch] > 0.0001f ? 20 * std::log10(level[ch]) : -80, n = float(clamp((db_ + 48) / 48, 0, 1));
      if (n > 0.02f) fill({m.x, m.y, m.w * n, m.h}, 2.5f, db_ > -0.8f ? rgb(0xff5d6c) : db_ > -6 ? rgb(0xffcf4d) : accent);
    }
  }

  void paintBrowser(Color accent) {
    glass({12, 68, 250, keys.y - 12 - 68});
    const Box s = finder();
    fill(s, 8, rgb(0x05040c, 0.5f));
    line(s, 8, typing ? accent : rgb(0xffffff, 0.16f));
    text(search.empty() && !typing ? L"Buscar un sonido" : search + (typing ? L"|" : L""), {s.x + 10, s.y, s.w - 20, s.h}, 1, search.empty() && !typing ? DIM : INK);
    for (const Button& b : buttons) if (b.id == STARS || b.id == STYLE) {
      const bool on = b.id == STARS ? starred : !style.empty(), hot = hoverButton == b.id;
      fill(b.box, b.id == STARS ? 12.0f : 8.0f, on ? fade(accent, 0.9f) : rgb(0xffffff, hot ? 0.18f : 0.08f));
      const Color ink = on ? rgb(0x0c0a18) : SOFT;
      if (b.id == STARS) text(L"★", b.box, 1, ink, 1);
      else { text(style.empty() ? "Estilo" : style, {b.box.x + 8, b.box.y, b.box.w - 22, b.box.h}, 1, ink); chevron(b.box.x + b.box.w - 11, b.box.y + 14, ink); }
    }
    for (const Button& b : buttons) if (b.id >= FAMILY && b.id < PAGE) {
      const std::string name = b.id == FAMILY ? "Todos" : families[size_t(b.id - FAMILY - 1)];
      const bool on = search.empty() && (b.id == FAMILY ? family.empty() : family == name);
      fill(b.box, 12, on ? fade(accent, 0.9f) : rgb(0xffffff, hoverButton == b.id ? 0.18f : 0.08f));
      text(name, b.box, 1, on ? rgb(0x0c0a18) : SOFT, 1);
    }
    rt->PushAxisAlignedClip(list.rect(), D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
    const int now = engine.preset.load();
    for (size_t i = 0; i < shown.size(); i++) {
      const Box row = {list.x + 8, list.y + float(i) * 30 - scroll, list.w - 20, 28};
      if (row.y + 30 < list.y || row.y > list.y + list.h) continue;
      const Preset& p = engine.presets[size_t(shown[i])];
      if (shown[i] == now) { fill(row, 7, fade(accent, 0.26f)); fill({row.x, row.y + 6, 3, 16}, 1.5f, accent); }
      else if (hoverRow == int(i) && list.has(mx, my)) fill(row, 7, rgb(0xffffff, 0.09f));
      text(p.name, {row.x + 12, row.y, row.w - 38, row.h}, 2, shown[i] == now ? INK : fade(INK, 0.86f));
      if (const bool own = star(p.id); own || (hoverRow == int(i) && list.has(mx, my))) text(own ? L"★" : L"☆", {row.x + row.w - 26, row.y, 22, row.h}, 2, own ? accent : SOFT, 1);
    }
    if (shown.empty()) text(L"Ningún sonido se llama así", {list.x + 14, list.y + 8, list.w - 28, 24}, 1, DIM);
    rt->PopAxisAlignedClip();
    const float all = float(shown.size()) * 30;
    if (all > list.h) fill({list.x + list.w - 9, list.y + (list.h - thumb(all, list.h)) * scroll / (all - list.h), 4, thumb(all, list.h)}, 2, rgb(0xffffff, 0.26f));
  }
  Box finder() const { return {22, 76, styles.empty() ? 230.0f : 144.0f, 28}; }
  static float thumb(float all, float room) { return std::max(28.0f, room * room / all); }

  Box photo; // where the whole picture of the kit would be, for the blows
  void paintStage(const Look& l, Color accent) {
    rounded(stage, 14, [&] {
      photo = cover(picture(l.picture), stage, drums ? 0.42f : 0.5f);
      if (!drums) { // darker on the left, for the words
        const D2D1_GRADIENT_STOP stops[3] = {{0, rgb(0x080612, 0.92f)}, {0.62f, rgb(0x080612, 0.74f)}, {1, rgb(0x080612, 0.06f)}};
        Com<ID2D1GradientStopCollection> list_;
        Com<ID2D1LinearGradientBrush> shade;
        rt->CreateGradientStopCollection(stops, 3, list_.in());
        rt->CreateLinearGradientBrush(D2D1::LinearGradientBrushProperties({stage.x, 0}, {stage.x + stage.w * 0.8f, 0}), list_.p, shade.in());
        rt->FillRectangle(stage.rect(), shade.p);
        return;
      }
      for (const Spot& s : spots) {
        if (s.picture != l.picture) continue;
        const float g = glow[s.key & 127];
        const bool hot = hoverKey == s.key && stage.has(mx, my);
        if (g < 0.02f && !hot) continue;
        const D2D1_POINT_2F c = {photo.x + s.cx * photo.w, photo.y + s.cy * photo.h};
        rt->SetTransform(D2D1::Matrix3x2F::Rotation(s.turn * 180 / float(PI), c) * base);
        const D2D1_ELLIPSE e = D2D1::Ellipse(c, s.rx * photo.w, s.ry * photo.h);
        if (g > 0.02f) { brush->SetColor(fade(accent, 0.42f * g)); rt->FillEllipse(e, brush.p); brush->SetColor(fade(rgb(0xffffff), 0.9f * g)); rt->DrawEllipse(e, brush.p, 1 + 2.5f * g); }
        else { brush->SetColor(fade(accent, 0.75f)); rt->DrawEllipse(e, brush.p, 1.6f); }
        rt->SetTransform(base);
      }
    });
    line(stage, 14, rgb(0xffffff, 0.16f));
    if (drums) {
      const std::string name = hoverKey >= 0 && stage.has(mx, my) ? engine.keyName(hoverKey) : "";
      if (!name.empty()) { const float w = measure(name, 2) + 24; const Box tag = {stage.x + 14, stage.y + 14, w, 28}; fill(tag, 9, rgb(0x05040c, 0.72f)); text(name, tag, 2, INK, 1); }
      return;
    }
    if (!effect) wave({stage.x + stage.w * 0.56f, stage.y + 26, stage.w * 0.4f, 84}, accent, 0.95f, 1.6f);
    if (const Preset* p = preset()) {
      text(p->name, {stage.x + 26, stage.y + 34, 640, 48}, 5, INK);
      text(sampler ? p->tags : (effect ? engine.extra() : motorName()) + (p->tags.empty() ? "" : "  ·  " + p->tags), {stage.x + 28, stage.y + 80, 640, 24}, 2, accent);
      if (motor >= 0 || effect) text(l.text, {stage.x + 28, stage.y + 106, 660, 22}, 1, SOFT);
      if (sampler) text(L"Con más de una forma de tocar, «Toque» elige cuál suena.", {stage.x + 28, stage.y + 106, 640, 22}, 1, SOFT);
    }
  }

  void paintDrummer(Color accent) {
    const Param& p = engine.params[size_t(groove)];
    const int now = int(engine.at(groove));
    for (const Button& b : buttons) if (b.id == BEATS) {
      fill(b.box, 7, rgb(0xffffff, hoverButton == BEATS ? 0.18f : 0.08f));
      text(beatFamily.empty() ? "Todos los ritmos" : beatFamily, {b.box.x + 9, b.box.y, b.box.w - 26, b.box.h}, 0, SOFT);
      chevron(b.box.x + b.box.w - 12, b.box.y + 11, SOFT);
    }
    rt->PushAxisAlignedClip(beatList.rect(), D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
    for (size_t k = 0; k < beats.size(); k++) {
      const int i = beats[k];
      const Box row = {beatList.x, beatList.y + float(k) * 26 - beatScroll, beatList.w - 10, 25};
      if (row.y + 26 < beatList.y || row.y > beatList.y + beatList.h) continue;
      if (i == now) fill(row, 7, fade(accent, 0.26f));
      else if (row.has(mx, my) && beatList.has(mx, my)) fill(row, 7, rgb(0xffffff, 0.09f));
      const auto h = split(engine.hint(groove, i), '|');
      text(p.options[size_t(i)], {row.x + 10, row.y, 150, row.h}, 1, INK);
      if (h.size() == 2) { text(h[0], {row.x + 150, row.y, row.w - 206, row.h}, 0, DIM, 2); text(h[1], {row.x + row.w - 52, row.y, 46, row.h}, 0, SOFT, 2); }
    }
    rt->PopAxisAlignedClip();
    const float all = float(beats.size()) * 26;
    if (all > beatList.h) fill({beatList.x + beatList.w - 5, beatList.y + (beatList.h - thumb(all, beatList.h)) * beatScroll / std::max(1.0f, all - beatList.h), 4, thumb(all, beatList.h)}, 2, rgb(0xffffff, 0.26f));
    for (const Button& b : buttons) if (b.id == DRAG) {
      fill(b.box, 11, fade(accent, hoverButton == DRAG ? 0.34f : 0.2f));
      line(b.box, 11, fade(accent, 0.8f));
      text(L"Arrástrame a una pista: soy MIDI", {b.box.x, b.box.y + 6, b.box.w, 16}, 0, INK, 1);
      // The rhythm itself, two bars, cymbals above and feet below.
      const Box g = {b.box.x + 12, b.box.y + 28, b.box.w - 24, b.box.h - 38};
      double length = 0;
      const auto hits_ = engine.beats(length);
      const double bars = std::min(8.0, length);
      brush->SetColor(rgb(0xffffff, 0.12f));
      for (int q = 0; q <= int(bars); q++) { const float x = g.x + g.w * float(q / bars); rt->DrawLine({x, g.y}, {x, g.y + g.h}, brush.p, q % 4 ? 0.5f : 1.0f); }
      for (const Beat& h : hits_) if (h.at < bars) {
        const float line_ = h.key == 35 || h.key == 36 ? 4.0f : h.key == 38 || h.key == 40 || h.key == 37 || h.key == 39 ? 3.0f : h.key == 42 || h.key == 46 || h.key == 44 ? 1.0f : h.key == 41 || h.key == 43 || h.key == 45 || h.key == 47 || h.key == 48 || h.key == 50 ? 2.0f : h.key == 49 || h.key == 57 || h.key == 51 || h.key == 53 ? 0.0f : 2.5f;
        fill({g.x + g.w * float(h.at / bars), g.y + line_ * (g.h - 7) / 4, 3.4f, 7}, 1.5f, fade(line_ < 1.5f ? INK : accent, float(0.35 + 0.65 * h.vel)));
      }
      if (engine.transport.playing && engine.at(engine.find("tocar")) > 0) { const float x = g.x + g.w * float(std::fmod(std::max(0.0, engine.transport.ppq), bars) / bars); brush->SetColor(INK); rt->DrawLine({x, g.y - 3}, {x, g.y + g.h + 3}, brush.p, 1.6f); }
    }
  }

  static constexpr int FIRST = 21, LAST = 108;
  int low() const { return drums ? 24 : FIRST; }
  int high() const { return drums ? 84 : LAST; }
  static bool black(int k) { const int n = k % 12; return n == 1 || n == 3 || n == 6 || n == 8 || n == 10; }
  /** Place of a key on the keyboard of the bottom. */
  Box keyBox(int k) const {
    int whites = 0, before = 0;
    for (int i = low(); i <= high(); i++) if (!black(i)) { whites++; if (i < k) before++; }
    const float w = keys.w / float(whites), x = keys.x + w * float(before);
    return black(k) ? Box{x - w * 0.31f, keys.y, w * 0.62f, keys.h * 0.6f} : Box{x, keys.y, w, keys.h};
  }
  int keyAt(float x, float y) const {
    if (effect || !keys.has(x, y)) return -1;
    for (int k = low(); k <= high(); k++) if (black(k) && keyBox(k).has(x, y)) return k;
    for (int k = low(); k <= high(); k++) if (!black(k) && keyBox(k).has(x, y)) return k;
    return -1;
  }
  void paintKeys(Color accent) {
    if (effect) { glass(keys); wave(keys.in(8), accent, 0.95f, 1.6f); return; }
    for (int pass = 0; pass < 2; pass++) for (int k = low(); k <= high(); k++) {
      if (black(k) != (pass == 1)) continue;
      const Box b = keyBox(k).in(pass ? 0 : 0.6f);
      const float lit = std::max(engine.held[k].load() && !drums ? 1.0f : 0.0f, glow[k] * 0.9f);
      const bool dead = drums && engine.keyName(k).empty();
      Color c = pass ? rgb(0x17131f) : dead ? rgb(0x8d889c) : rgb(0xe9e4f2);
      if (hoverKey == k && keys.has(mx, my) && !dead) c = blend(c, accent, 0.25f);
      fill(b, 3, blend(c, accent, lit));
      if (!pass && k % 12 == 0) text("C" + std::to_string(k / 12 - 1), {b.x, b.y + b.h - 16, b.w, 14}, 0, rgb(0x4a4458), 1);
    }
    if (drums && hoverKey >= 0 && keys.has(mx, my)) {
      const std::string name = engine.keyName(hoverKey);
      if (!name.empty()) { const Box k = keyBox(hoverKey); const float w = measure(name, 1) + 20; const Box tag = {float(clamp(k.x + k.w / 2 - w / 2, 12, WIDE - 12 - w)), keys.y - 28, w, 24}; fill(tag, 8, rgb(0x05040c, 0.92f)); line(tag, 8, fade(accent, 0.7f)); text(name, tag, 1, INK, 1); }
    }
  }

  void paintOpen(Color accent) {
    if (!open.pick) return;
    fill({open.box.x - 1, open.box.y + 4, open.box.w + 2, open.box.h}, 11, rgb(0x000000, 0.4f));
    fill(open.box, 10, rgb(0x15121f, 0.98f));
    line(open.box, 10, fade(accent, 0.7f));
    rt->PushAxisAlignedClip(open.box.in(4).rect(), D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
    for (size_t i = 0; i < open.names.size(); i++) {
      const Box row = {open.box.x + 4, open.box.y + 4 + float(i) * 26 - open.scroll, open.box.w - 8, 26};
      if (int(i) == open.now) fill(row, 7, fade(accent, 0.3f));
      else if (row.has(mx, my)) fill(row, 7, rgb(0xffffff, 0.1f));
      text(open.names[i], {row.x + 10, row.y, row.w - 14, row.h}, 1, INK);
    }
    rt->PopAxisAlignedClip();
  }
  void show(Box from, std::vector<std::string> names, int now, int param, std::function<void(int)> pick_) {
    const float all = float(names.size()) * 26 + 8, h = std::min(all, 340.0f), w = std::max(from.w, 160.0f);
    float top = from.y + from.h;
    if (top + h > HIGH - 8) top = std::max(8.0f, from.y - h + 12);
    open.box = {std::min(from.x, WIDE - w - 12), top, w, h};
    open.scroll = std::max(0.0f, std::min(float(now) * 26 - h / 2, all - h));
    open.names = std::move(names);
    open.now = now;
    open.param = param;
    open.pick = std::move(pick_);
  }

  D2D1::Matrix3x2F base = D2D1::Matrix3x2F::Identity();
  void paint() {
    PAINTSTRUCT ps;
    BeginPaint(hwnd, &ps);
    RECT rc;
    GetClientRect(hwnd, &rc);
    if (!rt) {
      if (FAILED(d2d->CreateHwndRenderTarget(D2D1::RenderTargetProperties(D2D1_RENDER_TARGET_TYPE_DEFAULT, D2D1::PixelFormat(DXGI_FORMAT_UNKNOWN, D2D1_ALPHA_MODE_UNKNOWN), 96, 96), D2D1::HwndRenderTargetProperties(hwnd, D2D1::SizeU(UINT32(rc.right), UINT32(rc.bottom))), rt.in()))) { EndPaint(hwnd, &ps); return; }
      rt->CreateSolidColorBrush(INK, brush.in());
      rt->SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);
    }
    const Look l = look();
    const Color accent = l.color;
    rt->BeginDraw();
    base = D2D1::Matrix3x2F::Scale(float(rc.right) / WIDE, float(rc.bottom) / HIGH);
    rt->SetTransform(base);
    rt->Clear(rgb(0x0b0914));
    cover(picture(l.picture + "-b"), {0, 0, WIDE, HIGH}, 0.5f, 0.85f);
    fill({0, 0, WIDE, HIGH}, 0, rgb(0x080612, 0.5f));
    paintTop(accent);
    paintBrowser(accent);
    paintStage(l, accent);
    for (const Card& c : cards) { glass(c.box); text(c.title, {c.box.x + 11, c.box.y + 4, c.box.w - 20, 18}, 1, accent); graph(c, accent); }
    if (drums) paintDrummer(accent);
    for (const Button& b : buttons) if (b.id >= PAGE) {
      const bool on = b.id - PAGE == page;
      fill(b.box, 9, on ? fade(accent, 0.92f) : rgb(0xffffff, hoverButton == b.id ? 0.18f : 0.09f));
      text(PAGES[b.id - PAGE], b.box, 2, on ? rgb(0x0c0a18) : INK, 1);
    }
    for (const Item& i : items) if (i.kind == Item::KNOB) knob(i, accent); else choice(i, accent);
    paintKeys(accent);
    paintOpen(accent);
    if (rt->EndDraw() == HRESULT(D2DERR_RECREATE_TARGET)) { pictures.clear(); brush.drop(); rt.drop(); dirty = true; }
    EndPaint(hwnd, &ps);
  }

  // ---------- life ----------

  void tick() {
    bool now = dirty;
    if (seen.size() != engine.params.size()) seen.assign(engine.params.size(), -1e9);
    for (size_t i = 0; i < seen.size(); i++) if (const double v = engine.at(int(i)); v != seen[i]) { seen[i] = v; now = true; }
    if (const int p = engine.preset.load(); p != seenPreset) { seenPreset = p; now = true; }
    if (motor >= 0 && int(engine.at(motor)) != seenMotor) { seenMotor = int(engine.at(motor)); layout(); now = true; }
    if (std::string s = engine.status(); s != seenStatus) { seenStatus = std::move(s); now = true; }
    if (std::string s = engine.extra(); s != seenExtra) { seenExtra = std::move(s); now = true; }
    for (int k = 0; k < 128; k++) {
      const uint32_t n = engine.hits[k].load(std::memory_order_relaxed);
      if (n != blows[k]) { blows[k] = n; glow[k] = 1; now = true; }
      else if (glow[k] > 0) { glow[k] = still ? glow[k] - 0.1f : glow[k] * 0.86f; if (glow[k] < 0.02f) glow[k] = 0; now = true; }
    }
    if (!drums) for (int k = 0; k < 128; k++) { static thread_local bool was[128]; const bool h = engine.held[k].load(std::memory_order_relaxed); if (h != was[k]) { was[k] = h; now = true; } }
    for (int ch = 0; ch < 2; ch++) {
      const float p = engine.peak[ch].exchange(0, std::memory_order_relaxed), was = level[ch];
      level[ch] = std::max(p, was * 0.9f);
      if (level[ch] < 0.0005f) level[ch] = 0;
      if (std::fabs(level[ch] - was) > 0.0008f) now = true;
    }
    loudness = std::max(std::max(level[0], level[1]), loudness * 0.95f);
    if (loudness < 0.0005f) loudness = 0;
    if (loudness > 0.002f && !still) now = true;
    if (drums && engine.transport.playing && engine.at(engine.find("tocar")) > 0) now = true;
    if (now) { dirty = false; InvalidateRect(hwnd, nullptr, FALSE); }
  }

  const Item* itemAt(float x, float y) const { for (const Item& i : items) if (i.box.has(x, y)) return &i; return nullptr; }
  void show(int param, double n) { host.change(param, clamp(n, 0, 1)); dirty = true; }
  void once(int param, double n) { host.begin(param); show(param, n); host.finish(param); }
  void pick(int i) { if (i >= 0 && i < int(engine.presets.size())) { host.preset(i); layout(); reveal(); dirty = true; } }
  void reveal() { // keep the sound that plays in sight
    for (size_t i = 0; i < shown.size(); i++) if (shown[i] == engine.preset.load()) {
      const float y = float(i) * 30;
      if (y < scroll) scroll = y;
      if (y + 30 > scroll + list.h) scroll = y + 30 - list.h;
    }
  }
  void walk(int d) {
    if (shown.empty()) return;
    int at = -1;
    for (size_t i = 0; i < shown.size(); i++) if (shown[i] == engine.preset.load()) at = int(i);
    pick(shown[size_t((at + d + int(shown.size())) % int(shown.size()))]);
  }
  void tap(int key, float vel) { if (key >= 0) engine.taps.push({key, vel}); }
  int spotAt(float x, float y) const {
    if (!drums || !stage.has(x, y)) return -1;
    const std::string name = look().picture;
    int best = -1;
    float size = 1e9;
    for (const Spot& s : spots) {
      if (s.picture != name) continue;
      const float dx = x - (photo.x + s.cx * photo.w), dy = y - (photo.y + s.cy * photo.h), c = std::cos(-s.turn), n = std::sin(-s.turn), rx = s.rx * photo.w + 4, ry = std::max(9.0f, s.ry * photo.h + 4);
      const float u = (dx * c - dy * n) / rx, v = (dx * n + dy * c) / ry;
      if (u * u + v * v < 1 && rx * ry < size) { size = rx * ry; best = s.key; }
    }
    return best;
  }

  void down(float x, float y, bool twice) {
    SetFocus(hwnd);
    if (open.pick) {
      const auto pick_ = std::move(open.pick);
      open.pick = nullptr;
      open.param = -1;
      dirty = true;
      if (open.box.has(x, y)) { const int i = int((y - open.box.y - 4 + open.scroll) / 26); if (i >= 0 && i < int(open.names.size())) pick_(i); }
      return;
    }
    typing = finder().has(x, y);
    dirty = true;
    for (const Button& b : buttons) if (b.box.has(x, y)) return press(b);
    if (list.has(x, y)) { const int i = int((y - list.y + scroll) / 30); if (i >= 0 && i < int(shown.size())) { if (x > list.x + list.w - 40 && x < list.x + list.w - 12) { mark(engine.presets[size_t(shown[size_t(i)])].id); if (starred) filter(); } else pick(shown[size_t(i)]); } return; }
    if (drums && beatList.has(x, y)) { const int i = int((y - beatList.y + beatScroll) / 26); if (i >= 0 && i < int(beats.size())) once(groove, engine.params[size_t(groove)].toNorm(beats[size_t(i)])); return; }
    if (const Item* it = itemAt(x, y)) {
      const Param& p = engine.params[size_t(it->param)];
      if (it->kind == Item::CHOICE) {
        const int param = it->param;
        show(it->box, p.options, int(engine.at(param)), param, [this, param](int i) { once(param, engine.params[size_t(param)].toNorm(i)); });
        return;
      }
      if (twice || (GetKeyState(VK_CONTROL) & 0x8000)) return once(it->param, p.toNorm(p.def));
      turning = it->param;
      startY = y;
      startNorm = p.toNorm(engine.at(it->param));
      host.begin(turning);
      SetCapture(hwnd);
      return;
    }
    int key = keyAt(x, y);
    float vel = 0.9f;
    if (key >= 0) { const Box b = keyBox(key); vel = float(clamp(0.3 + 0.75 * (y - b.y) / b.h, 0.2, 1)); } else key = spotAt(x, y);
    if (key >= 0) { pressed = key; tap(key, vel); SetCapture(hwnd); }
  }
  void press(const Button& b) {
    if (b.id == PREVIOUS) walk(-1);
    else if (b.id == NEXT) walk(1);
    else if (b.id == DICE) { if (shown.size() > 1) { int i = 0; do i = shown[size_t(rand()) % shown.size()]; while (i == engine.preset.load()); pick(i); } }
    else if (b.id == STARS) { starred = !starred; filter(); reveal(); }
    else if (b.id == STYLE || b.id == BEATS) {
      const bool beat = b.id == BEATS;
      std::vector<std::string> names = beat ? beatFamilies : styles;
      const std::string& now = beat ? beatFamily : style;
      const auto it = std::find(names.begin(), names.end(), now);
      const int at = it == names.end() ? 0 : int(it - names.begin()) + 1;
      names.insert(names.begin(), beat ? "Todos los ritmos" : "Todos los estilos");
      show(b.box, names, at, -1, [this, beat](int i) { if (beat) { beatFamily = i ? beatFamilies[size_t(i - 1)] : ""; sift(); } else { style = i ? styles[size_t(i - 1)] : ""; filter(); reveal(); } });
    }
    else if (b.id == SIZE) {
      static constexpr double STEPS[] = {0.8, 1, 1.25, 1.5, 1.75};
      double next = STEPS[0];
      for (double s : STEPS) if (s > host.scale() + 0.01) { next = s; break; }
      if (resize) resize(next);
    } else if (b.id == DRAG) { dragging = true; startX = mx; startY = my; SetCapture(hwnd); }
    else if (b.id >= PAGE) { page = b.id - PAGE; layout(); }
    else if (b.id >= FAMILY) { family = b.id == FAMILY ? "" : families[size_t(b.id - FAMILY - 1)]; search.clear(); filter(); reveal(); }
  }
  void move(float x, float y) {
    mx = x;
    my = y;
    if (turning >= 0) {
      const double n = clamp(startNorm + (startY - y) / (GetKeyState(VK_SHIFT) & 0x8000 ? 900.0 : 190.0), 0, 1);
      startNorm = n;
      startY = y;
      show(turning, n);
      return;
    }
    if (dragging && std::hypot(x - startX, y - startY) > 5) { dragging = false; ReleaseCapture(); dragOut(); return; }
    if (pressed >= 0) { const int k = keyAt(x, y); if (k >= 0 && k != pressed) { tap(pressed, 0); pressed = k; tap(k, 0.8f); } }
    const Item* it = open.pick ? nullptr : itemAt(x, y);
    hover = it ? it->param : -1;
    hoverKey = keyAt(x, y);
    if (hoverKey < 0 && !it) hoverKey = spotAt(x, y);
    hoverRow = list.has(x, y) ? int((y - list.y + scroll) / 30) : -1;
    hoverButton = 0;
    for (const Button& b : buttons) if (b.box.has(x, y)) hoverButton = b.id;
    dirty = true;
    TRACKMOUSEEVENT t = {sizeof t, TME_LEAVE, hwnd, 0};
    TrackMouseEvent(&t);
  }
  void up() {
    if (turning >= 0) { host.finish(turning); turning = -1; }
    if (pressed >= 0) { tap(pressed, 0); pressed = -1; }
    dragging = false;
    if (GetCapture() == hwnd) ReleaseCapture();
    dirty = true;
  }
  void wheel(float x, float y, float notches) {
    dirty = true;
    const auto roll = [&](float& s, float all, float room) { s = float(clamp(s - notches * 78, 0, std::max(0.0f, all - room))); };
    if (open.pick) return roll(open.scroll, float(open.names.size()) * 26 + 8, open.box.h);
    if (list.has(x, y)) return roll(scroll, float(shown.size()) * 30, list.h);
    if (drums && beatList.has(x, y)) return roll(beatScroll, float(beats.size()) * 26, beatList.h);
    if (const Item* it = itemAt(x, y)) {
      const Param& p = engine.params[size_t(it->param)];
      const double n = p.toNorm(engine.at(it->param));
      once(it->param, p.options.empty() ? n + notches * (GetKeyState(VK_SHIFT) & 0x8000 ? 0.005 : 0.025) : p.toNorm(clamp(engine.at(it->param) - (notches > 0 ? 1 : -1), 0, p.steps())));
    }
  }
  void type(wchar_t c) {
    if (!typing) return;
    if (c == 8) { if (!search.empty()) search.pop_back(); }
    else if (c == 27) { search.clear(); typing = false; }
    else if (c == 13) { typing = false; if (!shown.empty()) pick(shown[0]); dirty = true; return; }
    else if (c >= 32 && search.size() < 40) search += c;
    filter();
  }

  // ---------- the rhythm as a file ----------

  std::vector<uint8_t> midi() const {
    double length = 0;
    struct Bit { int at; uint8_t a, b, c; };
    std::vector<Bit> bits;
    for (const Beat& x : engine.beats(length)) { const int t = int(std::lround(x.at * 480)); bits.push_back({t, 0x99, uint8_t(x.key), uint8_t(clamp(x.vel * 127, 1, 127))}); bits.push_back({t + 50, 0x89, uint8_t(x.key), 0}); }
    std::stable_sort(bits.begin(), bits.end(), [](auto& a, auto& b) { return a.at != b.at ? a.at < b.at : a.a < b.a; });
    std::vector<uint8_t> track;
    const auto delta = [&](uint32_t v) { uint8_t s[4]; int n = 0; do { s[n++] = uint8_t(v & 127); v >>= 7; } while (v && n < 4); while (n--) track.push_back(uint8_t(s[n] | (n ? 128 : 0))); };
    const uint32_t us = uint32_t(60e6 / std::max(20.0, engine.transport.bpm));
    for (uint8_t b : {0, 0xff, 0x51, 3}) track.push_back(b);
    for (int s : {16, 8, 0}) track.push_back(uint8_t(us >> s));
    int now = 0;
    for (const Bit& b : bits) { delta(uint32_t(std::max(0, b.at - now))); now = std::max(now, b.at); track.insert(track.end(), {b.a, b.b, b.c}); }
    delta(uint32_t(std::max(0, int(length * 480) - now)));
    track.insert(track.end(), {0xff, 0x2f, 0});
    std::vector<uint8_t> out = {'M', 'T', 'h', 'd', 0, 0, 0, 6, 0, 0, 0, 1, 480 >> 8, 480 & 255, 'M', 'T', 'r', 'k'};
    for (int s : {24, 16, 8, 0}) out.push_back(uint8_t(track.size() >> s));
    out.insert(out.end(), track.begin(), track.end());
    return out;
  }
  void dragOut() {
    const Param& p = engine.params[size_t(groove)];
    wchar_t folder[MAX_PATH];
    if (!GetTempPathW(MAX_PATH, folder)) return;
    std::wstring name = L"Nova " + wide(p.options[size_t(engine.at(groove))]) + L".mid";
    for (wchar_t& c : name) if (wcschr(L"\\/:*?\"<>|", c)) c = L'-';
    const std::wstring path = std::wstring(folder) + name;
    HANDLE f = CreateFileW(path.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    const auto bytes = midi();
    DWORD n = 0;
    WriteFile(f, bytes.data(), DWORD(bytes.size()), &n, nullptr);
    CloseHandle(f);
    PIDLIST_ABSOLUTE id = ILCreateFromPathW(path.c_str());
    if (!id) return;
    Com<IShellFolder> parent;
    PCUITEMID_CHILD child = nullptr;
    if (SUCCEEDED(SHBindToParent(id, IID_PPV_ARGS(parent.in()), &child))) {
      Com<IDataObject> data;
      if (SUCCEEDED(parent->GetUIObjectOf(hwnd, 1, &child, IID_IDataObject, nullptr, reinterpret_cast<void**>(data.in())))) { DWORD effect = 0; SHDoDragDrop(hwnd, data.p, nullptr, DROPEFFECT_COPY, &effect); }
    }
    ILFree(id);
  }

  static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_NCCREATE) SetWindowLongPtrW(h, GWLP_USERDATA, LONG_PTR(reinterpret_cast<CREATESTRUCTW*>(l)->lpCreateParams));
    Window* self_ = reinterpret_cast<Window*>(GetWindowLongPtrW(h, GWLP_USERDATA));
    if (!self_) return DefWindowProcW(h, m, w, l);
    if (!self_->hwnd) self_->hwnd = h;
    RECT rc;
    GetClientRect(h, &rc);
    const float kx = WIDE / float(std::max(1L, rc.right)), ky = HIGH / float(std::max(1L, rc.bottom)), x = float(GET_X_LPARAM(l)) * kx, y = float(GET_Y_LPARAM(l)) * ky;
    switch (m) {
      case WM_PAINT: self_->paint(); return 0;
      case WM_PRINTCLIENT: self_->paint(); return 0;
      case WM_ERASEBKGND: return 1;
      case WM_TIMER: self_->tick(); return 0;
      case WM_SIZE: if (self_->rt) self_->rt->Resize(D2D1::SizeU(LOWORD(l), HIWORD(l))); self_->dirty = true; return 0;
      case WM_LBUTTONDOWN: self_->mx = x; self_->my = y; self_->down(x, y, false); return 0;
      case WM_LBUTTONDBLCLK: self_->mx = x; self_->my = y; self_->down(x, y, true); return 0;
      case WM_MOUSEMOVE: self_->move(x, y); return 0;
      case WM_LBUTTONUP: self_->up(); return 0;
      case WM_CAPTURECHANGED: if (HWND(l) != h) { if (self_->turning >= 0) { self_->host.finish(self_->turning); self_->turning = -1; } } return 0;
      case WM_MOUSELEAVE: self_->mx = self_->my = -1; self_->hover = self_->hoverKey = self_->hoverRow = -1; self_->hoverButton = 0; self_->dirty = true; return 0;
      case WM_MOUSEWHEEL: { POINT p = {GET_X_LPARAM(l), GET_Y_LPARAM(l)}; ScreenToClient(h, &p); self_->wheel(float(p.x) * kx, float(p.y) * ky, float(GET_WHEEL_DELTA_WPARAM(w)) / WHEEL_DELTA); return 0; }
      case WM_CHAR: self_->type(wchar_t(w)); return 0;
      case WM_KEYDOWN: if (!self_->typing && (w == VK_UP || w == VK_DOWN)) { self_->walk(w == VK_UP ? -1 : 1); return 0; } break;
      case WM_KILLFOCUS: self_->typing = false; self_->dirty = true; return 0;
      case WM_GETDLGCODE: return self_->typing ? DLGC_WANTALLKEYS : DLGC_WANTARROWS;
      case WM_NCDESTROY: SetWindowLongPtrW(h, GWLP_USERDATA, 0); self_->hwnd = nullptr; break;
      default: break;
    }
    return DefWindowProcW(h, m, w, l);
  }
};

namespace {

using namespace Steinberg;

/** What the host asks of the window: where it goes, how big it is and how dense the screen is. */
class View final : public CPluginView, public IPlugViewContentScaleSupport {
  Engine& engine;
  Host& host;
  FUnknown* owner;
  std::unique_ptr<Window> window;
  double dense = 1;

  ViewRect wanted(double zoom) const { return ViewRect(0, 0, int32(std::lround(WIDE * zoom * dense)), int32(std::lround(HIGH * zoom * dense))); }

 public:
  View(Engine& e, Host& h, Vst::IEditController* c) : engine(e), host(h), owner(c) {
    owner->addRef();
    // Until the host says how dense its screen is, the one of the system is a good guess.
    dense = clamp(GetDpiForSystem() / 96.0, 1, 3);
    // And the window has to fit in the screen.
    const double room = std::min(GetSystemMetrics(SM_CXSCREEN) * 0.94 / (WIDE * dense), GetSystemMetrics(SM_CYSCREEN) * 0.84 / (HIGH * dense));
    if (host.scale() > room) host.scale(std::max(0.6, room));
    rect = wanted(host.scale());
  }
  ~View() override { window.reset(); owner->release(); }

  tresult PLUGIN_API isPlatformTypeSupported(FIDString type) override { return type && !strcmp(type, kPlatformTypeHWND) ? kResultTrue : kResultFalse; }
  tresult PLUGIN_API attached(void* parent, FIDString type) override {
    if (isPlatformTypeSupported(type) != kResultTrue) return kResultFalse;
    window = std::make_unique<Window>(engine, host);
    window->resize = [this](double zoom) {
      host.scale(zoom);
      ViewRect r = wanted(zoom);
      if (plugFrame) plugFrame->resizeView(this, &r);
    };
    if (!window->attach(static_cast<HWND>(parent), rect.getWidth(), rect.getHeight())) { window.reset(); return kResultFalse; }
    return CPluginView::attached(parent, type);
  }
  tresult PLUGIN_API removed() override { window.reset(); return CPluginView::removed(); }
  tresult PLUGIN_API onSize(ViewRect* r) override {
    if (!r) return kInvalidArgument;
    rect = *r;
    host.scale(clamp(r->getWidth() / (WIDE * dense), 0.5, 3));
    if (window) window->size(r->getWidth(), r->getHeight());
    return kResultTrue;
  }
  tresult PLUGIN_API canResize() override { return kResultTrue; }
  tresult PLUGIN_API checkSizeConstraint(ViewRect* r) override {
    if (!r) return kInvalidArgument;
    const double k = clamp(std::min(r->getWidth() / double(WIDE), r->getHeight() / double(HIGH)), 0.6 * dense, 2.5 * dense);
    r->right = r->left + int32(std::lround(WIDE * k));
    r->bottom = r->top + int32(std::lround(HIGH * k));
    return kResultTrue;
  }
  tresult PLUGIN_API setContentScaleFactor(ScaleFactor factor) override {
    if (factor < 0.5f || factor > 4) return kResultFalse;
    if (std::fabs(factor - dense) < 0.01) return kResultTrue;
    dense = factor;
    ViewRect r = wanted(host.scale());
    if (plugFrame && isAttached()) plugFrame->resizeView(this, &r); else rect = r;
    return kResultTrue;
  }
  OBJ_METHODS(View, CPluginView)
  DEFINE_INTERFACES
    DEF_INTERFACE(IPlugViewContentScaleSupport)
  END_DEFINE_INTERFACES(CPluginView)
  REFCOUNT_METHODS(CPluginView)
};

}  // namespace

IPlugView* makeView(Engine& engine, Host& host, Vst::IEditController* owner) { return new View(engine, host, owner); }

}  // namespace nova
