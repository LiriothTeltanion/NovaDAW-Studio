// DAWproject 1.0: the open exchange format that Cubase, Studio One and Bitwig Studio read.
// Every track travels twice: its sound as audio, already in place, and its notes on a muted twin track.
// Format reference: https://github.com/bitwig/dawproject
import { arrangedNotes } from './midifile.js';
import { lyricText, songSteps } from './project.js';
import { trackLook } from './tracks.js';

const escape = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const beats = (steps) => (steps / 4).toFixed(6);
const num = (v) => v.toFixed(6);

/** Small XML builder: tag('Track', { id }, [children]). */
function tag(name, attributes = {}, children = []) {
  const list = Object.entries(attributes).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => ` ${k}="${escape(v)}"`).join('');
  const inside = [children].flat().filter(Boolean);
  return inside.length ? `<${name}${list}>${inside.join('')}</${name}>` : `<${name}${list}/>`;
}
const file = (root) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${root}\n`;

/**
 * @param p project
 * @param stems [{ track, name, seconds, sampleRate, channels }] audio files, all starting at bar 1
 * @returns {{ project: string, metadata: string }} the two XML files of the container
 */
export function dawProjectXml(p, stems, { version = '0' } = {}) {
  let n = 0;
  const id = () => `id${n++}`;
  const channel = (role, destination, muted) => {
    const own = id();
    return { id: own, xml: tag('Channel', { audioChannels: 2, destination, role, solo: false, id: own }, [
      tag('Mute', { value: Boolean(muted), id: id(), name: 'Mute' }),
      tag('Pan', { max: num(1), min: num(0), unit: 'normalized', value: num(0.5), id: id(), name: 'Pan' }),
      tag('Volume', { max: num(2), min: num(0), unit: 'linear', value: num(1), id: id(), name: 'Volume' }),
    ]) };
  };
  const master = { id: id(), channel: channel('master') };
  const end = songSteps(p);
  const lanes = [];
  const track = (contentType, name, color, clips, muted) => {
    const own = id();
    lanes.push(tag('Lanes', { track: own, id: id() }, [tag('Clips', { id: id() }, clips)]));
    return tag('Track', { contentType, loaded: true, id: own, name, color }, [channel('regular', master.channel.id, muted).xml]);
  };

  const audio = stems.map((s) => {
    const { color } = trackLook(s.track);
    const seconds = num(s.seconds);
    const sound = tag('Audio', { channels: s.channels, duration: seconds, sampleRate: s.sampleRate, id: id() }, [tag('File', { path: `audio/${s.name}` })]);
    return track('audio', s.track.name, color, [tag('Clip', { time: num(0), duration: num(s.seconds * p.bpm / 60), contentTimeUnit: 'seconds', playStart: num(0), name: s.track.name }, [sound])]);
  });

  const written = p.tracks.filter((t) => t.type !== 'audio').map((t) => ({ t, notes: arrangedNotes(p, t) })).filter((x) => x.notes.length).map(({ t, notes }) => {
    const { color } = trackLook(t);
    // One clip per section keeps the arrangement readable; notes outside every section go in between.
    const cuts = [...new Set([0, end, ...p.sections.flatMap((s) => [s.start, s.start + s.length])])].filter((x) => x <= end).sort((a, b) => a - b);
    const clips = cuts.slice(0, -1).map((from, i) => {
      const to = cuts[i + 1];
      const own = notes.filter((x) => x.step >= from && x.step < to);
      if (!own.length) return null;
      const label = p.sections.find((s) => s.start === from)?.label ?? t.name;
      return tag('Clip', { time: num(from / 4), duration: num((to - from) / 4), playStart: num(0), name: label }, [tag('Notes', { id: id() }, own.map((x) => {
        const v = num(Math.min(1, Math.max(0, x.velocity)));
        return tag('Note', { time: beats(x.step - from), duration: beats(Math.max(1 / 24, x.length)), channel: t.type === 'drum' ? 9 : 0, key: Math.max(0, Math.min(127, x.pitch)), vel: v, rel: v });
      }))]);
    });
    return track('notes', `${t.name} (notas)`, color, clips, true);
  });

  const project = tag('Project', { version: '1.0' }, [
    tag('Application', { name: 'Nova DAW', version }),
    tag('Transport', {}, [
      tag('Tempo', { max: num(666), min: num(20), unit: 'bpm', value: num(p.bpm), id: id(), name: 'Tempo' }),
      tag('TimeSignature', { denominator: 4, numerator: 4, id: id() }),
    ]),
    tag('Structure', {}, [...audio, ...written, tag('Track', { contentType: 'audio notes', loaded: true, id: master.id, name: 'Master' }, [master.channel.xml])]),
    tag('Arrangement', { id: id() }, [
      tag('Lanes', { timeUnit: 'beats', id: id() }, lanes),
      p.sections.length && tag('Markers', { timeUnit: 'beats', id: id() }, p.sections.map((s) => tag('Marker', { time: num(s.start / 4), name: s.label }))),
    ]),
  ]);
  const metadata = tag('MetaData', {}, [tag('Title', {}, [escape(p.name)]), lyricText(p).trim() && tag('Comment', {}, [escape(lyricText(p).trim())])]);
  return { project: file(project), metadata: file(metadata) };
}
