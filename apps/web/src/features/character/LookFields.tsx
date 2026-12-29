import { useLayoutEffect, useState } from 'react';
import { Copy, RotateCcw } from 'lucide-react';
import {
  fields,
  performanceGroups,
  sections,
  sectionFor,
  styling,
  views,
  type Guide,
  type Look,
  type LookKey,
} from '@hanashi/domain';
import { Icon } from '../../components/Modal.tsx';
import { Button } from '../../components/ui/button.tsx';

const detailFields = {
  accessories: ['Accessories', 'Small gold earrings'],
  makeup: ['Makeup', 'Natural finish'],
  season: ['Season', 'Early spring'],
  lighting: ['Lighting', 'Soft window light'],
};
const appearanceKeys = Object.keys(fields) as (keyof typeof fields)[];
const performanceKeys = Object.keys(performanceGroups) as (keyof typeof performanceGroups)[];
interface Props {
  values: Look;
  guide?: Guide;
  selected: string;
  highlight: (key: string) => void;
  update: (key: LookKey, value: string) => void;
  clear: () => void;
  prompt: string;
  onError: (error: string) => void;
}
export function LookFields({
  values,
  guide,
  selected,
  highlight,
  update,
  clear,
  prompt,
  onError,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [performance, showPerformance] = useState(() => performanceKeys.some((key) => !!values[key]));
  const [stylingOpen, showStyling] = useState(() => styling.some((key) => !!values[key]));
  useLayoutEffect(() => {
    if (matchMedia('(min-width:921px)').matches)
      document.getElementById(selected)?.focus({ preventScroll: true });
  }, []);
  async function copy() {
    const text =
      'Preserve the facial features, identity and age of the woman in <Picture 1>. Photorealistic. ' +
      prompt;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onError(text);
    }
  }
  function field(key: LookKey) {
    return {
      id: key,
      value: values[key] ?? '',
      onFocus: () => highlight(key),
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        update(key, e.target.value),
    };
  }
  return (
    <>
      <label htmlFor="framing">Framing</label>
      <select {...field('framing')}>
        <option value="">Keep original</option>
        <option value="chest">Chest-up · Close conversation</option>
        <option value="waist">Waist-up · Upper body</option>
        <option value="full">Full body · Head to toe</option>
      </select>
      <details
        id="performance"
        open={performance}
        onToggle={(e) => showPerformance(e.currentTarget.open)}
      >
        <summary>Angle, expression &amp; pose</summary>
        {performanceKeys.map((key) => {
          const group = performanceGroups[key];
          const controlled = !!guide && sectionFor(guide.index).id === group;
          return (
            <label key={key}>
              {{ angle: 'Face angle', expression: 'Expression', pose: 'Pose' }[key]}
              <select
                {...field(key)}
                disabled={controlled}
                title={controlled ? 'Controlled by the selected photo' : ''}
              >
                <option value="">Keep original</option>
                {sections
                  .find((section) => section.id === group)
                  ?.ids.filter((index) => index !== 15)
                  .map((i) => (
                    <option value={i} key={i}>
                      {views[i][0]}
                    </option>
                  ))}
              </select>
            </label>
          );
        })}
      </details>
      <div id="lookFields">
        {appearanceKeys.map((key) => {
          const [label, ...choices] = fields[key];
          return (
            <div key={key}>
              <label htmlFor={key} className={key === selected ? 'selected' : ''}>
                {label}
                <input
                  {...field(key)}
                  maxLength={110}
                  placeholder="Keep original or describe a change"
                />
              </label>
              <div className="choices">
                {choices.map((choice) => (
                  <Button
                    key={choice}
                    data-choice={key}
                    aria-pressed={values[key] === choice}
                    onClick={() => update(key, values[key] === choice ? '' : choice)}
                  >
                    {choice}
                  </Button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <details id="styling" open={stylingOpen} onToggle={(e) => showStyling(e.currentTarget.open)}>
        <summary>Accessories, makeup &amp; scene</summary>
        {styling.map((key) => (
          <label key={key}>
            {detailFields[key][0]}
            <input {...field(key)} maxLength={75} placeholder={detailFields[key][1]} />
          </label>
        ))}
      </details>
      <label>
        Other details
        <input {...field('details')} maxLength={100} placeholder="Soft evening light, gold earrings…" />
      </label>
      <div className="row">
        <Button variant="plain" id="clearLook" onClick={clear}>
          <Icon as={RotateCcw} />
          Clear
        </Button>
        <Button variant="plain" id="copyLook" onClick={copy} disabled={!prompt}>
          {copied ? (
            'Copied'
          ) : (
            <>
              <Icon as={Copy} />
              Copy prompt
            </>
          )}
        </Button>
      </div>
    </>
  );
}
