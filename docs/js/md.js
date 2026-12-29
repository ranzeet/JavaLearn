// Markdown -> DOM with syntax highlighting; mermaid is loaded only when a diagram is on the page.
import { Marked } from '../vendor/marked.esm.js';
import hljs from '../vendor/highlight.min.js';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const marked = new Marked({
  gfm: true,
  renderer: {
    code({ text, lang }) {
      const l = (lang || '').trim().split(/\s+/)[0];
      if (l === 'mermaid') return `<div class="mermaid">${esc(text)}</div>\n`;
      const known = l && hljs.getLanguage(l);
      const body = known ? hljs.highlight(text, { language: l }).value : esc(text);
      return `<pre><code class="hljs${known ? ' language-' + l : ''}">${body}</code></pre>\n`;
    },
  },
});

let mermaidReady;
function loadMermaid() {
  mermaidReady ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/mermaid.min.js';
    s.onload = () => {
      const dark = matchMedia('(prefers-color-scheme: dark)').matches;
      window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'default' });
      resolve(window.mermaid);
    };
    s.onerror = () => { mermaidReady = null; reject(new Error('mermaid failed to load')); };
    document.head.appendChild(s);
  });
  return mermaidReady;
}

/** Render markdown into `el`. Diagrams that fail to render stay visible as source text. */
export async function renderMarkdown(el, md) {
  el.classList.add('md');
  el.innerHTML = marked.parse(md);
  const nodes = [...el.querySelectorAll('.mermaid')];
  if (!nodes.length) return;
  try { (await loadMermaid()).run({ nodes }); } catch { nodes.forEach((n) => n.classList.add('muted')); }
}
