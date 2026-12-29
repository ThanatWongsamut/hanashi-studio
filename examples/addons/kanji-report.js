import { isEpisodeId } from '../../src/server/episode-store.js';

// Optional server action. Register it explicitly in createStudio({ extraActions }).
export function createKanjiReport(episodes) {
  return {
    message: 'Opening the saved episode…',
    prepare({ episodeId }) {
      if (!isEpisodeId(episodeId)) throw Error('Choose a saved episode.');
      return { episodeId };
    },
    async run({ progress, signal }, { episodeId }) {
      const { lines, targets } = await episodes.script(episodeId);
      signal.throwIfAborted();
      progress('Counting target kanji…');
      const counts = new Map(targets.map((kanji) => [kanji, 0]));
      for (const { display } of lines) {
        for (const character of display) {
          if (counts.has(character)) counts.set(character, counts.get(character) + 1);
        }
      }
      return { counts: Object.fromEntries(counts) };
    },
  };
}
