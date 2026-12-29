# Architecture and extensions

[Quick start](../README.md#quick-start) · [Studio guide](guide.md) · [Production plan](handover.md) · [Agent guide](../AGENTS.md)

Hanashi is a single-user Node.js application. The browser loads native ES modules and CSS directly. The server binds to `127.0.0.1` and supplies the UI and a small JSON API. There is no database service, bundler or plugin loader.

## Where to make a change

| Change | Start here | Check it with |
| --- | --- | --- |
| N5 and N4 lists, input and episode checks | [domain/kanji.js](../src/domain/kanji.js), [domain/episode.js](../src/domain/episode.js) | [Episode tests](../tests/episode.test.js) |
| Narration, line fields or output structure | [Writing prompt](../prompts/episode.md), [schema](../schemas/episode.schema.json), [pilot JSON](../examples/cream-buns/episode.json) | Episode tests and [script reader](../src/web/story/library.js) |
| Reference slots, batches and guide behavior | [references.js](../src/web/character/references.js), [sheet.js](../src/web/character/sheet.js) | [Reference tests](../tests/references.test.js) and `npm run examples` |
| Styling presets and the node editor | [look-prompt.js](../src/web/character/look-prompt.js), [looks.js](../src/web/character/looks.js), [workflow.js](../src/web/character/workflow.js) | Reference tests and a browser preview |
| Story input, random twists or saved scripts | [story/editor.js](../src/web/story/editor.js), [story/library.js](../src/web/story/library.js) | [Server tests](../tests/server.test.js) and a browser preview |
| Layout, dialogs and navigation | [index.html](../src/web/index.html), [styles](../src/web/styles), [web/app.js](../src/web/app.js) | [Web checks](../tests/web.test.js) and narrow and wide screens |
| Codex flags or the ComfyUI protocol | [providers](../src/providers) | [CLI tests](../tests/codex.test.js) and [render tests](../tests/comfyui.test.js) |
| Job validation and execution | [actions.js](../src/server/actions.js), [jobs.js](../src/server/jobs.js) | Server tests |
| Local HTTP, files and configuration | [app.js](../src/server/app.js), [episode-store.js](../src/server/episode-store.js), [config.js](../src/server/config.js) | Server tests |

## How a request moves through the app

1. [The server entry point](../src/server/index.js) creates a writer, renderer and episode store and passes them to `createStudio`. Only the entry point listens on the configured port. Tests supply substitutes and bind temporary loopback ports.
2. [The UI entry point](../src/web/app.js) connects the portrait, look, story and library modules. [The API client](../src/web/api.js) submits an action, displays progress, polls its status and handles cancellation.
3. The HTTP handler checks the host and origin, reads a bounded JSON body and dispatches the named action. Its synchronous `prepare(input)` validates the request before the worker is reserved.
4. The job manager supplies `id`, `signal` and `progress(message)` to `run`. One job runs at a time. Status moves from `working` to `done` or `error`. Completed statuses expire after ten minutes or on server restart.
5. A **script** job asks the writer for structured output. The Codex adapter checks the result and allows one repair attempt. The store writes a temporary folder and renames it after all files are ready. The browser opens the saved episode automatically.
6. An **edit** job returns a PNG preview. An individual reference render needs **Save this view**. A batch saves each successful slot as it finishes. An episode styling change takes effect with **Use this look**.

Cancellation signals the provider. A ComfyUI job already in its queue may finish independently. Batch progress comes from saved images, so **Missing only** can resume after an interruption.

## Storage and compatibility

| Location | Contents and constraints |
| --- | --- |
| IndexedDB `hanashi`, store `portraits` | Current portrait, original image, one sheet per source and one previous version per edited slot. Numeric slot IDs are persistent. |
| Browser storage | `hanashi.settings.v1` holds the story form. `sessionStorage.activeScript` lets a refreshed tab reconnect to an active script job. |
| `episodes/ep-<timestamp>-<suffix>/` | `episode.json` is the script, `studio.json` is the library summary and source brief, `look/approved.png` is the exact submitted preview. |
| `workflows/` | Private ComfyUI API exports. See [workflow filenames](../workflows/README.md). |
| [Web assets](../src/web/assets) and [examples](../examples) | Public, reproducible samples. Keep user content in ignored paths. |

[Static serving](../src/server/static.js) lists approved file types under `src/web/` at startup. Restart after adding files. The `/yui.png` alias preserves the sample’s original sheet key. A new hostname or port creates a different browser storage origin.

## Local HTTP API

Use `api()` and `job()` from the browser. Requests must use the exact loopback host and port. Mutations also require the matching `Origin` and `X-Studio: hanashi`. Job requests use `application/json`, accept at most 28 MiB and carry PNG data URLs. This app is intended for a trusted local machine.

| Method and path | Purpose |
| --- | --- |
| `GET /api/status`, `POST /api/login` | Check the CLI session or start sign-in |
| `GET /api/renderer` | Check the single-image workflow. Append `?guide=1` for the pair |
| `POST /api/jobs` | Start `script` or `edit` and return an ID with HTTP 202 |
| `GET /api/jobs/<id>`, `DELETE /api/jobs/<id>` | Read progress or request cancellation |
| `GET /api/scripts` | List saved summaries, newest first |
| `GET /api/scripts/<id>`, `GET /api/scripts/<id>/image` | Load a script or its saved PNG |

## Adding a feature

### Add a preset or guide

For a clothing preset, append the description to `fields.clothing` in [look-prompt.js](../src/web/character/look-prompt.js). The first entry names the field and the remaining entries become buttons. Check the generated prompt with and without a connected guide.

For another optional guide, choose an unused ID in [references.js](../src/web/character/references.js) and add it to a section with `extra: true` and `guide: true`. Preserve existing IDs and the 32 core slots. Check the guide’s instructions in `guideFor` and its display in the sheet. When core prompts change, run `npm run examples` and review the exported diff.

### Replace a provider

Implement the relevant interface in `src/providers/` and construct it in [server/index.js](../src/server/index.js). Keep paths and environment settings in [config.js](../src/server/config.js).

- A writer implements `account()`, `login()` and `generate({ options, id, image, signal, progress })`. Return a checked episode with the supplied ID and relative portrait path. Reuse `checkScript`. It covers the project’s schema subset and language checks, including display kanji, unique line IDs and reading fields.
- A renderer implements `rendererState(pair)` and `edit({ image, guide, change, vary, signal, progress, id })`. Return one PNG data URL. Both images arrive as buffers and the guide is optional. Status values are `missing`, `invalid`, `offline` and `ready`.

Inject external calls so a test can simulate success, malformed output, unavailability and cancellation without credentials or a GPU.

### Add a job type

The optional [kanji report](../examples/addons/kanji-report.js) counts each target in the displayed Japanese of a saved episode. The [server test](../tests/server.test.js) runs the example against a real temporary episode store. It is disabled in the default studio.

1. In [server/index.js](../src/server/index.js) import the factory and pass the new action to `createStudio`. Keep the existing writer, renderer and store.

   ```js
   import { createKanjiReport } from '../../examples/addons/kanji-report.js';

   const server = createStudio({
     writer: createCodex({ binary: config.codexBinary }),
     renderer: createComfyUI({ workflowDir: config.workflowDir, baseUrl: config.comfyUrl }),
     episodes,
     extraActions: { kanjiReport: createKanjiReport(episodes) },
   });
   ```

2. In the [script reader](../src/web/story/library.js), import `job` alongside `api` and call it from a button handler inside `reader(id)`.

   ```js
   const { counts } = await job({ action: 'kanjiReport', episodeId: id });
   ```

3. Display the counts with `textContent`. For the [four pilot lines](../examples/cream-buns/episode.json), the expected counts are 一 × 1, 二 × 2 and 食 × 1. Add an optional progress hint in [web/api.js](../src/web/api.js).

For your own add-on, supply a `message`, a synchronous `prepare(input)` and an async `run(context, prepared)`. A name collision or invalid action fails at startup. Only register trusted local code. Requests can select registered names, never module paths. Store large artifacts on disk and return small JSON results. Test invalid input, success and cancellation with temporary storage.

## Checking changes

Run `npm run check` from the root. It checks JavaScript syntax, relative documentation links, browser dependencies, example consistency and behavior. The test suite starts temporary local HTTP listeners and uses fake providers. It requires no live sign-in, model downloads or saved episodes.

For visual changes, open the same view at desktop and phone widths. Try the sample, a new portrait, one replacement with undo, and the affected workflow. For a generation change, use a controlled provider double or an explicitly configured real provider and record which you tested.
