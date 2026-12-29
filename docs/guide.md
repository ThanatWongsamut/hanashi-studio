# Studio guide

[Quick start](../README.md#quick-start) · [Character sheet](#build-a-character-reference-sheet) · [Looks](#edit-a-look-with-nodes) · [Codex](#connect-codex) · [MiniMax H3](#optional-minimax-h3-reference-editing-on-the-rtx-3090)

From the repository root run `pnpm install --frozen-lockfile`, then `pnpm dev`. Open [Hanashi](http://127.0.0.1:8765). For regular use, `pnpm start` builds the UI and serves it on the same address. The server listens on loopback only. Set `PORT` to change it. See [Quick start](../README.md#quick-start) for pnpm setup.

## Create an episode

1. Start with the generated sample portrait, or upload or drag in a JPEG, PNG or WebP under 20 MB. Adjust the crop, brightness and warmth. Drag to reframe. Applying an adjustment updates the preview. The original stays available under **Adjust → Use original**.
2. Choose a name. Her voice is warm and familiar by default. Specify a different tone in the story if you like. Type a story in Thai, English or Japanese, or use **Surprise me**. The latter combines a detail from the preview with a random incident. Shuffle to change the incident.
3. Select N5 or N4 and an approximate length. **Generate script** sends the preview and writing context to Codex. The script opens once the automatic checks pass. There is no review step.
4. **Scripts** opens earlier episodes. Copy the Japanese or save the complete JSON. Each successful generation creates a separate folder under `episodes/ep-…/` containing `episode.json`, `studio.json` and the exact rendered `look/approved.png`. These files remain on this computer. Generated folders are ignored by Git.

## Build a character reference sheet

Upload a portrait under **Character** and open **Reference sheet**. The original stays separate. [Yui’s sample](../examples/yui/yui-reference.png) includes 10 sample views, so the default batch has 22 remaining. The [32 prompts](../examples/yui/reference-prompts.json) cover one neutral master, seven face angles, five upper-body views, twelve expressions and seven poses.

- Connect the [single-image workflow](#optional-minimax-h3-reference-editing-on-the-rtx-3090). Choose **Missing only → Generate 32** for a fresh sheet. Hanashi submits one reference at a time from the same original. You can close the tab. Leave the studio and ComfyUI running. Reopen the same sheet to save finished views to your browser.
- **Pause** finishes the current view. **Resume** continues the batch, including after a studio restart. **Retry failed** resubmits failed views after the other views finish. If a submission was interrupted before Hanashi received its ComfyUI ID, check the GPU queue first.
- **Cancel** stops new submissions. Return to **Missing only** to fill open slots. A ComfyUI render that was already queued may still finish. Use **Retry saving** if the browser could not import a result.
- Choose **All 32 · replace existing** only for a complete rebuild. This includes uploaded core images. Optional full-body, appearance and environment images stay separate.
- Select a tile to **Generate** or **Regenerate** it. Review the candidate and select **Save this view** or **Discard**. **Upload** or **Replace** saves a file directly. **Restore previous** returns the last populated version after replacement or deletion. Reference jobs vary numeric seeds on KSampler, KSamplerAdvanced and RandomNoise. For custom or externally linked seeds, configure variation in the graph if identical results repeat.
- **Save prompts** exports the whole plan. **Copy prompt** copies one view. Both work without a GPU. **Save PNG** exports a labeled overview excluding styling guides. Use the download icon beside the selected photo to save it separately.
- The editable sheet lives in IndexedDB for this browser and address. Views are stored at up to 1280 pixels on their long edge. Keep source files and high-resolution renders separately. Clearing site data removes saved views. The same source image retrieves the same sheet in this browser.

![Reference library with selectable views and per-image controls](images/reference-library.png)

## Edit a look with nodes

Open **Workflow** on the portrait. The **Background**, **Clothing** and **Hairstyle** shortcuts open the same editor. Drag headers to move nodes on desktop. **Reset layout** restores their positions. The same controls appear in a vertical stack on smaller screens.

1. **Base portrait** supplies picture 1. It defaults to the uploaded original. Select **Identity → Neutral master → Use as look base** for a simple, fully clothed starting point. **Use original instead** switches back. Re-select the master and the general Reference after a reload. Applied styling nodes reopen with the current portrait.
2. **Reference** accepts one optional picture. Select **Add reference** to choose a view from the character sheet or upload an edit guide. **Bypass** disconnects this source and keeps its picture available. **Connect** restores it. You can also click a teal socket or drag from the reference output to the matching input.
3. **MiniMax H3 Image** controls framing and the edit prompt. Expand **Angle, expression & pose** or **Accessories, makeup & scene** to direct multiple details in text. A connected face, expression or pose photo takes priority over its corresponding text preset. Choose **Keep original**, **Chest-up**, **Waist-up** or **Full body**. Choosing an upper-body reference sets waist-up automatically. You can still change the framing or use a different guide for clothing. Framing is a request to the model. A wider shot needs a new render or an imported photo that includes the torso.
4. **Preview** shows the current portrait until you render or import a result. Use **Show original** to compare and **Use this look** to apply. **Adjust → Fit whole image** retains a vertical image’s proportions in the saved preview. Uncheck it for a 3:2 crop. Use the download arrow on the main portrait for the styled episode PNG.

The four starting nodes handle the base, general reference, model and preview. **Add node** creates a separate input for a feature. Edit the actual model, sampler, resolution and graph wiring in ComfyUI, then export the API workflows below.

![Look workflow with base, guide, MiniMax H3 settings and preview](images/look-workflow.png)

### Reusable styling nodes

![Clothing with a reference image and instructions, a low bun, small gold hoops and a café background in the look editor](images/styling-nodes.png)

1. Open **Workflow → Add node**. Pick **Clothing**, **Hairstyle**, **Background**, **Accessories**, **Makeup**, **Season** or **Lighting**. Each feature has one node. Choosing it again opens that node. An existing typed description or matching general reference moves into the node.
2. Pick an input mode. **Text** accepts a description or a quick suggestion. **Image** takes a JPEG, PNG or WebP by upload or drop. **From sheet** opens the matching slot and also lets you select another view. **Text + image** uses the photo for that feature and the text for adjustments, such as “Same cut, navy instead of red.”
3. Click **Save preset**, give it a name and save. **Presets** applies a saved node to any character. Only that feature changes. To update a preset, save under the same name for the same feature. The trash icon and **Delete** remove a saved preset. An already applied copy stays on the canvas.
4. Toggle **Bypass** to exclude a node without losing its inputs. **Connect** restores it. On desktop you can click a socket or drag between matching sockets. Click a feature in the H3 panel to open its node. The arrow collapses it. **×** removes it. **Clear** resets the working edits and keeps your named presets.
5. Check the pass count in **Preview**. Text-only changes use the single-image workflow in one pass. If you connect photos, the first pass includes the global settings and text-only changes. Each connected photo uses one paired pass, starting with the general reference if connected, then following node addition order. Moving cards changes their placement only.
6. **Render preview** runs the passes in one job. Each later pass uses the previous image as its base. More passes can shift facial details. Use **Show original** and compare the face and hairline before **Use this look**. **Copy prompt** exports the instructions in order for manual use.

For example, a jacket photo with a color request, a text-only low bun and a café photo use two passes. A low bun and a café described entirely with text use one pass. The 32-view sheet always uses the original independently.

Unapplied edits stay in the open studio session. **Use this look** saves the current nodes with the applied portrait. Named presets are separate and survive switching the original portrait. Hidden inputs and bypassed nodes are excluded from the render request. The studio may resize guide copies to fit the local request limit. Your source files stay intact.

## Connect Codex

Install the [Codex CLI](https://github.com/openai/codex) if you want to generate scripts. Run `codex login` and select ChatGPT, or use **Codex CLI** in Hanashi to start sign-in. You can try the entire reference editor without signing in.

The [Freefall project](https://github.com/walidboulanouar/freefall#models) inspired the use of an existing ChatGPT sign-in through the Codex CLI. Hanashi uses its own adapter with the installed `codex` executable. No API key field, desktop capture or microphone access is needed. Check the connection in the top right. Sign in through the browser if prompted. If the CLI is missing from PATH, set `CODEX_BIN` to its full path before starting Hanashi.

The script request uses an ephemeral read-only session in a temporary directory with shell tools, apps, plugins, web search and subagents disabled. It uses ChatGPT plan limits. The optional model override must support image inputs and structured output. The default is the CLI default with user configuration ignored. The writing context contains the story, selected settings, character name, prompt and allowed kanji. Hanashi does not read or store login tokens.

## Storage and recovery

| Where | What it keeps |
| --- | --- |
| This browser profile at this address | IndexedDB holds the source, applied look, node presets including their active photos, editable sheet and one prior image per edited view. Local storage holds story settings. Refreshing an active script tab reconnects it to the job. |
| `episodes/` | Each saved script, brief and exact applied portrait. The studio rebuilds the library index from these folders at startup. |
| `data/studio.sqlite` | The script index, job state, batch progress and ComfyUI receipt IDs. `data/owner.sqlite` prevents two servers from managing the same library. |
| `data/jobs/` | Original pictures submitted for batch generation, completed batch images and individual render previews. At startup the server removes jobs and their temporary files after 30 days in a finished or failed state. Paused work survives until resumed or cancelled. |
| Configured ComfyUI instance | Uploaded images, the render queue and output files may remain on that computer. |

**Moving a project** — Stop Hanashi first. Copy the complete `episodes/`, `data/` and `workflows/` directories to the new library. Set `HANASHI_HOME` to their parent if it differs from the repository root. Use a different port for a separate library so browser storage is separate, too. Export important views and keep source files separately before switching browser profiles or clearing site data.

**Coming from the original app** — Stop the old server, install the workspace and restart on the same address. Existing folders are read in place. A new checkout can point `HANASHI_HOME` at the old library root. Clearing site data leaves disk files intact. Use only portraits you have permission to process. Yui is a generated example.

## Optional MiniMax H3 reference editing on the RTX 3090

The browser controls work independently of ComfyUI. For new clothes, locations or other generated changes, connect a trusted ComfyUI server with MiniMax H3 Image. See [step 1 of the handover](handover.md) for model files.

1. Load the working single-reference H3 edit graph in ComfyUI. Use a single **Load Image** node and a **Save Image** output. Enter exactly `HANASHI_PROMPT` in the active positive edit prompt field. Disable prompt expansion.
2. Export the workflow in **API format**. Save it at `workflows/h3-studio-api.json` under this project, creating the folder if necessary. Use a trusted graph. The server substitutes the image filename and prompt. Reference generation also varies supported sampler seeds.
3. The default address is `http://127.0.0.1:8188`. If the GPU is on another machine, use a private connection or an SSH tunnel, for example `ssh -N -L 8188:127.0.0.1:8188 user@your-gpu-host`. Alternatively set `COMFY_URL` before starting the studio. Avoid exposing ComfyUI to the public internet.
4. Below the portrait, choose **Background**, **Clothing** or **Hairstyle**. All three open the same editor and highlight the selected field. Choose presets or type your own description. Leave any field blank to retain the corresponding part of the original. Add other details for lighting, accessories or expression. You can combine changes in one render.
5. **Render preview** sends the selected base and instructions to ComfyUI. The server may retain the uploads and outputs. Compare the new image with **Show original**, then select **Use this look** to apply it. Future edits start with the selected base and include the applied settings. Cancelling a request does not clear the ComfyUI queue.

### Add a second picture for guided edits

1. Load the two-picture MiniMax H3 edit example from the [low-RAM workflows](https://github.com/Rinne414/ComfyUI-MiniMaxH3-Tools#h3-image-low-ram). Verify it locally with two distinct pictures first. Keep the same prompt placeholder and Save Image output.
2. Title the two **Load Image** nodes exactly `HANASHI_BASE` for picture 1 and `HANASHI_GUIDE` for picture 2. Check their wiring and the exported `_meta.title` fields. Export the API graph as `workflows/h3-studio-pair-api.json` beside the single-image graph. Hanashi identifies nodes by their titles, independent of node ID order.
3. Select **Use in look** on a reference or attach a photo to a [styling node](#reusable-styling-nodes). The paired graph receives one base and one guide per pass. If it is unavailable, bypass every photo input or switch each node to **Text** to use the single-image workflow.

If the workflow is absent, malformed or unreachable, check **MiniMax H3 setup** inside the editor. **Copy prompt** and **Import edited image** also let you use an external image editor while retaining the original. No pending edit descriptions are sent to the script generator. It sees only the applied preview and writing context.

## Troubleshooting

| What you see | What to check |
| --- | --- |
| Dependency or runtime errors | Run `pnpm -v`, `pnpm install --frozen-lockfile` and `pnpm exec node -v`. The pinned workspace runtime is Node 24. |
| Library already open | Stop the server using this folder or choose a separate `HANASHI_HOME` and `PORT`. |
| Port already in use | Stop the previous studio or set `PORT`, then open the exact address printed at startup. |
| Empty reference sheet after moving computers | IndexedDB belongs to a browser profile and address, including the port. Return to the original address, export the images and upload them in the new profile. |
| No saved scripts on first launch | The server creates `episodes/` after the first successful script. Copy complete episode folders when moving the library. |
| Sign-in works in a terminal but the studio cannot find Codex | Set `CODEX_BIN` to the executable path in the environment that launches `pnpm start`. Restart the server. |
| One image works but adding a guide disables rendering | Check the paired API export, both node titles and ComfyUI connectivity. Bypass all photo inputs to use the single-image graph. |
| Several references are missing after an interruption | Reopen the sheet and use **Resume**, **Retry failed** or **Missing only**, as available. Check the ComfyUI queue first if a previous render was cancelled. |

## Scope and tests

Run `pnpm check` for local checks without sending a request to ChatGPT or a GPU. Use `pnpm test:e2e` for the browser suite. To verify local media tools, install uv, Python 3.10 or newer, FFmpeg and ffprobe. Run `pnpm media:check` for the sample or `pnpm media:check <episode-id>` for a saved portrait. The worker reads one image, reports its dimensions and pixel format and writes no media files.

The studio covers character preparation through final script JSON. Speech, motion generation, lip-sync and mastering remain downstream steps in [handover.md](handover.md). Starter kanji sets are project estimates. Validation cannot guarantee grammar, pronunciation, translation accuracy or exact spoken duration.

Interface icons are from [Lucide](https://lucide.dev) under the [bundled license](../apps/web/public/assets/LUCIDE-LICENSE).
