// Progress code: a compact, pasteable backup of all progress + settings. Pure (no DOM/storage).
import { RATINGS, isDay } from './schedule.js';

const TRACKS_OK = (s) => typeof s === 'string' && /^[a-z0-9-]{1,20}$/.test(s);

export function encode(state) {
  return 'JL1.' + b64(JSON.stringify({ v: 1, p: state.progress, s: state.settings }));
}

/** Returns { ok:true, state, dropped } or { ok:false, error }. Unknown ids are dropped, malformed entries rejected. */
export function decode(code, knownIds) {
  try {
    const raw = String(code).trim();
    if (!raw.startsWith('JL1.')) return { ok: false, error: 'Not a JavaLearn progress code.' };
    const obj = JSON.parse(unb64(raw.slice(4)));
    if (!obj || obj.v !== 1 || typeof obj.p !== 'object' || obj.p === null) return { ok: false, error: 'Unsupported or corrupt code.' };
    const known = new Set(knownIds);
    const progress = {};
    let dropped = 0;
    for (const [id, e] of Object.entries(obj.p)) {
      if (!known.has(id)) { dropped++; continue; }
      if (!validEntry(e)) return { ok: false, error: `Corrupt entry for ${id}.` };
      progress[id] = { r: e.r, d: e.d, f: e.f, due: e.due ?? null, n: e.n };
    }
    const s = obj.s || {};
    const settings = {
      interview: isDay(s.interview) ? s.interview : null,
      track: TRACKS_OK(s.track) ? s.track : '3-day',
    };
    return { ok: true, state: { progress, settings }, dropped };
  } catch {
    return { ok: false, error: 'Could not read the code (was it copied completely?).' };
  }
}

function validEntry(e) {
  return e && RATINGS.includes(e.r) && isDay(e.d) && isDay(e.f) && (e.due == null || isDay(e.due)) && Number.isInteger(e.n) && e.n > 0;
}

const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
