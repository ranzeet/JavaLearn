#!/usr/bin/env node
// Content pipeline for JavaLearn. Zero dependencies (Node 18+).
//
//   node scripts/content.js propose   one-time: write scripts/ids.tsv (review it, then apply)
//   node scripts/content.js apply     one-time: insert `<!-- id: section/slug -->` above every Q/A heading
//   node scripts/content.js build     write docs/data/*.json from the markdown (deterministic)
//   node scripts/content.js check     build in memory, fail if docs/data differs or content is invalid
//
// Markdown stays the single source of truth. IDs live in the markdown as comments and are never re-derived.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'docs', 'data');
const TSV = path.join(__dirname, 'ids.tsv');
const ID_RE = /^<!-- id: ([a-z0-9-]+\/[a-z0-9-]+) -->$/;
const QA_RE = /^(#{1,6}\s+|\*\*)([QA])(\d+)\b/;

const SECTION_TITLES = {
  'core-java': 'Core Java', 'collections-generics': 'Collections & Generics', 'concurrency': 'Concurrency',
  'jvm-internals': 'JVM Internals', 'design-patterns': 'Design Patterns', 'networking-os-web': 'Networking, OS & Web',
  'databases': 'Databases', 'spring-framework': 'Spring Framework', 'system-design': 'System Design',
  'java-io-serialization': 'Java I/O & Serialization', 'testing': 'Testing', 'modern-java-features': 'Modern Java 9-21',
};

const fail = (msg) => { console.error('ERROR: ' + msg); process.exit(1); };
const sectionOf = (folder) => folder.replace(/^\d+-/, '');
const folders = () => fs.readdirSync(ROOT).filter((d) => /^\d\d-/.test(d) && fs.statSync(path.join(ROOT, d)).isDirectory()).sort();

// ---------- parsing ----------

/** Fence-aware scan. Returns heading positions plus group (##) boundaries; ignores everything inside code fences. */
function parseFile(file, kind) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const prefix = kind === 'questions' ? 'Q' : 'A';
  let fence = null;
  const heads = [];       // Q/A headings
  const boundaries = [];  // non-Q/A headings of level 1-2 (group titles etc.)
  lines.forEach((line, i) => {
    const t = line.trimStart();
    const f = t.match(/^(`{3,}|~{3,})/);
    if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length && t.trim() === f[1]) fence = null; return; }
    if (f) { fence = f[1]; return; }
    const m = line.match(QA_RE);
    if (m && m[2] === prefix) {
      heads.push({ line: i, n: Number(m[3]), level: m[1].startsWith('#') ? m[1].trim().length : 3 });
      return;
    }
    const h = line.match(/^(#{1,2})\s+(.*)/);
    if (h && !(m && m[2] !== prefix)) boundaries.push({ line: i, level: h[1].length, text: h[2].trim() });
  });
  if (fence) fail(`${file}: unterminated code fence`);
  if (!heads.length) fail(`${file}: no ${prefix} headings found`);
  const qaLevel = heads[0].level;
  const groups = boundaries.filter((b) => b.level < qaLevel);
  return { lines, heads, groups, qaLevel };
}

function headInfo(line) {
  let s = line.replace(/^#{1,6}\s+/, '').replace(/^\*\*/, '').replace(/^[QA]\d+\s*[.:]?\s*/, '');
  const stars = Math.max(0, ...(s.match(/★+/g) || []).map((x) => x.length));
  s = s.replace(/★+/g, ' ').replace(/\*\*/g, ' ').replace(/`/g, '');
  s = s.replace(/^\s*(--|—|-)\s*/, '').replace(/\s*(--|—)\s*$/, '').replace(/\s+/g, ' ').trim();
  return { text: s, stars: stars || null };
}

/** Slice items out of a parsed file. Each item: heading info, id (if present), body lines. */
function slice(parsed, isLast = true) {
  const { lines, heads, groups } = parsed;
  return heads.map((h, idx) => {
    const idLine = h.line > 0 && ID_RE.test(lines[h.line - 1]) ? lines[h.line - 1] : null;
    const nextHead = idx + 1 < heads.length ? heads[idx + 1].line : lines.length;
    const nextGroup = groups.map((g) => g.line).filter((l) => l > h.line).sort((a, b) => a - b)[0] ?? lines.length;
    let end = Math.min(nextHead, nextGroup);
    // the next heading's id comment sits directly above it: exclude it from this body
    if (end === nextHead && end > h.line + 1 && ID_RE.test(lines[end - 1])) end -= 1;
    let body = lines.slice(h.line + 1, end);
    const last = idx === heads.length - 1 && isLast;
    for (;;) {
      const tail = body[body.length - 1];
      if (tail === undefined) break;
      if (/^\s*$/.test(tail) || /^---+\s*$/.test(tail) || (last && /^\*[^*].*\*$/.test(tail.trim()))) body.pop(); else break;
    }
    const group = groups.filter((g) => g.level === 2 && g.line < h.line).pop();
    return { n: h.n, headLine: lines[h.line], line: h.line, id: idLine ? idLine.match(ID_RE)[1] : null, body: body.join('\n').replace(/^\n+/, ''), group: group ? group.text : null, ...headInfo(lines[h.line]) };
  });
}

function loadSection(folder) {
  const q = parseFile(path.join(ROOT, folder, 'questions.md'), 'questions');
  const a = parseFile(path.join(ROOT, folder, 'answers.md'), 'answers');
  return { folder, section: sectionOf(folder), q, a, qs: slice(q), as: slice(a) };
}

// ---------- propose / apply ----------

function slugify(title, n) {
  const words = title.toLowerCase().replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').split('-').filter(Boolean);
  let out = '';
  for (const w of words) { if ((out + '-' + w).length > 41 && out) break; out = out ? out + '-' + w : w; }
  return out || `q${n}`;
}

function propose() {
  if (fs.existsSync(TSV) && !process.argv.includes('--force')) fail(`${TSV} exists. IDs are write-once; use --force only before apply.`);
  const rows = ['section\tn\tid\ttitle\tpair_check'];
  for (const f of folders()) {
    const s = loadSection(f);
    if (s.qs.length !== s.as.length) fail(`${f}: ${s.qs.length} questions vs ${s.as.length} answers`);
    const seen = new Set();
    s.as.forEach((a, i) => {
      if (a.n !== s.qs[i].n) fail(`${f}: question/answer numbering diverges at index ${i}`);
      let slug = slugify(a.text, a.n), k = 2;
      while (seen.has(slug)) slug = `${slugify(a.text, a.n)}-${k++}`;
      seen.add(slug);
      const qt = s.qs[i].text.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
      const at = a.text.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
      const overlap = qt.filter((w) => at.includes(w)).length / Math.max(1, new Set([...qt, ...at]).size);
      const short = qt.length <= 8 && !/output|compile/i.test(s.qs[i].text);
      rows.push([s.section, a.n, `${s.section}/${slug}`, a.text, short && overlap < 0.2 ? 'CHECK-PAIRING' : 'ok'].join('\t'));
    });
  }
  fs.writeFileSync(TSV, rows.join('\n') + '\n');
  console.log(`wrote ${rows.length - 1} ids to ${path.relative(ROOT, TSV)} (${rows.filter((r) => r.endsWith('CHECK-PAIRING')).length} pairing warnings)`);
}

function apply() {
  if (!fs.existsSync(TSV)) fail('run propose first');
  const map = new Map(fs.readFileSync(TSV, 'utf8').trim().split('\n').slice(1).map((l) => {
    const [section, n, id] = l.split('\t'); return [`${section}#${n}`, id];
  }));
  let inserted = 0;
  for (const f of folders()) {
    for (const kind of ['questions', 'answers']) {
      const file = path.join(ROOT, f, `${kind}.md`);
      const parsed = parseFile(file, kind);
      const out = []; let cursor = 0;
      for (const h of parsed.heads) {
        const id = map.get(`${sectionOf(f)}#${h.n}`);
        if (!id) fail(`${f}/${kind}: no id for #${h.n}`);
        out.push(...parsed.lines.slice(cursor, h.line));
        const existing = h.line > 0 && ID_RE.test(parsed.lines[h.line - 1]);
        if (existing && parsed.lines[h.line - 1] !== `<!-- id: ${id} -->`) fail(`${f}/${kind} #${h.n}: id differs from ids.tsv; IDs are write-once`);
        if (!existing) { out.push(`<!-- id: ${id} -->`); inserted++; }
        cursor = h.line;
      }
      out.push(...parsed.lines.slice(cursor));
      fs.writeFileSync(file, out.join('\n'));
    }
  }
  console.log(`inserted ${inserted} id comments`);
}

/** content/tracks.json: ordered question ids per study track. Fails on unknown/duplicate ids or bad `extends`. */
function loadTracks(allIds) {
  const file = path.join(ROOT, 'content', 'tracks.json');
  const { tracks } = JSON.parse(fs.readFileSync(file, 'utf8'));
  const seenTrack = new Set();
  for (const t of tracks) {
    if (seenTrack.has(t.id)) fail(`tracks.json: duplicate track ${t.id}`);
    if (t.extends && !seenTrack.has(t.extends)) fail(`tracks.json: ${t.id} extends unknown/later track ${t.extends}`);
    seenTrack.add(t.id);
    const own = new Set();
    for (const it of t.items) {
      if (!allIds.has(it.id)) fail(`tracks.json: ${t.id} references unknown question id ${it.id}`);
      if (own.has(it.id)) fail(`tracks.json: ${t.id} lists ${it.id} twice`);
      own.add(it.id);
    }
  }
  const owner = new Map();
  for (const t of tracks) for (const it of t.items) {
    if (owner.has(it.id)) fail(`tracks.json: ${it.id} appears in both ${owner.get(it.id)} and ${t.id}; tracks are cumulative via "extends"`);
    owner.set(it.id, t.id);
  }
  return tracks;
}

// ---------- build / check ----------

function build() {
  const sections = [], files = {}, items = [];
  const allIds = new Set();
  for (const f of folders()) {
    const s = loadSection(f);
    const title = SECTION_TITLES[s.section] || fail(`no title configured for section "${s.section}"`);
    if (s.qs.length !== s.as.length) fail(`${f}: ${s.qs.length} questions vs ${s.as.length} answers`);
    const out = s.qs.map((q, i) => {
      const a = s.as[i];
      if (!q.id || !a.id) fail(`${f} #${q.n}: missing id comment (run apply)`);
      if (q.id !== a.id) fail(`${f} #${q.n}: question id ${q.id} != answer id ${a.id}`);
      if (q.n !== a.n) fail(`${f}: question #${q.n} paired with answer #${a.n}`);
      if (allIds.has(q.id)) fail(`duplicate id ${q.id}`);
      allIds.add(q.id);
      if (!q.stars) fail(`${f} #${q.n}: no difficulty stars in question heading`);
      const lead = q.text && q.text.toLowerCase() !== a.text.toLowerCase() ? q.text + '\n\n' : '';
      return { id: q.id, n: q.n, title: a.text, heading: q.text, difficulty: q.stars, group: q.group, q: (lead + q.body).trim(), a: a.body.trim() };
    });
    files[s.section] = JSON.stringify({ section: s.section, title, items: out }, null, 1) + '\n';
    sections.push({ id: s.section, folder: f, title, count: out.length });
    out.forEach((o) => items.push({ id: o.id, section: s.section, n: o.n, title: o.title, heading: o.heading, difficulty: o.difficulty, group: o.group }));
  }
  const tracks = loadTracks(allIds);
  const hash = crypto.createHash('sha1').update(Object.keys(files).sort().map((k) => files[k]).join('') + JSON.stringify(tracks)).digest('hex').slice(0, 10);
  files.index = JSON.stringify({ version: 1, hash, total: items.length, sections, tracks, items }, null, 1) + '\n';
  return files;
}

function writeBuild() {
  const files = build();
  fs.mkdirSync(DATA, { recursive: true });
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(DATA, `${name}.json`), text);
  const total = JSON.parse(files.index).total;
  fs.writeFileSync(GUIDE, renderGuide(JSON.parse(files.index)));
  console.log(`built ${Object.keys(files).length - 1} sections, ${total} questions -> docs/data (hash ${JSON.parse(files.index).hash})`);
}

// ---------- study guide (generated from tracks, never hand-edited between the markers) ----------

const GUIDE = path.join(ROOT, '00-study-guide.md');
const G_START = '<!-- tracks:start (generated by scripts/content.js; edit content/tracks.json instead) -->';
const G_END = '<!-- tracks:end -->';

const clip = (t, n = 90) => (t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n)).replace(/[,;:]$/, '') + '…');

function guideBlock(index) {
  const item = new Map(index.items.map((i) => [i.id, i]));
  const sec = new Map(index.sections.map((x) => [x.id, x]));
  const T = new Map(index.tracks.map((t) => [t.id, t]));
  const line = (id) => { const i = item.get(id); return `- Q${i.n} · ${clip(i.heading)} ${'★'.repeat(i.difficulty)}`; };
  const bySection = (ids) => index.sections.flatMap((s) => {
    const mine = ids.filter((id) => item.get(id).section === s.id);
    return mine.length ? [`**${s.title}** ([questions](${s.folder}/questions.md) · [answers](${s.folder}/answers.md))`, ...mine.map(line), ''] : [];
  }).join('\n');
  const d3 = T.get('3-day').items, wk = T.get('1-week').items.map((x) => x.id), dp = T.get('2-week').items.map((x) => x.id);
  const n3 = d3.length, n1 = n3 + wk.length, n2 = n1 + dp.length, total = index.total;
  const out = [
    `Pick the track that matches the time you have. Tracks are cumulative: each one includes everything in the previous track.`, '',
    '| Track | Questions | For |', '|---|---|---|',
    `| [3-Day Crash](#3-day-crash-${n3}-questions) | ${n3} | Interview this week |`,
    `| [1-Week Sprint](#1-week-sprint-adds-${wk.length}-questions-${n1}-total) | ${n1} | Interview next week |`,
    `| [2-Week Deep Dive](#2-week-deep-dive-adds-${dp.length}-questions-${n2}-total) | ${n2} | You want to be strong, not just pass |`,
    `| [1-Month Mastery](#1-month-mastery-all-${total}) | ${total} | Everything |`, '',
    'Each line is a question number and its heading in that section\'s `questions.md`. Try it **before** opening the answers.', '', '---', '',
    `## 3-Day Crash (${n3} questions)`, '',
  ];
  for (const day of [1, 2, 3]) {
    const ids = d3.filter((x) => x.day === day).map((x) => x.id);
    out.push(`### Day ${day} (${ids.length} questions)`, '', bySection(ids));
  }
  out.push(`## 1-Week Sprint (adds ${wk.length} questions, ${n1} total)`, '', 'Everything in the 3-Day Crash, plus:', '', bySection(wk));
  out.push(`## 2-Week Deep Dive (adds ${dp.length} questions, ${n2} total)`, '', 'Everything above, plus:', '', bySection(dp));
  out.push(`## 1-Month Mastery (all ${total})`, '', `Do everything above, then work through the remaining ${total - n2} questions in each section, in order. By this point you are filling gaps, not learning foundations.`, '',
    `**Final week:** go back to the 3-Day Crash list. If you can answer all ${n3} without looking at the answers, and explain the *why* for each, you are ready.`, '');
  return out.join('\n');
}

function renderGuide(index) {
  const cur = fs.readFileSync(GUIDE, 'utf8');
  const a = cur.indexOf(G_START), b = cur.indexOf(G_END);
  if (a < 0 || b < 0 || b < a) fail('00-study-guide.md: tracks markers missing');
  return cur.slice(0, a) + G_START + '\n\n' + guideBlock(index) + '\n' + cur.slice(b);
}

/** Relative markdown links in top-level docs and section files must resolve. */
function checkLinks() {
  const docs = ['README.md', '00-study-guide.md', ...folders().flatMap((f) => [`${f}/questions.md`, `${f}/answers.md`])];
  let bad = 0;
  for (const d of docs) {
    const text = fs.readFileSync(path.join(ROOT, d), 'utf8').replace(/```[\s\S]*?```/g, '');
    for (const m of text.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)) {
      if (/^[a-z]+:/i.test(m[1])) continue;
      if (!fs.existsSync(path.resolve(ROOT, path.dirname(d), m[1]))) { console.error(`BROKEN LINK in ${d}: ${m[1]}`); bad++; }
    }
  }
  return bad;
}

function check() {
  const files = build();
  let bad = checkLinks();
  for (const [name, text] of Object.entries(files)) {
    const p = path.join(DATA, `${name}.json`);
    if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== text) { console.error(`STALE: docs/data/${name}.json (run: node scripts/content.js build)`); bad++; }
  }
  if (renderGuide(JSON.parse(files.index)) !== fs.readFileSync(GUIDE, 'utf8')) { console.error('STALE: 00-study-guide.md (run: node scripts/content.js build)'); bad++; }
  if (bad) process.exit(1);
  console.log(`ok: ${JSON.parse(files.index).total} questions, data up to date`);
}

const cmd = process.argv[2];
({ propose, apply, build: writeBuild, check }[cmd] || (() => fail('usage: content.js propose|apply|build|check')))();
