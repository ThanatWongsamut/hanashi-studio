import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import { messageOf, type LookAdapter, type AdapterKind } from '@hanashi/contracts';
import { Icon, Modal } from '../../components/Modal.tsx';
import { Button } from '../../components/ui/button.tsx';
import { runJob, notify } from '../../lib/feedback.ts';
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
  const [layout, reset] = useState(0);
  const [candidate, propose] = useState<HTMLImageElement | null>(null);
  const [comparing, compare] = useState(false);
  const [loading, setLoading] = useState(false);
  const upload = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const values = draft ?? portrait.look;
  const trimmed: Look = Object.fromEntries(lookKeys.map((key) => [key, values[key]?.trim() || '']));
  const plan = planLook(trimmed, connected, nodes);
  const instructions = copyablePlan(plan.passes);
  const paired = !!connected || nodes.some((node) => node.enabled && node.mode !== 'text');
  const renderer = useRenderer(paired);
  const multiple = plan.passes.length > 1;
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
    ready: multiple
      ? 'ComfyUI applies each image to the previous result. Check the face before applying.'
      : paired
        ? 'Render sends the selected base portrait and this reference to ComfyUI.'
        : 'MiniMax H3 connected. Render sends the selected base portrait and your changes to ComfyUI.',
    missing: paired
      ? 'Add the two-picture H3 workflow to render with a guide. You can also copy the prompt and import the result.'
      : 'MiniMax H3 needs a workflow. You can still copy the prompt and import an edited image.',
    invalid: paired
      ? 'Check the two-picture graph and the HANASHI_BASE and HANASHI_GUIDE titles.'
      : 'The H3 workflow needs a single reference image, a prompt and a Save Image output.',
    offline: 'ComfyUI is unreachable. Start it on your GPU computer and check the connection.',
  };
  useEffect(() => {
    propose(null);
    report('');
    compare(false);
  }, [master, guide, linked, draft, nodes]);

  function choose() {
    const field: Record<string, number> = { background: 11, clothing: 9, hairstyle: 10 };
    const framing: Record<string, number> = { waist: 12, full: 6, chest: 0 };
    openSheet(guide?.index ?? field[highlight] ?? framing[values.framing ?? ''] ?? 9);
  }
  function setLinked(enabled: boolean) {
    if (guide) usePortrait.setState({ linked: enabled });
    else if (enabled) choose();
  }
  async function render(file?: File) {
    setLoading(true);
    report('');
    try {
      if (file) propose(await readPortrait(file));
      else {
        if (plan.problem) throw Error(plan.problem);
        const result = await runJob(await lookRequest(master ?? portrait.base, plan.passes));
        if (!result.preview) throw Error('No preview returned.');
        propose(await load(result.preview));
      }
      compare(false);
      requestAnimationFrame(() =>
        document.getElementById('previewNode')?.scrollIntoView({ block: 'nearest' })
      );
    } catch (e) {
      report(messageOf(e));
    } finally {
      setLoading(false);
    }
  }
  async function apply() {
    if (!candidate || comparing) return;
    setLoading(true);
    const saved = await setPortrait({
      ...portrait,
      source: candidate,
      adjustments: crop,
      look: trimmed,
      adapters: nodes.map(selectedInputs),
    });
    usePortrait.setState({ draft: undefined, adapterDraft: undefined });
    onClose();
    notify(saved ? 'Character look updated' : 'Preview updated for this session only.');
  }
  const image = comparing ? portrait.base : (candidate ?? portrait.source);
  const adjustments = comparing ? { ...defaults, fit: true } : candidate ? crop : portrait.adjustments;
  return (
    <Modal id="appearance" onDismiss={loading ? undefined : onClose} aria-labelledby="appearanceTitle">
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
              <small id="baseCaption">Picture 1 · {master ? 'Neutral master' : 'Original'}</small>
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
                  ? 'Picture 2 · Connected'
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
          previewNode: (
            <>
              <PreviewCanvas image={image} adjustments={adjustments} target={preview} />
              <div className="row">
                <small id="previewLabel">
                  {comparing ? 'Original' : candidate ? 'New preview' : 'Current portrait'}
                </small>
                <Button
                  variant="plain"
                  id="compare"
                  aria-pressed={comparing}
                  onClick={() => compare(!comparing)}
                >
                  {comparing ? 'Back to preview' : 'Show original'}
                </Button>
              </div>
              {!!nodes.length && (
                <div id="passPlan" role="status">
                  {plan.problem ||
                    (!plan.passes.length ? (
                      'No connected edits'
                    ) : (
                      <>
                        <strong>
                          {plan.passes.length} {multiple ? 'render passes' : 'render pass'}
                        </strong>
                        <span>{plan.passes.map((p) => p.label).join(' → ')}</span>
                      </>
                    ))}
                </div>
              )}
              <p id="h3Help" aria-live="polite">
                {renderer.checking ? 'Checking MiniMax H3…' : help[renderer.state ?? 'offline']}
              </p>
              <details id="setup">
                <summary>MiniMax H3 setup</summary>
                <ol>
                  <li>Run ComfyUI on the RTX 3090. Load the single-image H3 edit workflow.</li>
                  <li>
                    Use one Load Image, a text field set to <code>HANASHI_PROMPT</code>, and Save Image.
                  </li>
                  <li>
                    Export in API format to <code>workflows/h3-studio-api.json</code> in this project.
                    See docs/guide.md for the GPU connection.
                  </li>
                  <li>
                    For a second reference, export a two-picture graph with Load Image nodes titled
                    HANASHI_BASE and HANASHI_GUIDE to <code>workflows/h3-studio-pair-api.json</code>.
                  </li>
                </ol>
                <Button
                  variant="small"
                  id="recheck"
                  disabled={renderer.checking}
                  onClick={() => renderer.recheck()}
                >
                  <Icon as={RefreshCw} />
                  Check setup
                </Button>
              </details>
            </>
          ),
        }}
      />
      <div id="boardHint">
        Drag a node by its header. Use the colored dots to connect or bypass a source.
      </div>
      <p id="editError" role="alert">
        {error}
      </p>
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
        ) : (
          <Button
            variant="primary"
            id="render"
            disabled={!renderer.ready || !instructions || loading}
            onClick={() => render()}
          >
            <Icon as={Sparkles} />
            Render preview{multiple ? ' · ' + plan.passes.length + ' passes' : ''}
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
