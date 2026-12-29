import { $ } from '../ui.js';
// The required input and output stay wired. Only the second image is optional.
export function setupWorkflow(toggleGuide) {
  const board = $('board'),
    nodes = [...board.querySelectorAll('.node')];
  const compact = matchMedia('(max-width: 920px)');
  const point = (x, y) => {
    const rect = board.getBoundingClientRect();
    return [x - rect.left - board.clientLeft, y - rect.top - board.clientTop];
  };
  function port(id) {
    const rect = $(id).getBoundingClientRect();
    return point(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }
  function wire(id, [x, y], [u, v]) {
    const offset = Math.max(28, Math.abs(x - u) * 0.55);
    $(id).setAttribute(
      'd',
      'M' +
        x +
        ' ' +
        y +
        ' C' +
        (x + offset) +
        ' ' +
        y +
        ', ' +
        (u - offset) +
        ' ' +
        v +
        ', ' +
        u +
        ' ' +
        v
    );
  }
  let dragging = null,
    z = 1;
  function draw() {
    if (compact.matches || !$('appearance').open) return;
    wire('baseWire', port('baseOut'), port('baseIn'));
    wire('guideWire', port('refOut'), dragging || port('refIn'));
    wire('resultWire', port('editOut'), port('resultIn'));
  }
  function reset() {
    for (const node of nodes) node.style.translate = '';
    draw();
  }
  $('resetNodes').onclick = reset;
  compact.addEventListener('change', reset);
  const observer = new ResizeObserver(draw);
  observer.observe(board);
  for (const node of nodes) {
    observer.observe(node);
    const head = node.querySelector('.nodeHead');
    node.onpointerdown = () => {
      if (!compact.matches) node.style.zIndex = ++z;
    };
    head.onpointerdown = (e) => {
      if (e.button !== 0 || compact.matches) return;
      const rect = node.getBoundingClientRect();
      const [x, y] = point(rect.left, rect.top);
      const left = node.offsetLeft,
        top = node.offsetTop;
      head.setPointerCapture(e.pointerId);
      head.onpointermove = (move) => {
        const clamp = (value, limit) => Math.max(0, Math.min(limit, value));
        const dx = clamp(x + move.clientX - e.clientX, board.clientWidth - node.offsetWidth) - left;
        const dy = clamp(y + move.clientY - e.clientY, board.clientHeight - node.offsetHeight) - top;
        node.style.translate = dx + 'px ' + dy + 'px';
        draw();
      };
      head.onlostpointercapture = () => (head.onpointermove = null);
    };
  }
  const out = $('refOut');
  out.onpointerdown = (e) => {
    if (e.button !== 0) return;
    out.setPointerCapture(e.pointerId);
    out.onpointermove = (move) => {
      if (Math.hypot(move.clientX - e.clientX, move.clientY - e.clientY) < 5 && !dragging) return;
      dragging = point(move.clientX, move.clientY);
      board.classList.add('wiring');
      draw();
    };
    out.onpointerup = (up) => {
      if (!dragging) return toggleGuide();
      const [x, y] = port('refIn');
      const [u, v] = point(up.clientX, up.clientY);
      if (Math.hypot(x - u, y - v) < 25) toggleGuide(true);
      else toggleGuide(false);
    };
    out.onlostpointercapture = () => {
      out.onpointermove = null;
      dragging = null;
      board.classList.remove('wiring');
      draw();
    };
  };
  out.onclick = (e) => {
    if (!e.detail) toggleGuide();
  };
  $('refIn').onclick = $('connectGuide').onclick = () => toggleGuide();
  return draw;
}
