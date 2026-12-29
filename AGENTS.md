# Working on Hanashi Studio

Read the [README](README.md) for the first run and [architecture guide](docs/architecture.md) to locate a change. The [handover](docs/handover.md) separates the working portrait and script studio from planned audio and video production.

## Start and verify

- Work from the repository root. Use pnpm 10.20.0 and `pnpm install --frozen-lockfile`. pnpm installs the pinned Node 24 runtime for workspace commands. Use `pnpm exec node -v` to check it. Commit `pnpm-lock.yaml` with dependency changes.
- Run `pnpm dev` for the Fastify and Vite development server at `http://127.0.0.1:8765`. `pnpm start` builds and starts the production UI. One process owns each library. For a second server use a different `PORT` and `HANASHI_HOME`.
- Run `pnpm check` and `pnpm build` before handing off. For focused tests use `pnpm test tests/references.test.ts`. Tests need loopback access. Use temporary libraries and fake providers.
- For UI or API behavior run `pnpm test:e2e`. Install Chromium once with `pnpm exec playwright install chromium`. Verify the affected flow at desktop and phone widths, including a page reload. Report checks run, provider simulations and remaining limitations.
- After changing the episode shape or slot definitions, run `pnpm examples` and inspect the generated files. Update the [studio guide](docs/guide.md) when controls or configuration change.

## Keep changes local to the feature

- Use strict TypeScript, explicit imports and two-space indentation. `pnpm format` runs Prettier. Keep [React features](apps/web/src/features) split by character and story. Put shared controls in [components](apps/web/src/components) and styling in [styles](apps/web/src/styles).
- Keep editable local state in React components or Zustand stores. Use TanStack Query and the [typed client](apps/web/src/lib/api.ts) for server state. Preserve the desktop React Flow editor and the same controls in the stacked phone layout.
- Define shared Zod shapes in [contracts](packages/contracts/src). Use browser-safe exports from [domain](packages/domain/src/index.ts). The Node-only [episode module](packages/domain/src/episode.ts) reads the [writing prompt](prompts/episode.md). Keep the [pilot](examples/cream-buns/episode.json), schema and tests aligned.
- Put external tools behind [typed providers](packages/providers/src) and wire them in [the API entry point](apps/api/src/index.ts). Use [defineAction](apps/api/src/jobs/actions.ts) and `extraActions` for add-ons. See the [kanji report](examples/addons/kanji-report.ts). Keep optional Python work in [workers/media](workers/media).
- Change [database tables](packages/database/src/schema.ts) through versioned [migrations](packages/database/migrations). Generate with `pnpm --filter @hanashi/database exec drizzle-kit generate --name <change>`. Review SQL and test both empty and existing libraries. Avoid rewriting applied migrations.

## Preserve existing work

- All 32 core views start from the same original. A replacement changes one slot. Optional guides stay outside the batch. Keep a selected neutral master independent from the original and the applied episode preview.
- Keep styling nodes in sync across [contracts](packages/contracts/src/looks.ts), [the render planner](packages/domain/src/adapters.ts) and [the graph](apps/web/src/features/character/FlowBoard.tsx). Each feature can have one node with text, a photo or both. Exclude hidden and bypassed inputs from requests. Only the final preview can be applied. Preserve named presets when clearing a draft or changing the character.
- Preserve numeric view IDs, `/yui.png`, IndexedDB keys, settings, saved episode paths and script line IDs. Migrate stored data explicitly if a format changes. Preserve the N5 and N4 display rules, kana, romaji, Thai translations, direct storytelling and automatic script saving.
- Keep the server on loopback, check request origins, validate inputs and serve only public assets. Preserve provider cancellation, durable job checkpoints and atomic episode saves.
- Use the public [sample assets](apps/web/public) and [examples](examples) in tests. Keep private images, jobs, episodes, tokens, local graphs and model weights out of Git, screenshots and logs. Real generation sends data to the configured provider.
