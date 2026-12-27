// The plugins inside a .novadaw file: their saved sounds, and the audio they made, so that the song
// still sounds on a computer without them.
import { decodeWavFloat, encodeWavFloat } from '../audio/wav.js';
import { fingerprint, pluginsOf } from './model.js';
import { audioKeys } from './playback.js';
import { getAudio, getState, putAudio, putState } from './store.js';

export async function packPlugins(p, from = { getAudio, getState }) {
  const files = [];
  for (const hash of new Set(pluginsOf(p).map((x) => x.state).filter(Boolean))) {
    const bytes = await from.getState(hash).catch(() => null);
    if (bytes) files.push({ name: `vst/${hash}.state`, data: bytes });
  }
  for (const key of audioKeys(p)) {
    const audio = await from.getAudio(key).catch(() => null);
    if (audio) files.push({ name: `vst/${key}.wav`, data: encodeWavFloat(audio.channels, audio.sampleRate) });
  }
  return files;
}

// ---------- the copy that the local server keeps as text ----------

const BACKUP_SOUNDS = 8 * 1024 * 1024; // of saved sounds; the server takes 20 MB in all
const base64 = (bytes) => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
};

/**
 * The song as text with the sounds chosen in its plugins, the small ones first.
 * `left` are the plugins whose sound does not fit or is not here: [{ name, size }].
 */
export async function backupText(p, { from = { getState }, most = BACKUP_SOUNDS } = {}) {
  const wanted = new Map(pluginsOf(p).filter((x) => x.state).map((x) => [x.state, x.name]));
  if (!wanted.size) return { text: JSON.stringify(p), left: [] };
  const sounds = await Promise.all([...wanted].map(async ([hash, name]) => ({ hash, name, bytes: await from.getState(hash).catch(() => null) })));
  const vstSounds = {};
  const left = [];
  let total = 0;
  for (const { hash, name, bytes } of sounds.sort((a, b) => (a.bytes?.length ?? 0) - (b.bytes?.length ?? 0))) {
    if (!bytes || total + bytes.length > most) { left.push({ name, size: bytes?.length ?? 0 }); continue; }
    total += bytes.length;
    vstSounds[hash] = base64(new Uint8Array(bytes));
  }
  return { text: JSON.stringify({ ...p, vstSounds }), left };
}

/** Bring back the sounds of such a copy. Only what matches its own fingerprint is kept. */
export async function restoreSounds(raw, to = { putState }) {
  let n = 0;
  for (const [hash, text] of Object.entries(raw?.vstSounds ?? {})) {
    if (typeof text !== 'string') continue;
    let bytes;
    try { bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0)); } catch { continue; }
    if (fingerprint(bytes) !== hash) continue;
    await to.putState(hash, bytes);
    n++;
  }
  return n;
}

export async function unpackPlugins(files, to = { putAudio, putState }) {
  for (const [name, data] of files) {
    const [, key, kind] = name.match(/^vst\/([0-9a-f]{28})\.(state|wav)$/) ?? [];
    if (!key) continue;
    if (kind === 'wav') await to.putAudio(key, decodeWavFloat(data), { kept: true });
    else {
      const bytes = new Uint8Array(data);
      if (fingerprint(bytes) === key) await to.putState(key, bytes);
    }
  }
}
