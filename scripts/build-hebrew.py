"""Turns the Hebrew list of wordfreq (CC BY-SA 4.0, see js/engine/LICENSE-hebrew-words.txt) into the small one the lyric
tools read: words people really write, without the ones that are another word plus prefixes, each as «how many letters it
shares with the one before» and the rest.

Usage: python -I scripts/build-hebrew.py <wordfreq wheel>
"""
import gzip
import pathlib
import re
import sys
import zipfile

RARE = 740  # hundredths of a power of ten: 740 is a word in every 25 million
PREFIXES = "והבלכמש"


def unpack(raw):
    """The few kinds of MessagePack value that file uses."""
    at = 0

    def take(n):
        nonlocal at
        at += n
        return raw[at - n:at]

    def value():
        b = take(1)[0]
        if b < 0x80:
            return b
        if 0x80 <= b <= 0x8F:
            return {value(): value() for _ in range(b & 15)}
        if 0x90 <= b <= 0x9F:
            return [value() for _ in range(b & 15)]
        if b in (0xDC, 0xDD):
            return [value() for _ in range(int.from_bytes(take(2 if b == 0xDC else 4), "big"))]
        if 0xA0 <= b <= 0xBF or b in (0xD9, 0xDA):
            return take(b & 31 if b <= 0xBF else int.from_bytes(take(b - 0xD8), "big")).decode("utf-8")
        raise ValueError(f"unexpected byte {b:#x}")

    return value()


def main(wheel):
    bins = unpack(gzip.decompress(zipfile.ZipFile(wheel).read("wordfreq/data/large_he.msgpack.gz")))[1:]
    words = {w.replace("׳", "'") for level, group in enumerate(bins) if level <= RARE for w in group}
    words = {w for w in words if re.fullmatch("[א-ת][א-ת']+", w)}
    kept = set()
    for w in sorted(words, key=lambda w: (len(w), w)):
        if not any(len(w) - n >= 2 and all(c in PREFIXES for c in w[:n]) and w[n:] in kept for n in (1, 2, 3)):
            kept.add(w)
    rows, last = [], ""
    for w in sorted(kept):
        n = 0
        while n < min(len(w), len(last), 9) and w[n] == last[n]:
            n += 1
        rows.append(f"{n}{w[n:]}")
        last = w
    out = pathlib.Path(__file__).resolve().parent.parent / "js" / "engine" / "hebrew-words.txt"
    out.write_text("".join(rows), encoding="utf-8", newline="")
    print(f"{len(words)} words, {len(kept)} kept, {out.stat().st_size // 1024} KB")


main(sys.argv[1])
