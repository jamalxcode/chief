// Speaks a reply one beat at a time and reports where the mouth should be.
// Uses the Claude voice when the page runs on claude.ai, the browser's own voice
// elsewhere, and silent, timed captions when neither can speak.
import {visemes, shapeAt} from './visemes.js';

export const VOICES = ['rounded', 'buttery', 'glassy', 'airy'];
const SILENT_MS = 68;
const wait = ms => new Promise(r => setTimeout(r, ms));

export class Voice {
  constructor({onBeat, onRefused}) {
    this.onBeat = onBeat; this.onRefused = onRefused;
    this.name = VOICES[0]; this.muted = false;
    this.tts = null; this.turn = null; this.msPerUnit = 66; this.count = 0;
    this.current = null; this.pos = {ms:0, at:0};
  }

  useClaude(tts) {
    this.tts = tts;
    tts.onLine(({id}) => this.begin(this.turn?.beats.find(b => b.id === id)));
    tts.onPosition(({ms, id}) => { if (this.current && id === this.current.id) this.pos = {ms, at: performance.now()}; });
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
    Object.assign(beat, {id: 'b' + (++this.count), track: visemes(beat.text)});
    turn.beats.push(beat);
    if (this.tts && !this.muted && !turn.silent) {
      beat.sound = this.tts.add([{text: beat.text, voice: this.name, id: beat.id}]);
      beat.sound.catch(() => {});
    }
    turn.wake();
  }
  end(turn) { turn.closed = true; turn.wake(); }

  stop() {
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
      if (!window.claude && !this.muted && 'speechSynthesis' in window && await this.browserSay(turn, beat)) continue;
      if (turn.live) { beat.silent = true; this.begin(beat); await wait(beat.track.total * SILENT_MS + 350); }
    }
    return false;
  }

  browserSay(turn, beat) {
    return new Promise(done => {
      const u = new SpeechSynthesisUtterance(beat.text);
      if (/\p{Script=Arabic}/u.test(beat.text)) u.lang = 'ar';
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
    const b = this.current;
    if (!b) return null;
    const ms = this.pos.ms + performance.now() - this.pos.at;
    // Lips lead the sound slightly, as they do in people.
    return shapeAt(b.track, (ms + 45) / (b.silent ? SILENT_MS : this.msPerUnit));
  }
}
