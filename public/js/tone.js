// How you sound, worked out on your own device from the microphone's sound: loudness, pitch and
// pace, each against your own usual in this conversation. The sound itself is not kept, and only
// words such as "quieter" go to Chief.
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
  turns = [];
  // What stands out in this turn. With keep, it also counts towards your usual.
  hear(pieces, text, keep = true) {
    const now = measure(pieces, text), {turns} = this;
    if (!now) return [];
    const words = [];
    if (turns.length >= LEAST) {
      const off = k => now[k] - median(turns.map(t => t[k])), say = (d, much, more, less) => { if (Math.abs(d) > much) words.push(d > 0 ? more : less); };
      say(off('loud'), 5, 'louder', 'quieter'); say(off('pitch'), 2.2, 'higher', 'lower');
      say(off('sway'), .75, 'livelier', 'flatter'); say(off('pace'), .42, 'faster', 'slower');
    }
    if (keep) { turns.push(now); if (turns.length > 12) turns.shift(); }
    return words;
  }
}
