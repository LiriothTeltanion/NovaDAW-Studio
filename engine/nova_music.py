"""Music worker of Nova DAW: writes songs with ACE-Step 1.5 (MIT licence), several takes per load.

Usage: python nova_music.py <order.json>
The order names the ACE-Step folder, the task and an output folder. Progress goes to standard output as lines
that start with "@@ " followed by JSON. It never plays sound and never downloads anything.
"""
import gc
import json
import os
import pathlib
import sys
import time


def say(**what):
    print("@@ " + json.dumps(what, ensure_ascii=False), flush=True)


def fail(code, text):
    say(result={"ok": False, "code": code, "error": str(text)[:400]})
    return 1


def main(path):
    order = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    root = pathlib.Path(order["project"]).resolve()
    out = pathlib.Path(order["output"]).resolve()
    out.mkdir(parents=True, exist_ok=True)
    threads = str(int(order.get("threads", 4)))
    os.environ.update({
        "HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1", "PYTHONUTF8": "1", "TOKENIZERS_PARALLELISM": "false",
        "OMP_NUM_THREADS": threads, "MKL_NUM_THREADS": threads, "ACESTEP_VAE_DECODE_CHUNK_SIZE": "64",
    })
    model = order.get("model", "acestep-v15-turbo")
    if not (root / "checkpoints" / model).is_dir():
        return fail("model", f"missing model {model}")
    sys.path.insert(0, str(root))
    say(step="Cargando el modelo", fraction=0.02)
    import torch

    torch.set_num_threads(int(threads))
    if not torch.cuda.is_available():
        return fail("card", "no CUDA card")
    # Stay inside what is really free. Past that Windows moves the model to ordinary memory without a word and a take
    # that needs one minute needs ten; with a limit, PyTorch gives back what it keeps in reserve instead.
    free, total = torch.cuda.mem_get_info()
    torch.cuda.set_per_process_memory_fraction(max(0.3, min(1.0, (free - 350 * 1024 ** 2) / total)))
    from acestep.handler import AceStepHandler
    from acestep.inference import GenerationConfig, GenerationParams, generate_music

    started = time.time()
    dit = AceStepHandler()
    status = dit.initialize_service(project_root=str(root), config_path=model, device="cuda", offload_to_cpu=True)
    if isinstance(status, tuple) and len(status) > 1 and status[1] is False:
        return fail("load", status[0])

    task = order.get("task", "song")
    planner = None
    # The planner only takes part when writing from nothing: the other tasks follow the audio they are given.
    if task == "song" and order.get("planner") and (root / "checkpoints" / order["planner"]).is_dir():
        from acestep.llm_inference import LLMHandler

        planner = LLMHandler()
        ready = planner.initialize(checkpoint_dir=str(root / "checkpoints"), lm_model_path=order["planner"], backend="pt", device="cuda", offload_to_cpu=True)
        if isinstance(ready, tuple) and len(ready) > 1 and ready[1] is False:
            planner = None
    loaded = round(time.time() - started, 1)

    song = order["song"]
    common = dict(
        caption=song["caption"], lyrics=song["lyrics"], instrumental=bool(song.get("instrumental")),
        bpm=int(song["bpm"]), keyscale=song["keyscale"], timesignature=str(song.get("meter", "4")),
        vocal_language=song.get("language", "unknown"), inference_steps=int(order.get("steps", 8)), shift=3.0,
    )
    if task == "song":
        common.update(task_type="text2music", duration=float(song["seconds"]), thinking=planner is not None,
                      use_cot_caption=False, use_cot_metas=False, use_cot_language=False)
        if order.get("reference"):
            common["reference_audio"] = order["reference"]
    elif task == "cover":
        common.update(task_type="cover", src_audio=order["source"], audio_cover_strength=float(order.get("strength", 0.7)), thinking=False)
        if order.get("reference"):
            common["reference_audio"] = order["reference"]
    elif task == "repaint":
        common.update(task_type="repaint", src_audio=order["source"], repainting_start=float(order["start"]),
                      repainting_end=float(order["end"]), chunk_mask_mode="explicit", thinking=False)
    else:
        return fail("task", f"unknown task {task}")
    known = set(GenerationParams.__dataclass_fields__)
    common = {k: v for k, v in common.items() if k in known}

    seeds = [int(s) for s in order["seeds"]]
    takes = []
    for i, seed in enumerate(seeds):
        base = 0.08 + 0.9 * i / len(seeds)
        span = 0.9 / len(seeds)
        say(step=f"Toma {i + 1} de {len(seeds)}", take=i + 1, of=len(seeds), fraction=base)

        def progress(ratio, desc=None, **_):
            say(step=f"Toma {i + 1} de {len(seeds)}", take=i + 1, of=len(seeds), fraction=round(base + span * max(0.0, min(1.0, float(ratio or 0))), 3))

        gc.collect()
        torch.cuda.empty_cache()
        t = time.time()
        res = generate_music(dit, planner, GenerationParams(**common, seed=seed),
                             GenerationConfig(batch_size=1, audio_format="wav", use_random_seed=False, seeds=[seed]),
                             save_dir=str(out / f"obra-{i + 1}"), progress=progress)
        if not res.success or not res.audios:
            if takes:
                continue  # keep what already came out well
            return fail("generate", getattr(res, "error", None) or res.status_message)
        name = f"toma-{i + 1}.wav"
        pathlib.Path(res.audios[0]["path"]).replace(out / name)
        takes.append({"file": name, "seed": seed, "seconds": round(time.time() - t, 1)})
        say(ready=name, step=f"Toma {i + 1} de {len(seeds)}", fraction=base + span)
    peak = round(torch.cuda.max_memory_allocated() / 1024 ** 3, 2)
    say(result={"ok": True, "takes": takes, "load": loaded, "vram": peak, "planner": planner is not None, "model": model})
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1]))
    except Exception as error:  # the page needs a reason, the log keeps the detail
        import traceback

        traceback.print_exc()
        code = "memory" if "out of memory" in str(error).lower() else "crash"
        sys.exit(fail(code, error))
