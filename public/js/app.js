import {Face, EXPRESSIONS} from './face.js';
import {Voice} from './voice.js';
import {reply, parseTag} from './brain.js';
import {OPENERS, MOMENTS} from './openers.js';
import {connect, unfinished, net} from './services.js';
import {MANNERS, TOPICS, PLACES, LAUGHED} from './persona.js';
import {rings, dateFrom} from './rings.js';
import {phone as telephone} from './phone.js';
import {WHO} from './character.js';
import {Room, HAPPENS, hush as hushAll} from './line.js';
import {busy, card, tip, whenTicking} from './touch.js';
import {watch} from './watch.js';
import {shared} from './shared.js';
import {EARS, languageOf} from './languages.js';
import {VERSION} from './version.js';
import {t, language, LANGUAGES} from './i18n.js';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(WHO.keep + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(WHO.keep + k, JSON.stringify(v)); } catch {} },
};

const face = window.chiefFace = new Face($('stage'), WHO.face);
let history = store.get('history', []);
let state = 'idle', job = null, calmDown = 0, shownUntil = 0;

// On his own site one press opens a conversation that keeps going: he listens, answers and
// listens again. `live` is true while it is open, which is also when the microphone is on.
let live = false, stirred = 0, passes = 0;
const LABELS = {idle:'Talk', listening:'Done', thinking:'Talk', speaking:'Talk'};
const LIVE_LABELS = {idle:'Mute', listening:'Mute', thinking:'Mute', speaking:'Cut in'};
function setState(s) {
  state = document.body.dataset.state = face.mode = s; stir();
  document.body.dataset.live = live;
  $('mic-label').textContent = t((live ? LIVE_LABELS : LABELS)[s]);
  if (phone?.on) room.loud(s === 'speaking');
  if (live && ears?.words && (s === 'thinking' || s === 'speaking')) ears.watch(s === 'speaking');
  sign({listening: 'listening', thinking: 'thinking', speaking: 'speaking'}[s] ?? null);
}
// Always in sight while you talk: what he is doing, and whether he caught what you said.
const SIGNS = {listening: 'Listening', hearing: 'Hearing you', waiting: 'Take your time', thinking: 'Thinking', speaking: 'Talking', missed: 'Didn’t catch that', passed: 'Let that pass', offline: 'Connection lost'};
let shown, longer = 0;
function sign(kind = shown) {
  shown = kind;
  if (!net.up) kind = 'offline';
  $('sign').hidden = !kind; $('sign').dataset.is = kind ?? '';
  if (kind) $('sign').textContent = t(SIGNS[kind]);
  clearTimeout(longer); if (kind === 'thinking') longer = setTimeout(() => { if (shown === 'thinking' && net.up) $('sign').textContent = t('Still thinking'); }, 2500);
  if (!phone?.on) return;
  // On a call he shows it in his face, so only trouble is written.
  phone.clear(net.up); phone.note({missed: SIGNS.missed, offline: 'Reconnecting…', passed: passes <= 2 && 'I let that pass. If it was for me, say my name.'}[kind] ?? (held ? 'You’re muted' : ''), kind === 'offline' || held);
}
net.on = up => { sign(); if (!phone?.on) status(up ? 'Back online.' : 'The internet dropped. He’ll carry on by himself when it’s back.'); };
const status = (text, usual = false) => { $('status').textContent = t(text); if (text && !usual && phone?.on) phone.note(text); };
let phone = null;
const room = new Room();
const caption = text => { $('caption').textContent = t(text); };
// The words on show keep to their place, so a long line moves along inside it: with his voice, or to your newest words.
// If you scroll it yourself, it leaves you to it until the next line.
let read = null;
for (const kind of ['wheel', 'touchmove']) $('caption').addEventListener(kind, () => { read = $('caption').textContent; }, {passive: true});
function follow() {
  const box = $('caption'), text = box.firstChild, all = box.textContent; if (read !== all) read = null;
  if (read !== null || !text || box.scrollHeight <= box.clientHeight + 2) return;
  if (state !== 'speaking') { if (state === 'listening') box.scrollTop = box.scrollHeight; return; }
  if (voice.current?.text !== all) return;
  const range = document.createRange(), at = Math.min(all.length - 1, Math.floor(voice.far*all.length)); range.setStart(text, at); range.setEnd(text, at + 1);
  const line = parseFloat(getComputedStyle(box).lineHeight), top = Math.max(0, Math.round((range.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop)/line)*line);
  if (Math.abs(box.scrollTop - top) > 3) box.scrollTo({top, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'});
}
setInterval(follow, 250);

function setMood(mood, gesture, level, asked) {
  clearTimeout(calmDown);
  face.express(mood, level, asked);
  if (gesture) face.gesture(gesture, 1, asked);
}

const voice = new Voice({
  onBeat(b) {
    stir(b.silent ? b.text.length*90 : 0); uttered(b.text);
    b.begun = true; timed();
    setState('speaking'); setMood(b.mood, b.gesture, b.level, b.asked); if (b.asked) shownUntil = performance.now() + 3200;
    if (b.who === 'whisper') face.gesture('lean');
    if (b.breath && b.lead) face.inhale();
    if (b.cue === 'sigh') { face.sigh(); if (!b.gesture) face.gesture('down'); } else if (b.cue && b.lead) face.chuckle(b.lead + 500);
    // Mostly a blink marks a new thought. In a longer line he looks aside at first, then at you for the point.
    if (Math.random() < .5) face.blink();
    const long = b.text.length*65;
    if (long > 2600 && b.mood !== 'thinking' && b.gesture !== 'away' && Math.random() < .6) face.glance(600 + Math.random()*300);
    $('caption').textContent = b.text; $('caption').scrollTop = 0;
  },
  onAccent() { face.accent(); },
  onRefused(code) {
    if (code === 'not_granted') setMuted(true);
    else noSound(NO_SOUND[code] ?? 'You can’t hear Chief: his voice isn’t working right now. His words are shown here instead.');
  },
});
// Whenever he can't be heard, this stays in plain sight until he can.
const NO_SOUND = {
  player: 'You can’t hear Chief: this browser couldn’t play his voice. Press here to test the sound.',
  no_gesture: 'Your browser is holding back the sound. Press here to hear Chief.',
  rate_limited: 'You can’t hear Chief: his voice needs a short rest. His words are shown here instead.',
  voice_spent: 'You can’t hear Chief: the ElevenLabs credits have run out. His words are shown here instead.',
  voice_key: 'You can’t hear Chief: ElevenLabs refused the key. His words are shown here instead.',
  muted: 'Sound is off. Press here to hear Chief.',
};
function noSound(text) { if (text && phone?.on) phone.captions(true); $('no-sound').hidden = !text; $('no-sound').textContent = text ? t(text) : ''; }
$('test-sound').onclick = async () => {
  const say = text => { $('sound-report').hidden = false; $('sound-report').textContent = text; };
  interrupt(); setState('idle'); if (live) mute(); setMuted(false);
  say('You should hear a ding, then Chief…');
  $('test-sound').disabled = true;
  const report = await busy($('test-sound'), services.then(s => s.tts).then(t => t.test(voice.name)));
  $('test-sound').disabled = false;
  const browser = navigator.userAgent.match(/(Edg|OPR|Firefox|Chrome|CriOS|FxiOS|Version)\/(\d+)/);
  say([...report, ...gaps(), `Browser: ${{Version: 'Safari', Edg: 'Edge', OPR: 'Opera', CriOS: 'Chrome on iPhone', FxiOS: 'Firefox on iPhone'}[browser?.[1]] ?? browser?.[1] ?? 'unknown'} ${browser?.[2] ?? ''}. Page: ${VERSION}.`,
    report.some(r => r.includes('failed')) ? '' : 'If you heard nothing, the sound is getting lost after it leaves the page: check that the tab isn’t muted, the volume, and which speakers are chosen.'].join('\n').trim());
};
$('no-sound').onclick = () => {
  const test = $('no-sound').textContent === t(NO_SOUND.player) && !phone?.on;
  if (voice.muted) setMuted(false); noSound();
  if (test) { openPanel(true); $('menu-settings').open = true; $('test-sound').click(); }
};
face.mouth = () => voice.mouth();
const slow = setTimeout(() => { if (!$('status').textContent) status('Getting his face ready…', true); }, 2000);
face.ready.finally(() => { clearTimeout(slow); if ($('status').textContent === t('Getting his face ready…')) status('', true); $('stage').dataset.ready = ''; });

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
  d.focus = store.get('focus', true);
  if (d.words) d.onPartial(({text}) => { if (state !== 'listening') return; react(text); calledOn(text); });
  else d.onPartial(({text}) => hear(text, false));
  tune();
  d.onFinal(({text}) => hear(text, true));
  if (d.words) Object.assign(d.on, {
    level: l => face.hearing(l),
    lull: ahead, breath, resumed() { forgetEarly(); if (state === 'listening') sign('hearing'); },
    laughed,
    started() { if (state !== 'listening') return; cutOff = false; clearTimeout(waiting); lastWords = performance.now(); sign('hearing'); caption(GO_ON[ears.language]); },
    ended: finishListening,
    running,
    cutIn() { if (state === 'thinking' && !ears.crowded) ears.rushed(); setAside(); interrupt(); startListening(); cutOff = true; sign('hearing'); caption(GO_ON[ears.language]); },
    lost() { mute('The microphone was disconnected. Press Talk to start again.'); },
  });
  d.onState(({state: s, reason}) => {
    if (s === 'idle' && state === 'listening' && reason !== 'stopped') finishListening();
  });
});

// On his own site, Chief talks only to people with the access code.
function askForCode(tryCode) {
  $('gate').hidden = false; $('form').hidden = true;
  caption('Hi, I’m Chief. What’s the access code?');
  return new Promise(done => {
    $('gate').onsubmit = async e => {
      e.preventDefault();
      status('');
      try { await busy($('enter'), tryCode($('code').value), status, 'Checking the code…'); }
      catch (e) { status(e.code === 'wrong_code' ? 'That code isn’t right.' : e.code === 'rate_limited' ? 'Too many tries. Wait a minute.' : 'I couldn’t check that. Try again.'); return; }
      $('code').value = ''; $('gate').hidden = true; $('form').hidden = false;
      caption('Good to see you. Allow the microphone and just talk, or type below.');
      setMood('smile'); settle(); $('message').focus(); done();
      // Entering the code was a press, so the conversation can open by itself.
      services.then(s => s.ears).then(d => { if (d && ears && state === 'idle' && !live) converse(); });
    };
  });
}

// Conversation -----------------------------------------------------------

// The talk is saved here, and for your other devices if you turned that on.
function keepTalk() { store.set('history', history); store.set('talk-at', Date.now()); everywhere?.changed(); }
function remember(role, content) {
  history.push({role, content});
  history = history.slice(-60);
  keepTalk(); store.set('last', Date.now()); keepForCalls();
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
  // What you asked his face to do stays a moment longer.
  calmDown = setTimeout(() => { if (state === 'idle' || live) rest(); }, Math.max(1800, shownUntil - performance.now()));
  if (live) startListening();
}

function interrupt() {
  // Only what you heard counts as said, so he knows where he was if you ask him to go on.
  const said = job?.said, heard = said?.beats.filter(b => b.begun);
  if (heard?.length && (!said.saved || heard.length < said.beats.length || voice.left > 900)) {
    if (said.saved) history.pop();
    save(heard, ' [stopped]');
  } else if (said?.saved && !heard.length) { history.pop(); keepTalk(); drawLog(); }
  job?.abort(); job = null; clearTimeout(filler); clearTimeout(waiting);
  voice.stop();
}

// Something cut in on him. If it turns out to be a TV, a cough or his own voice coming back, he goes on from the
// sentence he was in, or answers the question he was still thinking about.
const CARRY_MS = 20000;
let aside = null;
function setAside() {
  const said = job?.said, last = said?.beats.findLastIndex(b => b.begun) ?? -1;
  if (last >= 0) { const from = said.beats.length - 1 === last && voice.left < 900 ? last + 1 : last; aside = {beats: said.beats, from, at: performance.now()}; }
  // In the middle of thinking there is nothing said yet. What you had asked is what counts.
  else if (job && state === 'thinking' && history.at(-1)?.role === 'user' && !aside) aside = {ask: history.at(-1).content, at: performance.now()};
}
function carryOn(what = aside) {
  aside = null; if (!what || !live || performance.now() - what.at > CARRY_MS) return false;
  if (what.ask) {
    const i = history.findLastIndex(m => m.role === 'user' && m.content === what.ask); if (i < 0 || i < history.length - 1) return false;
    history.pop(); send(what.ask, {aloud: true, meant: true}); return true;
  }
  const rest = what.beats.slice(what.from); if (!rest.length) return false;
  if (history.at(-1)?.content.endsWith(' [stopped]')) history.pop();
  const again = rest.map(({text, mood, gesture, level, cue, who, way, asked}) => ({text, mood, gesture, level, cue, who, way, asked})), beats = [...what.beats.slice(0, what.from), ...again];
  const me = job = new AbortController(); save(beats); me.said = {beats, saved: true};
  setState('thinking'); const turn = voice.open(); again.forEach(b => voice.say(turn, b)); voice.end(turn);
  turn.done.then(() => { if (me === job) { job = null; settle(); } });
  return true;
}

// Talk that goes on without a gap. A TV does that, and waiting for it to stop would leave you unanswered, so a quick
// look at the words tells whether they are yours, theirs, or yours in the middle of theirs.
let looking = false, named = 0;
// His name in the middle of it all: he doesn't wait for a gap that may not come, only for you to finish asking.
const NAME = WHO.name ?? /[چجشت]ي+ف(?!\p{L})|شريف|\bchief\b|\bsherif\b|шеф|шериф|ჩიფ|შერიფ/giu;
function calledOn(text) {
  const names = text.match(NAME)?.length ?? 0;
  if (names > named && (ears.crowded || text.split(/\s+/).length > 12)) setTimeout(() => { if (state === 'listening') ears.check?.(); }, 1500);
  named = names;
}
async function running(text) {
  if (looking || state !== 'listening' || !live) return;
  looking = true;
  const now = round, {whose} = await services, found = await whose?.(text.slice(-2500), recently()).catch(() => null); looking = false;
  if (!found?.who || found.who === 'them' || state !== 'listening' || now !== round || !ears.talking) return;
  // Loud and close as you are, and no TV known of: better to hear it out than to drop your story.
  if (found.who === 'others' && !ears.crowded && ears.sureOf()) return;
  forgetEarly(); carried = '';
  const kept = aside; aside = null; ears.skip(); ears.passed();
  if (found.words && !isEcho(found.words)) return send(found.words, {aloud: true, meant: true});
  // Asked, but it isn't clear in which words, or his name is in there: he looks through all of it himself.
  if (found.who === 'asked' || text.match(NAME)) return send(text.slice(-1500), {aloud: true});
  if (!carryOn(kept)) letPass(text, false);
}

// The last things he said, to know them again if the microphone brings them back.
let utterances = [];
function uttered(text) { utterances = [...utterances, {text, at: performance.now()}].slice(-12); }
const recently = () => utterances.slice(-4).map(u => u.text).join(' ').slice(-900);

// Nothing should keep him from you for good. If an answer never comes, his voice never starts or the microphone goes
// dead, he drops it and listens again.
function stir(more = 0) { stirred = performance.now() + more; }
setInterval(() => {
  if (!live || document.hidden || !net.up) return stir();
  if (ears?.dead) { ears.revive().catch(e => { console.error(e); ears.on.lost(); }); return; }
  const still = performance.now() - Math.max(stirred, voice.pos.at);
  if (still < (state === 'thinking' ? 32000 : state === 'speaking' ? 15000 : Infinity)) return;
  console.warn('stuck:', state); interrupt(); round++; aside = null;
  setMood('curious'); settle(); sign('missed'); if (phone?.on) phone.note('Sorry, say that again?');
}, 1000);

// His own life goes on from one day to the next (see server/life.js). The next day is written when you first talk
// that day. Until it is there he talks from the last one.
let life = store.get('life', null), living = false;
async function liveOn() {
  const today = new Date().toLocaleDateString('en-CA');
  if (living || life?.date >= today) return;
  living = true;
  const last = minutesSince() ? history.slice(-10) : [];
  try {
    const {live} = await services; await Promise.race([joined, new Promise(r => setTimeout(r, 4000))]);
    if (!live || life?.date >= today) return;
    life = await live({life, notes: notes.map(n => n.text), talk: last.map(({role, content}) => ({role, content})), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone});
    store.set('life', life); everywhere?.changed();
  } catch (e) { console.error('his day:', e?.code ?? e); setTimeout(() => { living = false; }, 10*60000); return; }
  finally { if (life?.date >= today) living = false; }
}

// Now and then it is he who has to go: one call in six at most, never two within a few days, and not before you have
// talked a good while. He says so first, and stays if you ask.
let goesAt = Infinity;
const mayGo = () => { goesAt = store.get('calls', []).filter(c => c.how === 'answered').length > 3 && Date.now() - store.get('left', 0) > 3*864e5 && Math.random() < .17 ? Date.now() + (7 + Math.random()*6)*60000 : Infinity; };
// What he should know before answering: his notes, and how long it has been.
let away = minutesSince(), spot = 'diwaniya', dates = null, promise = '';
function minutesSince() { const last = store.get('last', 0); return last ? Math.floor((Date.now() - last)/60000) : 0; }
let spoken = false, eyes = null;
const about = () => ({notes: notes.map(n => n.text), minutesAway: away, hears: ears?.language, sight: eyes?.look(), manner, place: spot, rings: dates?.can, dates: dates?.told(), say: voice.along, life: life ?? undefined, phone: phone?.on ? 'on' : undefined, parting: phone?.on && Date.now() > goesAt || undefined,
  ...(spoken && {tone: ears?.tone, open: live && ears?.focus, voice: ears?.other, crowd: !!ears?.crowded})});
setInterval(tire, 60000); function tire() { const h = new Date().getHours() + new Date().getMinutes()/60, at = (h + 12) % 24 - 12; face.tired = Math.min(1, Math.max(0, at < 5.5 && at > -2 ? (at + 2)/3 : 0)); }
const late = () => { const h = new Date().getHours(); return h >= 23 || h < 5; };

// Whether two versions of what was heard differ only in their marks.
const bare = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), sameWords = (a, b) => bare(a) === bare(b);
// While you pause he already starts on his answer. If you go on, it is thrown away.
let early = null;
function startEarly(text) {
  if (early && sameWords(early.text, text)) return;
  forgetEarly(); spoken = true; openTo(text);
  early = prepare([...history, {role: 'user', content: text}], {opened: !!opener});
  // How his answer begins is the best guess at how what you are saying feels.
  Object.assign(early, {text, mood: ({mood}) => { if (state === 'listening' && mood && performance.now() - feltAt > 1500) { feltAt = performance.now(); setMood(mood, null, 'slight'); } }});
}
// An answer made ahead, with the sound of its first sentence. It waits until it is wanted.
function prepare(turns, more) {
  const control = new AbortController(), me = {control, beats: [], known: [...notes], kept: [], mood() {}, keep: (...n) => me.kept.push(n)};
  me.tell = b => { if (!me.beats.length) voice.warm(b); me.beats.push(b); };
  voice.night = late();
  me.done = brain.then(sample => reply(sample, turns, {signal: control.signal, soon: voice.tts?.whole, ...about(), ...more, onBeat: b => { me.firstAt ??= performance.now(); me.tell(b); }, onNote: (...n) => me.keep(...n), onMood: m => me.mood(m)}));
  me.done.catch(() => { me.failed = true; });
  return me;
}
function forgetEarly() { early?.control.abort(); early = null; }

// Answers `text`, or with greet speaks first.
// `waited`: you broke off and said no more. `meant`: he let it pass, and you said it was for him.
async function send(text, {greet = false, nudge = false, aloud = false, waited = false, meant = false, picked = false, how, made} = {}) {
  text = text.trim();
  const first = greet || nudge || picked;     // he speaks without being asked
  if (!text && !first) return settle();
  const kept = aside, unasked = nudges; aside = null;
  interrupt(); closeFix(); cutOff = false;
  const laughs = text === LAUGHED;
  liveOn();
  const ready = made && !made.failed ? made : !first && early && sameWords(early.text, text) ? early : null;
  if (early !== ready) forgetEarly();
  early = null;
  const me = job = ready?.control ?? new AbortController();
  if (minutesSince() >= 30) away = minutesSince();
  if (first || laughs || waited || meant || !aloud) opener = null; else if (!ready) openTo(text);
  if (!first) { nudges = 0; asked = {text, aloud, at: Date.now()}; remember('user', text); think(text); steps.did('talk'); }
  voice.night = late(); spoken = aloud;
  drawHeard(first || laughs ? '' : text);
  caption('…');
  status(''); setState('thinking');
  // A tired or low voice gets a gentler face, before he has a word to say.
  setMood(aloud && ears.tone?.filter(w => ['quieter', 'lower', 'flatter', 'slower'].includes(w)).length > 1 ? 'soft' : 'thinking');
  // Picking up, he looks at you, not away.
  if (picked) { face.mode = 'listening'; setMood('smile'); }

  const sample = await brain;
  if (me.signal.aborted) return;
  if (!sample) {
    job = null; if (first) return settle(); takeBack();
    const {where, missing} = await services;
    status(where === 'unfinished' ? `Setup isn’t finished. Still missing on the server: ${missing.join(', ')}.`
      : where === 'own' ? 'Chief can’t reach his server.' : 'Chief can only think on his own site, or when this page is opened on claude.ai, signed in.');
    return speakLine({text: t('I can’t think from here yet.'), mood: 'concern'});
  }

  const turn = voice.open(), beats = [], said = me.said = {beats, saved: false};
  // Instead of answering he may wait for the rest, or take it that you were talking to someone else.
  let instead = null, leaving = false, looks = '';
  const onNote = known => (kind, what) => { if (kind === 'wait' || kind === 'ignore') instead = kind; else if (kind === 'hangup') leaving = true; else if (kind === 'look') looks = what; else note(kind, what, known); };
  try {
    const onBeat = b => { if (!beats.length) { gap.words ??= Math.max(ready?.firstAt ?? performance.now(), gap.sent ?? 0); face.inhale(); if (b.mood !== 'thinking') setMood(b.mood, null, 'slight'); if (opener?.said) b.after = opener.said; } beats.push(b); voice.say(turn, b); };
    if (ready) {
      const keep = onNote(ready.known);
      ready.beats.forEach(onBeat); ready.tell = onBeat;
      ready.kept.forEach(n => keep(...n)); ready.keep = keep;
      await ready.done;
    } else {
      await reply(sample, history, {signal: me.signal, soon: voice.tts?.whole, greet, nudge, waited, meant, opened: !!opener, ...about(), ...(laughs && {open: false}), ...(picked && {phone: how, opening: picked, ...(promise && {reason: promise})}), ...(nudge && {topic: topic()}), ...(first && {lately: openedWith(), missed: ignored()}), onBeat, onNote: onNote([...notes])});
    }
    if (me.signal.aborted) return;
    if (!beats.length && instead && aloud) {
      job = null; voice.stop(); clearTimeout(filler);
      history.pop(); keepTalk(); drawLog();
      if (instead === 'wait') return waitForRest(text);
      nudges = unasked; ears.passed?.();
      return carryOn(kept) || letPass(text);
    }
    // Sometimes a look says it all.
    if (!beats.length && looks) {
      job = null; voice.stop(); clearTimeout(filler); remember('assistant', `[look: ${looks}]`);
      const {mood = 'soft', gesture, level} = parseTag(looks); settle(); feltAt = performance.now(); setMood(mood, gesture, level); return;
    }
    if (!beats.length) throw {code: 'empty'};
    voice.end(turn);
    save(beats); said.saved = true;
    if (first) store.set('lately', [...store.get('lately', []), beats.map(b => b.text).join(' ').slice(0, 160)].slice(-12));
    const finished = await turn.done;
    if (me !== job) return;
    job = null;
    // He has said goodbye, so he hangs up, a moment later.
    if (leaving && phone?.on) { if (Date.now() > goesAt) store.set('left', Date.now()); setState('idle'); setTimeout(() => { if (state === 'idle') phone.end(); }, 700); return; }
    if (!finished) $('caption').textContent = beats.map(b => b.text).join(' ');
    settle();
  } catch (e) {
    if (me.signal.aborted) return;
    job = null; voice.stop();
    if (beats.length) { if (!said.saved) save(beats); } else if (first) return settle(); else takeBack();
    if (e?.code === 'not_granted') {
      status('Chief needs your permission to use Claude before he can answer.');
      caption('I need your OK before I can answer.'); setMood('concern'); return settle();
    }
    const busy = e?.code === 'rate_limited';
    if (busy || e?.code === 'bad_key') mute();
    if (e?.code === 'locked') return location.reload();
    status(e?.code === 'offline' ? 'Still no internet. Your words are kept in the box, ready to send.' : busy ? 'The limit has been reached for now. Try again later.' : e?.code === 'bad_key' ? 'Claude refused the server’s key. Check ANTHROPIC_API_KEY.' : 'That reply didn’t come through. Send it again.');
    if (e?.code === 'offline') return settle();
    speakLine({text: t(busy ? 'I need a breather. Give me a little while.' : 'Sorry, I lost my train of thought. Say that again?'), mood: 'concern'});
  }
}
// What he says unasked never comes round again soon: he is told his last few openings, and goes through all the
// things to bring up before one comes back.
const openedWith = () => store.get('lately', []);
function topic() {
  const all = Object.keys(WHO.topics ?? TOPICS), last = store.get('topics', []), left = all.filter(k => !last.includes(k)), one = left[Math.random()*left.length | 0];
  store.set('topics', [...last, one].slice(-(all.length - 3))); return one;
}

// How long he took to answer, from the end of your last word to his first sound: to be sure you had finished, to
// find the words, and to say them. The last twenty are kept in this browser, for Test sound to show.
let gap = {};
function timed() {
  const now = performance.now(), {heard, sent, words} = gap; gap = {};
  if (!heard || !sent || !words || now - heard > 20000) return;
  store.set('gaps-2', [...store.get('gaps-2', []), [sent - heard, words - sent, now - words].map(Math.round)].slice(-20));
}
function gaps() {
  const all = store.get('gaps-2', []); if (!all.length) return [];
  const mid = i => all.map(g => i === undefined ? g[0] + g[1] + g[2] : g[i]).sort((a, b) => a - b)[all.length >> 1]/1000;
  return [`Answers in ${mid().toFixed(1)} seconds: ${mid(0).toFixed(1)} to be sure you finished, ${mid(1).toFixed(1)} to think, ${mid(2).toFixed(1)} to speak (middle of the last ${all.length}).`];
}

// You broke off, so he keeps listening. If nothing more comes, he answers what there is.
const REST_MS = 6000;
let waiting = 0;
function waitForRest(text) {
  atRest(); setState('idle');
  if (!live) return send(text, {waited: true});
  carried = text; startListening(); sign('waiting'); caption(GO_ON[ears.language]); face.gesture('nod');
  waiting = setTimeout(() => { if (!live || state !== 'listening' || carried !== text) return; carried = ''; send(text, {aloud: true, waited: true}); }, REST_MS);
}
// It wasn't meant for him. You can say that it was.
function letPass(text, tell = true) {
  passes++; atRest(); setState('idle'); if (live) startListening();
  if (tell) sign('passed'); caption('I’m listening.');
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'plain'; b.textContent = t('That was for you');
  b.onclick = () => { ears?.learn?.(); send(text, {aloud: true, meant: true}); };
  $('heard').append(' ', b);
}

// What he heard, where a tap on a word puts it right.
let asked = null;
function drawHeard(text) {
  const line = document.createElement('span');
  line.dir = languageOf(text) === 'ar' ? 'rtl' : 'ltr';
  line.append(...text.split(/\s+/).flatMap((word, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'word'; b.textContent = word; b.title = t('Not what you said? Tap to fix it.');
    b.onclick = () => openFix(i, b);
    return [b, ' '];
  }));
  $('heard').replaceChildren(...text ? [t('You: '), line] : []); $('heard').scrollTop = 0;
}
function closeFix() { $('fix').hidden = true; $('fix').at = null; if (ears) ears.deaf = false; $('heard').querySelector('[aria-expanded]')?.removeAttribute('aria-expanded'); }
async function openFix(at, button) {
  const same = $('fix').at === at; closeFix();
  if (same || !asked) return;
  const text = asked.text, words = text.split(/\s+/);
  // He stops listening while you type, so the keys and any reading aloud don't count as talking.
  if (ears) ears.deaf = true;
  button.setAttribute('aria-expanded', true);
  $('fix').at = at; $('fix').hidden = false; $('fix-word').value = words[at]; $('fix-word').select();
  $('guesses').replaceChildren(...[0, 1, 2].map(() => Object.assign(document.createElement('span'), {className: 'ghost'}))); $('fix-hint').textContent = t('Looking for what you meant…');
  const own = lines($('my-words').value).filter(w => w.length <= 50).slice(0, 50);
  const {guesses} = await services, found = await guesses?.(text, at, ears?.language, own).catch(() => []) ?? [];
  if ($('fix').at !== at || asked.text !== text) return;
  $('fix-hint').textContent = t(found.length ? 'Pick what you said, or type it.' : 'Type what you said.');
  $('guesses').replaceChildren(...found.map(word => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = word; b.onclick = () => fix(at, word);
    return b;
  }));
}
// Goes back to that message, says it right, and listens for the word from now on.
function fix(at, word) {
  word = word.trim(); const words = asked.text.split(/\s+/);
  if (!word || word === words[at]) return closeFix();
  const right = words.with(at, word + (words[at].match(/[\p{L}\p{N}]([.,!?،؟…]+)$/u)?.[1] ?? '')).join(' '), {aloud, at: since} = asked;
  interrupt(); if (state === 'listening') { round++; if (!ears.words) ears.cancel?.(); }
  const i = history.findLastIndex(m => m.role === 'user' && m.content === asked.text);
  if (i >= 0) history = history.slice(0, i);
  // Whatever he took from the wrong version goes too.
  notes = notes.filter(n => n.at < since); keepNotes();
  const own = lines($('my-words').value);
  if (word.length > 2 && word.length <= 50 && !own.includes(word)) { $('my-words').value = [...own, word].join('\n'); store.set('my-words', $('my-words').value); tune(); }
  if ($('message').value === asked.text) { $('message').value = ''; store.set('draft', ''); }
  send(right, {aloud, meant: true});
}
$('fix').onsubmit = e => { e.preventDefault(); if ($('fix').at !== null) fix($('fix').at, $('fix-word').value); };
$('fix-close').onclick = closeFix;

// An unanswered message leaves the history and returns to the box, ready to resend.
function takeBack() {
  const {content} = history.pop();
  keepTalk(); drawLog();
  if (!$('message').value) { $('message').value = content; store.set('draft', content); }
}

// Small sounds: one while he thinks, if the answer isn't there yet, and a quiet one while you talk.
const QUIPS = WHO.quips ?? {
  'ar-KW': {think: ['إي...', 'اممم...', 'زين...', 'أها...', 'والله...', 'شوف...'], hear: ['إي.', 'أها.', 'إي والله.', 'اهم.'], yes: ['إي والله!', 'يا سلام!', 'بالضبط!'], laugh: ['هههههه', 'ههههه', 'هههههههه', 'هههه، يا ريال!'], wow: ['لا!', 'صج؟', 'شنو؟!'], sad: ['أوف.', 'يا الله.', 'لا حول.']},
  'ru-RU': {think: ['Хм...', 'Так...', 'Ну...'], hear: ['Угу.', 'Ага.', 'Понятно.'], yes: ['Точно!', 'Вот именно!'], laugh: ['Ха-ха-ха!', 'Аха-ха-ха!', 'Ха-ха!'], wow: ['Да ладно!', 'Серьёзно?'], sad: ['Ох.', 'Ой.']},
  'fr-FR': {think: ['Hmm...', 'Alors...', 'Bon...'], hear: ['Ouais.', 'D’accord.', 'Ah oui.'], yes: ['Exactement !', 'Mais oui !'], laugh: ['Hahaha !', 'Ahaha !', 'Haha !'], wow: ['Non !', 'Sérieux ?'], sad: ['Oh là.', 'Mince.']},
  'ka-GE': {think: ['ჰმ...', 'აბა...', 'კარგი...'], hear: ['ჰო.', 'კი.', 'გასაგებია.'], yes: ['ზუსტად!', 'აბა რა!'], laugh: ['ჰაჰაჰა!', 'აჰაჰა!', 'ჰაჰა!'], wow: ['რას ამბობ!', 'მართლა?'], sad: ['ვაი.', 'ეჰ.']},
  'en-US': {think: ['Hmm...', 'Okay...', 'Right...', 'Well...'], hear: ['Mm-hm.', 'Yeah.', 'Right.', 'Uh-huh.'], yes: ['Exactly!', 'Oh, nice!'], laugh: ['Hahaha!', 'Ahahaha!', 'Haha!', 'Haha, oh man!'], wow: ['No!', 'Really?', 'What?!'], sad: ['Oh no.', 'Oof.']},
};
let filler = 0, quipAt = 0, filled = false, lastFelt = '';
function quip(kind, volume) {
  const choices = QUIPS[ears?.language]?.[kind];
  if (!choices) return 0;
  const text = fresh(choices), ms = voice.quip({text}, volume); if (ms) uttered(text);
  if (ms) { quipAt = performance.now(); ears.quip?.(ms); }
  return ms;
}
// Something strong, and he can't wait for you to finish: one quiet word over yours, which doesn't stop you.
function overlap() {
  if (!live || !feltHard || state !== 'listening' || !ears.talking || !ears.canCutIn || ears.crowded || voice.muted || performance.now() - quipAt < 12000 || Math.random() > .6) return;
  const kind = {surprised: 'wow', laugh: 'yes', smile: 'yes', amused: 'yes', concern: 'sad'}[lastFelt]; if (kind) quip(kind, .4);
}
// His first reaction. It is picked as soon as you may have finished, along with the start of his answer, and said the
// moment you have. Only ones whose sound is ready, and none he has used lately. With a TV on he keeps still.
let opener = null, lately1st = [];
function openTo(text) {
  if (opener && !opener.used && sameWords(opener.text, text)) return;
  const language = languageOf(text), all = (WHO.openers ?? OPENERS)[language], tts = voice.tts;
  opener = null;
  if (!live || !all || voice.muted || ears.crowded || !tts?.has || unfinished(text) || text.length > 1500) return;
  const ready = Object.entries(all).flatMap(([kind, lines]) => lines.filter(words => tts.has(words, voice.name)).map(words => [words, MOMENTS[kind].mood, kind]));
  if (ready.length < 12) return;
  const me = opener = {text};
  me.got = services.then(({opening}) => opening({text, said: history.findLast(m => m.role === 'assistant')?.content.replace(/\[[^\]]*\]\s*/g, '').slice(-600) || ''}))
    .then(kind => { const fit = ready.filter(([words, , k]) => k === kind && !lately1st.includes(words)); return fit[Math.random()*fit.length | 0] ?? null; });
}
async function react1st() {
  const me = opener, mine = job; if (!me) return false; me.used = true;
  const pick = await Promise.race([me.got, new Promise(r => setTimeout(r, 700, null))]);
  if (!pick || opener !== me || job !== mine || state !== 'thinking' || job?.signal?.aborted) return false;
  const ms = voice.quip({text: pick[0]}, .94); if (!ms) return false;
  const [text, mood] = pick; quipAt = performance.now(); ears.quip?.(ms); uttered(text); lately1st = [...lately1st, text].slice(-8); filled = false;
  me.said = {text, mood}; const [b] = job?.said?.beats ?? []; if (b) b.after = me.said;
  setMood(mood); if (mood === 'laugh') face.chuckle(ms); gap.opened = performance.now();
  return true;
}
function think(text) {
  if (opener) { const mine = job; react1st().then(did => { if (!did && job === mine && state === 'thinking') hum(text); }); return; }
  hum(text);
}
function hum(text) {
  // Not every time, seldom twice running, and not for a word or two, or it becomes a habit. When his first words are
  // already here their sound is about to be, so he just says them.
  if (!live || text.split(/\s+/).length < 3 || Math.random() > (filled ? .35 : .8)) { filled = false; return; }
  const kind = performance.now() - feltAt < 4000 && {concern: 'sad', surprised: 'wow'}[lastFelt];
  filled = true;
  filler = setTimeout(() => { if (state === 'thinking' && !job?.said?.beats.length) quip(kind && feltHard ? kind : 'think', .9); }, 120);
}
const prepareQuips = () => services.then(s => s.tts).then(async tts => { const q = QUIPS[ears?.language]; if (q) await tts?.prepare?.([...q.think.map(text => ({text, mood: 'thinking'})), ...q.hear.map(text => ({text, mood: 'soft'})), ...q.laugh.map(text => ({text, mood: 'laugh', cue: 'haha'})), ...q.yes.map(text => ({text, mood: 'smile'})), ...q.wow.map(text => ({text, mood: 'surprised'})), ...q.sad.map(text => ({text, mood: 'concern'}))], voice.name);  const first = ears?.language === 'en-US' ? ['en', 'ar'] : ears?.language === 'ar-KW' ? ['ar', 'en'] : []; for (const l of first) await tts?.prepare?.(Object.entries((WHO.openers ?? OPENERS)[l]).flatMap(([kind, lines]) => lines.map(text => ({text, mood: MOMENTS[kind].mood}))), voice.name); });

function ahead(text) { if (state === 'listening' && !unfinished(text) && !carried && (!ears.crowded || ears.sureOf()) && !isEcho(text)) startEarly(text); }
// You paused for breath, and these are the words so far.
function breath(text, ms) {
  if (state !== 'listening') return;
  react(text);
  if (unfinished(text)) sign('waiting');
  // With a TV on, most of it won't be for him, so he waits to be sure.
  if (!unfinished(text)) ahead(text);
  else if (ears.canCutIn) {
    // Mid-story, a sound that fits it: "no!" or "oof" at something strong, otherwise a quiet "mm".
    const since = performance.now() - quipAt, kind = performance.now() - feltAt < 4000 && feltHard && {surprised: 'wow', concern: 'sad'}[face.name];
    if (kind && ms > 2500 && since > 9000) quip(kind, .5); else if (ms > 4000 && since > 7000) quip('hear', .45);
  }
}

// You laughed. It is catching: he laughs too, and thinks nothing over first. If your laugh cut into what he was
// saying, he picks it up again after. `going`: you are already talking again, so only his face joins in.
const ONLY_LAUGH = /^(?=.*\p{L})(?:[\s.,!?،؟…-]|(?:ه{3,}|a?(?:h+[aeé]+-?){2,}h*|lo+l|(?:а?х[ае]-?){2,}х?|(?:ა?ჰ[აე]){2,}ჰ?)(?![\p{L}\p{N}]))+$/iu;
let laughedAt = -Infinity, cutOff = false;
function laughed(going = false) {
  const now = performance.now(), again = now - laughedAt < 5000; laughedAt = lastWords = quietSince = now; nudges = misses = 0;
  if (going) { if (state === 'listening') { feltAt = now; setMood('laugh'); face.chuckle(900); } return; }
  forgetEarly();
  if (cutOff && !again) { send(LAUGHED, {aloud: true}); face.mode = 'listening'; return joinIn(); }
  cutOff = false;
  if (history.at(-1)?.role === 'assistant') remember('user', LAUGHED);
  caption('I’m listening.');
  if (state === 'listening') { ears.listen?.(); sign('listening'); } else settle();
  if (!again) joinIn();
}
function joinIn() {
  setMood('laugh'); feltAt = performance.now();
  const ms = quip('laugh', .9); face.chuckle(Math.max(1000, ms));
  setTimeout(() => { if (state === 'listening' && !ears?.talking || state === 'idle') { setMood('amused'); settleFace(); } }, Math.max(1500, ms + 300));
}

// Memory. It stays in this browser, so one visitor never sees another's.
let notes = store.get('notes', []);
function keepNotes() { store.set('notes', notes); drawNotes(); everywhere?.changed(); }
let everywhere = null;
function note(kind, what, known) {
  if (kind === 'hear') { const l = Object.keys(EARS).find(l => l.startsWith(what.slice(0, 2).toLowerCase())); if (l && ears && l !== ears.language) hearIn(l); return; }
  if (kind === 'ring') { if (dates?.add(dateFrom(what))) status(dates.can === 'on' ? 'He’ll ring you then.' : 'He’ll ring you then, if this page is open. To have him ring when it is closed, turn it on: Menu, Camera and messages.'); return; }
  if (kind === 'unring') { dates?.dropAt(what); return; }
  if (kind === 'manner') { what = what.toLowerCase(); if (Object.hasOwn(MANNERS, what)) setManner(what); return; }
  if (kind === 'remember') { what = what.slice(0, 300); if (!notes.some(n => n.text === what)) notes = [...notes, {text: what, at: Date.now()}].slice(-60); steps.did('name'); }
  else { const gone = known[parseInt(what) - 1]; notes = notes.filter(n => n !== gone); }
  keepNotes();
}
function drawNotes() {
  $('notes').replaceChildren(...notes.map(n => {
    const li = document.createElement('li'), text = document.createElement('span'), b = document.createElement('button');
    text.dir = 'auto'; text.textContent = n.text;
    b.type = 'button'; b.textContent = t('Forget'); b.setAttribute('aria-label', t('Forget: {0}', n.text));
    b.onclick = () => { notes = notes.filter(o => o !== n); keepNotes(); };
    li.append(text, b); return li;
  }));
  $('notes-empty').hidden = notes.length > 0; $('forget-all').hidden = !notes.length;
}
$('forget-all').onclick = () => { notes = []; if (life) { life = {...life, ask: '', made: Date.now()}; store.set('life', life); } keepNotes(); };
drawNotes();

// Your own words: ones to listen for, and ones to say differently.
const lines = text => text.split('\n').map(l => l.trim()).filter(Boolean);
function tune() {
  if (ears) ears.own = lines($('my-words').value).map(w => w.slice(0, 50)).slice(0, 50);
  const fixes = lines($('my-fixes').value).map(l => l.split('=').map(s => s.trim())).filter(([word, say]) => word && say).sort((a, b) => b[0].length - a[0].length);
  voice.fixes = fixes;
}
for (const id of ['my-words', 'my-fixes']) {
  $(id).value = store.get(id, '');
  $(id).onchange = () => { store.set(id, $(id).value); store.set('own-at', Date.now()); tune(); everywhere?.changed(); };
}
tune();

const save = (beats, end = '') => { if (beats.length) remember('assistant', beats.map(b => `${b.after ? `[${b.after.mood}] ${b.after.text} ` : ''}[${[b.mood, b.level, b.gesture, b.way, b.cue, b.who].filter(Boolean).join(' ')}] ${b.text}`).join(' ') + end); };

// The mood you choose for him. It shapes what he says, his voice, and his face at rest.
let manner = 'natural';
const RESTING = {funny: ['amused', 'slight'], serious: ['serious', 'slight']}, MANNER_NAMES = {natural: t('Natural'), calm: t('Calm'), funny: t('Funny'), serious: t('Serious'), brief: t('Brief')};
const atRest = () => { clearTimeout(calmDown); rest(); };
function rest() { face.express(...RESTING[manner] ?? ['rest']); }
function setManner(name) {
  manner = voice.manner = name; store.set('manner', name);
  chips($('manners'), Object.keys(MANNERS), n => { setManner(n); if (state === 'idle' || state === 'listening') rest(); }, name, MANNER_NAMES);
}
setManner(Object.hasOwn(MANNERS, store.get('manner')) ? store.get('manner') : 'natural');

// Other people and the TV.
const FOCUS = {on: t('Yes'), off: t('No, answer everyone')};
function setFocus(name) { store.set('focus', name === 'on'); if (ears) ears.focus = name === 'on'; chips($('focus'), Object.keys(FOCUS), setFocus, name, FOCUS); }
setFocus(store.get('focus', true) ? 'on' : 'off');

// Listening --------------------------------------------------------------

const TELLS = [
  ['concern', /\b(sad|died|death|sick|lost|hurt|scared|tired|lonely|alone|worried|awful|terrible|sorry|fired|cry|stress\w*|accident|hospital|failed)\b|حزين|تعبان|مريض|خايف|زعلان|وحيد|متضايق|ضايق خلقي|مقهور|حادث|دعمت|مستشفى|توفى|الله يرحم|устал|груст|умер|болит|плохо|triste|fatigué|malade|peur|mort|დავიღალე|სევდ|ცუდად|ما نمت|ضغط|طردوني|رسبت|يعور|طفشان|ملل/i],
  ['smile', /\b(love|great|amazing|happy|haha\w*|funny|won|excited|awesome|wonderful|married|graduat\w*|baby)\b|سعيد|فرحان|حلو|رائع|مبسوط|هههه|مستانس|وناسة|рад|отлично|класс|люблю|ура|content|génial|super|adore|მიხარია|კარგია|მიყვარს|فزنا|نجحت|ترقيت|الحمد ?لله|ملچ|عرس|تخرج|يهبل|عجيب|خوش/i],
  ['surprised', /\b(guess what|suddenly|unbelievable|crazy|no way|believe it|out of nowhere)\b|فجأة|تخيل|ما تصدق|مو معقول|انصدمت|فجعني|تدري شنو/i],
  ['curious', /\b(why|how|what|think|wonder|question|idea)\b|ليش|كيف|شلون|سؤال|فكرة|почему|как |что думаешь|pourquoi|comment|რატომ|როგორ|شرايك|شنو|منو|وين|متى/i],
];
let finals = '', partial = '', quiet = 0, words = 0, feltAt = 0, tell;

// React while they talk: show the feeling of the last few words, and nod along. The words above are known at once.
// For the story behind them a quick look by a small model follows, half a second or so later, every few words.
let feltHard = false, sensed = {words: 0, at: 0};
const NODS = ['nod', 'brows', 'dip', 'nod'];
async function sense(all, count) {
  const now = performance.now();
  if (count < sensed.words) sensed = {words: 0, at: 0};
  if (sensed.busy || count < 4 || count - sensed.words < 5 || now - sensed.at < 1100) return;
  const me = sensed = {words: count, at: now, busy: true}, {feel} = await services;
  const felt = await feel?.(all.slice(-500)).catch(() => null); me.busy = false;
  if (!felt?.mood || state !== 'listening' || sensed !== me && sensed.words < me.words) return;
  feltAt = performance.now(); feltHard = felt.level === 'strong'; lastFelt = felt.mood; overlap();
  setMood(felt.mood, felt.gesture, felt.level);
  if (felt.mood === 'laugh') face.chuckle(900);
}
function react(all) {
  $('caption').textContent = all || t('I’m listening.');
  const recent = all.split(/\s+/).slice(-6).join(' '), felt = TELLS.find(([, re]) => re.test(recent))?.[0];
  // A feeling stays a little while after the words that caused it.
  if (felt && felt !== tell) { feltAt = performance.now(); feltHard = false; lastFelt = felt; setMood(felt); } else if (performance.now() - feltAt > 3200) atRest();
  tell = felt;
  const count = all.split(/\s+/).length;
  if (count < words) words = 0;
  if (count - words >= 7) { words = count; const how = fresh(NODS); if (how === 'dip') face.accent(); else face.gesture(how, .6 + Math.random()*.5); }
  if (all) sense(all, count);
}

function hear(text, final) {
  if (state !== 'listening') return;
  if (final) { finals = (finals + ' ' + text).trim(); partial = ''; } else partial = text;
  const all = (finals + ' ' + partial).trim();
  face.hearing(.6); react(all);
  clearTimeout(quiet);
  quiet = setTimeout(finishListening, final ? 1100 : 2200);
}

const SOUNDS_LIKE = {
  'ar-KW': 'هذا صوتي الحين، شرايك؟', 'en-US': 'This is how I sound now.', 'ru-RU': 'Вот так я теперь звучу.', 'fr-FR': 'Voilà ma voix maintenant.', 'ka-GE': 'აი, ასე ვჟღერ ახლა.',
};
const GO_ON = {'ar-KW': 'كمّل…', 'en-US': 'Go on…', 'ru-RU': 'Слушаю…', 'fr-FR': 'Je t’écoute…', 'ka-GE': 'გისმენ…'};
const MIC_ON = {
  'ar-KW': 'Microphone on. Speak Arabic, no need to press anything.', 'en-US': 'Microphone on. Speak English, no need to press anything.',
  'ru-RU': 'Микрофон включён. Говорите по-русски, ничего нажимать не нужно.', 'fr-FR': 'Micro activé. Parlez français, sans rien toucher.', 'ka-GE': 'მიკროფონი ჩართულია. ილაპარაკეთ ქართულად, დაჭერა არ არის საჭირო.',
};
// On a Mac the browser needs a yes from the page and another from the system.
function micOff(bySystem) {
  const mac = /Mac/.test(navigator.platform) && navigator.maxTouchPoints < 2;
  const system = 'open Apple menu > System Settings > Privacy & Security > Microphone, switch on this browser, then quit and reopen it';
  if (mac && bySystem) return t('Your Mac is blocking the microphone. To allow it, {0}. You can still type.', t(system));
  return t('The microphone is blocked. Allow it for this page from the address bar, then press Talk.') + (mac ? t(' If that isn’t enough, {0}.', t(system)) : '') + t(' You can still type.');
}
let round = 0, carried = '', lastWords = 0, misses = 0, opened = 0;

function listen() {
  interrupt();
  finals = partial = ''; words = 0;
  const started = ears.start();   // must run directly inside the press
  setState('listening'); atRest(); status('Listening. Pause when you’re done, or press Done.');
  drawHeard(''); caption('I’m listening.');
  started.catch(e => {
    if (state !== 'listening') return;
    if (e?.code === 'not_granted') { ears = null; status(micOff()); }
    else status(e?.code === 'dismissed' ? 'Press Talk again when you’re ready to use the microphone.' : 'I couldn’t reach the microphone. Try again, or type.');
    caption('You can type to me too.');
    settle();
  });
}

// Opens the conversation.
async function converse({picked = null, start, how, made} = {}) {
  interrupt();
  live = true; carried = ''; misses = 0; opened = lastWords = performance.now();
  drawHeard(''); caption('I’m listening.');
  setState('idle'); atRest(); status('Waiting for the microphone…', true);
  try { await ears.open?.(); }
  catch (e) {
    mute(e?.code === 'not_granted' ? micOff(e.bySystem) : 'I couldn’t reach the microphone. Press Talk to try again, or type.');
    caption('You can type to me too.'); phone?.connected();
    return;
  }
  prepareQuips();
  if (picked) { await picked; if (!live || !phone.on) return; phone.connected(); return send('', {picked: start, how, made}); }
  if (!live || state !== 'idle') return;
  // He speaks first when you come back after a while, or for the first time.
  await caughtUp; await Promise.race([joined, new Promise(r => setTimeout(r, 2500))]);
  if ((await services).where === 'own' && (!history.length || minutesSince() >= 30)) return send('', {greet: true});
  startListening();
}

// Listens for the next turn of an open conversation.
function startListening() {
  finals = partial = ''; words = 0;
  setState('listening');
  quietSince = performance.now();
  status(MIC_ON[ears.language], true);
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
  round++; live = false; setHeld(false); carried = ''; aside = null; forgetEarly(); clearTimeout(waiting);
  clearTimeout(quiet);
  if (ears?.close) ears.close(); else ears?.cancel?.();
  if (state === 'listening' || state === 'idle') { setState('idle'); atRest(); caption('I’m here when you want me.'); }
  else setState(state);
  status(why); drawCall();
}

async function finishListening() {
  if (state !== 'listening') return;
  clearTimeout(quiet);
  const me = ++round;
  let said, trouble, echo = false;
  if (ears.words) {
    gap = {heard: performance.now() - (ears.quiet ?? 0)};
    const heard = ears.words();   // takes the recording before he goes on guard
    setState('thinking'); setMood('thinking');
    said = await heard.catch(e => { trouble = e?.code ?? 'unavailable'; return ''; });
    // You carried on after a pause, so this is only the first half.
    if (me !== round || state !== 'thinking') { if (live && state === 'listening') carried = (carried + ' ' + said).trim(); return; }
    if (trouble === 'locked') return location.reload();
    if (isEcho(said)) { said = ''; echo = true; ears.wary = Math.min(4, ears.wary*1.6); }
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
  if (!echo && (ears.laughed && !said || ONLY_LAUGH.test(said))) { aside = null; if (live) return laughed(); }
  said = (carried + ' ' + said).trim(); carried = '';
  if (said) { misses = 0; lastWords = gap.sent = performance.now(); return send(said, {aloud: true}); }
  if (trouble) {
    if (trouble === 'no_ears' || ++misses > 2) return mute('I’m having trouble hearing. Press Talk to try again, or type.');
    caption('Sorry, I missed that. Say it again?'); setMood('concern'); settle(); return sign('missed');
  }
  if (carryOn()) return;
  // You did say something, but no words came through: he says so. Less than that is a cough or a door.
  const missed = live && ears.words && !echo && ears.spokeMs > 800;
  if (live) { if (missed) setMood('curious'); else atRest(); caption(missed ? 'I didn’t catch that. Say it again?' : 'I’m listening.'); settle(); if (missed) sign('missed'); return; }
  caption('I didn’t catch anything. Try again?'); status(''); setMood('curious'); settle();
}

// Whether the microphone picked up Chief himself rather than you. Hearing is never exact, so words that are nearly
// the same count too. If you began while he talked, or just after, a single word can be his: the last ones he said.
function isEcho(said) {
  const plain = t => t.toLowerCase().replace(/\[[^\]]*\]/g, ' ').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/چ/g, 'ج').replace(/گ/g, 'ق').match(/[\p{L}\p{N}]+/gu) ?? [];
  const now = performance.now(), lines = utterances.filter(u => now - u.at < 30000).map(u => u.text), theirs = plain(said);
  const mine = [...new Set(plain([history.findLast(m => m.role === 'assistant')?.content ?? '', ...lines].join(' ')))];
  const pairs = w => { const p = []; for (let i = 0; i < w.length - 1; i++) p.push(w.slice(i, i + 2)); return p; };
  const near = (a, b) => { if (a === b) return true; const x = pairs(a), y = pairs(b); return a.length > 3 && b.length > 3 && 2*x.filter(p => y.includes(p)).length/(x.length + y.length) >= .6; };
  const share = theirs.filter(w => mine.some(m => near(w, m))).length/theirs.length;
  // As loud and close as you are, it is his only if it is his to the word.
  const yours = ears?.sureOf?.(ears.last);
  if (theirs.length >= 3) return share > (yours ? .95 : .75);
  if (!theirs.length || yours || !ears?.over) return false;
  const end = plain(lines.at(-1) ?? '').slice(-3); return theirs.every(w => end.includes(w));
}

// After a few minutes without a word he stops listening, so a forgotten tab costs nothing.
const PATIENCE = 4*60000;
function stillThere() {
  if (held || performance.now() - lastWords < PATIENCE) return true;
  mute('It’s been quiet, so I turned the microphone off. Press Talk to start again.');
  return false;
}
setInterval(() => { if (live && state === 'listening' && !ears.talking) stillThere(); }, 5000);

// When you go quiet he starts something himself, once in five minutes at most, then keeps you
// company quietly. With a TV on you are busy, so he doesn't.
let quietSince = 0, nudges = 0, nudgedAt = -Infinity;
setInterval(() => {
  if (nudges || ears?.crowded || !live || held || seer?.noticer.away != null || carried || !$('fix').hidden || !net.up || state !== 'listening' || ears.talking || (finals + partial).trim() || $('message').value || !history.length || performance.now() - quietSince < 40000 || performance.now() - nudgedAt < 5*60000) return;
  nudges++; nudgedAt = performance.now();
  services.then(({where}) => { if (where === 'own' && live && state === 'listening' && !ears.talking) send('', {nudge: true}); });
}, 1000);

// The microphone never stays on behind another tab. It comes back when you do.
let hidden = false, seeing = false;
// A page left open for days would go on showing an old Chief. So when nothing is going on it looks whether there is a
// newer one, and opens that instead: on coming back to it, and once a minute.
async function renew() {
  const busyNow = () => document.hidden || live || phone?.on || phone?.ringing || state !== 'idle' || !$('panel').hidden || $('message').value || $('code').value;
  if (busyNow()) return;
  try {
    const r = await fetch(new URL('./version.js', import.meta.url), {cache: 'no-store'}), now = r.ok && (await r.text()).match(/VERSION = '([^']+)'/)?.[1];
    if (!now || now === VERSION || sessionStorage['chief.renewed'] === now || busyNow()) return;
    sessionStorage['chief.renewed'] = now; location.reload();
  } catch { /* no internet: later, then */ }
}
document.addEventListener('visibilitychange', renew); addEventListener('pageshow', e => { if (e.persisted) renew(); }); setInterval(renew, 60000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && phone?.ringing) phone.decline();
  if (document.hidden && live) { hidden = true; seeing = phone?.on && !!eyes?.stream; mute('Microphone off while you’re away.'); }
  else if (!document.hidden && hidden) {
    hidden = false;
    if (phone?.on && seeing) eyes.open().catch(() => {});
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
$('stage').onclick = () => { if (!phone?.on && ears?.handsFree && !live && $('gate').hidden) converse(); };
$('form').onsubmit = e => {
  e.preventDefault();
  const text = $('message').value;
  if (!text.trim()) return;
  if (state === 'listening') { round++; clearTimeout(quiet); if (ears.cancel) ears.cancel(); else if (!ears.words) ears.stop().catch(() => {}); setState('idle'); }
  $('message').value = ''; store.set('draft', ''); carried = '';
  send(text);
};
$('message').value = store.get('draft', '');
$('message').oninput = e => { store.set('draft', e.target.value); ears?.typing?.(); };
addEventListener('pointermove', e => {
  const r = $('stage').getBoundingClientRect();
  face.look((e.clientX - r.left - r.width/2) / (r.width/2), (e.clientY - r.top - r.height*.45) / (r.height/2));
});

function setMuted(m) {
  voice.muted = m; store.set('muted', m); room.mute(m); hushAll(m);
  $('sound').textContent = t(m ? 'Sound off' : 'Sound on');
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
  if (!phone?.on) (open ? $('close-panel') : $('open-panel')).focus();
}
$('open-panel').onclick = () => openPanel($('panel').hidden);
$('close-panel').onclick = () => openPanel(false);
addEventListener('keydown', e => {
  if (e.key === 'Escape' && phone?.ringing) return phone.decline();
  if (e.key === 'Escape' && !$('fix').hidden) return closeFix();
  if (e.key !== 'Escape' || $('panel').hidden) return;
  e.preventDefault(); openPanel(false);
});

$('menu-settings').addEventListener('toggle', e => { if (e.target.open) steps.did('home'); });
$('menu-log').addEventListener('toggle', () => { $('log').scrollTop = $('log').scrollHeight; });
function drawLog() {
  $('log').replaceChildren(...history.map(({role, content}) => {
    const li = document.createElement('li'), who = document.createElement('b'), said = document.createElement('span');
    who.textContent = t(role === 'user' ? 'You' : 'Chief');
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
  interrupt(); history = []; keepTalk(); drawLog(); settle();
  drawHeard(''); closeFix(); caption('Clean slate. What’s on your mind?');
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
    voice.name = name; store.set('voice', name); if (live) prepareQuips();
    chips($('voices'), names, pick, name, VOICE_NAMES);
    if (say) { interrupt(); round++; if (live && !ears.words) ears.cancel(); speakLine({text: SOUNDS_LIKE[ears?.language ?? 'en-US'], mood: 'soft'}); }
  };
  const saved = store.get('voice', names[0]);
  pick(names.includes(saved) ? saved : names[0], false);
}
let hearIn = () => {};
function drawLanguages() {
  const pick = name => {
    ears.language = name;
    chips($('languages'), WHO.ears ?? Object.keys(EARS), choose, name, EARS);
  };
  hearIn = name => {
    store.set('hears', name);
    // Replaced, not changed, since the live line was opened with the old list.
    if (!ears.known?.includes(name)) store.set('known', ears.known = [...ears.known ?? [], name]);
    pick(name); prepareQuips();
  };
  const choose = name => { hearIn(name); if (live && state === 'listening') startListening(); };
  $('language-title').hidden = false;
  ears.known = [...new Set([...store.get('known') ?? [], store.get('hears')])].filter(l => EARS[l]);
  // Arabic unless they choose otherwise, whatever language their browser is in.
  pick(EARS[store.get('hears')] ? store.get('hears') : 'ar-KW');
}
chips($('moods'), Object.keys(EXPRESSIONS).filter(k => k !== 'rest'), name => { setMood(name); calmDown = setTimeout(() => { if (state === 'idle') rest(); }, 4000); });

// His diwaniya, in the light of the hour where you are. The sun sets earlier in winter.
function hour() {
  const now = new Date(), h = now.getHours() + now.getMinutes()/60, day = (now - new Date(now.getFullYear(), 0, 1))/864e5;
  const season = -Math.cos((day + 10)/365*2*Math.PI), rise = 5.7 - .8*season, set = 17.7 + .9*season;
  return h < rise || h > set + .4 ? 'night' : h > set - 1.5 ? 'sunset' : h < rise + 4 ? 'morning' : 'day';
}
const seat = () => { const h = hour(); face.sit(spot === 'diwaniya' ? h : `${spot}-${h === 'morning' ? 'day' : h}`); };
// Where he is. Left to himself he is mostly in the diwaniya, and now and then a call finds him somewhere else.
const WHERE = {his: t('Wherever he likes'), diwaniya: t('Diwaniya'), car: t('Parked car'), cafe: t('Café'), balcony: t('Balcony')};
const goTo = name => { spot = name; store.set('spot', {name, at: Date.now()}); seat(); };
const choosePlace = name => { store.set('where', name); chips($('places'), Object.keys(WHERE), choosePlace, name, WHERE); if (name === 'his') seat(); else goTo(name); };
function moveOn() {
  if (store.get('where', 'his') !== 'his') return;
  const {name, at} = store.get('spot', {name: 'diwaniya', at: 0}); if (Date.now() - at < 20*60000) return;
  const others = Object.keys(PLACES).filter(p => p !== 'diwaniya' && p !== name && p !== store.get('spot-last'));
  if (name !== 'diwaniya') store.set('spot-last', name);
  goTo(Math.random() < .45 ? 'diwaniya' : others[Math.random()*others.length | 0]);
}
{ const {name, at} = store.get('spot', {}); if (Object.hasOwn(PLACES, name) && Date.now() - at < 60*60000) spot = name; }
choosePlace(Object.hasOwn(WHERE, store.get('where')) ? store.get('where') : 'his');
setInterval(seat, 60000);

chips($('page-languages'), Object.keys(LANGUAGES), name => { store.set('page', name); location.reload(); }, language, LANGUAGES);
// His eyes. Never on by themselves, and never on behind another tab.
services.then(s => {
  if (!(eyes = s.eyes ?? null)) return;
  const draw = () => { $('sight').hidden = !eyes.stream; $('eyes-switch').textContent = t(eyes.stream ? 'Turn the camera off' : 'Turn the camera on'); };
  $('sight').prepend(eyes.frame); $('eyes').hidden = false; draw();
  eyes.onopen = () => { draw(); drawCall(); seer?.stop(); seer = watch(eyes, NOTICES); };
  eyes.onstop = () => { draw(); drawCall(); seer?.stop(); seer = null; face.see(null); };
  $('sight-stop').onclick = () => eyes.close();
  $('eyes-switch').onclick = async () => {
    if (eyes.stream) return eyes.close();
    try { await busy($('eyes-switch'), eyes.open()); openPanel(false); } catch (e) { status(e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it for this page from the address bar, then try again.' : 'I couldn’t reach the camera.'); }
    draw();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) eyes.close(); });
});

// What he notices without a word from you, all worked out on this device. A smile gets a smile at once. For a
// wave, or when you come back, he says something short, if it isn't in the middle of your talk or his.
// Goes through them all, in any order, before one comes again.
const bags = new Map();
function fresh(lines) {
  let bag = bags.get(lines) ?? bags.set(lines, {left: []}).get(lines);
  if (!bag.left.length) { bag.left = lines.map(l => [Math.random(), l]).sort().map(([, l]) => l); if (lines.length > 1 && bag.left.at(-1) === bag.last) bag.left.unshift(bag.left.pop()); }
  return bag.last = bag.left.pop();
}
let seer = null, wondered = -Infinity;
const free = () => live && !held && state === 'listening' && !ears.talking && !carried && !(finals + partial).trim() && $('fix').hidden && net.up;
// Said unasked, and nobody answered: he doesn't add another. Coming back is something you did, so that is answered.
function remark(kind, mood, seen) {
  const unasked = kind === 'left' || kind === 'hold';
  if (!free() || unasked && (nudges || ears.crowded)) return false;
  if (unasked) nudges++;
  const text = fresh(WHO.remarks[kind][ears.language]);
  round++; if (!ears.words) ears.cancel();
  remember('user', seen); remember('assistant', `[${mood}] ${text}`);
  speakLine({text, mood});
  return true;
}
const NOTICES = {
  at({x, y}) { face.see((.5 - x)*2.4, (y - .42)*2.2); },       // the camera sees you the other way round
  smile() { if (state === 'listening' || state === 'idle') { feltAt = performance.now(); setMood('smile'); setTimeout(() => { if (state === 'idle' || state === 'listening' && !ears?.talking) rest(); }, 3200); } },
  thumb() { if (state !== 'speaking') { feltAt = performance.now(); setMood('smile'); face.gesture('nod'); } },
  // His face laughs with yours at once. His voice follows if there was a sound to it: see laughed().
  laugh() { if (state === 'listening' || state === 'idle') { feltAt = performance.now(); setMood('laugh'); face.chuckle(900); setTimeout(() => { if (performance.now() - laughedAt > 2500 && (state === 'idle' || state === 'listening' && !ears?.talking)) { setMood('smile'); settleFace(); } }, 1500); } },
  wave() { if (!remark('wave', 'smile', '(They wave at you.)') && state !== 'speaking') setMood('smile'); },
  left() {
    face.see(null); if (state === 'listening' || state === 'idle') setMood('curious');
    // He wonders aloud now and then, not every time you reach for something.
    if (performance.now() - wondered > 4*60000 && remark('left', 'curious', '(They have gone out of the picture.)')) wondered = performance.now();
  },
  back(ms) { lastWords = performance.now(); if (ms < 9000 || !remark('back', 'smile', `(They come back after ${ms < 90000 ? `${Math.round(ms/1000)} seconds` : `${Math.round(ms/60000)} minutes`}.)`)) if (state === 'listening' || state === 'idle') { setMood('smile'); settleFace(); } },
};
const settleFace = () => setTimeout(() => { if (state === 'idle' || state === 'listening') rest(); }, 2500);

// Life goes on where he is. Now and then a sound makes him look, or he has a sip out of the picture, or he
// asks you to hold on for a second. Small on purpose, and never while you talk.
let lately = 0, stepped = false;
setInterval(() => {
  const now = performance.now(), still = now - quietSince;
  if (!phone?.on || !phone.minutes || document.hidden || state !== 'listening' || !free() || still < 2500 || now - lately < 38000) return;
  if (Math.random() > .12) return;
  lately = now;
  if (!stepped && phone.minutes > 2.5 && still > 5000 && Math.random() < .5) { stepped = true; return stepAway(); }
  const all = HAPPENS[spot]; happen(all[Math.random()*all.length | 0]);
}, 1000);
const hush = ms => ears?.canCutIn !== false && (ears?.quip?.(ms), true);     // the microphone lets it pass; where it can't, no sound
function happen(what) {
  if (what === 'sip') { phone.dip(1900); face.look(.8, 1, 1700); if (hush(2600)) room.make('cup', 2.1); setTimeout(() => { if (state === 'listening' && !ears.talking) { atRest(); face.blink(); } }, 2300); }
  else { if (hush(what === 'car' ? 5000 : 600)) room.make(what); setTimeout(() => { if (state === 'listening') face.look(Math.random() < .5 ? -1 : 1, -.2, 1000 + Math.random()*500); }, what === 'car' ? 1500 : 350); }
}
function stepAway() {
  if (!remark('hold', 'soft', '(Something on your side needs you for a second.)')) return;
  const back = setInterval(() => {
    if (!phone.on || !live) return clearInterval(back);
    if (state !== 'listening') return;
    clearInterval(back); face.look(-1, .1, 2200); phone.dip(2200);
    setTimeout(() => { if (free()) remark('again', 'smile', '(You are back with them.)'); }, 2600);
  }, 150);
}

// The video call.
// The last calls: who rang, and how it went.
let calls = store.get('calls', []), called = 'you', owes = store.get('owes', 0);
function logCall(from, how, long = '', at = Date.now()) { calls = [...calls, {at, from, how, long}].sort((a, b) => a.at - b.at).slice(-30); store.set('calls', calls); drawCalls(); everywhere?.changed(); }
const WENT = {you: {answered: 'You rang', busy: 'You rang, he was busy', cancelled: 'You rang and hung up'}, him: {answered: 'He rang', missed: 'You missed his call', declined: 'You declined his call'}};
function drawCalls() {
  $('recent').hidden = !calls.length;
  const day = new Intl.DateTimeFormat(language, {weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'});
  $('recent-calls').replaceChildren(...calls.slice(-12).reverse().map(({at, from, how, long}) => {
    const li = document.createElement('li'), what = document.createElement('b'), when = document.createElement('span');
    what.textContent = t(WENT[from]?.[how] ?? 'Video call'); when.textContent = [day.format(at), long].filter(Boolean).join(', ');
    if (how === 'missed') li.dataset.missed = '';
    li.append(what, when); return li;
  }));
}
drawCalls();
// His calls you let ring since you last talked.
const ignored = () => { let n = 0; for (const c of [...calls].reverse()) { if (c.how === 'answered') break; if (c.from === 'him') n++; } return n; };
const BUSY = WHO.busy ?? {
  'ar-KW': ['مشغول شوي، دقايق وأدق عليك.', 'السموحة، ما أقدر أرد الحين. أدق عليك بعد شوي.', 'قاعد أصلي، توني أخلص وأكلمك.', 'عندي ناس، شوي وأدق.'],
  'en-US': ['Can’t talk right now. I’ll ring you in a minute.', 'Tied up, sorry. Calling you back shortly.', 'Give me a minute and I’ll ring you.'],
  'ru-RU': ['Сейчас не могу, перезвоню через минуту.', 'Занят немного, скоро наберу.'], 'fr-FR': ['Je peux pas là, je te rappelle tout de suite.', 'Deux minutes et je te rappelle.'],
  'ka-GE': ['ახლა ვერ ვლაპარაკობ, მალე დაგირეკავ.', 'ერთ წუთში გადმოგირეკავ.'],
};
// He keeps his word, unless you are in the middle of something. Much later it would only be odd.
setInterval(() => {
  if (!owes || !phone || Date.now() < owes || document.hidden || live || phone.on || phone.ringing || state !== 'idle' || !$('panel').hidden || $('message').value) return;
  const late = Date.now() - owes > 40*60000; owes = 0; store.set('owes', 0); if (!late) phone.ring('back');
}, 1000);
let held = false;                // on mute in a call: he goes on, but hears nothing
function setHeld(on) { held = on; ears?.hold?.(on); }
const drawCall = () => phone?.draw({muted: !live || held, seeing: !!eyes?.stream});
services.then(async s => {
  if (s.where !== 'own' || !await s.ears || !ears) return;
  const openEyes = () => eyes.open().catch(e => { status(e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it for this page from the address bar, then try again.' : 'I couldn’t reach the camera.'); });
  let made = null, start;
  // What he is like when the call starts. Someone you ring has no story ready for you.
  const begin = how => { start = WHO.opening(store.get('opening'), new Date().getHours()); if (how === 'dialled' && start === 'eager') start = 'plain'; store.set('opening', start); moveOn(); liveOn(); };
  // Hangs up on a call that never was, with everything off.
  const drop = () => { made?.control.abort(); made = null; ears.close?.(); setHeld(false); eyes?.close(); };
  phone = telephone({face,
    seen: () => !!eyes?.stream,
    dialled(camera) {
      openPanel(false); closeFix(); interrupt(); if (live) mute(); setState('idle'); promise = ''; begin('dialled');
      const mine = calls.filter(c => c.from === 'you'), busy = mine.length > 3 && mine.slice(-3).every(c => c.how !== 'busy') && Math.random() < .15;
      if (camera && eyes) openEyes().then(drawCall);
      const ready = (ears.open?.() ?? Promise.resolve()).then(() => { ears.hold?.(true); prepareQuips(); }, e => { status(e?.code === 'not_granted' ? micOff(e.bySystem) : 'I couldn’t reach the microphone. Press Talk to try again, or type.'); throw e; });
      // He thinks of his hello while it rings, so it is there when he picks up.
      if (!busy) made = prepare(history, {phone: 'dialled', opening: start, sight: undefined, tone: undefined, lately: openedWith(), missed: ignored()});
      drawCall(); return {ready, busy};
    },
    over(how) {
      drop();
      if (how === 'busy') {
        const line = fresh(BUSY[ears.language]); owes = Date.now() + 25000 + Math.random()*30000; store.set('owes', owes);
        remember('user', '(They rang you on video, and you couldn’t pick up.)'); remember('assistant', '[soft] ' + line); caption(line);
      }
      // A call from him that you didn't take is something he may bring up.
      logCall(['busy', 'cancelled'].includes(how) ? 'you' : 'him', how);
    },
    answered(camera, how) {
      openPanel(false); closeFix(); phone.captions(voice.muted); steps.did('call'); called = how === 'dialled' ? 'you' : 'him'; owes = 0; store.set('owes', 0);
      const words = made; made = null; passes = 0; nudges = 0; mayGo();
      if (how === 'dialled') setHeld(false); else { if (live) mute(); if (how !== 'date') promise = ''; begin(how); }
      const picked = Promise.all([camera && eyes && openEyes(), new Promise(r => setTimeout(r, how === 'dialled' ? 600 : 900))]).then(() => { if (start === 'laughing' && phone.on) { setMood('laugh'); face.chuckle(1100); } });
      room.start(spot); s.tts?.call?.(true); lately = performance.now(); stepped = false;
      converse({picked, how, start, made: words}); drawCall();
    },
    ended(long) { logCall(called, 'answered', long); room.stop(); s.tts?.call?.(false); interrupt(); mute(long ? t('Call ended, {0}.', long) : 'Call ended.'); eyes?.close(); caption('I’m here when you want me.'); },
    mic() {
      if (!live) return converse();
      if (!ears.hold) return mute();
      setHeld(!held); if (!held) { lastWords = quietSince = performance.now(); if (state === 'listening') startListening(); }
      drawCall(); sign();
    },
    camera() { if (!eyes) return; store.set('call-camera', !eyes.stream); if (eyes.stream) eyes.close(); else openEyes(); },
  });
  window.chiefCall = phone;
  $('ring-me').hidden = false; $('call-camera').hidden = !eyes;
  // Coming back to a message he sent you, you find him ringing.
  if (await caughtUp && !live && $('gate').hidden && !dates?.list.some(d => d.at <= Date.now())) phone.ring();
});

// One memory on every device, once you turn it on.
const mine = () => ({...(life && {life}), notes, talk: history, talkAt: store.get('talk-at', store.get('last', 0)), own: {words: $('my-words').value, fixes: $('my-fixes').value, at: store.get('own-at', $('my-words').value || $('my-fixes').value ? 1 : 0)}, calls: store.get('calls', []), last: store.get('last', 0)});
const joined = services.then(({memory}) => {
  if (!memory) return;
  everywhere = shared({store, send: memory, mine, take(theirs) {
    notes = theirs.notes; store.set('notes', notes); drawNotes();
    // While you are talking, this device has the latest.
    if (theirs.talkAt > mine().talkAt && !job && !live) { history = theirs.talk; store.set('history', history); store.set('talk-at', theirs.talkAt); drawLog(); }
    if (theirs.own?.at > mine().own.at) { for (const [id, text] of [['my-words', theirs.own.words], ['my-fixes', theirs.own.fixes]]) { $(id).value = text; store.set(id, text); } store.set('own-at', theirs.own.at); tune(); }
    if (theirs.life?.made > (life?.made ?? 0)) { life = theirs.life; store.set('life', life); }
    calls = theirs.calls; store.set('calls', calls); drawCalls(); store.set('last', Math.max(store.get('last', 0), theirs.last)); if (minutesSince() < away) away = minutesSince();
    keepForCalls();
  }});
  return everywhere.sync();
}).catch(e => console.error(e));

// Messages from him, once you allow them.
let calling = null, writes = store.get('messages', true);
let drawMessages = () => {};
const keepForCalls = () => calling?.keep({notes: notes.map(n => n.text), messages: history.slice(-6), hears: ears?.language}).catch(() => {});
// What he wrote while you were away becomes part of the talk.
const caughtUp = services.then(({calls}) => calls?.said()).then(said => {
  if (!said || said.at < store.get('last', 0)) return;
  history.push({role: 'assistant', content: '[smile] ' + said.text}); keepTalk(); drawLog();
  return true;
}).catch(() => {});
services.then(async ({calls}) => {
  if ((await services).where === 'own') {
    dates = rings({store, keep: list => { if (calling) calls.set({messages: writes, dates: list}).then(drawMessages).catch(e => console.error(e)); },
      async reach(ask) {
        if (!calls) return false;
        if (ask && !calling) { await calls.set({messages: writes = false, dates: [{at: Date.now() + 3600e3}]}); store.set('messages', false); calling = calls; keepForCalls(); drawMessages(); }
        return calls.on();
      },
      ring(d) {
        if (!phone || !$('gate').hidden || phone.ringing) return false;
        if (phone.on) return true;           // you are talking already
        openPanel(false); closeFix(); interrupt(); if (live) mute(); setState('idle');
        promise = d.why; phone.ring('date'); calls?.seen?.();
      },
      missed(at) { logCall('him', 'missed', '', at); }, able: !!calls});
    $('dates').hidden = false; $('dates-how').textContent = t(calls ? 'The first time, your browser asks whether he may send notifications. Say yes, so he can ring when this page is closed.' : /iphone|ipad/i.test(navigator.userAgent) ? 'Here he can ring only while this page is open. To have him ring any time, add Chief to your Home Screen first (Share, then Add to Home Screen) and set the time there.' : 'This browser can ring only while this page is open.');
    $('dates-on').onclick = async () => { try { await busy($('dates-on'), dates.look(true)); } catch (e) { console.error(e); $('date-status').textContent = t('Notifications are blocked, so he can only ring while this page is open. Allow them for this page, then try again.'); } };
    dates.look(); setInterval(() => dates.tick(), 1000);
  }
  if (!calls) return;
  const say = text => { $('calls-status').textContent = t(text); };
  const draw = async () => { const there = await calls.on(), on = there && writes; calling = there ? calls : null; $('calls-switch').textContent = t(on ? 'Turn his messages off' : 'Turn his messages on'); $('calls-now').hidden = !on; keepForCalls(); return on; };
  $('calls').hidden = false; drawMessages = draw;
  if (await draw()) calls.tell('seen').catch(() => {});
  $('calls-switch').onclick = async () => {
    $('calls-switch').disabled = true; say('');
    const on = calling && writes;
    try { writes = !on; await busy($('calls-switch'), calls.set({messages: writes, dates: dates.list}), say, 'Setting it up…'); store.set('messages', writes); if (!on) { say('Done. He’ll write to you tomorrow, if you don’t come back before then.'); } }
    catch (e) { writes = !!on; console.error(e); say(e?.code === 'not_granted' || e?.name === 'NotAllowedError' ? 'Notifications are blocked. Allow them for this page from the address bar, then try again.' : 'This browser can’t receive his messages. On iPhone, add Chief to your Home Screen first.'); }
    await draw(); $('calls-switch').disabled = false;
  };
  $('calls-now').onclick = async () => { await keepForCalls(); say('It should arrive in a few seconds.'); const {ok} = await calls.tell('now').catch(() => ({})); if (!ok) say('That didn’t go through. Turn his messages off and on again.'); };
});

// Browsers that can install the page say so; others need their own menu.
let installer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; $('install').hidden = false; $('install-how').hidden = true; });
$('install').onclick = () => { installer?.prompt(); installer = null; $('install').hidden = true; };
if (matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) $('install-title').hidden = $('install-how').hidden = true;

setState('idle'); rest();

// The short note above the talk button, and something to say in the message box.
whenTicking(ms => ears?.quip?.(ms));
$('message').placeholder = tip();
const steps = card({store, known: history.length > 0 || notes.length > 0});
