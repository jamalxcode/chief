// Words, wherever their edges are. Chinese puts no spaces between them, and in Hindi and Bengali the vowels are
// signs of their own beside the letters. Everything else is taken as it always was.
const HAN = /\p{Script=Han}/u, INDIC = '\\u0900-\\u0963\\u0980-\\u09E3';
const signs = `(?=[${INDIC}])[\\p{L}\\p{M}]`, WORD = new RegExp(`(?:${signs}|[\\p{L}\\p{N}])+`, 'gu');
// The same Hindi or Bengali letter can be written in two ways, and carry joiners nobody sees.
const even = text => text.replace(new RegExp(`[${INDIC}\\u200C\\u200D]+`, 'gu'), run => /[\u0900-\u09E3]/.test(run) ? run.normalize('NFC').replace(/[\u200C\u200D]/g, '') : run);
// A Chinese word is about one and a half signs.
const PER_WORD = 1.6;

// How many words there are.
export function count(text) {
  if (!HAN.test(text)) return text.split(/\s+/).length;
  const han = text.match(/\p{Script=Han}/gu).length, others = text.replace(/\p{Script=Han}+/gu, ' ').match(WORD)?.length ?? 0;
  return Math.ceil(han/PER_WORD) + others;
}

// What was said without its marks, and whether two versions of it differ only in those.
export const bare = text => (even(text.toLowerCase()).match(WORD) ?? []).join(' ').replace(/(?<=\p{Script=Han}) (?=\p{Script=Han})/gu, '');
export const sameWords = (a, b) => bare(a) === bare(b);

// One piece per word, or per sign in Chinese.
const pieces = t => (even(t.toLowerCase().replace(/\[[^\]]*\]/g, ' ').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/چ/g, 'ج').replace(/گ/g, 'ق'))
  .match(WORD) ?? []).flatMap(w => HAN.test(w) ? w.match(/\p{Script=Han}|[^\p{Script=Han}]+/gu) : [w]);
const pairs = w => { const p = []; for (let i = 0; i < w.length - 1; i++) p.push(w.slice(i, i + 2)); return p; };
const near = (a, b) => { if (a === b) return true; const x = pairs(a), y = pairs(b); return a.length > 3 && b.length > 3 && 2*x.filter(p => y.includes(p)).length/(x.length + y.length) >= .6; };

// Whether what the microphone heard is his own voice. `lately` is all he said, `end` the last line of it. Hearing is
// never exact, so words that are nearly the same count too. `yours`: it was as loud and close as you are, so it is
// his only if it is his to the word. `over`: it began while he talked or just after, so a single word can be his.
export function isEcho(said, lately, end, {yours, over} = {}) {
  const theirs = pieces(said), his = pieces(lately.join(' ')), mine = [...new Set(his)], han = theirs.some(w => HAN.test(w));
  // Chinese signs are few and common, so one counts only beside a neighbour it also had when he said it.
  const beside = han && new Set(his.slice(1).map((w, i) => his[i] + w));
  const heard = (w, i) => HAN.test(w) ? beside.has(theirs[i - 1] + w) || beside.has(w + theirs[i + 1]) : mine.some(m => near(w, m));
  if ((han ? count(said) : theirs.length) >= 3) return theirs.filter(heard).length/theirs.length > (yours ? .95 : .75);
  if (!theirs.length || yours || !over) return false;
  const last = pieces(end);
  if (han) return last.slice(-5).join('').includes(theirs.join(''));
  return theirs.every(w => last.slice(-3).includes(w));
}
