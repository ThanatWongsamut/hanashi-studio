# Japanese for one listener · ねえ、きょうね…

**Series handover and implementation plan · One recurring woman · N5–N4 kanji · Thai reading support**

For completed features, open tasks and the latest checks, start with the [project handover](project-handover.md).

She has just sat down across from you. Something happened on her way home and she has been looking forward to telling you about it. She knows which bread you like. She remembers the last time you went there together. Halfway through, you can tell from her face that she has left something out.

That is the experience to aim for. The camera is where **one familiar listener** sits. Keep her on screen when the story gets interesting.

**Start here** — Use [the pnpm setup](../README.md#quick-start), run `pnpm dev` and open [Hanashi Studio](http://127.0.0.1:8765). Choose a reference image, adjust the preview and select **My idea** or **Surprise me**. Generate the Japanese and Thai script in one action. The studio automatically validates and saves the result. No script approval is required. See [setup and privacy](guide.md).

**Production split** — Keep portrait controls in the browser. Use MiniMax H3 Image on the RTX 3090 for generated outfit and scene changes. Codex CLI uses the local ChatGPT connection for script inference. [Episode 001](project-handover.md#episode-001) also used the RTX 3090 for local speech, talking video and upscaling. The Colab route below is an alternative production plan.

**Current scope** — The studio covers character upload, 32-view reference generation, individual replacement, reusable assets and saved looks, preview, script generation and the script library. The MiniMax connector needs a working ComfyUI API workflow on the GPU machine. [Voice auditions](guide.md#optional-local-voice-auditions) and [timed subtitles](guide.md#optional-local-subtitles) are available as separate commands. Motion, mixing and delivery still need integration.

## 1. Creative direction

### Who is she talking to?

Use one original adult Japanese woman with a consistent personality and voice. She speaks casually to someone she knows well. Her familiarity comes through in the details she remembers and the way she shares a joke. Leave the connection unlabelled. If a story needs a particular tone, put it in the brief.

Keep a few shared memories in `assets/host01/v1/shared-history.md`. Use them sparingly. A returning viewer might remember the bakery when she shows up with the same paper bag in winter.

### Pilot · クリームパン、二つ · Two cream buns

*Early evening at the kitchen table. A paper bag sits just inside the frame. She is trying to keep a straight face. Only the Japanese is spoken.*

| What she says | Thai sense and tone |
|---|---|
| ねえ、きょうね、ちょっとはずかしいことがあってさ。 | นี่ วันนี้มีเรื่องน่าอายนิดนึงจะเล่าให้ฟัง |
| まえに、いっしょにいったパンやさん、おぼえてる？ | จำร้านขนมปังที่เราเคยไปด้วยกันได้ไหม |
| あそこのクリームパン、すきっていってたでしょ？ | เคยบอกว่าชอบขนมปังไส้ครีมร้านนั้นใช่ไหมล่ะ |
| だから、かえりに二つかったの。 | ขากลับก็เลยซื้อมาสองชิ้น |
| 一つずつ、っておもってたんだよ？ | ตอนแรกก็กะว่าจะแบ่งกันคนละชิ้นนะ |
| でもさ、まだあったかくて……。 | แต่ว่ามันยังอุ่น ๆ อยู่เลยอะ… |
| ……二つとも食べちゃった。 | …ก็เลยเผลอกินหมดทั้งสองชิ้นเลย |
| あ、だいじょうぶ。ちゃんとあるよ。 | อ๊ะ ไม่ต้องห่วง มีของเธออยู่ |
| もう一かい、かいにいったの。 | ก็กลับไปซื้อมาอีกรอบไง |
| そしたら、おみせのひとに「おかえりなさい」っていわれてさ。 | แล้วพนักงานก็ทักว่า “กลับมาแล้วเหรอคะ” |
| もう、わらっちゃった。 | เรานี่หลุดขำเลย |
| ……ねえ、ひとくちだけ、もらっていい？ | …นี่ ขอชิมแค่คำเดียวได้ไหม |

**Performance** — She looks at you when she asks whether you remember the bakery. Her eyes drop to the bag on まだあったかくて. Give her just enough time to lose the argument with herself. She looks back up for 二つとも食べちゃった. Let the bag rustle as she slides it toward you. Hold her hopeful expression after the final question, then end.

**Language** — 一つ（ひとつ）, 二つ（ふたつ） and 食べる（たべる） carry the story. The companion notes can show how 食べてしまった becomes 食べちゃった and why a little regret comes through here. Explain the joke in Thai there if useful. おかえりなさい is the welcome you might hear on returning home. She has come back so soon that the bakery feels like a second home.

### How to write the next one

- Ask what made her think of this listener today. Start with the line she would actually say when she sat down. Sometimes she can begin halfway through a thought.
- Give her an opinion or a small admission. “I ate both” tells you more about her than a description of the bakery. Let her tell you what happened earlier from where she's sitting now.
- Use short, connected turns in casual Japanese. A single ほら, でさ or でしょ？ can signal shared context. Avoid repeating あなた or adding a filler to every line. Keep a question only if she could genuinely want your reaction.
- Leave a little space for a smile or a glance. Never invent a spoken reply for the listener. Keep the host as the only voice, even when quoting someone else.
- Keep the ASMR quality in her close, clear voice, breaths and the quiet room. Let warmth, amusement or embarrassment change her delivery. Use only sounds happening in the room. Leave the bakery in her telling.
- Put pronunciation help, Thai explanations and practice material in the optional captions and transcript. Keep the filmed conversation free of drills, chapter breaks and recaps.

### The same woman across seasons

| Where she is talking to you | What she wants to tell you |
|---|---|
| Spring, pale cardigan at the kitchen table | She went back to the bakery twice and the clerk welcomed her home. |
| Summer, indigo yukata on a bench after a festival | She waved back at a stranger for ages before realizing he was waving at the person behind her. |
| Autumn, rust sweater across a café table | She bought a used book and found a note in handwriting that looks exactly like yours. |
| Winter, wool scarf in a station waiting room | She missed her train getting the familiar cream buns. This time she bought three. |

### Character reference sheet · 設定資料 (settei)

Start from one clear photo of the adult host. Use a front-facing, waist-up shot at seated eye level with her whole head, hairline, shoulders and elbows in frame. Choose soft even light, a plain opaque crew-neck shirt, minimal makeup and no distracting jewelry. A close-up also works, but the model must invent any unseen proportions. Check those carefully.

**The original is the source.** The 32 library slots are derived images. [Preview the reference editor](images/reference-library.png) or [open the neutral master example](../apps/web/public/assets/yui-master.png). Each render uses that same source independently. A mismatch in one generated photo therefore cannot propagate through the batch. The first slot is a neutral master that can be regenerated or replaced without losing the upload. Use that master as the starting point for an episode after comparing it with the source.

| Library section | Count | What belongs here |
|---|---:|---|
| Identity · master | 1 | Relaxed waist-up portrait, facing the lens with lips closed |
| Identity · face angles | 7 | Front, left and right 45°, left and right profile, slightly above and slightly below |
| Upper body | 5 | Seated front, left and right three-quarter, side and back |
| Expressions | 12 | Neutral, gentle smile, laughing, shy smile, surprised, thinking, disappointed, worried, relieved, playful, sleepy and moved |
| Poses | 7 | Sitting naturally, leaning in, chin on hand, holding a cup, looking toward a window, hiding a laugh and hands on the table |
| **Core library** | **32** | **One batch from one original** |

Full-body front, side and back are optional. Appearance holds clothing, hairstyle, accessories and makeup. Environment holds background, season and lighting. These optional inputs sit outside the batch. [Yui’s sample overview](../examples/yui/yui-reference.png) illustrates a partial library. [The complete prompt list](../examples/yui/reference-prompts.json) contains one entry per core slot.

### Reusable styling nodes

Use [Workflow → Add node](guide.md#reusable-styling-nodes) to control clothing, hairstyle, background, accessories, makeup, season and lighting independently. Each node takes **Text**, **Image** or **Text + image**. The original and neutral master stay separate from these changes. Use the [local library](guide.md#local-assets-and-saved-looks) to store individual assets and complete looks. Save important source images separately.

**Example for a summer episode** — Choose **Neutral master → Use as look base**. Add **Clothing → Text + image**. Upload a yukata photo and enter “Keep the pattern. Use indigo cotton.” Select **Save asset** and name it “Indigo yukata”. Add **Hairstyle → Text** for a low bun and **Lighting → Text** for warm lantern light. Choose a waist-up framing, gentle smile and hands on the table. Describe the food stall in text or attach a photo under **Background**. Select **Save look** and name it “Summer festival”. Native H3 can use both the yukata and location photos in one render.

Use the preview to check her face, hands and unobstructed mouth before applying the look. If the references compete with the face, try describing more of the scene in text. A pose that hides a laugh behind her hand is suitable for a silent reaction.

### What goes into video generation

The selected original or neutral master supplies identity. Studio combines the connected feature photos and text using fixed picture roles. When a workflow needs separate edits, each uses the preceding result and only the final preview becomes available. The sheet is for selecting and comparing references. Send **one approved, styled episode still** to Wan for matching silent motion. Feed that motion and the episode speech into InfiniteTalk. Keep all 32 reference images local. Reuse motion only when the framing, clothes, setting and lighting still match. A changed library tile leaves past episode files untouched.

### Photorealistic portraits with MiniMax H3 Image

Use the single-picture ComfyUI graph for text edits and generating new views. Add the [guided edit template](guide.md#add-a-second-picture-for-guided-edits) to use one or more visual references. Generate the original portrait once, then use MiniMax H3 Image reference editing to change her wardrobe, surroundings and expression. Keep the approved identity references separate from individual episode renders. Step 1 covers the RTX 3090 setup.

**Optional portrait experiment** — [Krea 2 Turbo](https://huggingface.co/krea/Krea-2-Turbo) is worth a separate test when designing a new face or photographic style. [Krea 2 Raw](https://huggingface.co/krea/Krea-2-Raw) is intended primarily for fine-tuning. The [Krea style reference guide](https://www.krea.ai/blog/style-references-krea-2) describes carrying an aesthetic between images. For a recurring host, use the same face reference with [MiniMax H3 Image](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image) for wardrobe and location edits. The studio can import a Krea portrait and has no Krea runtime dependency.

**Portrait direction** — Put the lens at the listener's eye height, within conversation distance. For the pilot, use a chest-up shot for close conversation. Frame from the waist up when her hands, a prop or a change of clothes matters to the story. Camera angle is independent of framing. Face the listener for sustained speech, use a slight three-quarter turn for a natural shift, and reserve profile for reference or a brief glance away. Leave space for captions in the final 16:9 composition. A small amount of ordinary room detail helps it feel like someone's home. Keep the lips and eyes clear. Avoid glossy skin, fixed smiles, extreme background blur and glamour lighting.

**Example reference edit prompt**

> Use the supplied portraits as references for the same adult Japanese woman. Preserve her facial proportions, apparent age, hairline and natural skin texture. She sits across a small kitchen table from someone she knows well, wearing a pale cotton cardigan. Eye-level view from the opposite chair. Her relaxed shoulders angle a little away from the camera. She looks into the lens with the slightest trace of a smile, as if she is about to admit something funny. Soft evening window light on one cheek, a warm lamp behind her. A small paper bag rests at the bottom edge of the frame. Unretouched everyday photograph, believable shadows, clear lips, no text or logos.

### Identity and realism test

1. Create an original face locally with MiniMax H3 Image. Approve a neutral front view, a three-quarter view and a small smile. Save the original PNGs in `assets/host01/v1/references/`. Verify each new angle against the first portrait.
2. Start every episode from those approved references. For the initial test, generate two variations each of the spring cardigan, summer yukata and winter scarf. Keep camera distance and framing consistent across the six stills.
3. Compare face crops first, then full frames. Reject changes to her apparent age, facial proportions or hairline. Check skin texture, eye focus and whether her mouth is clear enough for lip-sync.
4. Save the chosen kitchen portrait as `episodes/ep-<id>/look/approved.png` with its local workflow, prompt, seed, reference IDs and settings. Check it with captions and audio before allocating a video GPU.
5. Review the first, middle and last frames of the video against the approved still. If the portrait itself needs a correction, make it locally and update the affected shots. If only the motion drifts, keep the still and retry the affected video clip.

## 2. Control the kanji curriculum

The JLPT stopped publishing fixed kanji, vocabulary and grammar lists after its revision. Treat levels as study estimates and document editorial choices. See the [official JLPT FAQ](https://ns.jlpt.jp/e/faq/index.html) and [JLPT guidebook, questions 7–9](https://www.jlpt.jp/e/reference/pdf/guidebook_s_e.pdf#page=10).

### Build the working list

The current studio uses a starter set for each level in [kanji.ts](../packages/domain/src/kanji.ts). The richer curriculum and review schedule below are planned extensions.

1. Start with [kanji-data](https://github.com/davidluzgouveia/kanji-data). Record the source revision and attribution in `curriculum/sources.md`. Import characters whose `jlpt_new` value is 5 or 4. Keep the original level alongside any reviewed override.
2. Create `curriculum/characters.csv` with columns `kanji,source_level,course_level,first_episode,override_reason`. A blank first episode means the character has yet to be taught.
3. Create `curriculum/words.csv` with columns `word,reading,thai,course_level,first_episode,review_episodes`. Track readings at the word level. Knowing 日 in 日本 does not establish the reading of 今日.
4. For each episode, select up to **three new characters** and a few review words. Allow previously taught characters plus today's targets. In the N5 phase, keep N4 characters in kana. During the N4 phase, retain N5 review and introduce selected N4 targets.
5. Scan every learner-facing Japanese string, including captions, titles and transcripts. Flag unseen, unclassified and above-level kanji by line ID. Replace the whole word with its reviewed kana spelling or choose an easier expression. Preserve familiar katakana such as カーテン. Keep the original wording in the authoring file.
6. Check vocabulary, grammar and meaning separately. An unfamiliar compound made from familiar characters still needs an explanation or a rewrite. Track unfamiliar words for optional follow-up study. Keep script generation automatic.

**Example** — The pilot displays 二つ買った as 二つかった and 一回 as 一かい. Review words such as 一つ（ひとつ） and 一回（いっかい） in context. Avoid converting individual characters inside a word by guessing their readings.

### Suggested progression

| Stage | Type of scene | Natural reuse |
|---|---|---|
| N5 foundation | A familiar place, one small event, everyday objects | She bought 二つ to share. She planned to give you 一つ. |
| N5 consolidation | A new day in a place the listener knows | The same bakery returns in winter. She remembers what happened last time. |
| N4 bridge | Add a short memory or a simple change of plan | Introduce one or two N4 characters, such as 料 and 理 in 料理（りょうり）, alongside familiar verbs. |
| N4 expansion | Longer stories with connected scenes | Let earlier words return through objects, seasons and places. |

Use episodes +1, +3 and +7 as optional reminders for the writer. Skip a word if it feels forced. A quiet episode can use only familiar kanji. Move into N4 gradually when the N5 words recur comfortably in the stories. Keep a per-episode index of forms, readings and Thai meanings available outside the video.

## 3. Production workflow

| Stage | Where | Input → saved output |
|---|---|---|
| 1. Character and scene | Browser and optional local MiniMax H3 Image | Original portrait → reference sheet → episode preview |
| 2. Script | Codex CLI on the controller | Preview, story and lesson settings → automatic checks → `episode.json`, `studio.json` and `look/approved.png` |
| 3. Voice, timing and preview | Local RTX 3090 | Speech and room tone → `voice.wav`, `episode.wav`, `timeline.json`, captioned preview |
| 4. Video generation only | Colab L4 or A100 | Wan 2.2 motion clip for a new look → InfiniteTalk V2V with each new voice track |
| 5. Assembly and delivery | Local RTX 3090 | Downloaded clips → upscale, mix, caption, encode and review |

Run GPU-heavy local jobs sequentially. Release the image model and text encoder before starting speech synthesis or transcription. Start Colab only when the still, voice and shot timings are approved and a video clip needs rendering.

Budget for visible speech throughout the conversation. Keep her in frame for the confession and the last question. A glance down at a bag or a hand moving into frame can provide variety. Keep the clean voice and final mix on the same clock so an ambience change never requires a new face render.

### What the 15-second studio loop does

The loop is a **silent motion reference** for a particular appearance. The portrait establishes who she is. The clip shows how she sits, blinks, breathes and shifts her gaze in that setting. InfiniteTalk uses frames from the clip and the episode's speech to generate new talking footage. The finished performance changes with each script. V2V helps maintain continuity, but it can still change facial details.

| When | Tool and location | What to do |
|---|---|---|
| First time in the kitchen | MiniMax H3 Image on the RTX 3090 | Approve the face, cardigan, lighting and camera angle. |
| Once for that look | Wan 2.2 image-to-video in Colab | Create subtle, silent movement from the still. Join compatible shorter takes if needed to make roughly 15 seconds. Save the reusable source clips locally. |
| Every new conversation in the same setup | Local editing | Reuse the approved motion clips. Arrange enough footage for the new dry speech track. Skip Wan if the motion already fits. |
| Each new spoken performance | InfiniteTalk V2V in Colab | Supply that reference video and the matching dry speech. Render fresh lip movements and expressions. |
| Different outfit, location, camera angle or lighting | MiniMax locally, then Wan in Colab | Keep the same identity references. Create a new still and matching motion clips. |

**Why 15 seconds?** It is a convenient editing target. A shorter take is fine if it joins well. A longer take can reduce repetition. For the 30-second pilot, try two compatible 15-second takes. Watch the join at second 15. Match the head angle and shoulders across it and listen for the same uninterrupted speech. Add more variations only if you notice repeating gestures.

**Keep one-off actions separate.** A neutral shift of posture can repeat. Glancing down at the bag on まだあったかくて and sliding it toward the listener should happen once. Use a separate action clip at the right cue. Avoid reversing a hand movement or repeating it mechanically.

**Match the source to the voice.** Normalize motion clips to the frame rate expected by the runner. At 25 fps, 30 seconds needs 750 reference frames. Assemble and trim the reference to cover each speech segment, including any overlap. The [InfiniteTalk generation code](https://github.com/MeiGen-AI/InfiniteTalk/blob/main/wan/multitalk.py) samples source frames over time. Its [standard frame reader](https://github.com/MeiGen-AI/InfiniteTalk/blob/main/wan/utils/utils.py#L131-L143) returns the last source frame after the clip ends. It does not restart the source automatically.

Cache clips by approved still checksum, look ID and motion settings. Store them outside the episode folder so later episodes can reuse them. Keep the reference sequence for a specific line separate from the shared library.

### Project layout and planned production files

The [architecture guide](architecture.md) maps the current source code and explains how to add a feature. The [studio guide](guide.md) covers both ComfyUI exports. Paths below start at the repository root.

```text
apps/
  web/        React, strict TypeScript, Vite, Tailwind, shadcn/ui and React Flow
  api/        Fastify, Pino, local REST endpoints, job events and file storage
packages/
  contracts/  Zod request, response and episode definitions
  domain/     Reference plans, look instructions, language rules and kanji policy
  database/   Drizzle SQLite schema, migrations and metadata access
  providers/  Codex CLI, ComfyUI and optional local media adapters
workers/
  media/      Optional Python portrait check using uv, FFmpeg and ffprobe
prompts/episode.md
schemas/episode.schema.json
examples/
  addons/      Optional kanji report action
  cream-buns/  Pilot brief and four example lines
  yui/         Reference overview and 32 edit prompts
scripts/       Documentation checks, media check and example export
tests/         Vitest and Playwright tests with simulated providers
workflows/     Setup note and ignored local workflow files
```

**Working today** — Run `pnpm install --frozen-lockfile` once. `pnpm dev` serves both apps at `http://127.0.0.1:8765`. For a normal studio session, `pnpm start` builds and serves the production UI. The workspace uses Node 24. The editor keeps local choices in React and Zustand. TanStack Query loads server data. Keep this address and browser profile when upgrading so the original IndexedDB portraits, numeric view IDs and saved settings remain available.

**Saved work** — The API indexes existing episode folders on startup. The reader accepts early scripts with a `relationship` field. Existing downloads keep it. New stories use the direct conversational style without a relationship selector. The local library and job checkpoints live in `data/studio.sqlite`. Named assets and looks survive job cleanup. The server keeps batch inputs, generated views and temporary previews in `data/jobs/`. Completed and failed job files expire after 30 days at startup. A paused batch remains available until resumed or cancelled. See [storage and recovery](guide.md#storage-and-recovery) before moving a library.

Each successful script creates these files locally. Changing a character sheet later leaves the saved portrait intact.

```text
episodes/ep-<timestamp>-<suffix>/
  episode.json
  studio.json
  look/approved.png
```

The following layout is **planned** for the audio and video stages. The studio does not create these files yet.

```text
curriculum/
  sources.md  characters.csv  words.csv
assets/
  host01/v1/identity.md  host01/v1/shared-history.md  host01/v1/references/
  host01/v1/motion/kitchen-cardigan/neutral-a.mp4
  fonts/  voice-private/  ambience/
config/
  local.yaml  render.yaml
workflows/
  h3-portrait.json  h3-reference-edit.json
episodes/ep-<timestamp>-<suffix>/
  kanji-report.csv  look/continuity.md  look/settings.json  look/local-runs.csv
  audio/  voice.wav  ambience.wav  effects.wav  episode.wav  timeline.json
  shots.json  motion-reference.mp4  clips/  render-log.csv
  captions/  exports/  review.md
```

Keep private voice samples, credentials, model weights and large generated files outside version control. Save model revisions, the voice preset, authorized source references, seeds where supported, font versions and the curriculum revision. The series identity file records permanent features. The episode continuity file records the look and physical arrangement for that day.

### Master script example

The [pilot JSON](../examples/cream-buns/episode.json) contains four consecutive lines with all three pilot kanji. The offline tests check this example against the [episode format](../schemas/episode.schema.json). Keep line IDs stable for captions. Synthesize connected speech in passages and exclude acting directions and metadata from the spoken text. Keep a Thai transcript for the full story.

## 4. Step-by-step implementation

### Step 0 · Verify the workspace

1. Stop any previous studio using the same library. Install with `pnpm install --frozen-lockfile`. Confirm `pnpm exec node -v` reports Node 24. Start with `pnpm dev` or `pnpm start`.
2. For a migration, open the original address and check an existing portrait, a saved reference and an earlier script. For a new library, use Yui. Her first sheet has ten filled slots and 22 missing views.
3. Run `pnpm check` and `pnpm build`. Install Chromium once with `pnpm exec playwright install chromium` and run `pnpm test:e2e` for the desktop and phone flows. These checks use simulated responses. Test a real H3 workflow and Codex sign-in separately before production.
4. Optionally run `pnpm media:check`. The local worker decodes the sample portrait and reports its frame information. Speech and motion stages below remain planned.

**Pass when** the studio opens, the reference and script tools work, and earlier episode files stay intact.

### Step 1 · Select a reference and adjust the character

1. Upload the source under **Character**. Open **Reference sheet** and check the source thumbnail. Choose a consistent name for exports. Changing the name alone does not create a new character.
2. Connect the [single-image graph](guide.md#optional-minimax-h3-reference-editing-on-the-rtx-3090) and click **Check connection**. New characters start at **0 / 32**. Choose **Missing only → Generate 32**. A partial library shows the number remaining. Hanashi submits one render at a time, saves each view on disk and streams progress to the editor. The tab can close while the server and ComfyUI keep running. Reopen the same sheet to import finished views into the browser.
3. Use **Pause** to finish the current view and **Resume** to continue, including after restarting the studio. Hanashi checks ComfyUI history for a saved queue ID. If a submission was interrupted before confirmation, check the GPU queue before choosing **Retry failed**. **Cancel** stops new submissions. **Missing only** fills remaining slots. A render already queued on the GPU may still finish. **All 32 · replace existing** includes manually uploaded core views. Back up important files before a full rebuild. Missing-only recovery skips any occupied slots.
4. Check each result for matching eyes, jaw, hairline and age. Check elbows, finger counts, hand positions and cup handles. Select **Regenerate** to preview one candidate, then **Save this view** or **Discard**. **Replace** accepts an external picture. **Restore previous** recovers the last populated version after replacement or removal. The counter measures populated slots, not visual approval.
5. Save the overview PNG, prompt JSON and individual approved views in the host version folder. Browser storage can be cleared. Keep original-resolution ComfyUI outputs separately. If H3 is unavailable, use **Save prompts** or **Copy prompt** with the original and upload each finished photo.
6. Pick **Neutral master → Use as look base** or keep the original. In the [node editor](guide.md#edit-a-look-with-nodes), combine framing, angle and expression with [saved styling nodes](guide.md#reusable-styling-nodes). **Reference** can carry a separate pose or expression. Use the [guided edit workflow](guide.md#add-a-second-picture-for-guided-edits) for connected photos. Bypassed nodes are excluded. Use **Save look** before closing the tab, then reopen it from **Library → Looks** after a reload.
7. Choose **Render preview** or import an edited photo. Compare the result using **Show original**, apply **Use this look**, then use **Adjust** for crop and color. **Fit whole image** preserves a vertical composition. Download the episode still with the arrow on the main portrait. Codex receives the applied preview, and a successful script generation saves the same image as `look/approved.png`. Video generation remains a separate downstream step.

#### Optional local MiniMax H3 Image setup on the RTX 3090

**One-time setup**

1. On the RTX 3090 computer, check available system RAM, free GPU memory and disk space. Create the project folders above and keep the local and Colab environments separate.
2. Use ComfyUI with native MiniMax H3 Image support. The community [low-RAM nodes and example workflows](https://github.com/Rinne414/ComfyUI-MiniMaxH3-Tools#h3-image-low-ram) specify ComfyUI 0.45.0 or later. Install the nodes locally and record the working revisions.
3. Follow the [ComfyUI model layout](https://huggingface.co/Comfy-Org/MiniMax-H3-Image) and the download links in the example workflows. Start with these three files under the local ComfyUI installation.

| Folder | Model file | Approximate disk size |
|---|---|---:|
| `models/diffusion_models/` | `minimax_h3_image_pruned_w4a8.safetensors` | 12.5 GB |
| `models/text_encoders/` | `qwen3vl_32b_minimax_h3_int8_convrot.safetensors` | 27 GB |
| `models/vae/` | `minimax_h3_image_vae_fp16.safetensors` | 1.2 GB |

Allow about **40.7 GB of disk space for the weights** plus room for ComfyUI, caches and outputs. The low-RAM workflow releases the text encoder before loading the image model. Its author reports a successful run on a 24 GB RTX 3090 with 32 GB of system RAM. This computer's system RAM and performance still need to be checked. [Configuration and measurements](https://github.com/Rinne414/ComfyUI-MiniMaxH3-Tools#h3-image-low-ram)

**First local run**

1. Open `MiniMax-H3-Image_T2I_Low_RAM.json`. Bypass the optional prompt expander and feed the prompt directly to the low-RAM encoder. Start with one image, the 4 MP landscape preset, six steps and CFG 1. Use the portrait direction in section 1 to create the original face. Save the working graph as `workflows/h3-portrait.json`.
2. Open `MiniMax-H3-Image_Edit_Low_RAM.json` with one approved portrait. Keep prompt expansion off. Try the kitchen scene, then the seasonal identity test in section 1. For guided edits, test the two-picture example with a second angle or wardrobe guide and verify the input order. Measure the memory cost separately. Save the edit graph as `workflows/h3-reference-edit.json`.
3. Record the dimensions, reference count, elapsed time, peak GPU memory and system RAM for each trial in `look/local-runs.csv`. If memory runs short, close other GPU jobs, confirm the encoder unloads, retry with one reference and reduce resolution if needed. Keep still generation local while troubleshooting.
4. Use `pnpm media:check <episode-id>` on a saved portrait to check local decoding. Check libass, Japanese and Thai fonts, and a short NVENC encode separately. Keep a CPU `libx264` fallback. Record permitted uses of portraits, voice references and sound effects.

**Pass when** local portrait generation and reference editing both succeed, the same woman is recognizable in all three looks, and a local test MP4 displays 二つとも食べちゃった and กินหมดทั้งสองชิ้นเลย correctly with sound. No Colab runtime is needed for this test.

### Step 2 · Generate the script automatically

The UI uses the same sign-in pattern as [Freefall](https://github.com/walidboulanouar/freefall). **Codex CLI** shows the current ChatGPT connection, opens Codex sign-in if needed and offers a model override. The server runs a separate, read-only, ephemeral `codex exec` request. It passes the selected preview with `--image`, supplies a [writing prompt](../prompts/episode.md) and requests the [episode schema](../schemas/episode.schema.json). The brief and image are sent to the configured ChatGPT service only when generating the script. The CLI runs locally and does not use Colab.

1. Set the character name. Select **My idea** for a brief in Thai, Japanese or English. Use **Surprise me** to combine a detail from the portrait with an unexpected event. Shuffle to change the twist.
2. Choose N5 or N4 and a target duration of 30 seconds, one minute or three minutes. Length is estimated from the dialogue and can change after synthesis.
3. Select **Generate script**. The app automatically checks the schema, ID uniqueness, required fields, allowed kanji, target occurrences and the presence of kana, romaji and Thai. It requests one correction if validation fails. A second failure shows an error and leaves previous episodes intact.
4. Once checks pass, the server writes the complete episode folder and opens **Scripts**. Reading the result, copying the Japanese and downloading JSON are optional. The next production step can consume `episode.json` directly. Treat translations and pronunciation as generated estimates.

**Pass when** a new episode appears automatically, the saved portrait matches the preview, and no accept or publish click is needed. The original [bakery brief](../examples/cream-buns/brief.md) remains a writing example.

### Step 3 · Choose and preserve her voice

- For the initial voice test, compare [Fish Audio S2-Pro](https://huggingface.co/fishaudio/s2-pro) and [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) on the same passage at matched loudness. Check terms before distribution. S2-Pro requires separate commercial permission for commercial use.
- Test both a conversational telling and a close, soft delivery. Compare pitch accent, consonants, long vowels, natural breaths, speaker consistency, VRAM and generation time. Listen for the shift from defending herself to admitting 二つとも食べちゃった. Keep the pitch movement of casual speech even at low volume.
- Synthesize connected passages. If a correction is needed, regenerate enough of the surrounding thought to preserve the melody of the sentence. Save the selected voice reference, settings and pronunciation overrides. Compare future episodes against that baseline.

**Pass when** she sounds like the same woman in both deliveries, the words stay intelligible at low volume and the pauses feel natural.

### Step 4 · Mix the conversation and align the captions

1. Keep separate tracks for dry speech, room tone and a small number of sounds from the table. Use a common sample rate and a shared start time. Preserve the breath before the admission.
2. Listen without looking at the timeline. Keep the voice close and clear. Leave a moment for a reaction after おぼえてる？ without pretending the listener spoke. Time the paper bag to her hand movement and keep it below her voice.
3. Align the generated Japanese text to the finished voice track. For the pilot, mark each line by ear against the waveform. For longer episodes, test a Japanese forced aligner and review its boundaries. Store line ID, start, end and shot references in `timeline.json`. Time spot sounds separately.
4. Use [Faster-Whisper](https://github.com/SYSTRAN/faster-whisper) on the dry voice to flag omissions. Check suspected mismatches by ear. Never assign lines by transcript segment number.
5. Export `voice.wav` with silence where she is quiet, and `episode.wav` with the ambience and effects mixed in. Match their exact sample counts. Listen on headphones and a phone speaker before rendering.

**Pass when** the story works with eyes closed, no effect swallows a word, and both WAVs stay aligned from the first ねえ to the final question.

### Step 5 · Make a short preview

Render a still-image preview with a clean picture and selectable caption files. Generate ASS for local styled playback or a separate burned-in edition. Keep an unobstructed view of her face, hands and the action.

| Viewing option | What the listener sees |
|---|---|
| Yui’s vertical default | [V3](guide.md#optional-local-subtitles) centers Japanese above steady Thai. The spoken group turns pink and the matching romaji turns light pink. |
| Japanese only | A single understated Japanese line using the approved N5–N4 spellings |
| Reading support | Japanese, kana reading and natural Thai |
| Beginner | Japanese, kana, romaji once and Thai, available separately |
| Caption-free | Clean picture with all text hidden |

Split cues at natural boundaries. Clear them when speech ends so the listener can watch the action. Check Thai marks, kana, wrapping and contrast on a phone. Put the full bilingual text, readings and word notes in the companion transcript.

**Pass when** the scene feels complete with captions off, a beginner can follow with them on and a Thai correction leaves the audio unchanged.

### Step 6 · Generate motion and speech video in Colab

1. Prepare the approved portrait, shot instructions and the matching 30 seconds of `voice.wav` locally. Check the motion library first. If the look already has suitable clips, assemble `motion-reference.mp4` locally and skip step 3. Keep private voice references, MiniMax weights, room tone and subtitles local.
2. Use the [Colab CLI](https://github.com/googlecolab/google-colab-cli) to record usage, request an A100 if available and check the assigned VRAM with `nvidia-smi`. Set up cleanup immediately. Upload only the inputs and runner needed for the current video job.
3. **New look only.** Use [Wan 2.2](https://github.com/Wan-Video/Wan2.2) in image-to-video mode. Its documented single-GPU A14B example calls for at least 80 GB VRAM. For a 40 GB A100 or a 24 GB L4, start with the documented TI2V-5B image-input recipe with CPU offloading. Generate the neutral takes, download them, then release the session while reviewing and assembling the reference locally. Keep only the takes that preserve her identity.
4. **New dialogue.** Once the reference is ready, start a video session if needed. Supply `motion-reference.mp4` and the matching dry voice to [InfiniteTalk V2V](https://github.com/MeiGen-AI/InfiniteTalk) at 480p with its documented Wan 2.1 I2V 14B base. Wan 2.2 supplies the source footage. InfiniteTalk loads its own model. Benchmark a short segment before committing to a long render.
5. Save completed clips to persistent storage, download them, and verify they decode with the expected duration. Stop each session on success, error or interruption. Confirm shutdown and record usage. Review the join, eye contact, lip edges and the smile during 二つとも食べちゃった locally.

**What the A100 can do without NVENC**

The A100 can generate the video frames. [NVIDIA confirms that it lacks NVENC](https://forums.developer.nvidia.com/t/nvjpegs-jpeg-encode-performance-on-ampere-a100/202349/5), the dedicated hardware encoder used by FFmpeg's `h264_nvenc`. Hardcoding that encoder on an A100 can cause export to fail after inference has finished. Check the video runner's save path with a one-second test before a long job.

- **In Colab**, save generated frames as a PNG sequence or use CPU `libx264` for a high-quality intermediate clip. Retain the source frames or a verified intermediate until the download is safe. If encoding fails, retry encoding from saved frames.
- **On the RTX 3090**, assemble, upscale, add subtitles and encode the delivery MP4 with `h264_nvenc`. Keep CPU `libx264` as a fallback. Changing the encoder does not require another AI render.

**Pass when** the 30-second video plays in sync across the join, the downloaded file is valid, the source motion is reusable and all Colab sessions have stopped.

### Step 7 · Test continuity and recovery across multiple clips

- Test two or more consecutive clips from a single seated conversation. Try 15–30 second render chunks with overlapping handles while the final shot plays continuously. Test 90 seconds when the script supports it. Keep the original audio continuous.
- Save each shot's ID, identity version, episode look, motion source, model settings, input checksums, frame count and status. Include the matching dry voice interval only for visible speech. Derive boundaries from absolute timeline positions at a stable frame rate.
- Save validated clips to persistent storage as they finish. On restart, verify checksums and frame counts before skipping completed work. A failed download should be recoverable without repeating inference.
- Match her gaze, posture, hair, table edge and the position of the bag across joins. Watch for a frozen stare, exaggerated mouth motion or a smile that resets after each sentence. If a join fails, retry that section and preserve her reaction on camera.
- Interrupt a test after one clip and resume. Confirm the first clip is reused. Add automatic cleanup on exit, a spending limit and a check for leftover sessions.

**Pass when** the continuous take has no distracting jumps or accumulating audio drift and the recovery test succeeds.

### Step 8 · Assemble the full pilot locally

1. Place the direct-to-camera clips on the approved timeline. Mute generated video audio and use the mixed `episode.wav` as the final soundtrack. Hold the last look long enough for a reaction.
2. Compare standard resizing with [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) on a short face shot. Keep the simpler version if the enhancement adds flicker or artificial skin texture.
3. Set an explicit 1920 × 1080 output. Doubling 832 × 480 produces 1664 × 960. Scale proportionally to cover the frame, then crop centrally or pad to preserve the full composition. Check the host framing.
4. Save a caption-free picture master. Add captions at final resolution. Encode locally with NVENC or `libx264`. Preserve the WAV separately and use AAC for the delivery MP4.
5. Export the caption-free video, Japanese and supported caption tracks, a Japanese-captioned MP4 for players without subtitle support, listening audio and the bilingual transcript. Check that the caption-free version contains no baked-in text.
6. Check the first, middle and last cues, every join and each target reading. Compare audio and picture duration with ffprobe. Aim for a difference of at most one frame on the master.

**Pass when** the full scene plays smoothly on a phone and desktop, the character matches her references, and the audio and subtitles match the saved episode. Save notes in `review.md`.

### Step 9 · Automate after the pilot passes

Give each step a separate entry point. Add a single episode command only after the steps work independently. Use a dry run to show missing inputs, local tasks and the exact list of video shots needing generation. Skip Colab entirely if that list is empty. Test this by changing a Thai subtitle and confirming zero new sessions.

| Change | Rebuild | Reuse |
|---|---|---|
| Thai translation or caption style | Affected captions, transcript and exports | Speech and picture |
| Display spelling with unchanged speech | Kanji report and affected text assets | Approved audio and footage |
| Ambience level with unchanged timing | Final mix and mux | Dry speech, timings and all shots |
| New dialogue, same look | Codex script, automatic checks, audio, timing, reference assembly and affected InfiniteTalk shots | Portrait and matching Wan motion clips |
| New costume or setting | Local MiniMax H3 Image edit and approval, then affected video shots in Colab | Series identity and voice preset |

Build an excerpt for a second episode with a different ID, place and season. Check for hardcoded paths. Watch a cut from spring to summer with captions off, then listen without the picture. She should be recognizable both ways. Try longer stories when the writing, sound and available compute justify them.

## 5. Measure Colab video cost before scaling

Local portrait generation, reference edits, audio production, subtitles, upscaling and encoding consume zero Colab units. Log their local runtime separately. Track Codex usage separately. Budget Wan generation once per new look or new gesture. With existing motion clips, budget Colab time for InfiniteTalk and session overhead only.

Google lists [200 Colab compute units for AI Pro](https://support.google.com/googleone/answer/14534406?hl=en). Confirm the account balance and current rate each time. [Resource availability can vary](https://support.google.com/googleone/answer/16105039?hl=en). Keep the local still-image story available if no suitable GPU is assigned.

Record one row per session in `render-log.csv`. Keep the startup and transfer times separate from inference so that a short test does not multiply startup overhead across every shot.

| Run | GPU and model | Usable host seconds | Setup + transfer min | Inference min incl. retries | Units spent | Issues |
|---|---|---:|---:|---:|---:|---|
| New motion library | Pending | — | — | — | — | — |
| 30-second V2V test | Pending | — | — | — | — | — |
| 90-second test | Pending | — | — | — | — | — |
| Full pilot | Pending | — | — | — | — | — |

- **Recurring cost per usable host minute** = units spent on V2V sessions ÷ accepted minutes of talking footage. Track reusable motion costs separately.
- **Projected episode cost** = sum of each required session’s hourly unit rate × billable minutes ÷ 60. Include setup, transfer, encoding and retries. Add a Wan session only when creating motion.
- **Monthly capacity** = available monthly units after reserve ÷ measured units per complete episode, rounded down.

For an illustrative schedule of 13 episodes per month, a 20% reserve leaves 160 of 200 units, or about **12.3 units per episode**. Use the measured pilot to decide whether to adjust clip length, GPU choice or release schedule while keeping her on screen.

## 6. Repeatable release checklist

- [ ] She sounds like she is talking to one familiar person. The story makes sense with eyes closed and feels natural with captions off.
- [ ] The woman looks and sounds like the approved host in both the previous episode and this one.
- [ ] Wardrobe, props, lighting, background action and sound remain consistent across joins.
- [ ] Each Japanese word is audible above the ambience. No unwanted clip audio or abrupt loops remain.
- [ ] Automatic kanji and subtitle checks passed. The timing matches the spoken track.
- [ ] The default captions are legible on a phone. The clean video, supported captions and transcript are available.
- [ ] The episode brief, generated script, MiniMax portrait, motion library IDs, workflow settings, audio tracks, timeline, master and review notes are archived.
- [ ] Every Colab job corresponds to a video render. Generated clips are backed up, sessions are stopped and costs are recorded.

**First action** — Open the studio, try **Surprise me** with the included café portrait, then generate a script. The saved JSON and portrait form the starting point for the audio and video stages.
