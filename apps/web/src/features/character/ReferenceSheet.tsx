import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Download, LayoutGrid, Plus, Upload, X } from 'lucide-react';
import {
  adapters,
  adapterTitle,
  guideFor,
  requestFor,
  sectionFor,
  sections,
  views,
} from '@hanashi/domain';
import { messageOf, type AdapterKind } from '@hanashi/contracts';
import { attachAdapterImage, currentAdapters } from './adapter-state.ts';
import { Icon, Modal } from '../../components/Modal.tsx';
import { Button } from '../../components/ui/button.tsx';
import { runJob } from '../../lib/feedback.ts';
import { selectMaster, usePortrait } from './portrait.ts';
import { asPNG, imageFormats, load, readPortrait } from './images.ts';
import { saveFile, downloadSheet } from './export.ts';
import { loadSheet, previousView, saveView, type Sheet } from './sheet-storage.ts';
import { BatchControls } from './BatchControls.tsx';
import { useBatch } from './useBatch.ts';
import { useRenderer } from './useRenderer.ts';

type Props = {
  name: string;
  base: HTMLImageElement;
  initial: number;
  target?: AdapterKind;
  onClose: () => void;
  onUse: (field: string) => void;
};
export function ReferenceSheet(props: Props) {
  const [sheet, setSheet] = useState<Sheet>();
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    loadSheet(props.base)
      .then((s) => {
        if (live) setSheet(s);
      })
      .catch((e) => {
        if (live) setError(messageOf(e));
      });
    return () => {
      live = false;
    };
  }, [props.base]);
  if (!sheet)
    return (
      <Modal id="loadingSheet" onDismiss={props.onClose} aria-label="Reference sheet">
        <p role="status">{error || 'Opening your reference sheet…'}</p>
        <Button variant="small" onClick={props.onClose}>
          Close
        </Button>
      </Modal>
    );
  return <SheetEditor {...props} initialSheet={sheet} />;
}

function SheetEditor({
  initialSheet,
  initial,
  target,
  base,
  name,
  onClose,
  onUse,
}: Props & { initialSheet: Sheet }) {
  const [sheet, setSheet] = useState(initialSheet);
  const [active, setActive] = useState(initial);
  const nodes = usePortrait(currentAdapters);
  const destination = target ?? nodes.find((node) => adapters[node.kind].slot === active)?.kind;
  const [proposal, setProposal] = useState('');
  const [status, report] = useState('');
  const [busy, setBusy] = useState(false);
  const upload = useRef<HTMLInputElement>(null);
  const renderer = useRenderer();
  const job = useBatch(sheet, base, setSheet);
  const group = sectionFor(active);
  const current = sheet.slots[active];
  const src = proposal || current;
  const canExport = sections.some((s) => !s.guide && s.ids.some((i) => sheet.slots[i]));
  const locked = busy || job.locked;
  function select(index: number) {
    setActive(index);
    setProposal('');
    report('');
  }
  async function perform(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    report('');
    try {
      await fn();
    } catch (e) {
      report(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  async function save(value: string | null) {
    setSheet(await saveView(sheet, active, value));
    setProposal('');
    report(value ? 'Saved in this browser.' : 'Removed from this sheet.');
  }
  async function use() {
    if (proposal) return save(proposal);
    if (!current) return;
    // A selection from the main character's sheet targets that character.
    // Merely viewing it must leave any opened library draft intact.
    const { draftIdentity } = usePortrait.getState();
    if (draftIdentity && draftIdentity.original !== base)
      usePortrait.setState({ draftIdentity: undefined, sourceLook: undefined });
    if (destination) {
      attachAdapterImage(destination, current);
      onUse(destination);
    } else if (active === 15) {
      selectMaster(await load(current));
      onUse('framing');
    } else {
      const guide = guideFor(active, current);
      const { draft, portrait } = usePortrait.getState();
      usePortrait.setState({
        guide,
        linked: true,
        ...(guide.framing ? { draft: { ...(draft ?? portrait?.look), framing: guide.framing } } : {}),
      });
      onUse(guide.field);
    }
  }
  async function generate() {
    const result = await runJob({
      action: 'edit',
      image: asPNG(base),
      change: requestFor(active),
      vary: true,
    });
    if (!result.preview) throw Error('No preview returned.');
    setProposal(asPNG(await load(result.preview), 1280));
    report('Compare with the original before saving.');
  }
  async function undo() {
    const previous = await previousView(sheet, active);
    if (previous) {
      await save(previous);
      report('Previous view restored.');
    }
  }
  async function copy() {
    const text = requestFor(active);
    try {
      await navigator.clipboard.writeText(text);
      report('Copied. Pair with the original portrait.');
    } catch {
      report(text);
    }
  }
  return (
    <Modal id="sheet" aria-labelledby="sheetTitle" onDismiss={busy ? undefined : onClose}>
      <div className="row">
        <h2 id="sheetTitle">
          <Icon as={LayoutGrid} />
          Character references
        </h2>
        <Button
          variant="plain"
          id="exportSheet"
          disabled={!canExport || busy}
          onClick={() => perform(() => downloadSheet(name, base, sheet.slots))}
        >
          <Icon as={Download} />
          Save PNG
        </Button>
        <Button id="closeSheet" disabled={busy} onClick={onClose} aria-label="Close reference sheet">
          <Icon as={X} />
        </Button>
      </div>
      <BatchControls
        sheet={sheet}
        base={base}
        name={name}
        renderer={renderer}
        job={job}
        disabled={busy || !!proposal}
      />
      <div id="sections" aria-label="Reference categories">
        {sections.map((s) => (
          <Button
            key={s.id}
            data-set={s.id}
            disabled={busy}
            aria-pressed={group === s}
            onClick={() => select(s.ids[0])}
          >
            {s.title}
            {!s.extra && (
              <small>
                {s.ids.filter((i) => sheet.slots[i]).length}/{s.ids.length}
              </small>
            )}
          </Button>
        ))}
      </div>
      <div className="sheetGrid">
        <div>
          <div id="slots" className={group.tall ? 'bodyViews' : ''}>
            {group.ids.map((index) => (
              <Button
                key={index}
                disabled={busy}
                data-slot={index}
                aria-pressed={active === index}
                onClick={() => select(index)}
              >
                {sheet.slots[index] ? (
                  <img alt="" src={sheet.slots[index]} />
                ) : (
                  <span>
                    <Icon as={Plus} />
                  </span>
                )}
                {views[index][0]}
              </Button>
            ))}
          </div>
          <p id="sheetTip">{group.tip}</p>
        </div>
        <div className="slotPanel">
          <div className="row">
            <strong id="slotName">{views[active][0]}</strong>
            {src && (
              <div>
                <Button
                  id="saveRef"
                  title="Download this photo"
                  aria-label="Download this photo"
                  onClick={() => saveFile(src, name + '-' + views[active][0] + '.png')}
                >
                  <Icon as={Download} />
                </Button>
                <Button
                  variant="plain"
                  id="removeRef"
                  disabled={locked}
                  onClick={() => (proposal ? select(active) : perform(() => save(null)))}
                >
                  {proposal ? 'Discard' : 'Remove'}
                </Button>
              </div>
            )}
          </div>
          <div id="slotPreview">
            {src ? (
              <img id="slotPhoto" alt="Selected reference" src={src} />
            ) : (
              <span id="noPhoto">Add a photo</span>
            )}
          </div>
          <div className="sheetActions">
            <Button
              variant="small"
              id="addRef"
              disabled={locked}
              onClick={() => upload.current?.click()}
            >
              <Icon as={Upload} />
              {current ? 'Replace' : 'Upload'}
            </Button>
            {!group.guide && (
              <Button
                variant="small"
                id="makeRef"
                disabled={locked || !renderer.ready}
                onClick={() => perform(generate)}
              >
                {current || proposal ? 'Regenerate' : 'Generate'}
              </Button>
            )}
          </div>
          <input
            type="file"
            id="refFile"
            ref={upload}
            accept={imageFormats}
            hidden
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (file) void perform(async () => save(asPNG(await readPortrait(file), 1280)));
            }}
          />
          <Button
            variant="primary"
            id="useRef"
            disabled={!src || busy || (!!proposal && locked)}
            onClick={() => perform(use)}
          >
            {proposal ? (
              'Save this view'
            ) : (
              <>
                {destination
                  ? 'Use for ' + adapterTitle(destination)
                  : active === 15
                    ? 'Use as look base'
                    : 'Use in look'}
                <Icon as={ArrowRight} />
              </>
            )}
          </Button>
          <div className="row">
            {!proposal && sheet.previous[active] && (
              <Button variant="plain" id="undoRef" disabled={locked} onClick={() => perform(undo)}>
                Restore previous
              </Button>
            )}
            {!group.guide && (
              <Button id="promptRef" variant="plain" onClick={copy}>
                Copy prompt
              </Button>
            )}
          </div>
          <p id="refStatus" role="status">
            {status}
          </p>
        </div>
      </div>
    </Modal>
  );
}
