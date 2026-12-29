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

export function visemes(text) {
  const src = text.toLowerCase(), out = [];
  let at = 0;
  for (let i = 0; i < src.length;) {
    const rest = src.slice(i, i + 12);
    const han = HAN.get(src[i]), rule = han ? [/^./, han, 3] : RULES.find(([re]) => re.test(rest));
    if (!rule) { i += 1; continue; }
    const len = rest.match(rule[0])[0].length;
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

function calm(marks) {
  const kept = [];
  for (const m of marks) {
    const last = kept.at(-1);
    if (!last || m.shape === SHAPE.rest) { kept.push(m); continue; }
    if (m.shape === last.shape) continue;
    // Lips must be seen to close for م and ب, so that shape may come and go sooner.
    const hold = weight(m) === 3 || weight(last) === 3 ? CLOSURE : HOLD;
    if (m.at - last.at >= hold || last.shape === SHAPE.rest) kept.push(m);
    else if (weight(m) > weight(last)) { kept.pop(); if (kept.at(-1)?.shape !== m.shape) kept.push({...m, at: last.at}); }
  }
  return kept;
}

// Fits mouth shapes to real sound. `starts` holds the second each character begins, when
// the voice service reports it; otherwise the shapes are spread between `from` and `to`.
export function retime({marks, total}, {starts, from, to}) {
  // A letter with more than one shape spreads them over its time.
  const ms = m => starts ? (starts[m.char] + (m.part ? m.part*Math.min(.3, (starts[m.char + 1] ?? starts[m.char] + .2) - starts[m.char]) : 0))*1000 : from + m.at/total*(to - from);
  // While the sound is still arriving, only the letters timed so far count.
  return {marks: calm(marks.filter(m => !starts || starts[m.char] !== undefined).map(m => ({...m, at: ms(m)}))), total: to, ms: true};
}
