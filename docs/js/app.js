import { h, stars, plural } from './ui.js';
import { store } from './store.js';
import { renderMarkdown } from './md.js';
import { plan, summarize, localDay, daysLeft, isDay } from './schedule.js';
import { encode, decode } from './progress.js';

const app = document.getElementById('app');
let idx, byId, orderInSection;
const sectionCache = new Map();

// ---------- data ----------
async function boot() {
  const r = await fetch('data/index.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('Could not load question index.');
  idx = await r.json();
  byId = new Map(idx.items.map((i) => [i.id, i]));
  if (!idx.tracks.some((t) => t.id === store.settings.track)) store.setSettings({ track: idx.tracks[0].id });
  orderInSection = new Map();
  for (const s of idx.sections) orderInSection.set(s.id, idx.items.filter((i) => i.section === s.id).map((i) => i.id));
}

function loadSection(id) {
  if (!sectionCache.has(id)) {
    sectionCache.set(id, fetch(`data/${id}.json?v=${idx.hash}`).then((r) => {
      if (!r.ok) throw new Error(`Could not load section ${id}.`);
      return r.json();
    }).catch((e) => { sectionCache.delete(id); throw e; }));
  }
  return sectionCache.get(id);
}

// Tracks are cumulative in index order; the `all` track adds everything left.
function trackIds(trackId) {
  const out = [], seen = new Set();
  const add = (id) => { if (!seen.has(id)) { seen.add(id); out.push(id); } };
  for (const t of idx.tracks) {
    if (t.all) idx.items.forEach((i) => add(i.id)); else t.items.forEach((x) => add(x.id));
    if (t.id === trackId) break;
  }
  return out;
}
const sectionTitle = (id) => idx.sections.find((s) => s.id === id).title;
const status = (id) => (store.progress[id] ? store.progress[id].r : 'unseen');

// ---------- shared pieces ----------
function bar(counts, total) {
  const seg = (k) => h('span', { class: k, style: `width:${(counts[k] / total) * 100}%`, title: `${counts[k]} ${k}` });
  return h('div', { class: 'bar', role: 'img', 'aria-label': `${counts.solid} solid, ${counts.okay} okay, ${counts.shaky} shaky, ${counts.unseen} unseen of ${total}` },
    seg('solid'), seg('okay'), seg('shaky'));
}
const legend = (c) => h('div', { class: 'legend' }, ['solid', 'okay', 'shaky', 'unseen'].map((k) => h('span', null, `${c[k]} ${k}`)));

function qRow(id, ctx) {
  const i = byId.get(id);
  return h('li', null, h('a', { href: `#/q/${id}${ctx ? '?ctx=' + ctx : ''}` },
    h('span', { class: `dot ${status(id)}`, title: status(id) }),
    h('span', { class: 'grow' }, h('span', { class: 'muted' }, `${sectionTitle(i.section)} · Q${i.n}`), h('br'), i.heading),
    h('span', { class: 'stars' }, stars(i.difficulty))));
}

// ---------- views ----------
function todayView() {
  const today = localDay();
  const ids = trackIds(store.settings.track);
  const p = plan(ids, store.progress, today, store.settings.interview);
  const counts = summarize(ids, store.progress);
  const track = idx.tracks.find((t) => t.id === store.settings.track);
  const queue = [...p.due, ...p.fresh];
  const view = h('div', null, h('h1', null, 'Today'));

  const D = daysLeft(today, store.settings.interview);
  view.append(h('p', { class: 'muted' },
    D === null ? h('span', null, 'No interview date set — ', h('a', { href: '#/settings' }, 'set one'), ' to pace your plan. Using 5 new questions a day.')
      : D === 0 ? 'Interview is today. Good luck.'
        : `${plural(D, 'day')} to your interview · ${p.quota} new a day`));
  view.append(h('div', { class: 'card' },
    h('strong', null, track.title), ' · ', `${counts.solid + counts.okay + counts.shaky} of ${ids.length} started`,
    bar(counts, ids.length), legend(counts)));

  if (!store.persistent) view.append(h('p', { class: 'card small' }, 'Browser storage is unavailable here, so progress will be lost when you close this tab. Use Settings → Export to keep it.'));
  const rated = Object.keys(store.progress).length;
  if (rated >= 5 && (!store.backup || Date.parse(today) - Date.parse(store.backup) > 14 * 86400000))
    view.append(h('p', { class: 'card small' }, 'Your progress lives only in this browser. ', h('a', { href: '#/settings' }, 'Export a backup'), '.'));

  if (!queue.length) {
    view.append(h('div', { class: 'card' }, counts.unseen === 0 && p.due.length === 0 ? 'Every question in this track has been rated and nothing is due. Switch to a longer track in Settings, or revisit shaky ones in Browse.' : 'Done for today. Come back tomorrow.'));
    return view;
  }
  view.append(h('div', { class: 'row' }, h('a', { class: 'btn primary', href: `#/q/${queue[0]}?ctx=today` }, `Start (${queue.length} left)`)));
  if (p.due.length) view.append(h('h2', null, `Review (${p.due.length})`), h('ul', { class: 'list' }, p.due.map((id) => qRow(id, 'today'))));
  if (p.fresh.length) view.append(h('h2', null, `New (${p.fresh.length})`), h('ul', { class: 'list' }, p.fresh.map((id) => qRow(id, 'today'))));
  return view;
}

function nextAfter(id, ctx) {
  if (ctx === 'today') {
    const p = plan(trackIds(store.settings.track), store.progress, localDay(), store.settings.interview);
    return [...p.due, ...p.fresh].find((x) => x !== id) || null;
  }
  const list = orderInSection.get(byId.get(id).section);
  return list[list.indexOf(id) + 1] || null;
}

async function questionView(id, ctx) {
  const meta = byId.get(id);
  if (!meta) return notFound();
  const view = h('div', null);
  const back = ctx === 'today' ? ['#/', 'Today'] : [`#/browse/${meta.section}`, sectionTitle(meta.section)];
  view.append(h('div', { class: 'crumbs' }, h('a', { href: back[0] }, '← ' + back[1]), ' · ', `${sectionTitle(meta.section)} Q${meta.n} `, h('span', { class: 'stars' }, stars(meta.difficulty))));
  const section = await loadSection(meta.section);
  const item = section.items.find((x) => x.id === id);

  const qBox = h('div');
  view.append(qBox);
  await renderMarkdown(qBox, `### ${item.heading}\n\n${item.q}`);

  const last = store.progress[id];
  const actions = h('div', { class: 'sticky-actions' });
  const reveal = h('button', { class: 'primary', onclick: showAnswer }, 'Show answer (space)');
  actions.append(reveal);
  if (last) actions.append(h('span', { class: 'muted small', style: 'margin-left:.8rem' }, `Last rated ${last.r} on ${last.d}`));
  view.append(actions);

  let shown = false;
  async function showAnswer() {
    if (shown) return;
    shown = true;
    reveal.remove();
    const box = h('div', { class: 'answer' });
    view.insertBefore(box, actions);
    await renderMarkdown(box, `### ${item.title}\n\n${item.a}`);
    const next = nextAfter(id, ctx);
    const go = (rating) => () => {
      store.rate(id, rating, localDay());
      navigator.storage?.persist?.().catch(() => {});
      location.hash = next ? `#/q/${next}${ctx ? '?ctx=' + ctx : ''}` : (ctx === 'today' ? '#/' : `#/browse/${meta.section}`);
    };
    actions.prepend(h('div', { class: 'rate' },
      h('button', { class: 'shaky', onclick: go('shaky') }, '1 · Shaky'),
      h('button', { class: 'okay', onclick: go('okay') }, '2 · Okay'),
      h('button', { class: 'solid', onclick: go('solid') }, '3 · Solid')));
    keys = { 1: go('shaky'), 2: go('okay'), 3: go('solid') };
  }
  keys = { ' ': showAnswer };
  return view;
}

let keys = {};
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName)) return;
  const fn = keys[e.key];
  if (fn) { e.preventDefault(); fn(); }
});

function browseView() {
  const view = h('div', null, h('h1', null, 'Browse'));
  const results = h('div');
  const input = h('input', { type: 'search', placeholder: 'Search question text…', 'aria-label': 'Search questions', class: 'grow' });
  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => search(input.value.trim(), results), 200); });
  view.append(h('div', { class: 'row' }, input), results);
  const list = h('div');
  for (const s of idx.sections) {
    const ids = orderInSection.get(s.id), c = summarize(ids, store.progress);
    list.append(h('a', { class: 'card', style: 'display:block;text-decoration:none;color:inherit', href: `#/browse/${s.id}` },
      h('strong', null, s.title), h('span', { class: 'muted' }, ` · ${ids.length} questions`), bar(c, ids.length), legend(c)));
  }
  view.append(list);
  return view;
}

async function search(q, box) {
  box.replaceChildren();
  if (q.length < 2) return;
  const needle = q.toLowerCase();
  const secs = await Promise.all(idx.sections.map((s) => loadSection(s.id)));
  const hits = secs.flatMap((s) => s.items).filter((i) => i.heading.toLowerCase().includes(needle) || i.q.toLowerCase().includes(needle));
  box.append(h('p', { class: 'muted small' }, hits.length > 50 ? 'Showing 50 of ' + hits.length : plural(hits.length, 'match')),
    h('ul', { class: 'list' }, hits.slice(0, 50).map((i) => qRow(i.id, ''))));
}

function sectionView(secId, filter) {
  const s = idx.sections.find((x) => x.id === secId);
  if (!s) return notFound();
  const ids = orderInSection.get(secId).filter((id) => !filter || filter === 'all' || status(id) === filter);
  const sel = h('select', { 'aria-label': 'Filter by status', onchange: () => { location.hash = `#/browse/${secId}${sel.value === 'all' ? '' : '?f=' + sel.value}`; } },
    ['all', 'unseen', 'shaky', 'okay', 'solid'].map((v) => h('option', { value: v, selected: v === (filter || 'all') }, v === 'all' ? 'All' : v)));
  return h('div', null, h('div', { class: 'crumbs' }, h('a', { href: '#/browse' }, '← Browse')), h('h1', null, s.title),
    h('div', { class: 'row' }, sel, h('span', { class: 'muted small' }, plural(ids.length, 'question'))),
    ids.length ? h('ul', { class: 'list' }, ids.map((id) => qRow(id, ''))) : h('p', { class: 'muted' }, 'Nothing here.'));
}

function settingsView() {
  const today = localDay();
  const allIds = idx.items.map((i) => i.id);
  const view = h('div', null, h('h1', null, 'Settings'));

  const date = h('input', { type: 'date', value: store.settings.interview || '', min: today, onchange: () => store.setSettings({ interview: isDay(date.value) ? date.value : null }) });
  const trackSel = h('select', { onchange: () => store.setSettings({ track: trackSel.value }) },
    idx.tracks.map((t) => h('option', { value: t.id, selected: t.id === store.settings.track }, `${t.title} (${trackIds(t.id).length})`)));
  view.append(h('label', null, 'Interview date'), h('div', { class: 'row' }, date, h('button', { onclick: () => { date.value = ''; store.setSettings({ interview: null }); } }, 'Clear')),
    h('p', { class: 'muted small' }, 'Used to pace new questions and schedule reviews before the day. Never schedules a review after it.'),
    h('label', null, 'Track'), trackSel);

  const out = h('textarea', { readonly: true, 'aria-label': 'Progress code', rows: 4 });
  const status = h('p', { class: 'muted small' }, store.backup ? `Last backed up: ${store.backup}` : 'Never backed up.');
  const exportBtn = h('button', { onclick: async () => {
    out.value = encode(store.snapshot()); out.select();
    try { await navigator.clipboard.writeText(out.value); status.textContent = 'Copied. Save it somewhere safe (notes app, email to yourself).'; } catch { status.textContent = 'Select and copy the code above.'; }
    store.markBackedUp(today);
  } }, 'Export progress code');
  const inp = h('textarea', { 'aria-label': 'Paste progress code', placeholder: 'Paste a progress code (JL1.…)' });
  const msg = h('p', { class: 'small' });
  const importBtn = h('button', { onclick: () => {
    const r = decode(inp.value, allIds);
    if (!r.ok) { msg.textContent = r.error; msg.style.color = 'var(--shaky)'; return; }
    const n = Object.keys(r.state.progress).length;
    if (!confirm(`Replace current progress with ${plural(n, 'question')} from this code?` + (r.dropped ? ` (${r.dropped} unknown dropped)` : ''))) return;
    store.replace(r.state.progress, r.state.settings);
    msg.textContent = 'Imported.'; msg.style.color = 'var(--solid)'; inp.value = '';
    route();
  } }, 'Import (replaces current)');
  view.append(h('h2', null, 'Backup'), h('p', { class: 'muted small' }, 'Progress is stored only in this browser. Export a code to move it between devices or keep a backup.'),
    exportBtn, out, status, h('label', null, 'Restore'), inp, importBtn, msg);

  view.append(h('h2', null, 'Danger zone'), h('button', { class: 'danger', onclick: () => { if (confirm('Delete all progress and settings from this browser?')) { store.reset(); route(); } } }, 'Reset everything'));
  if (!store.persistent) view.append(h('p', { class: 'small', style: 'color:var(--shaky)' }, 'Browser storage is unavailable; nothing is being saved.'));
  return view;
}

const notFound = () => h('p', { class: 'muted' }, 'Not found. ', h('a', { href: '#/' }, 'Go to Today'));

// ---------- router ----------
async function route() {
  keys = {};
  const [pathPart, query = ''] = location.hash.replace(/^#/, '').split('?');
  const q = new URLSearchParams(query);
  const parts = pathPart.split('/').filter(Boolean);
  const nav = parts[0] === 'q' ? (q.get('ctx') === 'today' ? 'today' : 'browse') : parts[0] || 'today';
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === nav));
  let view;
  try {
    if (!idx) await boot();
    if (!parts.length) view = todayView();
    else if (parts[0] === 'q') view = await questionView(parts.slice(1).join('/'), q.get('ctx'));
    else if (parts[0] === 'browse') view = parts[1] ? sectionView(parts[1], q.get('f')) : browseView();
    else if (parts[0] === 'settings') view = settingsView();
    else view = notFound();
  } catch (e) {
    view = h('div', { class: 'card' }, h('p', null, e.message || 'Something went wrong.'), h('button', { onclick: () => location.reload() }, 'Reload'));
  }
  app.replaceChildren(view);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();
