// Gives the illustration of an instrument depth and light: the picture itself tells how high each part is, a lamp
// follows the pointer and another one burns with the sound. It needs a real graphics card; without one, or if the
// context is lost, the plain picture stays in its place and nothing is missing.
import { el } from '../controls.js';

const VERT = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 ink;
uniform sampler2D art; uniform vec2 hand, lamp, size; uniform vec3 tint; uniform float level, hit, warm, depth;
const vec3 LUMA = vec3(.3, .59, .11);
float high(vec2 q, float lod) { return dot(textureLod(art, q, lod).rgb, LUMA); }
void main() {
  // The bright, wide shapes come forward: a step of parallax.
  float h = high(uv, 4.5);
  vec2 q = min(max(uv + (hand - .5) * (h - .35) * depth, .001), .999);
  vec3 base = texture(art, q).rgb;
  // Slope at two sizes: grain of the material and shape of the object.
  vec2 e = 1.5 / size;
  vec2 fine = vec2(high(q + vec2(e.x, 0.), .5) - high(q - vec2(e.x, 0.), .5), high(q + vec2(0., e.y), .5) - high(q - vec2(0., e.y), .5));
  vec2 broad = vec2(high(q + vec2(e.x * 6., 0.), 3.) - high(q - vec2(e.x * 6., 0.), 3.), high(q + vec2(0., e.y * 6.), 3.) - high(q - vec2(0., e.y * 6.), 3.));
  vec3 n = normalize(vec3(-(fine * 1.6 + broad * 2.6), 1.));
  float wide = size.x / size.y;
  vec3 color = base * .9;
  for (int i = 0; i < 2; i++) {
    vec2 at = i == 0 ? hand : lamp;
    vec3 to = vec3((at.x - uv.x) * wide, at.y - uv.y, i == 0 ? .42 : .3);
    float far = length(to);
    vec3 l = to / far;
    float power = i == 0 ? .16 + warm * .2 : level * .75 + hit * .3;
    vec3 c = i == 0 ? vec3(1., .96, .9) : mix(tint, vec3(1.), .25);
    float fall = 1. / (1. + far * far * 5.);
    float wet = pow(max(dot(n, normalize(l + vec3(0., 0., 1.))), 0.), 42.);
    color += c * power * fall * (base * max(dot(n, l), 0.) * 1.5 + wet * (.1 + dot(base, LUMA) * .7));
  }
  vec2 edge = uv * (1. - uv);
  color *= mix(.72, 1., smoothstep(0., .09, edge.x * edge.y * 1.8));
  ink = vec4(color, 1.);
}`;

/** @returns {{ canvas, frame(state, style), close() } | null} null when there is no graphics card */
export function relief(picture, { lamp = [0.5, 0.5], depth = 0.012 } = {}) {
  const canvas = el('canvas', 'plugin-relief');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, failIfMajorPerformanceCaveat: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(program, 'p'));
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(['hand', 'lamp', 'size', 'tint', 'level', 'hit', 'warm', 'depth'].map((n) => [n, gl.getUniformLocation(program, n)]));
  let ready = false;
  let last = '';
  const hand = [0.5, 0.25];
  const goal = [0.5, 0.25];
  let near = 0;
  function load() {
    if (!picture.naturalWidth || gl.isContextLost()) return;
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture); } catch { return; } // a page opened from disk may not read its own pictures
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    ready = true;
    last = '';
  }
  picture.addEventListener('load', load);
  if (picture.complete) load();
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ready = false; canvas.hidden = true; picture.style.visibility = ''; });
  const rgb = (hex) => { const v = parseInt(String(hex).slice(1), 16); return Number.isNaN(v) ? [0.6, 0.6, 1] : [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
  return {
    canvas,
    /** Where the pointer is over the picture, or null when it leaves. */
    point(x, y) { near = x === null ? 0 : 1; goal[0] = x ?? 0.5; goal[1] = y ?? 0.25; },
    frame(state, color, still = false) {
      if (!ready) return;
      const [w, h] = [canvas.clientWidth, canvas.clientHeight];
      if (!w || !h) return;
      const k = Math.min(1.5, devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); last = ''; }
      for (const i of [0, 1]) hand[i] += (goal[i] - hand[i]) * (still ? 1 : 0.12);
      const [level, hit] = still ? [0, 0] : [state.level, state.hit];
      // Nothing moves, nothing is drawn again.
      const now = `${hand.map((v) => v.toFixed(3))}|${level.toFixed(3)}|${hit.toFixed(2)}|${near}|${color}`;
      if (now === last) return;
      if (!last) { picture.style.visibility = 'hidden'; canvas.hidden = false; }
      last = now;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at.hand, ...hand);
      gl.uniform2f(at.lamp, ...lamp);
      gl.uniform2f(at.size, w, h);
      gl.uniform3f(at.tint, ...rgb(color));
      gl.uniform1f(at.level, level);
      gl.uniform1f(at.hit, hit);
      gl.uniform1f(at.warm, near);
      gl.uniform1f(at.depth, depth);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    close() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
