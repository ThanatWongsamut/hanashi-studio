import { checkOptions } from '../domain/episode.js';

// Each action owns validation, provider calls and any durable side effects.
// Only the returned fields are exposed by the job status endpoint.
export function createActions({ writer, renderer, episodes, extraActions = {} }) {
  const actions = {
    script: {
      message: 'Writing your story with Codex…',
      prepare(input) {
        const { name, level, mode, seconds, story, model } = input;
        const options = { name, level, mode, seconds, story, model };
        checkOptions(options);
        return { options, image: decodePng(input.image) };
      },
      async run({ id, signal, progress }, { options, image }) {
        const script = await writer.generate({ options, id, image, signal, progress });
        signal.throwIfAborted();
        await episodes.save(id, image, script, options);
      },
    },
    edit: {
      message: 'Sending the portrait to ComfyUI…',
      prepare({ image, change, guide, vary }) {
        if (typeof change !== 'string' || !change.trim() || change.length > 1800)
          throw Error('Describe your changes.');
        return {
          image: decodePng(image),
          change,
          guide: guide === undefined ? undefined : decodePng(guide),
          vary: vary === true,
        };
      },
      async run(context, input) {
        const preview = await renderer.edit({ ...context, ...input });
        context.signal.throwIfAborted();
        return { preview };
      },
    },
  };
  // Only the application entry point can register code. Requests choose an existing name.
  for (const [name, action] of Object.entries(extraActions)) {
    if (!name || name in actions) throw Error('Reserved action name: ' + name);
    if (
      typeof action?.message !== 'string' ||
      typeof action.prepare !== 'function' ||
      typeof action.run !== 'function'
    )
      throw Error('Expected message, prepare and run for action: ' + name);
    actions[name] = action;
  }
  return actions;
}

const signature = Buffer.from('89504e470d0a1a0a', 'hex');
const prefix = 'data:image/png;base64,';
function decodePng(value) {
  if (typeof value !== 'string' || !value.startsWith(prefix)) throw Error('Choose a PNG preview.');
  const bytes = Buffer.from(value.slice(prefix.length), 'base64');
  if (
    bytes.length < 33 ||
    !bytes.subarray(0, 8).equals(signature) ||
    bytes.toString('ascii', 12, 16) !== 'IHDR'
  )
    throw Error('Invalid PNG header.');
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (!width || !height || width > 4096 || height > 4096) throw Error('Invalid image size.');
  return bytes;
}
