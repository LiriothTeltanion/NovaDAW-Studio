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

Every exported format carries title, artist and cover. The WAV has them, with tempo and key, in an `id3 ` chunk after the sound (1400 × 1400 cover), the FLAC in its Vorbis comment and picture blocks, and the small file («Ligero») in its own tags with an 800 × 800 cover. The samples do not change. A WAV of a song without a cover comes out byte for byte as before. `js/cover/tags.js` also writes MP3 tags (ID3v2.4).

## Covers made of layers

A layered cover (`family: 'mix'`) is ten independent choices: meaning, composition, drawings, place, ground, print, light, wear, frame and the shape of the title. Colours and letters come on top. Everything is painted from code and from the app's own drawings.

| File | What it holds |
| --- | --- |
| `js/cover/themes.js` | Words in Spanish, English and Hebrew, and the themes they speak of. Each theme has drawings for a literal, a metaphorical and an abstract picture. No network. |
| `js/cover/names.js` | The things and the places that a title or the words name, and the drawing or composition that shows them. |
| `js/cover/symbols.js` | 187 drawings on a 100 × 100 grid, in four roles of colour. |
| `js/cover/layouts.js` | 50 printed compositions, each with the principle behind it, the places and the kinds of music that suit it. |
| `js/cover/worlds.js` | 13 deep places (sea, mountains, dunes, wet street, room, above the clouds, under water, a planet, field, forest, studio, square, storm) with sky, distance, ground, shadow and reflection. |
| `js/cover/solid.js` | Five materials (volume, stone, chrome, backlight, glass): the drawing becomes a height map and the light of the place falls on it. |
| `js/cover/mix-paint.js` | 15 ways of printing, 18 places, 7 lights, 8 kinds of wear and 8 frames. |
| `js/cover/mix.js` | What gets along with what (`agrees`), the choice with a seed (`mixFor`) and the sentence that explains it (`whyOf`). |
| `js/cover/prompt.js`, `scripts/cover-engine.mjs` | The same reading of the song as an order for an image model on this computer, when there is one. |

The literal cover always shows what the title names. When the title names nothing, or is only «Canción 4», it shows what the words repeat. Two things in one title make one picture: «Barrio de arena» is a building standing in the dunes. `whyOf` tells which word chose the drawing and which one the place. `tests/cover-names.test.js` checks a hundred titles in the three languages, and that three lyrics turn one song into three different places.

The compositions come from principles of record design (scale, emptiness, repetition, one colour, an object out of place), never from a record. `tooClose` in `mix.js` vetoes the combinations of drawing, composition and colour that would remind people of a famous cover. Add to that list before adding a drawing that could complete one.

The title can stand straight, bend, be cut, echo, climb, stand on its side or go behind the drawing. A drawing may only cover the lower 40 % of the letters, because people read the upper half. When no ink reaches a contrast of 4.5, a flat cover gets a clean line around the letters or a band from edge to edge, and a deep place gets darker or lighter towards the words. There are no boxes behind a title.

## Pictures and titles

A photograph, or a scene drawn by an image model, shares the page with the title. `js/cover/subject.js` finds what is in it: what departs from the colour its own row would have (sky, ground and water change upwards, not sideways), as a grid of 48 × 48. It also finds the rounded or torn rim of a photographed sheet of paper, which is cut off. `js/cover/seat.js` then tries places, sides and sizes for the title, and moves or scales the picture under it; the empty bands around the subject stretch little by little, never the subject. It happens once, when the picture is put, and only if the title is not pinned; «Dejar libre el motivo» turns it off. Covers saved before this have no `photo.clear` and look the same.

## Video

`js/cover/motion.js` moves the same layers and `js/cover/alive.js` adds what makes them breathe. A picture is split in two planes, the subject and the scene with its hole filled row by row. Near rows travel more than far ones, lights bloom with the kick drum, a breath of light crosses the page, mist drifts, and the words of the title decide whether there is rain, snow, embers, water, stars or petals (a photograph of your own only gets dust in the light). Everything is a whole number of turns per loop, so the last frame meets the first. With reduced motion, the preview only changes its light, slowly.

`js/cover/mp4.js` writes the MP4. Where the browser has WebCodecs, every frame is coded one by one, so the loop has no lost frames and its end meets its beginning; the sound track starts after the 1024 samples that the AAC coder puts first. Other browsers record the canvas in real time.

## Repetition

One proposal in three is a composition of the house; the rest are layered. Compositions change places with their neighbours from song to song, and those of the last six saved songs wait. The five that people recognise at once (seal, chrome, loom, cuttings, portrait) can be built in four to six ways (`take`, in `js/cover/families-takes.js`; 0 is the first one and is not written in the file). A test walks every style and fails when a composition reaches 4 % of the proposals.

## An image model on this computer

Optional. The local server reads `nova-engines.json` (ignored by Git):

```json
{ "gpuLock": "path/to/the.lock", "cover": { "python": "path/to/python", "script": "path/to/generate.py", "model": "Name shown to people" } }
```

The script gets `--job-file` with `{ "jobs": [{ "id", "prompt", "output", "width", "height", "seed" }] }` and writes a PNG. The server waits while somebody else holds the lock and never removes a lock it did not create. The order draws what the title or the words name, in the place they name (`js/cover/scene-words.js` reads places, seasons, hours, weather, colours, numbers and set phrases in Spanish, English and Hebrew), with the style, the mood and the colours of the cover. This kind of model has no list of things to avoid, and mentioning letters tends to bring them in, so the order only describes a deserted place with bare surfaces. It never carries the title, the artist or a word of the song. The app writes the title itself.

## Typefaces

Twenty-two families, all under the SIL Open Font License 1.1, inside the app: see `art/type/OFL.txt`. Families without Hebrew have a companion that has it.
