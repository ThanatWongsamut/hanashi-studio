# Hanashi Studio · Project handover

**31 December 2026** · `main` · Application revision [`82551cd`](https://github.com/ThanatWongsamut/hanashi-studio/commit/82551cd6f33a98a7eda8dadc97be69bf09ab40d2)

**Hanashi can save a Japanese script with its matching portrait.** The same woman tells one listener about her day, with N5 or N4 kanji and Thai reading support. The next milestone is a [30-second cream bun story](../examples/cream-buns/brief.md) using a real RTX 3090 render and a live Codex script.

**Current blocker** — Both MiniMax H3 Image workflows are missing from the default local library. You can still upload a portrait, edit the reference sheet, save presets and generate a script.

## Completed

| Area | What works |
| --- | --- |
| [Character library](guide.md#build-a-character-reference-sheet) | All 32 views start from the same original. Regenerate, replace or restore a single view independently. Pause, resume or retry a batch. Full-body and styling guides stay outside the batch. |
| [Look editor](guide.md#reusable-styling-nodes) | Clothing, hairstyle, background, accessories, makeup, season and lighting each accept text, an image or both. Save presets, bypass nodes and compare the final preview on desktop or phone. |
| [Story and library](guide.md#create-an-episode) | Use a Thai, Japanese or English brief, or choose **Surprise me**. Hanashi validates the Codex script, requests one correction if needed and saves valid results automatically. Reopen a story with kana, romaji and Thai or download its JSON. |
| [Application](architecture.md#where-to-make-a-change) | The pnpm migration is complete. The React and Vite frontend shares TypeScript contracts with the Fastify API. Drizzle and SQLite track episodes and jobs. Earlier episodes, settings and reference sheets remain readable. |

## In progress · Live pilot validation

The ComfyUI connector is implemented. **Test one image before running a full batch.** The script check can proceed independently with an imported portrait.

1. [ ] **Single image.** Follow the [RTX 3090 setup](guide.md#optional-minimax-h3-reference-editing-on-the-rtx-3090). Export `workflows/h3-studio-api.json`. Generate one neutral master, compare it with the original and record render time and peak VRAM.
2. [ ] **Guided edit.** Export [the paired graph](guide.md#add-a-second-picture-for-guided-edits) to `workflows/h3-studio-pair-api.json`. In **Workflow → Add node → Clothing → Text + image**, attach a cardigan photo and request pale blue cotton. Add a background photo. Each photo takes one pass. Check that her face and outfit survive the second pass before selecting **Use this look**.
3. [ ] **Live script.** Choose **My idea**, enter the bakery brief, select N5 and 30 seconds, then **Generate script**. Reopen it from **Scripts**. Check the portrait, natural conversational tone, readings and Thai translation. The [kanji lists](../packages/domain/src/kanji.ts) are starter teaching lists.

**Pilot checkpoint** — Check for `episode.json`, `studio.json` and `look/approved.png` under `episodes/ep-…/`. The duration is an estimate until speech is recorded.

## Planned

- **Local audio and captions** — Choose a consistent Japanese voice, produce dry speech and a separate mix, align captions by line ID and review a short still-image preview. The current media worker only checks a PNG.
- **Colab video only** — Generate [roughly 15 seconds of silent motion](handover.md#what-the-15-second-studio-loop-does) with Wan 2.2 for each new look. Reuse matching motion with fresh speech in InfiniteTalk V2V. Verify lip-sync, identity, clip joins and cost before scaling.
- **Local delivery** — Assemble, upscale, caption and encode the pilot. See the [production plan](handover.md#4-step-by-step-implementation) for the remaining steps and acceptance checks.

## Resume work

Use pnpm 10.20.0 from the repository root. The workspace installs Node 24.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [Hanashi Studio](http://127.0.0.1:8765) in the same browser profile and at the same address to recover local presets and sheets. Use Yui for a quick check. Her sample starts with 10 of 32 views. Keep `episodes/`, `data/` and `workflows/` private. See [storage and recovery](guide.md#storage-and-recovery) before moving the library.

### Verified on 31 December 2026

| Check | Result |
| --- | --- |
| `pnpm check` and `pnpm build` | Type checks, local links, 38 automated tests and the production build passed. |
| `pnpm test:e2e --trace off` | All 11 Chromium tests passed, including desktop, phone, reload and migration scenarios. |
| `pnpm media:check` | The local media worker decoded Yui’s sample PNG. |
| Provider status | Codex CLI reported `connected`. Both ComfyUI workflow checks returned `missing`. |

The tests used simulated providers and temporary libraries. No live script or GPU render was requested during this check.
