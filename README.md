<p align="center"><img src="icons/icon-192.png" width="78" alt="Nova DAW icon with a cyan, violet and pink waveform"></p>

<h1 align="center">Nova DAW · Studio 0.9.2</h1>
<p align="center"><b>From the first drum hit to a multitrack export, in a browser tab.</b><br>
A Spanish-language music workstation by Kevin Cusnir · Lirioth Teltanion</p>

<p align="center"><a href="https://liriothteltanion.github.io/NovaDAW-Studio/"><b>Open the live studio ↗</b></a><br><sub>Try a drum pattern without signing in. Export a project file before switching browsers or devices.</sub></p>

<p align="center"><a href="#instrument-gallery"><b>Instrument gallery</b></a> · <a href="docs/GUIA.md">Guía en español</a> · <a href="#phone-tour">Phone tour</a> · <a href="#-one-minute-soundcheck">One-minute soundcheck</a> · <a href="#-inside-the-studio">Architecture</a> · <a href="CHANGELOG.md">Change log</a></p>

<p align="center"><a href="https://liriothteltanion.github.io/NovaDAW-Studio/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/screens/demo-poster.jpg"><img src="docs/screens/demo.gif" width="100%" alt="Recorded demo: a synthwave pattern plays, the illustrated drum kit opens, then a violin section on a theatre stage, and the mixer closes the tour"></picture></a></p>

I built Nova DAW to move between a musical idea, a keyboard and a finished arrangement without leaving the same editing surface. The mixer, timeline, synthesizers, project format and export path are written in JavaScript. The browser handles audio processing through Web Audio and saves projects in IndexedDB.

[![The arrangement, chord lane and multicolour step sequencer in Nova DAW 0.3.0](docs/screens/arrange.jpg)](docs/screens/arrange.jpg)

## 🎧 One-minute soundcheck

<p align="center"><sub>Refined mechanical illustration, V2.</sub></p>
<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screens/chapters/v2/sequencer-still.svg">
    <img src="docs/screens/chapters/v2/sequencer.svg" width="100%" alt="Illustrative sixteen-step sequencer shows kick, snare, hat and bass rows and a moving playhead. Refined dimensional V2 with a mechanical teaching animation; concept illustration.">
  </picture>
</p>
<p align="center"><sub>Earlier V1 study, preserved.</sub></p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screens/chapters/sequencer-still.svg">
    <img src="docs/screens/chapters/sequencer.svg" width="100%" alt="Illustrative sixteen-step sequencer shows kick, snare, hat and bass rows and a moving playhead.">
  </picture>
</p>

1. Choose a style, or close the start dialog to explore the loaded arrangement. Start with the speakers low.
2. In **Canales**, toggle a step. In **Piano roll**, adjust a note. Switch between **Patrón** and **Canción** to hear the pattern in context.
3. Open **Mezclador**. Group the drums, shape the equalizer and undo the last change.
4. Choose **Exportar** to save the mix, MIDI or stems. Use a portable project package when taking recorded audio to another device.

| Pick a starting point | Write and edit |
| --- | --- |
| [![Style picker with tempo, key and illustrated templates](docs/screens/open.jpg)](docs/screens/open.jpg) | [![Piano roll and velocity editor](docs/screens/roll.jpg)](docs/screens/roll.jpg) |
| **Design a sound** | **Balance the arrangement** |
| [![Instrument presets and sound controls](docs/screens/sound.jpg)](docs/screens/sound.jpg) | [![Mixer channels and master level](docs/screens/mixer.jpg)](docs/screens/mixer.jpg) |
| **Shape the drum bus** | **Write lyrics** |
| [![Group equalizer and compressor](docs/screens/eq.jpg)](docs/screens/eq.jpg) | [![Lyric sections alongside the song](docs/screens/lyrics.jpg)](docs/screens/lyrics.jpg) |

### Instrument gallery

<p align="center"><sub>Refined mechanical illustration, V2.</sub></p>
<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screens/chapters/v2/signal-still.svg">
    <img src="docs/screens/chapters/v2/signal.svg" width="100%" alt="Illustrative brass operator rings connected in a signal-flow diagram; moving lights follow the paths. Refined dimensional V2 with a mechanical teaching animation; concept illustration.">
  </picture>
</p>
<p align="center"><sub>Earlier V1 study, preserved.</sub></p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screens/chapters/signal-still.svg">
    <img src="docs/screens/chapters/signal.svg" width="100%" alt="Illustrative brass operator rings connected in a signal-flow diagram; moving lights follow the paths.">
  </picture>
</p>

Select a synth track and choose **Operador** in **Sonido**. Click **Abrir instrumento** in the inspector. Drag inside a brass ring to change the level or frequency ratio. Drag from its rim to another operator to connect them.

*These five desktop captures show Nova DAW 0.9.2 with labels translated into English for this gallery. The [live studio](https://liriothteltanion.github.io/NovaDAW-Studio/) opens in Spanish. Select any image for a closer look.*

[![Electric piano patch with six FM operators, the routing diagram for algorithm 5 and the envelope for operator 1](docs/screens/instruments-en/operator.jpg)](docs/screens/instruments-en/operator.jpg)

| Neón · Lead synth | Horizonte · Four layers |
| --- | --- |
| [![Seven chord pads below a neon sunset, with width, brightness and envelope controls](docs/screens/instruments-en/neon.jpg)](docs/screens/instruments-en/neon.jpg) | [![Four numbered planets with individual level sliders and an orbit control](docs/screens/instruments-en/horizon.jpg)](docs/screens/instruments-en/horizon.jpg) |
| Hold a chord and turn up the stereo width. | Drag toward a planet to bring its layer forward. |
| **Madera · Marimba** | **Sonoteca · Violins** |
| [![Playable wooden bars with mallet, resonance and tremolo controls](docs/screens/instruments-en/marimba.jpg)](docs/screens/instruments-en/marimba.jpg) | [![Three violins on stage beside four articulations and a velocity response curve](docs/screens/instruments-en/violins.jpg)](docs/screens/instruments-en/violins.jpg) |
| Strike a bar, then try a harder mallet. | Switch from a long bow stroke to pizzicato. |

Explore the code behind the [FM connections and layer controls](js/ui/plugins/fm.js), [chord pads](js/ui/plugins/chord-keys.js) and [orchestral stage](js/ui/plugins/stage.js).

### New in 0.8.0

| Open a finished song and take it apart | Sing, and the notes are written |
| --- | --- |
| [![Gallery of songs with covers; the chosen one shows its chorus, language and tempo](docs/screens/songs.jpg)](docs/screens/songs.jpg) | [![Piano roll with the pink line of a voice and the notes written from it](docs/screens/sing.jpg)](docs/screens/sing.jpg) |
| Complete songs in Spanish, English and Hebrew with their voice and instruments on separate tracks. The music and the synthetic voices were generated on my own computer. | A 135 KB neural network follows your voice inside the browser while you sing over your song. |
| **Hire a drummer** | **Use the instruments in another DAW** |
| [![Black metal drummer chosen in the drum window, with a groove for each section](docs/screens/drummer.jpg)](docs/screens/drummer.jpg) | [![Nova Sintes running as a VST3 plugin](docs/screens/vst3.jpg)](docs/screens/vst3.jpg) |
| 37 drummers, 50 kits and 100 grooves. Choose a genre and hear the whole song played, section by section. | Five VST3 plugins for 64-bit Windows, in the [release downloads](https://github.com/LiriothTeltanion/NovaDAW-Studio/releases). |

### New in 0.7.0

| Save the song the way you need it | Open work from other programs |
| --- | --- |
| [![Export window with MP3 selected, bit rate and sample rate, stems and projects for other programs](docs/screens/export.jpg)](docs/screens/export.jpg) | [![Import window for an Ableton Live project: ten tracks with their instruments, missing sounds and a report of what comes in](docs/screens/import.jpg)](docs/screens/import.jpg) |
| WAV, FLAC, AIFF, MP3 and a light file. Projects for Cubase, Studio One, Bitwig and REAPER, a score for MuseScore and one MIDI per track. | FL Studio, Cubase, Ableton Live, REAPER, DAWproject and MusicXML. A report says what comes in, what changes and what is missing. |
| **Hum it and choose who plays it** | **Use the keyboard you own** |
| [![Hummed melody drawn over the line of the voice, with tempo, key and note tools](docs/screens/hum.jpg)](docs/screens/hum.jpg) | [![MIDI panel with the name of the connected keyboard and its controls](docs/screens/keyboard.jpg)](docs/screens/keyboard.jpg) |
| See your note while you sing, correct it against your voice and teach the app your own mouth drums. | The app reads its name when you connect it and learns its controls as you turn them. |

### New in 0.6.1

| Know which take sings your words | Play your plugins in live scenes |
| --- | --- |
| [![Four takes of a Hebrew song with their marks; one line that is hard to make out can be sung again](docs/screens/takes.jpg)](docs/screens/takes.jpg) | VST3 instruments and effects now sound when you launch a scene. Their audio is ready before you press and enters on the beat. |

### New in 0.6.0

| Give the song a cover | Explore the music of the world |
| --- | --- |
| [![Cover studio: a moon over a lighted tower with the song title, nine proposals and a list of compositions](docs/screens/cover.jpg)](docs/screens/cover.jpg) | [![World music map with a list of styles, a timeline from 1400 BC to today and the sheet of one style](docs/screens/atlas.jpg)](docs/screens/atlas.jpg) |
| Drawn from the title, lyrics, tempo, key and sound of the song. Lock what you like, draw the rest again and export a still or a loop. | 275 instruments, 100 styles and 109 rhythms to hear and bring into a song. Entries without a checked source say so. |
| **Play an instrument made of wood** | **Launch scenes in time** |
| [![Marimba window with twelve wooden bars, carved knobs, effects and a keyboard](docs/screens/wood.jpg)](docs/screens/wood.jpg) | [![Scene grid with seven song parts; one is playing and the next is waiting for the bar](docs/screens/scenes.jpg)](docs/screens/scenes.jpg) |
| Twelve redrawn synthesizers, 144 new sounds, modulation cables and guided invention. | Try another order for the parts and record it into the arrangement. |
| **Tune a recorded voice** | **Write lyrics line by line** |
| [![Voice tuner with twelve notes on their keys, onsets on the grid and buttons for a second voice](docs/screens/tuner.jpg)](docs/screens/tuner.jpg) | [![Lyric workshop with syllable, rhyme and originality measures, and a button to ask for another line](docs/screens/workshop.jpg)](docs/screens/workshop.jpg) |
| Move notes and syllables, compare before and after, and build a second voice. The recording never changes. | An optional local engine drafts lyrics and sings them. Every line says who wrote it. Hebrew is experimental. |

The lyric and song engine is optional. It needs a separate installation and an NVIDIA graphics card, and it never runs on the public page.

### New in 0.5.0

| Play the drums on the picture | Place recorded players on a stage |
| --- | --- |
| [![Maple drum kit in a wooden studio with movable overhead, close and room microphones, and tuning, mix and microphone knobs](docs/screens/drums.jpg)](docs/screens/drums.jpg) | [![Six violins on an opera stage with four articulations, a response curve and a keyboard coloured by recorded note](docs/screens/stage.jpg)](docs/screens/stage.jpg) |
| Strike a piece, tune it, choose another recording or drag a microphone closer. 17 kit styles and 40 grooves. | Drag the player to change pan, distance and tone. Choose how it is played and press its pedals. |
| **Patch six operators** | **Mix four sounds in orbit** |
| [![Six brass portholes showing live waveforms joined by light beams around the algorithm](docs/screens/operator.jpg)](docs/screens/operator.jpg) | [![Four planets orbiting a live waveform above an aurora](docs/screens/horizon.jpg)](docs/screens/horizon.jpg) |
| Drag inside a porthole for level and ratio. Pull a cable from its ring to connect two operators. | Drag inside the rings to blend four layers. |

Every built-in instrument has a window like these, and an [illustrated manual](docs/MANUAL.md) explains each one. The studio also brings 42 recorded instruments and eight drum and percussion sets ([sources and licences](docs/LIBRERIAS.md)), your own samples and SFZ libraries, FL Studio and Cubase project import, and [«Donde termina la noche»](docs/screens/song-05.jpg), an original demonstration song you can take apart. On Windows, the local edition can play the VST3 plugins installed on that computer.

[Options](docs/screens/options.jpg) · [Start gallery](docs/screens/start-05.jpg) · [Neón](docs/screens/neon.jpg) · [Válvula](docs/screens/valve.jpg)

### New in 0.4.0

| Compare two versions | Harmonize a melody |
| --- | --- |
| [![Version comparison listing the changes in notes, mix and lyrics, with a before and after listening switch](docs/screens/compare.jpg)](docs/screens/compare.jpg) | [![Three chord proposals for a lead melody in C minor, each with its share of matching notes](docs/screens/harmony.jpg)](docs/screens/harmony.jpg) |
| Save a version, change the song, then read what is different and switch between both by ear. | Three harmonies scored against your notes. Hear each one under the melody before placing it. |

An open microphone also remembers its last minute, so a good line survives even if nothing was recording. **Exportar** can write a [DAWproject](https://github.com/bitwig/dawproject) file for Cubase, Studio One or Bitwig Studio.

[See the optional generator panel](docs/screens/generate.jpg) · [Recording guide](docs/GRABAR_TU_VOZ.md) · [Compatibility notes](docs/PARIDAD.md)

## Phone tour

Want to start with a synth sound? Open **Estilos** and scroll to the search field. Type `synth` to find eight styles, including Synthwave, Outrun and Dreamwave. The cards show each tempo before you choose.

<p align="center">
  <a href="docs/screens/mobile-start.jpg"><img src="docs/screens/mobile-start.jpg" width="300" alt="All four start tabs in two rows, with Estilos selected and the tempo, key and start controls visible"></a>
  <a href="docs/screens/mobile-browse.jpg"><img src="docs/screens/mobile-browse.jpg" width="300" alt="Style search for synth showing complete cards with tempo labels, including Synthwave, Outrun and Dreamwave"></a>
</p>

For a [blank session](docs/screens/mobile-blank.jpg), choose **En blanco → Empezar en blanco**. You get ten tracks at 110 BPM. Swipe the lower tab strip sideways for more editing tools.

*Nova DAW 0.3.0 · Browser captures at 390 × 844 CSS pixels, 27 December 2026. The screenshots use a clean profile and the built-in catalog.*

## Run locally

Use a current Node.js installation. The studio and its tests require no package installation.

```sh
git clone https://github.com/LiriothTeltanion/NovaDAW-Studio.git
cd NovaDAW-Studio
npm test
npm start
```

Open [127.0.0.1:5180](http://127.0.0.1:5180/). The server binds to loopback. Set the `PORT` environment variable if that port is occupied. A local HTTP server is required for the source modules.

### Choose where your project lives

<p align="center"><sub>Refined mechanical illustration, V2.</sub></p>
<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screens/chapters/v2/portable-still.svg">
    <img src="docs/screens/chapters/v2/portable.svg" width="100%" alt="Illustrative project, package and import cards show how clips and audio can move between devices. Refined dimensional V2 with a mechanical teaching animation; concept illustration.">
  </picture>
</p>
<p align="center"><sub>Earlier V1 study, preserved.</sub></p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screens/chapters/portable-still.svg">
    <img src="docs/screens/chapters/portable.svg" width="100%" alt="Illustrative project, package and import cards show how clips and audio can move between devices.">
  </picture>
</p>

| Edition | What works | Where data goes |
| --- | --- | --- |
| Static web | Arrange, synthesize, mix and download exports | Browser storage and files you download. Companion APIs are disabled. |
| Local server | The web editor plus local disk snapshots and optional separately configured tools | The local browser profile and the server's local data folder |
| Single HTML | A portable editor with embedded artwork and audio workers | Local files and browser storage when available. Save a portable copy before closing. |

Microphone and MIDI depend on browser support, hardware and permission. Browser data belongs to the current origin and profile. Clearing site data can remove unsaved projects. Keep an exported package. A reference track remains local and is excluded from the package.

The optional local integrations require separate installations and configuration. They are not bundled. The web editor does not contact a model server on the visitor's machine. See [the example configuration](nova-engines.example.json) before enabling companion tools.

## 🛠 Inside the studio

<p align="center"><sub>Refined mechanical illustration, V2.</sub></p>
<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screens/chapters/v2/mixer-still.svg">
    <img src="docs/screens/chapters/v2/mixer.svg" width="100%" alt="Illustrative mixer with faders and animated meters for channels and the master bus. This is not recorded audio. Refined dimensional V2 with a mechanical teaching animation; concept illustration.">
  </picture>
</p>
<p align="center"><sub>Earlier V1 study, preserved.</sub></p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screens/chapters/mixer-still.svg">
    <img src="docs/screens/chapters/mixer.svg" width="100%" alt="Illustrative mixer with faders and animated meters for channels and the master bus. This is not recorded audio.">
  </picture>
</p>

```mermaid
flowchart LR
    A[Patterns and clips] --> B[Timeline]
    B --> C[Sequencer]
    C --> D[Synths and samples]
    D --> E[Channels and groups]
    E --> F[Master]
    F --> G[Live playback]
    F --> H[Offline WAV]
    B --> I[MIDI]
    B <--> J[IndexedDB]
```

- [Project normalization](js/project.js) migrates older pattern lists to explicit sections, clips and audio takes. Loading the migrated document again must preserve it.
- [Arrangement edits](js/arrange.js) and [automation lanes](js/lanes.js) update positions together. [The sequencer](js/audio/sequencer.js) schedules live and offline playback.
- [Exports](js/exporting.js) keep a nonlinearly processed group together. Compressing each drum separately changes the result, so an affected group is delivered as a single stem.
- [Harmony](js/harmonize.js) scores the chords of the key against each bar and finds the best path. [Comparison](js/compare.js) turns two project files into sentences. Both are pure functions with tests.
- [Hosting rules](js/runtime.js) keep local disk backups and model requests away from the static edition.

## Verification and limits

Run `node --test tests/` for regression coverage of editing, imports, older formats, routing, timing and portable packages. A synthetic project exercises all eight legacy pattern slots. The [hosting tests](tests/hosting.test.js) check that install shortcuts stay inside the application path.

The 0.3.0 browser checks covered a clean profile, desktop and phone layouts, portable file reopening, a synthetic reference, group processing and offline loading. The 0.4.0 checks covered comparing and restoring a version, the three harmonies, a rescued take from a synthetic microphone, the light theme, a 390-pixel phone layout, and a DAWproject file validated against its published schema. That file has not been opened in Cubase, Studio One or Bitwig Studio yet. A real MIDI controller, microphone latency and subjective sound quality still require a hardware listening session. A wide screen makes detailed arrangement editing easier.

Built with AI-assisted tooling; I reviewed, tested and can explain every change.

### Phone layout · 27 December 2026

[Earlier phone view](docs/screens/phone.jpg) · The older picker clipped the last tab and compressed the style cards. The [current phone tour](#phone-tour) shows the revised layout.

The opening panel keeps the style tabs, tempo, key and start button in view. On small screens the tabs wrap into two columns. Scroll down through the complete songs or search the full collection. The selected tab receives keyboard focus when the panel opens on a phone. On desktop the current style keeps focus.

The browser checks used 320 × 720, 390 × 844, 844 × 390 and 1440 × 900 viewports. They covered initial focus, all four tab bounds, style search, an empty result and opening a blank session. Microphone, MIDI and playback were outside this visual check.

---

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/LiriothTeltanion/LiriothTeltanion/bf431e9359c02235126bd863726f793f1b528e57/assets/brand/kc-lt-signature-v3b-on-dark.svg">
    <img src="https://raw.githubusercontent.com/LiriothTeltanion/LiriothTeltanion/bf431e9359c02235126bd863726f793f1b528e57/assets/brand/kc-lt-signature-v3b-on-light.svg" width="160" alt="Kevin Cusnir / Lirioth Teltanion signature">
  </picture>
</div>
