# Hanashi Studio

Create short Japanese stories for one listener. Start with a recurring host, change her look for the episode, then write a brief or let the portrait inspire a story. Each line includes Japanese with N5 or N4 kanji, kana, romaji and a Thai translation.

[Studio guide](docs/guide.md) · [Architecture and extensions](docs/architecture.md) · [Production handover](docs/handover.md) · [Agent guide](AGENTS.md)

## Quick start

You need **Node.js 20.12 or newer** and npm. The app has no package dependencies or build step. If you use nvm, run `nvm install` in the cloned folder to select [Node 22](.nvmrc) before starting.

```sh
git clone https://github.com/ThanatWongsamut/hanashi-studio.git
cd hanashi-studio
npm start
```

Open **[http://127.0.0.1:8765](http://127.0.0.1:8765)**. Try **Reference sheet** on the sample host, Yui. Ten views are already filled in. Upload an image to replace one, or choose **Save prompts** to export all 32 instructions. This works without a model or GPU.

![Hanashi Studio with Yui’s portrait, character controls and the story editor](docs/images/studio.png)

## What you can do

| Goal | What you need |
| --- | --- |
| Adjust a portrait, replace individual views, import an edited look or export a reference sheet | A browser and the local server |
| Generate all 32 views from one original, regenerate a single view or change an outfit and background | [ComfyUI with a MiniMax H3 Image workflow](docs/guide.md#optional-minimax-h3-reference-editing-on-the-rtx-3090) |
| Generate and save a conversation from **My idea** or **Surprise me** | [Codex CLI signed in with ChatGPT](docs/guide.md#connect-codex) |
| Browse saved scripts, copy Japanese and download JSON | The local server and a saved episode |

Try the [cream bun story](examples/cream-buns/brief.md) and see [four annotated lines](examples/cream-buns/episode.json). **Generate script** checks the result and saves it to **Scripts** automatically.

Speech, captions, motion and final video are [planned production steps](docs/handover.md#4-step-by-step-implementation). The current app ends at a styled portrait and script JSON.

## Where your work goes

- **This browser** stores the current character, reference sheets and story settings. Use the same browser profile and address to return to them.
- **This computer** stores each completed script and its exact preview under `episodes/`. Git ignores that directory and local workflow files.
- **Connected services** receive the applied preview and writing context for Codex generation, or the selected images and edit prompt for ComfyUI rendering. The 32-image library stays in your browser.

## Develop

| Command | Purpose |
| --- | --- |
| `npm run dev` | Watch server modules and restart on changes. Refresh the browser after UI edits. |
| `npm run check` | Check syntax, local documentation links and the offline test suite. |
| `npm test` | Run tests with simulated providers and temporary local storage. |
| `npm run examples` | Update the [32 reference prompts](examples/yui/reference-prompts.json) after changing their definitions. |

Start in [`src/web`](src/web) for the UI, [`src/domain`](src/domain) for Japanese and episode rules, [`src/providers`](src/providers) for external tools, and [`src/server`](src/server) for HTTP, jobs and files. See [how to add a feature](docs/architecture.md#adding-a-feature), try the [optional kanji report](examples/addons/kanji-report.js) or read [AGENTS.md](AGENTS.md) for the working conventions.

Interface icons come from [Lucide](https://lucide.dev) under the [bundled license](src/web/assets/LUCIDE-LICENSE).
