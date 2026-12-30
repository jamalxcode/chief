// Hears which sound is being said at each moment of Noura's voice, so that her lips can go by the voice itself. The times
// ElevenLabs gives for her letters can be off by up to 0.4 s, and she then looks dubbed.
// A very small network, taught on her own voice only: 20 bands of the sound and its loudness, 9 moments 20 ms apart.
import {NET} from './her-ear-net.js';

export const SOUNDS = NET.classes, HOP = 10;       // ms from one answer to the next
const BANDS = 20, SIZE = BANDS + 1, WIDE = NET.hidden, IN = SIZE*(NET.ctx + 1), OUT = SOUNDS.length;
const read = ([scale, text]) => Float32Array.from(atob(text), c => (c.charCodeAt(0) << 24 >> 24)*scale);
const W1 = read(NET.w1), B1 = read(NET.b1), W2 = read(NET.w2), B2 = read(NET.b2);

const mel = f => 1127*Math.log(1 + f/700), kits = new Map();
// What is needed to split a sound into bands, made once for each sample rate.
function kit(rate) {
  if (kits.has(rate)) return kits.get(rate);
  const win = Math.round(rate*.025), n = 2 ** Math.ceil(Math.log2(win)), half = n/2, lo = mel(100), hi = mel(Math.min(7600, rate/2 - 100));
  const edge = i => lo + (hi - lo)*i/(BANDS + 1), bands = [];
  for (let b = 0; b < BANDS; b++) {
    const all = []; let sum = 0;
    for (let k = 0; k <= half; k++) { const m = mel(k*rate/n), w = Math.min((m - edge(b))/(edge(b + 1) - edge(b)), (edge(b + 2) - m)/(edge(b + 2) - edge(b + 1))); if (w > 0) { all.push([k, w]); sum += w; } }
    bands.push(all.map(([k, w]) => [k, w/sum]));
  }
  const made = {win, n, bands, from: Math.ceil(90/(rate/n)), upTo: Math.min(half, Math.round(8000/(rate/n))),
    hann: Float64Array.from({length: win}, (_, i) => .5 - .5*Math.cos(2*Math.PI*i/(win - 1))),
    cos: Float64Array.from({length: half}, (_, i) => Math.cos(2*Math.PI*i/n)), sin: Float64Array.from({length: half}, (_, i) => Math.sin(2*Math.PI*i/n))};
  kits.set(rate, made); return made;
}
function fft(re, im, {n, cos, sin}) {
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) for (let i = 0, step = n/len; i < n; i += len) for (let k = 0; k < len/2; k++) {
    const a = i + k, b = a + len/2, c = cos[k*step], s = -sin[k*step], x = re[b]*c - im[b]*s, y = re[b]*s + im[b]*c;
    re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
  }
}

// For each 10 ms, how likely each of SOUNDS is, as a logarithm. `before` is the answer for the first part of the same
// sound, whose work is not done twice.
export function hear(samples, rate, before) {
  const k = kit(rate), hop = rate/100, count = Math.floor(samples.length/hop), kept = before?.bands.slice(0, Math.max(0, before.bands.length - 12)) ?? [], bands = kept;
  // The bands were set at 16,000 samples a second: a louder count of samples is taken back to that.
  const re = new Float64Array(k.n), im = new Float64Array(k.n), scale = (400/k.win) ** 2, power = new Float64Array(k.n/2 + 1);
  for (let f = bands.length; f < count; f++) {
    const at = Math.round(f*hop + hop/2 - k.win/2); re.fill(0); im.fill(0);
    for (let i = 0; i < k.win; i++) re[i] = (samples[at + i] ?? 0)*k.hann[i];
    fft(re, im, k);
    let sum = 0; for (let i = 0; i <= k.n/2; i++) { power[i] = (re[i]*re[i] + im[i]*im[i])*scale; if (i >= k.from && i <= k.upTo) sum += power[i]; }
    const row = new Float32Array(SIZE); k.bands.forEach((b, i) => { let v = 0; for (const [j, w] of b) v += power[j]*w; row[i] = Math.log(v + 1e-6); });
    row[BANDS] = Math.log(sum/(k.upTo - k.from + 1) + 1e-6); bands.push(row);
  }
  const top = bands.map(b => b[BANDS]).sort((a, b) => a - b)[Math.floor(count*.95)] ?? 0, likely = [], x = new Float32Array(IN), h = new Float32Array(WIDE);
  const mid = NET.ctx;
  for (let f = 0; f < count; f++) {
    for (let c = 0; c <= mid; c++) { const row = bands[Math.max(0, Math.min(count - 1, f - mid + c*2))]; for (let i = 0; i < SIZE; i++) { const j = c*SIZE + i; x[j] = (Math.max(-9, row[i] - top)/3 - NET.mu[j])/NET.sd[j]; } }
    for (let j = 0; j < WIDE; j++) { let v = B1[j]; for (let i = 0; i < IN; i++) v += x[i]*W1[i*WIDE + j]; h[j] = Math.tanh(v); }
    const z = new Float32Array(OUT); let max = -Infinity;
    for (let o = 0; o < OUT; o++) { let v = B2[o]; for (let j = 0; j < WIDE; j++) v += h[j]*W2[j*OUT + o]; z[o] = v; if (v > max) max = v; }
    let sum = 0; for (let o = 0; o < OUT; o++) sum += Math.exp(z[o] - max); const all = max + Math.log(sum); for (let o = 0; o < OUT; o++) z[o] -= all;
    likely.push(z);
  }
  return {bands, likely};
}

// Which sounds each mouth shape can stand for, and the letters that are clearer than their shape.
const AS = {mbp: 'm b', fv: 'f', th: 'th', sz: 's', sh: 'sh', l: 'l', tdn: 'n t', r: 'r', kg: 'k', gut: 'gut', h: 'h', eh: 'i a', ee: 'i', ah: 'a', aa: 'a', oh: 'u a', oo: 'u', w: 'u'};
const LETTERS = {م: 'm', ب: 'b', ن: 'n', ت: 't', د: 't', ط: 't', ض: 'th t', ظ: 'th t', ذ: 'th t', ث: 'th s', ق: 'k', ج: 'sh i', ة: 'a h', ه: 'h a', ء: 'gut', ئ: 'i gut', إ: 'i a', أ: 'a gut u', m: 'm', b: 'b', p: 'b', n: 'n', t: 't n', d: 't', x: 'k s', g: 'k sh', c: 'k s sh'};
const of = Object.fromEntries(SOUNDS.map((s, i) => [s, i])), VOWELS = ['a', 'i', 'u'].map(s => of[s]), STOPS = new Set(['b', 't', 'k'].map(s => of[s])), SOFT = new Set(['h', 'gut', 'eh', 'ee', 'ah', 'aa', 'oh', 'oo', 'w']);
const NEVER = -1e9;

// Walks through the line and the sound together, and says when each mouth shape is really heard. Vowels that aren't
// written are heard too. If she skips words or says some again, as a voice service sometimes does, so do her lips.
function walk(marks, likely, text, {starts, lead = 0}) {
  const arabic = c => /\p{Script=Arabic}/u.test(text[c] ?? ''), broken = (a, b) => /[^\p{L}\p{M}\p{N}'’]/u.test(text.slice(a, b));
  // One place to be for each letter, for a vowel after it where Arabic leaves it out, and for the quiet after a word.
  const at = [{quiet: true}]; let prev = null;
  for (const m of marks) {
    if (m.shape === 'rest') continue;
    const first = !prev || broken(prev.char, m.char);
    if (first && prev) { at.at(-1).ends = true; at.push({quiet: true, may: true}); }
    const name = m.shape, soft = SOFT.has(name), own = (m.part || !LETTERS[text[m.char]?.toLowerCase()] || marks.some(o => o !== m && o.char === m.char) ? AS[name] : LETTERS[text[m.char].toLowerCase()]).split(' ').map(s => of[s]);
    at.push({mark: m, own, first, skip: soft ? 3.6 : 12, stop: own.some(s => STOPS.has(s))});
    if (arabic(m.char) && !['aa', 'ee', 'oo'].includes(name)) at.push({mark: m, vowel: true, may: true});
    prev = m;
  }
  if (!prev) return null;
  at.at(-1).ends = true; at.push({quiet: true, may: true});
  const n = at.length, T = likely.length, heads = at.flatMap((s, i) => s.first ? [i] : []), wordOf = i => heads.findLastIndex(h => h <= i);
  let was = new Float64Array(n).fill(NEVER), now = new Float64Array(n); const from = Array.from({length: T}, () => new Int16Array(n));
  // How well a moment fits a place.
  const fits = (s, z) => s.quiet ? z[0] : s.vowel ? Math.max(...VOWELS.map(v => z[v])) - .3 : Math.max(...s.own.map(v => z[v]), s.stop ? z[0] - .7 : NEVER);
  // The times that came with the voice are only a hint, and count once a letter is far from them.
  const hint = (s, t) => { const said = s.mark && starts?.[s.mark.char]; return said === undefined || !s.mark ? 0 : -Math.min(6, Math.max(0, Math.abs(t*HOP/1000 - said) - .5)*4); };
  const CHANGE = -.8, JUMP = -110;
  for (let t = 0; t < T; t++) {
    // She only ever goes back after a pause.
    let still = t > 6; for (let k = t - 6; still && k < t; k++) still = likely[k][0] > -.7;
    let best = NEVER, end = 0; if (still) for (let i = 0; i < n; i++) if ((at[i].ends || at[i].quiet) && was[i] > best) { best = was[i]; end = i; }
    for (let i = 0; i < n; i++) {
      let v = t ? was[i] : i ? NEVER : 0, p = i;
      if (t) {
        // From the place before, or past the ones that may go unheard.
        for (let j = i - 1, cost = CHANGE + hint(at[i], t); j >= 0 && i - j < 9 && cost > -14; j--) { if (was[j] + cost > v) { v = was[j] + cost; p = j; } cost -= at[j].may ? 0 : at[j].skip ?? 0; }
        if (at[i].first && still && best + JUMP > v) { v = best + JUMP; p = end; }
      } else if (i === 1 || at[i].first && i < 3) v = CHANGE;
      now[i] = v + (t*HOP < lead ? i ? -7 : 0 : Math.max(-7, fits(at[i], likely[t]))); from[t][i] = p;
    }
    [was, now] = [now, was];
  }
  let i = was.indexOf(Math.max(...was)); const way = []; for (let t = T - 1; t >= 0; t--) { way[t] = i; i = from[t][i]; }
  const said = (a, b) => { let sum = 0, of = 0; for (let t = a; t < b; t++) if (likely[t][0] < -1 && t*HOP >= lead) { sum += Math.max(-7, fits(at[way[t]], likely[t])); of++; } return of ? sum/of : 0; };
  const out = [], hush = k => likely[k][0] > -.7;
  for (let t = 0; t < T;) {
    let e = t + 1; while (e < T && way[e] === way[t]) e++;
    const s = at[way[t]], ms = t*HOP, long = (e - t)*HOP;
    if (s.quiet) { if (long >= 100 || !t || e === T) out.push({at: ms, shape: 'rest'}); }
    else if (s.vowel) { if (long >= 30) { const sum = VOWELS.map(v => { let all = 0; for (let k = t; k < e; k++) all += Math.exp(likely[k][v]); return all; }), top = sum.indexOf(Math.max(...sum)); out.push({at: ms, char: s.mark.char, shape: ['aa', 'eh', 'oo'][top], added: true}); } }
    else {
      out.push({...s.mark, at: ms});
      // A vowel can hide in a letter that has none, as in the end of "حاء".
      if (!s.own.some(o => VOWELS.includes(o)) || ['h', 'gut'].includes(s.mark.shape)) for (let k = t; k < e; k++) {
        const top = VOWELS.findIndex(v => likely[k][v] > -.7); let q = k; while (top >= 0 && q < e && likely[q][VOWELS[top]] > -.7) q++;
        if (q - k >= 5) out.push({at: k*HOP, char: s.mark.char, shape: ['aa', 'eh', 'oo'][top], added: true}); k = Math.max(k, q - 1);
      }
    }
    // A letter can have a silence in it that is no comma. Only م and ب keep the lips shut through one.
    if (!s.quiet && s.mark.shape !== 'mbp') for (let k = t; k < e; k++) { let q = k; while (q < e && hush(q)) q++; if (q - k >= 12) out.push({at: (k + 4)*HOP, shape: 'rest'}); k = q; }
    t = e;
  }
  const backs = way.flatMap((w, t) => t && w < way[t - 1] ? [t] : []);
  return {marks: out, fit: said(0, T), backs};
}

// Where she says the same thing twice, though the line has it once. The two have to sound alike, piece by piece between the silences, for about a second at least.
function twice(likely, bands, text, backs, lead) {
  const quiet = likely.map(z => z[0] > -.7), parts = []; let hush = 99;
  quiet.forEach((q, t) => { if (t*HOP < lead) return; if (q) { hush++; return; } if (hush >= 9) parts.push([t, t + 1]); else parts.at(-1)[1] = t + 1; hush = 0; });
  if (parts.length < 2) return [];
  const words = text.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [], pairs = words.slice(1).map((w, i) => words[i] + ' ' + w), once = new Set(pairs).size === pairs.length && !words.some((w, i) => w === words[i + 1]);
  // To the network alone, the names of five letters in a row can pass for five others, so the sound itself has to match
  // too. It is about 1 apart between two sayings of a word, and 1.4 or more between two words.
  const unlike = (a, b) => { let sum = 0; for (let i = 0; i < BANDS; i++) sum += (bands[a][i] - bands[a][BANDS] - bands[b][i] + bands[b][BANDS]) ** 2; return Math.sqrt(sum/BANDS); };
  const real = likely.map(z => z.map(Math.exp)), apart = (a, b) => { let same = 0; for (let i = 0; i < OUT; i++) same += Math.min(real[a][i], real[b][i]); return Math.max(1 - same, unlike(a, b)/9); };
  // How many of the pieces from j on repeat what was said from i on.
  const same = (i, j) => {
    const a = parts[i][0], n = parts[j][0] - a; let was = new Float64Array(n).fill(1e9), cost = 0, count = 0, frames = 0, k = j;
    for (let t = parts[j][0], b = 0; k < parts.length; t++, b++) {
      const now = new Float64Array(n);
      for (let q = Math.max(0, (b >> 1) - 30); q < Math.min(n, b*2 + 30); q++) now[q] = apart(a + q, t) + Math.min(!q && !b ? 0 : 1e9, q ? was[q - 1] : 1e9, was[q] + .15, q > 1 ? was[q - 2] + .15 : 1e9);
      for (let q = 0; q < n; q++) if (!now[q]) now[q] = 1e9;
      was = now;
      if (t !== parts[k][1] - 1) continue;
      const all = Math.min(...was), long = t + 1 - (k > j ? parts[k - 1][1] : parts[j][0]);
      if ((all - cost)/long > .28 || all/(b + 1) > .25) break;
      cost = all; count++; frames += parts[k][1] - parts[k][0]; k++;
    }
    while (count && parts[j + count - 1][1] - parts[j + count - 1][0] < 12) count--;      // a click may belong to what comes next
    return {count, frames};
  };
  const out = [];
  for (let j = 1; j < parts.length; j++) {
    let best = {count: 0, frames: 0};
    for (let i = 0; i < j; i++) { const s = same(i, j); if (s.frames > best.frames) best = s; }
    if (best.frames*HOP < 900 || !once && !backs.some(t => t > parts[j][0] - 50 && t < parts[j][0] + 100)) continue;
const to = parts[j + best.count] ? (parts[j + best.count - 1][1] + 8)*HOP : null;
    // From before any of its pieces, since the sound may have come too late for the first.
    for (let k = j; k < j + best.count; k++) out.push({at: Math.min(parts[k - 1][1] + 8, parts[k][0] - 2)*HOP, to});
    j += best.count - 1;
  }
  return out;
}

// Lips from the voice alone, for what isn't written the way it is said, such as numbers.
const SHOWN = {sil: 'rest', a: 'aa', i: 'eh', u: 'oo', m: 'mbp', b: 'mbp', n: 'tdn', t: 'tdn', k: 'kg', s: 'sz', sh: 'sh', f: 'fv', th: 'th', gut: 'gut', h: 'h', r: 'r', l: 'l'};
function freely(likely, {lead = 0}) {
  const n = OUT, T = likely.length; let was = new Float64Array(n), now = new Float64Array(n); const from = [];
  for (let t = 0; t < T; t++) {
    let top = 0; for (let i = 1; i < n; i++) if (was[i] > was[top]) top = i;
    from.push(Int16Array.from(was, (v, i) => v >= was[top] - 4 ? i : top));
    for (let i = 0; i < n; i++) now[i] = Math.max(was[i], was[top] - 4) + Math.max(-7, likely[t][i]);
    [was, now] = [now, was];
  }
  let i = was.indexOf(Math.max(...was)); const out = [];
  for (let t = T - 1; t >= 0; t--) { const p = from[t][i]; if (!t || p !== i) out.unshift({at: t*HOP, char: 0, shape: t*HOP < lead ? 'rest' : SHOWN[SOUNDS[i]]}); i = p; }
  return out;
}

// Her mouth shapes by what is heard: {marks: [{at, char, shape}], again: [{at, to}], until}. `marks` are the shapes from the
// spelling (see visemes.js), each with the name of its shape; so are the ones that come back. `again` is where she says
// something a second time, in ms, for the player to pass over, with `to` null when nothing new comes after.
export function follow(marks, {likely, bands}, text, how) {
  if (!likely.length) return {until: 0, marks: [], again: []};
  const found = /\p{N}/u.test(text) ? null : walk(marks, likely, text, how);
  const good = found?.fit > -1.6;
  return {until: likely.length*HOP, marks: good ? found.marks : freely(likely, how), again: good ? twice(likely, bands, text, found.backs, how.lead ?? 0) : [], fit: found?.fit};
}
