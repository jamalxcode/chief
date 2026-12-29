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
function spoken(src) {
  const at = new Map(), put = (i, len, shapes) => at.set(i, [null, shapes.length > 1 ? shapes : shapes[0], shapes.length > 1 ? 2 : 1.5, len]);
  for (const {0: word, index} of src.matchAll(/\p{L}+/gu)) {
    if (word === 'ai') { put(index, 1, ['eh', 'ee']); put(index + 1, 1, ['ah', 'ee']); continue; }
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
export function retime({marks, total}, {starts, from, to, force}, text) {
  // A letter with more than one shape spreads them over its time.
  const ms = m => starts ? (starts[m.char] + (m.part ? m.part*Math.min(.3, (starts[m.char + 1] ?? starts[m.char] + .2) - starts[m.char]) : 0))*1000 : from + m.at/total*(to - from);
  // While the sound is still arriving, only the letters timed so far count.
  const timed = marks.filter(m => !starts || starts[m.char] !== undefined).map(m => ({...m, at: ms(m)}));
  return {marks: text && starts && force ? calm(listen(timed, starts, force, text), 95) : calm(timed), total: to, ms: true};
}

// What the spelling leaves out, from the sound itself. Arabic doesn't write its short vowels, so lips led by letters stay
// nearly shut on "مُهم" while the voice is at its loudest. And where the voice stops, so do they.
const VOWELS = new Set(['aa', 'ah', 'eh', 'ee', 'oh', 'oo', 'w', 'gut'].map(k => SHAPE[k])), BIN = 40, QUIET = .06;
function listen(marks, starts, force, text) {
  const loud = (a, b) => { const all = force.slice(Math.floor(a/BIN), Math.max(Math.floor(a/BIN) + 1, Math.ceil(b/BIN))); return all.length ? all.reduce((x, y) => x + y, 0)/all.length : 0; };
  const out = [];
  marks.forEach((m, i) => {
    out.push(m);
    const next = marks[i + 1]; if (!next || m.shape === SHAPE.rest || VOWELS.has(m.shape)) return;
    const arabic = /\p{Script=Arabic}/u.test(text[m.char]), gap = next.at - m.at, hold = CLOSURE;
    if (gap < (arabic ? 95 : 130) || arabic && VOWELS.has(next.shape) && gap < 150) return;
    const how = loud(m.at + hold, next.at); if (how < .25) return;
    out.push({at: m.at + hold, char: m.char, shape: how > .6 ? SHAPE.aa : SHAPE.eh});
  });
  // Three quiet pieces in a row are a pause. A single one is only a "t" or a "k".
  const pauses = [];
  force.forEach((f, k) => { if (f >= QUIET) return; const last = pauses.at(-1); if (last?.[1] === k) last[1]++; else pauses.push([k, k + 1]); });
  const still = pauses.filter(([a, b]) => b - a >= 3).map(([a, b]) => [a*BIN, b*BIN]);
  return [...out.filter(m => !still.some(([a, b]) => m.at >= a && m.at < b - BIN)), ...still.map(([at]) => ({at, shape: SHAPE.rest}))].sort((a, b) => a.at - b.at);
}
