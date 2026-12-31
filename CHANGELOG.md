# Changelog

## 0.9.2 · 2026-12-31

### Added
- Opening a song made of recorded tracks shows its words in large type, and they change with each part while it plays. The list marks the page that sounds.

### Changed
- The next step of the song counts recorded drums and instruments, ignores muted tracks and takes volume curves as contrast. From that step you can open «Que crezca el estribillo».

### Fixed
- When two sections shared a name, both read the first page of lyrics: the second verse showed the words of the first one. The song engine sang them twice, and the recording view and the MIDI file had the same fault. Each section now reads its own page.

## 0.9.1 · 2026-12-31

### Changed
- In «Mis canciones», the whole row of a song kept in the folder of the app opens it, cover included.

### Fixed
- A song package whose sound was saved by another program as 16, 24 or 32-bit WAV, or with the extensible header, was refused. It opens now.
- Two full stops at the end of the message about a song that cannot be opened.

## 0.9.0 · 2026-12-31

### Added
- «Que crezca el estribillo», in the «Pista» menu: writes volume curves that take the music back in verses, builds and bridges, so that the chorus arrives whole without pushing the limiter. The voice keeps its level and gains some reverb in the chorus. Three strengths, a drawing with the decibels of each section, one step of undo. Tracks with a curve drawn by hand and muted tracks are left alone.
- The song engine can make 6 or 12 tries and keep only the best takes. The ones that are not shown are removed from the disk.
- Three new measures for a take: how much the chorus rises over the verse, the air on top and the width. They count for a quarter of its score, so between two correct takes the one that grows goes first. The chorus is found from the seconds of the sung lines.
- A recipe in the manual about choruses that open up.

### Changed
- The expected time of a song counts the whole job, planning included, and uses the typical one instead of the average.

## 0.8.0 · 2026-12-31

### Added
- Twelve complete sung songs inside the app, local and on the web. The «Archivo» menu lists them with their covers, and a gallery plays a chorus before opening. Each one opens as a project with voice, drums, bass and harmony on separate tracks, its lyrics, sections and melody in notes. Tracks travel as Opus, about 10 MB per song, and stay on the device after the first time.
- «Cantar» in the piano roll: sing over the song or a click, and the notes appear on the chosen track, on their beat. Rhythm, octave, scale and expression can be changed afterwards without singing again.
- A small neural network that hears the pitch of a voice (SwiftF0, 135 KB, MIT), run by plain JavaScript in a worker. In a benchmark of synthetic voices with known tunes, notes found rise from 82 % to 96 % on average, and from 63 % to 91 % with music in the background. The hum windows and the song engine use it too.
- A drummer who plays the whole song: 37 of them, from black metal and shoegaze to reggaeton and afropop. Each one plays every kind of section in its own way and fills into the next. Any section can take another groove or stay without drums, and an empty song gets a whole form.
- Two recorded metal kits with close, overhead and room microphones: MuldjordKit and CrocellKit by DrumGizmo (CC BY 4.0). 29 more kit styles, 50 in total on nine shelves, and 60 more grooves, 100 in total, with a filter for the tempo of the song.
- 47 synthesizer sounds and 26 sounds for recorded instruments, made for black metal, death metal, doom, post-metal, shoegaze, alternative pop, reggaeton, dembow, afropop, trap and trance. Their loudness is measured, so none jumps out.
- Eleven styles: deathcore, post-metal, melodic death metal, alternative metal, shoegaze, dream pop, emo, rage, neoperreo, dembow and dark pop.
- Five VST3 instruments and effects of the studio for other programs on 64-bit Windows: Nova Sintes, Nova Batería, Nova Sonoteca, Nova Ampli and Nova Espacio. They pass the Steinberg validator and were played in FL Studio 2026. They come as downloads of the release, unsigned.

### Changed
- Every generated style, except Chiptune, and eleven of the written templates wear recorded drums and finished sounds. Metal styles add a wall of guitars that doubles the bass. The balance of each one was measured track by track.
- The transport bar and the tabs of the lower panel fit in one row from 1280 pixels of width.
- The options of what the piano roll shows are together in «Ver».

### Fixed
- Two guitars with the same name in the flamenco style.
- The audio of a song stayed in memory after opening another one, and a stopped take kept running silently until its end. Five sung songs in a row took 1.7 GB and rising; now about 0.5 GB and steady.

## 0.7.3 · 2026-12-30

### Fixed
- The «Archivo» menu did not open since 0.7.0: its option to convert loose audio was missing from the list of commands, and looking up its shortcut stopped the whole menu. On the web the same happened with «Sonidos», which offered the plugins that only the local app has.
- A command without a shortcut, or one that this build does not have, can no longer stop a menu from opening. A new test follows every option of the menu bar to its command.

## 0.7.2 · 2026-12-30

### Added
- «Mis canciones» lists the songs kept as `.novadaw` files in `data/canciones`, so any browser on the same computer finds them. They open with their takes, tracks, lyrics and cover. The folder is private and ignored by Git, and the server only reads it.
- «Mis canciones» has its own command in the song menu and in the command search.
- A song changed in the browser opens as it was left. Its file is read again only to fill in audio that is missing.

## 0.7.1 · 2026-12-29

Found by opening every command, pressing about 730 buttons and playing all 404 sounds of the installed app.

### Fixed
- Recognize a graphics card reservation written before the computer last started. Its job cannot exist any more, so the song engine explains it and offers to release the card. The old file is kept beside it. A reservation that may still have an owner is never touched.
- On a phone, the button of the export window covered the FLAC, AIFF and MP3 choices.
- «Crear la canción» did nothing, without a word, when the idea was empty.
- The message at the bottom stayed until the next one and seemed to answer later clicks. It now leaves after 12 seconds, except problems and while the song plays.
- 77 sliders and rows had no name for a screen reader, in the options, the pulse window and the atlas.
- The voice tuner said «1 notas».

## 0.7.0 · 2026-12-28

### Files in
- Read AIFF, AIFC, CAF, AU, RF64, W64, Apple Lossless and ADPCM with the app's own code, besides what the browser decodes: WAV, FLAC, MP3, M4A, AAC, OGG, Opus and the sound of MP4, MOV and WebM. Apple Lossless and ADPCM match a reference decoder sample by sample. A file that cannot be read says what it is and what to do.
- Take tempo, key, loop points and slices from loops that carry them.
- Open projects of Ableton Live, REAPER and DAWproject, sheet music in MusicXML, karaoke and RMID files, and a zip with a project and its sounds. Checked with public sample files of Live 10 to 12 and REAPER 4 and 5. Projects of Logic, Pro Tools and others explain how to export them.
- Drop any supported file anywhere in the window.

### Files out
- Export MP3 with an encoder of the app's own, from 128 to 320 kbps, and AIFF. Choose bits and sample rate, also for stems. Against LAME at the same size, over three songs, the noise the ear could notice came out lower in one and higher in two.
- Write a REAPER project with each track as audio, its notes on a muted track and the sections as regions; a MusicXML score with chords, sections and lyrics; and one MIDI file per track.
- Carry the tuning of a track to its MIDI file, with one channel for each deviation, and to its VST3 instruments. A real plugin asked for -50 and +31 cents gave -50.0 and +30.9.
- Convert loose audio files between formats, several at once.

### Humming
- Show the note while it is sung, sing over a count or freely, and correct the notes against the line of the voice. Over a count, 95 to 100 % of the notes of synthetic test singers landed on their exact step; freely, 64 to 100 % for the same voices. How well pitches are heard has not changed.
- Offer the app's synthesizers, not only recorded players, to play what was hummed.
- Teach the app the drums of one's own mouth. With taught sounds, synthetic test takes were told apart 91 to 100 % of the time.
- Choose how the instrument plays what was hummed, in single notes or chords, and keep one's own ways of playing.

### Personal
- A profile with artist name, instruments, genres and language orders what the app offers. It stays in the browser.
- No keyboard brand is assumed. The panel says «Teclado o instrumento MIDI», shows the name of the connected device, and keeps a separate map for each one, taught by turning its controls in order.

### Lyrics
- Hebrew lyrics get a last reading that points out wrong gender, broken endings and unnatural sentences and asks for another way to say them, and every line says what it means in Spanish. In six test songs it repaired several lines, left some it had pointed out and lost a rhyme. Hebrew remains a trial.

### Fixed
- A long track name was drawn on top of itself in the hit editor.

## 0.6.1 · 2026-12-28

### Improved
- Play VST3 instruments and effects in live scenes. Their audio is computed when the scenes open and enters at the start of a turn.
- Listen to every sung take and measure how much of its lyric can be made out. The clearest take goes first, and the least clear line can be sung again. The optional listener is `node scripts/setup-engine.mjs --install oido`.
- Check that every Hebrew word of a written lyric exists, against a list of 109,000 forms, and ask again for the lines that fail. In four test lyrics, 64 lines, made-up words went from three to none.
- Load one model at a time when a song is created: every take is planned first, then sung. A song of two and a half minutes went from about 22 GB of memory to about 15.

### Fixed
- Chorus and tape echo started at a different point of their movement on every playback, so live sound differed from the export. They now follow the position of the song.
- The reverb, the echo and the chorus fell asleep in a pause, at a moment the browser chose, so the same track could ring differently in two exports. They now stay awake.
- A passage sung again was compared with the key of the open song instead of its own.
- The button to separate a take into tracks stayed hidden when the separator came from the app's own installer.

## 0.6.0 · 2026-12-28

### Create
- Draw a cover for each song from its title, lyrics, tempo, key and sound. Every layer can be changed, locked or drawn again. Export stills for shops and social posts, or a loop with or without sound. The title stays clear of the subject of the picture.
- Browse a world music atlas with 275 instruments, 100 styles and 109 rhythms. Entries that could not be checked against a source say so.
- Write three complete, editable songs from a feeling, with an explanation of how they differ. Tracks can follow the tuning of the tradition they come from.
- Write a whole lyric with a local text model: ideas, several full drafts, a choice made by measured syllables, stresses, rhymes, worn phrases, repetition and how natural each sentence is, then repairs. Every line shows whether the model or the person wrote it and can be changed or asked for again. Hebrew lyrics are marked as a trial: the model misspells some words.
- Create whole sung songs that follow the sections, tempo and key of the project with a local audio model, compare takes at the same loudness with their measures, vary, extend or redo a passage, separate a take into tracks and place them in the arrangement with editable notes where they are reliable.
- Heavy jobs wait in a queue that survives a reload, respects the lock of the graphics card and says why it waits. `node scripts/setup-engine.mjs` reports what is missing with name, licence and size, installs only after a yes, checks fingerprints and can remove everything. If another program takes the card half way through, the job says so.

### Instruments
- Redraw the twelve synthesizers with their own materials and add 144 sounds, modulation cables, four effects per instrument, sound blending and guided invention. Earlier songs keep their sound.
- Give drums their own velocity layers, a compressed room and four more kits. Connect notes in recorded sections and let sections grow.

### Record, arrange and mix
- Tune a recorded voice note by note, place its syllables on the grid and build a second voice from the same take. The recording itself never changes.
- Launch scenes in time and record them into the arrangement.
- Move any control with waves, steps, chance or another track. Notes that are already sounding follow the movement.
- Give each track its own swing and place against the beat. Reshape a whole automation curve at once.
- Save effect chains and mixes, browse the undo history and find similar samples.
- Compare the loudness of the mix with the targets of streaming platforms.
- Bring tracks from another song or from a returned project file, after listening to them.
- Export FLAC and a light AAC file as well as WAV. All three carry the cover, title and artist.

### Fixed
- Stretched recordings played each attack twice, about 40 ms apart. Songs that stretch a recording will sound different: without that echo.
- Neón and Pliegue were sometimes exported in mono and 3 dB quieter.
- Humming to notes placed some vowels one octave too high.
- Menus inside dialogs did not respond.

## 0.5.2 · 2026-12-28

- Show the window of a VST3 plugin when the local server was started hidden. The window was open but invisible.
- Draw and record the 44 large controls of the built-in synthesizers as automation. The panel says which ones move inside a sounding note and which change with the next one.
- Freeze a track to audio with one click and unfreeze it without losing a note. When playback drops out, suggest freezing the heaviest track.
- Make Horizonte about 20% lighter on average and remove a click when a late layer was released early.

## 0.5.1 · 2026-12-28

- Fix the local server closing when the page was reloaded while it was sending the audio of a VST3 plugin. A test reproduces it.
- Carry slide, fall, vibrato, tone and pan of each note to any VST3 instrument. The pitch wheel range of each plugin is measured, not assumed.
- Play live through the VST3 effects of a track and show the delay they add.
- Open every parameter of a plugin in a window of the studio, with search and real names and values. Plugins whose own window fails can still be edited there.
- Say in the gallery what each plugin does after a sound test: it plays, it processes, it needs a sound chosen first, or it only offers its controls.
- Keep up to 8 MB of plugin sounds per song in the local backup, and name the ones that do not fit.
- Let the space bar play right after choosing a plugin.

## 0.5.0 · 2026-12-28

### Recorded instruments
- Add 42 recorded instruments with their own articulations, four drum kits, a Latin percussion table and a set of recorded claps and snaps. Each drum mixes its close, overhead and room microphones. Sources and licences are listed in [docs/LIBRERIAS.md](docs/LIBRERIAS.md).
- Load SFZ libraries or folders of recordings named by note. They stay in the browser of the person who adds them.
- Upload samples, browse them beside the arrangement and drag them to a track, to the pads or to the timeline. Edit start, end, fades, pitch and direction.
- Shape single notes: slide in, fall, vibrato, tone, place and articulation.

### Instrument windows
- Open every synthesizer in a floating window with its own illustration, a live display that is also a control, large knobs, envelope and keyboard. On a phone the window fills the screen.

- Play a drum kit on its picture. Tune, mix and replace each piece, drag the overhead, close and room microphones, choose among 17 kit styles and audition 40 grooves before writing them.
- Move microphones closer, farther or sideways. Kits recorded without a room get a simulated one, always labelled as such.
- Place recorded instruments on a stage. Position changes pan, distance, level and tone. Choose articulations, shape the response to strength and press six pedals.
- Add Operador, a six-operator FM synthesizer with a patchable display and `.syx` bank import (a close approximation, not a clone), and Horizonte, a four-layer vector synthesizer. Together they bring 78 sounds.

### Installed plugins (Windows, local edition)
- Scan the VST3 plugins of the computer, show them in a gallery with their real windows and use them as instruments or effects. A separate helper process runs them. The page can only name a plugin that was already scanned.
- Render plugin tracks offline for playback and export. Song files carry the rendered audio, so they also play where the plugin is missing.
- Build the helper with `node scripts/build-vst-bridge.mjs`. The web edition explains that plugins need the local one.

### Writing
- Open native FL Studio (.flp) and Cubase (.cpr) projects: notes, patterns, arrangement, names, colours and mix, with a report of what arrives, what changes and what is missing.
- Turn a hummed melody into a song: notes, tempo and key are detected on the device, then chords, bass, drums and sections are arranged for recorded instruments.
- Write orchestra parts around an existing song, and swap synthesizers for recorded players.
- Add eight templates for recorded instruments and an original demonstration song, «Donde termina la noche», with a guided tour on the ruler.

### Workspace
- Add a menu bar with every command and a full options window: themes, own colours, own background picture, fonts, text size, panels, motion, audio, recording, editing, keys, export and storage. Options can be exported and imported.
- Read an illustrated manual with search, glossary and buttons that open the feature being explained ([docs/MANUAL.md](docs/MANUAL.md)).
- Save workspaces, show a sound explorer beside the arrangement and a spectrum in the menu bar.
- Give the song name, save state and transport their own room in the top bar at every window width.
- Keep names visible in the style gallery and fit options and instrument windows on narrow screens.
- The single-file edition carries the new artwork and downloads recorded instruments from the web edition when a song needs them.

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
