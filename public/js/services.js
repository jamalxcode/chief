// Finds what Chief can think, speak and hear with. On claude.ai that is Claude's own
// services. On his own site it is our server and the browser's microphone. Both come back
// in the same shape, so the rest of the page doesn't care which it has.

export async function connect(askForCode) {
  if (window.claude?.use) {
    const use = name => window.claude.use(name).catch(() => null);
    return {brain: use('sample'), tts: use('tts'), ears: use('dictation'), voices: ['rounded', 'buttery', 'glassy', 'airy'], where: 'claude'};
  }
  const config = await fetch('api/config').then(r => r.ok ? r.json() : null).catch(() => null);
  if (!config?.chief) return {brain: null, tts: null, ears: null, voices: [], where: 'nowhere'};
  if (config.missing.length) return {brain: null, tts: null, ears: null, voices: [], where: 'unfinished', missing: config.missing};
  if (!config.open) await askForCode(code => post('api/login', {code}));
  return {brain: brain(), tts: config.voices.length ? new Speaker() : null, ears: Ears.create(), voices: config.voices, where: 'own'};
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
    // Browsers only allow sound after a press.
    this.context = null;
    const wake = () => { this.context ??= new AudioContext(); if (this.context.state === 'suspended') this.context.resume(); };
    for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, wake, true);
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
    if (!this.context) throw {code: 'no_gesture'};
    const buffer = await this.context.decodeAudioData(bytes);
    return {buffer, starts, ...edges(buffer)};
  }

  play({buffer, starts, from, to}, id) {
    return new Promise((done, failed) => {
      const source = this.context.createBufferSource();
      source.buffer = buffer; source.connect(this.context.destination);
      this.now = {source, failed};
      source.onended = () => { this.now = null; done({playedMs: buffer.duration*1000}); };
      source.start();
      this.lines({id, sound: {starts, from, to}});
      // Bluetooth and some phones play late; hold the lips back to match.
      this.places({id, ms: -(this.context.outputLatency || 0)*1000});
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
  return a === b ? {from: 0, to: buffer.duration*1000} : {from: a/buffer.sampleRate*1000, to: b/buffer.sampleRate*1000};
}

// The browser's speech recognition, which must be told the language.
class Ears {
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
        if (this.engine === e) this.engine = null;
        no({code: 'unavailable'});
        e.finished?.();
        this.states.forEach(f => f({state: 'idle', reason: e.finished ? 'stopped' : 'ended'}));
      };
      e.start();
    });
  }
  stop() {
    const e = this.engine;
    if (!e) return Promise.resolve();
    return new Promise(done => { e.finished = done; e.stop(); });
  }
}
export const EAR_LANGUAGES = Ears.languages;
