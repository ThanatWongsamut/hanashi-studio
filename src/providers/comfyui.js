import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

export function createComfyUI({
  workflowDir,
  baseUrl = 'http://127.0.0.1:8188',
  fetchImpl = fetch,
  pollMs = 1800,
}) {
  const graphFile = (pair) => join(workflowDir, pair ? 'h3-studio-pair-api.json' : 'h3-studio-api.json');
  const base = baseUrl.replace(/\/$/, '');
  async function readWorkflow(pair) {
    const path = graphFile(pair);
    if (!existsSync(path)) throw Error('Missing ' + basename(path) + '. Check MiniMax H3 setup.');
    const graph = JSON.parse(await readFile(path, 'utf8'));
    const nodes = Object.entries(graph);
    const files = nodes.filter(([, n]) => n.class_type === 'LoadImage');
    const prompts = nodes.filter(([, n]) => Object.values(n.inputs || {}).includes('HANASHI_PROMPT'));
    const output = nodes.find(([, n]) => n.class_type === 'SaveImage');
    if (files.length !== (pair ? 2 : 1) || prompts.length !== 1 || !output)
      throw Error('Check the number of Load Image nodes, HANASHI_PROMPT and Save Image.');
    const ordered = pair
      ? ['HANASHI_BASE', 'HANASHI_GUIDE'].map((title) => files.find(([, n]) => n._meta?.title === title))
      : files;
    if (ordered.some((node) => !node?.[1].inputs || typeof node[1].inputs.image !== 'string'))
      throw Error(
        'Check the Load Image nodes and name them HANASHI_BASE and HANASHI_GUIDE for paired edits.'
      );
    return { graph, files: ordered, prompts, output };
  }
  async function rendererState(pair = false) {
    if (!existsSync(graphFile(pair))) return 'missing';
    try {
      await readWorkflow(pair);
    } catch {
      return 'invalid';
    }
    try {
      const response = await fetchImpl(base + '/system_stats', {
        signal: AbortSignal.timeout(4000),
        redirect: 'error',
      });
      if (response.ok && (await response.json()).system) return 'ready';
    } catch {}
    return 'offline';
  }
  async function edit({ image, change, id, signal, progress, guide, vary = false }) {
    const { graph, files, prompts, output } = await readWorkflow(!!guide);
    // A static API graph can otherwise return an identical cached regeneration.
    if (vary) {
      const seed = randomInt(1, 2 ** 32);
      for (const { class_type, inputs } of Object.values(graph)) {
        const field =
          class_type === 'KSampler'
            ? 'seed'
            : ['RandomNoise', 'KSamplerAdvanced'].includes(class_type)
            ? 'noise_seed'
            : null;
        if (field && Number.isSafeInteger(inputs?.[field])) inputs[field] = seed;
      }
    }
    const request = async (path, options = {}) => {
      const res = await fetchImpl(base + path, {
        ...options,
        signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
        redirect: 'error',
      }).catch((error) => {
        if (error.message === 'fetch failed') throw Error('Cannot reach ComfyUI. Check COMFY_URL.');
        throw error;
      });
      if (!res.ok)
        throw Error('ComfyUI returned ' + res.status + '. Check your H3 workflow and models.');
      return res;
    };
    for (const [index, [, node]] of files.entries()) {
      const form = new FormData();
      form.append(
        'image',
        new Blob([index ? guide : image], { type: 'image/png' }),
        id + (index ? '-guide.png' : '.png')
      );
      const file = await (await request('/upload/image', { method: 'POST', body: form })).json();
      node.inputs.image = file.name;
    }
    const inputs = prompts[0][1].inputs;
    inputs[Object.keys(inputs).find((k) => inputs[k] === 'HANASHI_PROMPT')] =
      'Preserve the identity, age and facial features of the woman in <Picture 1>. Photorealistic. ' +
      change;
    const { prompt_id } = await (
      await request('/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: graph }),
      })
    ).json();
    if (!prompt_id) throw Error('ComfyUI did not accept the workflow.');
    progress('Rendering the new look on your GPU…');
    for (let i = 0; i < 300; i++) {
      await sleep(pollMs, null, { signal });
      const state = (await (await request('/history/' + encodeURIComponent(prompt_id))).json())[
        prompt_id
      ];
      if (!state) continue;
      const result = state.outputs?.[output[0]]?.images?.[0];
      if (!result) throw Error('No image returned. Check the ComfyUI queue.');
      const bytes = await (await request('/view?' + new URLSearchParams(result))).arrayBuffer();
      return 'data:image/png;base64,' + Buffer.from(bytes).toString('base64');
    }
    throw Error('ComfyUI is still busy. Check the render queue.');
  }

  return { rendererState, edit };
}
