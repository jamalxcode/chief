// Noura's lips against the sound: what the spelling leaves out, words not said as they are spelled, and pauses.
import test from 'node:test';
import assert from 'node:assert/strict';
import {visemes, retime, shapeAt} from '../public/js/visemes.js';
import {oneByOne} from '../public/js/brain.js';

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
const NAMED = 'ألف... باء... تاء... طاء... ظاء... فاء...';
test('letters said slowly go to the voice with commas, so that it doesn’t lose its place, and the player waits between them', () => {
  assert.deepEqual(oneByOne('مرة ثانية شوي شوي: ' + NAMED), {text: 'مرة ثانية شوي شوي: ألف، باء، تاء، طاء، ظاء، فاء.', slowly: true}); assert.deepEqual(oneByOne('One... two... three — four… five...'), {text: 'One, two, three, four, five.', slowly: true});
  for (const text of ['الخميس... لا، الجمعة أحسن.', 'أوف... الله يعينك.', 'ألف، باء، تاء، ثاء، جيم.']) assert.deepEqual(oneByOne(text), {text, slowly: false});
  assert.ok(oneByOne('ألف، باء، تاء، ثاء، جيم.', 'slow').slowly);
});
test('her lips are never still while her voice is heard, whatever times it gives', () => {
  // Each letter 0.5 s of voice, then 0.8 s of quiet; the voice says the fourth one four times over.
  const said = [0, 1, 2, 3, 3, 3, 3, 4, 5], force = said.flatMap(() => [...Array(12).fill(.8), ...Array(20).fill(0)]), begins = i => said.indexOf(i)*1.28;
  for (const early of [0, .4, .7]) {
    let n = -1; const starts = [...NAMED].map((c, i) => { if (/\p{L}/u.test(c) && !/\p{L}/u.test(NAMED[i - 1] ?? ' ')) n++; return Math.max(0, begins(n) - early + (/\p{L}/u.test(c) ? .1*(i - NAMED.lastIndexOf(' ', i) - 1) : .5)); });
    const now = retime(visemes(NAMED, true), {starts, force, from: 0, to: force.length*40}, NAMED);
    said.forEach((_, k) => { const shapes = [60, 140, 220, 300, 380, 460].map(ms => kind(shapeAt(now, k*1280 + ms))); assert.ok(!shapes.includes('rest'), `${early}: ${k} ${shapes}`); assert.ok(new Set(shapes).size > 1, `${early}: ${k} stuck, ${shapes}`); assert.equal(kind(shapeAt(now, k*1280 + 900)), 'rest'); });
  }
});
test('a letter on its own is said by its name', () => {
  const shapes = text => visemes(text, true).marks.map(m => kind(m.shape));
  assert.deepEqual(shapes('ب'), shapes('با')); assert.deepEqual(shapes('س'), shapes('سين')); assert.deepEqual(shapes('B'), ['mbp', 'ee']); assert.deepEqual(shapes('it’s').at(-1), 'sz'); assert.equal(shapes('a').length, 1);
});
test('a word with no vowel written in it still opens her lips, however close together its letters are timed', () => {
  for (const word of ['تمر', 'صقر', 'ضب', 'طبل']) for (const each of [.01, .05, .08, .1, .13, .16]) for (const early of [0, .3]) {
    const text = `أسد، ${word}، ورد`, n = text.indexOf(word), last = n + word.length, voice = [...Array(12).fill(.8), ...Array(15).fill(0), .3, .7, 1, .9, .8, .7, .5, .4, .3, .2, ...Array(15).fill(0), ...Array(12).fill(.8)];
    const starts = [...text].map((_, i) => i < n ? Math.min(i*.12, .48) : i < last ? 1.08 - early + (i - n)*each : 2.08 + (i - last - 2 > 0 ? (i - last - 2)*.12 : 0));
    const now = retime(visemes(text, true), {starts, force: voice, from: 0, to: voice.length*40}, text), shapes = Array.from({length: 38}, (_, i) => kind(shapeAt(now, 1080 + i*10)));
    assert.ok([6, 8, 10, 12].every(i => /ah|eh/.test(shapes[i])), `${word} ${each} ${early}: ${shapes}`); if (/ب|م/.test(word)) assert.ok(shapes.includes('mbp'), `${word} ${each} ${early} closes: ${shapes}`);
  }
});
test('a word timed after her voice has stopped, or behind a direction such as "slowly", still moves her lips', () => {
  const force = [0, 0, ...Array(12).fill(.8), ...Array(10).fill(0)], text = 'ورد.';
  for (const late of [.6, .8]) { const starts = [0, .02, .04, .06].map(t => t + late), now = retime(visemes(text, true), {starts, force, from: 80, to: 960, lead: late*1000}, text); assert.ok(new Set([100, 180, 260, 340, 420].map(ms => kind(shapeAt(now, ms)))).size > 1); assert.ok(![100, 260, 420].some(ms => kind(shapeAt(now, ms)) === 'rest')); }
});
