// Finds what Chief can think, speak and hear with. On claude.ai that is Claude's own
// services. On his own site it is our server and the browser's microphone. Both come back
// in the same shape, so the rest of the page doesn't care which it has.

import {Tone} from './tone.js';
import {api, self} from './who.js';
import {codeOf} from './languages.js';
import {visemes, named} from './visemes.js';
import {eyes, keep} from './camera.js';
import {sounds, throughPhone, phoneCopy} from './line.js';

// His voice comes out of one plain audio player, apart from the microphone and the lips, since that
// is what every browser plays most reliably. Browsers only allow sound after a press, so the player
// is started with silence on the first one, wherever it lands.
const plain = new Audio();
// A second one for the small sounds he makes while you talk or he thinks.
const plainAside = new Audio();
let unlocked = false, busy = false, talking = false;
const wake = async () => {
  if (unlocked || busy || talking) return;
  busy = true;
  try {
    plain.src = plainAside.src = URL.createObjectURL(tone(0, .05));
    await Promise.all([plain.play(), plainAside.play()]);
    unlocked = true;
  } catch {}
  busy = false;
};
for (const kind of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(kind, wake, true);

// On a call his voice comes through a phone. Where sound can safely be shaped as it plays, a pair of players of
// its own does that, so the ones above are never touched; elsewhere each sentence is shaped before it plays.
let line = null;
function phoneLine() {
  if (SAFARI || PHONE) return null;
  if (!line) {
    const ctx = sounds(), out = ctx.createGain(); out.connect(ctx.destination);
    const make = () => { const a = new Audio(); throughPhone(ctx, ctx.createMediaElementSource(a), out); return a; };
    line = {ctx, player: make(), aside: make()};
  }
  return line.ctx.state === 'running' ? line : null;
}

// A short note, or silence when hz is 0.
function tone(hz, seconds, rate = 16000) {
  const n = seconds*rate | 0;
  return wav([Int16Array.from({length: n}, (_, i) => hz ? Math.sin(i/rate*2*Math.PI*hz)*9000*Math.min(1, i/400)*(1 - i/n) : 0)], rate);
}

export async function connect(askForCode) {
  if (window.claude?.use) {
    const use = name => window.claude.use(name).catch(() => null);
    return {brain: use('sample'), tts: use('tts'), ears: use('dictation'), voices: ['rounded', 'buttery', 'glassy', 'airy'], where: 'claude'};
  }
  const config = await fetch(api('api/config')).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!config?.chief) return {brain: null, tts: null, ears: null, voices: [], where: 'nowhere'};
  if (config.missing.length) return {brain: null, tts: null, ears: null, voices: [], where: 'unfinished', missing: config.missing};
  if (!config.open) await askForCode(code => post('api/login', {code}));
  const tts = config.voices.length ? new Speaker(config.voiceId) : null;
  return {brain: brain(tts), tts, ears: findEars(), voices: config.voices, where: 'own', eyes: eyes(), calls: config.calls ? calls() : null, guesses, feel, opening, whose, live: self === 'chief' ? body => post('api/life', body).then(r => r.json()) : null, memory: config.memory ? body => post('api/memory', body).then(r => r.json()) : null};
}

// ElevenLabs listens if its key allows, since it knows Kuwaiti better; otherwise the browser does.
async function findEars() {
  if (window.AudioWorkletNode && navigator.mediaDevices) {
    const {ready} = await fetch(api('api/hear')).then(r => r.json()).catch(() => ({}));
    if (ready) return new Listener();
  }
  return Ears.create();
}

// The way to his server. When it drops, whatever was being asked waits here and goes again once it is back,
// so nothing you said is lost.
export const net = {up: true, on() {}};
const WAIT_FOR_NET = 3*60000;
let returning = null;
function back() {
  if (net.up) { net.up = false; net.on(false); }
  return returning ??= (async () => {
    const from = performance.now();
    for (let pause = 700; performance.now() - from < WAIT_FOR_NET; pause = Math.min(6000, pause*1.5)) {
      const ok = await fetch(api('api/config'), {cache: 'no-store', signal: AbortSignal.timeout(6000)}).then(r => r.ok, () => false);
      if (ok) { net.up = true; net.on(true); return; }
      await new Promise(r => { setTimeout(r, pause); addEventListener('online', r, {once: true}); });
    }
    throw {code: 'offline'};
  })().finally(() => { returning = null; });
}
const stopped = signal => new Promise((_, no) => signal?.addEventListener('abort', () => no(signal.reason), {once: true}));
async function ask(url, init = {}) {
  for (let tries = 0;; tries++) {
    try { return await fetch(url, init); }
    catch (e) {
      if (init.signal?.aborted) throw e;
      if (tries > 3) throw {code: 'offline'};
      await Promise.race([back(), stopped(init.signal)]);
    }
  }
}

async function post(url, body, signal) {
  const r = await ask(api(url), {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body), signal});
  if (r.ok) return r;
  const {code} = await r.json().catch(() => ({}));
  throw {code: code ?? 'unavailable'};
}

// Lets him message you first, through the browser's notifications. See public/calls.js.
function calls() {
  if (!('serviceWorker' in navigator && 'PushManager' in window)) return null;
  const now = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;
  const tell = (kind, address, more) => post('api/calls', {kind, address, ...more, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone}).then(r => r.json());
  return {
    on: async () => Notification.permission === 'granted' && !!await now(),
    // What he may do: message you first, ring at the times you set, or both. With neither it all goes.
    async set({messages, dates}) {
      if (!messages && !dates.length) return this.stop();
      if (await Notification.requestPermission() !== 'granted') throw {code: 'not_granted'};
      await navigator.serviceWorker.register('calls.js');
      const worker = await navigator.serviceWorker.ready, {publicKey} = await tell('badge');
      const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
      const to = await worker.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: key});
      await tell('dates', to.endpoint, {messages, dates: dates.map(({at, daily}) => ({at, daily}))});
    },
    // The notification of a call has done its work once he is ringing here.
    seen: () => navigator.serviceWorker.getRegistration().then(r => r?.getNotifications({tag: 'chief-call'})).then(all => all?.forEach(n => n.close())).catch(() => {}),
    async stop() { const to = await now(); if (to) { await tell('off', to.endpoint).catch(() => {}); await to.unsubscribe(); } await caches.delete('chief-calls'); },
    async tell(kind) { const to = await now(); return to ? tell(kind, to.endpoint) : {ok: false}; },
    // What he may use when he writes, kept in this browser: his notes and the last few lines.
    async keep(about) { const to = await now(); if (to) await (await caches.open('chief-calls')).put('/about', Response.json({...about, address: to.endpoint, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, at: Date.now()})); },
    // What he sent while you were away.
    async said() { const box = await caches.open('chief-calls'), r = await box.match('/said'); await box.delete('/said'); return r?.json(); },
  };
}
const encoder = new TextEncoder(), STALLED_MS = 30000, SPEAK_MS = 8000, FIRST_MS = 9000;
// Calls `late` once SPEAK_MS go by without more().
const patient = late => { let timer = setTimeout(late, SPEAK_MS), over = false; return {more() { if (over) return; clearTimeout(timer); timer = setTimeout(late, SPEAK_MS); }, end() { over = true; clearTimeout(timer); }}; };
// An answer that doesn't even begin is asked for once more.
async function inTime(go, signal) {
  for (let tries = 0;; tries++) {
    const slow = new AbortController(), timer = setTimeout(() => slow.abort(), FIRST_MS), either = AbortSignal.any([signal, slow.signal]);
    try { return await Promise.race([go(either), stopped(either)]); }
    catch (e) { if (signal.aborted || !slow.signal.aborted) throw e; if (tries) throw {code: 'unavailable'}; }
    finally { clearTimeout(timer); }
  }
}
function brain(tts) {
  addEventListener('offline', () => back().catch(() => {}));
  const think = async (messages, {signal, onText, about: {say, ...about}}) => {
    let text = '';
    for (let tries = 0;; tries++) {
      // Cut off in the middle, he carries on from the last sentence that came through whole.
      const more = tries && text ? {messages: [...messages, {role: 'assistant', content: text}], resume: true} : {messages};
      const r = await inTime(either => post('api/chat', {...about, ...more, ...(!text && say && {say}), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone}, either), signal);
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      // With say, each line is a bit of his words {t}, or of the sound of his first sentence: which one it is {v},
      // the sound {a}, and its end {z}. {e} ends the words, and the sound may go on after it.
      const lines = r.headers.get('content-type')?.includes('json'); let rest = '', sound = null, over = false;
      const take = line => {
        const {t, v, a, z, e} = JSON.parse(line);
        if (v) { const {text: said, lead, ...how} = v; tts.give(said, say, how, new Response(new ReadableStream({start(c) { sound = c; }}), {headers: {'content-type': 'application/x-ndjson', 'x-chief-lead': String(lead)}})); }
        if (a) sound?.enqueue(encoder.encode(a + '\n'));
        if (z !== undefined) { if (z) sound?.close(); else sound?.error(Error('no sound')); sound = null; }
        if (t) { text += t; onText({text}); }
        if (e) over = true;
      };
      const pump = value => { const all = (rest + value).split('\n'); rest = all.pop(); all.filter(Boolean).forEach(take); };
      try {
        for (;;) {
          let stall;
          const {value, done} = await Promise.race([reader.read(), new Promise((_, no) => { stall = setTimeout(no, STALLED_MS, Error('stalled')); })]).finally(() => clearTimeout(stall));
          if (done) { if (lines && !over) throw Error('cut off'); return {text}; }
          if (!lines) { text += value; onText({text}); continue; }
          pump(value);
          if (!over) continue;
          // His words are all here. The rest of the sound comes in by itself.
          if (sound) (async () => { try { for (;;) { const {value, done} = await reader.read(); if (done) break; pump(value); } } catch {} sound?.error(Error('cut off')); })();
          return {text};
        }
      } catch (e) {
        reader.cancel().catch(() => {}); sound?.error(e);
        if (signal.aborted) throw e;
        if (tries > 2) throw {code: 'offline'};
        text = text.slice(0, [...text.matchAll(/[.!?؟…।۔]["'”’)]*\s|[。！？]["'”’）」』]*/g)].map(m => m.index + m[0].length).at(-1) ?? 0);
        await Promise.race([back(), stopped(signal)]);
      }
    }
  };
  think.knowsChief = true;
  return think;
}

// A few guesses at what a misheard word really was.
const guesses = (text, at, language, own) => post('api/fix', {text, at, language, own}).then(r => r.json()).then(({words}) => words);

// How what you are saying feels, in a word for his face. It is late or it isn't there; nothing waits for it.
const feel = text => fetch(api('api/feel'), {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({text}), signal: AbortSignal.timeout(2500)}).then(r => r.ok ? r.json() : null);

// What kind of moment your words make, for his first reaction, or null. Late is no use, so it isn't waited for long.
const opening = ask => fetch(api('api/open'), {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(ask), signal: AbortSignal.timeout(2500)}).then(r => r.ok ? r.json() : null).then(r => r?.kind ?? null, () => null);

// Whose words these are, in talk that goes on without a gap, as a TV does. Answers {who: 'them', 'others' or 'asked', words}.
const whose = (text, said) => fetch(api('api/whose'), {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({text, said}), signal: AbortSignal.timeout(4000)}).then(r => r.ok ? r.json() : null);

// Plays sentences in order, fetching up to two ahead so he doesn't pause between them.
const keyOf = (text, voice, tone) => JSON.stringify([text, voice, tone.mood, tone.level, tone.cue, tone.who, tone.way, tone.night, tone.manner, tone.before]);
class Speaker {
  whole = !STREAMS;                // plays nothing until all of a sentence is there
  tones = true;                    // takes a mood, and what was said before
  constructor(voiceId) {
    this.voiceId = voiceId; this.quips = new Map(); this.making = new Set(); this.quipping = Promise.resolve();
    this.lines = () => {}; this.places = () => {};
    this.blocked = () => {};       // called with true when the browser holds the sound back, false when it plays
    this.queue = Promise.resolve(); this.loads = []; this.gen = 0; this.now = null;
  }
  // Whether he is on the phone, which changes how he sounds.
  // On a call the sound goes through the phone effect, and the player's clock doesn't count the time it takes from there
  // to the speakers. Wireless headphones can make that long.
  get late() { const ctx = this.calling && line?.ctx; return ctx ? Math.min(300, ((ctx.outputLatency || 0) + (ctx.baseLatency || 0))*1000) : 0; }
  call(on) { this.calling = on; if (on && !phoneLine()) this.quips.forEach(q => this.shape(q)); }
  async shape(sound) { if (this.calling && !phoneLine() && sound.ended && sound.file) sound.phoned ??= await phoneCopy(sound.heard ?? sound.file).catch(() => null); sound.heard = null; return sound; }
  onLine(f) { this.lines = f; }
  onPosition(f) { this.places = f; }

  add([{text, voice, id, volume, ...tone}]) {
    const gen = this.gen, stop = this.stopper ??= new AbortController();
    const earlier = this.loads.at(-2) ?? Promise.resolve();
    const warm = this.warmed?.key === keyOf(text, voice, tone) ? this.warmed.load : null; this.warmed = null;
    const load = warm ? warm.catch(() => this.load(text, voice, stop.signal, tone, true)) : earlier.catch(() => {}).then(() => this.load(text, voice, stop.signal, tone, true));
    load.catch(() => {}); this.loads.push(load);
    const played = this.queue.catch(() => {}).then(async () => {
      const sound = await load.catch(e => { throw gen === this.gen ? e : {code: 'stopped'}; });
      await this.quipping;           // let a small sound finish first
      if (gen !== this.gen) throw {code: 'stopped'};
      const {rate} = tone;
      const end = await this.play(sound, id, volume, rate);
      // The line dropped in the middle of a sentence, so he says it again.
      if (!sound.cut || gen !== this.gen) return end;
      return this.play(await this.load(text, voice, this.stopper?.signal, tone), id, volume, rate);
    });
    this.queue = played.catch(() => {});
    return played;
  }

  // Makes a sentence before it is sure to be needed. Only the latest one is kept.
  warm({text, voice, ...tone}) {
    const key = keyOf(text, voice, tone); if (this.warmed?.key === key) return;
    this.warmed = {key, load: this.load(text, voice, undefined, tone, true)}; this.warmed.load.catch(() => {});
  }

  // The sound of his first sentence, which came along with the words. warm() and add() find it by what it says.
  give(text, {voice, night, manner}, how, answer) {
    let still; const late = new Promise((_, no) => { still = patient(() => no(Error('late'))); });
    const load = Promise.race([this.read(answer, text, true, still.more).then(s => this.shape(s)), late]).finally(still.end);
    load.catch(() => {}); this.warmed = {key: keyOf(text, voice, {...how, night, manner}), load};
  }

  // Small sounds are made once per browser and kept, so they are ready the moment they fit.
  async prepare(quips, voice) {
    const kept = await caches.open('chief-quips-2').catch(() => null);
    for (const {text, mood, cue} of quips) {
      const key = `https://quips.invalid/${voice}-${this.voiceId}/${cue ? cue + '-' : ''}${encodeURIComponent(text)}`;
      if (this.quips.has(voice + text) || this.making.has(key)) continue;
      this.making.add(key);
      try {
        let r = await kept?.match(key);
        if (!r) { r = await post('api/speak', {text, voice, mood, cue}); await kept?.put(key, r.clone()); }
        this.quips.set(voice + text, await this.shape(await this.read(r, text)));
      } catch { return; } finally { this.making.delete(key); }
    }
  }
  // Says one if it is ready and he is free, and answers with its sound.
  quip(text, voice, volume = 1) {
    const sound = this.quips.get(voice + text);
    if (!sound || this.now || !unlocked) return null;
    const src = URL.createObjectURL(this.calling && sound.phoned || sound.file), aside = this.aside = this.calling && phoneLine()?.aside || plainAside;
    aside.src = src; aside.volume = volume;
    this.quipping = new Promise(done => {
      aside.onended = aside.onerror = aside.onpause = done;
      setTimeout(done, sound.to + 150);
      aside.play().catch(done);
    }).then(() => URL.revokeObjectURL(src));
    return sound;
  }
  has(text, voice) { return this.quips.has(voice + text); }
  hush() { this.aside?.pause(); }

  async load(text, voice, signal, tone = {}, early = false) {
    const {rate, ...how} = tone;
    for (let tries = 0;; tries++) {
      // One that never answers is asked for once more, and then done without.
      // The limit is on silence, not on the whole line, so it starts again with each piece of sound that comes. Cut short,
      // a long line would be said again from its start, or fail where nothing plays until all of it is there.
      const limit = new AbortController(), slow = limit.signal, still = patient(() => limit.abort()), either = signal ? AbortSignal.any([signal, slow]) : slow;
      try { return await Promise.race([post('api/speak', {text, voice, ...how}, either).then(r => this.read(r, text, early, still.more)).then(s => this.shape(s)), stopped(either)]); }
      catch (e) {
        if (signal?.aborted || tries > 1) throw e;
        if (slow.aborted) { if (tries) throw {code: 'player', detail: 'no answer'}; continue; }
        if (!(e instanceof TypeError)) throw e;
        await back();
      } finally { still.end(); }
    }
  }
  // Turns an answer into a sound. With early set, and a browser that can play sound while it is
  // still arriving, it comes back as soon as there is enough to start on, and `whole` when it is all in.
  async read(r, text, early, more = () => {}) {
    const sound = {parts: [], ended: false, more: () => {}}, lead = Number(r.headers.get('x-chief-lead')) || 0;
    const chars = [], times = [];
    let size = 0;
    const listen = async () => {           // reads the sound for the lips; it needs no speakers and no press
      const bytes = new Uint8Array(size); let at = 0;
      for (const p of sound.parts) { bytes.set(p, at); at += p.length; }
      const isWav = String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF';
      if (sound.ended) sound.file = new Blob([bytes], {type: isWav ? 'audio/wav' : 'audio/mpeg'});
      const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes.buffer);
      Object.assign(sound, {seconds: buffer.duration, heard: sound.ended && this.calling ? buffer : null, ...edges(buffer)});
      if (chars.slice(lead).join('') === text.slice(0, Math.max(0, chars.join('').length - lead)) && chars.length > lead) {
        // A laugh or sigh comes before the words. The times are per letter, and rare signs that take
        // two places would shift them, so those lines go by length instead.
        sound.lead = lead ? times[lead]*1000 : 0;
        if (chars.every(c => c.length === 1)) sound.starts = times.slice(lead);
      }
      lend(sound, buffer, text);
    };
    if (!r.headers.get('content-type').includes('json')) {
      const bytes = new Uint8Array(await r.arrayBuffer());
      sound.parts.push(bytes); size = bytes.length; sound.ended = true;
      await listen(); return sound;
    }
    const wav = () => sound.parts[0]?.[0] === 82;
    let start, begun = new Promise(done => { start = done; });
    sound.whole = (async () => {
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let line = '', reading = null;
      const take = json => {
        const {audio_base64, alignment} = JSON.parse(json);
        if (audio_base64) { const p = Uint8Array.from(atob(audio_base64), c => c.charCodeAt(0)); sound.parts.push(p); size += p.length; more(); }
        if (alignment) { chars.push(...alignment.characters); times.push(...alignment.character_start_times_seconds); }
      };
      for (;;) {
        const {value, done} = await reader.read();
        const lines = (line + (value ?? '')).split('\n');
        line = done ? '' : lines.pop();
        lines.filter(l => l.trim()).forEach(take);
        if (done) break;
        // About three quarters of a second is a safe start.
        if (early && STREAMS && !wav() && size > 6000 && chars.length > lead) {
          reading ??= listen().catch(() => {}).then(() => { reading = null; start(); sound.more(); });
        }
      }
      sound.ended = true;
      await reading; await listen(); sound.more();
    })();
    sound.whole.catch(() => { sound.ended = sound.cut = true; sound.more(); });
    await Promise.race([begun, sound.whole]);
    return sound;
  }

  // At another rate his voice goes higher or lower with it, for the characters in his stories.
  play(sound, id = null, volume = 1, rate = 1) {
    const player = this.calling && phoneLine()?.player || plain;
    return new Promise((done, failed) => {
      const off = new AbortController(), {signal} = off, live = !sound.ended;
      let began = false, resting = false, next, past = 0, still = 0, held = false, last = 0, src;
      const tell = () => { if (began) { this.lines({id, sound}); hold(); } };
      // Some lines have silences to be made longer, at sound.holds: he stops there and goes on after a while. With `to`, he
      // goes on from there instead, past something the voice said twice.
      const hold = () => {
        clearTimeout(next); const now = player.currentTime*1000, h = !resting && sound.holds?.find(h => h.at > Math.max(now, past));
        if (h) next = setTimeout(() => {
          if (signal.aborted || held || player.paused) return;
          if (h.at - player.currentTime*1000 > 25) return hold();
          past = h.at;
          if (h.to) {
            const b = player.buffered, to = Math.min(h.to/1000, player.duration - .02 || Infinity);
            if (b.length && b.end(b.length - 1) >= to) { player.currentTime = to; this.places({id, ms: to*1000}); past = h.to - 1; }
            return hold();
          }
          resting = true; player.pause(); this.places({id, ms: player.currentTime*1000, rest: h.ms});
          setTimeout(() => { resting = false; if (!signal.aborted) go(); }, h.ms);
        }, (h.at - now)/rate);
      };
      if (live) {
        const media = new MediaSource(); let fed = 0, buffer;
        const feed = () => {
          if (signal.aborted || !buffer || buffer.updating || media.readyState !== 'open') return;
          if (fed < sound.parts.length) buffer.appendBuffer(sound.parts[fed++]); else if (sound.ended) media.endOfStream();
        };
        media.addEventListener('sourceopen', () => { buffer = media.addSourceBuffer('audio/mpeg'); buffer.addEventListener('updateend', feed); feed(); }, {once: true});
        sound.more = () => { feed(); tell(); };
        src = URL.createObjectURL(media);
      } else { sound.more = tell; src = URL.createObjectURL(this.calling && sound.phoned || sound.file); }
      const finish = (settle, value) => {
        if (signal.aborted) return;
        off.abort(); clearInterval(watch); talking = false; sound.more = () => {}; player.pause(); URL.revokeObjectURL(src); this.now = null; settle(value);
      };
      this.now = {stop: () => finish(failed, {code: 'stopped'})};
      const on = (kind, f) => player.addEventListener(kind, f, {signal});
      on('playing', () => {
        this.blocked(false); held = false;
        if (!began) { began = true; tell(); }
        this.places({id, ms: player.currentTime*1000}); hold();
      });
      on('timeupdate', () => { if (began && !resting) this.places({id, ms: player.currentTime*1000}); });
      // Something else on the device can pause him, as folding a phone may. He goes on from the same word.
      on('pause', () => { if (!player.ended && !resting) setTimeout(() => { if (!signal.aborted && player.paused && !held) go(); }, 200); });
      on('ended', () => finish(done, {playedMs: (sound.seconds ?? player.currentTime)*1000}));
      on('error', () => {
        // If it can't be played while arriving, wait for all of it.
        if (live && !began) return finish(() => sound.whole.then(() => this.play(sound, id, volume, rate)).then(done, failed));
        finish(failed, {code: 'player', detail: player.error?.message});
      });
      const go = () => player.play().then(() => { unlocked = true; }, e => {
        if (signal.aborted || live && !began && e.name === 'NotSupportedError') return;
        if (e.name !== 'NotAllowedError') return finish(failed, {code: 'player', detail: e.name});
        // Hold the line until a press, rather than mouthing it in silence.
        if (!held) { held = true; this.blocked(true); }
      });
      for (const kind of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(kind, () => { if (held) go(); }, {signal, capture: true});
      const watch = setInterval(() => {
        still = player.currentTime > last ? 0 : still + 250; last = player.currentTime;
        if (still > 4000 && !held && live && !sound.ended) { sound.cut = true; return finish(done, {playedMs: last*1000}); }   // the rest never came
        if (still > (held ? 10000 : 4000)) finish(failed, {code: held ? 'no_gesture' : 'player', detail: 'stuck'});
      }, 250);
      talking = true; player.muted = false; player.volume = volume; player.src = src;
      player.preservesPitch = rate === 1; player.defaultPlaybackRate = player.playbackRate = rate;
      go();
    });
  }

  async stop() {
    this.gen++; this.stopper?.abort(); this.stopper = null; this.loads = [];
    this.now?.stop();
    this.queue = Promise.resolve();
  }

  // Plays a ding made by the page, then one line of his voice, and says how each went.
  async test(voice) {
    await this.stop();
    const report = [], how = async (what, make) => {
      try { const sound = await make(); await this.play(sound); report.push(`${what}: played to the end${sound.top !== undefined ? `, ${sound.seconds.toFixed(1)} seconds, ${sound.top > .02 ? 'loud enough' : 'but the sound is silent'}` : ''}.`); return true; }
      catch (e) { report.push(`${what}: failed (${[e?.code ?? e?.name ?? 'unknown', e?.detail].filter(Boolean).join(', ')}).`); return false; }
    };
    await how('Ding', async () => ({file: tone(660, .7), seconds: .7, ended: true}));
    await how('Chief', () => this.load('هلا والله، تسمعني زين؟', voice));
    const out = (await navigator.mediaDevices?.enumerateDevices().catch(() => []) ?? []).find(d => d.kind === 'audiooutput' && d.label);
    report.push(`Speakers: ${out?.label || 'the browser doesn’t say which'}.`);
    return report;
  }
}

// Has Noura's voice listened to for which sound comes when, and puts that on the sound as `ear` once it is known. The
// line starts without it, and her lips take it up as soon as it is there.
let ears = null, listened = 0; const waiting = new Map();
function lend(sound, buffer, text) {
  if (self !== 'noura' || !text || ears === false) return;
  try {
    ears ??= Object.assign(new Worker(new URL('./her-ear-worker.js', import.meta.url), {type: 'module'}), {
      onmessage: ({data: {id, part, ...ear}}) => {
        const s = waiting.get(id); if (!s) return;
        if (part === s.part && s.ended) waiting.delete(id);
        s.ear = ear; s.more();
      },
      onerror: () => { ears = false; waiting.clear(); },
    });
    sound.id ??= ++listened; sound.part = (sound.part ?? 0) + 1; waiting.set(sound.id, sound);
    const samples = buffer.getChannelData(0).slice(), {marks} = visemes(text, true);
    ears.postMessage({id: sound.id, part: sound.part, samples, rate: buffer.sampleRate, text, marks: named(marks), ended: sound.ended, starts: sound.starts, lead: sound.lead}, [samples.buffer]);
  } catch { ears = false; }
}

// Where the sound really starts and ends, in ms, leaving out silence around it.
function edges(buffer) {
  const s = buffer.getChannelData(0), loud = .015;
  let a = 0, b = s.length - 1;
  while (a < b && Math.abs(s[a]) < loud) a++;
  while (b > a && Math.abs(s[b]) < loud) b--;
  // How loud each 40 ms is, from 0 to 1, where 1 is as loud as this line gets.
  const step = Math.round(buffer.sampleRate*.04), force = [];
  for (let i = 0; i < s.length; i += step) { let sum = 0; for (let j = i; j < i + step && j < s.length; j += 4) sum += s[j]*s[j]; force.push(Math.sqrt(sum*4/step)); }
  const top = [...force].sort((x, y) => y - x)[Math.floor(force.length*.05)] || 1;
  const sound = {top, force: force.map(f => Math.min(1, f/top))};
  // The words he leans on: the loudest moments that rise out of something quieter, well apart.
  sound.accents = [];
  sound.force.forEach((f, i, all) => {
    const near = all.slice(Math.max(0, i - 5), i + 6);
    if (f > .82 && f === Math.max(...near) && Math.min(...near) < f*.5 && i*40 - (sound.accents.at(-1) ?? -900) > 700) sound.accents.push(i*40);
  });
  sound.tune = tune(s, buffer.sampleRate, sound.force);
  return a === b ? {...sound, from: 0, to: buffer.duration*1000} : {...sound, from: a/buffer.sampleRate*1000, to: b/buffer.sampleRate*1000};
}

// How his voice rises, falls and swells, for his head to go along with. Every 40 ms it gives the pitch against his usual
// in this line, and how strongly he speaks, each smoothed over the third of a second on either side, so a movement knows
// what is coming. Where there is no pitch, as in "s" or a pause, it goes evenly from the last to the next.
export function tune(s, rate, force) {
  const skip = Math.max(1, Math.round(rate/8000)), r = rate/skip, step = Math.round(rate*.04), size = Math.round(r*.032), low = Math.floor(r/300), high = Math.ceil(r/70), pitch = [];
  const at = new Float32Array(size + high);
  for (let k = 0; k < force.length; k++) {
    pitch.push(null); if (force[k] < .15 || k*step + (size + high)*skip >= s.length) continue;
    for (let i = 0; i < at.length; i++) { let sum = 0; for (let j = 0; j < skip; j++) sum += s[k*step + i*skip + j]; at[i] = sum/skip; }
    let best = 0, lag = 0;
    for (let l = low; l <= high; l++) { let xy = 0, xx = 1e-9, yy = 1e-9; for (let i = 0; i < size; i += 2) { const x = at[i], y = at[i + l]; xy += x*y; xx += x*x; yy += y*y; } const like = xy/Math.sqrt(xx*yy) - l/high*.05; if (like > best) { best = like; lag = l; } }
    if (best > .6) pitch[k] = Math.log2(r/lag);
  }
  const heard = pitch.filter(p => p !== null).sort((x, y) => x - y), usual = heard[heard.length >> 1];
  let last = 0; const line = [];
  pitch.forEach((p, k) => {
    if (p === null || Math.abs(p - usual) > .8) return;       // an octave off is a slip of the measuring
    const now = p - usual; for (let i = line.length; i <= k; i++) line[i] = last + (now - last)*(line.length ? (i - line.length + 1)/(k - line.length + 1) : 1);
    last = now;
  });
  while (line.length < force.length) line.push(last);
  const smooth = all => all.map((_, k) => { let sum = 0, of = 0; for (let d = -8; d <= 8; d++) if (all[k + d] !== undefined) { const w = 1 + Math.cos(d/9*Math.PI); sum += all[k + d]*w; of += w; } return sum/of; });
  return {pitch: smooth(line).map(p => Math.tanh(p*1.7)), swell: smooth(force).map(f => Math.min(1, f*1.9))};
}

// Keeps the microphone open through a whole conversation. It works out on this device when you
// start and stop talking, and only what you said goes to the server, so silence is never sent.
// While Chief thinks or talks it is on guard, and only a clear voice counts as cutting in.
const PIECE_MS = 50, LEAD = 12, LONGEST_MS = 45000;
// Talk that goes on this long without a breath may be a TV, so he checks whose it is, and again every so often.
const RUN_MS = 5000, RUN_AGAIN_MS = 3000, CROWD_MS = 2*60000;
// The end of his own voice can still come back this long after he stops.
const TAIL_MS = 700;
// After this much quiet he looks at what you have said so far. If it sounds finished he answers
// soon after; if you broke off in the middle he waits longer.
// Sooner still, he starts on the words heard until then, and starts over only if the settled ones turn out different.
const LULL_MS = 150, BREATH_MS = 300, ASKED_MS = 450, DONE_MS = 600, UNSURE_MS = 950, MIDWAY_MS = 2600, BEGUN_MS = 1500, SEARCHING_MS = 4000;
const MIDWAY = /(?:[,،–-]|\.\.\.|…|(?:^|\s)(?:و|أو|بس|لأن|لان|عشان|علشان|يعني|اللي|إذا|لما|في|من|على|عن|مع|حق|إن|أن|إنه|كان|أبي|لازم|لو|и|но|а|что|потому|если|с|на|когда|чтобы|et|mais|donc|parce|que|de|la|le|dans|si|avec|და|მაგრამ|რომ|თუ|როცა|and|but|or|so|because|if|when|that|the|a|an|to|of|in|with|for|my|like|was|is|i)[.…]*)$/i;
// Looking for a word or a thought, which can take a while.
const SEARCHING = /(?:^|\s)(?:امم+|اه+م*|إ+ه+|شسمه|شاسمه|خل(?:ني)? (?:أشوف|أفكر|أتذكر|اشوف|افكر|اتذكر)|لحظة|u+m+|u+h+|hm+|let me (?:think|see)|how do i say|what's it called|э+|ну|как его|подожди|секунду|euh+|voyons|attends|comment dire|ე+მ*|მოიცა|ჰმ+)[\s.,،…]*$/i;
// "When I got home", "before I sleep": a beginning that promises more, though "إذا وصلت كلمني" may be all of it, so he waits only a little longer. "إذا تبي" is a whole answer.
const BEGUN = /^(?:(?:و|بس |يعني )?(?:إذا|اذا|لما|لمن|من يوم|قبل لا|قبل ما|بعد ما|كل ما|يوم إن|يوم اني)|(?:and |but |so )?(?:if|when|before|after|since|while|as soon as|every time)|если|когда|quand|si) (?!(?:تبي|تبين|تحب|ممكن|عادي|حبيت|تقدر|ما عليك|you (?:want|like|say))(?:\s|[.,،]|$))(?:[^\s.!?؟]+\s*){1,4}$/i;
export const unfinished = text => MIDWAY.test(text) || SEARCHING.test(text);
// `slack` grows from 1 when he has been cutting you off, and shrinks again as turns go well. A finished sentence
// is hardly affected, so quick talk stays quick.
export const patience = (text, slack = 1) => !text ? UNSURE_MS*slack : SEARCHING.test(text) ? SEARCHING_MS : MIDWAY.test(text) ? MIDWAY_MS*slack : BEGUN.test(text) ? BEGUN_MS*slack : /[?؟？]["'”’]?$/.test(text) ? ASKED_MS*(1 + (slack - 1)*.4) : /[.!。！।۔]["'”’]?$/.test(text) ? DONE_MS*(1 + (slack - 1)*.4) : UNSURE_MS*slack;
// In Safari, cancelling echo hands the Mac's sound to its phone-call mode, which can turn everything
// else down to nothing, Chief included. So there the microphone is used plainly, and since it would
// then hear him, cutting in takes a press.
// On an iPhone or iPad it is the other way round, in every browser there: used plainly, the microphone moves
// his voice to the quiet earpiece, and cancelling echo keeps it on the loudspeaker, as on any video call.
const PHONE = /iphone|ipad|ipod/i.test(navigator.userAgent) || /macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
const SAFARI = !PHONE && /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
const STREAMS = !SAFARI && !PHONE && !!window.MediaSource?.isTypeSupported('audio/mpeg');
class Listener {
  handsFree = true; canCutIn = !SAFARI;
  focus = true;                    // let other voices pass
  deaf = false;                    // not listening just now, while you put a word right
  constructor() {
    this.ear = new Tone(); this.tone = [];      // how you sounded, against your usual
    this.language = 'ar-KW'; this.own = [];     // your own names and words to expect
    this.slack = 1;                             // see patience
    this.other = [];                            // signs that the last voice wasn't yours
    this.known = [];                            // the languages you have talked to him in before
    this.far = []; this.farAt = -Infinity;      // how loud voices were that weren't talking to him, and when the last one was
    this.wary = 1;                              // grows when his own voice, or a TV, was taken for you cutting in
    this.over = false;                          // you began while he was talking, or just after
    this.tail = 0; this.alive = performance.now();
    // breath: you paused, with the words so far. resumed: you went on after it. laughed: you did, with no words in
    // it; `going` is true if you are already talking again.
    this.on = {level() {}, started() {}, ended() {}, cutIn() {}, lull() {}, lost() {}, breath() {}, resumed() {}, laughed() {}, running() {}};
    this.partial = () => {}; this.stream = null; this.quipUntil = 0; this.nextSniff = 0;
    this.reset(); this.guard = true; this.deafUntil = 0;
  }
  onPartial(f) { this.partial = f; }
  onFinal() {}
  onState() {}
  // A small sound of his is playing, so faint noise isn't you.
  quip(ms) { this.quipUntil = performance.now() + ms + 150; }
  reset() { this.pieces = []; this.talking = false; this.hot = 0; this.quiet = 0; this.room = .01; this.echo = 0; this.guardedFor = 0; }

  wants() { return SAFARI ? {echoCancellation: false} : {echoCancellation: true, noiseSuppression: true, autoGainControl: true, voiceIsolation: this.focus}; }
  // Must be called from a press the first time, so the browser allows it.
  async open() {
    if (this.line) return;
    const line = this.line = {context: new AudioContext()};
    try {
      line.stream = await navigator.mediaDevices.getUserMedia({audio: this.wants()});
      await line.context.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
      if (this.line !== line) return this.shut(line);
      const node = line.node = new AudioWorkletNode(line.context, 'mic', {numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit'});
      node.port.onmessage = e => { if (this.line === line) this.take(e.data); };
      line.context.onstatechange = () => { if (this.line === line && !document.hidden && !['running', 'closed'].includes(line.context.state)) line.context.resume().catch(() => {}); };
      this.plug(line);
      await line.context.resume();
      this.reset(); this.connect();
    } catch (e) {
      this.close(line);
      throw {code: e.name === 'NotAllowedError' ? 'not_granted' : 'unavailable', bySystem: /system/i.test(e.message)};
    }
  }
  plug(line) {
    line.source?.disconnect(); line.source = line.context.createMediaStreamSource(line.stream); line.source.connect(line.node);
    line.stream.getAudioTracks().forEach(t => { t.enabled = !this.held; });
    keep(line.stream, () => this.line === line, async () => {
      const stream = await navigator.mediaDevices.getUserMedia({audio: this.wants()});
      if (this.line !== line) return stream.getTracks().forEach(t => t.stop());
      line.stream = stream; this.plug(line);
    }, () => { this.close(); this.on.lost(); });
  }
  shut(line) { line.stream?.getTracks().forEach(t => { t.onended = t.onmute = null; t.stop(); }); if (line.context.state !== 'closed') line.context.close(); }
  close(line = this.line) { if (!line) return; this.shut(line); if (this.line === line) this.line = null; this.guard = true; this.stream?.close(); this.stream = null; }

  // Sends what you say while you say it. If that isn't possible, words() sends the recording instead.
  connect() {
    if (this.stream?.fits(this)) return;
    this.stream?.close();
    this.stream = new Stream(this, text => { if (this.talking) this.partial({text}); });
  }

  // He answered while you were still going.
  rushed() { this.slack = Math.min(1.8, this.slack*1.25); }
  // On mute the microphone itself goes silent, and what was half said is dropped.
  hold(on) { this.held = on; this.line?.stream?.getAudioTracks().forEach(t => { t.enabled = !on; }); if (on && this.talking) { this.talking = false; this.pieces = []; this.stream?.drop(); } }
  // That voice was yours after all.
  learn() { this.ear.learn(); this.other = []; }
  // Keys are loud next to a laptop's microphone, so typing doesn't count as talking.
  typing() { this.deafUntil = performance.now() + 900; }
  // Listening for your turn. What you said while cutting in is kept.
  listen() { if (this.guard && this.speaking) this.tail = performance.now() + TAIL_MS; this.guard = this.speaking = false; this.guardedFor = 0; this.connect(); }
  // Others are talking near you: a TV, or people in the room.
  get crowded() { return performance.now() - this.farAt < CROWD_MS; }
  // How loud a voice must be to be yours rather than theirs. It needs both to be known and well apart, so that
  // you are never shut out; where they aren't, the words decide.
  get near() {
    if (!this.focus || !this.crowded) return 0;
    const them = middle(this.far), you = this.ear.usual;
    return you > them*1.4 ? Math.min(Math.sqrt(you*them), you*.6) : 0;
  }
  // What was just heard wasn't said to him.
  passed(pieces = this.last) {
    this.ear.unlearn(); this.farAt = performance.now();
    if (pieces?.length) this.far = [...this.far, loudness(pieces)].slice(-5);
    if (this.over) this.wary = Math.min(4, this.wary*1.5);
  }
  // Settles the words so far, in the middle of talk that doesn't stop, to see whose they are.
  check() {
    if (!this.talking || !this.stream) return;
    this.run = RUN_MS - RUN_AGAIN_MS; this.stream.finish(); const {pieces} = this;
    this.stream.text().then(text => { if (text && this.talking && this.pieces === pieces) this.on.running(text); });
  }
  // As loud as you usually are, so not an echo of him.
  sureOf(pieces = this.pieces) { const {usual} = this.ear; return usual > 0 && !!pieces?.length && loudness(pieces) > usual*.7; }
  // Lets go of what is being said and listens afresh.
  skip() { this.last = this.pieces; this.talking = false; this.hot = 0; this.pieces = []; this.stream?.drop(); this.connect(); }
  // Whether the microphone still sends anything. Phones sometimes stop it without a word.
  get dead() { return !!this.line?.node && !this.held && performance.now() - this.alive > 4000; }
  async revive() {
    const line = this.line; if (!line || this.reviving) return; this.reviving = true; this.alive = performance.now();
    try {
      await Promise.race([line.context.resume(), new Promise(r => setTimeout(r, 500))]);
      if (line.context.state !== 'running') { this.close(line); await this.open(); }
      else { const stream = await navigator.mediaDevices.getUserMedia({audio: this.wants()}); line.stream.getTracks().forEach(t => { t.onended = t.onmute = null; t.stop(); }); line.stream = stream; this.plug(line); }
    } finally { this.reviving = false; this.alive = performance.now(); }
  }
  // Chief is thinking or, with speaking set, talking.
  // From one sentence to the next nothing changes, or he would be deaf at the start of each.
  watch(speaking = false) { if (speaking && this.guard && this.speaking) return; this.guard = true; this.speaking = speaking; this.guardedFor = 0; this.echo = this.crowded ? middle(this.far) : 0; this.hot = 0; if (this.talking) { this.talking = false; this.pieces = []; this.stream?.drop(); } }

  take({sound, loud}) {
    this.alive = performance.now();
    if (this.held) return;
    this.pieces.push(sound);
    // Quietest lately is the room itself. On guard, whatever leaks from the speakers is the floor.
    if (!this.guard && !this.talking) this.room = loud < this.room ? loud : Math.min(.03, this.room*1.01 + 1e-6);
    let bar = Math.max(.008, this.room*3, this.near), need = 4;
    const tail = !this.guard && this.alive < this.tail;
    if (tail && !this.talking) { bar = Math.max(bar, .025*this.wary, this.echo*2.2*this.wary); need = 6; }
    if (this.guard) {
      this.guardedFor += PIECE_MS;
      this.echo += (loud - this.echo)*(loud > this.echo ? .06 : .02);
      // You are close to the microphone; someone across the room or on the TV is not.
      bar = Math.max(.025*this.wary, this.room*4, this.echo*2.2*this.wary, this.focus ? this.ear.usual*.25 : 0, this.near); need = 6;
      // Echo cancelling needs a moment to settle each time he starts.
      if (this.speaking && (!this.canCutIn || this.guardedFor < 700)) bar = Infinity;
    }
    if ((this.deaf || performance.now() < this.deafUntil) && !this.talking) bar = Infinity;
    if (performance.now() < this.quipUntil) bar = Math.max(bar, .06);
    const heard = loud > (this.talking ? bar*.7 : bar);
    if (this.talking) {
      // Sound after a pause waits here until you go on, so the end of a turn leaves nothing behind.
      if (heard && this.quiet >= BREATH_MS) { this.on.resumed(); this.pieces.slice(-1 - (this.quiet - BREATH_MS)/PIECE_MS, -1).forEach(p => this.stream?.send(p)); }
      this.quiet = heard ? 0 : this.quiet + PIECE_MS;
      if (this.quiet === BREATH_MS && !this.crowded) this.run = 0; else this.run += PIECE_MS;
      if (this.run >= RUN_MS && this.quiet < BREATH_MS) this.check();
      if (heard) this.on.level(Math.min(1, loud*8));
      if (this.quiet <= BREATH_MS) this.stream?.send(sound);
      // Only words that came in after your last sound are likely to be all of them.
      if (this.quiet === LULL_MS && this.stream?.latest && this.alive - this.stream.latestAt < LULL_MS) this.on.lull(this.stream.latest);
      if (this.quiet === BREATH_MS) {
        this.stream?.finish();
        this.stream?.text().then(text => { if (text && this.talking && this.quiet >= BREATH_MS) { this.tone = this.ear.hear(this.pieces, text, false); this.on.breath(text, this.pieces.length*PIECE_MS); } else if (text === '' && this.talking && this.quiet >= BREATH_MS) this.sniff(); });
      }
      if (this.quiet >= patience(this.stream?.settled, this.slack) || this.pieces.length*PIECE_MS >= LONGEST_MS) this.on.ended();
      return;
    }
    this.hot = heard ? this.hot + 1 : Math.max(0, this.hot - 1);
    if (this.hot >= need) {
      const cutIn = this.guard; this.over = cutIn && this.speaking || tail; this.run = 0;
      this.talking = true; this.hot = this.quiet = 0; this.guard = false;
      this.connect(); this.stream.start(this.pieces);
      if (cutIn) this.on.cutIn(); else this.on.started();
    } else if (this.pieces.length > LEAD) this.pieces.shift();
  }

  // A sound with no words in it may be a laugh. The live line can't tell, so the recording goes to one that can.
  get voiced() { return (this.pieces.length - LEAD)*PIECE_MS - this.quiet; }
  sniff() {
    if (this.voiced < 350 || performance.now() < this.nextSniff) return;
    this.nextSniff = performance.now() + 2000;
    const me = this.sniffing = this.recorded(this.pieces).then(heard => {
      if (heard.laugh && this.sniffing === me && this.talking) {
        this.sniffing = null; const going = this.quiet < BREATH_MS;
        if (!going) { this.talking = false; this.pieces = []; this.stream?.drop(); }
        this.on.laughed(going);
      }
      return heard;
    }, () => null);
  }
  async recorded(pieces) {
    const form = new FormData();
    form.set('language', codeOf(this.language)); form.set('sound', wav(pieces), 'speech.wav');
    for (const word of this.own) form.append('word', word);
    const r = await ask('api/hear', {method: 'POST', body: form, signal: AbortSignal.timeout(9000)}), answer = await r.json().catch(() => ({}));
    if (!r.ok) throw {code: answer.code ?? 'unavailable'};
    return answer;
  }

  // Sends off what was said and resolves with the words. `laughed` is set when it was a laugh instead.
  async words() {
    const {pieces, stream, sniffing} = this; this.last = pieces;
    this.spokeMs = this.voiced; this.laughed = false; this.sniffing = null;
    this.pieces = []; this.talking = false;
    if (stream && this.quiet < BREATH_MS) stream.finish();
    const quick = stream?.text();
    this.watch();
    const text = await Promise.race([quick, new Promise(r => setTimeout(r, 1500, null))]);
    const heard = text => { this.other = this.focus ? this.ear.stranger(pieces) : []; this.tone = this.ear.hear(pieces, text, !this.other.length); this.slack = Math.max(1, this.slack*.98); return text; };
    if (text) return heard(text);
    if (text === '') {
      // No words. It was a laugh, or the live line missed something.
      if (this.spokeMs < 350) return heard('');
      const second = await (sniffing ?? this.recorded(pieces).catch(() => null));
      this.laughed = !!second?.laugh && !second.text;
      return heard(this.spokeMs > 800 && second?.text || '');
    }
    stream?.close();                 // it isn't answering, so start afresh next time
    const answer = await this.recorded(pieces); this.laughed = !!answer.laugh && !answer.text;
    return heard(answer.text);
  }
}

const middle = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0;
// How loud a voice is, 0 to 1, leaving out the gaps between its words.
function loudness(pieces) {
  const loud = pieces.map(p => { let s = 0; for (const v of p) s += v*v; return Math.sqrt(s/p.length)/32768; }), top = Math.max(...loud);
  return middle(loud.filter(l => l > top*.12));
}

// A line to ElevenLabs' live listening. It stays open between turns, but sound goes down it only
// while you talk. Words settle each time you pause.
class Stream {
  constructor({language, own, known}, partial) {
    this.key = JSON.stringify([language, own, known]); this.partial = partial; this.waiting = []; this.last = performance.now();
    this.clear();
    this.opening = this.open(codeOf(language), own, known).catch(() => this.close());
  }
  fits({language, own, known}) { return !this.closed && this.key === JSON.stringify([language, own, known]) && performance.now() - this.last < 10*60000; }
  clear() { this.settled = this.latest = ''; this.answered = false; this.fresh = 0; this.asked = null; this.live = false; }

  async open(language, own, known) {
    const {token, expected} = await post('api/pass', {}).then(r => r.json());
    if (this.closed) return;
    // His own two languages are always understood as well, and so is any you have used before. A
    // language that isn't listed comes out as nonsense in one that is.
    const others = [...new Set(['ar', 'en', ...known.map(codeOf)])].filter(l => l !== language), query = new URLSearchParams({model_id: 'scribe_v2_realtime', audio_format: 'pcm_16000', commit_strategy: 'manual', language_code: language, token});
    others.forEach(l => query.append('secondary_languages', l));
    const ws = this.ws = new WebSocket(`wss://api.elevenlabs.io/v1/speech-to-text/realtime?${query}`);
    ws.onmessage = ({data}) => {
      const m = JSON.parse(data);
      if (m.message_type === 'session_started') {
        this.write({message_type: 'update_keyterms', keyterms: fit([...own, ...(others.length > 1 ? [] : expected)])});
        this.ready = true; for (const w of this.waiting.splice(0)) this.write(w);
      }
      else if (m.message_type === 'partial_transcript') { if (this.live && m.text) { this.latestAt = performance.now(); this.partial(this.latest = join(this.settled, m.text)); } }
      else if (m.message_type === 'committed_transcript') {
        if (this.asked) { this.answered = true; this.settled = join(this.settled, m.text); this.asked.done(this.settled); this.asked = null; }
      }
      else if (!/^(keyterms_|scribe_warning|committed_transcript_with)/.test(m.message_type)) this.close();
    };
    ws.onclose = ws.onerror = () => this.close();
  }
  close() {
    if (this.closed) return;
    this.closed = true; this.ws?.close(); this.asked?.done(null); this.asked = null; this.settled = '';
  }
  write(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  put(m) { if (this.closed) return; if (this.ready) this.write(m); else this.waiting.push(m); }

  start(pieces) { this.drop(); this.clear(); this.live = true; this.last = performance.now(); pieces.forEach(p => this.send(p)); }
  send(piece) { this.fresh++; this.put({message_type: 'input_audio_chunk', audio_base_64: base64(piece), commit: false, sample_rate: 16000}); }
  // Settles the words so far. Less than about a third of a second is too little to settle.
  finish() {
    if (this.closed || !this.live || this.fresh*PIECE_MS < 350) return;
    this.fresh = 0;
    const before = this.asked; let done;
    const answer = new Promise(r => { done = r; });
    this.asked = {answer, done: text => { before?.done(text); done(text); }};
    this.put({message_type: 'input_audio_chunk', audio_base_64: '', commit: true, sample_rate: 16000});
  }
  // What was said so far, once settled, or null if this line can't tell.
  text() { return this.closed ? Promise.resolve(null) : this.asked?.answer ?? Promise.resolve(this.answered ? this.settled : null); }
  // Whatever was left unsettled must not turn up in the next turn.
  drop() { if (this.live && (this.fresh || this.asked)) this.close(); this.live = false; }
}
const join = (a, b) => (a + ' ' + b).trim();
const base64 = piece => { let s = ''; for (const b of new Uint8Array(piece.buffer, piece.byteOffset, piece.byteLength)) s += String.fromCharCode(b); return btoa(s); };
// ElevenLabs takes at most 100 words, and 1,000 letters in all.
function fit(words) { let room = 950; return [...new Set(words)].slice(0, 100).filter(w => (room -= w.length + 1) > 0); }

function wav(pieces, rate = 16000) {
  const bytes = pieces.reduce((n, p) => n + p.byteLength, 0), head = new DataView(new ArrayBuffer(44));
  const text = (at, s) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); head.setUint32(4, 36 + bytes, true); text(8, 'WAVEfmt '); head.setUint32(16, 16, true);
  head.setUint16(20, 1, true); head.setUint16(22, 1, true); head.setUint32(24, rate, true); head.setUint32(28, rate*2, true);
  head.setUint16(32, 2, true); head.setUint16(34, 16, true); text(36, 'data'); head.setUint32(40, bytes, true);
  return new Blob([head, ...pieces], {type: 'audio/wav'});
}

// The browser's speech recognition, which must be told the language.
class Ears {
  handsFree = true;
  static create() {
    const Engine = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    return Engine ? new Ears(Engine) : null;
  }
  constructor(Engine) { this.Engine = Engine; this.language = 'ar-KW'; this.partials = []; this.finals = new Set(); this.states = []; }
  onPartial(f) { this.partials.push(f); }
  onFinal(f) { this.finals.add(f); return () => this.finals.delete(f); }
  onState(f) { this.states.push(f); }

  start() {
    this.engine?.abort();
    const e = this.engine = new this.Engine();
    Object.assign(e, {lang: this.language, continuous: true, interimResults: true});
    return new Promise((ok, no) => {
      e.onstart = () => ok();
      e.onresult = ev => {
        let partial = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const text = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) this.finals.forEach(f => f({text})); else partial += text;
        }
        if (partial) this.partials.forEach(f => f({text: partial}));
      };
      e.onerror = ev => { this.error = ev.error; no({code: ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'not_granted' : 'unavailable'}); };
      e.onend = () => {
        const replaced = this.engine !== e && !e.finished;
        if (this.engine === e) this.engine = null;
        no({code: 'unavailable'});
        e.finished?.();
        if (!replaced) this.states.forEach(f => f({state: 'idle', reason: e.finished ? 'stopped' : 'ended'}));
      };
      e.start();
    });
  }
  cancel() { this.engine?.abort(); }
  stop() {
    const e = this.engine;
    if (!e) return Promise.resolve();
    return new Promise(done => { e.finished = done; e.stop(); });
  }
}
