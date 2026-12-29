// A video call with him: he rings, you pick up, and he is on the other end of a phone. This file is the call
// itself, its screen and its sounds. What he says and hears stays in app.js.
import {t} from './i18n.js';
import {KEEP} from './who.js';
import {sounds, quiet} from './line.js';

const $ = id => document.getElementById(id);
const RINGS_MS = 32000, calm = matchMedia('(prefers-reduced-motion: reduce)');

// Each note is [when, hertz, length].
function notes(list, volume = .12) {
  if (quiet()) return () => {};
  const sound = sounds();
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
const WAITING = [[0, 392, .34], [0, 494, .34], [.5, 392, .34], [.5, 494, .34]], WAIT_MS = 2700;      // what you hear while it rings at his end
const PICKED_UP = [[0, 660, .16], [.11, 990, .3]], HUNG_UP = [[0, 480, .2], [.26, 480, .2], [.52, 480, .3]];

// The hand that holds his phone, a little low and to one side: never quite still, and now and then it shifts its
// grip. The camera then takes a moment to find its focus, and by itself it goes a shade lighter or darker.
class Hand {
  constructor(what, unsteady) {
    this.what = what; this.grip = this.hold(); this.from = {x: -14, y: 70, turn: -6, up: 9, side: -7}; this.at = performance.now(); this.long = unsteady ? 3000 : 1500; this.next = this.at + 14000; this.shade = this.at + 5000; this.sharp = 0;
    this.side = Math.random() < .5 ? -1 : 1; this.grip = this.hold();
  }
  // How he holds it now. up: how far from below. side: from which side.
  hold() { const r = n => (Math.random() - .5)*2*n; return {x: (this.side ?? 1)*(7 + r(5)), y: r(6), turn: r(1.1), up: 3 + r(1), side: (this.side ?? 1)*(2.2 + r(1.2))}; }
  start() { const step = t => { this.frame = requestAnimationFrame(step); this.move(t); }; this.frame = requestAnimationFrame(step); }
  stop() { cancelAnimationFrame(this.frame); this.what.style.transform = ''; for (const k of ['--shade', '--soft']) this.what.style.removeProperty(k); }
  // One hand busy, so the other lets the phone dip.
  dip(ms = 1700) { const t = performance.now(), g = this.now(t); this.from = g; this.back = this.grip; this.grip = {...g, x: g.x*.4, y: g.y - 16, turn: g.turn + this.side*1.8, up: g.up + 1.5}; this.at = t; this.long = 800; this.next = t + ms; }
  move(t) {
    if (calm.matches) return;
    if (t > this.next) {
      if (Math.random() < .15) this.side *= -1;
      this.from = this.now(t); this.grip = this.back ?? this.hold(); this.back = null; this.at = t; this.long = 700 + Math.random()*500; this.next = t + 14000 + Math.random()*22000;
      this.what.style.setProperty('--soft', '1.6px'); this.sharp = t + 420;
    }
    if (this.sharp && t > this.sharp) { this.sharp = 0; this.what.style.setProperty('--soft', '0px'); }
    if (t > this.shade) { this.shade = t + 7000 + Math.random()*12000; this.what.style.setProperty('--shade', (.94 + Math.random()*.11).toFixed(3)); }
    const g = this.now(t), s = t/1000, k = Math.min(1.2, innerWidth/900 + .4);
    const x = g.x + 3.1*Math.sin(s*.83) + 1.7*Math.sin(s*1.71 + 1) + .5*Math.sin(s*5.3), y = g.y + 2.6*Math.sin(s*.67 + 2) + 1.5*Math.sin(s*1.39) + .4*Math.sin(s*6.1), turn = g.turn + .22*Math.sin(s*.59) + .1*Math.sin(s*1.27 + 3);
    this.what.style.transform = `perspective(1500px) translate(${(x*k).toFixed(2)}px,${(y*k).toFixed(2)}px) rotateX(${g.up.toFixed(2)}deg) rotateY(${g.side.toFixed(2)}deg) rotate(${turn.toFixed(3)}deg) scale(1.1)`;
  }
  now(t) {
    const p = Math.min(1, (t - this.at)/this.long), e = 1 - (1 - p)**3*Math.cos(p*2.2);
    return Object.fromEntries(Object.keys(this.grip).map(k => [k, this.from[k] + (this.grip[k] - this.from[k])*e]));
  }
}

// Your own picture goes to whichever corner you drag it, and slides there.
function corners(what) {
  let from = null;
  const put = (x, y) => { what.dataset.corner = (y > innerHeight/2 ? 'bottom ' : 'top ') + (x > innerWidth/2 ? 'right' : 'left'); };
  what.addEventListener('pointerdown', e => {
    if (!document.body.dataset.call || e.button) return;
    from = {x: e.clientX, y: e.clientY, now: e.timeStamp, vx: 0, vy: 0, dx: 0, dy: 0}; what.setPointerCapture(e.pointerId); what.style.transition = 'none';
  });
  what.addEventListener('pointermove', e => {
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y, ms = Math.max(1, e.timeStamp - from.now);
    Object.assign(from, {vx: (dx - from.dx)/ms, vy: (dy - from.dy)/ms, dx, dy, now: e.timeStamp}); what.style.transform = `translate(${dx}px,${dy}px)`;
  });
  const drop = () => {
    if (!from) return;
    const was = what.getBoundingClientRect(), {vx, vy, dx, dy} = from; from = null; what.style.transform = what.style.transition = '';
    if (Math.hypot(dx, dy) < 6) return;
    put(was.left + was.width/2 + vx*180, was.top + was.height/2 + vy*180);        // a flick carries it on
    const is = what.getBoundingClientRect();
    if (!calm.matches) what.animate([{transform: `translate(${was.left - is.left}px,${was.top - is.top}px)`}, {transform: 'none'}], {duration: 380, easing: 'cubic-bezier(.2,1.1,.35,1)'});
  };
  what.addEventListener('keydown', e => {
    const to = {ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'top', ArrowDown: 'bottom'}[e.key]; if (!to || !document.body.dataset.call) return;
    const [y, x] = (what.dataset.corner ?? 'top right').split(' '); e.preventDefault(); what.dataset.corner = /top|bottom/.test(to) ? `${to} ${x}` : `${y} ${to}`;
  });
  what.addEventListener('pointerup', drop); what.addEventListener('pointercancel', drop);
}

// `answered(camera, how)` starts the talk; how is 'picked' (he rang you), 'back' (he rang you back), 'date'
// (he rang when he had promised to) or 'dialled'.
// `dialled(camera)` runs inside the press and answers {ready, busy}: when the microphone is there, and whether he
// can't take it now. `over(how)` is a call that never was. `ended()` closes the microphone and the camera.
export function phone({face, dialled, answered, ended, over, seen, mic, camera}) {
  let ringing = null, how = 'picked', hand = null, clock = 0, since = 0, noting = 0, hiding = 0, shownAt = 0, hinting = 0, turned = false;
  const show = where => { if (where) document.body.dataset.call = where; else delete document.body.dataset.call; };
  const me = {
    get on() { return document.body.dataset.call === 'on'; },
    get ringing() { return !!ringing; },
    get minutes() { return since ? (performance.now() - since)/60000 : 0; },
    dip(ms) { hand?.dip(ms); },
    // The name and the buttons go away while you talk. A tap, a key or the mouse brings them back.
    controls(on = true) {
      clearTimeout(hiding); document.body.toggleAttribute('data-bare', !on && me.on);
      if (on) { shownAt = performance.now(); if (me.on) hiding = setTimeout(() => $('call').querySelector(':focus-visible') ? me.controls() : me.controls(false), 4500); }
    },
    // You ring him. He takes a few rings to pick up, as anyone does, and now and then he can't.
    dial() {
      if (ringing || me.on) return;
      const withCamera = localStorage[KEEP + 'call-camera'] !== 'false', {ready, busy} = dialled(withCamera);
      how = 'dialled'; me.face(false); $('ring-decline').focus();
      let hush = () => {}, rings = 0, there = false;
      const most = Number(localStorage[KEEP + 'call-hints'] ?? 0) ? 2 + (Math.random()*3 | 0) : 2;
      const wait = () => {
        if (there && rings >= (busy ? 2 : most)) return busy ? me.turnedDown() : me.answer(seen());
        if (rings > 11) return me.decline();
        rings++; hush = notes(WAITING, .05); next = setTimeout(wait, rings >= most && !busy ? WAIT_MS*(.5 + Math.random()*.4) : WAIT_MS);
      };
      let next; const mine = ringing = () => { clearTimeout(next); hush(); ringing = null; $('ring').hidden = true; };
      wait();
      ready.then(() => { there = true; }, () => { if (ringing === mine) me.decline(); });
    },
    turnedDown() {
      ringing?.(); turned = true; $('ring').hidden = false; $('ring-what').textContent = t('He can’t talk right now'); notes(HUNG_UP, .05);
      const go = setTimeout(() => ringing?.(), 1900); ringing = () => { clearTimeout(go); turned = false; ringing = null; $('ring').hidden = true; show(null); over('busy'); $('ring-me').focus(); };
    },
    // The ringing screen, for his call or for yours.
    face(his) {
      show(his ? 'ringing' : 'dialing'); $('ring').hidden = false; $('ring').setAttribute('aria-label', t(his ? 'Chief is calling' : 'Calling Chief'));
      $('ring-what').textContent = t(his ? 'Video call…' : 'Calling…'); $('ring-decline').lastElementChild.textContent = t(his ? 'Decline' : 'Cancel');
      $('ring-answer').hidden = $('ring-voice').hidden = $('ring-in').hidden = !his; $('ring-camera').hidden = his || $('call-camera').hidden; $('ring-out').hidden = his;
    },
    ring(why = 'picked') {
      if (ringing || me.on) return;
      how = why; me.face(true); $('ring-answer').focus();
      let hush = () => {};
      const sing = () => { hush = notes(RING); navigator.vibrate?.([350, 250, 350]); };
      sing();
      const again = setInterval(sing, 2400), late = setTimeout(() => me.decline('missed'), RINGS_MS);
      ringing = () => { clearInterval(again); clearTimeout(late); hush(); navigator.vibrate?.(0); ringing = null; $('ring').hidden = true; };
    },
    decline(as = 'declined') { if (!ringing) return; const mine = document.body.dataset.call === 'dialing', told = turned; ringing(); if (told) return; show(null); over(mine ? 'cancelled' : as); $('ring-me').focus(); },
    answer(withCamera, unsteady = Math.random() < .3) {
      const was = $('sight').hidden ? null : $('sight').getBoundingClientRect();
      ringing?.(); show('on'); $('call').hidden = false;
      notes(PICKED_UP, .07);
      since = 0; $('call-time').textContent = t('Connecting…');
      document.body.dataset.link = 'poor';       // the picture is still coming through
      face.near = true; face.settleIn(); face.resize();
      hand = new Hand($('stage'), unsteady); hand.start();
      me.stayAwake();
      $('call-mic').focus({preventScroll: true}); me.controls();
      answered(withCamera, how);
      // Your own picture shrinks from the whole screen into its corner.
      if (was && !calm.matches) { const is = $('sight').getBoundingClientRect(); $('sight').animate([{transformOrigin: '0 0', transform: `translate(${was.left - is.left}px,${was.top - is.top}px) scale(${was.width/is.width},${was.height/is.height})`}, {transformOrigin: '0 0', transform: 'none'}], {duration: 420, easing: 'cubic-bezier(.3,.8,.3,1)'}); }
    },
    // The screen stays on. The browser lets go of that whenever the page is out of sight.
    stayAwake() { navigator.wakeLock?.request('screen').then(l => { me.awake = l; if (!me.on) l.release(); }, () => {}); },
    // He is in the picture, and time starts to count.
    connected() {
      if (!me.on || since) return;
      since = performance.now(); me.clear(true); me.controls();
      const hints = Number(localStorage[KEEP + 'call-hints'] ?? 0);
      if (hints < 2) { localStorage[KEEP + 'call-hints'] = hints + 1; me.note('Tap for the buttons. Drag your picture to move it.'); hinting = performance.now() + 6500; }
      const tick = () => { $('call-time').textContent = me.time(); };
      tick(); clock = setInterval(tick, 500);
    },
    time() { const s = Math.floor((performance.now() - since)/1000), two = n => String(n).padStart(2, '0'); return s < 3600 ? `${two(s/60 | 0)}:${two(s%60)}` : `${s/3600 | 0}:${two((s/60 | 0)%60)}:${two(s%60)}`; },
    // How well the picture comes through.
    clear(yes) { if (!me.on) return; document.body.dataset.link = yes ? 'good' : 'poor'; },
    note(text, stay = false) {
      if (!text && me.on && performance.now() < hinting) return;      // a hint is let finish, unless there is news
      hinting = 0;
      clearTimeout(noting); $('call-note').hidden = !text; $('call-note').textContent = text ? t(text) : '';
      if (text && !stay) noting = setTimeout(() => { $('call-note').hidden = true; }, 7000);
    },
    end() {
      if (!me.on) return;
      const long = since ? me.time() : '';
      notes(HUNG_UP, .05); clearInterval(clock); me.controls(false); hand?.stop(); hand = null; me.awake?.release().catch(() => {}); me.awake = null;
      face.near = false; me.note(''); $('call').hidden = true; delete document.body.dataset.link; show(null); face.resize();
      ended(long); $('ring-me').focus();
    },
    draw({muted, seeing}) {
      $('ring').toggleAttribute('data-seeing', seeing); $('ring-camera').setAttribute('aria-pressed', !seeing); $('ring-camera').lastElementChild.textContent = t(seeing ? 'Camera off' : 'Camera on');
      $('call-mic').setAttribute('aria-pressed', muted); $('call-camera').setAttribute('aria-pressed', !seeing);
      $('call-mic').lastElementChild.textContent = t(muted ? 'Unmute' : 'Mute'); $('call-camera').lastElementChild.textContent = t(seeing ? 'Camera off' : 'Camera on');
    },
    captions(on) { document.body.toggleAttribute('data-captions', on); $('call-captions').setAttribute('aria-pressed', on); },
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && me.on) me.stayAwake(); });
  const bare = () => document.body.hasAttribute('data-bare');
  $('stage').addEventListener('click', () => { if (me.on && performance.now() - shownAt > 300) me.controls(bare()); });
  for (const kind of ['pointermove', 'keydown']) addEventListener(kind, e => { if (me.on && (kind === 'keydown' || e.pointerType === 'mouse') && (bare() || performance.now() - shownAt > 500)) me.controls(); });
  $('call').addEventListener('click', () => me.controls());
  corners($('sight'));
  $('ring-me').onclick = () => me.dial(); $('ring-camera').onclick = camera;
  $('ring-answer').onclick = () => me.answer(true); $('ring-voice').onclick = () => me.answer(false); $('ring-decline').onclick = () => me.decline();
  $('call-end').onclick = () => me.end(); $('call-mic').onclick = mic; $('call-camera').onclick = camera;
  $('call-captions').onclick = () => me.captions(!document.body.hasAttribute('data-captions'));
  return me;
}

// How he is when you pick up: anything that fits the hour, but not the same twice in a row.
export function opening(last, hour) {
  const all = ['settling', 'laughing', 'busy', 'eager', 'plain', ...(hour >= 23 || hour < 4 ? ['sleepy', 'sleepy', 'sleepy'] : hour >= 4 && hour < 8 ? ['waking', 'waking', 'waking'] : [])].filter(o => o !== last);
  return all[Math.random()*all.length | 0];
}

// What he says to what he sees, without having to think about it, so it comes at once and costs next to nothing.
export const REMARKS = {
  wave: {
    'ar-KW': ['هلا هلا!', 'هلا فيك!', 'أشوفك، أشوفك! هلا والله.', 'يا هلا ومرحبا!', 'هلا بهالطلة!', 'هلا هلا، شلونك؟', 'إي إي، شفتك!', 'هلا والله ومسهلا!', 'حي الله من جانا!', 'ها، شنو هالتلويحة الحلوة؟', 'أهلين! وصلت التحية.', 'هلا، هلا، وعليكم السلام!', 'يا مرحبا مليون!'],
    'en-US': ['Hey, hey!', 'I see you! Hi.', 'Hello, hello!', 'Well, hi there.', 'Hey you!', 'There’s that wave.', 'Hi, hi. Good to see you.', 'Yes, I see you!'],
    'ru-RU': ['Привет-привет!', 'Вижу, вижу! Привет.', 'О, привет!', 'И тебе привет!', 'Машешь? Вижу!', 'Здорово!'],
    'fr-FR': ['Coucou !', 'Je te vois ! Salut.', 'Salut, salut !', 'Hé, coucou toi !', 'Oui, je te vois !', 'Bonjour bonjour !'],
    'ka-GE': ['გამარჯობა!', 'გხედავ, გხედავ!', 'სალამი!', 'ჰეი, გამარჯობა!', 'მეც გესალმები!'],
  },
  left: {
    'ar-KW': ['وين رحت؟', 'ألو؟ وينك؟', 'ها، وين اختفيت؟', 'هدّيتني بروحي؟', 'ألو؟ للحين معاي؟', 'وين طرت؟', 'قاعد أكلم الطوفة أنا؟', 'يلا، ناطرك.', 'عادي، أنا هني.', 'شكلك رحت تييب چاي.'],
    'en-US': ['Hello? Where’d you go?', 'And... you’re gone.', 'Did I lose you?', 'I’m talking to a wall now, great.', 'Take your time, I’m here.', 'Hello? Still there?'],
    'ru-RU': ['Алло? Ты где?', 'И куда мы пропали?', 'Я тут, если что.', 'Ну вот, сижу один.'], 'fr-FR': ['Allô ? T’es où ?', 'Tu m’as laissé tout seul ?', 'Prends ton temps, je bouge pas.', 'Allô ? Toujours là ?'],
    'ka-GE': ['ალო? სად წახვედი?', 'მარტო დამტოვე?', 'აქ ვარ, გელოდები.', 'ალო? ისევ აქ ხარ?'],
  },
  back: {
    'ar-KW': ['إي، رجعت!', 'هلا، وين كنت؟', 'حمد الله على السلامة.', 'ها، رديت!', 'توّ ما نورت الشاشة.', 'هلا، عبالي نسيتني.', 'هلا، وين كنا؟', 'يا هلا، اشتقنا.', 'زين رجعت، كنت بسكر.', 'ها، شييبت معاك؟', 'رجعت؟ زين، وين وصلنا؟', 'هلا هلا، طولت الغيبة!'],
    'en-US': ['There you are!', 'Ah, you’re back.', 'Welcome back.', 'I was about to send someone.', 'Oh good, a face again.', 'Back? Go on, then.', 'Hey, that was quick.'],
    'ru-RU': ['О, вот и ты!', 'С возвращением.', 'Я уж думал, всё.', 'А, кто-то снова здесь!'], 'fr-FR': ['Ah, te revoilà !', 'Re !', 'Ah, enfin quelqu’un !', 'Bon retour.'],
    'ka-GE': ['აი, დაბრუნდი!', 'ოჰ, აქ ხარ!', 'უკვე მომენატრე.', 'კარგია, რომ დაბრუნდი.'],
  },
  // Something on his side needs him, and then he is back.
  hold: {
    'ar-KW': ['لحظة وحدة...', 'ثواني بس.', 'لحظة، راجع لك.', 'لحظة، حد يناديني.'], 'en-US': ['One second...', 'Hang on, just a sec.', 'Hold that thought.'],
    'ru-RU': ['Секунду...', 'Подожди секундочку.'], 'fr-FR': ['Une seconde...', 'Attends, deux secondes.'], 'ka-GE': ['ერთი წამი...', 'მოიცა, ერთი წუთით.'],
  },
  again: {
    'ar-KW': ['إي، معاك.', 'يلا، رجعت لك.', 'إي، وين كنا؟', 'السموحة، وين وصلنا؟'], 'en-US': ['Okay, I’m with you.', 'Right, where were we?', 'Sorry about that. Go on.'],
    'ru-RU': ['Всё, я тут.', 'Так, на чём мы остановились?'], 'fr-FR': ['Voilà, je suis là.', 'Bon, on en était où ?'], 'ka-GE': ['კარგი, აქ ვარ.', 'მაშ, სად გავჩერდით?'],
  },
};
