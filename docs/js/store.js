// Persistence: localStorage with an in-memory fallback (private mode / blocked storage).
import { rate as applyRating, isDay } from './schedule.js';

const KEY = 'javalearn:v1';
const blank = () => ({ progress: {}, settings: { interview: null, track: '3-day' }, backup: null });
let state = blank();
let persistent = true;

try {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const s = JSON.parse(raw);
    state = { ...blank(), ...s, settings: { ...blank().settings, ...(s.settings || {}) }, progress: s.progress || {} };
  }
} catch { persistent = false; }

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { persistent = false; }
}

export const store = {
  get progress() { return state.progress; },
  get settings() { return state.settings; },
  get backup() { return state.backup; },
  get persistent() { return persistent; },
  rate(id, rating, today) {
    state.progress[id] = applyRating(state.progress[id], rating, today, state.settings.interview);
    save();
  },
  setSettings(patch) {
    if ('interview' in patch && patch.interview !== null && !isDay(patch.interview)) return;
    state.settings = { ...state.settings, ...patch };
    save();
  },
  replace(progress, settings) { state = { ...state, progress, settings: { ...state.settings, ...settings } }; save(); },
  markBackedUp(today) { state.backup = today; save(); },
  reset() { state = blank(); save(); },
  snapshot() { return { progress: state.progress, settings: state.settings }; },
};
