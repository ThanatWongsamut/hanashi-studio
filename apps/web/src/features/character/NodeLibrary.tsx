import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, Check, ChevronRight, Library, Plus, X } from 'lucide-react';
import {
  adapterKinds,
  deletedEntry,
  libraryKey,
  libraryList,
  librarySummary,
  messageOf,
  type AdapterKind,
  type LibraryContent,
  type LibrarySummary,
  type LookAdapter,
} from '@hanashi/contracts';
import { adapterTitle, adapters } from '@hanashi/domain';
import { Icon, Modal } from '../../components/Modal.tsx';
import { Button } from '../../components/ui/button.tsx';
import { api, client } from '../../lib/api.ts';
import { adapterIcons, modeLabel } from './AdapterNode.tsx';
import { deletePreset, listPresets } from './adapter-state.ts';
import { assetSnapshot, cover, openSavedLook, readItem, saveItem } from './look-library.ts';
import { LibraryItems, categories } from './LibraryItems.tsx';

const tabs = { add: 'Nodes', assets: 'Assets', looks: 'Looks' };
type Tab = keyof typeof tabs;
export type LibraryView =
  Tab | { filter: AdapterKind } | { save: LibraryContent; source?: LibrarySummary };
interface Props {
  view: LibraryView;
  nodes: LookAdapter[];
  onSelect: (kind: AdapterKind, preset?: LookAdapter) => void;
  onOpenLook: (source?: LibrarySummary) => void;
  onSaved: (item: LibrarySummary) => void;
  onClose: () => void;
}
export function NodeLibrary({ view, nodes, onSelect, onOpenLook, onSaved, onClose }: Props) {
  const source = typeof view === 'object' && 'save' in view ? view.source : undefined;
  const [tab, setTab] = useState<Tab>(typeof view === 'string' ? view : 'assets');
  const [saving, save] = useState(typeof view === 'object' && 'save' in view ? view.save : undefined);
  const [name, setName] = useState(source?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, report] = useState('');
  const library = useQuery({
    queryKey: ['look-library'],
    queryFn: () => api('library', libraryList),
    enabled: tab !== 'add',
    retry: false,
    gcTime: 0,
  });
  const legacy = useQuery({
    queryKey: ['browser-presets'],
    queryFn: listPresets,
    enabled: tab === 'assets' && !saving,
    retry: false,
    gcTime: 0,
  });
  const items = library.data ?? [];
  const kind = saving?.type === 'asset' ? saving.adapter.kind : 'look';
  const previous = items.find((item) => libraryKey(item.kind, item.name) === libraryKey(kind, name));
  // A user can spend time editing a draft while another window updates its source.
  const stale =
    source &&
    library.isSuccess &&
    libraryKey(kind, name) === libraryKey(source.kind, source.name) &&
    (previous?.id !== source.id || previous.updated !== source.updated);
  const isLook = saving?.type === 'look';
  const photo = saving && cover(saving);
  const target = isLook ? 'look' : 'asset';
  const canSave = name.trim() && library.isSuccess && !library.isFetching && !busy && !stale;

  async function perform(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    report('');
    try {
      await task();
    } catch (e) {
      report(messageOf(e));
      void library.refetch();
    } finally {
      setBusy(false);
    }
  }

  const refresh = () => client.invalidateQueries({ queryKey: ['look-library'] });
  function open(item: LibrarySummary, keepIdentity = false) {
    void perform(async () => {
      const content = await readItem(item);
      if (content.type === 'asset') onSelect(content.adapter.kind, content.adapter);
      else {
        await openSavedLook(content, keepIdentity);
        onOpenLook(keepIdentity ? undefined : item);
      }
    });
  }
  return (
    <Modal
      id="nodeLibrary"
      className={saving ? 'savingItem' : tab === 'add' ? 'choosingNode' : 'browsingItems'}
      aria-labelledby="nodeTitle"
      onDismiss={busy ? undefined : onClose}
    >
      <div className="row">
        <h2 id="nodeTitle">
          <Icon as={saving ? Bookmark : tab === 'add' ? Plus : Library} />
          {saving ? 'Save ' + target : tab === 'add' ? 'Add a node' : 'Local library'}
        </h2>
        <Button aria-label="Close library" onClick={onClose} disabled={busy}>
          <Icon as={X} />
        </Button>
      </div>
      {!saving && (
        <div className="switch">
          {(Object.keys(tabs) as Tab[]).map((key) => (
            <Button
              key={key}
              disabled={busy}
              aria-pressed={tab === key}
              onClick={() => {
                setTab(key);
                report('');
              }}
            >
              {tabs[key]}
            </Button>
          ))}
        </div>
      )}
      {tab !== 'add' && library.isError && (
        <div role="alert">
          Could not open the local library.{' '}
          <Button variant="plain" onClick={() => void library.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {saving ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSave) return;
            void perform(async () => {
              const saved = await saveItem(name.trim(), saving, previous);
              onSaved(saved);
            });
          }}
        >
          <div className="presetPreview">
            {photo ? (
              <img alt="" src={photo} />
            ) : (
              saving.type === 'asset' && <Icon as={adapterIcons[saving.adapter.kind]} />
            )}
            <div>
              {saving.type === 'look' ? (
                <>
                  <strong>
                    {saving.character || 'Character'} · {saving.master ? 'Neutral master' : 'Original'}
                  </strong>
                  <p>
                    {[
                      ...saving.adapters.map((node) => adapterTitle(node.kind)),
                      saving.guide && 'Reference',
                      Object.keys(saving.fields).length && 'Look settings',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </>
              ) : (
                <>
                  <strong>
                    {categories[saving.adapter.kind]} · {modeLabel[saving.adapter.mode]}
                  </strong>
                  {saving.adapter.text && <p>{saving.adapter.text}</p>}
                </>
              )}
            </div>
          </div>
          <label>
            {isLook ? 'Look name' : 'Asset name'}
            <input
              id={isLook ? 'lookName' : 'presetName'}
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={50}
              placeholder={isLook ? 'Morning at the café' : 'Name this asset'}
            />
          </label>
          <p className="libraryNote">
            {stale
              ? 'This look changed since you opened it. Use a new name to keep your draft.'
              : previous
                ? 'This replaces “' +
                  previous.name +
                  '” in the local library. Use another name to keep both.'
                : isLook
                  ? 'Save the character, connected photos and settings together. Open as a draft in any episode.'
                  : 'Available to any character in this local Studio library.'}
          </p>
          <Button
            variant="primary"
            type="submit"
            id={isLook ? 'confirmLook' : 'confirmPreset'}
            disabled={!canSave}
          >
            {busy ? 'Saving…' : (previous ? 'Update ' : 'Save ') + target}
          </Button>
        </form>
      ) : tab === 'add' ? (
        <>
          <p className="libraryNote">Choose a feature, then use text, a photo or both.</p>
          <div className="nodeOptions">
            {adapterKinds.map((kind) => (
              <Button key={kind} data-add={kind} onClick={() => onSelect(kind)}>
                <Icon as={adapterIcons[kind]} />
                <span>
                  <strong>{adapterTitle(kind)}</strong>
                  <small>{adapters[kind].example}</small>
                </span>
                <Icon as={nodes.some((n) => n.kind === kind) ? Check : ChevronRight} />
              </Button>
            ))}
          </div>
        </>
      ) : (
        <>
          {tab === 'assets' && legacy.isError && <p role="alert">Browser presets are unavailable.</p>}
          {library.isPending ? (
            <p role="status">Opening your library…</p>
          ) : (
            <LibraryItems
              key={tab}
              items={items}
              busy={busy}
              looks={tab === 'looks'}
              presets={legacy.data ?? []}
              filter={typeof view === 'object' && 'filter' in view ? view.filter : undefined}
              onOpen={open}
              onRename={(item, next) =>
                void perform(async () => {
                  await api(
                    'library/' + item.id,
                    librarySummary,
                    { name: next, updated: item.updated },
                    'PATCH'
                  );
                  await refresh();
                })
              }
              onDelete={(item) =>
                void perform(async () => {
                  if ('adapter' in item) {
                    await deletePreset(item.id);
                    await legacy.refetch();
                  } else {
                    await api('library/' + item.id, deletedEntry, { updated: item.updated }, 'DELETE');
                    await refresh();
                  }
                })
              }
              onCopy={(preset) => {
                setName(preset.name);
                save(assetSnapshot(preset.adapter));
              }}
              onUse={({ adapter }) => onSelect(adapter.kind, adapter)}
            />
          )}
        </>
      )}
    </Modal>
  );
}
