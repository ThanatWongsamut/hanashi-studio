import { useEffect, useState } from 'react';
import { Bookmark, Check, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import {
  adapterKinds,
  messageOf,
  type AdapterKind,
  type LookAdapter,
  type AdapterPreset,
} from '@hanashi/contracts';
import { adapterTitle, adapters } from '@hanashi/domain';
import { Icon, Modal } from '../../components/Modal.tsx';
import { Button } from '../../components/ui/button.tsx';
import { adapterIcons, modeLabel } from './AdapterNode.tsx';
import { deletePreset, listPresets, presetId, savePreset } from './adapter-state.ts';

export type LibraryView = 'add' | 'saved' | LookAdapter;
interface Props {
  view: LibraryView;
  nodes: LookAdapter[];
  onSelect: (kind: AdapterKind, preset?: LookAdapter) => void;
  onClose: () => void;
}
export function NodeLibrary({ view, nodes, onSelect, onClose }: Props) {
  const saving = typeof view === 'object' ? view : undefined;
  const [tab, setTab] = useState(view === 'saved' ? 'saved' : 'add');
  const [presets, show] = useState<AdapterPreset[]>([]);
  const [ready, setReady] = useState(false);
  const [pending, select] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, report] = useState('');
  useEffect(() => {
    let live = true;
    listPresets()
      .then((data) => {
        if (live) {
          show(data);
          setReady(true);
        }
      })
      .catch((e) => {
        if (live) report(messageOf(e));
      });
    return () => {
      live = false;
    };
  }, []);
  const overwrites = saving && presets.some((item) => item.id === presetId(saving.kind, name));
  async function perform(task: () => Promise<void>) {
    setBusy(true);
    report('');
    try {
      await task();
    } catch (e) {
      report(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  const existing = (kind: AdapterKind) => nodes.some((node) => node.kind === kind);
  return (
    <Modal id="nodeLibrary" aria-labelledby="nodeTitle" onDismiss={busy ? undefined : onClose}>
      <div className="row">
        <h2 id="nodeTitle">
          <Icon as={saving ? Bookmark : Plus} />
          {saving ? 'Save ' + adapterTitle(saving.kind) + ' preset' : 'Add a node'}
        </h2>
        <Button aria-label="Close node library" onClick={onClose} disabled={busy}>
          <Icon as={X} />
        </Button>
      </div>
      {saving ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || !ready || busy) return;
            void perform(async () => {
              await savePreset(name, saving);
              onClose();
            });
          }}
        >
          <div className="presetPreview">
            {saving.mode !== 'text' && saving.image ? (
              <img alt="" src={saving.image} />
            ) : (
              <Icon as={adapterIcons[saving.kind]} />
            )}
            <div>
              <strong>{modeLabel[saving.mode]}</strong>
              {saving.mode !== 'image' && <p>{saving.text}</p>}
            </div>
          </div>
          <label>
            Preset name
            <input
              id="presetName"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={50}
              placeholder={'My ' + adapterTitle(saving.kind).toLowerCase() + ' preset'}
            />
          </label>
          <p className="libraryNote">
            {overwrites
              ? 'A preset with this name already exists. Saving will replace its settings.'
              : 'Saved in this browser. Reuse this node with any portrait.'}
          </p>
          <Button
            variant="primary"
            type="submit"
            id="confirmPreset"
            disabled={!ready || busy || !name.trim()}
          >
            <Icon as={Bookmark} />
            {overwrites ? 'Update preset' : 'Save preset'}
          </Button>
        </form>
      ) : (
        <>
          <div className="switch">
            <Button aria-pressed={tab === 'add'} onClick={() => setTab('add')}>
              Node types
            </Button>
            <Button aria-pressed={tab === 'saved'} onClick={() => setTab('saved')}>
              Saved presets {ready && '· ' + presets.length}
            </Button>
          </div>
          {tab === 'add' ? (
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
                    <Icon as={existing(kind) ? Check : Plus} />
                  </Button>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="libraryNote">
                {!ready
                  ? 'Loading presets…'
                  : presets.length
                    ? 'Applying a preset replaces only the node for that feature.'
                    : 'Choose a node type, add a prompt or photo, then use Save preset.'}
              </p>
              <div className="savedNodes">
                {presets.map(({ id, name, adapter }) => (
                  <div key={id}>
                    <Button
                      className="loadPreset"
                      disabled={busy}
                      onClick={() => onSelect(adapter.kind, adapter)}
                    >
                      {adapter.image ? (
                        <img alt="" src={adapter.image} />
                      ) : (
                        <Icon as={adapterIcons[adapter.kind]} />
                      )}
                      <span>
                        <strong>{name}</strong>
                        <small>
                          {adapterTitle(adapter.kind)} · {modeLabel[adapter.mode]}
                        </small>
                      </span>
                      <Icon as={ChevronRight} />
                    </Button>
                    {pending === id ? (
                      <div className="deleteChoice">
                        <Button
                          disabled={busy}
                          onClick={() =>
                            void perform(async () => {
                              await deletePreset(id);
                              show(presets.filter((p) => p.id !== id));
                              select('');
                            })
                          }
                        >
                          Delete
                        </Button>
                        <Button disabled={busy} onClick={() => select('')}>
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button disabled={busy} aria-label={'Delete ' + name} onClick={() => select(id)}>
                        <Icon as={Trash2} />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  );
}
