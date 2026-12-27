// Receives a live plugin away from the interface: audio goes straight to the audio thread, news to the page.
import { AUDIO, frameReader, STATE, TEXT } from './frames.js';

onmessage = async ({ data: { url, port } }) => {
  let left = new Uint8Array(0); // audio pieces may end in the middle of a sample
  const read = frameReader((type, data) => {
    if (type === AUDIO) {
      const all = new Uint8Array(left.length + data.length);
      all.set(left);
      all.set(data, left.length);
      const whole = all.length - (all.length % 8);
      left = all.slice(whole);
      const audio = new Float32Array(all.buffer.slice(0, whole));
      if (audio.length) port.postMessage(audio, [audio.buffer]);
    } else if (type === TEXT) postMessage({ news: JSON.parse(new TextDecoder().decode(data)) });
    else if (type === STATE) postMessage({ state: data }, [data.buffer]);
  });
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error('closed');
    for await (const chunk of r.body) read(chunk);
  } catch { /* the end is told below */ }
  postMessage({ news: { type: 'gone' } });
};
