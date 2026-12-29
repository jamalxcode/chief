// A video call with Noura on her own page: she rings and you answer, she hears you and hangs up when you do, and your
// camera stays off next time if you turned it off with her, whatever you chose with Chief.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {withEleven, install, talks} from './fakes.mjs';
const seen = install(); seen.ears = true;
const {default: chief} = await import('../server/index.js');
const types = {html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', webp: 'image/webp', png: 'image/png', wasm: 'application/wasm'};
let down = false;
const http = createServer(async (q, r) => {
  if (down) return q.socket.destroy();
  if (q.url.startsWith('/api/')) {
    const c = []; for await (const x of q) c.push(x);
    const a = await chief.fetch(new Request('http://localhost' + q.url, {method: q.method, headers: q.headers, body: c.length ? Buffer.concat(c) : undefined}), withEleven);
    r.writeHead(a.status, Object.fromEntries(a.headers)); for await (const x of a.body) r.write(x); return r.end();
  }
  if (q.url === '/noura') {
    const a = await chief.fetch(new Request('http://localhost/noura'), {...withEleven, ASSETS: {fetch: async () => new Response(await readFile(new URL('../public/index.html', import.meta.url)))}});
    r.setHeader('content-type', 'text/html'); return r.end(await a.text());
  }
  const path = q.url === '/' ? 'index.html' : q.url.slice(1);
  try { const b = await readFile(new URL(path.startsWith('originals/') ? '../' + path : '../public/' + path, import.meta.url)); r.setHeader('content-type', types[path.split('.').pop()] ?? 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const url = `http://localhost:${http.address().port}/`, shots = process.argv[2];
const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']});
try {
  const p = await (await browser.newContext({viewport: {width: 402, height: 874}, locale: 'en-US'})).newPage(), errors = [], out = [];
  p.on('pageerror', e => errors.push(e.message)); p.on('request', q => { if (!q.url().startsWith(url) && !/^(blob|data):|fonts\.g/.test(q.url())) out.push(q.url()); });
  const pretend = () => {
    window.been = []; addEventListener('DOMContentLoaded', () => new MutationObserver(() => { const s = document.body.dataset.state; if (been.at(-1) !== s) been.push(s); }).observe(document.body, {attributes: true, attributeFilter: ['data-state']}));
    window.wire = {says: 'شلونك؟'};
    window.WebSocket = class {
      constructor() { setTimeout(() => { this.readyState = 1; this.tell({message_type: 'session_started'}); }, 30); }
      tell(m) { this.onmessage?.({data: JSON.stringify(m)}); }
      send(s) { if (wire.half && !JSON.parse(s).commit) this.tell({message_type: 'partial_transcript', text: wire.half}); if (JSON.parse(s).commit) setTimeout(() => this.tell({message_type: 'committed_transcript', text: wire.says}), 40); }
      close() { this.readyState = 3; this.onclose?.({}); }
    };
    // Your camera: a photo that can move about, smile or leave.
    const pictures = {}, you = window.you = {who: '01-neutral', x: 0}, c = document.createElement('canvas'); c.width = 640; c.height = 480;
    for (const n of ['01-neutral', '03-delighted-smile']) { pictures[n] = new Image(); pictures[n].src = `/originals/${n}.png`; }
    setInterval(() => { const g = c.getContext('2d'); g.fillStyle = '#889'; g.fillRect(0, 0, 640, 480); const im = pictures[you.who]; if (im?.complete) g.drawImage(im, 100 + you.x, 20, 440, 440*im.height/im.width); }, 40);
    window.asks = [];
    navigator.mediaDevices.getUserMedia = async ({video, audio}) => {
      asks.push(video ? 'video' : audio);
      if (video) return window.lens = c.captureStream(25);
      const a = new AudioContext(), to = a.createMediaStreamDestination(), hum = a.createOscillator(), loud = window.loud = a.createGain(); loud.gain.value = .0005; hum.connect(loud).connect(to); hum.start(); return window.line = to.stream;
    };
    window.talk = async (ms, words) => { wire.says = words; loud.gain.value = .3; await new Promise(r => setTimeout(r, ms)); loud.gain.value = .0005; };
  };
  await p.addInitScript(pretend);
  // The buttons fade away in a call, so they are brought back first, as a tap would.
  const show = page => page.evaluate(() => { if (document.body.hasAttribute('data-bare')) document.querySelector('#stage').click(); }), press = async (page, what) => { await show(page); await page.click(what); };
  // A short answer can come and go between two looks at a busy page, so what he has been since the last look counts too.
  const state = s => p.waitForFunction(s => { const now = document.body.dataset.state, i = been.lastIndexOf(s); if (now !== s && i < 0) return false; been.splice(0, now === s ? been.length : i + 1); return true; }, s, {timeout: 30000}), call = () => p.evaluate(() => document.body.dataset.call);
  const shot = async name => { if (shots) await p.screenshot({path: `${shots}/${name}.png`}); }, asked = () => talks(seen).at(-1).body;
  await p.goto(url + 'noura'); await p.fill('#code', withEleven.ACCESS_CODE); await p.press('#code', 'Enter'); await p.waitForSelector('#form:not([hidden])');
  await state('listening'); await p.click('#mic'); await state('idle');


  // Chief's camera is off, which is no business of hers.
  await p.evaluate(() => { localStorage['chief.call-camera'] = 'false'; });
  seen.reply = '[smile] ألو؟ هلا والله! [amused] معاك نورة.'; await p.evaluate(() => chiefCall.ring()); assert.equal(await p.textContent('#ring h2'), 'Noura'); assert.match(await p.getAttribute('#ring img', 'src'), /noura/); await shot('noura-ringing');
  await p.click('#ring-answer'); await state('speaking'); await shot('noura-talking');
  assert.match(asked().system[0].text, /^You are Noura/); assert.match(asked().system[1].text, /video call/); assert.doesNotMatch(asked().system[1].text, /prayers|Qadsia/);
  await state('listening'); seen.reply = '[thinking] خل نبدأ بالأهم. [curious] شنو تبيهم يقررون؟'; await p.evaluate(() => { talk(1200, 'نورة عندي اجتماع باچر شلون أستعد؟'); }); await state('speaking');
  assert.match(JSON.stringify(asked().messages), /اجتماع باچر/); await state('listening');
  seen.reply = '[smile] يلا، مع السلامة! [hangup]'; await p.evaluate(() => { talk(900, 'يلا مع السلامة.'); }); await p.waitForFunction(() => !document.body.dataset.call, null, {timeout: 30000});
  // You ring her with the camera on, turn it off, hang up and ring again: still off.
  const ring = async () => { seen.reply = '[smile] هلا والله!'; await p.evaluate(() => { asks.length = 0; const r = Math.random; Math.random = () => .5; document.querySelector('#ring-me').click(); setTimeout(() => { Math.random = r; }, 200); }); await p.waitForFunction(() => document.body.dataset.call === 'on', null, {timeout: 25000}); };
  await ring(); assert.ok(await p.evaluate(() => asks.includes('video')), 'her camera choice is her own, so it is on'); await p.waitForSelector('#sight:not([hidden])');
  await press(p, '#call-camera'); assert.equal(await p.isVisible('#sight'), false); await press(p, '#call-end');
  await ring(); await p.waitForTimeout(800); assert.equal(await p.evaluate(() => asks.includes('video')), false, 'off with her stays off'); assert.equal(await p.isVisible('#sight'), false); await press(p, '#call-end');
  assert.deepEqual(await p.evaluate(() => [localStorage['noura.call-camera'], localStorage['chief.call-camera']]), ['false', 'false']);
  // And the other way: hers off, his on.
  await p.evaluate(() => { localStorage['chief.call-camera'] = 'true'; }); await ring(); await p.waitForTimeout(800); assert.equal(await p.evaluate(() => asks.includes('video')), false); await press(p, '#call-camera'); await p.waitForSelector('#sight:not([hidden])'); await press(p, '#call-end');
  assert.deepEqual(await p.evaluate(() => [localStorage['noura.call-camera'], localStorage['chief.call-camera'], 'chief.call-hints' in localStorage]), ['true', 'true', false]);
  assert.ok(seen.eleven.length && seen.eleven.every(e => /KxMRrXEjbJ6kZ93yT3fq/.test(e.url)), 'always her voice'); assert.deepEqual(errors, []);
  console.log('Video call with Noura passed.');
} finally { await browser.close(); http.close(); http.closeAllConnections(); }
