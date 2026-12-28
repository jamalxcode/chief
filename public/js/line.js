// What a call sounds like: the room he sits in, and his voice as a phone in that room would send it.
// Nothing is loaded; every sound is made here.
let context = null, hushed = false;
// With the sound off, nothing here makes any.
export const hush = on => { hushed = on; }, quiet = () => hushed;
export function sounds() { context ??= new AudioContext(); if (context.state !== 'running') context.resume().catch(() => {}); return context; }

const noise = (ctx, seconds, make) => { const b = ctx.createBuffer(1, seconds*ctx.sampleRate | 0, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = make(i/ctx.sampleRate); return b; };
const filter = (ctx, type, frequency, more = {}) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; for (const k in more) f[k].value = more[k]; return f; };

// A phone's microphone at arm's length: no deep notes or sparkle, levels evened out, and a little of the room.
// Kept light, since his Kuwaiti has to stay clear.
export function throughPhone(ctx, from, to) {
  const low = filter(ctx, 'highpass', 170), body = filter(ctx, 'lowshelf', 320, {gain: -3}), near = filter(ctx, 'peaking', 2500, {Q: .8, gain: 2.5}), high = filter(ctx, 'lowpass', 7600);
  const even = ctx.createDynamicsCompressor(); even.threshold.value = -26; even.ratio.value = 3; even.attack.value = .006; even.release.value = .16;
  const room = ctx.createConvolver(), wet = ctx.createGain(); wet.gain.value = .3;
  room.buffer = noise(ctx, .26, t => t < .004 ? 0 : (Math.random()*2 - 1)*Math.exp(-t*21));
  from.connect(low).connect(body).connect(near).connect(high).connect(even);
  even.connect(to); high.connect(room).connect(wet).connect(to);
}

// The same, done ahead to a whole sentence. iPhones and Safari play a plain file more surely than anything live.
export async function phoneCopy(what) {
  const heard = what instanceof AudioBuffer ? what : await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await what.arrayBuffer());
  const ctx = new OfflineAudioContext(1, heard.length + 11000, 44100), from = ctx.createBufferSource();
  from.buffer = heard; throughPhone(ctx, from, ctx.destination); from.start();
  const out = (await ctx.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + out.length*2)), say = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  say(0, 'RIFF'); v.setUint32(4, 36 + out.length*2, true); say(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); say(36, 'data'); v.setUint32(40, out.length*2, true);
  for (let i = 0; i < out.length; i++) v.setInt16(44 + i*2, Math.max(-1, Math.min(1, out[i]))*32767, true);
  return new Blob([v], {type: 'audio/wav'});
}

// What each place sounds like all the time: how high the hiss goes, a hum, and what swells and fades in it.
const BEDS = {
  diwaniya: {top: 1500, hum: 119, much: .05},                                   // an air conditioner
  car: {top: 520, hum: 58, much: .16},                                          // the engine idling, windows up
  cafe: {top: 1300, hum: 98, much: .03, swell: [[380, .9, 2.3], [720, .7, 3.7]]},   // people talking, far off
  balcony: {top: 900, hum: 0, much: 0, swell: [[260, 1.7, .13], [1500, .35, .09]]},  // the sea
};
// And what happens there now and then.
export const HAPPENS = {diwaniya: ['sip', 'car', 'door', 'sip'], car: ['car', 'horn', 'sip', 'car'], cafe: ['sip', 'steam', 'cup', 'door'], balcony: ['sip', 'car', 'sip', 'horn']};

// The place he is in: a sound that never stops, and now and then a cup, a car or a door. Quieter while he
// listens, as phones do, so it never gets in the way of hearing you.
export class Room {
  start(place = 'diwaniya') {
    if (this.out) return;
    const ctx = this.ctx = sounds(), out = this.out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
    let brown = 0;
    const bed = ctx.createBufferSource(); bed.buffer = noise(ctx, 7, () => { brown = (brown + (Math.random()*2 - 1)*.03)/1.012; return brown*2.2 + (Math.random()*2 - 1)*.05; }); bed.loop = true;
    // The two ends are blended, or the loop would click.
    const d = bed.buffer.getChannelData(0), n = ctx.sampleRate/2 | 0; for (let i = 0; i < n; i++) d[i] = d[i]*(i/n) + d[d.length - n + i]*(1 - i/n);
    bed.loopEnd = bed.buffer.duration - .5;
    const {top, hum: hz, much, swell = []} = BEDS[place] ?? BEDS.diwaniya;
    const hum = ctx.createOscillator(), little = ctx.createGain(); hum.frequency.value = hz; little.gain.value = much; hum.connect(little).connect(out);
    bed.connect(filter(ctx, 'highpass', 90)).connect(filter(ctx, 'lowpass', top)).connect(out);
    this.playing = [bed, hum];
    // A band of the noise that comes and goes: voices a few times a second, waves every several.
    for (const [band, size, often] of swell) for (const [times, share] of [[1, .6], [1.37, .4]]) {
      const g = ctx.createGain(), slow = ctx.createOscillator(), depth = ctx.createGain(); g.gain.value = size*share; slow.frequency.value = often*times; depth.gain.value = size*share*.9;
      slow.connect(depth).connect(g.gain); bed.connect(filter(ctx, 'bandpass', band*times, {Q: 1.1})).connect(g).connect(out); this.playing.push(slow);
    }
    this.playing.forEach(s => s.start()); this.loud(false);
  }
  loud(yes) { this.speaking = yes; this.out?.gain.setTargetAtTime(this.muted ? 0 : yes ? .042 : .018, this.ctx.currentTime, yes ? .12 : .5); }
  mute(yes) { this.muted = yes; this.loud(this.speaking); }
  stop() { if (!this.out) return; const {out, playing, ctx} = this; out.gain.setTargetAtTime(0, ctx.currentTime, .05); setTimeout(() => { playing.forEach(s => s.stop()); out.disconnect(); }, 400); this.out = null; }

  // One small sound, some seconds from now.
  make(what, wait = 0, volume = 1) {
    if (!this.out || this.muted) return;
    const ctx = this.ctx, at = ctx.currentTime + wait, to = ctx.createGain(); to.gain.value = volume; to.connect(ctx.destination);
    const ring = (hz, much, long, from = at) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0, from); g.gain.linearRampToValueAtTime(much, from + .002); g.gain.exponentialRampToValueAtTime(.00002, from + long); o.connect(g).connect(to); o.start(from); o.stop(from + long); };
    const rush = (type, hz, much, up, long) => { const s = ctx.createBufferSource(), g = ctx.createGain(), f = filter(ctx, type, hz, {Q: .7}); s.buffer = noise(ctx, up + long, () => Math.random()*2 - 1); g.gain.setValueAtTime(.00002, at); g.gain.exponentialRampToValueAtTime(much, at + up); g.gain.exponentialRampToValueAtTime(.00002, at + up + long); s.connect(f).connect(g).connect(to); s.start(at); return f; };
    if (what === 'cup') { const r = .96 + Math.random()*.08; for (const from of [at, at + .07 + Math.random()*.04]) [[2150, .012, .16], [3480, .008, .11], [5230, .004, .07]].forEach(([hz, m, l]) => ring(hz*r, m*(from === at ? 1 : .5), l, from)); ring(210, .014, .07); }
    if (what === 'car') { const f = rush('bandpass', 420, .02, 2.2, 2.6); f.frequency.setValueAtTime(520, at); f.frequency.linearRampToValueAtTime(330, at + 4.6); }
    if (what === 'horn') for (const from of [at, at + .34]) { ring(415, .006, .24, from); ring(494, .005, .24, from); }
    if (what === 'steam') { rush('highpass', 3200, .01, .12, .9); ring(180, .01, .06, at + 1.05); }
    if (what === 'door') { ring(92, .05, .22); ring(148, .025, .16); rush('lowpass', 700, .018, .004, .16); }
  }
}
