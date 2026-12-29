import type { Node, XYPosition } from '@xyflow/react';
import type { AdapterKind } from '@hanashi/contracts';

export type FixedKey = 'identityNode' | 'refNode' | 'editNode' | 'previewNode';
export type NodeKey = FixedKey | AdapterKind;
export type StudioNode = Node<{ kind: NodeKey }, 'studio'>;
export type NodeSizes = Partial<Record<NodeKey, { width: number; height: number }>>;
export type Positions = Partial<Record<NodeKey, XYPosition>>;

export function layoutNodes(width: number, kinds: AdapterKind[], sizes: NodeSizes, moved: Positions) {
  const hasAdapters = kinds.length > 0;
  const pad = width < 1050 ? 18 : 26;
  const gap = width < 1050 ? 35 : Math.min(76, width * 0.055);
  const available = Math.max(510, width - 2 * (gap + pad));
  const left = available * (hasAdapters ? 0.309 : width < 1050 ? 0.25 : 0.257);
  const center = available * (hasAdapters ? 0.356 : width < 1050 ? 0.402 : 0.358);
  const right = available - left - center;
  const sources: NodeKey[] = ['identityNode', 'refNode', ...kinds];
  const estimated: Partial<Record<NodeKey, number>> = {
    identityNode: hasAdapters ? 114 : 260,
    refNode: hasAdapters ? 114 : 180,
    editNode: 600,
    previewNode: 440,
  };
  const h = (id: NodeKey) => sizes[id]?.height ?? estimated[id] ?? 188;
  const spacing = hasAdapters ? 14 : 22;
  const inputs = sources.reduce((sum, id) => sum + h(id), 0) + (sources.length - 1) * spacing;
  const height = Math.max(h('editNode'), h('previewNode'), inputs) + 38;
  const nodes: StudioNode[] = [];
  function place(id: NodeKey, x: number, y: number, w: number) {
    const pos = moved[id] ?? { x, y };
    // Carry through React Flow measurements so a field edit cannot hide the focused input.
    nodes.push({
      id,
      data: { kind: id },
      type: 'studio',
      dragHandle: '.nodeHead',
      style: { width: w },
      measured: sizes[id],
      position: {
        x: Math.max(8, Math.min(pos.x, width - w - 8)),
        y: Math.max(8, Math.min(pos.y, height - h(id) - 8)),
      },
    });
  }
  let y = (height - inputs) / 2;
  for (const id of sources) {
    place(id, pad, y, left);
    y += h(id) + spacing;
  }
  place('editNode', pad + left + gap, (height - h('editNode')) / 2, center);
  place('previewNode', pad + left + gap * 2 + center, (height - h('previewNode')) / 2, right);
  return { nodes, height };
}
