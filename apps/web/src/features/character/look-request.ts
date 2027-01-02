import type { JobInput } from '@hanashi/contracts';
import type { LookPlan } from '@hanashi/domain';
import { asPNG, load } from './images.ts';

// Leave room for the UTF-8 prompts and JSON in Fastify's 28 MiB request.
// Keep the base intact and shrink only the copies of oversized guide images.
const imageBudget = 27 * 1024 * 1024;
async function fitGuides(image: string, sources: string[]) {
  const guides = [...sources];
  if (guides.reduce((n, src) => n + src.length, image.length) > imageBudget) {
    const budget = Math.floor((imageBudget - image.length) / guides.length);
    // RGBA bytes plus base64 overhead and a margin for PNG blocks.
    const bound = Math.floor(Math.sqrt(budget / 6));
    if (!(bound >= 256))
      throw Error('These pictures are too large together. Bypass a photo and try again.');
    for (const [index, src] of guides.entries()) {
      if (src.length > budget) guides[index] = asPNG(await load(src), bound);
    }
  }
  return guides;
}

export async function lookRequest(
  base: HTMLImageElement,
  { native, passes, problem }: LookPlan
): Promise<Extract<JobInput, { action: 'edit' }>> {
  if (problem) throw Error(problem);
  const image = asPNG(base);
  if (native) {
    const guides = await fitGuides(image, native.guides);
    return { action: 'edit', image, change: native.change, guides };
  }
  const [first, ...rest] = passes;
  if (!first) throw Error('Choose a change first.');
  if (!first.guide) return { action: 'edit', image, change: first.change };
  const guides = await fitGuides(
    image,
    passes.map(({ guide }) => {
      if (!guide) throw Error('A reference photo is missing.');
      return guide;
    })
  );
  return {
    action: 'edit',
    image,
    change: first.change,
    guide: guides[0],
    extraPasses: rest.length
      ? rest.map(({ change }, index) => ({ change, guide: guides[index + 1] }))
      : undefined,
  };
}
