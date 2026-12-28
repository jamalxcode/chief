// Notices you without words while the camera is on: a smile, a laugh, a wave, a thumbs up, where you are, and when
// you leave or come back. It all happens on this device; see watch-worker.js.
const SMILE = {on: .62, off: .4, hold: 350, again: 9000}, LAUGH = {smile: .55, open: .2, hold: 300, again: 5000}, GONE_MS = 5000, BACK_MS = 500, KNOWN_MS = 1500, WAVE = {within: 1700, again: 15000};

// Turns what the worker sees, moment by moment, into things worth reacting to.
export class Noticer {
  constructor(on) { this.on = on; this.palms = []; this.next = {}; this.reset(); }
  reset() { this.since = this.last = this.away = null; this.smiling = this.laughing = null; this.palms = []; }
  // Whether this may happen now, and if so not again for a while.
  once(what, now, ms) { if (now < (this.next[what] ?? 0)) return false; this.next[what] = now + ms; return true; }

  take({face, hand}, now) {
    if (face) {
      this.on.at(face);
      if (this.away !== null) {
        this.since ??= now;
        if (now - this.since >= BACK_MS) { const gone = this.since - this.away; this.away = null; this.on.back(gone); }
      } else this.since ??= now;
      this.last = now;
      // A wide smile with the mouth open. Saying "aa" opens it as far, but without the smile.
      if (face.smile > LAUGH.smile && face.open > LAUGH.open) { this.laughing ??= now; if (now - this.laughing >= LAUGH.hold && this.once('laugh', now, LAUGH.again)) { this.next.smile = now + SMILE.again; this.on.laugh?.(); } }
      else this.laughing = null;
      if (face.smile < SMILE.off) this.smiling = null;
      else if (face.smile > SMILE.on) {
        this.smiling ??= now;
        if (now - this.smiling >= SMILE.hold && this.once('smile', now, SMILE.again)) this.on.smile();
      }
    } else if (this.away !== null) this.since = null;
    else if (this.last !== null && now - this.last > GONE_MS) {
      const known = this.last - this.since > KNOWN_MS;
      this.since = null; this.smiling = null;
      if (known) { this.away = this.last; this.on.left(); } else this.last = null;
    }
    if (hand === undefined) return;
    if (!hand) { this.palms = this.palms.filter(p => now - p.now < WAVE.within); this.thumb = null; return; }
    // A wave is an open hand going back and forth. In motion it blurs, and the library may not name it.
    if (hand.sign === 'Open_Palm' || hand.sign === 'None') this.palms.push({...hand, now}); else this.palms = [];
    this.palms = this.palms.filter(p => now - p.now < WAVE.within);
    if (waves(this.palms) && this.once('wave', now, WAVE.again)) { this.palms = []; this.on.wave(); }
    if (hand.sign === 'Thumb_Up') { this.thumb ??= now; if (now - this.thumb > 400 && this.once('thumb', now, 9000)) this.on.thumb(); } else this.thumb = null;
  }
}
function waves(palms) {
  if (palms.length < 5 || palms.filter(p => p.sign === 'Open_Palm').length < 2) return false;
  // Count the turns that follow a real sweep, against the size of the hand.
  let turns = 0, way = 0, edge = palms[0].x;
  for (const {x, size} of palms) {
    const step = Math.sign(x - edge);
    if (step === way || !way) { if (Math.abs(x - edge) > size*.22 || step === way && way) { way = step || way; edge = x; } }
    else if (Math.abs(x - edge) > size*.3) { turns++; way = step; edge = x; }
  }
  return turns >= 2;
}

// Watches a video element until told to stop.
export function watch(video, on) {
  const noticer = new Noticer(on), worker = new Worker(new URL('./watch-worker.js', import.meta.url));
  let timer = 0, over = false;
  const look = async () => {
    if (over) return;
    if (!video.videoWidth || video.paused) { timer = setTimeout(look, 200); return; }
    const wide = 320, picture = await createImageBitmap(video, {resizeWidth: wide, resizeHeight: Math.round(wide*video.videoHeight/video.videoWidth)}).catch(() => null);
    if (over) return picture?.close();
    if (picture) worker.postMessage({picture, time: performance.now()}, [picture]); else timer = setTimeout(look, 200);
  };
  worker.onmessage = ({data}) => {
    if (over) return;
    if (data.ready) return look();
    // Without it he simply notices less; the call goes on.
    if (data.failed) { console.warn('watching:', data.failed); if (data.time === undefined) return; }
    else noticer.take(data, performance.now());
    timer = setTimeout(look, 70);
  };
  worker.onerror = e => console.warn('watching:', e.message);
  return {noticer, stop() { over = true; clearTimeout(timer); worker.terminate(); }};
}
