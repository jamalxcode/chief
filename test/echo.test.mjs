// A call on an iPhone with the loudspeaker on, where his own voice comes back into the microphone. He must not
// answer himself, must not go quiet for good because of it, and must hear you when you do speak.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {withEleven, install, talks} from './fakes.mjs';
const seen = install(); seen.ears = true;
const {default: chief} = await import('../server/index.js');
const types = {html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', webp: 'image/webp', png: 'image/png', wasm: 'application/wasm'};
let stuck = null;       // a part of the server that takes a question and never answers
const http = createServer(async (q, r) => {
  if (q.url.startsWith('/api/')) {
    if (stuck && q.url.startsWith(stuck)) return;
    const c = []; for await (const x of q) c.push(x);
    const a = await chief.fetch(new Request('http://localhost' + q.url, {method: q.method, headers: q.headers, body: c.length ? Buffer.concat(c) : undefined}), withEleven);
    r.writeHead(a.status, Object.fromEntries(a.headers)); for await (const x of a.body) r.write(x); return r.end();
  }
  const path = q.url === '/' ? 'index.html' : q.url.slice(1);
  try { const b = await readFile(new URL('../public/' + path, import.meta.url)); r.setHeader('content-type', types[path.split('.').pop()] ?? 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const url = `http://localhost:${http.address().port}/`;
const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']});

const pretend = () => {
  if (WATCH) addEventListener('DOMContentLoaded', () => { let was = ''; const t0 = performance.now(); setInterval(() => { const h = JSON.parse(localStorage['chief.history'] ?? '[]'), l = h.at(-1), now = document.body.dataset.state + ' | ' + h.length + ' ' + (l?.role[0] ?? '') + ' ' + (l?.content.slice(0, 30) ?? '') + ' | ' + heard.slice(-1); if (now !== was) console.log(((performance.now() - t0)/1000).toFixed(1), was = now); }, 30); });
  // How much of him comes back, and how late.
  window.leak = {much: 0, late: .35}; window.heard = []; window.said = [];
  let yours = null;
  window.WebSocket = class {
    constructor() { this.from = 0; setTimeout(() => { this.readyState = 1; this.tell({message_type: 'session_started'}); }, 30); }
    tell(m) { this.onmessage?.({data: JSON.stringify(m)}); }
    send(s) {
      const now = performance.now(), {commit, message_type: kind} = JSON.parse(s); if (kind !== 'input_audio_chunk') return;
      this.from ||= now - 350;
      if (!commit) return;
      // What was in that sound: your words, or the ones of his that were coming back just then.
      const mine = [tv.words(this.from, now), yours].filter(Boolean).join(' ');
      const words = mine || said.flatMap(({text, at, ms}) => { const w = text.split(' '), each = ms/w.length; return w.filter((_, i) => at + (i + .7)*each > this.from && at + i*each < now - 350); }).join(' ');
      yours = null; this.from = 0; heard.push(words); setTimeout(() => this.tell({message_type: 'committed_transcript', text: words}), 60);
    }
    close() { this.readyState = 3; this.onclose?.({}); }
  };
  let ctx, to, loud, set; const all = [], Real = AudioContext;
  window.AudioContext = class extends Real { constructor(...a) { super(...a); all.push(this); } };
  window.deaden = () => { for (const c of all) if (c !== ctx && c.mic && c.state !== 'closed') { c.resume = async () => {}; c.suspend(); } };
  const add = AudioWorklet.prototype.addModule; AudioWorklet.prototype.addModule = function (...a) { all.find(c => c.audioWorklet === this).mic = true; return add.apply(this, a); };
  // A TV in the room: a steady voice that never stops for breath.
  const NEWS = 'أعلنت الوزارة اليوم عن خطة جديدة لتطوير الطرق في المناطق السكنية وقال المتحدث إن العمل يبدأ الشهر القادم وفي الرياضة فاز الفريق بثلاثة أهداف مقابل هدف واحد أما الطقس فحار نهارا ومعتدل ليلا'.split(' ');
  const tv = {since: 0, words: (from, to) => tv.since ? NEWS.concat(NEWS, NEWS, NEWS, NEWS, NEWS).slice(Math.max(0, (from - tv.since)/400 | 0), Math.max(0, (to - tv.since)/400 | 0)).join(' ') : ''};
  window.setTv = level => { set.gain.value = level; tv.since = level ? performance.now() : 0; };
  navigator.mediaDevices.getUserMedia = async ({video}) => {
    if (video) return document.createElement('canvas').captureStream(5);
    ctx = new AudioContext(); to = ctx.createMediaStreamDestination(); loud = ctx.createGain(); loud.gain.value = .0005; const hum = ctx.createOscillator(); hum.connect(loud).connect(to); hum.start(); set = ctx.createGain(); set.gain.value = 0; hum.connect(set).connect(to); return window.line = to.stream;
  };
  window.talk = async (ms, words) => { yours = words; loud.gain.value = .3; await new Promise(r => setTimeout(r, ms)); loud.gain.value = .0005; };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const src = this.src;
    if (ctx && to && leak.much && src.startsWith('blob:')) fetch(src).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(b => {
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = leak.much; s.connect(g).connect(to); s.start(ctx.currentTime + leak.late);
      const one = {text: document.querySelector('#caption').textContent, at: performance.now() + leak.late*1000, ms: b.duration*1000}; said.push(one);
      setTimeout(() => { one.text = document.querySelector('#caption').textContent; }, 60);
      this.addEventListener('pause', () => { try { s.stop(ctx.currentTime + leak.late); } catch {} }, {once: true});
    }).catch(() => {});
    return play.call(this);
  };
};
const asked = () => talks(seen).length, REPLIES = ['[smile] هلا والله، توني كنت أفكر فيك. [curious] شنو سويت اليوم؟', '[amused] والله البحر اليوم كان عجيب. [soft] تعال نروح باچر.', '[laugh] لا تقول چذي، حرام عليك! [smile] زين، شلون الأهل؟'];
let turn = 0; const next = () => { seen.reply = REPLIES[turn++ % REPLIES.length]; };
const open = async () => {
  const p = await (await browser.newContext({viewport: {width: 382, height: 580}, isMobile: true, hasTouch: true, locale: 'en-US', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Mobile/15E148 Safari/604.1'})).newPage();
  if (process.env.LOG) p.on('console', m => console.log(m.text().slice(0, 300)));
  p.on('pageerror', e => { throw e; }); await p.addInitScript(`const WATCH = ${!!process.env.LOG}; (${pretend})()`); next();
  await p.goto(url); await p.fill('#code', withEleven.ACCESS_CODE); await p.press('#code', 'Enter');
  p.state = (s, timeout = 30000) => p.waitForFunction(s => document.body.dataset.state === s, s, {timeout});
  await p.state('listening'); await p.tap('#mic'); await p.state('idle');
  await p.evaluate(() => chiefCall.ring()); await p.tap('#ring-voice'); await p.state('speaking'); await p.state('listening');
  return p;
};
const lines = p => p.evaluate(() => JSON.parse(localStorage['chief.history']).map(m => `${m.role[0]}: ${m.content}`));
const part = process.argv[2], tests = {
  // His last words come back just after he stops, and he leaves them alone.
  async tail() {
    const p = await open(); await p.evaluate(() => { leak.much = .4; });
    const n = asked(); next(); await p.evaluate(() => talk(900, 'شلونك اليوم؟')); await p.state('speaking'); await p.waitForTimeout(16000);
    const all = await lines(p); console.log(all.slice(-8), await p.evaluate(() => heard)); assert.equal(asked(), n + 1, 'he answered himself');
    next(); await p.evaluate(() => talk(900, 'إنت تكلم منو؟')); await p.waitForFunction(() => /تكلم منو/.test(localStorage['chief.history']), null, {timeout: 9000}); await p.state('speaking', 9000); await p.close();
  },
  // His voice comes back so loud that it sounds like someone cutting in. He finishes what he was saying.
  async loud() {
    const p = await open(); await p.evaluate(() => { leak.much = 0; }); const n = asked();
    seen.reply = '[smile] قمت الصبح ورحت السوق المباركية أشتري خضرة ولقيت بوعلي هناك قاعد يشرب چاي. [amused] قال لي تعال اقعد معاي شوي وسولفنا لين الظهر. [soft] وبعدين رديت البيت.';
    await p.evaluate(() => talk(900, 'شنو سويت أمس؟')); await p.state('speaking'); await p.waitForTimeout(900);
    await p.evaluate(() => { leak.much = 1; leak.late = .1; }); await p.waitForFunction(() => /رديت البيت/.test(document.querySelector('#caption').textContent), null, {timeout: 20000}); await p.state('listening'); await p.waitForTimeout(3000);
    console.log((await lines(p)).slice(-4), await p.evaluate(() => heard)); assert.equal(asked(), n + 1);
    await p.evaluate(() => { leak.much = 0; }); next(); await p.evaluate(() => talk(900, 'زين وبعدين؟')); await p.state('speaking', 9000); await p.close();
  },
  // A long quiet call: he doesn't keep up a talk with himself.
  async quiet() {
    const p = await open(), n = asked(), was = (await lines(p)).length; next(); await p.waitForTimeout(150000);
    const all = await lines(p); console.log(all.slice(was)); assert.ok(all.length - was <= 1, 'more than one line unasked'); assert.ok(asked() - n <= 1); await p.close();
  },
  // Taken as said to someone else, on a call you see that, and a second try is always answered.
  async ignored() {
    const p = await open(); seen.reply = '[ignore]'; await p.evaluate(() => talk(900, 'منو تكلم؟')); await p.waitForTimeout(3500);
    console.log((await lines(p)).slice(-3), await p.evaluate(() => [document.body.dataset.state, document.querySelector('#call-note').textContent])); assert.match(await p.textContent('#call-note'), /say my name/); next(); await p.evaluate(() => talk(900, 'چيف، منو تكلم؟')); await p.state('speaking', 9000); await p.close();
  },
  // A TV talks without a gap while you ask him something. Your question wins, and the TV gets no answer.
  async tv() {
    const p = await open(), n = asked();
    seen.whose = text => /تكلم منو/.test(text) ? {who: 'asked', words: 'چيف إنت تكلم منو؟'} : {who: 'others', words: ''};
    seen.reply = body => { const last = JSON.stringify(body.messages.at(-1).content); return /تكلم منو|منو تكلم|بعدين/.test(last) ? '[amused] سمعت التلفزيون وعبالي إنت! [smile] السموحة، كمل.' : '[ignore]'; };
    await p.evaluate(() => setTv(.1)); await p.waitForTimeout(14000); assert.ok(asked() - n <= 1, `${asked() - n} answers to the TV`); assert.equal((await lines(p)).filter(l => /الوزارة|الرياضة/.test(l)).length, 0);
    for (const how of ['alone', 'with his own voice coming back']) {
      if (how !== 'alone') await p.evaluate(() => { leak.much = .4; });
      const from = Date.now(); await p.evaluate(() => talk(1200, 'چيف إنت تكلم منو؟')); await p.waitForFunction(k => JSON.parse(localStorage['chief.history']).filter(m => /سمعت التلفزيون/.test(m.content)).length >= k, how === 'alone' ? 1 : 2, {timeout: 12000});
      await p.waitForFunction(() => document.body.dataset.state === 'speaking'); console.log(how, 'answered in', Date.now() - from, 'ms'); await p.waitForTimeout(9000);
      const last = (await lines(p)).at(-1); assert.match(last, /كمل/); assert.doesNotMatch(last, /stopped/);
    }
    // Once he knows how you sound, the TV alone doesn't start anything.
    console.log((await lines(p)).slice(-6)); await p.close();
  },
  // Something never answers. The call gets going again by itself.
  async stuck() {
    const p = await open(); for (const what of ['/api/speak', '/api/chat']) {
      stuck = what; next(); await p.evaluate(() => talk(900, 'شلونك؟')); await p.state('thinking'); await p.state('listening', 60000); stuck = null; console.log(what, 'let go');
      next(); await p.evaluate(() => talk(900, 'تسمعني؟')); await p.state('speaking', 9000); await p.state('listening');
    }
    // The microphone goes dead.
    await p.evaluate(() => { window.old = line; deaden(); }); await p.waitForFunction(() => line !== old, null, {timeout: 12000}); next(); await p.waitForTimeout(600);
    await p.evaluate(() => talk(900, 'رجعت تسمعني؟')); await p.state('speaking', 9000); await p.close();
  },
};
try { for (const [name, run] of Object.entries(tests)) if (!part || part === name) { await run(); console.log(name, 'passed'); } } finally { await browser.close(); http.close(); http.closeAllConnections?.(); }
