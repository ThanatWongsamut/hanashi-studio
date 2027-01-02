# Hanashi Studio architecture

[Quick start](../README.md#quick-start) · [Studio guide](guide.md) · [Handover](handover.md) · [Agent instructions](../AGENTS.md)

One local Fastify process serves React and the API at `http://127.0.0.1:8765`. In development it mounts Vite with hot updates. For a production session, `pnpm start` builds the client and `pnpm serve` runs the TypeScript API with `tsx`. Both use the same browser origin, library and routes.

## Where to make a change

| Area | Start here |
| --- | --- |
| Page layout and navigation | [App.tsx](../apps/web/src/App.tsx), [shared components](../apps/web/src/components), [Tailwind and feature styles](../apps/web/src/styles) |
| Photo and reference sheet | [CharacterPanel](../apps/web/src/features/character/CharacterPanel.tsx), [ReferenceSheet](../apps/web/src/features/character/ReferenceSheet.tsx), [useBatch](../apps/web/src/features/character/useBatch.ts) |
| Look editor | [LookEditor](../apps/web/src/features/character/LookEditor.tsx), [React Flow board](../apps/web/src/features/character/FlowBoard.tsx), [fields](../apps/web/src/features/character/LookFields.tsx) |
| Local assets and saved looks | [Library controls](../apps/web/src/features/character/NodeLibrary.tsx), [snapshots](../apps/web/src/features/character/look-library.ts), [routes](../apps/api/src/routes/library.ts), [database operations](../packages/database/src/library.ts) |
| Story, Codex sign-in and library | [Story features](../apps/web/src/features/story), [typed API client](../apps/web/src/lib/api.ts) |
| Shared requests and responses | [Zod contracts](../packages/contracts/src), [export command](../scripts/export-prompts.ts) |
| Japanese and visual rules | [Episode checks](../packages/domain/src/episode.ts), [kanji](../packages/domain/src/kanji.ts), [views](../packages/domain/src/references.ts), [look prompt](../packages/domain/src/look-prompt.ts) |
| API, configuration and jobs | [Entry point](../apps/api/src/index.ts), [server factory](../apps/api/src/app.ts), [routes](../apps/api/src/routes), [queue](../apps/api/src/jobs/queue.ts) |
| Library and job persistence | [Drizzle schema](../packages/database/src/schema.ts), [migrations](../packages/database/migrations), [file stores](../apps/api/src/storage) |
| Integrations | [Provider interfaces](../packages/providers/src/types.ts), [Codex](../packages/providers/src/codex.ts), [ComfyUI](../packages/providers/src/comfyui.ts), [Python worker](../workers/media/check_portrait.py) |

`apps/web` imports `@hanashi/contracts` and browser-safe `@hanashi/domain` exports. Keep Node-only prompt reads in `@hanashi/domain/episode`. The API supplies provider implementations to `createStudio`. Tests substitute the providers at that boundary.

## How a request moves through the app

1. **Prepare a look.** React owns temporary choices and Zustand holds the portrait, drafts and progress. React Flow renders movable sources on desktop. A narrow screen stacks the same controls vertically. Both layouts share the planner.
2. **Submit.** The client sends a PNG data URL with validated settings. Fastify checks the request origin and payload. The API returns a job ID after its first checkpoint. The local queue permits one writer and one GPU operation at a time. A second request in a busy category is rejected. This keeps bulk renders from monopolizing the script writer.
3. **Observe.** `watchJob` reads complete snapshots over server-sent events and falls back to HTTP status requests. TanStack Query holds server state. Individual preview bytes are fetched on completion. The UI only applies a candidate after **Use this look** or **Save this view**.
4. **Save.** A script uses the applied canvas, independent of draft styling instructions. The Codex adapter validates the response and can request one correction. The episode store writes a temporary folder, renames it atomically and indexes the summary in SQLite. The reader opens automatically.

### Styling nodes and the local library

[The adapter definitions](../packages/contracts/src/looks.ts) allow one node per feature. [Node state](../apps/web/src/features/character/adapter-state.ts) moves any matching text or general guide into the feature node. [Active inputs](../packages/domain/src/active-look.ts) exclude bypassed nodes, inactive modes, shadowed fields and disconnected pictures. An asset holds a single node. A look holds the original, character, optional master and general guide, active settings and ordered nodes. Restoring it only changes the draft. The generated image, editor positions and remaining sheet stay separate.

The [contract](../packages/contracts/src/library.ts) limits each look to one node per category. The [server](../apps/api/src/storage/library.ts) checks slot choices, validates the plan and replaces designated PNG fields with SHA-256 keys. [Migration 0001](../packages/database/migrations/0001_look_library.sql) adds `library_items`, `library_images` and `library_links` without rewriting scripts or jobs. Identical PNGs share one blob. Replacement and deletion remove the old links and any unreferenced blobs in the same transaction. Job cleanup never expires library items.

Names are unique per category after trimming, NFC normalization and lowercasing. A replacement must match the same category, name, ID and `updated` revision. Renames and deletions also check the revision. A conflicting request returns HTTP 409. Old IndexedDB keys retain their `look-preset-v1:` prefix. **Copy to library** explicitly creates a disk copy and preserves the browser record.

[The planner](../packages/domain/src/adapters.ts) builds a single prompt and ordered guide list for native edits. Only active inputs enter the plan. The portrait is always first. Next comes a connected angle, expression or pose, then hairstyle, clothing, background, accessories, makeup, season and lighting. Absent roles consume no picture number. In the text attached to a feature photo, `<Picture 2>` follows that photo to its assigned slot. In global text it follows the connected general reference when present. Other picture numbers are literal. A text-only edit or a single guide keeps the existing request shape.

[The client](../apps/web/src/features/character/look-request.ts) sends `change` and two to eight `guides` when the renderer advertises `multiReference`. The [provider](../packages/providers/src/comfyui.ts) checks the input links on a trusted paired graph, clones the guide loader for each additional picture and extends the encoder in memory. It preserves the base sizing link and configured seed. Additional consumers of either guide output require paired editing. The local graph determines capability even when the renderer is offline. A native job rejects variation, a singular `guide` or `extraPasses`. Rendering never calls the script writer.

For a renderer without this capability, the client sends the first `guide` and `change` plus `extraPasses` in the original order. Both paths [validate PNG chunks and scanlines](../apps/api/src/storage/png.ts) before reserving the GPU. A single job holds the GPU until completion, failure or cancellation. Only a completed preview is published. Uploaded and intermediate files may remain on the renderer.

Once the image renderer reports a finished file, Studio retries a failed download once using the same file URL. A provider can throw `RenderRejected` for a definite submission rejection or failed execution. The queue sets `renderRejected` on the error status so the editor can offer an explicit paired retry after a native failure. A transport error, a failed download or cancellation never triggers this offer. If the browser loses contact with a submitted job or cannot decode the preview, it keeps the job ID and prompt for the current draft. **Retry preview** reconnects to that job without another submission.

### Reference batches

[The batch runner](../apps/api/src/jobs/batch.ts) derives instructions from stable numeric slot IDs. It submits each requested slot with the same source PNG. It checkpoints the current slot, ComfyUI receipt and result. A failed view is recorded and the batch continues. A completed batch may therefore include failures.

Closing the browser leaves the server running. Reopening the same sheet loads its latest batch. [Per-slot records](../apps/web/src/features/character/sheet-storage.ts) include the last imported batch ID so reloading cannot overwrite a later manual replacement. **Pause** waits for the current view. After restart, an interrupted batch becomes paused. **Resume** reuses a known receipt. An unconfirmed submission is flagged for explicit retry. Cancellation stops local work, but a submitted GPU render may finish independently.

## Storage and compatibility

| Location | Contents |
| --- | --- |
| IndexedDB `hanashi`, store `portraits` | `current`, `sheet-v1-…` per original source and individual view overrides, plus older browser presets. A saved deletion overrides a sample image. |
| Local and session storage | `hanashi.settings.v1` stores the form. `activeScript` lets a refreshed tab follow a script. |
| `episodes/ep-<timestamp>-<suffix>/` | `episode.json`, `studio.json` and the submitted `look/approved.png`. The startup scan indexes earlier summaries without rewriting files. |
| `data/` | `studio.sqlite` tracks jobs, indexes scripts and stores named assets and looks with their private images. A separate SQLite write lock on `owner.sqlite` protects recovery. `jobs/` stores image files. See [retention](guide.md#storage-and-recovery). |
| `workflows/` | Private [ComfyUI API graphs](../workflows/README.md). |
| `assets/` | Private host assets, including each identity’s subtitle profile and fonts. The subtitle worker resolves them relative to the episode’s library. |

`HANASHI_HOME` sets the library root for the server. It defaults to the repository root. Keep `episodes/`, `data/`, `workflows/` and `assets/` together when [moving the library](guide.md#moving-a-project). `PORT`, `CODEX_BIN` and `COMFY_URL` configure the listener and integrations. Keep `/yui.png` stable because its full URL identifies the sample sheet. The reader accepts the legacy `relationship` string so older JSON downloads keep it. The current generation schema stays strict and omits that field. A different port creates a different browser origin.

The [web server](../apps/api/src/routes/web.ts) serves allowlisted build assets or Vite middleware. Keep personal files outside the public directory. Pino request logging is disabled. Do not add request bodies, prompts, images or tokens to logs.

## Local HTTP API

Use [api and watchJob](../apps/web/src/lib/api.ts) in browser code. Requests must use the exact loopback host and port. Changes also require a matching `Origin` and `X-Studio: hanashi`. Library reads also require `X-Studio: hanashi`. JSON request bodies have a 28 MiB limit.

| Method and path | Purpose |
| --- | --- |
| `GET /api/status`, `POST /api/login` | Read CLI account state or begin sign-in |
| `GET /api/default-portrait` | With `X-Studio: hanashi`, read the optional library PNG or receive HTTP 204. A previously saved portrait takes priority in the browser. |
| `GET /api/library`, `GET /api/library/:id` | List summaries and small thumbnails, or load a single item with its full images |
| `POST /api/library` | Save an asset or look. Include `replace: {id, updated}` for an explicit update |
| `PATCH /api/library/:id`, `DELETE /api/library/:id` | Rename with `{name, updated}` or delete with `{updated}` |
| `GET /api/renderer` | Check the single-image workflow. Add `?guide=1` to check guided editing and optional `multiReference` support |
| `POST /api/jobs` | Start `script`, `edit`, `references` or a registered action. Returns HTTP 202 and an ID |
| `GET /api/jobs/:id`, `DELETE /api/jobs/:id` | Read a snapshot or request cancellation |
| `GET /api/jobs/:id/events` | Receive snapshots over SSE until the job stops working |
| `POST /api/jobs/:id/pause`, `/resume`, `/retry` | Pause a batch, continue it or retry failed views |
| `GET /api/batches/:key` | Find the latest batch for a sheet, or `null` |
| `GET /api/jobs/:id/views/:slot` | Retrieve one completed PNG |
| `GET /api/scripts` | List saved summaries, newest first |
| `GET /api/scripts/:id`, `GET /api/scripts/:id/image` | Load a script or its saved portrait |

## Adding a feature

### Add a preset or guide

Append a description to `fields.clothing` in [look-prompt.ts](../packages/domain/src/look-prompt.ts). The first value names the field. Remaining values become preset buttons. Test the composed instructions with and without a connected guide.

To add a node category, update `adapterKinds`, the matching `LookKey`, the slot map in [adapters.ts](../packages/domain/src/adapters.ts), and the icon in [AdapterNode](../apps/web/src/features/character/AdapterNode.tsx). Update the [asset categories](../apps/web/src/features/character/LibraryItems.tsx), saved fields and native picture order. Review the `maxGuides` bound. Cover all input modes, bypass, persistence and the mobile layout in [planner tests](../tests/adapters.test.ts) and [browser tests](../tests/e2e/adapters.spec.ts).

For a new guide allocate an unused ID in [references.ts](../packages/domain/src/references.ts). Add the ID to the appropriate optional section and define the instruction for picture 2. Preserve existing IDs and the 32 core entries. Run `pnpm examples` and review the output.

### Replace a provider

Implement `Writer` or `Renderer` and inject it at [startup](../apps/api/src/index.ts). Respect `signal`, report progress, and keep provider-specific files inside the adapter. A renderer returns a PNG data URL. Persist an external submission ID through `onQueued` and honor a supplied `receipt` on resume. Preserve the one-picture and two-picture paths. Test the adapter separately and exercise the existing routes with a deterministic fake.

### Add a job type

Start from the [kanji report](../examples/addons/kanji-report.ts). It uses `defineAction` to check the input before scheduling. Add the import in `apps/api/src/index.ts` and supply the action when building the studio.

```ts
import { createKanjiReport } from '../../../examples/addons/kanji-report.ts';

// Inside the createStudio options
extraActions: (episodes) => ({ kanjiReport: createKanjiReport(episodes) }),
```

Send `{ action: 'kanjiReport', episodeId }` to `POST /api/jobs`. Follow the returned ID. The final snapshot includes `counts`. Add a Zod response schema for the new fields before displaying them. The [server tests](../tests/server.test.ts) demonstrate registration, invalid inputs and collisions. The example is optional and stays unregistered by default.

### Check a local media tool

`pnpm media:check` runs the [provider adapter](../packages/providers/src/media.ts) against Yui. Pass an episode ID to inspect a saved frame. The adapter passes PNG bytes over stdin to an offline uv process. The Python worker probes metadata, decodes one frame with FFmpeg and reports JSON. A timeout bounds the process. Neither normal studio use nor offline unit tests require Python.

The [voice audition](../workers/media/voice_sample.py) and [subtitle](../workers/media/subtitles.py) commands run separately from Fastify. They consume saved files and have no access to the browser's draft state. See the [local media instructions](guide.md#optional-local-voice-auditions) for inputs and dependencies. With the subtitle dependencies installed, run `python -m unittest discover -s workers/media` from the repository root. The tests use the public cream bun example and temporary files.

## Checking changes

Run `pnpm check` and `pnpm build`. For database changes, run `pnpm --filter @hanashi/database exec drizzle-kit generate --name <change>` and review the migration before starting the app. Verify a fresh library and a copy of an earlier one.

Run `pnpm exec playwright install chromium` once, then `pnpm test:e2e`. The [browser suite](../tests/e2e/studio.spec.ts) uses temporary files, the built UI and simulated providers. Validate real account or GPU behavior separately when those integrations are configured.
