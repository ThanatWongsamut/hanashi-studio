import { lazy, Suspense, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
  ScanFace,
  LayoutGrid,
  Upload,
  PanelsTopLeft,
  SlidersHorizontal,
  Download,
  Maximize,
  Image,
  Shirt,
  Scissors,
  X,
} from 'lucide-react';
import { Button } from '../../components/ui/button.tsx';
import { Icon, Modal } from '../../components/Modal.tsx';
import { useSettings, updateSettings } from '../story/settings.ts';
import { report } from '../../lib/feedback.ts';
import { draw, imageFormats } from './images.ts';
import { saveFile } from './export.ts';
import { usePortrait, uploadPortrait } from './portrait.ts';
import { AdjustPortrait } from './AdjustPortrait.tsx';
import { ReferenceSheet } from './ReferenceSheet.tsx';

const LookEditor = lazy(() => import('./LookEditor.tsx'));
const shortcuts = [
  ['background', 'Background', Image],
  ['clothing', 'Clothing', Shirt],
  ['hairstyle', 'Hairstyle', Scissors],
] as const;

export function CharacterPanel({ preview }: { preview: RefObject<HTMLCanvasElement | null> }) {
  const portrait = usePortrait((s) => s.portrait);
  const draftIdentity = usePortrait((s) => s.draftIdentity);
  const name = useSettings((s) => s.name);
  const file = useRef<HTMLInputElement>(null);
  const [dragging, setDrag] = useState(false);
  const [adjust, setAdjust] = useState(false);
  const [full, setFull] = useState('');
  const [appearance, openLook] = useState<string | null>(null);
  const [slot, openSheet] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (portrait && preview.current) draw(preview.current, portrait.source, portrait.adjustments);
  }, [portrait, preview]);
  return (
    <article className="panel character">
      <div className="row">
        <h2>
          <Icon as={ScanFace} />
          Character
        </h2>
        <div className="sheetActions">
          <Button
            variant="small"
            id="openSheet"
            aria-label="Reference sheet"
            disabled={!portrait}
            onClick={() => openSheet(15)}
          >
            <Icon as={LayoutGrid} />
            <span>Reference sheet</span>
          </Button>
          <Button
            variant="small"
            id="upload"
            aria-label="Upload image"
            onClick={() => file.current?.click()}
          >
            <Icon as={Upload} />
            <span>Upload image</span>
          </Button>
        </div>
        <input
          type="file"
          id="file"
          ref={file}
          accept={imageFormats}
          hidden
          onChange={(event) => {
            void uploadPortrait(event.currentTarget.files?.[0]);
            event.currentTarget.value = '';
          }}
        />
      </div>
      <div
        className={'portrait' + (dragging ? ' drag' : '')}
        id="drop"
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void uploadPortrait(e.dataTransfer.files[0]);
        }}
      >
        <canvas id="preview" width={1536} height={1024} aria-label="Character preview" ref={preview} />
        <div className="overlay">
          <Button
            data-look="framing"
            id="workflowLink"
            disabled={!portrait}
            onClick={() => openLook('framing')}
          >
            <Icon as={PanelsTopLeft} />
            Workflow
          </Button>
          <Button id="adjust" disabled={!portrait} onClick={() => setAdjust(true)}>
            <Icon as={SlidersHorizontal} />
            Adjust
          </Button>
          <Button
            id="downloadLook"
            aria-label="Download episode still"
            title="Download episode still"
            disabled={!portrait}
            onClick={() =>
              preview.current &&
              saveFile(preview.current.toDataURL(), (name.trim() || 'Character') + '-episode.png')
            }
          >
            <Icon as={Download} />
          </Button>
          <Button
            id="expand"
            aria-label="Expand preview"
            disabled={!portrait}
            onClick={() => setFull(preview.current?.toDataURL() || '')}
          >
            <Icon as={Maximize} />
          </Button>
        </div>
        <span id="dropNote">Drop a new reference image</span>
      </div>
      <div className="nameLine">
        <label htmlFor="name">Character name</label>
        <input
          type="text"
          id="name"
          value={name}
          maxLength={40}
          autoComplete="off"
          onChange={(e) => {
            updateSettings({ name: e.target.value });
            report('');
          }}
        />
      </div>
      <div className="lookLinks" aria-label="Character appearance">
        {shortcuts.map(([key, label, icon]) => (
          <Button key={key} data-look={key} disabled={!portrait} onClick={() => openLook(key)}>
            <Icon as={icon} />
            {label}
          </Button>
        ))}
      </div>
      {adjust && portrait && <AdjustPortrait original={portrait} onClose={() => setAdjust(false)} />}
      {full && (
        <Modal id="large" onDismiss={() => setFull('')} aria-label="Full portrait">
          <Button id="closeLarge" aria-label="Close preview" onClick={() => setFull('')}>
            <Icon as={X} />
          </Button>
          <img alt="Full character preview" id="full" src={full} />
        </Modal>
      )}
      {portrait && appearance && (
        <Suspense fallback={<p role="status">Opening workflow…</p>}>
          <LookEditor
            portrait={portrait}
            selected={appearance}
            openSheet={openSheet}
            onClose={() => openLook(null)}
          />
        </Suspense>
      )}
      {portrait && slot !== null && (
        <ReferenceSheet
          initial={slot}
          base={appearance && draftIdentity ? draftIdentity.original : portrait.base}
          name={(appearance && draftIdentity ? draftIdentity.character : name).trim() || 'Character'}
          onClose={() => openSheet(null)}
          onUse={(field) => {
            openSheet(null);
            if (!appearance) openLook(field);
          }}
        />
      )}
    </article>
  );
}
