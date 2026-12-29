import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import type { Renderer, RenderInput, RenderReceipt } from './types.ts';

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
    return { graph, files, prompt: prompts[0], output };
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
    const res = await fetchImpl(base + path, {
      ...options,
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      redirect: 'error',
    }).catch(() => {
      signal.throwIfAborted();
      throw Error('Cannot reach ComfyUI. Check COMFY_URL.');
    });
    if (!res.ok) throw Error('ComfyUI returned ' + res.status + '. Check your H3 workflow and models.');
    return res;
  }
  async function submit({
    image,
    guide,
    id,
    signal,
    vary,
    change,
    onQueued,
  }: RenderInput): Promise<RenderReceipt> {
    const { graph, files, prompt, output } = await readWorkflow(!!guide);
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
      const bytes = i === 1 && guide ? guide : image;
      form.append(
        'image',
        new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
        id + (i ? '-guide.png' : '.png')
      );
      const response = await request(signal, '/upload/image', { method: 'POST', body: form });
      node.inputs.image = z.object({ name: z.string().min(1) }).parse(await response.json()).name;
    }
    prompt.node.inputs[prompt.key] =
      'Preserve the identity, age and facial features of the woman in <Picture 1>. Photorealistic. ' +
      change;
    const response = await request(signal, '/prompt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: graph }),
    });
    const accepted = z.object({ prompt_id: z.string().min(1) }).safeParse(await response.json());
    if (!accepted.success) throw Error('ComfyUI did not accept the workflow.');
    const receipt = { promptId: accepted.data.prompt_id, output, seed };
    await onQueued?.(receipt);
    return receipt;
  }
  async function edit(input: RenderInput) {
    const { signal, progress } = input;
    signal.throwIfAborted();
    const { promptId, output } = input.receipt ?? (await submit(input));
    progress(input.receipt ? 'Reconnecting to your GPU render…' : 'Rendering the new look on your GPU…');
    for (let i = 0; i < 300; i++) {
      await sleep(pollMs, null, { signal });
      const response = await request(signal, '/history/' + encodeURIComponent(promptId));
      const state = historySchema.parse(await response.json())[promptId];
      if (!state) continue;
      const file = z.object({ images: z.array(imageSchema).min(1) }).safeParse(state.outputs?.[output]);
      if (!file.success) throw Error('No image returned. Check the ComfyUI queue.');
      const image = file.data.images[0];
      const query = new URLSearchParams({ filename: image.filename });
      if (image.subfolder) query.set('subfolder', image.subfolder);
      if (image.type) query.set('type', image.type);
      const rendered = await request(signal, '/view?' + query);
      return 'data:image/png;base64,' + Buffer.from(await rendered.arrayBuffer()).toString('base64');
    }
    throw Error('ComfyUI is still busy. Check the render queue.');
  }
  return { rendererState, edit };
}
