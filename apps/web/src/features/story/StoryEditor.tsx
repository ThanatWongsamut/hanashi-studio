import type { RefObject } from 'react';
import {
  ChevronDown,
  Dices,
  Feather,
  Languages,
  PenLine,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { lengthSchema, levelSchema } from '@hanashi/contracts';
import { Button } from '../../components/ui/button.tsx';
import { Icon } from '../../components/Modal.tsx';
import { report, runJob, showScript } from '../../lib/feedback.ts';
import { shuffle, updateSettings, useSettings } from './settings.ts';
import { useAccount } from './Connection.tsx';
import { usePortrait } from '../character/portrait.ts';

export function StoryEditor({
  preview,
  onConnect,
}: {
  preview: RefObject<HTMLCanvasElement | null>;
  onConnect: () => void;
}) {
  const values = useSettings();
  const { name, level, length, mode, model, story, twist } = values;
  const ready = usePortrait((s) => !!s.portrait);
  const account = useAccount();
  const brief = mode === 'brief';
  function change(data: Parameters<typeof updateSettings>[0]) {
    report('');
    updateSettings(data);
  }
  async function generate() {
    report('');
    if (!name.trim()) {
      report('Give your character a name.');
      document.getElementById('name')?.focus();
      return;
    }
    if (brief && !story.trim()) {
      report('Add a story idea or choose Surprise me.');
      document.getElementById('story')?.focus();
      return;
    }
    if (account !== 'connected') {
      onConnect();
      return;
    }
    if (!ready || !preview.current) return;
    try {
      const { id } = await runJob({
        action: 'script',
        image: preview.current.toDataURL(),
        name,
        level,
        mode,
        model: model.trim(),
        seconds: lengthSchema.parse(Number(length)),
        story: brief ? story : twist,
      });
      if (!brief) shuffle();
      showScript(id);
    } catch (error) {
      report(error);
    }
  }
  return (
    <article className="panel story">
      <div className="row">
        <h2>
          <Icon as={Feather} />
          Story
        </h2>
        <Button
          variant="plain"
          id="reset"
          onClick={() => {
            shuffle();
            change({ story: '', mode: 'brief', level: 'N5', length: '60' });
          }}
        >
          <Icon as={RotateCcw} />
          Reset
        </Button>
      </div>
      <div className="switch">
        <Button id="brief" aria-pressed={brief} onClick={() => change({ mode: 'brief' })}>
          <Icon as={PenLine} />
          My idea
        </Button>
        <Button id="random" aria-pressed={!brief} onClick={() => change({ mode: 'random' })}>
          <Icon as={Dices} />
          Surprise me
        </Button>
      </div>
      <div className="idea" id="idea" hidden={!brief}>
        <textarea
          id="story"
          maxLength={1200}
          aria-label="Story brief"
          placeholder="She stopped by our favorite bakery and bought two cream buns. On the way home…"
          value={story}
          onChange={(e) => change({ story: e.target.value })}
        />
        <span id="count">{story.length} / 1200</span>
      </div>
      <div id="surprise" className="idea" hidden={brief}>
        <p>Combine the portrait with a twist</p>
        <strong id="twist">{twist}</strong>
        <Button variant="plain" id="shuffle" onClick={shuffle}>
          <Icon as={Shuffle} />
          New twist
        </Button>
      </div>
      <div className="split">
        <label>
          Japanese level
          <span className="select">
            <select
              id="level"
              value={level}
              onChange={(e) => change({ level: levelSchema.parse(e.target.value) })}
            >
              <option value="N5">N5 · Beginner</option>
              <option value="N4">N4 · Elementary</option>
            </select>
            <Icon as={ChevronDown} />
          </span>
        </label>
        <label>
          Length
          <span className="select">
            <select
              id="length"
              value={length}
              onChange={(e) => change({ length: e.target.value as typeof length })}
            >
              <option value="30">30 seconds</option>
              <option value="60">1 minute</option>
              <option value="180">3 minutes</option>
            </select>
            <Icon as={ChevronDown} />
          </span>
        </label>
      </div>
      <div className="info">
        <Icon as={Languages} />
        Japanese, kana, romaji &amp; Thai translation
      </div>
      <Button variant="primary" id="generate" disabled={!ready} onClick={generate}>
        <Icon as={Sparkles} />
        Generate script
      </Button>
    </article>
  );
}
