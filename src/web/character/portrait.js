import { $, toast, error } from '../ui.js';
import { load, defaults, draw, readPortrait } from './images.js';
import { portraitStore } from './storage.js';

export function createPortrait() {
  let baseImage,
    source,
    appliedLook = {},
    adjustments = { ...defaults },
    pending,
    editing,
    workingBase;
  let resetLook;
  async function keepPortrait() {
    try {
      await portraitStore({
        base: baseImage.src,
        source: source === baseImage ? null : source.src,
        adjustments,
        look: appliedLook,
      });
      return true;
    } catch {
      return false;
    }
  }
  $('generate').disabled = true;
  async function init() {
    const saved = await portraitStore().catch(() => null);
    baseImage = await load(saved?.base || '/yui.png');
    source = saved?.source ? await load(saved.source) : baseImage;
    appliedLook = saved?.look || {};
    adjustments = saved?.adjustments || { ...defaults };
    draw($('preview'), source, adjustments);
    $('generate').disabled = false;
  }

  async function upload(file) {
    if (!file) return;
    try {
      baseImage = source = await readPortrait(file);
      resetLook();
      appliedLook = {};

      adjustments = { ...defaults, fit: source.width < source.height };
      draw($('preview'), source, adjustments);
      $('generate').disabled = false;
      error('');
      toast((await keepPortrait()) ? 'Reference updated' : 'Reference updated for this session only.');
    } catch (e) {
      toast(e.message);
    }
  }
  $('upload').onclick = () => $('file').click();
  $('file').onchange = () => {
    upload($('file').files[0]);
    $('file').value = '';
  };
  $('drop').ondragover = (e) => {
    e.preventDefault();
    $('drop').classList.add('drag');
  };
  $('drop').ondragleave = () => $('drop').classList.remove('drag');
  $('drop').ondrop = (e) => {
    e.preventDefault();
    $('drop').classList.remove('drag');
    upload(e.dataTransfer.files[0]);
  };
  $('expand').onclick = () => {
    $('full').src = $('preview').toDataURL();
    $('large').showModal();
  };
  $('closeLarge').onclick = () => $('large').close();
  function redraw() {
    draw($('editCanvas'), editing, pending);
  }
  $('fitPhoto').onchange = () => {
    pending = { ...pending, fit: $('fitPhoto').checked, x: 0, y: 0, zoom: 100 };
    sliders();
  };
  function sliders() {
    $('fitPhoto').checked = !!pending.fit;
    const dom = $('controls');
    dom.replaceChildren();
    for (const [k, name, min, max] of [
      ['zoom', 'Zoom', 100, 260],
      ['brightness', 'Brightness', 60, 140],
      ['warmth', 'Warmth', -60, 60],
    ]) {
      const label = document.createElement('label'),
        range = document.createElement('input'),
        out = document.createElement('output');
      range.type = 'range';
      range.min = min;
      range.max = max;
      range.value = pending[k];
      range.oninput = () => {
        pending[k] = +range.value;
        out.textContent = range.value + (k === 'warmth' ? '' : '%');
        redraw();
      };
      label.append(name, range, out);
      dom.append(label);
      range.oninput();
    }
  }
  let drag;
  $('editCanvas').onpointerdown = (e) => {
    drag = { x: e.clientX, y: e.clientY, a: pending.x, b: pending.y };
    e.target.setPointerCapture(e.pointerId);
  };
  $('editCanvas').onpointermove = (e) => {
    if (!drag) return;
    pending.x = drag.a + (e.clientX - drag.x) / e.target.clientWidth;
    pending.y = drag.b + (e.clientY - drag.y) / e.target.clientHeight;
    redraw();
  };
  $('editCanvas').onlostpointercapture = () => (drag = null);
  $('adjust').onclick = () => {
    if (!source) return;
    pending = { ...adjustments };
    workingBase = baseImage;
    editing = source;
    $('editor').showModal();
    sliders();
  };
  $('resetEdit').onclick = () => {
    pending = { ...defaults };
    sliders();
  };
  $('sample').onclick = async () => {
    workingBase = await load('/yui.png');
    $('base').click();
  };
  $('base').onclick = () => {
    editing = workingBase;
    pending = { ...defaults, fit: workingBase.width < workingBase.height };
    sliders();
  };
  $('cancelEdit').onclick = () => $('editor').close();
  $('apply').onclick = async () => {
    if (editing === workingBase) {
      appliedLook = {};
    }
    if (editing === workingBase || workingBase !== baseImage) {
      resetLook();
    }
    baseImage = workingBase;
    source = editing;
    adjustments = { ...pending };
    draw($('preview'), source, adjustments);
    if (!(await keepPortrait())) toast('Preview updated for this session only.');
    $('editor').close();
  };
  $('downloadLook').onclick = () => {
    if (!source) return;
    const link = document.createElement('a');
    link.href = $('preview').toDataURL();
    link.download = ($('name').value.trim() || 'Character') + '-episode.png';
    link.click();
  };

  return {
    start(onReset) {
      resetLook = onReset;
      init().catch((e) => error(e.message));
    },
    upload,
    get base() {
      return baseImage;
    },
    get current() {
      return source;
    },
    get adjustments() {
      return adjustments;
    },
    get look() {
      return appliedLook;
    },
    async applyLook(image, crop, values) {
      source = image;
      adjustments = crop;
      appliedLook = values;
      draw($('preview'), source, adjustments);
      return keepPortrait();
    },
  };
}
