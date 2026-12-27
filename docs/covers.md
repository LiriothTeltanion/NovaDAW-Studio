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

## Typefaces

Twelve families under the SIL Open Font License 1.1, inside the app: see `art/type/OFL.txt`.
