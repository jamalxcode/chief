import {Face, EXPRESSIONS} from './face.js';
import {Voice} from './voice.js';
import {reply} from './brain.js';
import {connect, EAR_LANGUAGES} from './services.js';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('chief.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('chief.' + k, JSON.stringify(v)); } catch {} },
};

const face = window.chiefFace = new Face($('stage'));
let history = store.get('history', []);
let state = 'idle', job = null, calmDown = 0;

const LABELS = {idle:'Talk', listening:'Done', thinking:'Talk', speaking:'Talk'};
function setState(s) {
  state = document.body.dataset.state = face.mode = s;
  $('mic-label').textContent = LABELS[s];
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
    status({rate_limited:'Chief’s voice needs a short rest, so here are captions.', not_granted:'Reading aloud is off for this page. You can turn it back on in its permissions.'}[code] ?? 'Chief’s voice isn’t available right now, so here are captions.');
  },
});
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
      $('caption').textContent = 'Good to see you. Press Talk and say something, or type below.';
      setMood('smile'); settle(); $('message').focus(); done();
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
  calmDown = setTimeout(() => { if (state === 'idle') face.express('soft'); }, 1800);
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
  // React while they talk: mirror the feeling of the last few words, and nod along.
  const recent = all.split(/\s+/).slice(-6).join(' ');
  setMood(TELLS.find(([, re]) => re.test(recent))?.[0] ?? 'soft');
  const count = all.split(/\s+/).length;
  if (count - words >= 7) { words = count; face.gesture('nod'); }
  clearTimeout(quiet);
  quiet = setTimeout(finishListening, final ? 1100 : 2200);
}

function listen() {
  interrupt();
  finals = partial = ''; words = 0;
  const started = ears.start();   // must run directly inside the press
  setState('listening'); setMood('soft'); status(`Listening${{'ar-KW': ' for Arabic', 'en-US': ' for English'}[ears.language] ?? ''}. Pause when you’re done, or press Done.`);
  $('heard').textContent = ''; $('caption').textContent = 'I’m listening.';
  started.catch(e => {
    if (state !== 'listening') return;
    if (e?.code === 'not_granted') { ears = null; status('The microphone is off for this page. You can still type.'); }
    else status(e?.code === 'dismissed' ? 'Press Talk again when you’re ready to use the microphone.' : 'I couldn’t reach the microphone. Try again, or type.');
    $('caption').textContent = 'You can type to me too.';
    settle();
  });
}

async function finishListening() {
  if (state !== 'listening') return;
  clearTimeout(quiet);
  setState('thinking'); setMood('thinking');
  // Late words still count while the microphone closes.
  const late = ears.onFinal(({text}) => { finals = (finals + ' ' + text).trim(); partial = ''; });
  await Promise.race([Promise.resolve(ears.stop()).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
  late?.();
  if (state !== 'thinking') return;
  const said = (finals + ' ' + partial).trim();
  if (said) return send(said);
  $('caption').textContent = 'I didn’t catch anything. Try again?'; status(''); setMood('curious'); settle();
}

function pressMic() {
  if (state === 'listening') return finishListening();
  if (ears) return listen();
  interrupt();
  settle(); $('message').focus();
  status('Voice input isn’t available in this browser. Type here, or use your keyboard’s microphone.');
}

// Controls ---------------------------------------------------------------

$('mic').onclick = pressMic;
$('form').onsubmit = e => {
  e.preventDefault();
  const text = $('message').value;
  if (!text.trim()) return;
  if (state === 'listening') { clearTimeout(quiet); ears.stop().catch(() => {}); setState('idle'); }
  $('message').value = ''; store.set('draft', '');
  send(text);
};
$('message').value = store.get('draft', '');
$('message').oninput = e => store.set('draft', e.target.value);
addEventListener('pointermove', e => {
  const r = $('stage').getBoundingClientRect();
  face.look((e.clientX - r.left - r.width/2) / (r.width/2), (e.clientY - r.top - r.height*.45) / (r.height/2));
});

function setMuted(m) {
  voice.muted = m; store.set('muted', m);
  $('sound').textContent = m ? 'Sound off' : 'Sound on';
  $('sound').setAttribute('aria-pressed', !m);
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
    if (say) { interrupt(); speakLine({text: ears?.language === 'ar-KW' ? 'هذا صوتي الحين، شرايك؟' : 'This is how I sound now.', mood: 'soft'}); }
  };
  const saved = store.get('voice', names[0]);
  pick(names.includes(saved) ? saved : names[0], false);
}
function drawLanguages() {
  const pick = name => {
    ears.language = name;
    chips($('languages'), Object.keys(EAR_LANGUAGES), choose, name, EAR_LANGUAGES);
  };
  const choose = name => { store.set('hears', name); pick(name); };
  $('language-title').hidden = false;
  // Arabic unless they choose otherwise, whatever language their browser is in.
  pick(EAR_LANGUAGES[store.get('hears')] ? store.get('hears') : 'ar-KW');
}
chips($('moods'), Object.keys(EXPRESSIONS), name => { setMood(name); calmDown = setTimeout(() => { if (state === 'idle') face.express('soft'); }, 4000); });

setState('idle'); face.express('soft');
