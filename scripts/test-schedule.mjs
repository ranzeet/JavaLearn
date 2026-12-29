import assert from 'node:assert/strict';
import { addDays, diffDays, daysLeft, rate, isDue, newPerDay, plan, summarize } from '../docs/js/schedule.js';
import { encode, decode } from '../docs/js/progress.js';

let n = 0;
const t = (name, fn) => { fn(); n++; };

t('day math survives DST boundaries and month ends', () => {
  assert.equal(addDays('2026-03-07', 2), '2026-03-09'); // US DST starts 03-08
  assert.equal(addDays('2026-11-01', 1), '2026-11-02');
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(diffDays('2026-02-27', '2026-03-01'), 2);
});
t('daysLeft: unset, past -> null; today -> 0', () => {
  assert.equal(daysLeft('2026-05-01', null), null);
  assert.equal(daysLeft('2026-05-01', '2026-04-30'), null);
  assert.equal(daysLeft('2026-05-01', '2026-05-01'), 0);
  assert.equal(daysLeft('2026-05-01', '2026-05-11'), 10);
});
t('shaky is always due tomorrow, even repeatedly', () => {
  let e = rate(null, 'shaky', '2026-05-01', '2026-05-21');
  assert.equal(e.due, '2026-05-02');
  e = rate(e, 'shaky', '2026-05-02', '2026-05-21');
  assert.equal(e.due, '2026-05-03'); assert.equal(e.n, 2); assert.equal(e.f, '2026-05-01');
});
t('first okay -> ~1/3 of remaining, second consecutive okay leaves the queue', () => {
  let e = rate(null, 'okay', '2026-05-01', '2026-05-21'); // 20 days left
  assert.equal(e.due, '2026-05-08');
  e = rate(e, 'okay', '2026-05-08', '2026-05-21');
  assert.equal(e.due, null);
});
t('okay after shaky -> ~1/2 of remaining', () => {
  const s = rate(null, 'shaky', '2026-05-01', '2026-05-21');
  const e = rate(s, 'okay', '2026-05-02', '2026-05-21'); // 19 days left
  assert.equal(e.due, '2026-05-12');
});
t('solid leaves the queue', () => assert.equal(rate(null, 'solid', '2026-05-01', '2026-05-21').due, null));
t('never scheduled past the interview', () => {
  const e = rate(null, 'okay', '2026-05-01', '2026-05-02'); // 1 day left
  assert.equal(e.due, '2026-05-02');
  const x = rate(null, 'shaky', '2026-05-02', '2026-05-02'); // interview day
  assert.equal(x.due, '2026-05-02');
  const y = rate(null, 'okay', '2026-05-02', '2026-05-02');
  assert.ok(y.due === null || y.due <= '2026-05-02');
});
t('no date / past date: shaky+1, okay 7, okay-after-shaky 3', () => {
  for (const iv of [null, '2026-01-01']) {
    assert.equal(rate(null, 'shaky', '2026-05-01', iv).due, '2026-05-02');
    assert.equal(rate(null, 'okay', '2026-05-01', iv).due, '2026-05-08');
    assert.equal(rate(rate(null, 'shaky', '2026-05-01', iv), 'okay', '2026-05-02', iv).due, '2026-05-05');
  }
});
t('rate does not mutate and rejects bad input', () => {
  const e = Object.freeze({ r: 'okay', d: '2026-05-01', f: '2026-05-01', due: '2026-05-08', n: 1 });
  rate(e, 'solid', '2026-05-02', null);
  assert.throws(() => rate(null, 'great', '2026-05-01', null));
  assert.throws(() => rate(null, 'okay', 'yesterday', null));
});
t('isDue is inclusive and overdue counts', () => {
  const e = { r: 'shaky', d: 'x', f: 'x', due: '2026-05-02', n: 1 };
  assert.ok(!isDue(e, '2026-05-01')); assert.ok(isDue(e, '2026-05-02')); assert.ok(isDue(e, '2026-05-09'));
  assert.ok(!isDue(undefined, '2026-05-01')); assert.ok(!isDue({ ...e, due: null }, '2026-05-09'));
});
t('newPerDay clamps and has a default', () => {
  assert.equal(newPerDay(24, '2026-05-01', null), 5);
  assert.equal(newPerDay(24, '2026-05-01', '2026-05-04'), 8);
  assert.equal(newPerDay(24, '2026-05-01', '2026-06-30'), 3);
  assert.equal(newPerDay(200, '2026-05-01', '2026-05-03'), 15);
  assert.equal(newPerDay(10, '2026-05-01', '2026-05-01'), 10);
});
t('plan: due first (shaky before okay), quota counts questions already started today', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  const progress = {
    a: { r: 'okay', d: '2026-04-28', f: '2026-04-28', due: '2026-05-01', n: 1 },
    b: { r: 'shaky', d: '2026-04-30', f: '2026-04-30', due: '2026-05-01', n: 1 },
    c: { r: 'solid', d: '2026-04-30', f: '2026-04-30', due: null, n: 1 },
    d: { r: 'okay', d: '2026-05-01', f: '2026-05-01', due: '2026-05-08', n: 1 },
  };
  const p = plan(ids, progress, '2026-05-01', null);
  assert.deepEqual(p.due, ['b', 'a']);
  assert.equal(p.startedToday, 1);
  assert.deepEqual(p.fresh, ['e', 'f', 'g', 'h']); // default 5 minus the 1 already started today
  assert.deepEqual(summarize(ids, progress), { unseen: 6, shaky: 1, okay: 2, solid: 1 });
});
t('plan with all done today yields no new questions', () => {
  const ids = ['a', 'b'];
  const pr = { a: { r: 'solid', d: '2026-05-01', f: '2026-05-01', due: null, n: 1 } };
  assert.deepEqual(plan(ids, pr, '2026-05-01', null).fresh, ['b']);
  assert.deepEqual(plan([], {}, '2026-05-01', null), { due: [], fresh: [], quota: 5, startedToday: 0, unseen: 0, daysLeft: null });
});
t('progress code round-trips, drops unknown ids, rejects garbage', () => {
  const state = { progress: { a: { r: 'okay', d: '2026-05-01', f: '2026-05-01', due: '2026-05-08', n: 1 }, gone: { r: 'solid', d: '2026-05-01', f: '2026-05-01', due: null, n: 1 } }, settings: { interview: '2026-06-01', track: '3-day' } };
  const code = encode(state);
  const out = decode(code, ['a', 'b']);
  assert.ok(out.ok); assert.equal(out.dropped, 1);
  assert.deepEqual(Object.keys(out.state.progress), ['a']);
  assert.equal(out.state.settings.interview, '2026-06-01');
  for (const bad of ['', 'hello', 'JL1.', 'JL1.!!!', 'JL1.' + Buffer.from('{"v":2}').toString('base64'),
    'JL1.' + Buffer.from(JSON.stringify({ v: 1, p: { a: { r: 'meh', d: '2026-05-01', f: '2026-05-01', n: 1 } } })).toString('base64')])
    assert.equal(decode(bad, ['a']).ok, false, bad);
});
console.log(`schedule tests: ${n} passed`);
