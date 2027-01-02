import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import { maxGuides } from '@hanashi/contracts';
import { portraitPrompt } from '@hanashi/domain';
import { RenderRejected, type Renderer, type RenderInput, type RenderReceipt } from './types.ts';

const graphSchema = z.record(
  z.string(),
  z.looseObject({
    class_type: z.string(),
    inputs: z.record(z.string(), z.unknown()).default({}),
    _meta: z.looseObject({ title: z.string().optional() }).optional(),
  })
);
const imageSchema = z.object({
  filename: z.string(),
  subfolder: z.string().optional(),
  type: z.string().optional(),
});
const historySchema = z.record(
  z.string(),
  z.object({
    outputs: z.record(z.string(), z.unknown()).optional(),
    status: z.object({ status_str: z.string().optional() }).optional(),
  })
);
type ComfyOptions = {
  workflowDir: string;
  baseUrl?: string;
  fetchImpl?: (url: string, options: RequestInit) => Promise<Response>;
  pollMs?: number;
};

type Graph = z.infer<typeof graphSchema>;
type Node = Graph[string];

// Only extend direct H3 image inputs. A custom graph may preprocess a guide
// or bind its mask elsewhere, so cloning arbitrary paired workflows is unsafe.
function checkNativeInputs(graph: Graph, files: Node[], prompt: { node: Node; key: string }) {
  const { node, key } = prompt;
  if (
    files.length !== 2 ||
    key !== 'prompt' ||
    !['MiniMaxH3XImageEncodeLowRAM', 'MiniMaxH3ImageConditioning'].includes(node.class_type)
  )
    return false;
  const sources = files.map((_, i) => {
    const link = node.inputs['images.image_' + (i + 1)];
    if (Array.isArray(link) && link.length === 2 && link[1] === 0) return graph[link[0]];
  });
  if (!sources.every((source) => source?.class_type === 'LoadImage')) return false;
  // A reversed or duplicated direct input would also edit the wrong picture in paired mode.
  if (sources.some((source, i) => source !== files[i]))
    throw Error('Connect the base portrait to picture 1 and the guide to picture 2.');
  // Only the encoder input is cloned. Another consumer (including the mask
  // output) would silently keep using the first guide for the entire edit.
  for (const consumer of Object.values(graph)) {
    for (const [input, link] of Object.entries(consumer.inputs)) {
      if (consumer === node && input === 'images.image_2') continue;
      if (Array.isArray(link) && link.length === 2 && graph[link[0]] === files[1]) return false;
    }
  }
  return Object.keys(node.inputs).filter((name) => name.startsWith('images.')).length === 2;
}

function addGuides(graph: Graph, files: Node[], encoder: Node, count: number) {
  let next = 1;
  while (files.length < count + 1) {
    while (Object.hasOwn(graph, String(next))) next++;
    const id = String(next);
    const guide = structuredClone(files[1]);
    guide._meta = { title: 'HANASHI_GUIDE_' + files.length };
    graph[id] = guide;
    files.push(guide);
    encoder.inputs['images.image_' + files.length] = [id, 0];
  }
}

export function createComfyUI({
  workflowDir,
  baseUrl = 'http://127.0.0.1:8188',
  fetchImpl = fetch,
  pollMs = 1800,
}: ComfyOptions): Renderer {
  const graphFile = (pair: boolean) =>
    join(workflowDir, pair ? 'h3-studio-pair-api.json' : 'h3-studio-api.json');
  const base = baseUrl.replace(/\/$/, '');
  async function readWorkflow(pair: boolean) {
    const path = graphFile(pair);
    if (!existsSync(path)) throw Error('Missing ' + basename(path) + '. Check MiniMax H3 setup.');
    const graph = graphSchema.parse(JSON.parse(await readFile(path, 'utf8')));
    const nodes = Object.values(graph);
    const images = nodes.filter((n) => n.class_type === 'LoadImage');
    const prompts = nodes.flatMap((node) =>
      Object.keys(node.inputs)
        .filter((key) => node.inputs[key] === 'HANASHI_PROMPT')
        .map((key) => ({ node, key }))
    );
    const output = Object.keys(graph).find((key) => graph[key].class_type === 'SaveImage');
    if (images.length !== (pair ? 2 : 1) || prompts.length !== 1 || !output)
      throw Error('Check the number of Load Image nodes, HANASHI_PROMPT and Save Image.');
    const files = (pair ? ['HANASHI_BASE', 'HANASHI_GUIDE'] : ['']).map((title) => {
      const file = pair ? images.find((n) => n._meta?.title === title) : images[0];
      if (typeof file?.inputs.image !== 'string')
        throw Error(
          'Check the Load Image nodes and name them HANASHI_BASE and HANASHI_GUIDE for paired edits.'
        );
      return file;
    });
    return {
      graph,
      files,
      prompt: prompts[0],
      output,
      native: checkNativeInputs(graph, files, prompts[0]),
    };
  }
  async function supportsMultiReference() {
    try {
      return (await readWorkflow(true)).native;
    } catch {
      return false;
    }
  }
  const rendererState: Renderer['rendererState'] = async (pair = false) => {
    if (!existsSync(graphFile(pair))) return 'missing';
    try {
      await readWorkflow(pair);
    } catch {
      return 'invalid';
    }
    try {
      const res = await fetchImpl(base + '/system_stats', {
        signal: AbortSignal.timeout(4000),
        redirect: 'error',
      });
      if (res.ok && (await res.json()).system) return 'ready';
    } catch {
      /* The UI can still import a finished image. */
    }
    return 'offline';
  };
  async function request(signal: AbortSignal, path: string, options: RequestInit = {}) {
    signal.throwIfAborted();
    const res = await fetchImpl(base + path, {
      ...options,
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      redirect: 'error',
    }).catch(() => {
      signal.throwIfAborted();
      throw Error('Cannot reach the image renderer. Check the connection and try again.');
    });
    if (path === '/prompt' && (res.status === 400 || res.status === 422))
      throw new RenderRejected('The image renderer did not accept the workflow.');
    if (!res.ok)
      throw Error('The image renderer returned ' + res.status + '. Check your workflow and models.');
    return res;
  }
  async function submit({
    image,
    guide,
    guides,
    id,
    signal,
    vary,
    change,
    onQueued,
  }: RenderInput): Promise<RenderReceipt> {
    const { graph, files, prompt, output, native } = await readWorkflow(!!guide || !!guides);
    if (guides) {
      if (guide || vary || guides.length < 2 || guides.length > maxGuides)
        throw Error('Invalid set of reference images.');
      if (!native)
        throw new RenderRejected('This workflow needs separate edits. Try compatibility mode.');
      addGuides(graph, files, prompt.node, guides.length);
    }
    const pictures = [image, ...(guides ?? (guide ? [guide] : []))];
    // Keep linked seed inputs intact. Only vary actual numeric inputs.
    const seed = vary ? randomInt(1, 2 ** 32) : undefined;
    if (seed !== undefined)
      for (const { class_type, inputs } of Object.values(graph)) {
        const field =
          class_type === 'KSampler'
            ? 'seed'
            : ['RandomNoise', 'KSamplerAdvanced'].includes(class_type)
              ? 'noise_seed'
              : null;
        if (field && Number.isSafeInteger(inputs[field])) inputs[field] = seed;
      }
    for (const [i, node] of files.entries()) {
      const form = new FormData();
      const suffix = i === 0 ? '' : i === 1 ? '-guide' : '-guide-' + i;
      form.append(
        'image',
        new Blob([new Uint8Array(pictures[i])], { type: 'image/png' }),
        id + suffix + '.png'
      );
      const response = await request(signal, '/upload/image', { method: 'POST', body: form });
      node.inputs.image = z.object({ name: z.string().min(1) }).parse(await response.json()).name;
    }
    prompt.node.inputs[prompt.key] = portraitPrompt(change);
    const response = await request(signal, '/prompt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: graph }),
    });
    const accepted = z.object({ prompt_id: z.string().min(1) }).safeParse(await response.json());
    if (!accepted.success) throw Error('The image renderer did not accept the workflow.');
    const receipt = { promptId: accepted.data.prompt_id, output, seed };
    await onQueued?.(receipt);
    return receipt;
  }
  async function edit(input: RenderInput) {
    const { signal, progress } = input;
    signal.throwIfAborted();
    const { promptId, output } = input.receipt ?? (await submit(input));
    progress(input.receipt ? 'Reconnecting to your render…' : 'Rendering your portrait…');
    for (let i = 0; i < 300; i++) {
      await sleep(pollMs, null, { signal });
      const response = await request(signal, '/history/' + encodeURIComponent(promptId));
      const state = historySchema.parse(await response.json())[promptId];
      if (!state) continue;
      const file = z.object({ images: z.array(imageSchema).min(1) }).safeParse(state.outputs?.[output]);
      if (state.status?.status_str === 'error')
        throw new RenderRejected('The renderer could not finish this portrait.');
      if (!file.success) throw Error('The renderer did not return a finished portrait.');
      const image = file.data.images[0];
      const query = new URLSearchParams({ filename: image.filename });
      if (image.subfolder) query.set('subfolder', image.subfolder);
      if (image.type) query.set('type', image.type);
      // History already identifies the finished file. A transient download
      // failure can safely retry that GET once without submitting the graph.
      const download = async () => (await request(signal, '/view?' + query)).arrayBuffer();
      const bytes = await download().catch(async () => {
        await sleep(pollMs, null, { signal });
        return download();
      });
      return 'data:image/png;base64,' + Buffer.from(bytes).toString('base64');
    }
    throw Error('The renderer is still busy. Check the queue before trying again.');
  }
  return { rendererState, supportsMultiReference, edit };
}
