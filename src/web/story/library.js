import { $, toast, icon, error } from '../ui.js';
import { api } from '../api.js';

export function setupLibrary(reusePortrait) {
  function text(tag, txt, cls = '') {
    const el = document.createElement(tag);
    el.textContent = txt;
    el.className = cls;
    return el;
  }
  async function library() {
    const list = await api('scripts');
    $('library').replaceChildren();
    if (!list.length) {
      $('library').innerHTML =
        '<div class="empty paper"><h2>No scripts yet</h2><p>Your first conversation will appear here automatically.</p><a class="primary" href="#studio">Create an episode</a></div>';
    }
    for (const item of list) {
      const link = document.createElement('a'),
        body = document.createElement('div');
      link.className = 'scriptItem';
      link.href = '#scripts/' + item.id;
      const img = new Image();
      img.src = '/api/scripts/' + item.id + '/image';
      img.alt = '';
      body.append(
        text('p', item.title),
        text(
          'small',
          item.name + '   ·   ' + item.level + '   ·   ' + new Date(item.created).toLocaleString()
        )
      );
      link.append(img, body);
      link.insertAdjacentHTML('beforeend', icon('ChevronRight'));
      $('library').append(link);
    }
  }
  async function reader(id) {
    const data = await api('scripts/' + id);
    const p = $('reader');
    p.replaceChildren();
    p.className = 'paper';
    const row = document.createElement('div');
    row.className = 'actions';
    const img = new Image();
    img.src = '/api/scripts/' + id + '/image';
    img.alt = 'Episode portrait';
    const link = text('a', 'All scripts', 'plain');
    link.href = '#scripts';
    link.insertAdjacentHTML('afterbegin', icon('ArrowLeft'));
    const copy = text('button', 'Copy Japanese', 'small');
    copy.insertAdjacentHTML('afterbegin', icon('Copy'));
    copy.onclick = async () => {
      await navigator.clipboard.writeText(data.lines.map((l) => l.display).join('\n'));
      toast('Japanese copied');
    };
    const download = text('a', 'Save JSON', 'small');
    download.insertAdjacentHTML('afterbegin', icon('Download'));
    download.classList.add('download');
    download.href = '/api/scripts/' + id;
    download.download = id + '.json';
    const reuse = text('button', 'Use portrait', 'small');
    reuse.insertAdjacentHTML('afterbegin', icon('Image'));
    reuse.onclick = async () => {
      const res = await fetch(img.src);
      await reusePortrait(await res.blob(), data.level);
      location.hash = 'studio';
    };
    row.append(
      img,
      text('strong', data.level + ' · ' + data.targets.join('  ')),
      link,
      reuse,
      copy,
      download
    );
    p.append(row);
    data.lines.forEach((line, index) => {
      const el = document.createElement('div'),
        main = document.createElement('div');
      el.className = 'line';
      main.append(
        text('p', line.display, 'jp'),
        text('p', line.reading),
        text('p', line.romaji),
        text('p', line.thai, 'th')
      );
      el.append(text('small', String(index + 1).padStart(2, '0')), main);
      p.append(el);
    });
  }
  async function route() {
    error('');
    const id = location.hash.match(/^#scripts\/(ep-\d{13}-[0-9a-f]{8})$/)?.[1],
      list = location.hash === '#scripts';
    $('studio').hidden = $('disclosure').hidden = !!id || list;
    $('reader').hidden = !id;
    $('library').hidden = !list;
    $('studioLink').classList.toggle('active', !id && !list);
    $('libraryLink').classList.toggle('active', !!id || list);
    $('pageTitle').textContent = id ? 'Episode script' : list ? 'Scripts' : 'New episode';
    $('subtitle').textContent = id
      ? 'Saved automatically in Scripts.'
      : list
      ? 'Your saved Japanese conversations.'
      : 'Create a Japanese conversation for one listener.';
    scrollTo(0, 0);
    try {
      if (id) await reader(id);
      else if (list) await library();
    } catch (e) {
      error(e.message);
    }
  }
  window.onhashchange = route;
  route();
}
