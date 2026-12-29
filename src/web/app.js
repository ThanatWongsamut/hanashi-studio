import { setupIcons } from './ui.js';
import { resumeScript } from './api.js';
import { createPortrait } from './character/portrait.js';
import { setupLooks } from './character/looks.js';
import { setupEditor } from './story/editor.js';
import { setupLibrary } from './story/library.js';

// Wire feature modules together here. UI state belongs to its owning feature.
setupIcons();
const portrait = createPortrait();
const resetLook = setupLooks(portrait);
portrait.start(resetLook);
const reuseLevel = setupEditor();
setupLibrary(async (image, level) => {
  await portrait.upload(image);
  reuseLevel(level);
});
resumeScript();
