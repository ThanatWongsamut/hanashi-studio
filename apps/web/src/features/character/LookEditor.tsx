import { useLayoutEffect, useRef, useState } from 'react';
import {
  Plus,
  Bookmark,
  Check,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Upload,
  WandSparkles,
  X,
} from 'lucide-react';
import { planLook, copyablePlan, selectedInputs, adapters, lookKeys, type Look } from '@hanashi/domain';
import { messageOf, type JobStatus, type LookAdapter, type AdapterKind } from '@hanashi/contracts';
import { Icon, Modal } from '../../components/Modal.tsx';
import { Button } from '../../components/ui/button.tsx';
import { JobFailed, resumeEdit, runJob, notify } from '../../lib/feedback.ts';
import { AdapterNode } from './AdapterNode.tsx';
import { NodeLibrary, type LibraryView } from './NodeLibrary.tsx';
import { ReferenceSheet } from './ReferenceSheet.tsx';
import { currentAdapters, installAdapter } from './adapter-state.ts';
import { useSettings } from '../story/settings.ts';
import { FlowBoard } from './FlowBoard.tsx';
import { LookFields } from './LookFields.tsx';
import { lookRequest } from './look-request.ts';
import { defaults, draw, imageFormats, load, readPortrait } from './images.ts';
import { usePortrait, setPortrait, type Portrait } from './portrait.ts';
import { useRenderer } from './useRenderer.ts';

interface SubmittedEdit {
  id: string;
  prompt: string;
  native: boolean;
}
interface Props {
  selected: string;
  portrait: Portrait;
  onClose: () => void;
  openSheet: (index: number) => void;
}
export default function LookEditor({ selected, portrait, onClose, openSheet }: Props) {
  const { master, guide, linked, draft } = usePortrait();
  const connected = linked ? guide : undefined;
  const nodes = usePortrait(currentAdapters);
  const name = useSettings((s) => s.name);
  const [library, setLibrary] = useState<LibraryView>();
  const [picking, chooseFor] = useState<AdapterKind>();
  const [expanded, expand] = useState<AdapterKind | undefined>(
    () => nodes.find((n) => n.kind === selected)?.kind ?? nodes[0]?.kind
  );
  const [highlight, focus] = useState(selected);
  const [error, report] = useState('');
  const [offerFallback, setOfferFallback] = useState(false);
  const [retry, setRetry] = useState<SubmittedEdit>();
  const revision = useRef(0);
  const [layout, reset] = useState(0);
  const [candidate, propose] = useState<{ image: HTMLImageElement; prompt?: string } | null>(null);
  const [comparing, compare] = useState(false);
  const [loading, setLoading] = useState(false);
  const upload = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const values = draft ?? portrait.look;
  const trimmed: Look = Object.fromEntries(lookKeys.map((key) => [key, values[key]?.trim() || '']));
  const plan = planLook(trimmed, connected, nodes);
  const renderer = useRenderer(plan.passes.some((step) => !!step.guide));
  const paired = { ...plan, native: undefined };
  const active = renderer.multiReference ? plan : paired;
  const instructions =
    candidate?.prompt ??
    retry?.prompt ??
    (plan.native && renderer.multiReference === undefined ? '' : copyablePlan(active));
  const problem =
    plan.problem || (!instructions ? 'Choose a change or connect a reference to render.' : '');
  function focusAdapter(kind: AdapterKind) {
    expand(kind);
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document.getElementById('adapter-' + kind)?.scrollIntoView({ block: 'nearest' })
      )
    );
  }
  function addNode(kind: AdapterKind, preset?: LookAdapter) {
    installAdapter(kind, preset);
    setLibrary(undefined);
    focusAdapter(kind);
  }
  const crop = { ...portrait.adjustments, fit: true, zoom: 100, x: 0, y: 0 };
  const help = {
    missing: 'The image renderer needs a workflow. You can still copy the prompt or import an image.',
    invalid: 'Check the image workflow settings in the studio guide.',
    offline: 'The image renderer is offline. Start it and check again.',
    ready: '',
  };
  useLayoutEffect(() => {
    revision.current++;
    propose(null);
    report('');
    compare(false);
    setOfferFallback(false);
    setRetry(undefined);
  }, [master, guide, linked, draft, nodes, portrait.base]);

  // Scroll after React mounts the result and measures the resized board.
  // The comparison controls and any retry action live just above the sticky footer.
  useLayoutEffect(() => {
    if (!candidate && !error) return;
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(error ? 'editError' : 'previewNode');
      target?.scrollIntoView({ block: 'end' });
    });
    return () => cancelAnimationFrame(frame);
  }, [candidate, error]);

  function choose() {
    const field: Record<string, number> = { background: 11, clothing: 9, hairstyle: 10 };
    const framing: Record<string, number> = { waist: 12, full: 6, chest: 0 };
    openSheet(guide?.index ?? field[highlight] ?? framing[values.framing ?? ''] ?? 9);
  }
  function setLinked(enabled: boolean) {
    if (guide) usePortrait.setState({ linked: enabled });
    else if (enabled) choose();
  }
  async function render(file?: File, compatibility = false) {
    const version = revision.current;
    const selectedPlan = compatibility ? paired : active;
    let submitted = file ? undefined : retry;
    setLoading(true);
    report('');
    setOfferFallback(false);
    try {
      let result: HTMLImageElement;
      if (file) result = await readPortrait(file);
      else {
        let job: JobStatus;
        if (submitted) job = await resumeEdit(submitted.id);
        else {
          const request = await lookRequest(master ?? portrait.base, selectedPlan);
          if (version !== revision.current) return;
          const prompt = copyablePlan(selectedPlan);
          job = await runJob(request, (id) => {
            submitted = { id, prompt, native: !!selectedPlan.native };
          });
        }
        if (!job.preview) throw Error('No preview returned.');
        result = await load(job.preview);
      }
      if (version !== revision.current) return;
      // Replace a usable preview only after the new file has decoded.
      compare(false);
      setRetry(undefined);
      propose({ image: result, prompt: submitted?.prompt });
    } catch (e) {
      if (version !== revision.current) return;
      if (submitted && !(e instanceof JobFailed)) {
        // A dropped connection or unreadable preview says nothing about GPU
        // completion. Keep the original job and its exact prompt for recovery.
        setRetry(submitted);
        report('Could not load the preview. Retry to check the same render.');
      } else {
        report(messageOf(e));
        if (e instanceof JobFailed) {
          setRetry(undefined);
          setOfferFallback(!!submitted?.native && e.status.renderRejected === true);
        }
      }
    } finally {
      setLoading(false);
    }
  }
  async function apply() {
    if (!candidate || comparing) return;
    setLoading(true);
    const saved = await setPortrait({
      ...portrait,
      source: candidate.image,
      adjustments: crop,
      look: trimmed,
      adapters: nodes.map(selectedInputs),
    });
    usePortrait.setState({ draft: undefined, adapterDraft: undefined });
    onClose();
    notify(saved ? 'Character look updated' : 'Preview updated for this session only.');
  }
  return (
    <Modal
      id="appearance"
      className={candidate ? undefined : 'draftLook'}
      onDismiss={loading ? undefined : onClose}
      aria-labelledby="appearanceTitle"
    >
      <div className="row workflowToolbar">
        <h2 id="appearanceTitle">
          <Icon as={WandSparkles} />
          Look workflow
        </h2>
        <Button variant="small" id="addNode" onClick={() => setLibrary('add')} disabled={loading}>
          <Icon as={Plus} />
          Add node
        </Button>
        <Button variant="plain" id="showPresets" onClick={() => setLibrary('saved')} disabled={loading}>
          <Icon as={Bookmark} />
          Presets
        </Button>
        <Button variant="plain" id="resetNodes" onClick={() => reset((n) => n + 1)}>
          <Icon as={RotateCcw} />
          Reset layout
        </Button>
        <Button id="closeLook" aria-label="Close appearance" onClick={onClose} disabled={loading}>
          <Icon as={X} />
        </Button>
      </div>
      <FlowBoard
        adapters={nodes}
        renderAdapter={(node) => (
          <AdapterNode
            node={node}
            expanded={expanded === node.kind}
            onExpand={() => (expanded === node.kind ? expand(undefined) : focusAdapter(node.kind))}
            onSheet={() => chooseFor(node.kind)}
            onSave={() => setLibrary(node)}
          />
        )}
        reset={layout}
        linked={!!connected}
        setLinked={setLinked}
        content={{
          identityNode: (
            <>
              <img id="baseThumb" alt="Base portrait" src={(master ?? portrait.base).src} />
              <small id="baseCaption">{master ? 'Neutral master' : 'Original'}</small>
              {master && (
                <Button
                  id="resetMaster"
                  variant="plain"
                  onClick={() => usePortrait.setState({ master: undefined })}
                >
                  Use original instead
                </Button>
              )}
            </>
          ),
          refNode: (
            <>
              <div className="guideBox">
                {guide && <img id="guideThumb" alt="Edit reference" src={guide.src} />}
                <Button variant="plain" id="chooseGuide" onClick={choose}>
                  <Icon as={ImagePlus} />
                  {guide ? 'Reference · ' + guide.label : 'Add reference'}
                </Button>
                {guide && (
                  <Button
                    id="clearGuide"
                    aria-label="Detach reference"
                    onClick={() => usePortrait.setState({ guide: undefined, linked: false })}
                  >
                    <Icon as={X} />
                  </Button>
                )}
              </div>
              {guide && (
                <Button variant="small" id="connectGuide" onClick={() => setLinked(!connected)}>
                  {connected ? 'Bypass' : 'Connect'}
                </Button>
              )}
              <small id="guideHint">
                {connected
                  ? 'Connected'
                  : guide
                    ? nodes.length
                      ? 'Bypassed'
                      : 'Bypassed · Base only'
                    : 'Optional · Choose a photo'}
              </small>
            </>
          ),
          editNode: (
            <LookFields
              values={values}
              adapters={nodes}
              focusAdapter={focusAdapter}
              guide={connected}
              selected={highlight}
              highlight={focus}
              onError={report}
              update={(key, value) => usePortrait.setState({ draft: { ...values, [key]: value } })}
              clear={() =>
                usePortrait.setState({ draft: {}, adapterDraft: [], guide: undefined, linked: false })
              }
              prompt={instructions}
            />
          ),
          previewNode: candidate && (
            <>
              <PreviewCanvas
                image={comparing ? portrait.base : candidate.image}
                adjustments={comparing ? { ...defaults, fit: true } : crop}
                target={preview}
              />
              <div className="row">
                <small id="previewLabel">{comparing ? 'Original' : 'New preview'}</small>
                <Button
                  variant="plain"
                  id="compare"
                  aria-pressed={comparing}
                  onClick={() => compare(!comparing)}
                >
                  {comparing ? 'Back to preview' : 'Show original'}
                </Button>
              </div>
            </>
          ),
        }}
      />
      <div id="boardHint">
        Drag a node by its header. Use the colored dots to connect or bypass a source.
      </div>
      {!candidate && !retry && (
        <div id="renderStatus" aria-live="polite">
          {!renderer.ready && (
            <>
              <span id="h3Help">
                {renderer.checking ? 'Checking renderer…' : help[renderer.state ?? 'offline']}
              </span>
              {!renderer.checking && (
                <Button variant="plain" id="recheck" onClick={() => renderer.recheck()}>
                  <Icon as={RefreshCw} />
                  Check again
                </Button>
              )}
            </>
          )}
          {renderer.ready && problem && <span>{problem}</span>}
        </div>
      )}
      {error && (
        <div id="editError" role="alert">
          {error}
          {offerFallback && (
            <Button
              variant="small"
              id="retryCompatible"
              disabled={loading}
              onClick={() => render(undefined, true)}
            >
              <Icon as={RefreshCw} />
              Try compatibility mode
            </Button>
          )}
        </div>
      )}
      <div className="lookFooter">
        <Button
          variant="small"
          id="importLook"
          disabled={loading}
          onClick={() => upload.current?.click()}
        >
          <Icon as={Upload} />
          Import edited image
        </Button>
        <input
          id="lookFile"
          ref={upload}
          type="file"
          accept={imageFormats}
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void render(file);
          }}
        />
        {candidate ? (
          <Button variant="primary" id="useLook" disabled={comparing || loading} onClick={apply}>
            <Icon as={Check} />
            Use this look
          </Button>
        ) : retry ? (
          <Button variant="primary" id="retryPreview" disabled={loading} onClick={() => render()}>
            <Icon as={RefreshCw} />
            Retry preview
          </Button>
        ) : (
          <Button
            variant="primary"
            id="render"
            disabled={!renderer.ready || !instructions || loading}
            onClick={() => render()}
          >
            <Icon as={Sparkles} />
            Render preview
          </Button>
        )}
      </div>
      {library && (
        <NodeLibrary
          view={library}
          nodes={nodes}
          onSelect={addNode}
          onClose={() => setLibrary(undefined)}
        />
      )}
      {picking && (
        <ReferenceSheet
          name={name.trim() || 'Character'}
          base={portrait.base}
          target={picking}
          initial={adapters[picking].slot}
          onUse={() => chooseFor(undefined)}
          onClose={() => chooseFor(undefined)}
        />
      )}
    </Modal>
  );
}

function PreviewCanvas({
  image,
  adjustments,
  target,
}: {
  image: HTMLImageElement;
  adjustments: Portrait['adjustments'];
  target: React.RefObject<HTMLCanvasElement | null>;
}) {
  useLayoutEffect(() => {
    if (target.current) draw(target.current, image, adjustments);
  }, [image, adjustments, target]);
  return (
    <canvas
      id="lookCanvas"
      ref={target}
      width={1050}
      height={700}
      aria-label="Character appearance preview"
    />
  );
}
