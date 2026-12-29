// Pure scheduling logic. No DOM, no storage, no clock: `today` is always passed in
// as a local calendar date string "YYYY-MM-DD". Day math is done in UTC so DST can't skew it.

export const RATINGS = ['shaky', 'okay', 'solid'];

const DAY_MS = 86400000;
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
const num = (s) => Date.parse(s + 'T00:00:00Z') / DAY_MS;

export function addDays(day, n) { return new Date((num(day) + n) * DAY_MS).toISOString().slice(0, 10); }
export function diffDays(a, b) { return num(b) - num(a); } // b - a
export function localDay(d = new Date()) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export { isDay };

/** Days from today until the interview, or null when there is no usable date (unset or already past). */
export function daysLeft(today, interview) {
  if (!isDay(interview)) return null;
  const n = diffDays(today, interview);
  return n >= 0 ? n : null;
}

/**
 * Apply a rating. Entry shape: { r, d: lastRated, f: firstSeen, due: day|null, n: ratings }.
 * Returns a new entry; never mutates.
 *
 * With an interview date (D days away):
 *   shaky          -> tomorrow (every time)
 *   okay (first)   -> in ceil(D/3) days, once; okay again right after okay -> leaves the queue
 *   okay after shaky -> in ceil(D/2) days
 *   solid          -> leaves the queue
 * Without a date: shaky -> +1 day; okay after shaky -> +3; first okay -> +7; second okay in a row / solid -> done.
 * A due date is never later than the interview day.
 */
export function rate(entry, rating, today, interview) {
  if (!RATINGS.includes(rating)) throw new Error(`bad rating: ${rating}`);
  if (!isDay(today)) throw new Error(`bad date: ${today}`);
  const prev = entry && entry.r;
  const D = daysLeft(today, interview);
  let gap = null; // days until next review, null = done
  if (rating === 'shaky') gap = 1;
  else if (rating === 'okay' && prev !== 'okay') {
    if (D === null) gap = prev === 'shaky' ? 3 : 7;
    else gap = Math.max(1, Math.ceil(D / (prev === 'shaky' ? 2 : 3)));
  }
  let due = gap === null ? null : addDays(today, gap);
  if (due && D !== null && due > interview) due = D === 0 ? today : interview;
  return { r: rating, d: today, f: (entry && entry.f) || today, due, n: ((entry && entry.n) || 0) + 1 };
}

export const isDue = (entry, today) => !!(entry && entry.due && entry.due <= today);

/** Questions per day needed to see every unseen question before the interview. */
export function newPerDay(unseen, today, interview, { min = 3, max = 15, fallback = 5 } = {}) {
  const D = daysLeft(today, interview);
  if (D === null) return fallback;
  return Math.min(max, Math.max(min, Math.ceil(unseen / Math.max(1, D))));
}

/**
 * Build today's list. `ids` is the ordered track; `progress` maps id -> entry.
 * Due reviews come first (shaky before okay, oldest due first); then up to `quota` unseen questions in track order.
 */
export function plan(ids, progress, today, interview, opts) {
  const due = ids.filter((id) => isDue(progress[id], today));
  due.sort((a, b) => {
    const A = progress[a], B = progress[b];
    return (A.r === 'shaky' ? 0 : 1) - (B.r === 'shaky' ? 0 : 1) || (A.due < B.due ? -1 : A.due > B.due ? 1 : 0);
  });
  const unseen = ids.filter((id) => !progress[id]);
  const startedToday = ids.filter((id) => progress[id] && progress[id].f === today).length;
  const quota = newPerDay(unseen.length + startedToday, today, interview, opts);
  const fresh = unseen.slice(0, Math.max(0, quota - startedToday));
  return { due, fresh, quota, startedToday, unseen: unseen.length, daysLeft: daysLeft(today, interview) };
}

export function summarize(ids, progress) {
  const c = { unseen: 0, shaky: 0, okay: 0, solid: 0 };
  for (const id of ids) c[progress[id] ? progress[id].r : 'unseen']++;
  return c;
}
