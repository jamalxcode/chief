import {Face, EXPRESSIONS} from './face.js';
import {Voice} from './voice.js';
import {reply} from './brain.js';
import {connect, EAR_LANGUAGES} from './services.js';
import {VERSION} from './version.js';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('chief.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('chief.' + k, JSON.stringify(v)); } catch {} },
};

const face = window.chiefFace = new Face($('stage'));
let history = store.get('history', []);
let state = 'idle', job = null, calmDown = 0;

// On his own site one press opens a conversation that keeps going: he listens, answers and
// listens again. `live` is true while it is open, which is also when the microphone is on.
let live = false;
const LABELS = {idle:'Talk', listening:'Done', thinking:'Talk', speaking:'Talk'};
const LIVE_LABELS = {idle:'Mute', listening:'Mute', thinking:'Mute', speaking:'Cut in'};
function setState(s) {
  state = document.body.dataset.state = face.mode = s;
  document.body.dataset.live = live;
  $('mic-label').textContent = (live ? LIVE_LABELS : LABELS)[s];
  if (live && ears?.words && (s === 'thinking' || s === 'speaking')) ears.watch(s === 'speaking');
}
const status = t => { $('status').textContent = t; };

function setMood(mood, gesture) {
  clearTimeout(calmDown);
  face.express(mood);
  if (gesture) face.gesture(gesture);
}

const voice = new Voice({
  onBeat(b) {
    setState('speaking'); setMood(b.mood, b.gesture);
    $('caption').textContent = b.text;
  },
  onRefused(code) {
    if (code === 'not_granted') setMuted(true);
    else noSound(NO_SOUND[code] ?? 'You can’t hear Chief: his voice isn’t working right now. His words are shown here instead.');
  },
});
// Whenever he can't be heard, this stays in plain sight until he can.
const NO_SOUND = {
  player: 'You can’t hear Chief: this browser couldn’t play his voice. Press Test sound below.',
  no_gesture: 'Your browser is holding back the sound. Press here to hear Chief.',
  rate_limited: 'You can’t hear Chief: his voice needs a short rest. His words are shown here instead.',
  voice_spent: 'You can’t hear Chief: the ElevenLabs credits have run out. His words are shown here instead.',
  voice_key: 'You can’t hear Chief: ElevenLabs refused the key. His words are shown here instead.',
  muted: 'Sound is off. Press here to hear Chief.',
};
function noSound(text) { $('no-sound').hidden = !text; $('no-sound').textContent = text ?? ''; }
$('test-sound').onclick = async () => {
  const say = text => { $('sound-report').hidden = false; $('sound-report').textContent = text; };
  interrupt(); setState('idle'); if (live) mute(); setMuted(false);
  say('You should hear a ding, then Chief…');
  $('test-sound').disabled = true;
  const report = await services.then(s => s.tts).then(t => t.test(voice.name));
  $('test-sound').disabled = false;
  const browser = navigator.userAgent.match(/(Edg|OPR|Firefox|Chrome|CriOS|FxiOS|Version)\/(\d+)/);
  say([...report, `Browser: ${{Version: 'Safari', Edg: 'Edge', OPR: 'Opera', CriOS: 'Chrome on iPhone', FxiOS: 'Firefox on iPhone'}[browser?.[1]] ?? browser?.[1] ?? 'unknown'} ${browser?.[2] ?? ''}. Page: ${VERSION}.`,
    report.some(r => r.includes('failed')) ? '' : 'If you heard nothing, the sound is getting lost after it leaves the page: check that the tab isn’t muted, the volume, and which speakers are chosen.'].join('\n').trim());
};
$('no-sound').onclick = () => { if (voice.muted) setMuted(false); noSound(); };
face.mouth = () => voice.mouth();
face.ready.then(() => { $('stage').dataset.ready = ''; });

// Services arrive late, and which ones depends on where the page is opened.
let ears = null;
const services = connect(askForCode);
const brain = services.then(s => s.brain);
services.then(async s => {
  drawVoices(s.voices);
  const tts = await s.tts;
  if (!tts) return;
  voice.use(tts);
  $('test-sound').hidden = !tts.test;
  tts.blocked = held => noSound(held ? NO_SOUND.no_gesture : null);
  // Safari and phones show their own sound button on claude.ai instead of ours.
  const drawn = await tts.soundButton?.($('sound-slot')).catch(() => false);
  if (drawn) { $('sound-slot').classList.add('on'); $('sound').hidden = true; }
});
services.then(async s => {
  const d = await s.ears;
  if (!d) return;
  ears = d;
  if (s.where === 'own') drawLanguages();
  d.onPartial(({text}) => hear(text, false));
  d.onFinal(({text}) => hear(text, true));
  if (d.words) Object.assign(d.on, {
    level: l => face.hearing(l),
    started() { if (state !== 'listening') return; lastWords = performance.now(); $('caption').textContent = 'Go on…'; },
    ended: finishListening,
    cutIn() { interrupt(); startListening(); $('caption').textContent = 'Go on…'; },
    lost() { mute('The microphone was disconnected. Press Talk to start again.'); },
  });
  d.onState(({state: s, reason}) => {
    if (s === 'idle' && state === 'listening' && reason !== 'stopped') finishListening();
  });
});

// On his own site, Chief talks only to people with the access code.
function askForCode(tryCode) {
  $('gate').hidden = false; $('form').hidden = true;
  $('caption').textContent = 'Hi, I’m Chief. What’s the access code?';
  return new Promise(done => {
    $('gate').onsubmit = async e => {
      e.preventDefault();
      status('');
      try { await tryCode($('code').value); }
      catch (e) { status(e.code === 'wrong_code' ? 'That code isn’t right.' : e.code === 'rate_limited' ? 'Too many tries. Wait a minute.' : 'I couldn’t check that. Try again.'); return; }
      $('code').value = ''; $('gate').hidden = true; $('form').hidden = false;
      $('caption').textContent = 'Good to see you. Allow the microphone and just talk, or type below.';
      setMood('smile'); settle(); $('message').focus(); done();
      // Entering the code was a press, so the conversation can open by itself.
      services.then(s => s.ears).then(d => { if (d && ears && state === 'idle' && !live) converse(); });
    };
  });
}

// Conversation -----------------------------------------------------------

function remember(role, content) {
  history.push({role, content});
  history = history.slice(-60);
  store.set('history', history);
  drawLog();
}

async function speakLine(beat) {
  const turn = voice.open();
  voice.say(turn, beat); voice.end(turn);
  if (await turn.done) settle();
}

// Hold the last expression for a moment, then relax.
function settle() {
  setState('idle');
  clearTimeout(calmDown);
  calmDown = setTimeout(() => { if (state === 'idle' || live) face.express('soft'); }, 1800);
  if (live) startListening();
}

function interrupt() {
  job?.abort(); job = null;
  voice.stop();
}

async function send(text) {
  text = text.trim();
  if (!text) return settle();
  interrupt();
  const me = job = new AbortController();
  remember('user', text);
  $('heard').textContent = 'You: ' + text;
  $('caption').textContent = '…';
  status(''); setState('thinking'); setMood('thinking');

  const sample = await brain;
  if (me.signal.aborted) return;
  if (!sample) {
    job = null; takeBack();
    const {where, missing} = await services;
    status(where === 'unfinished' ? `Setup isn’t finished. Still missing on the server: ${missing.join(', ')}.`
      : where === 'own' ? 'Chief can’t reach his server.' : 'Chief can only think on his own site, or when this page is opened on claude.ai, signed in.');
    return speakLine({text: 'I can’t think from here yet.', mood: 'concern'});
  }

  const turn = voice.open(), beats = [];
  try {
    await reply(sample, history, {signal: me.signal, onBeat(b) { beats.push(b); voice.say(turn, b); }});
    if (me.signal.aborted) return;
    if (!beats.length) throw {code: 'empty'};
    voice.end(turn);
    save(beats);
    const finished = await turn.done;
    if (me !== job) return;
    job = null;
    if (!finished) $('caption').textContent = beats.map(b => b.text).join(' ');
    settle();
  } catch (e) {
    if (me.signal.aborted) return;
    job = null; voice.stop();
    if (beats.length) save(beats); else takeBack();
    if (e?.code === 'not_granted') {
      status('Chief needs your permission to use Claude before he can answer.');
      $('caption').textContent = 'I need your OK before I can answer.'; setMood('concern'); return settle();
    }
    const busy = e?.code === 'rate_limited';
    if (busy || e?.code === 'bad_key') mute();
    if (e?.code === 'locked') return location.reload();
    status(busy ? 'The limit has been reached for now. Try again later.' : e?.code === 'bad_key' ? 'Claude refused the server’s key. Check ANTHROPIC_API_KEY.' : 'That reply didn’t come through. Send it again.');
    speakLine({text: busy ? 'I need a breather. Give me a little while.' : 'Sorry, I lost my train of thought. Say that again?', mood: 'concern'});
  }
}
// An unanswered message leaves the history and returns to the box, ready to resend.
function takeBack() {
  const {content} = history.pop();
  store.set('history', history); drawLog();
  if (!$('message').value) { $('message').value = content; store.set('draft', content); }
}
const save = beats => { if (beats.length) remember('assistant', beats.map(b => `[${b.mood}${b.gesture ? ' ' + b.gesture : ''}] ${b.text}`).join(' ')); };

// Listening --------------------------------------------------------------

const TELLS = [
  ['concern', /\b(sad|died|death|sick|lost|hurt|scared|tired|lonely|alone|worried|awful|terrible|sorry|fired|cry|stress\w*)\b|حزين|تعبان|مريض|خايف|زعلان|وحيد/i],
  ['smile', /\b(love|great|amazing|happy|haha\w*|funny|won|excited|awesome|wonderful)\b|سعيد|فرحان|حلو|رائع|مبسوط|هههه/i],
  ['surprised', /\b(guess what|suddenly|unbelievable|crazy|no way)\b|فجأة|تخيل/i],
  ['curious', /\b(why|how|what|think|wonder|question|idea)\b|ليش|كيف|شلون|سؤال|فكرة/i],
];
let finals = '', partial = '', quiet = 0, words = 0;

function hear(text, final) {
  if (state !== 'listening') return;
  if (final) { finals = (finals + ' ' + text).trim(); partial = ''; } else partial = text;
  const all = (finals + ' ' + partial).trim();
  $('caption').textContent = all || 'I’m listening.';
  face.hearing(.6);
  // React while they talk: mirror the feeling of the last few words, and nod along.
  const recent = all.split(/\s+/).slice(-6).join(' ');
  setMood(TELLS.find(([, re]) => re.test(recent))?.[0] ?? 'soft');
  const count = all.split(/\s+/).length;
  if (count - words >= 7) { words = count; face.gesture('nod'); }
  clearTimeout(quiet);
  quiet = setTimeout(finishListening, final ? 1100 : 2200);
}

const LANGUAGE = {'ar-KW': 'Arabic', 'en-US': 'English'};
// On a Mac the browser needs a yes from the page and another from the system.
function micOff(bySystem) {
  const mac = /Mac/.test(navigator.platform) && navigator.maxTouchPoints < 2;
  const system = 'open Apple menu > System Settings > Privacy & Security > Microphone, switch on this browser, then quit and reopen it';
  if (mac && bySystem) return `Your Mac is blocking the microphone. To allow it, ${system}. You can still type.`;
  return `The microphone is blocked. Allow it for this page from the address bar, then press Talk.${mac ? ` If that isn’t enough, ${system}.` : ''} You can still type.`;
}
let round = 0, carried = '', lastWords = 0, misses = 0, opened = 0;

function listen() {
  interrupt();
  finals = partial = ''; words = 0;
  const started = ears.start();   // must run directly inside the press
  setState('listening'); setMood('soft'); status('Listening. Pause when you’re done, or press Done.');
  $('heard').textContent = ''; $('caption').textContent = 'I’m listening.';
  started.catch(e => {
    if (state !== 'listening') return;
    if (e?.code === 'not_granted') { ears = null; status(micOff()); }
    else status(e?.code === 'dismissed' ? 'Press Talk again when you’re ready to use the microphone.' : 'I couldn’t reach the microphone. Try again, or type.');
    $('caption').textContent = 'You can type to me too.';
    settle();
  });
}

// Opens the conversation.
async function converse() {
  interrupt();
  live = true; carried = ''; misses = 0; opened = lastWords = performance.now();
  $('heard').textContent = ''; $('caption').textContent = 'I’m listening.';
  setState('idle'); setMood('soft'); status('Waiting for the microphone…');
  try { await ears.open?.(); }
  catch (e) {
    mute(e?.code === 'not_granted' ? micOff(e.bySystem) : 'I couldn’t reach the microphone. Press Talk to try again, or type.');
    $('caption').textContent = 'You can type to me too.';
    return;
  }
  if (live && state === 'idle') startListening();
}

// Listens for the next turn of an open conversation.
function startListening() {
  finals = partial = ''; words = 0;
  setState('listening');
  status(`Microphone on. Speak ${LANGUAGE[ears.language]}, no need to press anything.`);
  if (ears.words) return ears.listen();
  const me = ++round;
  ears.start().catch(e => {
    if (me !== round || state !== 'listening') return;
    if (e?.code === 'not_granted') return mute(micOff());
    // Browsers hang up now and then; try again, but not forever.
    if (++misses > 4) return mute('I couldn’t reach the microphone. Press Talk to try again, or type.');
    setTimeout(() => { if (me === round && live && state === 'listening') startListening(); }, 400*misses);
  });
}

// Closes the conversation and the microphone.
function mute(why = 'Microphone off. Press Talk to start again.') {
  round++; live = false; carried = '';
  clearTimeout(quiet);
  if (ears?.close) ears.close(); else ears?.cancel?.();
  if (state === 'listening' || state === 'idle') { setState('idle'); setMood('soft'); $('caption').textContent = 'I’m here when you want me.'; }
  else setState(state);
  status(why);
}

async function finishListening() {
  if (state !== 'listening') return;
  clearTimeout(quiet);
  const me = ++round;
  let said, trouble;
  if (ears.words) {
    const heard = ears.words();   // takes the recording before he goes on guard
    setState('thinking'); setMood('thinking');
    said = await heard.catch(e => { trouble = e?.code ?? 'unavailable'; return ''; });
    // You carried on after a pause, so this is only the first half.
    if (me !== round || state !== 'thinking') { if (live && state === 'listening') carried = (carried + ' ' + said).trim(); return; }
    if (trouble === 'locked') return location.reload();
    if (isEcho(said)) { ears.canCutIn = false; said = ''; }
  } else {
    // Nothing said yet: the browser just stopped waiting, so carry on quietly.
    if (live && !(finals + partial).trim()) return stillThere() && setTimeout(() => { if (me === round && live && state === 'listening') startListening(); }, 250);
    setState('thinking'); setMood('thinking');
    // Late words still count while the microphone closes.
    const late = ears.onFinal(({text}) => { finals = (finals + ' ' + text).trim(); partial = ''; });
    await Promise.race([Promise.resolve(ears.stop()).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
    late?.();
    if (state !== 'thinking') return;
    said = finals + ' ' + partial;
  }
  said = (carried + ' ' + said).trim(); carried = '';
  if (said) { misses = 0; lastWords = performance.now(); return send(said); }
  if (trouble) {
    if (trouble === 'no_ears' || ++misses > 2) return mute('I’m having trouble hearing. Press Talk to try again, or type.');
    $('caption').textContent = 'Sorry, I missed that. Say it again?'; setMood('concern'); return settle();
  }
  // A cough or a door, not words.
  if (live) { setMood('soft'); $('caption').textContent = 'I’m listening.'; return settle(); }
  $('caption').textContent = 'I didn’t catch anything. Try again?'; status(''); setMood('curious'); settle();
}

// Whether the microphone picked up Chief himself rather than you.
function isEcho(said) {
  const plain = t => t.toLowerCase().replace(/\[[^\]]*\]/g, ' ').replace(/[\u064B-\u0652\u0640]/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];
  const mine = new Set(plain(history.findLast(m => m.role === 'assistant')?.content ?? '')), theirs = plain(said);
  return theirs.length >= 3 && theirs.filter(w => mine.has(w)).length/theirs.length > .75;
}

// After a few minutes without a word he stops listening, so a forgotten tab costs nothing.
const PATIENCE = 4*60000;
function stillThere() {
  if (performance.now() - lastWords < PATIENCE) return true;
  mute('It’s been quiet, so I turned the microphone off. Press Talk to start again.');
  return false;
}
setInterval(() => { if (live && state === 'listening' && !ears.talking) stillThere(); }, 5000);

// The microphone never stays on behind another tab. It comes back when you do.
let away = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden && live) { away = true; mute('Microphone off while you’re away.'); }
  else if (!document.hidden && away) {
    away = false;
    if (live) return;
    if (state === 'idle') return converse();
    live = true; setState(state); status('');   // let him finish first
    ears.open?.().catch(() => mute());
  }
});

function pressMic() {
  // It can open by itself just as you reach for the button; that press meant Talk, not Mute.
  if (live && performance.now() - opened < 1000) return;
  if (live) { if (state !== 'speaking') return mute(); interrupt(); return startListening(); }
  if (ears?.handsFree) return converse();
  if (state === 'listening') return finishListening();
  if (ears) return listen();
  interrupt();
  settle(); $('message').focus();
  status('Voice input isn’t available in this browser. Type here, or use your keyboard’s microphone.');
}

// Controls ---------------------------------------------------------------

$('mic').onclick = pressMic;
// Tapping him works too.
$('stage').onclick = () => { if (ears?.handsFree && !live && $('gate').hidden) converse(); };
$('form').onsubmit = e => {
  e.preventDefault();
  const text = $('message').value;
  if (!text.trim()) return;
  if (state === 'listening') { round++; clearTimeout(quiet); if (ears.cancel) ears.cancel(); else if (!ears.words) ears.stop().catch(() => {}); setState('idle'); }
  $('message').value = ''; store.set('draft', '');
  send(text);
};
$('message').value = store.get('draft', '');
$('message').oninput = e => { store.set('draft', e.target.value); ears?.typing?.(); };
addEventListener('pointermove', e => {
  const r = $('stage').getBoundingClientRect();
  face.look((e.clientX - r.left - r.width/2) / (r.width/2), (e.clientY - r.top - r.height*.45) / (r.height/2));
});

function setMuted(m) {
  voice.muted = m; store.set('muted', m);
  $('sound').textContent = m ? 'Sound off' : 'Sound on';
  $('sound').setAttribute('aria-pressed', !m);
  noSound(m ? NO_SOUND.muted : null);
}
setMuted(store.get('muted', false));
$('sound').onclick = () => {
  setMuted(!voice.muted);
  if (voice.muted && state === 'speaking') { interrupt(); settle(); }
};

function openPanel(open) {
  $('panel').hidden = !open;
  $('open-panel').setAttribute('aria-expanded', open);
  $('log').scrollTop = $('log').scrollHeight;
  (open ? $('close-panel') : $('open-panel')).focus();
}
$('open-panel').onclick = () => openPanel($('panel').hidden);
$('close-panel').onclick = () => openPanel(false);
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || $('panel').hidden) return;
  e.preventDefault(); openPanel(false);
});

function drawLog() {
  $('log').replaceChildren(...history.map(({role, content}) => {
    const li = document.createElement('li'), who = document.createElement('b'), said = document.createElement('span');
    who.textContent = role === 'user' ? 'You' : 'Chief';
    said.dir = 'auto';
    said.textContent = role === 'user' ? content : content.replace(/\[[^\]]*\]\s*/g, '');
    li.append(who, said);
    return li;
  }));
  $('log').scrollTop = $('log').scrollHeight;
  $('log-empty').hidden = history.length > 0;
  $('clear').hidden = !history.length;
}
$('clear').onclick = () => {
  interrupt(); history = []; store.set('history', history); drawLog(); settle();
  $('heard').textContent = ''; $('caption').textContent = 'Clean slate. What’s on your mind?';
};
drawLog();

function chips(host, names, onPick, picked, labels = {}) {
  host.replaceChildren(...names.map(name => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = labels[name] ?? name[0].toUpperCase() + name.slice(1);
    if (picked) b.setAttribute('aria-pressed', name === picked);
    b.onclick = () => onPick(name);
    return b;
  }));
}
const VOICE_NAMES = {elevenlabs: 'ElevenLabs', azure: 'Azure (Fahed)'};
function drawVoices(names) {
  $('voice-title').hidden = !names.length;
  if (!names.length) return;
  const pick = (name, say = true) => {
    voice.name = name; store.set('voice', name);
    chips($('voices'), names, pick, name, VOICE_NAMES);
    if (say) { interrupt(); round++; if (live && !ears.words) ears.cancel(); speakLine({text: ears?.language === 'ar-KW' ? 'هذا صوتي الحين، شرايك؟' : 'This is how I sound now.', mood: 'soft'}); }
  };
  const saved = store.get('voice', names[0]);
  pick(names.includes(saved) ? saved : names[0], false);
}
function drawLanguages() {
  const pick = name => {
    ears.language = name;
    chips($('languages'), Object.keys(EAR_LANGUAGES), choose, name, EAR_LANGUAGES);
  };
  const choose = name => { store.set('hears', name); pick(name); if (live && state === 'listening') startListening(); };
  $('language-title').hidden = false;
  // Arabic unless they choose otherwise, whatever language their browser is in.
  pick(EAR_LANGUAGES[store.get('hears')] ? store.get('hears') : 'ar-KW');
}
chips($('moods'), Object.keys(EXPRESSIONS), name => { setMood(name); calmDown = setTimeout(() => { if (state === 'idle') face.express('soft'); }, 4000); });

setState('idle'); face.express('soft');
