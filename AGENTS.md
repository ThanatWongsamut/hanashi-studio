# Working on Hanashi Studio

Use the [README](README.md) for a first run and the [architecture guide](docs/architecture.md) to locate a change. The [handover](docs/handover.md) describes both the current studio and future production work. Treat planned stages as context. The current product ends at a portrait and script.

## Start and verify

- Use Node.js 20.12 or newer. [The nvm version file](.nvmrc) selects Node 22. There is no package installation or build step.
- Run `npm start` and open `http://127.0.0.1:8765`. `npm run dev` watches server modules. Refresh after changing the browser UI and restart after adding static files.
- Run `npm run check` before handing off changes. For a focused test use `node --test tests/references.test.js` or another test file. Tests need loopback access. They use temporary storage and simulated providers.
- For UI changes, check the affected flow at desktop and mobile widths. Report what was tested and whether real providers were involved.

## Keep changes local to the feature

- Use native ES modules, two-space indentation and the existing Node and browser APIs. Prefer small modules with explicit imports.
- Put episode and language rules in [src/domain](src/domain). Keep [the prompt](prompts/episode.md), [the schema](schemas/episode.schema.json), [the pilot example](examples/cream-buns/episode.json) and related tests aligned.
- Put external integrations in [src/providers](src/providers). Wire them in [server/index.js](src/server/index.js). Pass add-ons through `extraActions` to reuse the [job lifecycle](src/server/actions.js). See the [kanji report example](examples/addons/kanji-report.js).
- Keep character tools in [web/character](src/web/character), writing and reading in [web/story](src/web/story) and feature styles in [web/styles](src/web/styles). [web/app.js](src/web/app.js) connects them.
- Add a regression test for behavior changes. When reference prompts change, run `npm run examples` and review the diff. Update [the guide](docs/guide.md) when controls or configuration change.

## Preserve existing work

- Keep the source portrait independent of derived images. The 32 core views all start from that original. A replacement affects only its own slot. Optional styling guides stay outside the batch.
- Numeric view IDs, the `/yui.png` alias, browser storage keys, saved episode paths and line IDs are compatibility boundaries. Migrate stored data explicitly if one has to change.
- Preserve direct, one-listener storytelling, the N5 and N4 display settings, Thai support and automatic script saving.
- Use public samples from `examples/` and `src/web/assets/` in tests. Keep private images, episodes, credentials, model weights and local ComfyUI exports out of Git and test logs. A real generation sends data to the configured provider.
- Keep the server on loopback. Serve public files from `src/web/` only. Retain request checks, provider cancellation and atomic saves.
