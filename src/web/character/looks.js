import { $, icon, toast } from '../ui.js';
import { api, job } from '../api.js';
import { asPNG, defaults, draw, load, readPortrait } from './images.js';
import { sections, views, sectionFor } from './references.js';
import { setupSheet } from './sheet.js';
import { setupWorkflow } from './workflow.js';
import { lookInstructions, fields, lookKeys, performanceGroups, styling } from './look-prompt.js';

export function setupLooks(portrait) {
  // Create one reference edit from all requested changes. The original is never replaced by a render.
  let lookDraft = null,
    candidate = null,
    canRender = false;
  let selectedGuide = null,
    guide = null,
    rendererCheck = 0;
  const drawWorkflow = setupWorkflow(toggleGuide);
  function toggleGuide(enabled = !guide) {
    if (!selectedGuide) {
      if (enabled) $('chooseGuide').click();
      return;
    }
    guide = enabled ? selectedGuide : null;
    syncGuide();
  }
  function syncGuide() {
    $('board').classList.toggle('linked', !!guide);
    for (const [key, id] of Object.entries(performanceGroups)) {
      $(key).disabled = !!guide && sectionFor(guide.index).id === id;
      $(key).title = $(key).disabled ? 'Controlled by the selected photo' : '';
    }
    $('guideHint').textContent = guide
      ? 'Picture 2 · Connected'
      : selectedGuide
      ? 'Bypassed · Base only'
      : 'Optional · Choose a photo';
    $('connectGuide').hidden = !selectedGuide;
    $('connectGuide').textContent = guide ? 'Bypass' : 'Connect';
    for (const port of ['refOut', 'refIn']) $(port).setAttribute('aria-pressed', !!guide);
    if ($('appearance').open) {
      newInput();
      checkRenderer();
    }
  }
  function attach(next) {
    guide = selectedGuide = next;
    if (next?.framing) {
      $('framing').value = next.framing;
      if (!$('appearance').open) lookDraft = { ...(lookDraft || portrait.look), framing: next.framing };
    }
    $('guideThumb').hidden = $('clearGuide').hidden = !next;
    if (next) $('guideThumb').src = next.src;
    else $('guideThumb').removeAttribute('src');
    $('chooseGuide').innerHTML =
      icon('ImagePlus') + (next ? 'Reference · ' + next.label : 'Add reference');
    syncGuide();
  }
  let master = null;
  function setMaster(img) {
    master = img;
    $('baseCaption').textContent = img ? 'Picture 1 · Neutral master' : 'Picture 1 · Original';
    $('resetMaster').hidden = !img;
    $('baseThumb').src = (img || portrait.base).src;
    if ($('appearance').open) newInput();
  }
  $('resetMaster').onclick = () => setMaster(null);
  setupSheet({ setMaster, getBase: () => portrait.base, attach, getGuide: () => selectedGuide });
  $('clearGuide').onclick = () => attach(null);
  for (const [key, id] of Object.entries(performanceGroups)) {
    $(key).add(new Option('Keep original', ''));
    for (const i of sections.find((s) => s.id === id).ids.filter((i) => i !== 15))
      $(key).add(new Option(views[i][0], String(i)));
    $(key).onchange = newInput;
  }
  for (const key of styling) $(key).oninput = newInput;
  function values() {
    return Object.fromEntries(lookKeys.map((key) => [key, $(key).value.trim()]));
  }

  function instructions() {
    return lookInstructions(values(), guide);
  }
  function candidateCrop() {
    return { ...portrait.adjustments, fit: true, zoom: 100, x: 0, y: 0 };
  }
  function showLook(original = false) {
    $('useLook').disabled = original;
    $('compare').setAttribute('aria-pressed', original);
    $('compare').textContent = original ? 'Back to preview' : 'Show original';
    $('previewLabel').textContent = original
      ? 'Original'
      : candidate
      ? 'New preview'
      : 'Current portrait';
    draw(
      $('lookCanvas'),
      original ? portrait.base : candidate || portrait.current,
      original ? { ...defaults, fit: true } : candidate ? candidateCrop() : { ...portrait.adjustments }
    );
  }
  function syncLook() {
    const canEdit = !!instructions();
    $('render').disabled = !canRender || !canEdit;
    $('copyLook').disabled = !canEdit;
    $('render').hidden = !!candidate;
    $('useLook').hidden = !candidate;
    document.querySelectorAll('[data-choice]').forEach((el) => {
      el.setAttribute('aria-pressed', $(el.dataset.choice).value === el.textContent);
    });
  }
  function newInput() {
    lookDraft = values();
    candidate = null;
    $('editError').textContent = '';
    showLook();
    syncLook();
  }
  for (const [key, [label, ...options]] of Object.entries(fields)) {
    const group = document.createElement('div');
    const title = document.createElement('label');
    title.htmlFor = key;
    title.textContent = label;
    const input = document.createElement('input');
    input.id = key;
    input.maxLength = 110;
    input.placeholder = 'Keep original or describe a change';
    input.oninput = newInput;
    title.append(input);
    const choices = document.createElement('div');
    choices.className = 'choices';
    for (const choice of options) {
      const button = document.createElement('button');
      button.dataset.choice = key;
      button.textContent = choice;
      button.onclick = () => {
        input.value = input.value === choice ? '' : choice;
        newInput();
      };
      choices.append(button);
    }
    group.append(title, choices);
    $('lookFields').append(group);
  }
  $('framing').onchange = () => {
    newInput();
    highlightField('framing');
  };
  $('details').oninput = newInput;
  $('compare').onclick = () => showLook($('compare').getAttribute('aria-pressed') !== 'true');
  $('clearLook').onclick = () => {
    for (const k of lookKeys) $(k).value = '';
    attach(null);
  };
  async function checkRenderer() {
    const version = ++rendererCheck;
    canRender = false;
    $('h3Help').textContent = 'Checking MiniMax H3…';
    $('recheck').disabled = true;
    syncLook();
    try {
      const { state } = await api(guide ? 'renderer?guide=1' : 'renderer');
      if (version !== rendererCheck) return;
      canRender = state === 'ready';
      $('h3Help').textContent = {
        ready: guide
          ? 'Render sends the selected base portrait and this reference to ComfyUI.'
          : 'MiniMax H3 connected. Render sends the selected base portrait and your changes to ComfyUI.',
        missing: guide
          ? 'Add the two-picture H3 workflow to render with a guide. You can also copy the prompt and import the result.'
          : 'MiniMax H3 needs a workflow. You can still copy the prompt and import an edited image.',
        invalid: guide
          ? 'Check the two-picture graph and the HANASHI_BASE and HANASHI_GUIDE titles.'
          : 'The H3 workflow needs a single reference image, a prompt and a Save Image output.',
        offline: 'ComfyUI is unreachable. Start it on your GPU computer and check the connection.',
      }[state];
    } catch {
      if (version !== rendererCheck) return;
      $('h3Help').textContent = 'Could not reach the studio. Check the local server.';
    }
    $('recheck').disabled = false;
    syncLook();
  }
  $('recheck').onclick = checkRenderer;
  document.querySelectorAll('[data-look]').forEach(
    (btn) =>
      (btn.onclick = () => {
        if (!portrait.current) return;
        for (const key of lookKeys) $(key).value = (lookDraft || portrait.look)[key] || '';
        $('setup').open = false;
        candidate = null;
        $('editError').textContent = '';
        showLook();
        checkRenderer();
        $('baseThumb').src = (master || portrait.base).src;
        $('performance').open = Object.keys(performanceGroups).some((k) => $(k).value);
        $('styling').open = styling.some((k) => $(k).value);
        $('appearance').showModal();
        drawWorkflow();
        $('appearance').scrollTop = 0;
        const input = $(btn.dataset.look);
        if (matchMedia('(min-width: 921px)').matches) input.focus({ preventScroll: true });
        highlightField(input.id);
      })
  );
  function highlightField(id) {
    $('lookFields')
      .querySelectorAll('label')
      .forEach((el) => el.classList.toggle('selected', el.htmlFor === id));
  }
  $('editNode').onfocusin = (e) => {
    if (e.target.matches('input,select')) highlightField(e.target.id);
  };
  $('closeLook').onclick = () => $('appearance').close();
  $('copyLook').onclick = async () => {
    const msg =
      'Preserve the facial features, identity and age of the woman in <Picture 1>. Photorealistic. ' +
      instructions();
    try {
      await navigator.clipboard.writeText(msg);
      $('copyLook').textContent = 'Copied';
      setTimeout(() => ($('copyLook').innerHTML = icon('Copy') + 'Copy prompt'), 1800);
    } catch {
      $('editError').textContent = msg;
    }
  };
  $('importLook').onclick = () => $('lookFile').click();
  $('lookFile').onchange = async () => {
    const file = $('lookFile').files[0];
    $('lookFile').value = '';
    if (!file) return;
    try {
      candidate = await readPortrait(file);
      $('editError').textContent = '';
      showLook();
      syncLook();
      $('previewNode').scrollIntoView({ block: 'nearest' });
    } catch (e) {
      $('editError').textContent = e.message;
    }
  };
  $('render').onclick = async () => {
    try {
      $('editError').textContent = '';
      const result = await job({
        action: 'edit',
        change: instructions(),
        image: asPNG(master || portrait.base),
        guide: guide?.src,
      });
      candidate = await load(result.preview);
      showLook();
      syncLook();
      $('previewNode').scrollIntoView({ block: 'nearest' });
    } catch (e) {
      $('editError').textContent = e.message;
    }
  };
  $('useLook').onclick = async () => {
    if (!candidate) return;

    const saved = await portrait.applyLook(candidate, candidateCrop(), values());
    lookDraft = null;
    candidate = null;
    $('appearance').close();
    toast(saved ? 'Character look updated' : 'Preview updated for this session only.');
  };
  return function resetLook() {
    setMaster(null);
    attach(null);
    lookDraft = null;
    candidate = null;
  };
}
