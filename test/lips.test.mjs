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
test('Russian letters in a row are said by name, and "в" and "с" in a sentence are not', () => {
  const shapes = text => visemes(text, true).marks.map(m => kind(m.shape)).filter(k => k !== 'rest');
  assert.deepEqual(shapes('О, П, М, К'), ['oh', 'mbp', 'eh', 'eh', 'mbp', 'kg', 'ah']); assert.deepEqual(shapes('в дом с тобой'), visemes('в дом с тобой').marks.map(m => kind(m.shape)));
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

// The voice itself, as her-ear.js would hear it: how likely each sound is, every 10 ms. 'm:12' is 120 ms of "m".
const {SOUNDS, hear, follow} = await import('../public/js/her-ear.js'), {named, heard} = await import('../public/js/visemes.js');
// 'm/3:12' is taken for an "m" as well, but sounds different.
const voice = said => { const all = said.split(' ').flatMap(p => { const [w, n] = p.split(':'), [s, other = 0] = w.split('/'); return Array(+n).fill([s, +other]); });
  return {likely: all.map(([s]) => Float32Array.from(SOUNDS, x => Math.log(x === s ? .9 : .1/(SOUNDS.length - 1)))), bands: all.map(([s, other]) => Float32Array.from({length: 21}, (_, i) => i === 20 ? 0 : Math.sin(i*(SOUNDS.indexOf(s) + 1) + other)*3))}; };
const listen = (text, said, how = {}) => follow(named(visemes(text, true).marks), voice(said), text, how);
test('her lips go by what is heard, however far off the times that came with the voice are', () => {
  const text = 'مهم باب', said = 'sil:20 m:10 u:12 h:10 i:8 m:14 sil:20 b:8 a:20 b:8 sil:20';
  for (const off of [-.4, 0, .4]) {
    const {marks, again} = listen(text, said, {starts: [...text].map((_, i) => Math.max(0, .2 + i*.1 + off))}), at = c => marks.filter(m => m.char === c && !m.added).map(m => m.at)[0];
    assert.deepEqual(again, []); for (const [c, ms] of [[0, 200], [2, 600], [4, 940], [5, 1020], [6, 1220]]) assert.ok(Math.abs(at(c) - ms) <= 80, `${off}: letter ${c} at ${at(c)}, not ${ms}`);
    const track = heard(marks, 1500); assert.equal(kind(shapeAt(track, 650)), 'mbp'); assert.equal(kind(shapeAt(track, 350)), 'oo', 'the vowel that isn’t written'); assert.equal(kind(shapeAt(track, 850)), 'rest'); assert.match(kind(shapeAt(track, 1120)), /ah/);
  }
});
const LINE = {text: 'شمس تمشي، باب كبير، نوم سعيد.', a: 'sh:14 a:12 m:12 s:14 t:8 i:10 m:12 sh:14 i:14', b: 'b:10 a:20 b:10 k:8 a:8 b:10 i:20 r:12', c: 'n:12 u:22 m:14 s:14 a:8 gut:8 i:20 t:10'};
test('something the voice says twice is passed over, and what the line itself has twice is not', () => {
  const {text, a, b, c} = LINE, gap = 'sil:30', ms = said => said.split(' ').reduce((n, p) => n + p.split(':')[1]*10, 0), run = (...all) => listen(text, all.join(` ${gap} `)).again;
  assert.deepEqual(run(a, b, c), []);
  const [cut] = run(a, b, b, c), start = ms(a) + ms(b) + 600, end = start + ms(b); assert.ok(cut && cut.at > start - 300 && cut.at < start && cut.to >= end && cut.to < end + 300, JSON.stringify(cut));
  assert.equal(run(a, b, c, c)[0].to, null, 'nothing new comes after');
  assert.deepEqual(listen('شمس تمشي، باب كبير، باب كبير، نوم سعيد.', [a, b, b, c].join(` ${gap} `)).again, []);
  assert.deepEqual(run(a, b, b.replace(/:/g, '/2:'), c), [], 'other words that the network can’t tell from these');
});
test('numbers, which aren’t written as they are said, still move her lips with the voice', () => {
  const {marks} = listen('2026', 'sil:20 a:14 l:8 f:12 a:16 n:10 i:14 sil:20'); assert.ok(marks.some(m => m.shape === 'aa' && Math.abs(m.at - 200) < 60)); assert.ok(marks.some(m => m.shape === 'fv' && Math.abs(m.at - 420) < 60)); assert.equal(marks.at(-1).shape, 'rest');
});
test('hearing goes on from where it was when more of a sound arrives, and a hiss isn’t a vowel', () => {
  let seed = 1; const s = Float32Array.from({length: 44100}, (_, i) => { seed = seed*16807 % 2147483647; return i < 11025 || i > 33075 ? 0 : (seed/1073741824 - 1)*.2; });
  let was = 0; for (let i = 0; i < s.length; i++) { const x = s[i]; s[i] = x - was; was = x; }
  const all = hear(s, 44100), first = hear(s.slice(0, 22050), 44100), more = hear(s, 44100, first), best = z => SOUNDS[z.indexOf(Math.max(...z))];
  assert.equal(all.likely.length, 100); assert.equal(best(all.likely[8]), 'sil'); assert.ok(!['sil', 'a', 'i', 'u'].includes(best(all.likely[50])), best(all.likely[50]));
  all.likely.forEach((z, t) => z.forEach((v, i) => assert.ok(Math.abs(v - more.likely[t][i]) < 1e-3)));
});
test('the player passes over a repeat, and still waits between slow letters', async () => {
  const {Voice} = await import('../public/js/voice.js'), v = new Voice({onBeat() {}, onRefused() {}}); let lines; v.use({onLine(f) { lines = f; }, onPosition() {}});
  const text = LINE.text, force = [...Array(25).fill(.8), ...Array(10).fill(0), ...Array(25).fill(.8), ...Array(10).fill(0), ...Array(25).fill(.8)], ear = {marks: named(visemes(text, true).marks), until: 3800, again: [{at: 1080, to: 2480}]};
  const run = more => { const sound = {force, from: 0, to: 3800, seconds: 3.8, ended: true, ear, ...more.sound}; v.turn = {beats: [{id: 'b1', spoken: text, plain: visemes(text, true), slowly: more.slowly}]}; lines({id: 'b1', sound}); nods = v.turn.beats[0].accents; return sound.holds; };
  let nods; assert.deepEqual(run({sound: {accents: [500, 1500, 2000, 2600]}}), [{at: 1080, to: 2480}]); assert.deepEqual(nods, [500, 2600], 'no nods for what is passed over');
  assert.deepEqual(run({}), [{at: 1080, to: 2480}]); assert.equal(run({sound: {ear: {...ear, again: []}}}), undefined);
  assert.deepEqual(run({slowly: true}).map(h => [h.at, h.to ?? 'waits']), [[1080, 2480], [2500, 'waits']]);
  assert.deepEqual(run({sound: {ended: false, ear: {...ear, again: [{at: 1080, to: null}]}}}), undefined, 'more may still come'); assert.equal(run({sound: {ear: {...ear, again: [{at: 2480, to: null}]}}})[0].to, 3800);
});

test('her mouth keeps moving through a long vowel, and lips that close stay closed', async () => {
  const {heard, glideAt, shapeAt} = await import('../public/js/visemes.js');
  const track = heard([{at: 0, shape: 'aa'}, {at: 400, shape: 'mbp'}, {at: 500, shape: 'aa'}], 900);
  const open = [20, 150, 260, 390].map(at => glideAt(track, at).open);
  assert.equal(new Set(open).size, 4); assert.ok(open[1] > open[0] && open[3] < open[2]*.8, open.join());
  assert.equal(glideAt(track, 450), shapeAt(track, 450)); assert.equal(glideAt(track, 950).open, 0);
});
