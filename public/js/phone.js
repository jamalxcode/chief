// A video call with him: he rings, you pick up, and he is on the other end of a phone. This file is the call
// itself, its screen and its sounds. What he says and hears stays in app.js.
import {t} from './i18n.js';

const $ = id => document.getElementById(id);
const RINGS_MS = 32000, calm = matchMedia('(prefers-reduced-motion: reduce)');

// Sounds, made here so there is nothing to load. Each note is [when, hertz, length].
let sound = null;
function notes(list, volume = .12) {
  sound ??= new AudioContext(); sound.resume().catch(() => {});
  if (sound.state === 'suspended') return () => {};      // the browser wants a press first, so he rings in silence
  const out = sound.createGain(); out.gain.value = volume; out.connect(sound.destination);
  for (const [at, hz, long] of list) {
    const from = sound.currentTime + at, body = sound.createGain(); body.connect(out);
    body.gain.setValueAtTime(0, from); body.gain.linearRampToValueAtTime(1, from + .012); body.gain.exponentialRampToValueAtTime(.001, from + long);
    for (const [times, much] of [[1, 1], [2.01, .28], [3.98, .1]]) { const o = sound.createOscillator(), g = sound.createGain(); o.frequency.value = hz*times; g.gain.value = much; o.connect(g).connect(body); o.start(from); o.stop(from + long); }
  }
  return () => out.disconnect();
}
const RING = [[0, 587, .5], [.16, 740, .5], [.32, 880, .7], [.64, 740, .5], [.8, 880, .5], [.96, 1175, .9]];
const PICKED_UP = [[0, 660, .16], [.11, 990, .3]], HUNG_UP = [[0, 480, .2], [.26, 480, .2], [.52, 480, .3]];

// The hand that holds his phone: never quite still, and now and then it shifts its grip.
class Hand {
  constructor(what) { this.what = what; this.grip = {x: 0, y: 0, turn: 0}; this.from = {x: -10, y: 60, turn: -5}; this.at = performance.now(); this.long = 1500; this.next = this.at + 14000; }
  start() { const step = t => { this.frame = requestAnimationFrame(step); this.hold(t); }; this.frame = requestAnimationFrame(step); }
  stop() { cancelAnimationFrame(this.frame); this.what.style.transform = ''; }
  hold(t) {
    if (calm.matches) return;
    if (t > this.next) {
      const r = n => (Math.random() - .5)*2*n;
      this.from = this.now(t); this.grip = {x: r(9), y: r(7), turn: r(.7)}; this.at = t; this.long = 700 + Math.random()*500; this.next = t + 16000 + Math.random()*26000;
    }
    const g = this.now(t), s = t/1000, k = Math.min(1.4, innerWidth/900 + .45);
    const x = g.x + 3.1*Math.sin(s*.83) + 1.7*Math.sin(s*1.71 + 1) + .5*Math.sin(s*5.3), y = g.y + 2.6*Math.sin(s*.67 + 2) + 1.5*Math.sin(s*1.39) + .4*Math.sin(s*6.1), turn = g.turn + .22*Math.sin(s*.59) + .1*Math.sin(s*1.27 + 3);
    this.what.style.transform = `translate(${(x*k).toFixed(2)}px,${(y*k).toFixed(2)}px) rotate(${turn.toFixed(3)}deg) scale(1.05)`;
  }
  now(t) {
    const p = Math.min(1, (t - this.at)/this.long), e = 1 - (1 - p)**3*Math.cos(p*2.2), mix = k => this.from[k] + (this.grip[k] - this.from[k])*e;
    return {x: mix('x'), y: mix('y'), turn: mix('turn')};
  }
}

// `answered(camera)` runs inside the press. `ended()` closes the microphone and the camera.
export function phone({face, answered, ended, mic, camera}) {
  let ringing = null, hand = null, clock = 0, since = 0, noting = 0;
  const show = where => { if (where) document.body.dataset.call = where; else delete document.body.dataset.call; };
  const me = {
    get on() { return document.body.dataset.call === 'on'; },
    get ringing() { return !!ringing; },
    ring() {
      if (ringing || me.on) return;
      show('ringing'); $('ring').hidden = false; $('ring-answer').focus();
      let hush = () => {};
      const sing = () => { hush = notes(RING); navigator.vibrate?.([350, 250, 350]); };
      sing();
      const again = setInterval(sing, 2400), over = setTimeout(() => me.decline(), RINGS_MS);
      ringing = () => { clearInterval(again); clearTimeout(over); hush(); navigator.vibrate?.(0); ringing = null; $('ring').hidden = true; };
    },
    decline() { ringing?.(); show(null); $('ring-me').focus(); },
    answer(withCamera) {
      ringing?.(); show('on'); $('call').hidden = false;
      notes(PICKED_UP, .07);
      since = 0; $('call-time').textContent = t('Connecting…');
      document.body.dataset.link = 'poor';       // the picture is still coming through
      face.near = true; face.resize();
      hand = new Hand($('stage')); hand.start();
      me.stayAwake();
      $('call-mic').focus();
      answered(withCamera);
    },
    // The screen stays on. The browser lets go of that whenever the page is out of sight.
    stayAwake() { navigator.wakeLock?.request('screen').then(l => { me.awake = l; if (!me.on) l.release(); }, () => {}); },
    // He is in the picture, and time starts to count.
    connected() {
      if (!me.on || since) return;
      since = performance.now(); me.clear(true);
      const tick = () => { $('call-time').textContent = me.time(); };
      tick(); clock = setInterval(tick, 500);
    },
    time() { const s = Math.floor((performance.now() - since)/1000), two = n => String(n).padStart(2, '0'); return s < 3600 ? `${two(s/60 | 0)}:${two(s%60)}` : `${s/3600 | 0}:${two((s/60 | 0)%60)}:${two(s%60)}`; },
    // How well the picture comes through.
    clear(yes) { if (!me.on) return; document.body.dataset.link = yes ? 'good' : 'poor'; },
    note(text, stay = false) {
      clearTimeout(noting); $('call-note').hidden = !text; $('call-note').textContent = text ? t(text) : '';
      if (text && !stay) noting = setTimeout(() => { $('call-note').hidden = true; }, 7000);
    },
    end() {
      if (!me.on) return;
      const long = since ? me.time() : '';
      notes(HUNG_UP, .05); clearInterval(clock); hand?.stop(); hand = null; me.awake?.release().catch(() => {}); me.awake = null;
      face.near = false; me.note(''); $('call').hidden = true; delete document.body.dataset.link; show(null); face.resize();
      ended(long); $('ring-me').focus();
    },
    draw({muted, seeing}) {
      $('call-mic').setAttribute('aria-pressed', muted); $('call-camera').setAttribute('aria-pressed', !seeing);
      $('call-mic').lastElementChild.textContent = t(muted ? 'Unmute' : 'Mute'); $('call-camera').lastElementChild.textContent = t(seeing ? 'Camera off' : 'Camera on');
    },
    captions(on) { document.body.toggleAttribute('data-captions', on); $('call-captions').setAttribute('aria-pressed', on); },
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && me.on) me.stayAwake(); });
  $('ring-me').onclick = () => me.ring();
  $('ring-answer').onclick = () => me.answer(true); $('ring-voice').onclick = () => me.answer(false); $('ring-decline').onclick = () => me.decline();
  $('call-end').onclick = () => me.end(); $('call-mic').onclick = mic; $('call-camera').onclick = camera;
  $('call-captions').onclick = () => me.captions(!document.body.hasAttribute('data-captions'));
  return me;
}

// What he says to what he sees, without having to think about it, so it comes at once and costs next to nothing.
export const REMARKS = {
  wave: {
    'ar-KW': ['هلا هلا!', 'هلا فيك!', 'أشوفك، أشوفك! هلا والله.'], 'en-US': ['Hey, hey!', 'I see you! Hi.', 'Hello, hello!'], 'ru-RU': ['Привет-привет!', 'Вижу, вижу! Привет.'],
    'fr-FR': ['Coucou !', 'Je te vois ! Salut.'], 'ka-GE': ['გამარჯობა!', 'გხედავ, გხედავ!'],
  },
  left: {
    'ar-KW': ['وين رحت؟', 'ألو؟ وينك؟'], 'en-US': ['Hello? Where’d you go?', 'And... you’re gone.'], 'ru-RU': ['Алло? Ты где?'], 'fr-FR': ['Allô ? T’es où ?'], 'ka-GE': ['ალო? სად წახვედი?'],
  },
  back: {
    'ar-KW': ['إي، رجعت!', 'هلا، وين كنت؟', 'حمد الله على السلامة.'], 'en-US': ['There you are!', 'Ah, you’re back.', 'Welcome back.'], 'ru-RU': ['О, вот и ты!', 'С возвращением.'],
    'fr-FR': ['Ah, te revoilà !', 'Re !'], 'ka-GE': ['აი, დაბრუნდი!'],
  },
};
