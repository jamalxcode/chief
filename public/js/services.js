// Finds what Chief can think, speak and hear with. On claude.ai that is Claude's own
// services. On his own site it is our server and the browser's microphone. Both come back
// in the same shape, so the rest of the page doesn't care which it has.

// His voice comes out of one plain audio player, apart from the microphone and the lips, since that
// is what every browser plays most reliably. Browsers only allow sound after a press, so the player
// is started with silence on the first one, wherever it lands.
const player = new Audio();
// A second one for the small sounds he makes while you talk or he thinks.
const aside = new Audio();
let unlocked = false, busy = false, talking = false;
const wake = async () => {
  if (unlocked || busy || talking) return;
  busy = true;
  try {
    player.src = aside.src = URL.createObjectURL(tone(0, .05));
    await Promise.all([player.play(), aside.play()]);
    unlocked = true;
  } catch {}
  busy = false;
};
for (const kind of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(kind, wake, true);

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
  const config = await fetch('api/config').then(r => r.ok ? r.json() : null).catch(() => null);
  if (!config?.chief) return {brain: null, tts: null, ears: null, voices: [], where: 'nowhere'};
  if (config.missing.length) return {brain: null, tts: null, ears: null, voices: [], where: 'unfinished', missing: config.missing};
  if (!config.open) await askForCode(code => post('api/login', {code}));
  return {brain: brain(), tts: config.voices.length ? new Speaker(config.voiceId) : null, ears: findEars(), voices: config.voices, where: 'own'};
}

// ElevenLabs listens if its key allows, since it knows Kuwaiti better; otherwise the browser does.
async function findEars() {
  if (window.AudioWorkletNode && navigator.mediaDevices) {
    const {ready} = await fetch('api/hear').then(r => r.json()).catch(() => ({}));
    if (ready) return new Listener();
  }
  return Ears.create();
}

async function post(url, body, signal) {
  const r = await fetch(url, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body), signal});
  if (r.ok) return r;
  const {code} = await r.json().catch(() => ({}));
  throw {code: code ?? 'unavailable'};
}

function brain() {
  const ask = async (messages, {signal, onText, about}) => {
    const r = await post('api/chat', {messages, ...about, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone}, signal);
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = '';
    for (;;) {
      const {value, done} = await reader.read();
      if (done) return {text};
      text += value; onText({text});
    }
  };
  ask.knowsChief = true;
  return ask;
}

// Plays sentences in order, fetching up to two ahead so he doesn't pause between them.
class Speaker {
  tones = true;                    // takes a mood, and what was said before
  constructor(voiceId) {
    this.voiceId = voiceId; this.quips = new Map(); this.quipping = Promise.resolve();
    this.lines = () => {}; this.places = () => {};
    this.blocked = () => {};       // called with true when the browser holds the sound back, false when it plays
    this.queue = Promise.resolve(); this.loads = []; this.gen = 0; this.now = null;
  }
  onLine(f) { this.lines = f; }
  onPosition(f) { this.places = f; }

  add([{text, voice, id, mood, before}]) {
    const gen = this.gen, stop = this.stopper ??= new AbortController();
    const earlier = this.loads.at(-2) ?? Promise.resolve();
    const load = earlier.catch(() => {}).then(() => this.load(text, voice, stop.signal, {mood, before}));
    load.catch(() => {}); this.loads.push(load);
    const played = this.queue.catch(() => {}).then(async () => {
      const sound = await load.catch(e => { throw gen === this.gen ? e : {code: 'stopped'}; });
      await this.quipping;           // let a small sound finish first
      if (gen !== this.gen) throw {code: 'stopped'};
      return this.play(sound, id);
    });
    this.queue = played.catch(() => {});
    return played;
  }

  // Small sounds are made once per browser and kept, so they are ready the moment they fit.
  async prepare(quips, voice) {
    const kept = await caches.open('chief-quips-1').catch(() => null);
    for (const {text, mood} of quips) {
      const key = `https://quips.invalid/${voice}-${this.voiceId}/${encodeURIComponent(text)}`;
      if (this.quips.has(voice + text)) continue;
      try {
        let r = await kept?.match(key);
        if (!r) { r = await post('api/speak', {text, voice, mood}); await kept?.put(key, r.clone()); }
        this.quips.set(voice + text, await this.read(r, text));
      } catch { return; }
    }
  }
  // Says one if it is ready and he is free, and answers with its sound.
  quip(text, voice, volume = 1) {
    const sound = this.quips.get(voice + text);
    if (!sound || this.now || !unlocked) return null;
    const src = URL.createObjectURL(sound.file);
    aside.src = src; aside.volume = volume;
    this.quipping = new Promise(done => {
      aside.onended = aside.onerror = aside.onpause = done;
      setTimeout(done, sound.to + 150);
      aside.play().catch(done);
    }).then(() => URL.revokeObjectURL(src));
    return sound;
  }
  hush() { aside.pause(); }

  async load(text, voice, signal, tone = {}) {
    return this.read(await post('api/speak', {text, voice, ...tone}, signal), text);
  }
  async read(r, text) {
    let bytes, starts;
    if (r.headers.get('content-type').includes('json')) {
      const {audio_base64, alignment} = await r.json();
      bytes = Uint8Array.from(atob(audio_base64), c => c.charCodeAt(0));
      if (alignment?.characters.join('') === text) starts = alignment.character_start_times_seconds;
      // The service counts characters; the page counts UTF-16 units. They differ only for rare signs.
      if (starts && starts.length !== text.length) starts = undefined;
    } else bytes = new Uint8Array(await r.arrayBuffer());
    const file = new Blob([bytes], {type: String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' ? 'audio/wav' : 'audio/mpeg'});
    // Reading the sound for the lips needs no speakers and no press.
    const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes.buffer);
    return {file, starts, seconds: buffer.duration, ...edges(buffer)};
  }

  play({file, starts, from, to, force, accents, seconds}, id = null) {
    return new Promise((done, failed) => {
      const src = URL.createObjectURL(file), off = new AbortController(), {signal} = off;
      const finish = (settle, value) => {
        if (signal.aborted) return;
        off.abort(); clearInterval(watch); talking = false; player.pause(); URL.revokeObjectURL(src); this.now = null; settle(value);
      };
      this.now = {stop: () => finish(failed, {code: 'stopped'})};
      const on = (kind, f) => player.addEventListener(kind, f, {signal});
      let began = false, still = 0, held = false, last = 0;
      on('playing', () => {
        this.blocked(false); held = false;
        if (!began) { began = true; this.lines({id, sound: {starts, from, to, force, accents}}); }
        this.places({id, ms: player.currentTime*1000});
      });
      on('timeupdate', () => { if (began) this.places({id, ms: player.currentTime*1000}); });
      on('ended', () => finish(done, {playedMs: seconds*1000}));
      on('error', () => finish(failed, {code: 'player', detail: player.error?.message}));
      const go = () => player.play().then(() => { unlocked = true; }, e => {
        if (signal.aborted) return;
        if (e.name !== 'NotAllowedError') return finish(failed, {code: 'player', detail: e.name});
        // Hold the line until a press, rather than mouthing it in silence.
        if (!held) { held = true; this.blocked(true); }
      });
      for (const kind of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(kind, () => { if (held) go(); }, {signal, capture: true});
      const watch = setInterval(() => {
        still = player.currentTime > last ? 0 : still + 250; last = player.currentTime;
        if (still > (held ? 10000 : 4000)) finish(failed, {code: held ? 'no_gesture' : 'player', detail: 'stuck'});
      }, 250);
      talking = true; player.muted = false; player.volume = 1; player.src = src;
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
    await how('Ding', async () => ({file: tone(660, .7), seconds: .7}));
    await how('Chief', () => this.load('هلا والله، تسمعني زين؟', voice));
    const out = (await navigator.mediaDevices?.enumerateDevices().catch(() => []) ?? []).find(d => d.kind === 'audiooutput' && d.label);
    report.push(`Speakers: ${out?.label || 'the browser doesn’t say which'}.`);
    return report;
  }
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
  return a === b ? {...sound, from: 0, to: buffer.duration*1000} : {...sound, from: a/buffer.sampleRate*1000, to: b/buffer.sampleRate*1000};
}

// Keeps the microphone open through a whole conversation. It works out on this device when you
// start and stop talking, and only what you said goes to the server, so silence is never sent.
// While Chief thinks or talks it is on guard, and only a clear voice counts as cutting in.
const PIECE_MS = 50, LEAD = 12, LONGEST_MS = 45000;
// After this much quiet he looks at what you have said so far. If it sounds finished he answers
// soon after; if you broke off in the middle he waits longer.
const BREATH_MS = 300, DONE_MS = 600, UNSURE_MS = 900, MIDWAY_MS = 1500;
const MIDWAY = /(?:[,،–-]|\.\.\.|…|(?:^|\s)(?:و|أو|بس|لأن|لان|عشان|علشان|يعني|اللي|إذا|لما|في|من|على|عن|مع|حق|and|but|or|so|because|if|when|that|the|a|an|to|of|in|with|for|my|like|um|uh)[.…]*)$/i;
export const unfinished = text => MIDWAY.test(text);
const patience = text => !text ? UNSURE_MS : unfinished(text) ? MIDWAY_MS : /[.!?؟]["'”’]?$/.test(text) ? DONE_MS : UNSURE_MS;
// In Safari, cancelling echo hands the Mac's sound to its phone-call mode, which can turn everything
// else down to nothing, Chief included. So there the microphone is used plainly, and since it would
// then hear him, cutting in takes a press.
const SAFARI = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
class Listener {
  handsFree = true; canCutIn = !SAFARI;
  constructor() {
    this.language = 'ar-KW'; this.own = [];     // your own names and words to expect
    // breath: you paused, with the words so far. resumed: you went on after it.
    this.on = {level() {}, started() {}, ended() {}, cutIn() {}, lost() {}, breath() {}, resumed() {}};
    this.partial = () => {}; this.stream = null; this.quipUntil = 0;
    this.reset(); this.guard = true; this.deafUntil = 0;
  }
  onPartial(f) { this.partial = f; }
  onFinal() {}
  onState() {}
  // A small sound of his is playing, so faint noise isn't you.
  quip(ms) { this.quipUntil = performance.now() + ms + 150; }
  reset() { this.pieces = []; this.talking = false; this.hot = 0; this.quiet = 0; this.room = .01; this.echo = 0; this.guardedFor = 0; }

  // Must be called from a press the first time, so the browser allows it.
  async open() {
    if (this.line) return;
    const line = this.line = {context: new AudioContext()};
    try {
      line.stream = await navigator.mediaDevices.getUserMedia({audio: SAFARI ? {echoCancellation: false} : {echoCancellation: true, noiseSuppression: true, autoGainControl: true}});
      await line.context.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
      if (this.line !== line) return this.shut(line);
      const node = new AudioWorkletNode(line.context, 'mic', {numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit'});
      node.port.onmessage = e => { if (this.line === line) this.take(e.data); };
      line.context.createMediaStreamSource(line.stream).connect(node);
      line.stream.getTracks().forEach(t => { t.onended = () => { if (this.line === line) { this.close(); this.on.lost(); } }; });
      await line.context.resume();
      this.reset(); this.connect();
    } catch (e) {
      this.close(line);
      throw {code: e.name === 'NotAllowedError' ? 'not_granted' : 'unavailable', bySystem: /system/i.test(e.message)};
    }
  }
  shut(line) { line.stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); if (line.context.state !== 'closed') line.context.close(); }
  close(line = this.line) { if (!line) return; this.shut(line); if (this.line === line) this.line = null; this.guard = true; this.stream?.close(); this.stream = null; }

  // Sends what you say while you say it. If that isn't possible, words() sends the recording instead.
  connect() {
    if (this.stream?.fits(this)) return;
    this.stream?.close();
    this.stream = new Stream(this, text => { if (this.talking) this.partial({text}); });
  }

  // Keys are loud next to a laptop's microphone, so typing doesn't count as talking.
  typing() { this.deafUntil = performance.now() + 900; }
  // Listening for your turn. What you said while cutting in is kept.
  listen() { this.guard = false; this.guardedFor = 0; this.connect(); }
  // Chief is thinking or, with speaking set, talking.
  watch(speaking = false) { this.guard = true; this.speaking = speaking; this.guardedFor = 0; this.echo = 0; this.hot = 0; if (this.talking) { this.talking = false; this.pieces = []; this.stream?.drop(); } }

  take({sound, loud}) {
    this.pieces.push(sound);
    // Quietest lately is the room itself. On guard, whatever leaks from the speakers is the floor.
    if (!this.guard && !this.talking) this.room = loud < this.room ? loud : Math.min(.03, this.room*1.01 + 1e-6);
    let bar = Math.max(.008, this.room*3), need = 4;
    if (this.guard) {
      this.guardedFor += PIECE_MS;
      this.echo += (loud - this.echo)*(loud > this.echo ? .06 : .02);
      bar = Math.max(.025, this.room*4, this.echo*2.2); need = 6;
      // Echo cancelling needs a moment to settle each time he starts.
      if (this.speaking && (!this.canCutIn || this.guardedFor < 700)) bar = Infinity;
    }
    if (performance.now() < this.deafUntil && !this.talking) bar = Infinity;
    if (performance.now() < this.quipUntil) bar = Math.max(bar, .06);
    const heard = loud > (this.talking ? bar*.7 : bar);
    if (this.talking) {
      // Sound after a pause waits here until you go on, so the end of a turn leaves nothing behind.
      if (heard && this.quiet >= BREATH_MS) { this.on.resumed(); this.pieces.slice(-1 - (this.quiet - BREATH_MS)/PIECE_MS, -1).forEach(p => this.stream?.send(p)); }
      this.quiet = heard ? 0 : this.quiet + PIECE_MS;
      if (heard) this.on.level(Math.min(1, loud*8));
      if (this.quiet <= BREATH_MS) this.stream?.send(sound);
      if (this.quiet === BREATH_MS) {
        this.stream?.finish();
        this.stream?.text().then(text => { if (text && this.talking && this.quiet >= BREATH_MS) this.on.breath(text, this.pieces.length*PIECE_MS); });
      }
      if (this.quiet >= patience(this.stream?.settled) || this.pieces.length*PIECE_MS >= LONGEST_MS) this.on.ended();
      return;
    }
    this.hot = heard ? this.hot + 1 : Math.max(0, this.hot - 1);
    if (this.hot >= need) {
      const cutIn = this.guard;
      this.talking = true; this.hot = this.quiet = 0; this.guard = false;
      this.connect(); this.stream.start(this.pieces);
      if (cutIn) this.on.cutIn(); else this.on.started();
    } else if (this.pieces.length > LEAD) this.pieces.shift();
  }

  // Sends off what was said and resolves with the words.
  async words() {
    const {pieces, stream} = this;
    this.pieces = []; this.talking = false;
    if (stream && this.quiet < BREATH_MS) stream.finish();
    const quick = stream?.text();
    this.watch();
    const text = await Promise.race([quick, new Promise(r => setTimeout(r, 1500, null))]);
    if (typeof text === 'string') return text;
    stream?.close();                 // it isn't answering, so start afresh next time
    const form = new FormData();
    form.set('language', this.language.slice(0, 2)); form.set('sound', wav(pieces), 'speech.wav');
    for (const word of this.own) form.append('word', word);
    const r = await fetch('api/hear', {method: 'POST', body: form});
    const answer = await r.json().catch(() => ({}));
    if (!r.ok) throw {code: answer.code ?? 'unavailable'};
    return answer.text;
  }
}

// A line to ElevenLabs' live listening. It stays open between turns, but sound goes down it only
// while you talk. Words settle each time you pause.
class Stream {
  constructor({language, own}, partial) {
    this.key = JSON.stringify([language, own]); this.partial = partial; this.waiting = []; this.last = performance.now();
    this.clear();
    this.opening = this.open(language.slice(0, 2), own).catch(() => this.close());
  }
  fits({language, own}) { return !this.closed && this.key === JSON.stringify([language, own]) && performance.now() - this.last < 10*60000; }
  clear() { this.settled = ''; this.answered = false; this.fresh = 0; this.asked = null; this.live = false; }

  async open(language, own) {
    const {token, expected} = await post('api/pass', {}).then(r => r.json());
    if (this.closed) return;
    const other = language === 'ar' ? 'en' : 'ar';
    const ws = this.ws = new WebSocket(`wss://api.elevenlabs.io/v1/speech-to-text/realtime?${new URLSearchParams({model_id: 'scribe_v2_realtime', audio_format: 'pcm_16000', commit_strategy: 'manual', language_code: language, secondary_languages: other, token})}`);
    ws.onmessage = ({data}) => {
      const m = JSON.parse(data);
      if (m.message_type === 'session_started') {
        this.write({message_type: 'update_keyterms', keyterms: fit([...own, ...expected])});
        this.ready = true; for (const w of this.waiting.splice(0)) this.write(w);
      }
      else if (m.message_type === 'partial_transcript') { if (this.live && m.text) this.partial(join(this.settled, m.text)); }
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
  static languages = {'ar-KW': 'العربية', 'en-US': 'English'};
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
export const EAR_LANGUAGES = Ears.languages;
