// The small things every screen shares: a soft sound for each press, signs while something loads, and the one
// short note above the talk button, which is a first-steps list, or what is new. See docs/specs.md.
import {t} from './i18n.js';
import {sounds, quiet} from './line.js';

const $ = id => document.getElementById(id);

// A press is felt at once: a light tick for most buttons, and two rising notes for the ones that set something
// going. Phones that let a page vibrate do so too, by the phone's own settings. iPhones don't let a page.
const WEIGHTY = '#send,#enter,#mic,#ring-me,#ring-answer,#ring-voice,#fix-send,#clear,#forget-all,#eyes-switch,#calls-switch,#date-set,#dates-on,#install';
let heardBy = () => {};
export const whenTicking = f => { heardBy = f; };     // so the open microphone lets it pass
export function feel(weighty = false) {
  navigator.vibrate?.(weighty ? [14, 40, 22] : 8);
  if (quiet()) return;
  const ctx = sounds(), play = () => {
    for (const [at, hz, much] of weighty ? [[0, 620, .045], [.07, 930, .045]] : [[0, 1150, .022]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), from = ctx.currentTime + at;
      o.frequency.value = hz; g.gain.setValueAtTime(0, from); g.gain.linearRampToValueAtTime(much, from + .004); g.gain.exponentialRampToValueAtTime(.00002, from + (weighty ? .11 : .045));
      o.connect(g).connect(ctx.destination); o.start(from); o.stop(from + .12);
    }
  };
  heardBy(250);
  if (ctx.state === 'running') play(); else ctx.resume().then(play, () => {});
}
// The call's own hang-up has its sound already.
addEventListener('click', e => { const b = e.target.closest?.('button,summary'); if (b && !b.matches('#call-end,#ring-decline') && e.isTrusted) feel(b.matches(WEIGHTY)); }, true);
addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('form input') && e.target.value.trim()) feel(true); }, true);

// Shows that a button is working on it once that takes longer than a blink, and says what it is doing after two seconds.
export async function busy(button, work, say, step) {
  const sign = setTimeout(() => button.setAttribute('aria-busy', true), 300), words = say && setTimeout(() => say(step), 2000);
  try { return await work; } finally { clearTimeout(sign); clearTimeout(words); button.removeAttribute('aria-busy'); }
}

// First steps, for someone new. Each ticks itself off when it is done.
const STEPS = {talk: 'Press Talk and say hello', name: 'Tell him your name', call: 'Try a video call', home: 'Put him on your Home Screen: Menu, Settings'};
// One line on the latest change, for someone who has been here before. A new id shows it again.
export const NEWS = {id: '2026-12-28i', text: 'New: he reacts the moment you stop talking, blinks more like a person, and shifts in his seat on a call.'};
export function card({store, known}) {
  const home = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
  let done = store.get('steps', known ? null : []);        // null once it is over
  const me = {
    draw() {
      const list = $('steps'), left = done && Object.keys(STEPS).filter(k => !done.includes(k));
      const news = !left?.length && known && store.get('news') !== NEWS.id;
      $('card').hidden = !left?.length && !news; list.hidden = !left?.length;
      $('card-text').textContent = left?.length ? t('Getting started, {0} of {1}', done.length + 1, Object.keys(STEPS).length) : news ? t(NEWS.text) : '';
      list.replaceChildren(...left?.length ? Object.entries(STEPS).map(([k, text]) => { const li = document.createElement('li'); li.textContent = t(text); if (done.includes(k)) li.dataset.done = ''; else if (k === left[0]) li.setAttribute('aria-current', 'step'); return li; }) : []);
    },
    did(step) {
      if (!done || done.includes(step)) return;
      done = [...done, step]; if (done.length === Object.keys(STEPS).length) { done = null; store.set('news', NEWS.id); }
      store.set('steps', done); me.draw();
    },
  };
  $('card-close').onclick = () => { store.set('news', NEWS.id); done = null; store.set('steps', null); me.draw(); };
  if (home) me.did('home');
  me.draw();
  // Opening a part of the menu brings its top into view.
  for (const d of document.querySelectorAll('#panel > details')) d.addEventListener('toggle', () => { if (d.open) d.scrollIntoView({block: 'start'}); });
  return me;
}

// Something to say to him, in the message box. It changes with the day, and with the time of year.
const TIPS = ['Ask for a long story', 'Ask him to be funny', 'Ask what’s for lunch', 'Ask him to speak French', 'Tell him about your day', 'Ask tomorrow’s weather', 'Ask him to keep it short'];
export function tip(now = new Date()) {
  const month = now.getMonth() + 1, day = now.getDate(), moon = Number(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {month: 'numeric'}).format(now));
  const season = moon === 9 ? 'Ask what he had for futoor' : month === 2 && (day === 25 || day === 26) ? 'Wish him a happy National Day' : now.getDay() === 5 ? 'Ask about his Friday' : month === 12 || month === 1 ? 'Ask about camping season' : month > 5 && month < 9 ? 'Complain about the heat' : null;
  // Every other day it is about the season, if there is something to say.
  const n = Math.floor(now/864e5);
  return t(season && (n % 2 || moon === 9 || month === 2) ? season : TIPS[n % TIPS.length]);
}
