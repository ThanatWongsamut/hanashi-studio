import { useEffect, useRef, useState } from 'react';
import { BookOpen, Info, PanelsTopLeft } from 'lucide-react';
import { Logo, Landscape } from './components/Brand.tsx';
import { Icon } from './components/Modal.tsx';
import { Feedback } from './components/Feedback.tsx';
import { client } from './lib/api.ts';
import { useFeedback, report } from './lib/feedback.ts';
import { Connection } from './features/story/Connection.tsx';
import { StoryEditor } from './features/story/StoryEditor.tsx';
import { Library, Reader } from './features/story/Library.tsx';
import { CharacterPanel } from './features/character/CharacterPanel.tsx';

export function App() {
  const [hash, setHash] = useState(location.hash);
  const [settings, setSettings] = useState(false);
  const error = useFeedback((s) => s.error);
  const preview = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const changed = () => {
      setHash(location.hash);
      report('');
      scrollTo(0, 0);
    };
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  const id = hash.match(/^#scripts\/(ep-\d{13}-[0-9a-f]{8})$/)?.[1];
  const library = hash === '#scripts';
  const studio = !library && !id;
  function connect() {
    setSettings(true);
    void client.invalidateQueries({ queryKey: ['account'] });
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          <a className="brand" href="#studio">
            <Logo />
            Hanashi
          </a>
          <nav>
            <a id="studioLink" href="#studio" className={studio ? 'active' : ''}>
              <Icon as={PanelsTopLeft} />
              Studio
            </a>
            <a id="libraryLink" href="#scripts" className={!studio ? 'active' : ''}>
              <Icon as={BookOpen} />
              Scripts
            </a>
          </nav>
          <Connection open={settings} onOpen={connect} onClose={() => setSettings(false)} />
        </div>
      </header>
      <main className="wrap">
        <div className="heading">
          <div>
            <h1 id="pageTitle">{id ? 'Episode script' : library ? 'Scripts' : 'New episode'}</h1>
            <p id="subtitle">
              {id
                ? 'Saved automatically in Scripts.'
                : library
                  ? 'Your saved Japanese conversations.'
                  : 'Create a Japanese conversation for one listener.'}
            </p>
          </div>
          <Landscape />
        </div>
        {studio && (
          <>
            <section id="studio" className="grid">
              <CharacterPanel preview={preview} />
              <StoryEditor preview={preview} onConnect={connect} />
            </section>
            <p id="disclosure">
              <Icon as={Info} />
              Generating sends the preview and writing context to Codex.
            </p>
          </>
        )}
        <p role="alert" id="error">
          {error}
        </p>
        {library && <Library />}
        {id && <Reader id={id} />}
      </main>
      <Feedback />
    </>
  );
}
