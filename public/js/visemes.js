// Turns text into a timed list of mouth shapes. The voice service gives no audio to
// the page, only how far through a line it is, so lips are driven from the spelling.
// Times are in units; the speaker learns how many milliseconds a unit lasts.
const SHAPE = {
  shut:  {open:0,   wide:0,   round:0},
  bite:  {open:.1,  wide:.2,  round:0},
  slim:  {open:.22, wide:.25, round:0},
  wide:  {open:.42, wide:.8,  round:0},
  mid:   {open:.55, wide:.3,  round:0},
  big:   {open:.95, wide:.1,  round:0},
  o:     {open:.65, wide:0,   round:.65},
  oo:    {open:.32, wide:0,   round:1},
  rest:  {open:0,   wide:0,   round:0},
};
const RULES = [
  [/^(oo|ou|ew|wh)/, 'oo', 1.7], [/^(ee|ea|ie|ey)/, 'wide', 1.8], [/^(ai|ay|ei)/, 'wide', 1.9],
  [/^(ow|oa|au|aw)/, 'o', 1.9], [/^(th|sh|ch|ck|ng|ph|gh)/, 'slim', 1.1],
  [/^e(?=[\s.,!?;:]|$)/, 'slim', .3],
  [/^[mbp]/, 'shut', 1], [/^[fv]/, 'bite', 1], [/^a/, 'big', 1.5], [/^o/, 'o', 1.5], [/^[uwq]/, 'oo', 1.3],
  [/^e/, 'mid', 1.2], [/^[iy]/, 'wide', 1.2], [/^[rlntdszkgcjxh]/, 'slim', .9],
  [/^\d/, 'mid', 4],
  [/^[بم]/, 'shut', 1.4], [/^ف/, 'bite', 1.4], [/^[اآأىعحهة]/, 'big', 1.9], [/^و/, 'oo', 1.9], [/^[يإئ]/, 'wide', 1.9], [/^\p{Script=Arabic}/u, 'slim', 1.6],
  [/^[.!?؟…]+/, 'rest', 4], [/^[,;:،؛–—]/, 'rest', 2.6], [/^\s+/, null, .3],
  [/^\p{L}/u, 'mid', 1.3],
];

export function visemes(text) {
  const src = text.toLowerCase(), out = [];
  let at = 0;
  for (let i = 0; i < src.length;) {
    const rest = src.slice(i, i + 12);
    const rule = RULES.find(([re]) => re.test(rest));
    if (!rule) { i += 1; continue; }
    const len = rest.match(rule[0])[0].length;
    if (rule[1]) out.push({at, char: i, shape: SHAPE[rule[1]]});
    at += rule[2]; i += len;
  }
  // The pause after the last word is not part of the sound we time.
  const tail = src.match(/[.!?؟…]+\s*$/) ? 3.4 : 0;
  return {marks: out, total: Math.max(1, at - tail)};
}

export function shapeAt({marks, total}, at) {
  if (at < 0 || at >= total || !marks.length) return SHAPE.rest;
  let lo = 0, hi = marks.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (marks[m].at <= at) lo = m; else hi = m - 1; }
  return marks[lo].shape;
}

// Fits mouth shapes to real sound. `starts` holds the second each character begins, when
// the voice service reports it; otherwise the shapes are spread between `from` and `to`.
export function retime({marks, total}, {starts, from, to}) {
  const ms = m => starts?.[m.char] !== undefined ? starts[m.char]*1000 : from + m.at/total*(to - from);
  return {marks: marks.map(m => ({...m, at: ms(m)})), total: to, ms: true};
}
