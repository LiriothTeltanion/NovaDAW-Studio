# Changelog

## 0.4.0 · 2026-12-27

- Compare a saved version with the current song. A list says what changed in tempo, structure, notes, sound, mix and lyrics. Both versions play in sync at matched loudness, so switching sides keeps the place.
- Suggest three harmonies for a melody, scored against its notes: close to the home chord, moving by fourths and fifths, or with sevenths and ninths. Preview them under the melody, then place them on the chord lane.
- Name the chord held on a keyboard. Chord names use the accidentals of the key, so C minor shows Mi♭ instead of Re#.
- Rescue the last minute of an open microphone, even when nothing was recording. A take sung over the music returns to its bar. The audio stays in memory until the input closes, and the option can be turned off.
- Export a DAWproject 1.0 file with tempo, section markers, audio stems in place and a muted note track per instrument. The XML validates against the published schema.
- Raise the contrast of the EQ button on the light theme.

## 0.3.1 · 2026-12-27

- Fix the export window, which failed to open because the lyric sheet was used without importing it. Mix, stems, package, MIDI and lyrics download again.
- Add a test that finds functions called without an import, so a broken screen fails the test run.

## 0.3.0 · 2026-12-27

- Arrange clips, sections, markers, chord changes and point automation on one timeline. Record controller moves and recover recent keyboard notes.
- Import MIDI tracks, quantize, strum, arpeggiate and chop notes. Set probability, shift, pitch and pan per drum step.
- Record loop takes, combine regions with short crossfades and bounce tracks to editable audio. A worker handles tempo following and pitch shifts.
- Route channels through foldable mixer groups. Edit four EQ bands, two cuts, compression, sidechain sources and master settings. Nonlinear groups stay together during stem export.
- Compare a browser-local reference, attenuate, check mono and isolate lows after the live master. Song packages omit the reference.
- Add a style gallery, built-in synths, a multilingual lyric editor, project versions and portable song packages. Older JSON projects are normalized on import.
- Build the optional single-file edition with embedded images, recording worklet and stretch worker. Local model integrations remain optional. GPU stem separation requires a shared lock path.
- See the [Spanish session guide](docs/GUIA.md) and [recording guide](docs/GRABAR_TU_VOZ.md).

## 0.2.0 · 2026-12-04 · private checkpoint

- Song structure: lettered patterns (intro, verse, chorus, bridge, outro) with a song order, pattern and song play modes.
- Genres, subgenres, keys and modes, with a generator; romantic reggaeton subgenre (90 BPM, dembow, nylon guitar, 808, sung lead).
- «Create from an idea»: a free-text description becomes genre, key, mode, tempo, parts and voice settings, listed back to the user.
- Sung synth voice: formant engine with five vowels, consonant onsets, glide, delayed vibrato, drift and breath; lyrics split into Spanish syllables, one note per syllable.
- Karplus-Strong plucked strings (nylon, steel) with strummed chords.
- Audio recording from an interface input (left, right or stereo channel), countdown, latency compensation, takes per pattern or the whole song, vocal chain presets.
- Automation lanes per pattern, including formant, vibrato depth and breath.
- Mix: per-channel kick ducking, master push into a soft clipper, limiter; offline render at 48 kHz, export 24-bit or 16-bit with TPDF dither, stems.
- Installable app (web manifest, service worker, icons, shortcuts) and a local server that starts at sign-in; the server can save exports into `exports/` without overwriting.
- Tests: 16 unit tests passing with `node --test`; browser check in Chrome Dev of every view, the service worker and a full-song render.

## 0.1.0 · 2026-12-04 · private checkpoint

- First working slice: transport, drum step sequencer, piano roll, three synths, mixer with sends and master bus.
- Autosave, JSON save/open with validation, undo, offline WAV export.
- Synthwave demo in A minor.
- Tests: 7 unit tests passing with `node --test`; manual browser check of playback, editing, undo, autosave and an offline render.
