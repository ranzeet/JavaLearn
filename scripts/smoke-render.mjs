// Renders every question/answer through the same marked + highlight.js setup the site uses (no DOM needed).
import fs from 'node:fs';
import { Marked } from '../docs/vendor/marked.esm.js';
import hljs from '../docs/vendor/highlight.min.js';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let fences = 0, mermaid = 0, unknown = new Set();
const m = new Marked({ gfm: true, renderer: { code({ text, lang }) {
  const l = (lang || '').trim().split(/\s+/)[0]; fences++;
  if (l === 'mermaid') { mermaid++; return `<div class="mermaid">${esc(text)}</div>`; }
  if (l && !hljs.getLanguage(l)) unknown.add(l);
  return `<pre>${l && hljs.getLanguage(l) ? hljs.highlight(text, { language: l }).value : esc(text)}</pre>`;
} } });
const idx = JSON.parse(fs.readFileSync('docs/data/index.json', 'utf8'));
let n = 0;
for (const s of idx.sections) for (const it of JSON.parse(fs.readFileSync(`docs/data/${s.id}.json`, 'utf8')).items) {
  if (!it.q.trim() || !it.a.trim()) throw new Error(`empty q/a: ${it.id}`);
  m.parse(it.q); m.parse(it.a); n++;
}
if (unknown.size) throw new Error('unregistered fence languages: ' + [...unknown]);
console.log(`rendered ${n} items, ${fences} code fences, ${mermaid} mermaid diagrams`);
