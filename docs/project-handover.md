# Hanashi Studio · Project handover

**2 January 2027** · [Studio guide](guide.md) · [Architecture](architecture.md) · [Series plan](handover.md)

## Episode 001

**The first accepted pilot is one minute long.** Yui tells the cream bun story in 18 N5 lines. The memory of sharing a bun sets up her confession. The clerk welcomes her back, and she ends by asking for a bite. The one-minute edit keeps the recorded pace and leaves a moment for her reaction. The shorter test and the two-minute cut remain separate.

| Decision | What to carry forward |
| --- | --- |
| Identity | Start the 32 core views from the same V1.1 waist-up original. Keep the neutral master separate. Check the loose front strand and the shoulder crop before continuing. |
| Episode look | Use the B3 kitchen portrait as the reference for this story. Keep the informal phone-camera framing, soft daylight and subtle movement in the towel. |
| Delivery | Keep the B2 synthetic voice, natural pauses and a separate room track. Compare a short passage before recording a new story. |
| Motion | Keep the Take 04 gesture. Continue each shot from the preceding pose and review the hands, hair, face and window across every join. |
| Captions | Use [V3](guide.md#optional-local-subtitles). Highlight the spoken Japanese group in pink and its romaji in lighter pink. Keep the Thai translation white. Offer hiragana and a version without readings. |

### What ran locally

The pilot used MiniMax H3 Image on an RTX 3090. Voice auditions compared Qwen3-TTS, VoxCPM2 and Fish S2-Pro. The selected voice used Qwen3-TTS Base. The final edit kept four passages from the longer recording. All three joins fell in pauses. Seven interpolated frames bridged the first pause. Six InfiniteTalk continuations carried the performance through the last 17 seconds with no camera cuts. The portrait video was upscaled for delivery.

- **Picture and sound** · 1,500 frames at 25 fps, 1080 × 1920, 60 seconds. The 48 kHz mix measured −16 LUFS. The lip-sync estimate was zero frames overall and one frame off in the closing passage.
- **Reading support** · 36 Japanese cues, 29 Thai cues and 86 timed spoken groups. The offline player completed a full pass with all 86 matching romaji highlights. Controls and reloads were checked in ten desktop and emulated mobile layouts.
- **Private deliverables** · The viewing pack contains the offline player, three shareable MP4 variants, the listening track, a three-page transcript and caption files. A clean master and a five-track MKV are separate exports.

These results describe a local production run. The [public brief](../examples/cream-buns/brief.md) and [four sample lines](../examples/cream-buns/episode.json) are examples for development. Keep personal references, voice samples, recorded episodes, local graphs, exports, credentials and weights in the private library.

## What a checkout supports

| Area | Available now |
| --- | --- |
| [Character and look](guide.md#build-a-character-reference-sheet) | Start with the bundled Yui, an [optional library portrait](guide.md#choose-a-starting-portrait-for-this-library) or an upload. Replace one view, resume a batch, save [assets and looks](guide.md#local-assets-and-saved-looks) or apply a styled preview. Each installation supplies its own [ComfyUI graphs](guide.md#optional-minimax-h3-reference-editing-on-the-rtx-3090). |
| [Story](guide.md#create-an-episode) | Use a brief or **Surprise me**. The studio validates N5 or N4 text, readings, romaji and Thai, then saves the script and exact applied portrait. |
| [Voice](guide.md#optional-local-voice-auditions) | A standalone worker auditions selected lines with local models and a synthetic reference. |
| [Captions](guide.md#optional-local-subtitles) | A standalone worker checks timing, reading groups and layout, then optionally writes a new captioned MP4 from a clean video. |

## Next milestone

Make a second one-minute story reproducible from a saved episode. Start with a short voice sample and a timed caption preview. Use the [job extension points](architecture.md#add-a-job-type) for a cancellable voice job with a saved reference choice and per-passage checkpoints. Keep recording approval separate from script saving. Alignment, mixing, motion generation, mastering and packaging still require work outside the app.

## Resume work

Run the [quick start](../README.md#quick-start) with pnpm 10.20.0 and the pinned Node 24 runtime. Open [Hanashi Studio](http://127.0.0.1:8765) in the same profile and at the same address to recover browser data. Review [storage and recovery](guide.md#storage-and-recovery) before moving a library.

Use `pnpm check`, `pnpm build` and `pnpm test:e2e` for application changes. The browser suite uses temporary libraries and simulated providers. Run the [optional worker tests](architecture.md#check-a-local-media-tool) separately. A green suite verifies the software and sample data. Check voice, framing, lip sync and the final question again on real renders.
