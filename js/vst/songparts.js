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
