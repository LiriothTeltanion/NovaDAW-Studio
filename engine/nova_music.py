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


class Plans:
    """Answers with the plans the planner already wrote, so that it does not have to stay loaded while the song is sung."""

    llm_initialized = True

    def __init__(self):
        self.now = None

    def generate_with_stop_condition(self, **_):
        return self.now


def write_plans(planner, handler, generate, orders):
    """Run the planner alone, once per take. `handler` never sings here: it only lends its bookkeeping."""
    plans = []
    ask = planner.generate_with_stop_condition

    def keep(**wanted):
        plans[-1] = ask(**wanted)
        return plans[-1]

    planner.generate_with_stop_condition = keep
    handler.generate_music = lambda **_: {"success": False, "error": "planned"}
    for i, (params, config) in enumerate(orders):
        say(step=f"Planeando la toma {i + 1} de {len(orders)}", fraction=round(0.05 + 0.4 * i / len(orders), 3))
        plans.append(None)
        generate(handler, planner, params, config, save_dir=None)
        if not (plans[-1] or {}).get("success"):
            plans[-1] = None  # that take is sung without a plan
    return plans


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
    # What is reserved on the card also counts as memory of the whole computer, so it starts with what a song needs.
    free, total = torch.cuda.mem_get_info()
    most = max(0.3, min(1.0, (free - 350 * 1024 ** 2) / total))
    enough = 6.2 if float(order["song"].get("seconds", 0)) <= 180 else 7.5  # GB; a song of two minutes and a half peaks at 5.7
    torch.cuda.set_per_process_memory_fraction(min(most, enough * 1024 ** 3 / total))
    from acestep.handler import AceStepHandler
    from acestep.inference import GenerationConfig, GenerationParams, generate_music

    started = time.time()
    task = order.get("task", "song")
    planned = task == "song" and bool(order.get("planner")) and (root / "checkpoints" / str(order.get("planner"))).is_dir()

    song = order["song"]
    common = dict(
        caption=song["caption"], lyrics=song["lyrics"], instrumental=bool(song.get("instrumental")),
        bpm=int(song["bpm"]), keyscale=song["keyscale"], timesignature=str(song.get("meter", "4")),
        vocal_language=song.get("language", "unknown"), inference_steps=int(order.get("steps", 8)), shift=3.0,
    )
    if task == "song":
        common.update(task_type="text2music", duration=float(song["seconds"]), thinking=planned,
                      use_cot_caption=False, use_cot_metas=False, use_cot_language=False)
        for ours, theirs in (("wander", "lm_temperature"), ("obey", "lm_cfg_scale")):  # how freely the planner reads the lyric
            if order.get(ours):
                common[theirs] = float(order[ours])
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
    orders = [(GenerationParams(**common, seed=seed), GenerationConfig(batch_size=1, audio_format="wav", use_random_seed=False, seeds=[seed])) for seed in seeds]
    # One model at a time. Planning every take first and letting the planner go halves the memory of a song.
    plans = [None] * len(seeds)
    if planned:
        from acestep.llm_inference import LLMHandler

        planner = LLMHandler()
        ready = planner.initialize(checkpoint_dir=str(root / "checkpoints"), lm_model_path=order["planner"], backend="pt", device="cuda", offload_to_cpu=True)
        if not (isinstance(ready, tuple) and len(ready) > 1 and ready[1] is False):
            plans = write_plans(planner, AceStepHandler(), generate_music, orders)
        planner.unload()
        del planner
        gc.collect()
        torch.cuda.empty_cache()
    say(step="Cargando la voz", fraction=0.46 if planned else 0.04)
    dit = AceStepHandler()
    status = dit.initialize_service(project_root=str(root), config_path=model, device="cuda", offload_to_cpu=True)
    if isinstance(status, tuple) and len(status) > 1 and status[1] is False:
        return fail("load", status[0])
    # Its reader of words comes in half precision and waits in memory at twice that size for nothing.
    if getattr(dit, "text_encoder", None) is not None:
        dit.text_encoder.to(dit.dtype)
        gc.collect()
    loaded = round(time.time() - started, 1)

    first = 0.5 if planned else 0.08
    takes = []
    for i, (seed, (params, config)) in enumerate(zip(seeds, orders)):
        span = (0.98 - first) / len(seeds)
        base = first + span * i
        say(step=f"Toma {i + 1} de {len(seeds)}", take=i + 1, of=len(seeds), fraction=round(base, 3))

        def progress(ratio, desc=None, **_):
            say(step=f"Toma {i + 1} de {len(seeds)}", take=i + 1, of=len(seeds), fraction=round(base + span * max(0.0, min(1.0, float(ratio or 0))), 3))

        script = Plans() if plans[i] else None
        if script:
            script.now = plans[i]
        else:
            params.thinking = False
        gc.collect()
        torch.cuda.empty_cache()
        t = time.time()
        for wider in (False, True):
            if wider:  # a long song may need more of the card than usual
                torch.cuda.set_per_process_memory_fraction(most)
            res = generate_music(dit, script, params, config, save_dir=str(out / f"obra-{i + 1}"), progress=progress)
            if (res.success and res.audios) or "memory" not in str(getattr(res, "error", "") or res.status_message).lower():
                break
        if not res.success or not res.audios:
            if takes:
                continue  # keep what already came out well
            return fail("generate", getattr(res, "error", None) or res.status_message)
        name = f"toma-{i + 1}.wav"
        pathlib.Path(res.audios[0]["path"]).replace(out / name)
        takes.append({"file": name, "seed": seed, "seconds": round(time.time() - t, 1)})
        say(ready=name, step=f"Toma {i + 1} de {len(seeds)}", fraction=round(base + span, 3))
    peak = round(torch.cuda.max_memory_allocated() / 1024 ** 3, 2)
    say(result={"ok": True, "takes": takes, "load": loaded, "vram": peak, "planner": any(plans), "model": model})
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1]))
    except Exception as error:  # the page needs a reason, the log keeps the detail
        import traceback

        traceback.print_exc()
        code = "memory" if "out of memory" in str(error).lower() else "crash"
        sys.exit(fail(code, error))
