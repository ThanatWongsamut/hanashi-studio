import { ArrowLeft, ChevronRight, Copy, Download, Image } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { summarySchema, savedEpisodeSchema } from '@hanashi/contracts';
import { api } from '../../lib/api.ts';
import { notify, report } from '../../lib/feedback.ts';
import { Button } from '../../components/ui/button.tsx';
import { Icon } from '../../components/Modal.tsx';
import { uploadPortrait } from '../character/portrait.ts';
import { shuffle, updateSettings } from './settings.ts';

function Loading({ error }: { error: Error | null }) {
  return (
    <p role="status" className="py-5 text-muted-foreground">
      {error?.message ?? 'Loading scripts…'}
    </p>
  );
}

export function Library() {
  const { data, error } = useQuery({
    queryKey: ['scripts'],
    queryFn: () => api('scripts', summarySchema.array()),
  });
  return (
    <section id="library">
      {!data ? (
        <Loading error={error} />
      ) : data.length === 0 ? (
        <div className="empty paper">
          <h2>No scripts yet</h2>
          <p>Your first conversation will appear here automatically.</p>
          <Button asChild variant="primary">
            <a href="#studio">Create an episode</a>
          </Button>
        </div>
      ) : (
        data.map((item) => (
          <a key={item.id} className="scriptItem" href={'#scripts/' + item.id}>
            <img src={'/api/scripts/' + item.id + '/image'} alt="" loading="lazy" />
            <div>
              <p lang="ja">{item.title}</p>
              <small>
                {item.name} · {item.level} · {new Date(item.created).toLocaleString()}
              </small>
            </div>
            <Icon as={ChevronRight} />
          </a>
        ))
      )}
    </section>
  );
}

export function Reader({ id }: { id: string }) {
  const { data, error } = useQuery({
    queryKey: ['scripts', id],
    queryFn: () => api('scripts/' + id, savedEpisodeSchema),
  });
  if (!data) return <Loading error={error} />;
  const url = '/api/scripts/' + id;
  const { lines, targets, level } = data;
  async function reuse() {
    try {
      const response = await fetch(url + '/image');
      if (!response.ok) throw Error('Cannot open the saved portrait.');
      await uploadPortrait(await response.blob());
      updateSettings({ level, story: '' });
      shuffle();
      location.hash = 'studio';
    } catch (e) {
      report(e);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(lines.map((line) => line.display).join('\n'));
      notify('Japanese copied');
    } catch {
      report('Allow clipboard access to copy Japanese.');
    }
  }
  return (
    <section id="reader" className="paper">
      <div className="actions">
        <img src={url + '/image'} alt="Episode portrait" />
        <strong>
          {level} · {targets.join('  ')}
        </strong>
        <a className="plain" href="#scripts">
          <Icon as={ArrowLeft} />
          All scripts
        </a>
        <Button variant="small" onClick={reuse}>
          <Icon as={Image} />
          Use portrait
        </Button>
        <Button variant="small" onClick={copy}>
          <Icon as={Copy} />
          Copy Japanese
        </Button>
        <Button asChild variant="small">
          <a className="download" download={id + '.json'} href={url}>
            <Icon as={Download} />
            Save JSON
          </a>
        </Button>
      </div>
      {lines.map((line, index) => (
        <div className="line" key={line.id}>
          <small>{String(index + 1).padStart(2, '0')}</small>
          <div>
            <p className="jp" lang="ja">
              {line.display}
            </p>
            <p lang="ja">{line.reading}</p>
            <p>{line.romaji}</p>
            <p className="th" lang="th">
              {line.thai}
            </p>
          </div>
        </div>
      ))}
    </section>
  );
}
