# Studio guide

[Quick start](../README.md#quick-start) · [Character sheet](#build-a-character-reference-sheet) · [Looks](#edit-a-look-with-nodes) · [Library](#local-assets-and-saved-looks) · [Codex](#connect-codex) · [MiniMax H3](#optional-minimax-h3-reference-editing-on-the-rtx-3090)

From the repository root run `pnpm install --frozen-lockfile`, then `pnpm dev`. Open [Hanashi](http://127.0.0.1:8765). For regular use, `pnpm start` builds the UI and serves it on the same address. The server listens on loopback only. Set `PORT` to change it. See [Quick start](../README.md#quick-start) for pnpm setup.

## Create an episode

1. Start with the generated sample portrait, or upload or drag in a JPEG, PNG or WebP under 20 MB. Adjust the crop, brightness and warmth. Drag to reframe. Applying an adjustment updates the preview. The original stays available under **Adjust → Use original**.
2. Choose a name. Her voice is warm and familiar by default. Specify a different tone in the story if you like. Type a story in Thai, English or Japanese, or use **Surprise me**. The latter combines a detail from the preview with a random incident. Shuffle to change the incident.
3. Select N5 or N4 and an approximate length. **Generate script** sends the preview and writing context to Codex. The script opens once the automatic checks pass. There is no review step.
4. **Scripts** opens earlier episodes. Copy the Japanese or save the complete JSON. Each successful generation creates a separate folder under `episodes/ep-…/` containing `episode.json`, `studio.json` and the exact rendered `look/approved.png`. These files remain on this computer. Generated folders are ignored by Git.

### Choose a starting portrait for this library

Place a PNG up to 20 MB and 4096 pixels per side at `data/default-portrait.png` under the library root (`HANASHI_HOME`). On reload, profiles without a saved character use that image with its own reference sheet. The file stays outside the public assets. Anyone using this local library can see the portrait. Removing the file restores the sample for new profiles.

Saved portraits and settings take precedence. Use **Adjust → Load sample → Apply changes** to return to Yui in the current profile, or **Upload image** to select a different portrait.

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

1. **Base portrait** supplies picture 1. It defaults to the uploaded original. Select **Identity → Neutral master → Use as look base** for a simple, fully clothed starting point. **Use original instead** switches back. Choose **Save look** to recover the master and connected reference after a reload. Applied styling nodes reopen with the current portrait.
2. **Reference** accepts one optional picture. Select **Add reference** to choose a view from the character sheet or upload an edit guide. **Bypass** disconnects this source and keeps its picture available. **Connect** restores it. You can also click a teal socket or drag from the reference output to the matching input.
3. **Look settings** controls framing and the edit prompt. Expand **Angle, expression & pose** or **Accessories, makeup & scene** to direct multiple details in text. A connected face, expression or pose photo takes priority over its corresponding text preset. Choose **Keep original**, **Chest-up**, **Waist-up** or **Full body**. Choosing an upper-body reference sets waist-up automatically. You can still change the framing or use a different guide for clothing. Framing is a request to the model. A wider shot needs a new render or an imported photo that includes the torso.
4. Select **Render preview** or **Import edited image**. **Preview** appears only when a finished image is available. Compare it with **Show original**, switch back, then select **Use this look** to apply it. Changing an input clears the candidate. If an import fails, the previous preview remains available. Your applied portrait stays in place until you choose another one.

**Adjust → Fit whole image** retains a vertical image’s proportions in the saved preview. Uncheck it for a 3:2 crop. Use the download arrow on the main portrait for the styled episode PNG.

![Look workflow before rendering with the base, optional reference and look settings](images/look-workflow.png)

### Reusable styling nodes

![Clothing and hairstyle photos, a café description and small gold hoops connected to Look settings](images/styling-nodes.png)

1. Open **Workflow → Add node**. Pick **Clothing**, **Hairstyle**, **Background**, **Accessories**, **Makeup**, **Season** or **Lighting**. Each feature has one node. Choosing it again opens that node. An existing typed description or matching general reference moves into the node.
2. Pick an input mode. **Text** accepts a description or a quick suggestion. **Image** takes a JPEG, PNG or WebP by upload or drop. **From sheet** opens the matching slot and also lets you select another view. **Text + image** uses the photo for that feature and the text for adjustments, such as “Same cut, navy instead of red.”
3. Select **Save asset** on a connected node and name it. **Browse** opens the matching category. Choosing an asset replaces only that feature in your draft.
4. Toggle **Bypass** to exclude a node without losing its inputs. **Connect** restores it. On desktop you can click a socket or drag between matching sockets. Click a feature in **Look settings** to open its node. The arrow collapses it. **×** removes it. **Clear** resets the working edits and keeps your library.
5. Select **Render preview**. Studio combines connected photos and text in one render when the workflow supports it. **Copy prompt** copies the instructions for the selected workflow. With several photos, wait for Studio to check the workflow. You can still copy the prompt while the GPU is offline. On desktop, dragging a node changes only its position. Rendering and editing keep that position within the board. **Reset layout** restores the default arrangement.
6. Check the face, hairline, clothing and hands in the result before selecting **Use this look**.

Add a shirt photo, a hairstyle photo and a text description of a white café. The native workflow uses the portrait for identity, picture 2 for hair and picture 3 for clothing, even if you added clothing first. The café needs no photo. The 32-view sheet stays separate. Only explicitly connected images enter the render.

In a feature’s own prompt, `<Picture 2>` follows its attached photo. In **Other details** and text-only fields, `<Picture 2>` follows the connected general **Reference**. If **Reference** supplies the shirt in the café example, Studio changes “Keep the piping from `<Picture 2>`” to “Keep the piping from `<Picture 3>`” in the combined prompt.

Studio builds the prompt from fixed rules and uses the workflow’s saved seed. There is no separate language model choosing references, rewriting text or selecting a result. Reuse saved inputs for repeatability. A new upload can produce slightly different pixels when another browser resizes it. Changes to the model, graphics driver or renderer can also affect exact results.

Unsaved edits stay in the open studio session. **Use this look** saves the current styling nodes with the applied portrait in this browser. The studio may resize guide copies for rendering. Your source files stay intact.

### Local assets and saved looks

Use **Workflow → Library** to find the same assets and looks from any browser profile connected to this Studio library. Saving, opening and organizing items work with the image renderer offline.

1. **Assets** contains Wardrobe, Hairstyles, Locations, Accessories, Makeup, Seasons and Lighting. Filter by category or search the name or prompt. For a café portrait, save a shirt and a hairstyle with **Text + image** and a location with **Text**. Select all three in turn to assemble a look.
2. Set framing, pose and lighting, then choose **Save look**. You can do this before or after rendering. The look keeps the character name, original portrait, selected neutral master, connected reference, active styling inputs, brightness and warmth. Hidden text, inactive photos, bypassed nodes and the rest of the reference sheet stay out. A save must fit in a 28 MiB JSON request.
3. Open **Library → Looks** and select the name to restore the draft. The thumbnail shows its base portrait. **Use with current base** keeps the character and base you are editing and brings in the saved styling and connected reference. A saved look keeps its own copies of the inputs, so changing a wardrobe item or deleting a location leaves the look intact.
4. Select **Render preview** to generate a new image, or **Import edited image**. Only **Use this look** applies the finished preview and any restored character to the episode. The library stores the inputs. Download the approved portrait separately if you want to keep the exact rendered image.

![Asset browser with a photo, a text-only location and a category filter](images/library-assets.png)

![Saved looks with a choice to keep the current base portrait](images/library-looks.png)

Use the pencil to rename an item. To replace its contents, save under the same name in the same category and check the **Update** button. Give a variation a different name to keep both. The trash icon asks for confirmation. Deleting an item leaves existing drafts and saved episodes intact.

**Earlier browser presets** remain in the original profile at the original address. Open **Library → Assets → Browser presets** and select **Copy to library** to save one on disk. This leaves the browser copy in place. You can also use an older preset directly.

## Connect Codex

Install the [Codex CLI](https://github.com/openai/codex) if you want to generate scripts. Run `codex login` and select ChatGPT, or use **Codex CLI** in Hanashi to start sign-in. You can try the entire reference editor without signing in.

The [Freefall project](https://github.com/walidboulanouar/freefall#models) inspired the use of an existing ChatGPT sign-in through the Codex CLI. Hanashi uses its own adapter with the installed `codex` executable. No API key field, desktop capture or microphone access is needed. Check the connection in the top right. Sign in through the browser if prompted. If the CLI is missing from PATH, set `CODEX_BIN` to its full path before starting Hanashi.

The script request uses an ephemeral read-only session in a temporary directory with shell tools, apps, plugins, web search and subagents disabled. It uses ChatGPT plan limits. The optional model override must support image inputs and structured output. The default is the CLI default with user configuration ignored. The writing context contains the story, selected settings, character name, prompt and allowed kanji. Hanashi does not read or store login tokens.

## Storage and recovery

| Where | What it keeps |
| --- | --- |
| This browser profile at this address | IndexedDB holds the source, applied look, older browser presets, editable sheet and one prior image per edited view. Local storage holds story settings. Refreshing an active script tab reconnects it to the job. |
| `episodes/` | Each saved script, brief and exact applied portrait. The studio rebuilds the library index from these folders at startup. |
| `assets/<host_id>/<identity_version>/subtitles/` | The private subtitle profile and its fonts. Keep the font files at the relative paths listed in `preference.json`. |
| `data/studio.sqlite` | The script index, job state, batch progress, ComfyUI receipt IDs and the local asset and look library. Saved assets, looks and their images have no job expiry. `data/owner.sqlite` prevents two servers from managing the same library. |
| `data/jobs/` | Original pictures submitted for batch generation, completed batch images and individual render previews. At startup the server removes jobs and their temporary files after 30 days in a finished or failed state. Paused work survives until resumed or cancelled. |
| Configured ComfyUI instance | Uploaded images, the render queue and output files may remain on that computer. |

### Moving a project

1. Export important views before changing browser profiles or clearing site data. Keep the source files separately. The current character and editable sheet live in your browser. Copy older presets into the local library and save any looks you want to transfer.
2. Stop Hanashi and let active exports finish. Copy the complete `episodes/`, `data/`, `workflows/` and `assets/` directories that exist under your library root. Keep them together under the new root. Include each subtitle profile and its original fonts so the saved checksums still match.
3. Set `HANASHI_HOME` to the new root if it differs from the repository root. Use a different port for a separate library to keep browser storage separate. If you use [voice auditions](#optional-local-voice-auditions), transfer your private reference WAV and JSON pairs separately if stored elsewhere and restore the local model environment.
4. Start Hanashi, check **Workflow → Library** and open an earlier script and portrait. For an episode with timed captions, run `python workers/media/subtitles.py /path/to/library/episodes/your-episode-id` from the repository root to verify the profile, fonts and layout without writing a video. Keep the original library until these checks pass.

**Coming from the original app** — Stop the old server, install the workspace and restart on the same address. Existing folders are read in place. A new checkout can point `HANASHI_HOME` at the old library root. Clearing site data leaves disk files intact. Use only portraits you have permission to process. Yui is a generated example.

## Optional MiniMax H3 reference editing on the RTX 3090

The browser controls work independently of ComfyUI. For new clothes, locations or other generated changes, connect a trusted ComfyUI server with MiniMax H3 Image. See [step 1 of the handover](handover.md) for model files.

1. Load the working single-reference H3 edit graph in ComfyUI. Use a single **Load Image** node and a **Save Image** output. Enter exactly `HANASHI_PROMPT` in the active positive edit prompt field. Disable prompt expansion.
2. Export the workflow in **API format**. Save it at `workflows/h3-studio-api.json` under this project, creating the folder if necessary. Use a trusted graph. The server substitutes the image filename and prompt. Reference generation also varies supported sampler seeds.
3. The default address is `http://127.0.0.1:8188`. If the GPU is on another machine, use a private connection or an SSH tunnel, for example `ssh -N -L 8188:127.0.0.1:8188 user@your-gpu-host`. Alternatively set `COMFY_URL` before starting the studio. Avoid exposing ComfyUI to the public internet.
4. Below the portrait, choose **Background**, **Clothing** or **Hairstyle**. All three open the same editor and highlight the selected field. Choose a suggestion, open **Library → Assets** or type your own description. Leave any field blank to retain the corresponding part of the original. Add other details for lighting, accessories or expression. You can combine changes in one render.
5. **Render preview** sends the selected base and instructions to ComfyUI. The server may retain the uploads and outputs. Compare the new image with **Show original**, then select **Use this look** to apply it. Future edits start with the selected base and include the applied settings. Cancelling a request does not clear the ComfyUI queue.

### Add a second picture for guided edits

1. Load the two-picture MiniMax H3 edit example from the [low-RAM workflows](https://github.com/Rinne414/ComfyUI-MiniMaxH3-Tools#h3-image-low-ram). Verify it locally with two distinct pictures first. Keep the same prompt placeholder and Save Image output.
2. Title the two **Load Image** nodes exactly `HANASHI_BASE` for picture 1 and `HANASHI_GUIDE` for picture 2. Check their wiring and the exported `_meta.title` fields. Export the API graph as `workflows/h3-studio-pair-api.json` beside the single-image graph. Hanashi identifies nodes by their titles, independent of node ID order.
3. For native multi-reference support, connect the base and guide outputs directly to `images.image_1` and `images.image_2` on the same `MiniMaxH3XImageEncodeLowRAM` or `MiniMaxH3ImageConditioning` node. Put `HANASHI_PROMPT` in its prompt field. Keep the canvas tied to the base, disable prompt expansion and use a fixed sampler seed. If another input also uses the guide image or its mask, Studio keeps the paired workflow. Studio extends this graph in memory. No third workflow file is required.
4. Select **Use in look** on a reference or attach photos to [styling nodes](#reusable-styling-nodes). Older paired workflows automatically apply one guide at a time in the existing order. The general reference comes first, followed by nodes in insertion order. Only the finished image can be applied.

If Studio cannot display a submitted preview, choose **Retry preview** while the editor is open. Studio checks the same job and downloads its result without starting another render. Changing the draft discards this retry. If the renderer rejects the native workflow or reports a failed render, **Try compatibility mode** starts separate edits using the paired workflow. Cancelling never starts a retry.

For missing or offline workflows, fix the connection or export and select **Check again**. You can bypass photo inputs to use the single-image workflow. **Import edited image** remains available. The script generator sees only the applied preview and writing context.

## Optional local voice auditions

The [voice worker](../workers/media/voice_sample.py) renders a short passage from a saved script. Use a synthetic reference WAV you have permission to use and put its exact transcript in a sibling JSON file. For example, `sample.wav` pairs with `sample.json` containing `{"text":"こんにちは。"}` if that is what the recording says. Keep both in an ignored directory.

Use Python 3.11 with CUDA-enabled PyTorch, NumPy, SoundFile and the chosen engine installed. The worker loads model files offline. Each engine can use a separate Python environment.

| Engine | Local requirements |
| --- | --- |
| `qwen` | `qwen-tts` and Qwen3-TTS Base under `.studio-voice/models/Base/` |
| `vox` | `voxcpm` and a cached `openbmb/VoxCPM2` model |
| `fish` | Fish Speech and its dependencies under `.studio-voice/fish-speech/`, plus S2-Pro and `codec.pth` under `.studio-voice/models/Fish/` |

Run from the repository root. Review the chosen model's license before publishing audio. This example uses the public cream bun script. Replace the WAV path with your own reference.

```sh
python workers/media/voice_sample.py qwen examples/cream-buns/episode.json \
  s04 s07 private/auditions private/references/sample.wav --seed 1201
```

Both line IDs are inclusive in script order. The worker sends each line’s saved `reading` to the voice model, preserving punctuation and contextual pronunciations such as 一回 (いっかい) and 一回り (ひとまわり). The studio’s saved script stays intact.

Use a distinct filename stem for each reference. Each take produces a WAV and matching JSON with the spoken text, seed, model settings and timing. The worker preserves both files if another run finishes first. Choose a new output folder or seed for another take. Use a local filesystem that supports hard links for voice and video exports.

## Optional local subtitles

The [offline subtitle worker](../workers/media/subtitles.py) runs after speech timing. It reads the host and identity version from the saved script and looks up `assets/<host_id>/<identity_version>/subtitles/preference.json` in the same library. Keep the profile and its fonts with your private library when moving machines. The browser still saves scripts independently.

Yui’s **V3** vertical preset uses centered Japanese with a white outline. The spoken group turns pink, punctuation stays black, and pauses clear the highlight. A smaller white Thai translation holds steady below. Optional reading guides sit above the Japanese. Changing the guides keeps both caption rows and the highlighting in place.

Create the profile with the same host ID and identity version as your script. If a `studio.json` exists, its character name must also match. Use fonts relative to the profile directory. The Japanese font needs Latin letters with macrons. The Thai variable font needs weight and width axes in that order. Replace the two placeholders with the SHA-256 digests of your local font files.

```json
{
  "host_id": "host01", "identity_version": "v1", "name": "Yui",
  "default_style": "V3", "frame": [1080, 1920], "center_x": 540,
  "japanese": {
    "font": "fonts/Japanese.otf", "sha256": "<Japanese font digest>",
    "size": 83, "baseline": 1190, "max_width": 754,
    "ink": "#090909", "active": "#DE0D5A", "outline": "#FFFFFF", "outline_ratio": 0.095
  },
  "thai": {
    "font": "fonts/Thai.ttf", "sha256": "<Thai font digest>",
    "weight": 680, "size": 48, "baseline": 1271, "max_width": 746, "ink": "#FFFFFF"
  }
}
```

Each new episode needs its own `captions/timing.json` aligned to the final recording. Use integer `fps`, `frame_count`, `units` set to `frames` and `end` set to `exclusive`. Each interval has a `start` and an `end`. The `japanese` array stores cue `id`, script `line` and `display`. The `thai` array stores `line` and `thai`. Each entry in `words` has `cue_id`, `text` and a zero-based `characters` range ending just after the last spoken character. Use the approved display spellings. An existing `captions/default.json` can pin a reviewed timing file and export by checksum.

In a local environment with Python 3.11+, NumPy, OpenCV, Pillow with RAQM, FFmpeg and ffprobe, check the layout first. The second command copies the audio from a clean constant-rate BT.709 video with AAC into a new MP4. The picture must be 1080 × 1920 after rotation. For example, a phone recording stored at 1920 × 1080 with a 90° display rotation works. The worker applies the rotation once before placing captions. Substitute the actual paths.

```sh
episode="episodes/your-episode-id"
python workers/media/subtitles.py "$episode"
python workers/media/subtitles.py "$episode" --video clean.mp4 --output captioned.mp4
```

Use `--timing` for an alternate timing file on a single run. The worker leaves existing exports alone. A separate cut under `episodes/<id>/<cut>/` can have its own script, audio and timing with the same episode ID and host profile. See the [public test fixture](../workers/media/test_subtitles.py) for a two-cue example with a pause and one continuous Thai translation.

### Reading guides

Set `reading_mode` in the timing file to `romaji`, `hiragana` or `off`. Older files default to `off`. Use `--readings off` to export a copy without pronunciation help. The Japanese and Thai remain visible. The MP4 uses the chosen setting throughout playback.

For a cut with readings, supply `guides` in each Japanese cue. Each item covers a zero-based, end-exclusive range in that cue. For example, the guides for `二つ` are

```json
[
  { "characters": [0, 1], "text": "二", "kana": "ふた", "romaji": "futa" },
  { "characters": [1, 2], "text": "つ", "kana": "つ", "romaji": "tsu" }
]
```

Include every spoken character once, skip punctuation and keep combined sounds such as `ちゃ` together. Use the pronunciation in context, including `wa` for the particle `は`. The worker checks the combined kana and romaji against the script. Equivalent readings such as `パン` and `ぱん` match. Always count character positions in the original display text. Romaji appears above all sound groups. Hiragana mode shows `ぱん` above `パン` and omits labels that would repeat hiragana already on screen.

To have romaji follow Yui's voice, set `"highlight_romaji": true` alongside `"reading_mode": "romaji"` in `captions/timing.json`. The current Japanese group and its pronunciation change color together. Romaji returns to white during pauses. For example, when Yui says 二つ, both *futa* and *tsu* light up. Keep each reading inside one spoken group. A timing boundary inside `ちゃ` would split the sound *cha* and fails validation.

Use `--highlight-romaji` or `--no-highlight-romaji` to override the saved choice for one export. The setting leaves hiragana, Japanese and Thai unchanged. Existing timing files keep white romaji by default. In a viewing pack with the **Aa** control, choose **Romaji** and tap **Aa** or press **H** to compare both styles during playback. An exported MP4 keeps the chosen style throughout.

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
