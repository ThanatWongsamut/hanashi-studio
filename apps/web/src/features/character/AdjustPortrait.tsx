import { useLayoutEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { Modal, Icon } from '../../components/Modal.tsx';
import { Button } from '../../components/ui/button.tsx';
import { notify } from '../../lib/feedback.ts';
import { defaults, draw, load } from './images.ts';
import { initialCrop, setPortrait, type Portrait } from './portrait.ts';

const controls = [
  ['zoom', 'Zoom', 100, 260],
  ['brightness', 'Brightness', 60, 140],
  ['warmth', 'Warmth', -60, 60],
] as const;

export function AdjustPortrait({ original, onClose }: { original: Portrait; onClose: () => void }) {
  const [draft, set] = useState(original);
  const [loadingSample, setLoadingSample] = useState(false);
  const { base, source, adjustments } = draft;
  const target = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; a: number; b: number } | null>(null);
  const update = (values: Partial<typeof adjustments>) =>
    set((d) => ({ ...d, adjustments: { ...d.adjustments, ...values } }));
  useLayoutEffect(() => {
    if (target.current) draw(target.current, source, adjustments);
  }, [source, adjustments]);
  function originalImage(next: HTMLImageElement) {
    set({ base: next, source: next, adjustments: initialCrop(next), look: {} });
  }
  async function loadSample() {
    setLoadingSample(true);
    try {
      originalImage(await load('/yui.png'));
    } catch {
      notify('Could not load the sample portrait.');
    } finally {
      setLoadingSample(false);
    }
  }
  async function apply() {
    const reset = source === base || base !== original.base;
    const saved = await setPortrait({ ...draft, look: reset ? {} : original.look }, reset);
    onClose();
    if (!saved) notify('Preview updated for this session only.');
  }
  return (
    <Modal id="editor" aria-labelledby="adjustTitle" onDismiss={onClose}>
      <div className="row">
        <h2 id="adjustTitle">Adjust character</h2>
        <Button id="cancelEdit" aria-label="Cancel adjustments" onClick={onClose}>
          <Icon as={X} />
        </Button>
      </div>
      <canvas
        ref={target}
        id="editCanvas"
        width="1200"
        height="800"
        aria-label="Drag to reposition the portrait"
        onPointerDown={(event) => {
          drag.current = { x: event.clientX, y: event.clientY, a: adjustments.x, b: adjustments.y };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start) return;
          update({
            x: start.a + (event.clientX - start.x) / event.currentTarget.clientWidth,
            y: start.b + (event.clientY - start.y) / event.currentTarget.clientHeight,
          });
        }}
        onLostPointerCapture={() => (drag.current = null)}
      />
      <div className="row">
        <label className="fitOption">
          <input
            id="fitPhoto"
            type="checkbox"
            checked={!!adjustments.fit}
            onChange={(event) => update({ fit: event.currentTarget.checked, x: 0, y: 0, zoom: 100 })}
          />
          Fit whole image
        </label>
        <Button id="resetEdit" variant="plain" onClick={() => update({ ...defaults, fit: false })}>
          <Icon as={RotateCcw} />
          Reset
        </Button>
      </div>
      <div id="controls">
        {controls.map(([key, title, min, max]) => (
          <label key={key}>
            {title}
            <input
              type="range"
              min={min}
              max={max}
              value={adjustments[key]}
              onChange={(event) => update({ [key]: Number(event.target.value) })}
            />
            <output>
              {adjustments[key]}
              {key === 'warmth' ? '' : '%'}
            </output>
          </label>
        ))}
      </div>
      <div className="row">
        <Button variant="plain" id="base" disabled={loadingSample} onClick={() => originalImage(base)}>
          Use original
        </Button>
        <Button variant="plain" id="sample" disabled={loadingSample} onClick={loadSample}>
          {loadingSample ? 'Loading…' : 'Load sample'}
        </Button>
      </div>
      <Button variant="primary" id="apply" disabled={loadingSample} onClick={apply}>
        Apply changes
      </Button>
    </Modal>
  );
}
