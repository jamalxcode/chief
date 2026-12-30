// Speaks a reply one beat at a time and reports where the mouth should be.
// Uses the Claude voice on claude.ai, ElevenLabs or Azure on Chief's own site (see
// services.js), the browser's own voice elsewhere, and timed captions when none can speak.
import {visemes, retime, heard, shapeAt, glideAt, pauses} from './visemes.js';
import {languageOf} from './languages.js';
import {CAST} from './persona.js';
import {self} from './who.js';
import {respell, oneByOne} from './brain.js';

const SILENT_MS = 68;
// How far ahead of the sound the lips are told to go, in ms. In people they open about a tenth of a second before the
// voice swells, and the face takes some time to get there and to be drawn. FINE also has lips follow the sound where the
// spelling leaves something out. For now it is on for Noura only.
const FINE = self === 'noura', LEAD = FINE ? 140 : 45;
// Between letters said slowly, this much silence.
const APART = 750;
// By what was heard in the voice, once that is known, and until then by the times that came with it.
const lips = (plain, sound, text) => {
  const guess = retime(plain, sound, FINE && text), {marks, until} = sound.ear ?? {}; if (!marks?.length) return guess;
  const known = heard(marks, sound.to); known.marks.push(...guess.marks.filter(m => m.at > until)); return known;
};
const wait = ms => new Promise(r => setTimeout(r, ms));

// Browsers don't say which of their voices are men's, so these go by name, best first.
const MEN = {
  ar: 'Fahed Hamed Majed Maged Naayf Hamdan Shakir Ali Taim Laith Rami Abdullah Bassel Moaz Saleh Omar Hedi Ismael Jamal Tarik'.split(' '),
  ru: 'Dmitry Pavel Yuri'.split(' '), fr: 'Henri Thomas Paul Claude Nicolas'.split(' '), ka: ['Giorgi'],
  en: 'Andrew Brian Christopher Guy Ryan Eric Daniel David Mark Alex Aaron Arthur Oliver Tom Fred Male'.split(' '),
};
export function mansVoice(voices, lang) {
  const spoken = voices.filter(v => v.lang.toLowerCase().split(/[-_]/)[0] === lang);
  for (const name of MEN[lang] ?? []) {
    const found = spoken.find(v => new RegExp(`\\b${name}(?![a-z])`, 'i').test(v.name));
    if (found) return found;
  }
  return null;
}
// Chrome fills its list of voices late, so ask early and give it a moment.
const browserVoices = async () => {
  if (!speechSynthesis.getVoices().length) {
    await Promise.race([new Promise(r => speechSynthesis.addEventListener('voiceschanged', r, {once: true})), wait(1000)]);
  }
  return speechSynthesis.getVoices();
};

// Quieter when gentle or late at night, full for a strong feeling.
const loudness = ({mood, level}, night, manner) => (night ? .75 : manner === 'calm' ? .88 : 1)*(level === 'strong' ? 1 : ['soft', 'concern', 'thinking'].includes(mood) ? .85 : .94);

// Where his head is going with his voice. It leads the sound by a little, as a head does.
const swayAt = (tune, ms) => { const k = Math.floor((ms + 160)/40); return tune ? {sway: {pitch: tune.pitch[k] ?? 0, swell: tune.swell[k] ?? 0}} : {}; };
export class Voice {
  constructor({onBeat, onRefused, onAccent = () => {}}) {
    this.onBeat = onBeat; this.onRefused = onRefused; this.onAccent = onAccent;
    this.fixes = [];               // your fixes for words he says wrong
    this.aside = null;
    this.name = null; this.muted = false;
    this.tts = null; this.turn = null; this.msPerUnit = 66; this.count = 0;
    this.current = null; this.pos = {ms:0, at:0};
  }

  use(tts) {
    this.tts = tts;
    tts.onLine(({id, sound}) => {
      const beat = this.turn?.beats.find(b => b.id === id);
      if (beat && sound) {
        // This can come more than once for a line, as the rest of its sound arrives.
        const past = beat === this.current ? this.pos.ms + performance.now() - this.pos.at : 0;
        beat.track = lips(beat.plain, sound, beat.spoken); beat.force = sound.force; beat.tune = sound.tune; beat.lead = sound.lead; beat.starts = sound.starts;
        const again = (sound.ear?.again ?? []).filter(c => c.to || sound.ended).map(c => ({...c, to: c.to ?? sound.seconds*1000}));
        const waits = !beat.slowly ? [] : pauses(sound.force).filter(([a, b]) => a > 0 && b < sound.force.length*40 && !again.some(c => c.at > a && c.at < b)).map(([a, b]) => ({at: Math.max(a + 60, ...again.filter(c => c.to > a && c.to < b).map(c => c.to + 20)), ms: APART - (b - a)})).filter(h => h.ms > 40);
        if (beat.slowly || again.length) sound.holds = [...waits.filter(h => !again.some(c => h.at >= c.at && h.at <= c.to)), ...again].sort((x, y) => x.at - y.at);
        beat.accents = (sound.accents ?? []).filter(a => a > past && a > (sound.lead ?? 0) && !again.some(c => a > c.at && a < c.to));
      }
      this.begin(beat);
    });
    // `rest`: the sound waits there this long before it goes on.
    tts.onPosition(({ms, id, rest = 0}) => { if (this.current && id === this.current.id) this.pos = {ms, at: performance.now() + rest}; });
  }

  begin(beat) {
    if (!beat || beat === this.current) return;
    this.current = beat; this.pos = {ms:0, at: performance.now()};
    this.onBeat(beat);
  }

  // Starts a reply. Call say() for each beat, then end(); `done` resolves true if all was said.
  open() {
    this.stop();
    const turn = {beats: [], live: true, closed: false, wake: () => {}};
    this.turn = turn;
    turn.done = this.run(turn);
    return turn;
  }
  say(turn, beat) {
    if (!turn.live) return;
    const {text: spoken, slowly} = this.said(beat);
    Object.assign(beat, {id: 'b' + (++this.count), spoken, slowly}); beat.plain = beat.track = visemes(spoken, FINE);
    const before = turn.beats.map(b => b.spoken).join(' ').slice(-300);
    // He draws breath before some of the long sentences, never before the first, which has to come at once.
    const ago = turn.beats.findLastIndex(b => b.breath);
    beat.breath = turn.beats.length > 0 && spoken.length > 75 && !beat.cue && !beat.who && (ago < 0 || turn.beats.length - ago > 3);
    turn.beats.push(beat);
    if (this.tts && !this.muted && !turn.silent) {
      beat.sound = this.tts.add([{id: beat.id, volume: this.tts.tones && loudness(beat, this.night, this.manner), ...this.how(beat, spoken, before)}]);
      beat.sound.catch(() => {});
    }
    turn.wake();
  }
  how(beat, spoken, before) {
    return {text: spoken, voice: this.name, ...(this.tts.tones && {mood: beat.mood, level: beat.level, cue: beat.cue ?? (beat.breath ? 'breath' : undefined), who: beat.who, way: beat.slowly && beat.way === 'slow' ? undefined : beat.way, rate: beat.rate = CAST[beat.who]?.rate ?? 1, night: this.night, manner: this.manner, before: before || undefined})};
  }
  respell(text) { return respell(text, this.fixes); }
  said(beat) { const text = this.respell(beat.text); return FINE ? oneByOne(text, beat.way) : {text}; }
  // What the server needs to know to send the sound of his first sentence along with the words.
  get along() { return !this.muted && this.tts?.give ? {voice: this.name, night: !!this.night, manner: this.manner, fixes: this.fixes.slice(0, 60), soon: this.tts.whole} : undefined; }
  // Has the sound of his likely first sentence made while you may still go on.
  warm(beat) {
    if (this.muted || !this.tts?.warm) return;
    const {text, slowly} = this.said(beat); beat.slowly = slowly; this.tts.warm(this.how(beat, text, ''));
  }
  // A small sound such as "إي", while you talk or he thinks. Answers with how long it takes, or 0 for none.
  quip({text}, volume) {
    if (this.muted || !this.tts?.quip || this.current) return 0;
    const sound = this.tts.quip(text, this.name, volume);
    if (!sound) return 0;
    this.aside = {track: lips(visemes(text, FINE), sound, text), force: sound.force.map(f => f*volume), tune: sound.tune, at: performance.now()};
    return sound.to;
  }
  // How much of the line he is on is still to come, where its length is known.
  get left() { const b = this.current; return b?.track?.ms ? b.track.total - this.pos.ms - (performance.now() - this.pos.at)*(b.rate ?? 1) : 0; }
  // How far through the words of the line on show he is, from 0 to 1.
  get far() {
    const b = this.current; if (!b?.track) return 0;
    const ms = this.pos.ms + (performance.now() - this.pos.at)*(b.rate ?? 1);
    if (b.starts?.length) return Math.max(0, b.starts.findLastIndex(s => s*1000 <= ms))/Math.max(1, b.spoken.length);
    return Math.min(1, ms/(b.track.total*(b.track.ms ? 1 : b.silent ? SILENT_MS : this.msPerUnit)));
  }
  end(turn) { turn.closed = true; turn.wake(); }

  stop() {
    this.aside = null; this.tts?.hush?.();
    const turn = this.turn;
    if (!turn) return;
    turn.live = false; turn.wake(); this.turn = this.current = null;
    if (turn.beats.some(b => b.sound)) this.tts.stop().catch(() => {});
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }

  async run(turn) {
    for (let i = 0; turn.live; i++) {
      while (turn.live && i >= turn.beats.length) {
        if (turn.closed) { this.turn = this.current = null; return true; }
        await new Promise(r => { turn.wake = r; });
      }
      if (!turn.live) break;
      const beat = turn.beats[i];
      if (beat.sound) {
        try {
          const {playedMs} = await beat.sound;
          if (beat.track.ms) continue;
          const measured = playedMs / beat.track.total;
          if (beat.track.total > 15 && measured > 30 && measured < 160) this.msPerUnit += (measured - this.msPerUnit) * .3;
          continue;
        } catch (e) {
          if (!turn.live) break;
          if (e?.code === 'stopped') { turn.live = false; this.turn = this.current = null; return false; }
          turn.silent = true;
          this.onRefused(e?.code);
        }
      }
      if (self === 'chief' && !this.tts && !window.claude && !this.muted && 'speechSynthesis' in window && await this.browserSay(turn, beat)) continue;
      if (turn.live) { beat.silent = true; beat.failed = turn.silent; beat.track = visemes(beat.text); this.begin(beat); await wait(beat.track.total * SILENT_MS + 350); }
    }
    return false;
  }

  async browserSay(turn, beat) {
    const lang = languageOf(beat.text);
    const man = mansVoice(await browserVoices(), lang);
    if (!turn.live) return true;
    return new Promise(done => {
      const u = new SpeechSynthesisUtterance(beat.text);
      if (man) { u.voice = man; u.lang = man.lang; }
      else { u.lang = lang; u.pitch = .7; } // No man's voice here, so at least make it deeper.
      let started = false;
      const guard = setTimeout(() => { if (!started) { speechSynthesis.cancel(); done(false); } }, 1500);
      const finish = ok => { clearTimeout(guard); done(ok); };
      u.onstart = () => { started = true; if (turn.live) this.begin(beat); };
      u.onboundary = e => {
        const mark = beat.track.marks.find(m => m.char >= e.charIndex);
        if (mark && this.current === beat) this.pos = {ms: mark.at * this.msPerUnit, at: performance.now()};
      };
      u.onend = () => finish(true);
      u.onerror = () => finish(started);
      speechSynthesis.speak(u);
    });
  }

  mouth() {
    const b = this.current, late = FINE ? this.tts?.late ?? 0 : 0;
    if (!b && this.aside) {
      const {track, force, tune, at} = this.aside, ms = performance.now() - at + LEAD - late;
      if (ms < track.total) return {...(FINE ? glideAt : shapeAt)(track, ms), force: force[Math.floor(ms/40)] ?? 0, ...swayAt(tune, ms)};
      this.aside = null;
    }
    // When his voice has failed he shows the words but doesn't mouth them.
    if (!b || b.failed) return null;
    const ms = this.pos.ms + (performance.now() - this.pos.at)*(b.rate ?? 1);
    if (FINE && this.pos.at - performance.now() > LEAD - late) return {open: 0, photos: {}, force: 0, sway: {pitch: 0, swell: .1}};     // waiting between two letters
    // The nod starts a little before the word it lands on.
    if (b.accents?.[0] < ms + 120) { b.accents.shift(); this.onAccent(); }
    // Lips lead the sound slightly, as they do in people.
    const shape = (FINE ? glideAt : shapeAt)(b.track, (ms + LEAD - late) / (b.track.ms ? 1 : b.silent ? SILENT_MS : this.msPerUnit));
    // The real sound says how much force each moment has, 0 to 1. Without it, he speaks evenly.
    return b.force ? {...shape, force: b.force[Math.floor((ms + LEAD - late)/40)] ?? 0, ...swayAt(b.tune, ms)} : shape;
  }
}
