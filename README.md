# Hanashi Studio

Create a Japanese story that sounds like one familiar person telling you about her day. Start with a portrait, choose the look for this episode, then give her a story idea or select **Surprise me**. Each line includes Japanese with N5 or N4 kanji, kana, romaji and a Thai translation.

[Project status and next steps](docs/project-handover.md) · [Studio guide](docs/guide.md) · [Architecture and extensions](docs/architecture.md) · [Series handover](docs/handover.md) · [Agent guide](AGENTS.md)

## Quick start

Use **pnpm 10.20.0**. The workspace [pins Node 24](package.json) and pnpm installs it locally. If you already have Node and npm, install pnpm once with `npm install --global pnpm@10.20.0`. With nvm, `nvm install` selects the [project version](.nvmrc).

```sh
git clone https://github.com/ThanatWongsamut/hanashi-studio.git
cd hanashi-studio
pnpm install --frozen-lockfile
pnpm dev
```

Open **[Hanashi Studio](http://127.0.0.1:8765)**. Select **Reference sheet** on Yui, the included host. Ten views are filled in. Replace a photo, restore the previous version or save all 32 prompts. You can try this without signing in or running a GPU.

**Upgrading an existing checkout?** Stop the old server. Run the last two commands in the existing folder and reopen the same address in the same browser profile. The studio reads your original portraits and settings and indexes existing `episodes/` folders automatically. Keep those folders and browser data in place.

![Hanashi Studio with Yui’s portrait, character controls and the story editor](docs/images/studio.png)

## Build a reusable look

Open **Workflow → Add node → Clothing**. Choose **Text**, **Image** or **Text + image**. Drop in a reference, add “Keep the neckline. Use soft blue cotton.” and select **Save asset**. Pick it again from **Browse** or **Workflow → Library → Assets** to change just the shirt.

Add separate nodes for **Hairstyle**, **Background**, **Accessories**, **Makeup**, **Season** and **Lighting**. Select **Render preview** to combine the base portrait, connected photos and text in one native H3 render. The preview appears when the portrait is ready. Studio uses separate edits for older workflows. [See the four-node example](docs/guide.md#reusable-styling-nodes).

**Save look** keeps the character, active references and settings together on this computer. Open **Library → Looks** to restore the draft, or select **Use with current base** to try the styling on a different portrait. Saving needs no renderer. [Learn how to manage the local library](docs/guide.md#local-assets-and-saved-looks).

## Make an episode

| Task | What you need |
| --- | --- |
| Adjust or download a portrait, replace individual views, import a look or export a sheet | Local studio and a browser |
| Generate 32 views from one original, regenerate one view or change hair, clothing and scenery | [ComfyUI with MiniMax H3 Image](docs/guide.md#optional-minimax-h3-reference-editing-on-the-rtx-3090) |
| Turn a brief or a random incident into a story | [Codex CLI signed in with ChatGPT](docs/guide.md#connect-codex) |
| Read saved scripts, copy Japanese and download JSON | A saved episode |

Try the [cream bun story](examples/cream-buns/brief.md) and see [four annotated lines](examples/cream-buns/episode.json). **Generate script** validates and saves the script and its exact portrait automatically.

**Episode 001** reached a [one-minute vertical pilot](docs/project-handover.md#episode-001). The browser workflow ends at a saved script. Optional local tools can [audition a Japanese voice](docs/guide.md#optional-local-voice-auditions) and [render timed captions](docs/guide.md#optional-local-subtitles) with spoken Japanese and romaji highlighted together. Motion, editing and the offline player were produced separately. The recording, portraits, model files and finished episode stay in the private library.

## Where your work goes

- **Browser** — The current character, individual references, older browser presets, undo history and story settings belong to this browser profile and address. Export important images before clearing site data.
- **Local disk** — `episodes/` holds saved stories and portraits. `data/` holds reusable assets, saved looks, the script index, job state and temporary render files. A batch can finish with the tab closed while the server runs. Reopen the same sheet to import the results. See [storage and retention](docs/guide.md#storage-and-recovery).
- **Connected services** — Script generation sends the applied preview and writing context to Codex. Look rendering sends the selected base, instructions and active photos to the configured image renderer. Compatibility mode uses each intermediate result for the next edit. Git ignores personal media, local workflows and runtime data.

## Develop

This pnpm monorepo uses strict TypeScript throughout the web app, API and shared packages. Start in [React and Vite](apps/web/src), [Fastify](apps/api/src), [Zod contracts](packages/contracts/src), [Japanese and character rules](packages/domain/src), [provider adapters](packages/providers/src) or [Drizzle and SQLite](packages/database/src).

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Run the API and Vite together with live updates on one address. |
| `pnpm start` | Build and serve the production UI. Use `pnpm serve` to reuse an existing build. |
| `pnpm check` | Check types, documentation links and offline Vitest tests. |
| `pnpm build` | Type-check the workspace and build the web app. |
| `pnpm test:e2e` | Build and exercise the studio in Chromium. First run `pnpm exec playwright install chromium`. |
| `pnpm examples` | Regenerate the [32 prompts](examples/yui/reference-prompts.json) and [episode schema](schemas/episode.schema.json). |
| `pnpm media:check` | Optionally verify a sample portrait with local Python, uv, FFmpeg and ffprobe. |

Tests use isolated files and simulated providers. See [how to add a feature](docs/architecture.md#adding-a-feature) and the [kanji report example](examples/addons/kanji-report.ts). Interface icons come from [Lucide](https://lucide.dev) under the [bundled license](apps/web/public/assets/LUCIDE-LICENSE).
