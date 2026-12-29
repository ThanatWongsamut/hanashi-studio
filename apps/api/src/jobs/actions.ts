import { editRequest, optionsSchema, scriptRequest } from '@hanashi/contracts';
import type { Renderer, Writer, TaskContext } from '@hanashi/providers';
import type { EpisodeStore } from '../storage/episodes.ts';
import { decodePng, type Artifacts } from '../storage/artifacts.ts';

export interface Action<T> {
  message: string;
  prepare(input: Record<string, unknown>): T;
  run(context: TaskContext, input: T): Promise<Record<string, unknown> | void>;
}
type Runner = (context: TaskContext) => Promise<Record<string, unknown> | void>;
export interface RegisteredAction {
  message: string;
  prepare(input: Record<string, unknown>): Runner;
}

// Compile the input and executor together so an add-on keeps its exact input type.
export function defineAction<T>(action: Action<T>): RegisteredAction {
  if (
    typeof action?.message !== 'string' ||
    typeof action.prepare !== 'function' ||
    typeof action.run !== 'function'
  )
    throw Error('An action needs a message, prepare and run.');
  return {
    message: action.message,
    prepare(input) {
      const value = action.prepare(input);
      return (ctx) => action.run(ctx, value);
    },
  };
}
export interface Collaborators {
  writer: Writer;
  renderer: Renderer;
  episodes: EpisodeStore;
  files: Artifacts;
  extraActions?: Record<string, RegisteredAction>;
}
export function createActions({ writer, renderer, episodes, files, extraActions = {} }: Collaborators) {
  const actions = new Map<string, RegisteredAction>();
  actions.set(
    'script',
    defineAction({
      message: 'Writing your story with Codex…',
      prepare(input) {
        const data = scriptRequest.parse(input);
        return { options: optionsSchema.parse(data), image: decodePng(data.image) };
      },
      async run(context, { options, image }) {
        const script = await writer.generate({ ...context, options, image });
        context.signal.throwIfAborted();
        await episodes.save(context.id, image, script, options, context.signal);
      },
    })
  );
  actions.set(
    'edit',
    defineAction({
      message: 'Sending the portrait to ComfyUI…',
      prepare(input) {
        const data = editRequest.parse(input);
        return {
          image: decodePng(data.image),
          change: data.change,
          guide: data.guide ? decodePng(data.guide) : undefined,
          vary: data.vary === true,
        };
      },
      async run(context, input) {
        const preview = await renderer.edit({ ...context, ...input });
        context.signal.throwIfAborted();
        await files.savePreview(context.id, preview);
      },
    })
  );
  for (const [name, action] of Object.entries(extraActions)) {
    if (!name || name in Object.prototype || name === 'references' || actions.has(name))
      throw Error('Reserved action name: ' + name);
    if (typeof action?.message !== 'string' || typeof action.prepare !== 'function')
      throw Error('Use defineAction with message, prepare and run for ' + name);
    actions.set(name, action);
  }
  return actions;
}
