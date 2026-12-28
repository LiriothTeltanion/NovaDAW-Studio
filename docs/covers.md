# Covers

Every composition is drawn by the app from a small summary of the song: its energy, its rhythm, its tune, its parts, its key and its words. The same recipe always paints the same picture.

## What the shops ask for

Read on their own pages on 2026-12-28. Check again before a release: they change.

| Shop | Size | Files | Other rules |
| --- | --- | --- | --- |
| [Apple Music for Artists](https://artists.apple.com/support/1120-cover-art) | square, at least 4000 × 4000 | JPG, PNG or GIF | Only the artist and the title as text. No blurry pictures, web addresses, logos, prices, dates or barcodes. |
| [Spotify for Artists](https://support.spotify.com/artists/article/cover-art-requirements) | square, 640 to 10000 pixels | TIFF, PNG or JPG | sRGB, 24 bits, without an embedded colour profile or orientation data. |

Distributors add rules of their own. The pages of DistroKid and TuneCore could not be read that day, so nothing here speaks for them.

The studio writes 4000 × 4000, 3000 × 3000, 1080 × 1920, 1920 × 1080 and 640 × 640. A canvas paints in sRGB and writes neither camera nor place.

## Sounds

An exported WAV carries title, artist, tempo, key and a 1400 × 1400 cover in an `id3 ` chunk after the sound. The samples do not change. A song without a cover comes out byte for byte as before. `js/cover/tags.js` also writes MP3 (ID3v2.4) and FLAC (Vorbis comment and picture).

## Covers made of layers

A layered cover (`family: 'mix'`) is ten independent choices: meaning, composition, drawings, place, ground, print, light, wear, frame and the shape of the title. Colours and letters come on top. Everything is painted from code and from the app's own drawings.

| File | What it holds |
| --- | --- |
| `js/cover/themes.js` | Words in Spanish, English and Hebrew, and the themes they speak of. Each theme has drawings for a literal, a metaphorical and an abstract picture. No network. |
| `js/cover/symbols.js` | 135 drawings on a 100 × 100 grid, in four roles of colour. |
| `js/cover/layouts.js` | 50 compositions, each with the principle behind it, the places and the kinds of music that suit it. |
| `js/cover/mix-paint.js` | 15 ways of printing, 18 places, 7 lights, 8 kinds of wear and 8 frames. |
| `js/cover/mix.js` | What gets along with what (`agrees`), the choice with a seed (`mixFor`) and the sentence that explains it (`whyOf`). |
| `js/cover/prompt.js`, `scripts/cover-engine.mjs` | The same reading of the song as an order for an image model on this computer, when there is one. |

The compositions come from principles of record design (scale, emptiness, repetition, one colour, an object out of place), never from a record. `tooClose` in `mix.js` vetoes the combinations of drawing, composition and colour that would remind people of a famous cover. Add to that list before adding a drawing that could complete one.

The title can stand straight, bend, be cut, echo, climb, stand on its side or go behind the drawing. A drawing may only cover the lower 40 % of the letters, because people read the upper half. When no ink reaches a contrast of 4.5 the words get a printed label.

## Video

`js/cover/mp4.js` writes the MP4. Where the browser has WebCodecs, every frame is coded one by one, so the loop has no lost frames and its end meets its beginning; the sound track starts after the 1024 samples that the AAC coder puts first. Other browsers record the canvas in real time.

## An image model on this computer

Optional. The local server reads `nova-engines.json` (ignored by Git):

```json
{ "gpuLock": "path/to/the.lock", "cover": { "python": "path/to/python", "script": "path/to/generate.py", "model": "Name shown to people" } }
```

The script gets `--job-file` with `{ "jobs": [{ "id", "prompt", "output", "width", "height", "seed" }] }` and writes a PNG. The server waits while somebody else holds the lock and never removes a lock it did not create. Orders ask for no words, no logos and no people; the app writes the title itself.

## Typefaces

Twenty-two families, all under the SIL Open Font License 1.1, inside the app: see `art/type/OFL.txt`. Families without Hebrew have a companion that has it.
