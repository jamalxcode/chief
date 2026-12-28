// How you sound, worked out on your own device from the microphone's sound: loudness, pitch and
// pace, each against your own usual in this conversation. The sound itself is not kept, and only
// words such as "quieter" go to Chief.
export const SIGNS = ['pitch', 'sound', 'farther'];
export const TONES = ['louder', 'quieter', 'higher', 'lower', 'livelier', 'flatter', 'faster', 'slower'];
const RATE = 16000, SKIP = 2, WINDOW = 400, LEAST = 3;   // turns to hear before saying anything

const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

// The pitch of a 50 ms piece in Hz, or 0 when it isn't a voiced sound.
function pitch(piece) {
  const n = piece.length/SKIP | 0, x = new Float32Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) mean += x[i] = (piece[i*SKIP] + piece[i*SKIP+1])/65536;
  mean /= n;
  for (let i = 0; i < n; i++) x[i] -= mean;
  const rate = RATE/SKIP, from = rate/380 | 0, to = Math.min(rate/75 | 0, n - 150), fit = [];
  let best = 0;
  for (let lag = from; lag <= to; lag++) {
    let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i + lag < Math.min(n, WINDOW); i++) { ab += x[i]*x[i+lag]; aa += x[i]*x[i]; bb += x[i+lag]*x[i+lag]; }
    best = Math.max(best, fit[lag] = ab/Math.sqrt(aa*bb + 1e-12));
  }
  if (best < .6) return 0;
  // The first strong match, since twice the period matches as well.
  for (let lag = from + 1; lag < to; lag++) if (fit[lag] > best*.92 && fit[lag] >= fit[lag-1] && fit[lag] >= fit[lag+1]) return rate/lag;
  return 0;
}

export function measure(pieces, text) {
  const loud = pieces.map(p => { let s = 0; for (const v of p) s += v*v; return Math.sqrt(s/p.length)/32768; });
  const bar = Math.max(.004, Math.max(...loud, 0)*.12), said = pieces.filter((_, i) => loud[i] > bar);
  const notes = said.map(pitch).filter(Boolean).map(hz => 12*Math.log2(hz/100)), letters = (text.match(/\p{L}/gu) ?? []).length;
  if (said.length < 14 || notes.length < 6 || letters < 8) return null;     // too little to judge by
  const middle = median(notes);
  return {loud: 20*Math.log10(median(loud.filter(l => l > bar))), pitch: middle, sway: Math.log2(Math.max(.3, median(notes.map(n => Math.abs(n - middle))))), pace: Math.log2(letters/said.length)};
}

export class Tone {
  turns = []; last = null;
  // How loud you usually are, 0 to 1, or 0 until that is known.
  get usual() { return this.turns.length < LEAST ? 0 : 10**(median(this.turns.map(t => t.loud))/20); }
  // Signs that this isn't the voice he has been talking to. Call it before hear().
  stranger(pieces) {
    const {turns} = this, now = turns.length >= LEAST && measure(pieces, 'x'.repeat(40)), spread = now && colour(pieces);
    if (!spread) return [];
    const usual = spread.map((_, b) => median(turns.map(t => t.spread[b])));
    const far = Math.sqrt(spread.reduce((sum, v, b) => sum + (v - usual[b])**2, 0)/spread.length);
    const signs = [];
    if (Math.abs(now.pitch - median(turns.map(t => t.pitch))) > 5) signs.push('pitch');
    if (far > 5.5) signs.push('sound');
    if (now.loud < median(turns.map(t => t.loud)) - 12) signs.push('farther');
    return signs;
  }
  // The last voice was yours after all.
  learn() { this.learnt = this.last; if (this.last) this.turns.push(this.last); this.last = null; if (this.turns.length > 12) this.turns.shift(); }
  // It wasn't yours after all.
  unlearn() { if (this.learnt && this.turns.at(-1) === this.learnt) this.turns.pop(); this.learnt = null; }
  // What stands out in this turn. With keep, it also counts towards your usual.
  hear(pieces, text, keep = true) {
    const now = measure(pieces, text), {turns} = this; this.learnt = null;
    if (!now) return [];
    const words = [];
    if (turns.length >= LEAST) {
      const off = k => now[k] - median(turns.map(t => t[k])), say = (d, much, more, less) => { if (Math.abs(d) > much) words.push(d > 0 ? more : less); };
      say(off('loud'), 5, 'louder', 'quieter'); say(off('pitch'), 2.2, 'higher', 'lower');
      say(off('sway'), .75, 'livelier', 'flatter'); say(off('pace'), .42, 'faster', 'slower');
    }
    const spread = colour(pieces);
    this.last = spread && {...now, spread};
    if (keep) this.learn();
    return words;
  }
}

// Whether a voice is yours, as well as a few numbers can tell: how its sound is spread from low to high, its
// pitch, and how near it is. It is a hint for Chief, never a lock, and stays on this device.
const BANDS = [200, 350, 500, 700, 950, 1250, 1600, 2000, 2500, 3100, 3800];
function colour(pieces) {
  const N = 512, sums = BANDS.slice(1).map(() => 0), cos = [], sin = [];
  const voiced = pieces.filter(pitch), step = Math.max(1, voiced.length/24);
  if (voiced.length < 6) return null;
  // Only the frequencies that are needed, one in every two.
  const bins = []; for (let k = 13; k*RATE/N < BANDS.at(-1); k += 2) bins.push([k, BANDS.findLastIndex(b => b <= k*RATE/N)]);
  for (let i = 0; i < N; i++) { cos.push(Math.cos(2*Math.PI*i/N)); sin.push(Math.sin(2*Math.PI*i/N)); }
  let n = 0;
  for (let j = 0; j < voiced.length; j += step) {
    const p = voiced[j | 0], power = sums.map(() => 1);
    for (const [k, band] of bins) {
      let re = 0, im = 0;
      for (let i = 0; i < N; i++) { const v = p[i + 100]*(.5 - .5*cos[i]), a = k*i % N; re += v*cos[a]; im += v*sin[a]; }
      power[band] += re*re + im*im;
    }
    const logs = power.map(v => 10*Math.log10(v)), middle = logs.reduce((a, b) => a + b)/logs.length;
    logs.forEach((v, b) => { sums[b] += v - middle; }); n++;
  }
  return sums.map(v => v/n);
}
