import type { JobInput } from '@hanashi/contracts';
import type { LookPass } from '@hanashi/domain';
import { asPNG, load } from './images.ts';

// Leave room for the UTF-8 prompts and JSON in Fastify's 28 MiB request.
// Keep the base intact and shrink only the copies of oversized guide images.
const imageBudget = 27 * 1024 * 1024;
export async function lookRequest(
  base: HTMLImageElement,
  passes: LookPass[]
): Promise<Extract<JobInput, { action: 'edit' }>> {
  const image = asPNG(base);
  const total = passes.reduce((size, pass) => size + (pass.guide?.length ?? 0), image.length);
  const budget = Math.floor((imageBudget - image.length) / passes.length);
  const steps = passes.map(({ change, guide }) => ({ change, guide }));
  if (total > imageBudget) {
    for (const step of steps) {
      if (!step.guide || step.guide.length <= budget) continue;
      const guide = await load(step.guide);
      // RGBA bytes plus base64 overhead and a margin for PNG blocks.
      const bound = Math.floor(Math.sqrt(budget / 6));
      if (bound < 256)
        throw Error('These pictures are too large together. Bypass a photo and try again.');
      step.guide = asPNG(guide, bound);
    }
  }
  const [first, ...rest] = steps;
  if (!first) throw Error('Choose a change first.');
  return {
    action: 'edit',
    image,
    ...first,
    extraPasses: rest.length
      ? rest.map((pass) => {
          if (!pass.guide) throw Error('A render pass is missing its guide.');
          return { change: pass.change, guide: pass.guide };
        })
      : undefined,
  };
}
