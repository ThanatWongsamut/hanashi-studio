import { presetSchema, type AdapterKind, type LookAdapter } from '@hanashi/contracts';
import { adapters } from '@hanashi/domain';
import { usePortrait } from './portrait.ts';
import { listStored, removeStored } from './storage.ts';

const empty: LookAdapter[] = [];
export function currentAdapters(s: ReturnType<typeof usePortrait.getState>) {
  return s.adapterDraft ?? s.portrait?.adapters ?? empty;
}
export function installAdapter(kind: AdapterKind, preset?: LookAdapter) {
  usePortrait.setState((state) => {
    const nodes = currentAdapters(state);
    const existing = nodes.find((n) => n.kind === kind);
    if (existing && !preset) return state;
    const draft = { ...(state.draft ?? state.portrait?.look) };
    const text = draft[kind] ?? '';
    delete draft[kind];
    const matching = state.guide?.index === adapters[kind].slot;
    const image = matching ? state.guide?.src : undefined;
    const next: LookAdapter = preset
      ? { ...preset, enabled: true }
      : {
          kind,
          enabled: matching ? state.linked : true,
          text,
          image,
          mode: image ? (text.trim() ? 'both' : 'image') : 'text',
        };
    return {
      draft,
      adapterDraft: existing ? nodes.map((n) => (n.kind === kind ? next : n)) : [...nodes, next],
      ...(matching ? { guide: undefined, linked: false } : {}),
    };
  });
}
export function patchAdapter(kind: AdapterKind, changes: Partial<Omit<LookAdapter, 'kind'>>) {
  usePortrait.setState((s) => ({
    adapterDraft: currentAdapters(s).map((n) => (n.kind === kind ? { ...n, ...changes } : n)),
  }));
}
export function attachAdapterImage(kind: AdapterKind, image: string) {
  const node = currentAdapters(usePortrait.getState()).find((n) => n.kind === kind);
  if (!node) return;
  patchAdapter(kind, {
    image,
    mode: node.mode === 'text' ? (node.text.trim() ? 'both' : 'image') : node.mode,
  });
}
export function removeAdapter(kind: AdapterKind) {
  usePortrait.setState((s) => ({ adapterDraft: currentAdapters(s).filter((n) => n.kind !== kind) }));
}

// The v1 prefix belongs to the IndexedDB key, not the id in the saved value.
const prefix = 'look-preset-v1:';
export async function listPresets() {
  const records = await listStored<unknown>(prefix);
  return records.flatMap((item) => {
    const result = presetSchema.safeParse(item);
    return result.success ? [result.data] : [];
  });
}
export function deletePreset(id: string) {
  return removeStored(prefix + id);
}
