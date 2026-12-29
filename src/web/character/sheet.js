import { $, icon, toast } from '../ui.js';
import { job, api } from '../api.js';
import { portraitStore } from './storage.js';
import { canvas, asPNG, load, readPortrait } from './images.js';
import { saveFile, downloadSheet } from './export.js';
import {
  sections,
  views,
  sectionFor,
  core,
  planBatch,
  requestFor,
  guideFor,
  referencePrompts,
} from './references.js';

async function getSheet(base) {
  const sample = base.src === new URL('/yui.png', location.href).href;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(base.src));
  const key = 'sheet-v1-' + Array.from(new Uint8Array(bytes)).join('-');
  const slots = await portraitStore(undefined, key);
  const fresh = slots || [];
  async function fillGrid(path, offset, rows) {
    const grid = await load(path);
    const c = canvas(grid.width / 3, grid.height / rows);
    for (let i = 0; i < 3 * rows; i++) {
      c.getContext('2d').drawImage(grid, -(i % 3) * c.width, -Math.floor(i / 3) * c.height);
      fresh[offset + i] = c.toDataURL();
    }
  }
  if (sample) fresh[15] = asPNG(await load('/assets/yui-master.png'), 1280);
  if (sample && !slots) await fillGrid('/assets/yui-sheet.png', 0, 2);
  if (sample && (!slots || slots.length < 15)) await fillGrid('/assets/yui-waist.png', 12, 1);
  // Overlay per-view records on older sheets. Explicit null keeps a deleted sample empty.
  const previous = [];
  await Promise.all(
    Object.keys(views).map(async (i) => {
      const item = await portraitStore(undefined, key + ':' + i);
      if (item) {
        fresh[i] = item.src;
        previous[i] = !!item.previous;
      }
    })
  );
  return { key, slots: fresh, previous };
}

export function setupSheet({ getBase, attach, getGuide, setMaster }) {
  let sheet,
    base,
    active = 15,
    proposal = null,
    ready = false,
    busy = false;
  const status = (msg) => ($('refStatus').textContent = msg);
  const report = (msg) => ($('batchStatus').textContent = msg);
  const name = () => $('sheetName').textContent;
  const plan = () => planBatch(sheet.slots, $('batchMode').value === 'all');
  function controls() {
    const remaining = planBatch(sheet.slots).length;
    $('countRefs').textContent = core.length - remaining + ' / ' + core.length + ' ready';
    $('refMeter').value = core.length - remaining;
    const all = $('batchMode').value === 'all';
    const count = plan().length;
    $('generateRefs').disabled = !ready || !count;
    $('generateRefs').textContent = !count
      ? 'Complete'
      : (all && remaining < core.length ? 'Regenerate ' : 'Generate ') + count;
    $('makeRef').hidden = sectionFor(active).guide;
    $('makeRef').disabled = !ready;
    $('makeRef').textContent = sheet.slots[active] || proposal ? 'Regenerate' : 'Generate';
    $('promptRef').hidden = sectionFor(active).guide;
    $('checkRefs').hidden = ready;
    $('exportSheet').disabled = !sections.some((s) => !s.guide && s.ids.some((i) => sheet.slots[i]));
  }
  function paint() {
    const { slots } = sheet,
      group = sectionFor(active);
    $('sections').replaceChildren();
    for (const s of sections) {
      const btn = document.createElement('button');
      btn.dataset.set = s.id;
      btn.setAttribute('aria-pressed', s === group);
      btn.textContent = s.title;
      if (!s.extra) {
        const badge = document.createElement('small');
        badge.textContent = s.ids.filter((i) => slots[i]).length + '/' + s.ids.length;
        btn.append(badge);
      }
      btn.onclick = () => select(s.ids[0]);
      $('sections').append(btn);
    }
    $('slots').replaceChildren();
    $('slots').classList.toggle('bodyViews', !!group.tall);
    for (const i of group.ids) {
      const tile = document.createElement('button');
      tile.dataset.slot = i;
      tile.setAttribute('aria-pressed', active === i);
      if (slots[i]) {
        const img = new Image();
        img.src = slots[i];
        img.alt = '';
        tile.append(img);
      } else tile.innerHTML = '<span>' + icon('Plus') + '</span>';
      tile.append(views[i][0]);
      tile.onclick = () => select(i);
      $('slots').append(tile);
    }
    $('sheetTip').textContent = group.tip;
    $('slotName').textContent = views[active][0];
    const src = proposal || slots[active];
    $('slotPhoto').hidden = !src;
    if (src) $('slotPhoto').src = src;
    else $('slotPhoto').removeAttribute('src');
    $('noPhoto').hidden = !!src;
    $('addRef').innerHTML = icon('Upload') + (slots[active] ? 'Replace' : 'Upload');
    $('saveRef').hidden = $('removeRef').hidden = !src;
    $('undoRef').hidden = !!proposal || !sheet.previous[active];
    $('removeRef').textContent = proposal ? 'Discard' : 'Remove';
    $('useRef').disabled = !src;
    $('useRef').innerHTML = proposal
      ? 'Save this view'
      : (active === 15 ? 'Use as look base' : 'Use in look') + icon('ArrowRight');
    controls();
  }
  function select(i) {
    active = i;
    proposal = null;
    status('');
    paint();
  }
  async function save(i, src) {
    const previous = sheet.slots[i] || null;
    await portraitStore({ src, previous }, sheet.key + ':' + i);
    sheet.slots[i] = src;
    sheet.previous[i] = !!previous;
    if (i === 15) setMaster(null);
    if (getGuide()?.index === i) attach(null);
    proposal = null;
  }
  function action(fn) {
    return async () => {
      if (busy) return;
      busy = true;
      $('sheet').inert = true;
      $('sheet').oncancel = (e) => e.preventDefault();
      try {
        await fn();
      } catch (e) {
        status(e.message);
      } finally {
        $('sheet').inert = false;
        $('sheet').oncancel = null;
        busy = false;
      }
    };
  }
  async function check() {
    ready = false;
    controls();
    report('Checking MiniMax H3…');
    $('checkRefs').disabled = true;
    const { state } = await api('renderer').catch(() => ({ state: 'offline' }));
    ready = state === 'ready';
    $('checkRefs').disabled = false;
    controls();
    report(
      {
        ready: 'H3 connected · Each view starts from the original portrait.',
        missing: 'Add workflows/h3-studio-api.json to generate. Upload or save prompts anytime.',
        invalid: 'Check the single-image H3 graph in docs/guide.md.',
        offline: 'Start ComfyUI on the GPU machine, then check again.',
      }[state]
    );
  }
  async function open(i = 15) {
    if (!getBase() || $('sheet').open) return;
    try {
      const original = getBase();
      const data = await getSheet(original);
      if (original !== getBase() || $('sheet').open) return;
      base = original;
      sheet = data;
      $('sheetBase').src = base.src;
      $('sheetName').textContent = $('name').value.trim() || 'Character';
      $('batchMode').value = 'missing';
      ready = false;
      select(i);
      $('sheet').showModal();
      $('sheet').scrollTop = 0;
      await check();
    } catch (e) {
      if ($('appearance').open) $('editError').textContent = e.message;
      else toast(e.message);
    }
  }
  $('openSheet').onclick = () => open();
  $('chooseGuide').onclick = () => {
    const index =
      getGuide()?.index ??
      { clothing: 9, hairstyle: 10, background: 11 }[$('lookFields label.selected')?.htmlFor] ??
      { waist: 12, full: 6, chest: 0 }[$('framing').value] ??
      9;
    open(index);
  };
  $('closeSheet').onclick = () => $('sheet').close();
  $('checkRefs').onclick = check;
  $('batchMode').onchange = () => {
    controls();
    if (ready)
      report(
        $('batchMode').value === 'all'
          ? 'Replaces all 32 views, including uploads. Each slot keeps one previous image.'
          : 'Only empty views will be generated. Keep this tab open.'
      );
  };
  $('addRef').onclick = () => $('refFile').click();
  $('refFile').onchange = action(async () => {
    const file = $('refFile').files[0];
    $('refFile').value = '';
    if (!file) return;
    await save(active, asPNG(await readPortrait(file), 1280));
    paint();
    status('Saved in this browser.');
  });
  $('saveRef').onclick = () =>
    saveFile(proposal || sheet.slots[active], name() + '-' + views[active][0] + '.png');
  $('removeRef').onclick = action(async () => {
    if (proposal) return select(active);
    await save(active, null);
    paint();
    status('Removed from this sheet.');
  });
  $('undoRef').onclick = action(async () => {
    const item = await portraitStore(undefined, sheet.key + ':' + active);
    if (item?.previous) {
      await save(active, item.previous);
      paint();
      status('Previous view restored.');
    }
  });
  $('useRef').onclick = action(async () => {
    if (proposal) {
      await save(active, proposal);
      paint();
      status('Saved in this browser.');
      return;
    }
    const src = sheet.slots[active];
    const guide = active === 15 ? null : guideFor(active, src);
    if (!guide) setMaster(await load(src));
    else attach(guide);
    $('sheet').close();
    if (!$('appearance').open)
      document.querySelector('[data-look="' + (guide?.field || 'framing') + '"]').click();
  });
  $('promptRef').onclick = async () => {
    const text = requestFor(active);
    try {
      await navigator.clipboard.writeText(text);
      status('Copied. Pair with the original portrait.');
    } catch {
      status(text);
    }
  };
  $('exportPrompts').onclick = () =>
    saveFile(
      new Blob([JSON.stringify(referencePrompts(), null, 2) + '\n'], { type: 'application/json' }),
      name() + '-' + core.length + '-prompts.json'
    );
  async function generate(i, image, label) {
    const result = await job({ action: 'edit', change: requestFor(i), image, vary: true }, label);
    return asPNG(await load(result.preview), 1280);
  }
  $('makeRef').onclick = action(async () => {
    proposal = await generate(active, asPNG(base), views[active][0]);
    paint();
    status('Compare with the original before saving.');
  });
  $('generateRefs').onclick = action(async () => {
    const queue = plan(),
      image = asPNG(base);
    let done = 0;
    try {
      for (const i of queue) {
        select(i);
        const label = done + 1 + ' of ' + queue.length + ' · ' + views[i][0];
        const src = await generate(i, image, label);
        await save(i, src);
        done++;
      }
      report(done + ' saved. Review each view and regenerate any mismatches.');
    } catch (e) {
      report('Stopped at ' + views[active][0] + '. ' + done + ' saved. ' + e.message);
    } finally {
      $('batchMode').value = 'missing';
      paint();
    }
  });
  $('exportSheet').onclick = action(() => downloadSheet(name(), base, sheet.slots));
}
