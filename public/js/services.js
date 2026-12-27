// Finds what Chief can think, speak and hear with. On claude.ai that is Claude's own
// services. On his own site it is our server and the browser's microphone. Both come back
// in the same shape, so the rest of the page doesn't care which it has.

// Browsers only allow sound after a press, and only some kinds of press count in each. So this
// listens from the moment the page opens: entering the access code may be the only one.
let speakers = null;
const wake = () => {
  speakers ??= new AudioContext();
  if (speakers.state !== 'running') speakers.resume().catch(() => {});
};
for (const kind of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(kind, wake, true);

export async function connect(askForCode) {
  if (window.claude?.use) {
    const use = name => window.claude.use(name).catch(() => null);
    return {brain: use('sample'), tts: use('tts'), ears: use('dictation'), voices: ['rounded', 'buttery', 'glassy', 'airy'], where: 'claude'};
  }
  const config = await fetch('api/config').then(r => r.ok ? r.json() : null).catch(() => null);
  if (!config?.chief) return {brain: null, tts: null, ears: null, voices: [], where: 'nowhere'};
  if (config.missing.length) return {brain: null, tts: null, ears: null, voices: [], where: 'unfinished', missing: config.missing};
  if (!config.open) await askForCode(code => post('api/login', {code}));
  return {brain: brain(), tts: config.voices.length ? new Speaker() : null, ears: findEars(), voices: config.voices, where: 'own'};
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
  const ask = async (messages, {signal, onText}) => {
    const r = await post('api/chat', {messages, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone}, signal);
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
  constructor() {
    this.lines = () => {}; this.places = () => {};
    this.queue = Promise.resolve(); this.loads = []; this.gen = 0; this.now = null;
    this.blocked = () => {};       // called with true when the browser holds the sound back, false when it plays
  }
  onLine(f) { this.lines = f; }
  onPosition(f) { this.places = f; }

  add([{text, voice, id}]) {
    const gen = this.gen, stop = this.stopper ??= new AbortController();
    const before = this.loads.at(-2) ?? Promise.resolve();
    const load = before.catch(() => {}).then(() => this.load(text, voice, stop.signal));
    load.catch(() => {}); this.loads.push(load);
    const played = this.queue.catch(() => {}).then(async () => {
      const sound = await load.catch(e => { throw gen === this.gen ? e : {code: 'stopped'}; });
      if (gen !== this.gen) throw {code: 'stopped'};
      return this.play(sound, id);
    });
    this.queue = played.catch(() => {});
    return played;
  }

  async load(text, voice, signal) {
    const r = await post('api/speak', {text, voice}, signal);
    let bytes, starts;
    if (r.headers.get('content-type').includes('json')) {
      const {audio_base64, alignment} = await r.json();
      bytes = Uint8Array.from(atob(audio_base64), c => c.charCodeAt(0)).buffer;
      if (alignment?.characters.join('') === text) starts = alignment.character_start_times_seconds;
      // The service counts characters; the page counts UTF-16 units. They differ only for rare signs.
      if (starts && starts.length !== text.length) starts = undefined;
    } else bytes = await r.arrayBuffer();
    speakers ??= new AudioContext();
    const buffer = await speakers.decodeAudioData(bytes);
    return {buffer, starts, ...edges(buffer)};
  }

  // Waits for the speakers rather than mouthing the words in silence.
  async ready() {
    const gen = this.gen, until = performance.now() + 10000;
    wake();
    for (let i = 0; speakers.state !== 'running'; i++) {
      if (gen !== this.gen) throw {code: 'stopped'};
      if (performance.now() > until) throw {code: 'no_gesture'};
      if (i === 6) this.blocked(true);
      await new Promise(r => setTimeout(r, 50));
    }
    if (gen !== this.gen) throw {code: 'stopped'};
    this.blocked(false);
  }

  async play({buffer, starts, from, to, force}, id) {
    await this.ready();
    return new Promise((done, failed) => {
      const source = speakers.createBufferSource();
      source.buffer = buffer; source.connect(speakers.destination);
      this.now = {source, failed};
      source.onended = () => { this.now = null; done({playedMs: buffer.duration*1000}); };
      source.start();
      this.lines({id, sound: {starts, from, to, force}});
      // Bluetooth and some phones play late; hold the lips back to match.
      this.places({id, ms: -(speakers.outputLatency || 0)*1000});
    });
  }

  async stop() {
    this.gen++; this.stopper?.abort(); this.stopper = null; this.loads = [];
    if (this.now) { const {source, failed} = this.now; this.now = null; source.onended = null; source.stop(); failed({code: 'stopped'}); }
    this.queue = Promise.resolve();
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
  const sound = {force: force.map(f => Math.min(1, f/top))};
  return a === b ? {...sound, from: 0, to: buffer.duration*1000} : {...sound, from: a/buffer.sampleRate*1000, to: b/buffer.sampleRate*1000};
}

// Keeps the microphone open through a whole conversation. It works out on this device when you
// start and stop talking, and only what you said goes to the server, so silence is never sent.
// While Chief thinks or talks it is on guard, and only a clear voice counts as cutting in.
const PIECE_MS = 50, LEAD = 12, PAUSE_MS = 1200, LONGEST_MS = 45000;
class Listener {
  handsFree = true; canCutIn = true;
  constructor() { this.language = 'ar-KW'; this.on = {level() {}, started() {}, ended() {}, cutIn() {}, lost() {}}; this.reset(); this.guard = true; this.deafUntil = 0; }
  onPartial() {}                 // the words come all at once, at the end
  onFinal() {}
  onState() {}
  reset() { this.pieces = []; this.talking = false; this.hot = 0; this.quiet = 0; this.room = .01; this.echo = 0; this.guardedFor = 0; }

  // Must be called from a press the first time, so the browser allows it.
  async open() {
    if (this.line) return;
    const line = this.line = {context: new AudioContext()};
    try {
      line.stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}});
      await line.context.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
      if (this.line !== line) return this.shut(line);
      const node = new AudioWorkletNode(line.context, 'mic', {numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit'});
      node.port.onmessage = e => { if (this.line === line) this.take(e.data); };
      line.context.createMediaStreamSource(line.stream).connect(node);
      line.stream.getTracks().forEach(t => { t.onended = () => { if (this.line === line) { this.close(); this.on.lost(); } }; });
      await line.context.resume();
      this.reset();
    } catch (e) {
      this.close(line);
      throw {code: e.name === 'NotAllowedError' ? 'not_granted' : 'unavailable'};
    }
  }
  shut(line) { line.stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); if (line.context.state !== 'closed') line.context.close(); }
  close(line = this.line) { if (!line) return; this.shut(line); if (this.line === line) this.line = null; this.guard = true; }

  // Keys are loud next to a laptop's microphone, so typing doesn't count as talking.
  typing() { this.deafUntil = performance.now() + 900; }
  // Listening for your turn. What you said while cutting in is kept.
  listen() { this.guard = false; this.guardedFor = 0; }
  // Chief is thinking or, with speaking set, talking.
  watch(speaking = false) { this.guard = true; this.speaking = speaking; this.guardedFor = 0; this.echo = 0; this.hot = 0; if (this.talking) { this.talking = false; this.pieces = []; } }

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
    const heard = loud > (this.talking ? bar*.7 : bar);
    if (this.talking) {
      this.quiet = heard ? 0 : this.quiet + PIECE_MS;
      if (heard) this.on.level(Math.min(1, loud*8));
      if (this.quiet >= PAUSE_MS || this.pieces.length*PIECE_MS >= LONGEST_MS) this.on.ended();
      return;
    }
    this.hot = heard ? this.hot + 1 : Math.max(0, this.hot - 1);
    if (this.hot >= need) {
      const cutIn = this.guard;
      this.talking = true; this.hot = this.quiet = 0; this.guard = false;
      if (cutIn) this.on.cutIn(); else this.on.started();
    } else if (this.pieces.length > LEAD) this.pieces.shift();
  }

  // Sends off what was said and resolves with the words.
  async words() {
    const {pieces} = this;
    this.pieces = []; this.talking = false; this.watch();
    const r = await fetch('api/hear?language=' + this.language.slice(0, 2), {method: 'POST', headers: {'content-type': 'audio/wav'}, body: wav(pieces)});
    const answer = await r.json().catch(() => ({}));
    if (!r.ok) throw {code: answer.code ?? 'unavailable'};
    return answer.text;
  }
}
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
