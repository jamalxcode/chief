import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ = 'Asia/Kuwait';
globalThis.localStorage = {getItem: () => null}; globalThis.document = {documentElement: {}, querySelectorAll: () => []};
const {dateFrom, nextAt} = await import('../public/js/rings.js');
const now = +new Date(2026, 11, 28, 20, 15), at = (d, h, m) => +new Date(2026, 11, d, h, m);

test('what he writes becomes a time', () => {
  assert.deepEqual(dateFrom(' 2026-12-28 21:00', now), {at: at(28, 21, 0), daily: false, why: ''});
  assert.deepEqual(dateFrom('2026-12-29 07:00, daily, waking them for work, gently', now), {at: at(29, 7, 0), daily: true, why: 'waking them for work, gently'});
  assert.deepEqual(dateFrom('2026-12-29 07:00، دواء أمي', now), {at: at(29, 7, 0), daily: false, why: 'دواء أمي'});
  assert.equal(dateFrom('2026-12-28 19:00, daily', now).at, at(29, 19, 0), 'every day, from the next one');
  for (const bad of ['2026-12-28 19:00', 'tomorrow at nine', '2026-02-31 10:00', '2026-12-29 25:00', '2028-12-29 10:00']) assert.equal(dateFrom(bad, now), null, bad);
});
test('a clock time is the next one', () => { assert.equal(nextAt(21, 0, now), at(28, 21, 0)); assert.equal(nextAt(20, 15, now), at(29, 20, 15)); });
