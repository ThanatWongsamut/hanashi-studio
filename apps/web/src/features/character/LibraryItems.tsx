import { useState } from 'react';
import { ArrowUpRight, Check, Copy, Pencil, Search, Trash2, UserRound, X } from 'lucide-react';
import {
  adapterKinds,
  libraryKey,
  type AdapterKind,
  type AdapterPreset,
  type LibrarySummary,
} from '@hanashi/contracts';
import { Icon } from '../../components/Modal.tsx';
import { Button } from '../../components/ui/button.tsx';
import { adapterIcons } from './AdapterNode.tsx';

export const categories: Record<AdapterKind, string> = {
  clothing: 'Wardrobe',
  hairstyle: 'Hairstyles',
  background: 'Locations',
  accessories: 'Accessories',
  makeup: 'Makeup',
  season: 'Seasons',
  lighting: 'Lighting',
};
interface Props {
  items: LibrarySummary[];
  looks: boolean;
  filter?: AdapterKind;
  presets: AdapterPreset[];
  busy: boolean;
  onOpen: (item: LibrarySummary, keepIdentity?: boolean) => void;
  onRename: (item: LibrarySummary, next: string) => void;
  onDelete: (item: LibrarySummary | AdapterPreset) => void;
  onCopy: (preset: AdapterPreset) => void;
  onUse: (preset: AdapterPreset) => void;
}
const normalize = (value: string) => value.trim().normalize('NFC').toLowerCase();
export function LibraryItems({
  items,
  looks,
  presets,
  filter,
  busy,
  onOpen,
  onRename,
  onDelete,
  onCopy,
  onUse,
}: Props) {
  const [query, search] = useState('');
  const [kind, choose] = useState<AdapterKind | ''>(filter ?? '');
  const [pending, select] = useState('');
  const [editing, edit] = useState('');
  const [name, setName] = useState('');
  const matches = (title: string) => normalize(title).includes(normalize(query));
  const available = items.filter((item) =>
    looks ? item.kind === 'look' : item.kind !== 'look' && (!kind || item.kind === kind)
  );
  const visible = available.filter((item) => matches(item.name + ' ' + item.detail));
  const legacy = presets.filter(
    ({ adapter, name }) => (!kind || adapter.kind === kind) && matches(name + ' ' + adapter.text)
  );

  function remove(item: LibrarySummary | AdapterPreset) {
    return pending === item.id ? (
      <div className="deleteChoice">
        <Button disabled={busy} onClick={() => onDelete(item)}>
          Delete
        </Button>
        <Button disabled={busy} onClick={() => select('')}>
          Cancel
        </Button>
      </div>
    ) : (
      <Button
        disabled={busy}
        title="Delete"
        aria-label={'Delete ' + item.name}
        onClick={() => {
          edit('');
          select(item.id);
        }}
      >
        <Icon as={Trash2} />
      </Button>
    );
  }

  function rename(item: LibrarySummary) {
    const taken = items.some(
      (other) =>
        other.id !== item.id && libraryKey(other.kind, other.name) === libraryKey(item.kind, name)
    );
    return (
      <form
        className="renameItem"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || busy || taken) return;
          onRename(item, name.trim());
          edit('');
        }}
      >
        <input
          autoFocus
          aria-label="New name"
          value={name}
          maxLength={50}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" aria-label="Save name" disabled={busy || !name.trim() || taken}>
          <Icon as={Check} />
        </Button>
        <Button type="button" aria-label="Cancel rename" onClick={() => edit('')}>
          <Icon as={X} />
        </Button>
        {taken && <small role="alert">This name is already taken.</small>}
      </form>
    );
  }
  return (
    <>
      <div className="libraryFilters">
        <label>
          <Icon as={Search} />
          <input
            type="search"
            aria-label="Search library"
            placeholder={looks ? 'Search looks or characters' : 'Search names or prompts'}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {!looks && (
          <select
            aria-label="Asset category"
            value={kind}
            onChange={(e) => choose(e.target.value as AdapterKind | '')}
          >
            <option value="">All categories</option>
            {adapterKinds.map((k) => (
              <option key={k} value={k}>
                {categories[k]}
              </option>
            ))}
          </select>
        )}
      </div>
      {!!visible.length && (
        <p className="libraryNote">
          {looks
            ? 'Open the saved character and settings as a draft, or keep your current base.'
            : 'Choose an asset to replace just that feature in your draft.'}
        </p>
      )}
      <div className="savedNodes">
        {visible.map((item) => (
          <div key={item.id} data-kind={item.kind}>
            {editing === item.id ? (
              rename(item)
            ) : (
              <>
                <Button
                  className={looks ? 'loadLook' : 'loadPreset'}
                  disabled={busy}
                  aria-label={(looks ? 'Open look ' : 'Use asset ') + item.name}
                  onClick={() => onOpen(item)}
                >
                  {item.thumbnail ? (
                    <img src={item.thumbnail} alt="" />
                  ) : (
                    <Icon as={item.kind === 'look' ? UserRound : adapterIcons[item.kind]} />
                  )}
                  <span>
                    <small className="itemKind">
                      {item.kind === 'look' ? 'Saved look' : categories[item.kind]}
                    </small>
                    <strong>{item.name}</strong>
                    <small className="itemDetail">{item.detail}</small>
                  </span>
                  <Icon as={ArrowUpRight} />
                </Button>
                <div className="libraryActions">
                  {pending !== item.id && (
                    <Button
                      disabled={busy}
                      aria-label={'Rename ' + item.name}
                      title="Rename"
                      onClick={() => {
                        select('');
                        setName(item.name);
                        edit(item.id);
                      }}
                    >
                      <Icon as={Pencil} />
                    </Button>
                  )}
                  {remove(item)}
                </div>
                {looks && (
                  <Button
                    variant="plain"
                    className="keepBase"
                    disabled={busy}
                    onClick={() => onOpen(item, true)}
                  >
                    <Icon as={UserRound} /> Use with current base
                  </Button>
                )}
              </>
            )}
          </div>
        ))}
      </div>
      {!visible.length && (
        <div className="emptyLibrary">
          <strong>{query ? 'No matches' : looks ? 'No looks saved yet' : 'No assets here yet'}</strong>
          <p>
            {query
              ? 'Try another name or change your filter.'
              : looks
                ? 'Set up a portrait and choose Save look in the workflow.'
                : 'Add a node, choose text or a photo, then select Save asset.'}
          </p>
        </div>
      )}
      {!looks && !!legacy.length && (
        <details className="legacyPresets">
          <summary>Browser presets · {legacy.length}</summary>
          <p>
            Use a preset here or copy it to this Studio library. Copying keeps the original in this
            browser.
          </p>
          {legacy.map((preset) => (
            <div key={preset.id}>
              <Button disabled={busy} className="useLegacy" onClick={() => onUse(preset)}>
                <Icon as={adapterIcons[preset.adapter.kind]} />
                <span>{preset.name}</span>
              </Button>
              <Button variant="plain" disabled={busy} onClick={() => onCopy(preset)}>
                <Icon as={Copy} />
                Copy to library
              </Button>
              {remove(preset)}
            </div>
          ))}
        </details>
      )}
    </>
  );
}
