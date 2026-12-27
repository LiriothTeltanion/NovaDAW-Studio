// A photograph as a live stage: it fills its window without losing the part that matters, and any region of it can
// move, light up or stay in the shade. The slow work (scaling, masks) is done once per size, never per frame.
import { asset } from '../../assets.js';
import { clamp } from '../../util.js';

export const TAU = Math.PI * 2;
export const still = (app) => document.documentElement.dataset.motion === 'off' || app.ui.faces === false;

const pictures = new Map();
/** Loads a picture once. `img` is null until it has arrived; `done(img)` runs then, or never when it is missing. */
export function picture(path, done) {
  let p = pictures.get(path);
  if (!p) {
    p = { img: null, failed: false, wait: [] };
    pictures.set(path, p);
    const img = new Image();
    img.decoding = 'async';
    img.fetchPriority = 'high'; // hundreds of recorded notes may be waiting for the same connections
    img.src = asset(path);
    // A busy machine may refuse to decode ahead of time a picture that did arrive: it can still be painted.
    img.decode().catch(() => new Promise((ok, no) => { if (img.complete) return img.naturalWidth ? ok() : no(); img.onload = ok; img.onerror = no; }))
      .then(() => { p.img = img; }, () => { p.failed = true; pictures.delete(path); }).finally(() => { for (const f of p.wait.splice(0)) f(p.img); });
  }
  if (done) { if (p.img || p.failed) done(p.img); else p.wait.push(done); }
  return p;
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Soft round light of a #rrggbb colour, cached: far cheaper than a gradient or a shadow in every frame. */
const lights = new Map();
export function light(color) {
  let c = lights.get(color);
  if (!c) {
    c = makeCanvas(128, 128);
    const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, color);
    r.addColorStop(0.35, `${color}6b`);
    r.addColorStop(1, `${color}00`);
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    lights.set(color, c);
  }
  return c;
}
export function glow(g, x, y, rx, ry, color, alpha) {
  if (alpha <= 0.004) return;
  g.globalAlpha = Math.min(1, alpha);
  g.drawImage(light(color), x - rx, y - ry, rx * 2, ry * 2);
  g.globalAlpha = 1;
}

/**
 * Where a picture lands in a window: it covers it, but never cuts the `safe` box [x0, y0, x1, y1] (0–1).
 * @returns {{ x, y, w, h }} rectangle of the whole picture, in the units of the window
 */
export function fit(w, h, ratio, safe = [0, 0, 1, 1]) {
  const [x0, y0, x1, y1] = safe;
  const cover = Math.max(w, h * ratio);
  const most = Math.min(w / (x1 - x0), (h / (y1 - y0)) * ratio);
  const pw = Math.min(cover, most);
  const ph = pw / ratio;
  const along = (size, all, a, b) => (all <= size ? (size - all) / 2 : clamp(size / 2 - ((a + b) / 2) * all, size - all, 0, 0));
  return { x: along(w, pw, x0, x1), y: along(h, ph, y0, y1), w: pw, h: ph };
}

/** Path of an outline given in 0–1 of a picture that lands in `box`, seen from (x, y). */
export function trace(g, points, box, x = 0, y = 0) {
  for (let i = 0; i < points.length; i += 2) g[i ? 'lineTo' : 'moveTo'](box.x + points[i] * box.w - x, box.y + points[i + 1] * box.h - y);
  g.closePath();
}

/**
 * Canvas with a photograph behind. draw(g, scene, state) paints the live part over it; `shade(g, scene)` is baked in.
 * scene: { w, h, box, at(x, y) → window units, region(shape) → sprite }
 */
export function photoStage({ className = '', label, draw, shade }) {
  const canvas = document.createElement('canvas');
  canvas.className = `plugin-screen ${className}`;
  canvas.setAttribute('role', 'img');
  if (label) canvas.setAttribute('aria-label', label);
  const g = canvas.getContext('2d', { alpha: false });
  let base = null;
  let sprites = new Map();
  const scene = { w: 0, h: 0, k: 1, box: { x: 0, y: 0, w: 1, h: 1 }, path: null, safe: undefined, img: null,
    at: (x, y) => [scene.box.x + x * scene.box.w, scene.box.y + y * scene.box.h],
    from: (x, y) => [(x - scene.box.x) / scene.box.w, (y - scene.box.y) / scene.box.h],
    /**
     * A piece of the photograph with soft edges, and the same piece in full light. shape: [cx, cy, rx, ry, turn, corner,
     * points]: centre and half size in 0–1; without `corner` it is an ellipse, with it a box whose corners are that round,
     * and with `points` [x, y, x, y…] it is that outline. */
    region(shape) {
      const key = shape.join();
      let s = sprites.get(key);
      if (!s && scene.img) sprites.set(key, s = cut(shape));
      return s;
    } };

  function cut([cx, cy, rx, ry, turn = 0, corner = 0, points]) {
    const { box, k, img } = scene;
    const [x, y] = scene.at(cx, cy);
    const [a, b] = [rx * box.w, ry * box.h];
    const half = Math.max(a, b) + 2;
    const make = (lit) => {
      const c = makeCanvas(half * 2 * k, half * 2 * k);
      const q = c.getContext('2d');
      q.scale(k, k);
      q.translate(half - x, half - y);
      q.imageSmoothingQuality = 'high';
      q.drawImage(img, box.x, box.y, box.w, box.h);
      if (lit) {
        q.globalCompositeOperation = 'overlay';
        q.fillStyle = '#fff';
        q.globalAlpha = 0.55;
        q.fillRect(x - half, y - half, half * 2, half * 2);
        q.globalAlpha = 1;
      }
      q.globalCompositeOperation = 'destination-in';
      q.translate(x, y);
      q.rotate(turn);
      if (corner) {
        const soft = Math.max(1.5, Math.min(a, b) * 0.05);
        q.filter = `blur(${soft * k}px)`;
        q.fillStyle = '#000';
        q.beginPath();
        if (points) trace(q, points, box, x, y); else q.roundRect(-a + soft, -b + soft, (a - soft) * 2, (b - soft) * 2, corner * Math.min(a, b));
        q.fill();
        return c;
      }
      q.scale(a, b);
      const m = q.createRadialGradient(0, 0, 0, 0, 0, 1);
      m.addColorStop(0, '#000');
      m.addColorStop(0.9, '#000');
      m.addColorStop(1, 'transparent');
      q.fillStyle = m;
      q.fillRect(-9, -9, 18, 18);
      return c;
    };
    return { x, y, a, b, turn, half, plain: make(false), lit: make(true) };
  }

  function bake() {
    const { w, h, k, img, safe } = scene;
    base = makeCanvas(w * k, h * k);
    const q = base.getContext('2d');
    q.scale(k, k);
    q.fillStyle = '#07060c';
    q.fillRect(0, 0, w, h);
    if (img) {
      q.imageSmoothingQuality = 'high';
      scene.box = fit(w, h, img.width / img.height, safe);
      const { box } = scene;
      if (box.w < w - 1 || box.h < h - 1) {
        // The window is wider than the picture may be: its own colours, out of focus, continue it.
        const wide = Math.max(w, h * (img.width / img.height));
        const small = makeCanvas(48, 32);
        small.getContext('2d').drawImage(img, 0, 0, 48, 32);
        q.globalAlpha = 0.5;
        q.drawImage(small, (w - wide) / 2, (h - wide / 1.5) / 2, wide, wide / 1.5);
        q.globalAlpha = 1;
        const soft = makeCanvas(box.w * k, box.h * k);
        const s = soft.getContext('2d');
        s.imageSmoothingQuality = 'high';
        s.drawImage(img, 0, 0, soft.width, soft.height);
        s.globalCompositeOperation = 'destination-in';
        for (const [over, x, y] of [[box.w < w - 1, soft.width, 0], [box.h < h - 1, 0, soft.height]]) {
          if (!over) continue;
          const edge = s.createLinearGradient(0, 0, x, y);
          for (const [at, ink] of [[0, 'transparent'], [0.1, '#000'], [0.9, '#000'], [1, 'transparent']]) edge.addColorStop(at, ink);
          s.fillStyle = edge;
          s.fillRect(0, 0, soft.width, soft.height);
        }
        q.drawImage(soft, box.x, box.y, box.w, box.h);
      } else q.drawImage(img, box.x, box.y, box.w, box.h);
    }
    shade?.(q, scene);
    const v = q.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.56);
    v.addColorStop(0, 'transparent');
    v.addColorStop(1, 'rgba(3, 2, 8, 0.62)');
    q.fillStyle = v;
    q.fillRect(0, 0, w, h);
  }

  return {
    canvas, scene,
    /** Paint the baked part again in the next frame (another picture, other pieces in the shade). */
    dirty() { base = null; },
    show(path, safe, ready) {
      if (scene.path === path) return;
      scene.path = path;
      scene.safe = safe;
      picture(path, (img) => {
        if (scene.path !== path) return;
        Object.assign(scene, { img, safe });
        base = null;
        sprites = new Map();
        ready?.();
      });
    },
    frame(state) {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return false;
      const k = Math.min(2, devicePixelRatio || 1);
      if (scene.w !== w || scene.h !== h || scene.k !== k) {
        Object.assign(scene, { w, h, k });
        canvas.width = Math.round(w * k);
        canvas.height = Math.round(h * k);
        base = null;
      }
      const fresh = !base;
      if (fresh) { sprites = new Map(); bake(); }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      g.drawImage(base, 0, 0);
      g.setTransform(k, 0, 0, k, 0, 0);
      draw(g, scene, state);
      return fresh;
    },
  };
}

/** Specks of dust that drift through the light. They stand still when motion is off (`t` never changes). */
export function dust(g, w, h, t, color, amount = 22, alpha = 0.35) {
  g.fillStyle = color;
  for (let i = 0; i < amount; i++) {
    const a = (i * 0.61803) % 1;
    const b = (i * 0.75487) % 1;
    const y = (b - t * (0.008 + a * 0.012)) % 1;
    g.globalAlpha = alpha * (0.35 + 0.65 * Math.abs(Math.sin(t * 0.6 + i * 1.7)));
    const r = 0.6 + ((i * 0.37) % 1) * 1.1;
    g.fillRect((a + Math.sin(t * 0.15 + i) * 0.012) * w, (y < 0 ? y + 1 : y) * h, r, r);
  }
  g.globalAlpha = 1;
}
