// Turns text into a timed list of mouth shapes. The voice service gives no audio to
// the page, only how far through a line it is, so lips are driven from the spelling.
// Times are in units; the speaker learns how many milliseconds a unit lasts.
// photos: how much of each mouth photo to show. open: how much effort his face shows.
const SHAPE = {
  rest: {open:0,   photos:{}},
  mbp:  {open:.05, photos:{mbp:1}},
  fv:   {open:.1,  photos:{fv:.9}},
  th:   {open:.2,  photos:{th:.75}},
  sz:   {open:.15, photos:{sz:.75}},
  sh:   {open:.2,  photos:{sh:.9}},
  l:    {open:.3,  photos:{l:.7}},
  tdn:  {open:.2,  photos:{tdn:.75}},
  r:    {open:.25, photos:{r:.85}},
  kg:   {open:.3,  photos:{kg:.75}},
  gut:  {open:.5,  photos:{gut:.9}},       // خ غ ح ع
  h:    {open:.35, photos:{eh:.6}},
  eh:   {open:.45, photos:{eh:.95}},
  ee:   {open:.35, photos:{ee:.95}},
  ah:   {open:.95, photos:{ah:.92}},
  aa:   {open:.7,  photos:{ah:.62, gut:.25}},
  oh:   {open:.65, photos:{oh:.9}},
  oo:   {open:.35, photos:{oo:.95}},
  w:    {open:.25, photos:{w:.95}},
};
const RULES = [
  [/^eau/, 'oh', 1.7], [/^(oo|ou|ew)/, 'oo', 1.7], [/^(ee|ea|ie|ey)/, 'ee', 1.8], [/^(ai|ay|ei)/, 'eh', 1.9], [/^wh/, 'w', 1.2],
  [/^(ow|oa|au|aw)/, 'oh', 1.9], [/^(sh|ch)/, 'sh', 1.2], [/^th/, 'th', 1.1], [/^ph/, 'fv', 1], [/^(ck|ng|gh)/, 'kg', 1],
  [/^e(?=[\s.,!?;:]|$)/, 'eh', .3],
  [/^[mbp]/, 'mbp', 1], [/^[fv]/, 'fv', 1], [/^a/, 'ah', 1.5], [/^o/, 'oh', 1.5], [/^w/, 'w', 1.1], [/^[uq]/, 'oo', 1.3],
  [/^e/, 'eh', 1.2], [/^[iy]/, 'ee', 1.2], [/^r/, 'r', .9], [/^l/, 'l', .9], [/^[ntd]/, 'tdn', .9], [/^[szx]/, 'sz', .9],
  [/^[kgc]/, 'kg', .9], [/^j/, 'sh', 1], [/^h/, 'h', .8],
  [/^\d/, 'eh', 4],
  [/^[بمپ]/, 'mbp', 1.4], [/^[فڤ]/, 'fv', 1.4], [/^[اآأى]/, 'aa', 1.9], [/^[خغحع]/, 'gut', 1.7], [/^[هةء]/, 'h', 1.3],
  [/^و/, 'oo', 1.9], [/^[يإئ]/, 'ee', 1.9], [/^[ثذظ]/, 'th', 1.5], [/^[سصز]/, 'sz', 1.6], [/^[شجچ]/, 'sh', 1.6],
  [/^ل/, 'l', 1.4], [/^ر/, 'r', 1.4], [/^[تدطضن]/, 'tdn', 1.5], [/^[كقگ]/, 'kg', 1.5], [/^[\u064B-\u0652\u0640]/, null, .2],
  // Urdu's own letters
  [/^[ٹڈں]/, 'tdn', 1.5], [/^ڑ/, 'r', 1.4], [/^ک/, 'kg', 1.5], [/^ی/, 'ee', 1.8], [/^ے/, 'eh', 1.8], [/^[ہھ]/, 'h', 1.1], [/^ژ/, 'sh', 1.6],
  [/^\p{Script=Arabic}/u, 'eh', 1.4],
  [/^[.!?؟…。！？।॥۔]+/, 'rest', 4], [/^[,;:،؛–—，、；：]/, 'rest', 2.6], [/^\s+/, null, .3],
  // Russian
  [/^[ая]/, 'ah', 1.5], [/^[оё]/, 'oh', 1.5], [/^[ую]/, 'oo', 1.5], [/^[еэ]/, 'eh', 1.3], [/^[иый]/, 'ee', 1.3], [/^[бпм]/, 'mbp', 1.1], [/^[вф]/, 'fv', 1],
  [/^[тдн]/, 'tdn', 1], [/^[сзц]/, 'sz', 1.1], [/^[шщжч]/, 'sh', 1.2], [/^л/, 'l', 1], [/^р/, 'r', 1], [/^[кгх]/, 'kg', 1], [/^[ьъ]/, null, .1],
  // Georgian
  [/^ა/, 'ah', 1.5], [/^ო/, 'oh', 1.5], [/^უ/, 'oo', 1.5], [/^ე/, 'eh', 1.3], [/^ი/, 'ee', 1.3], [/^[ბპფმ]/, 'mbp', 1.1], [/^ვ/, 'fv', 1],
  [/^[თტდნ]/, 'tdn', 1], [/^[სზცწძ]/, 'sz', 1.1], [/^[შჩჭჯჟ]/, 'sh', 1.2], [/^ლ/, 'l', 1], [/^რ/, 'r', 1], [/^[კგქ]/, 'kg', 1], [/^[ყხღ]/, 'gut', 1.2], [/^ჰ/, 'h', .9],
  // French
  [/^[àâ]/, 'ah', 1.5], [/^[ôœ]/, 'oh', 1.5], [/^[ùûü]/, 'oo', 1.4], [/^[îï]/, 'ee', 1.3], [/^ç/, 'sz', 1],
  // Spanish and Portuguese
  [/^[áãâ]/, 'ah', 1.5], [/^í/, 'ee', 1.3], [/^[óõ]/, 'oh', 1.5], [/^ú/, 'oo', 1.4], [/^ñ/, 'tdn', 1],
  // Hindi and Bengali. A consonant carries a short vowel of its own, unless another vowel or a mark of silence follows.
  ...[['कखगघङকখগঘঙ', 'kg'], ['चछजझशषচছজঝশষস', 'sh'], ['टठडढणतथदधनञটঠডঢণতথদধনঞৎ', 'tdn'], ['पफबभमপফবভম', 'mbp'], ['लল', 'l'], ['रড়ঢ়র', 'r'], ['स', 'sz'], ['वৱ', 'fv'], ['यযয়', 'ee'], ['हহ', 'h']].flatMap(([letters, shape]) => {
    return [[/[\u0900-\u097F]/gu, 'eh'], [/[\u0980-\u09FF]/g, 'oh']].flatMap(([script, vowel]) => {
      if (letters.search(script) < 0) return [];
      const one = `[${letters.match(script).join('').replace(/[\u093C\u09BC]/g, '')}][\u093C\u09BC]?`;
      return [[RegExp(`^${one}(?=[\u093E-\u094D\u09BE-\u09CD\\s.,!?।॥]|$)`), shape, 1], [RegExp(`^${one}`), [shape, vowel], 1.8]];
    });
  }),
  [/^[अआाঅআা]/, 'ah', 1.4], [/^[इईिीইঈিী]/, 'ee', 1.3], [/^[उऊुूউঊুূ]/, 'oo', 1.3], [/^[एऐेैএঐেৈ]/, 'eh', 1.4], [/^[ओऔोौওঔোৌ]/, 'oh', 1.5], [/^[ऋृঋৃ]/, 'r', 1], [/^[\u093C\u094D\u09BC\u09CD\u0900-\u0903\u0981-\u0983]/, null, .1],
  [/^\p{L}/u, 'eh', 1.3],
];
// Chinese writing doesn't show its sounds, so they come from a list, which only a page that needs it loads.
const HAN = new Map();
export function learn(list) { for (const [shapes, signs] of Object.entries(list)) for (const sign of signs) HAN.set(sign, shapes.split(' ')); }

// English words whose vowel isn't said as it is spelled: "I" and "hi" open wide and then spread, "now" ends rounded.
const SAID = Object.entries({
  'ah ee': 'i hi my by why bye guy try fly sky dry buy like time times fine nice five nine drive write while line life mine wife side wide white size price hide ride site quite guide inside online right might night light fight high tonight bright',
  'ah oo': 'out about our hour hours house sound sounds found around thousand count account amount loud round ground without how now down town allow power',
  oo: 'to do who into today tomorrow together two', ee: 'me we be he she',
}).flatMap(([shapes, words]) => words.split(' ').map(word => [word, shapes.split(' ')]));
const VOWEL = new Map(SAID), WHERE = {'ah ee': /igh|uy|[iy](?=[^aeiouy]*e?s?$)/, 'ah oo': /ou|ow/, oo: /wo|o/, ee: /e/};
// A letter on its own is said by its name.
const NAMES = Object.entries({ا: 'ألف', أ: 'ألف', ب: 'باء', ت: 'تاء', ث: 'ثاء', ج: 'جيم', ح: 'حاء', خ: 'خاء', د: 'دال', ذ: 'ذال', ر: 'راء', ز: 'زاي', س: 'سين', ش: 'شين', ص: 'صاد', ض: 'ضاد', ط: 'طاء', ظ: 'ظاء', ع: 'عين', غ: 'غين', ف: 'فاء', ق: 'قاف', ك: 'كاف', ل: 'لام', م: 'ميم', ن: 'نون', ه: 'هاء', و: 'واو', ي: 'ياء'})
  .map(([letter, name]) => [letter, [...name.replace(/ء$/, '')].map(c => RULES.find(([re]) => re.test(c))[1])]);
for (const [letter, name] of NAMES) VOWEL.set(letter, name);
for (const [letter, name] of Object.entries({b: 'mbp ee', c: 'sz ee', d: 'tdn ee', f: 'eh fv', g: 'sh ee', h: 'eh sh', j: 'sh eh', k: 'kg eh', l: 'eh l', m: 'eh mbp', n: 'eh tdn', p: 'mbp ee', q: 'kg oo', r: 'ah r', s: 'eh sz', t: 'tdn ee', u: 'ee oo', v: 'fv ee', w: 'tdn ah mbp oo', x: 'eh sz', z: 'sz eh'})) VOWEL.set(letter, name.split(' '));
// Russian letters too, but only in a row of them, since "в", "с" and "к" are words of their own.
const RUSSIAN = new Map(Object.entries({б: 'mbp eh', в: 'fv eh', г: 'kg eh', д: 'tdn eh', е: 'ee eh', ё: 'ee oh', ж: 'sh eh', з: 'sz eh', к: 'kg ah', л: 'eh l', м: 'eh mbp', н: 'eh tdn', п: 'mbp eh', р: 'eh r', с: 'eh sz', т: 'tdn eh', ф: 'eh fv', х: 'kg ah', ц: 'sz eh', ч: 'sh eh', ш: 'sh ah', щ: 'sh ah', ю: 'ee oo', я: 'ee ah'}).map(([letter, name]) => [letter, name.split(' ')]));
function spoken(src) {
  const row = (src.match(/(?<!\p{L})[а-яё](?!\p{L})/gu) ?? []).length > 3;
  const at = new Map(), put = (i, len, shapes) => at.set(i, [null, shapes.length > 1 ? shapes : shapes[0], shapes.length > 1 ? 2 : 1.5, len]);
  for (const {0: word, index} of src.matchAll(/\p{L}+/gu)) {
    if (word === 'ai') { put(index, 1, ['eh', 'ee']); put(index + 1, 1, ['ah', 'ee']); continue; }
    if (row && RUSSIAN.has(word)) { put(index, 1, RUSSIAN.get(word)); continue; }
    if (word.length === 1 && word !== 'i') { if (VOWEL.has(word) && !/['’]/.test(src[index - 1] ?? '') && !/['’]/.test(src[index + 1] ?? '')) put(index, 1, VOWEL.get(word)); continue; }
    const shapes = VOWEL.get(word), m = shapes && word.match(WHERE[shapes.join(' ')]); if (m) put(index + m.index, m[0].length, shapes);
    // A silent e at the end keeps the lips where they are.
    if (/^[a-z]*[aiouy][a-z]*[a-z]e$/.test(word) && !/[aiouy]e$/.test(word)) at.set(index + word.length - 1, [null, null, .1, 1]);
  }
  return at;
}

// With `fine`, words come before spelling.
export function visemes(text, fine = false) {
  const src = text.toLowerCase(), out = [], known = fine ? spoken(src) : null;
  let at = 0;
  for (let i = 0; i < src.length;) {
    const rest = src.slice(i, i + 12);
    const han = HAN.get(src[i]), rule = known?.get(i) ?? (han ? [/^./, han, 3] : RULES.find(([re]) => re.test(rest)));
    if (!rule) { i += 1; continue; }
    const len = rule[3] ?? rest.match(rule[0])[0].length;
    if (Array.isArray(rule[1])) rule[1].forEach((shape, j, all) => out.push({at: at + rule[2]*j/all.length, char: i, part: j/all.length, shape: SHAPE[shape]}));
    else if (rule[1]) out.push({at, char: i, shape: SHAPE[rule[1]]});
    at += rule[2]; i += len;
  }
  // The pause after the last word is not part of the sound we time.
  const tail = src.match(/[.!?؟…。！？।॥۔]+\s*$/) ? 3.4 : 0;
  return {marks: out, total: Math.max(1, at - tail)};
}

export function shapeAt({marks, total}, at) {
  if (at < 0 || at >= total || !marks.length) return SHAPE.rest;
  let lo = 0, hi = marks.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (marks[m].at <= at) lo = m; else hi = m - 1; }
  return marks[lo].shape;
}

// A mouth in talk is never still: a vowel opens, passes its widest and begins to close, and before it is over the lips are
// on their way to the next shape. The same as shapeAt(), with that added. Lips that must be seen to close stay as they are.
const SHUT = new Set([SHAPE.mbp, SHAPE.fv]);
export function glideAt(track, at) {
  const shape = shapeAt(track, at); if (shape === SHAPE.rest || SHUT.has(shape) || !track.ms) return shape;
  const {marks, total} = track; let lo = 0, hi = marks.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (marks[m].at <= at) lo = m; else hi = m - 1; }
  const from = marks[lo].at, next = marks[lo + 1], long = Math.max(60, (next?.at ?? total) - from), p = Math.min(1, (at - from)/long);
  // The longer it lasts the more it moves; a short one is over before it could. A closing lip is always met half way.
  const much = Math.min(1, long/260), size = 1 - much*(.42*Math.abs(p - .38)/.62 + (long > 420 ? .14*Math.sin((at - from)/58) : 0)), on = p > .5 ? (SHUT.has(next?.shape) ? .6 : .5*much)*((p - .5)/.5)**2 : 0, photos = {};
  for (const [k, v] of Object.entries(shape.photos)) photos[k] = v*size*(1 - on);
  if (next) for (const [k, v] of Object.entries(next.shape.photos)) photos[k] = (photos[k] ?? 0) + v*on;
  return {open: shape.open*size*(1 - on) + (next?.shape.open ?? 0)*on, photos};
}

// Lips can't take a new shape for every letter, and people don't try to: they hit the ones that
// show and slide past the rest. Each shape is held about this long, in ms.
const HOLD = 120, CLOSURE = 70;
const SHOWS = {mbp:3, fv:3, oo:2, w:2, oh:2, ah:2, aa:2, ee:1.5, sh:1.5, gut:1.5, eh:1};
const NAME = new Map(Object.entries(SHAPE).map(([name, shape]) => [shape, name]));
const weight = m => SHOWS[NAME.get(m.shape)] ?? .5;

function calm(marks, most = HOLD) {
  const kept = [];
  for (const m of marks) {
    const last = kept.at(-1);
    if (!last || m.shape === SHAPE.rest) { kept.push(m); continue; }
    if (m.shape === last.shape) continue;
    // Lips must be seen to close for م and ب, so that shape may come and go sooner.
    const hold = weight(m) === 3 || weight(last) === 3 ? CLOSURE : most;
    if (m.at - last.at >= hold || last.shape === SHAPE.rest) kept.push(m);
    else if (weight(m) > weight(last)) { kept.pop(); if (kept.at(-1)?.shape !== m.shape) kept.push({...m, at: last.at}); }
  }
  return kept;
}

// Fits mouth shapes to real sound. `starts` holds the second each character begins, when
// the voice service reports it; otherwise the shapes are spread between `from` and `to`.
export function retime({marks, total}, {starts, from, to, force, lead}, text) {
  // A letter with more than one shape spreads them over its time.
  const ms = m => starts ? (starts[m.char] + (m.part ? m.part*Math.min(.3, (starts[m.char + 1] ?? starts[m.char] + .2) - starts[m.char]) : 0))*1000 : from + m.at/total*(to - from);
  // While the sound is still arriving, only the letters timed so far count.
  const timed = marks.filter(m => !starts || starts[m.char] !== undefined).map(m => ({...m, at: ms(m)}));
  return {marks: text && starts && force ? calm(listen(timed, starts, force, text, lead), 95) : calm(timed), total: to, ms: true};
}

// The same, from what was heard in the voice (see her-ear.js), which gets shapes by name and gives them back so.
export const named = marks => marks.map(({shape, ...m}) => ({...m, shape: NAME.get(shape)}));
export const heard = (marks, total) => ({marks: calm(marks.map(m => ({...m, shape: SHAPE[m.shape]})), 95), total, ms: true});

// What the spelling leaves out, from the sound itself. Arabic doesn't write its short vowels, so lips led by letters stay
// nearly shut on "مُهم" while the voice is at its loudest. And where the voice stops, so do they.
const VOWELS = new Set(['aa', 'ah', 'eh', 'ee', 'oh', 'oo', 'w', 'gut'].map(k => SHAPE[k])), BIN = 40, QUIET = .06;

// Where the voice stops for a moment, as [from, to] in ms. A quiet piece or two is only a "t" or a "k".
export function pauses(force) {
  const all = [];
  force.forEach((f, k) => { if (f >= QUIET) return; const last = all.at(-1); if (last?.[1] === k) last[1]++; else all.push([k, k + 1]); });
  return all.filter(([a, b]) => b - a >= 3).map(([a, b]) => [a*BIN, b*BIN]);
}

function listen(marks, starts, force, text, lead = 0) {
  const loud = (a, b) => { const all = force.slice(Math.floor(a/BIN), Math.max(Math.floor(a/BIN) + 1, Math.ceil(b/BIN))); return all.length ? all.reduce((x, y) => x + y, 0)/all.length : 0; };
  const end = force.length*BIN, still = pauses(force), all = starts.length >= text.length;
  // The stretches of voice between the pauses, and the words said in each.
  const runs = []; let from = 0;
  for (const [a, b] of [...still, [end, end]]) { if (a > from) runs.push({from, to: a, words: []}); from = b; }
  const words = [], stops = [];      // a comma can be too short for a pause, and her lips still come together
  marks.forEach((m, i) => {
    if (m.shape === SHAPE.rest) { const k = Math.floor(m.at/BIN); if (Math.min(force[k] ?? 0, force[k + 1] ?? 0) < .15 && marks[i + 1]?.at - m.at < 300) stops.push(m.at); return; }
    const last = words.at(-1);
    if (last && !/[^\p{L}\p{M}\p{N}'’]/u.test(text.slice(last.at(-1).char, m.char))) last.push(m); else words.push([m]);
  });
  // The times given for a word can fall in the pause before it. It is said when the voice is next heard.
  let n = 0;
  words.forEach(w => {
    let k = runs.findIndex(r => w[0].at < r.to - BIN); if (k < 0) k = runs.length - 1; if (k < 0) return;
    if (runs[k].from > w[0].at + BIN && k <= n && runs[n + 1] && runs[n].words.some(o => o.moved)) k = n + 1;     // two of them in one pause
    n = Math.max(k, n); const run = runs[n]; w.moved = run.from > w[0].at + BIN || w[0].at >= run.to - BIN; run.words.push(w);
  });
  const fit = (w, a, b) => { const s = w[0].at, long = Math.max(w.at(-1).at - s, 1)*(1 + 1/w.length); return w.map(m => ({...m, at: a + (m.at - s)*Math.min((b - a)/long, 3)})); };
  const out = []; let said = null;
  runs.forEach((run, r) => {
    let here = run.words.flatMap((w, i) => {
      if (!w.moved) return w;
      const next = run.words.slice(i + 1).find(o => !o.moved)?.[0].at ?? run.to, over = w.at(-1).at > run.from + BIN;      // it may run on past the pause
      const share = (next - run.from)/run.words.filter(o => o.moved).length, a = run.from + share*i;
      return fit(w, a, over ? Math.max(a + BIN, Math.min(next, w.at(-1).at + 120)) : a + share);
    }).sort((a, b) => a.at - b.at);
    const known = run.to < end || all;
    // A voice with no words to it: it says the last ones again, as a voice service sometimes does, so her lips do too.
    if (!here.length && known && run.from >= lead && run.to - run.from >= 160 && loud(run.from, run.to) > .2) here = said ? fit(said, run.from, run.to) : [{at: run.from, char: 0, shape: SHAPE.eh}];
    else if (here.length && here[0].at - run.from > 200 && run.from >= lead && loud(run.from, here[0].at) > .25) here.unshift({at: run.from, char: here[0].char, shape: SHAPE.eh});
    if (run.words.length) said = run.words.at(-1);
    here.forEach((m, i) => {
      out.push(m); if (VOWELS.has(m.shape)) return;
      const next = here[i + 1], until = Math.min(next?.at ?? run.to, run.to), arabic = /\p{Script=Arabic}/u.test(text[m.char]), gap = until - m.at;
      if (!next && !known || gap < (arabic ? 95 : 130) || arabic && next && VOWELS.has(next.shape) && gap < 150) return;
      const how = loud(m.at + CLOSURE, until); if (how < .25 || !next && gap < 200 && i) return;       // the end of a word may well be a consonant
      out.push({at: m.at + CLOSURE, char: m.char, shape: how > .6 ? SHAPE.aa : SHAPE.eh, added: true});
    });
    // "تمر", "صقر", "ضب": no letter for a vowel at all, and too quick for the gaps to show one. It is where the word is loudest.
    here.forEach((m, i) => {
      if (i && !/[^\p{L}\p{M}]/u.test(text.slice(here[i - 1].char, m.char)) || !/\p{Script=Arabic}/u.test(text[m.char])) return;
      let j = i + 1; while (j < here.length && !/[^\p{L}\p{M}]/u.test(text.slice(here[j - 1].char, here[j].char))) j++;
      const until = Math.min(here[j]?.at ?? run.to, run.to), own = out.filter(o => o.at >= m.at && o.at < until);
      if (j - i < 2 || !here[j] && !known || until - m.at < 180 || here.slice(i, j).some(o => VOWELS.has(o.shape))) return;
      let top = 0, peak = m.at; for (let t = m.at + BIN; t < until; t += BIN) { const f = force[Math.floor(t/BIN)] ?? 0; if (f > top) { top = f; peak = t; } }
      if (top < .25) return;
      // One put in a gap above can be over before the voice gets there.
      own.filter(o => o.added).forEach(o => out.splice(out.indexOf(o), 1));
      const at = Math.max(m.at + CLOSURE, Math.min(peak - 60, until - 180));
      // What comes after the vowel waits for it.
      own.filter(o => o !== m && !o.added && o.at < at + 110).forEach((o, k) => { o.at = at + 110 + 60*k; });
      out.push({at, char: m.char, shape: SHAPE.aa});
    });
    if (r < runs.length - 1 || run.to < end) out.push({at: run.to, shape: SHAPE.rest});
  });
  for (const at of stops) if (runs.some(r => at > r.from + 200 && at < r.to) && out.some(m => m.at > at && m.at < at + 300 && m.shape !== SHAPE.rest)) out.push({at, shape: SHAPE.rest});
  if (still[0]?.[0] === 0) out.unshift({at: 0, shape: SHAPE.rest});
  return out.sort((a, b) => a.at - b.at);
}
