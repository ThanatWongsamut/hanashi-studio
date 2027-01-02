"""Render one saved Japanese passage per synthetic voice reference on a local GPU."""
import argparse
import contextlib
import hashlib
import json
import os
from pathlib import Path
import random
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[2]
RUNTIME = ROOT / ".studio-voice"


def passage(episode, first, last):
    lines = episode["lines"]
    ids = [line["id"] for line in lines]
    if len(ids) != len(set(ids)):
        raise ValueError("Each line needs a distinct ID.")
    # The two endpoints are also used in the take's filename.
    if any(c in value for value in (first, last) for c in ("/", "\\", "\0")):
        raise ValueError("Use line IDs without path separators.")
    if first not in ids or last not in ids:
        raise ValueError("Select line IDs from the saved script.")
    start, end = ids.index(first), ids.index(last) + 1
    if start >= end:
        raise ValueError("Select a consecutive range in script order.")
    readings = []
    for line in lines[start:end]:
        reading = line.get("reading")
        if not isinstance(reading, str) or not reading.strip():
            raise ValueError(f"Missing pronunciation for line {line['id']}.")
        readings.append(reading)
    return ids[start:end], "".join(readings)


def publish_take(target, wave, data, write_audio):
    """Stage both files, then publish the WAV last without replacing either name."""
    sidecar = target.with_suffix(".json")
    with tempfile.TemporaryDirectory(dir=target.parent) as directory:
        audio = Path(directory) / "take.wav"
        metadata = Path(directory) / "take.json"
        write_audio(audio, wave, data["rate"], subtype="FLOAT")
        metadata.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        # Another audition may have finished while this one was rendering.
        os.link(metadata, sidecar)
        try:
            os.link(audio, target)
        except OSError:
            with contextlib.suppress(FileNotFoundError):
                if sidecar.samefile(metadata):
                    sidecar.unlink()
            raise


def load_engine(engine, torch):
    models = RUNTIME / "models"
    if engine == "qwen":
        from qwen_tts import Qwen3TTSModel
        model = Qwen3TTSModel.from_pretrained(
            str(models / "Base"), device_map="cuda:0", dtype=torch.bfloat16,
            attn_implementation="sdpa")
        settings = dict(language="Japanese", max_new_tokens=650, temperature=0.85)

        def render(text, ref, transcript):
            waves, rate = model.generate_voice_clone(
                text=text, ref_audio=str(ref), ref_text=transcript, **settings)
            return waves[0], rate

    elif engine == "vox":
        from voxcpm import VoxCPM
        model = VoxCPM.from_pretrained("openbmb/VoxCPM2", local_files_only=True,
                                       load_denoiser=False, optimize=False, device="cuda")
        settings = dict(cfg_value=2.0, inference_timesteps=12, max_len=700, normalize=False)

        def render(text, ref, transcript):
            wave = model.generate(text=text, prompt_wav_path=str(ref), prompt_text=transcript,
                                  **settings)
            return wave, model.tts_model.sample_rate

    else:
        sys.path.insert(0, str(RUNTIME / "fish-speech"))
        from loguru import logger
        logger.remove()
        from fish_speech.models.text2semantic import inference as fish
        folder = models / "Fish"
        model, decode = fish.init_model(folder, "cuda", torch.bfloat16, compile=False)
        # The decoder allocates its KV cache on the first call. These short
        # passages and their references fit in a fraction of the model window.
        # Fish reserves 2048 positions for the response alone.
        model.config.max_seq_len = min(model.config.max_seq_len, 4096)
        codec = fish.load_codec_model(folder / "codec.pth", "cuda", torch.bfloat16)
        settings = dict(top_p=0.86, top_k=30, temperature=0.8, max_new_tokens=1050,
                        chunk_length=1024)

        @torch.inference_mode()
        def render(text, ref, transcript):
            tokens = fish.encode_audio(ref, codec, "cuda").cpu()
            result = fish.generate_long(model=model, device="cuda", decode_one_token=decode,
                                        text="<|speaker:0|>" + text, prompt_text=[transcript],
                                        prompt_tokens=[tokens], **settings)
            codes = torch.cat([r.codes for r in result if r.action == "sample"], dim=1)
            wave = fish.decode_to_audio(codes.to("cuda"), codec)
            return wave.float().cpu().numpy(), codec.sample_rate

    return render, settings


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("engine", choices=["vox", "qwen", "fish"])
    parser.add_argument("episode", type=Path)
    parser.add_argument("first")
    parser.add_argument("last")
    parser.add_argument("output", type=Path)
    parser.add_argument("refs", type=Path, nargs="+", help="WAV with adjacent JSON containing text")
    parser.add_argument("--seed", type=int, default=1201)
    args = parser.parse_args()
    os.umask(0o077)
    os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", GRADIO_ANALYTICS_ENABLED="False",
                      TOKENIZERS_PARALLELISM="false", TQDM_DISABLE="1")
    episode = json.loads(args.episode.read_text(encoding="utf8"))
    try:
        ids, text = passage(episode, args.first, args.last)
    except ValueError as error:
        parser.error(str(error))
    args.output.mkdir(parents=True, exist_ok=True)
    targets = [args.output / f"{args.engine}-{ref.stem}-{args.first}-{args.last}-{args.seed}.wav"
               for ref in args.refs]
    if len(set(targets)) != len(targets):
        parser.error("Use distinct reference filenames for each take.")
    if any(path.exists() or path.with_suffix(".json").exists() for path in targets):
        parser.error("Choose a new output directory or seed.")
    import numpy as np
    import soundfile as sf
    import torch
    torch.set_num_threads(6)
    print(args.engine, torch.cuda.get_device_name(0), flush=True)
    render, settings = load_engine(args.engine, torch)
    for ref, target in zip(args.refs, targets, strict=True):
        transcript = json.loads(ref.with_suffix(".json").read_text(encoding="utf8"))["text"]
        random.seed(args.seed)
        np.random.seed(args.seed)
        torch.manual_seed(args.seed)
        torch.cuda.reset_peak_memory_stats()
        started = time.perf_counter()
        with open(os.devnull, "w") as sink, contextlib.redirect_stdout(sink):
            wave, sr = render(text, ref, transcript)
        wave = np.asarray(wave).squeeze()
        elapsed = time.perf_counter() - started
        if wave.ndim != 1 or len(wave) < sr / 4 or not np.isfinite(wave).all() or max(abs(wave)) < .001:
            raise ValueError("Invalid or silent audio.")
        stats = dict(rate=sr, duration=round(len(wave)/sr, 3), seconds=round(elapsed, 2),
                     gpu_mib=round(torch.cuda.max_memory_allocated()/2**20))
        data = dict(engine=args.engine, settings=settings, seed=args.seed, line_ids=ids,
                    text=text, reference=ref.name, reference_sha256=hashlib.sha256(ref.read_bytes()).hexdigest(),
                    **stats)
        try:
            publish_take(target, wave, data, sf.write)
        except FileExistsError:
            parser.error("Another take already exists. Choose a new output directory or seed.")
        print(target.name, stats, flush=True)


if __name__ == "__main__":
    main()
