// Noura's lips against the sound: what the spelling leaves out, words not said as they are spelled, and pauses.
import test from 'node:test';
import assert from 'node:assert/strict';
import {visemes, retime, shapeAt} from '../public/js/visemes.js';

const kind = s => Object.keys(s.photos).join('+') || 'rest';
// Times as her real voice had them, found by lining her clips up with their words.
const line = (text, starts, force) => ({text, sound: {starts, force, from: 0, to: force.length*40}});
const MUHIMM = line('مهم باچر', [0, .16, .3, .46, .5, .6, .78, .95], Array(28).fill(.8));
test('a short vowel that Arabic doesn’t write opens her lips', () => {
  const {text, sound} = MUHIMM, was = retime(visemes(text), sound), now = retime(visemes(text, true), sound, text);
  assert.equal(kind(shapeAt(was, 110)), 'mbp', 'spelling alone keeps them shut'); assert.match(kind(shapeAt(now, 110)), /ah|eh/);
  assert.equal(kind(shapeAt(now, 20)), 'mbp'); assert.equal(kind(shapeAt(now, 510)), 'mbp', 'and every m and b still closes them');
  const quiet = retime(visemes(text, true), {...sound, force: Array(28).fill(.15)}, text); assert.equal(kind(shapeAt(quiet, 110)), 'mbp', 'no vowel where there is no voice');
});
test('her lips rest where her voice stops, and not for a "t"', () => {
  const text = 'So what now', starts = [...text].map((_, i) => i*.1), force = Array(28).fill(.7); force.fill(0, 6, 11); force[18] = 0;
  const now = retime(visemes(text, true), {starts, force, from: 0, to: 1120}, text);
  assert.equal(kind(shapeAt(now, 300)), 'rest'); assert.notEqual(kind(shapeAt(now, 730)), 'rest');
});
test('English words open the way they are said', () => {
  const shapes = text => visemes(text, true).marks.map(m => kind(m.shape));
  assert.deepEqual(shapes('Hi, I'), ['eh', 'ah', 'ee', 'rest', 'ah', 'ee']); assert.deepEqual(shapes('now'), ['tdn', 'ah', 'oo']); assert.deepEqual(shapes('to do'), ['tdn', 'oo', 'tdn', 'oo']);
  for (const [word, ...as] of [['tonight', 'tdn', 'oh', 'tdn', 'ah', 'ee', 'tdn'], ['without', 'w', 'ee', 'th', 'ah', 'oo', 'tdn'], ['inside', 'ee', 'tdn', 'sz', 'ah', 'ee', 'tdn'], ['about', 'ah', 'mbp', 'ah', 'oo', 'tdn']]) assert.deepEqual(shapes(word), as, word);
  assert.deepEqual(shapes('AI'), ['eh', 'ee', 'ah', 'ee']); assert.deepEqual(shapes('time'), ['tdn', 'ah', 'ee', 'mbp']); assert.deepEqual(shapes('you'), visemes('you').marks.map(m => kind(m.shape)));
});
test('without being asked to, lips go by spelling as they did', () => {
  assert.deepEqual(visemes('Hi').marks.map(m => kind(m.shape)), ['eh', 'ee']);
  const {text, sound} = MUHIMM; assert.deepEqual(retime(visemes(text), sound), retime(visemes(text), {...sound, force: undefined}));
});
test('on her page her lips go ahead of the sound, and on a call wait for the time it takes to the speakers', async () => {
  globalThis.document = {documentElement: {dataset: {self: 'noura'}}};
  const {Voice} = await import('../public/js/voice.js'), v = new Voice({onBeat() {}, onRefused() {}}), {text, sound} = MUHIMM; let lines; const now = performance.now.bind(performance);
  v.use({onLine(f) { lines = f; }, onPosition() {}, late: 0}); const beat = {id: 'b1', spoken: text, plain: visemes(text, true)}; v.turn = {beats: [beat]};
  lines({id: 'b1', sound}); performance.now = () => 1000; v.pos = {ms: 0, at: 1000};
  assert.match(kind(v.mouth()), /ah|eh/, 'at 0 ms she is already on the vowel'); v.tts.late = 120; assert.equal(kind(v.mouth()), 'mbp'); performance.now = now;
});
