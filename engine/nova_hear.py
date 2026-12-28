"""Writes down the words sung in some audio files, with their seconds. Everything stays on this computer.

Usage: python nova_hear.py <order.json>
  { "model": folder, "device": "cuda" | "cpu", "threads": 4, "language": "he", "files": [...] }
Prints lines that start with "@@ " followed by JSON: progress, and a last one with "result".
"""
import json
import os
import pathlib
import sys

sys.stdout.reconfigure(encoding="utf-8")


def say(**what):
    print("@@ " + json.dumps(what, ensure_ascii=False), flush=True)


def libraries():
    """The card's libraries come as Python packages, and Windows has to be told where they are."""
    if os.name != "nt":
        return
    for base in sys.path:
        for folder in pathlib.Path(base or ".").glob("nvidia/*/bin"):
            os.add_dll_directory(str(folder))
            os.environ["PATH"] = f"{folder}{os.pathsep}{os.environ.get('PATH', '')}"


def main(path):
    order = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    os.environ["HF_HUB_OFFLINE"] = "1"
    libraries()
    from faster_whisper import WhisperModel

    say(step="Escuchando la letra", fraction=0.985)
    card = order.get("device") != "cpu"
    model = WhisperModel(order["model"], device="cuda" if card else "cpu", compute_type="int8_float16" if card else "int8", cpu_threads=int(order.get("threads", 4)), local_files_only=True)
    heard = []
    for i, file in enumerate(order["files"]):
        say(step="Escuchando la letra", note=f"Toma {i + 1} de {len(order['files'])}", fraction=0.985)
        # No prompt with the lyric: it would hear what it expects instead of what is sung.
        segments, _ = model.transcribe(file, language=order.get("language"), beam_size=5, vad_filter=False, word_timestamps=True, condition_on_previous_text=False)
        heard.append([{"text": w.word.strip(), "start": round(w.start, 2), "end": round(w.end, 2)} for s in segments for w in s.words or []])
    say(result=heard)


if __name__ == "__main__":
    main(sys.argv[1])
