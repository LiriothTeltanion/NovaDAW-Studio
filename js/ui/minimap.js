// A whole song in a stamp: its tracks as rows of colour. Used wherever a version has to be recognised at a glance.
import { songSteps } from '../project.js';
import { trackLook } from '../tracks.js';
import { el } from './controls.js';

/** @param {object} p song as plain data */
export function minimap(p, { width = 220, height = 74, className = 'minimap' } = {}) {
  const canvas = el('canvas', className);
  const scale = 2;
  Object.assign(canvas, { width: width * scale, height: height * scale });
  canvas.setAttribute('aria-hidden', 'true');
  const g = canvas.getContext('2d');
  g.scale(scale, scale);
  const end = Math.max(64, songSteps(p));
  const row = height / Math.max(6, p.tracks.length);
  p.sections.forEach((s, i) => {
    g.fillStyle = i % 2 ? 'rgb(150 160 200 / .10)' : 'rgb(150 160 200 / .20)';
    g.fillRect((s.start / end) * width, 0, (s.length / end) * width, height);
  });
  p.tracks.forEach((t, i) => {
    g.fillStyle = trackLook(t).color;
    for (const c of p.clips) {
      if (c.track !== t.id) continue;
      g.globalAlpha = c.mute || t.mixer?.mute ? 0.25 : 0.92;
      g.beginPath();
      g.roundRect((c.start / end) * width + 0.4, i * row + 0.5, Math.max(1.2, (c.length / end) * width - 0.8), Math.max(1.4, row - 1), Math.min(2, row / 3));
      g.fill();
    }
  });
  return canvas;
}
