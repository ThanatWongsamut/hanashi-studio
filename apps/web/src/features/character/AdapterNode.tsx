import { useRef, useState } from 'react';
import {
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Gem,
  Image,
  ImagePlus,
  LayoutGrid,
  Library,
  Leaf,
  Palette,
  Power,
  Scissors,
  Shirt,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { adapterModes, messageOf, type LookAdapter } from '@hanashi/contracts';
import { adapterProblem, adapterTitle, adapters } from '@hanashi/domain';
import { Icon } from '../../components/Modal.tsx';
import { Button } from '../../components/ui/button.tsx';
import { asPNG, imageFormats, readPortrait } from './images.ts';
import { attachAdapterImage, patchAdapter, removeAdapter } from './adapter-state.ts';

export const adapterIcons = {
  clothing: Shirt,
  hairstyle: Scissors,
  background: Image,
  accessories: Gem,
  makeup: Palette,
  season: Leaf,
  lighting: Sun,
};
export const modeLabel = { text: 'Text', image: 'Image', both: 'Text + image' };
interface Props {
  node: LookAdapter;
  expanded: boolean;
  onExpand: () => void;
  onSheet: () => void;
  onSave: () => void;
  onBrowse: () => void;
}
export function AdapterNode({ node, expanded, onExpand, onSheet, onSave, onBrowse }: Props) {
  const { kind, enabled, mode, image, text } = node;
  const title = adapterTitle(kind);
  const file = useRef<HTMLInputElement>(null);
  const [error, report] = useState('');
  const [busy, loading] = useState(false);
  const [hover, drag] = useState(false);
  const problem = adapterProblem(node);
  const patch = (value: Partial<Omit<LookAdapter, 'kind'>>) => patchAdapter(kind, value);
  async function attach(input?: File) {
    if (!input || busy) return;
    report('');
    loading(true);
    try {
      const img = await readPortrait(input);
      attachAdapterImage(kind, asPNG(img, 1024));
    } catch (e) {
      report(messageOf(e));
    } finally {
      loading(false);
    }
  }
  return (
    <>
      <div className="nodeHead">
        <Icon as={adapterIcons[kind]} />
        <span>{title}</span>
        <Button
          className="nodrag nodePower"
          aria-label={(enabled ? 'Bypass ' : 'Connect ') + title}
          title={enabled ? 'Bypass this node' : 'Connect this node'}
          aria-pressed={enabled}
          onClick={() => patch({ enabled: !enabled })}
        >
          <Icon as={Power} />
        </Button>
        <Button
          className="nodrag"
          aria-label={(expanded ? 'Collapse ' : 'Expand ') + title}
          aria-expanded={expanded}
          onClick={onExpand}
        >
          <Icon as={expanded ? ChevronUp : ChevronDown} />
        </Button>
        <Button
          className="nodrag"
          aria-label={'Remove ' + title + ' node'}
          title="Remove node"
          onClick={() => removeAdapter(kind)}
        >
          <Icon as={X} />
        </Button>
      </div>
      {!expanded ? (
        <Button className="nodeSummary" onClick={onExpand} aria-label={'Edit ' + title + ' node'}>
          {mode !== 'text' && image && <img alt="" src={image} />}
          <span>
            {enabled ? problem || (mode !== 'image' && text.trim()) || modeLabel[mode] : 'Bypassed'}
          </span>
        </Button>
      ) : (
        <div className="adapterFields nodrag">
          <div className="adapterModes" role="group" aria-label={title + ' input'}>
            {adapterModes.map((option) => (
              <Button
                key={option}
                aria-pressed={mode === option}
                disabled={busy}
                onClick={() => {
                  report('');
                  patch({ mode: option });
                }}
              >
                {modeLabel[option]}
              </Button>
            ))}
          </div>
          {mode !== 'text' && (
            <div
              className={'adapterPhoto' + (hover ? ' over' : '') + (image ? ' filled' : '')}
              onDragOver={(event) => {
                event.preventDefault();
                drag(true);
              }}
              onDragLeave={() => drag(false)}
              onDrop={(event) => {
                event.preventDefault();
                drag(false);
                void attach(event.dataTransfer.files[0]);
              }}
            >
              <input
                type="file"
                id={'file-' + kind}
                accept={imageFormats}
                hidden
                ref={file}
                onChange={(event) => {
                  const image = event.target.files?.[0];
                  event.target.value = '';
                  void attach(image);
                }}
              />
              <Button
                className="photoPicker"
                disabled={busy}
                onClick={() => file.current?.click()}
                aria-label={'Upload ' + title + ' image'}
              >
                {image ? <img src={image} alt={title + ' reference'} /> : <Icon as={ImagePlus} />}
                <span>{busy ? 'Opening…' : image ? 'Replace' : 'Drop or upload'}</span>
                {image && <Icon as={Upload} />}
              </Button>
              {image && (
                <Button
                  className="detachImage"
                  aria-label={'Remove ' + title + ' image'}
                  onClick={() => patch({ image: undefined })}
                >
                  <Icon as={X} />
                </Button>
              )}
              <Button className="sheetPicker" disabled={busy} onClick={onSheet}>
                <Icon as={LayoutGrid} />
                From sheet
              </Button>
            </div>
          )}
          {mode !== 'image' && (
            <>
              <textarea
                rows={2}
                id={'prompt-' + kind}
                aria-label={title + ' prompt'}
                maxLength={160}
                value={text}
                placeholder={adapters[kind].example}
                onChange={(e) => patch({ text: e.target.value })}
              />
              <div className="choices">
                {adapters[kind].choices.map((choice) => (
                  <Button
                    key={choice}
                    aria-pressed={text === choice}
                    onClick={() => patch({ text: text === choice ? '' : choice })}
                  >
                    {choice}
                  </Button>
                ))}
              </div>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="adapterFoot">
            <Button
              className="browseAssets"
              aria-label={'Browse ' + title + ' assets'}
              onClick={onBrowse}
              disabled={busy}
            >
              <Icon as={Library} />
              Browse
            </Button>
            <Button className="savePreset" onClick={onSave} disabled={!enabled || !!problem || busy}>
              <Icon as={BookmarkPlus} />
              Save asset
            </Button>
            <Button className="toggleAdapter" onClick={() => patch({ enabled: !enabled })}>
              {enabled ? 'Bypass' : 'Connect'}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
