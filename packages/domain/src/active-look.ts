import type { LookAdapter } from '@hanashi/contracts';
import { adapters, selectedInputs } from './adapters.ts';
import { lookKeys, performanceGroups, type Look } from './look-prompt.ts';
import { sectionFor, type Guide } from './references.ts';

// The draft can contain an inactive input for each mode. A saved recipe captures
// exactly the connected sources, in insertion order for the paired fallback.
export function activeLook(values: Look, nodes: readonly LookAdapter[], connected?: Guide) {
  const guide =
    connected && !nodes.some(({ kind }) => adapters[kind].slot === connected.index)
      ? { index: connected.index, src: connected.src }
      : undefined;
  const group = guide && sectionFor(guide.index);
  const fields: Look = {};
  for (const key of lookKeys) {
    const value = values[key]?.trim();
    if (!value || nodes.some((node) => node.kind === key)) continue;
    if (
      (key === 'pose' || key === 'expression' || key === 'angle') &&
      group?.id === performanceGroups[key]
    )
      continue;
    fields[key] = value;
  }
  return { fields, guide, adapters: nodes.filter((node) => node.enabled).map(selectedInputs) };
}
