// A whole video call in Chromium: he rings, you answer, he sees you move, smile, leave and come back, and he
// hangs up when you say goodbye. The face he sees is one of his own photos, read by the real on-device watcher.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {OPENERS} from '../public/js/openers.js';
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
  const path = q.url === '/' ? 'index.html' : q.url.slice(1);
  try { const b = await readFile(new URL(path.startsWith('originals/') ? '../' + path : '../public/' + path, import.meta.url)); r.setHeader('content-type', types[path.split('.').pop()] ?? 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const url = `http://localhost:${http.address().port}/`, shots = process.argv[2];
const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']});
try {
  const p = await (await browser.newContext({viewport: {width: 1280, height: 720}, locale: 'en-US'})).newPage(), errors = [], out = [];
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
  await p.goto(url); await p.fill('#code', withEleven.ACCESS_CODE); await p.press('#code', 'Enter'); await p.waitForSelector('#form:not([hidden])');
  await state('listening'); await p.click('#mic'); await state('idle');

  // Turned down, nothing is switched on.
  await p.evaluate(() => chiefCall.ring()); assert.equal(await call(), 'ringing'); await p.waitForTimeout(400); await shot('ringing');
  await p.click('#ring-decline'); assert.equal(await call(), undefined); assert.equal(await p.evaluate(() => !!window.lens), false);
  // Answered, he says hello first, sees you, and the call starts to count.
  seen.reply = '[smile] ألو؟ هلا والله!'; await p.evaluate(() => chiefCall.ring()); await p.click('#ring-answer'); await state('speaking');
  assert.equal(await call(), 'on'); assert.match(asked().system[1].text, /just picked up/); assert.equal(asked().messages.at(-1).content[0].type, 'image');
  await p.waitForFunction(() => /00:0[1-9]/.test(document.querySelector('#call-time').textContent)); await state('listening');
  assert.equal(await p.isVisible('#form'), false); assert.equal(await p.isVisible('#caption'), false); assert.equal(await p.isVisible('#sight'), true);
  delete seen.reply; await p.waitForTimeout(1500); await shot('call');

  // His eyes follow you. The camera sees you the other way round.
  const eyes = () => p.evaluate(() => chiefFace.you?.x ?? null);
  await p.waitForFunction(() => chiefFace.you, null, {timeout: 40000});
  await p.evaluate(() => { you.x = -90; }); await p.waitForFunction(() => chiefFace.you?.x > .25); await shot('call-right'); await p.evaluate(() => { you.x = 90; }); await p.waitForFunction(() => chiefFace.you?.x < -.25); await shot('call-left');
  await p.evaluate(() => { you.x = 0; }); await p.waitForFunction(() => Math.abs(chiefFace.you?.x) < .1);
  // A smile is met with a smile, and nothing is asked of Claude.
  const before = talks(seen).length; await p.evaluate(() => { you.who = '03-delighted-smile'; }); await p.waitForFunction(() => chiefFace.name === 'smile', null, {timeout: 15000}); await shot('call-smile');
  await p.evaluate(() => { you.who = '01-neutral'; });
  // You leave: he wonders. You come back: he says so.
  await p.evaluate(() => { you.who = ''; }); await state('speaking'); await state('listening'); assert.equal(await eyes(), null);
  await p.waitForTimeout(6000); await p.evaluate(() => { you.who = '01-neutral'; }); await state('speaking'); await state('listening');
  assert.equal(talks(seen).length, before);
  // Talking still works, and he knows what went on.
  await p.evaluate(() => { talk(900, 'شفتك!'); }); await state('speaking'); assert.match(JSON.stringify(asked().messages), /gone out of the picture[^]*come back after/); assert.match(asked().system[1].text, /on a video call/); await state('listening');
  // A look can be the whole answer: nothing is said, and he listens on.
  const looked = talks(seen).length; seen.reply = '[look: soft shake]'; await p.evaluate(() => { been.length = 0; talk(900, 'خلاص عيل'); });
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('chief.history') ?? '[]').at(-1)?.content === '[look: soft shake]', null, {timeout: 15000});
  delete seen.reply; await state('listening'); assert.equal(talks(seen).length, looked + 1); assert.equal(await p.evaluate(() => been.includes('speaking')), false);
  // On mute he hears nothing, and the microphone itself is off.
  const n = talks(seen).length; await press(p, '#call-mic'); assert.equal(await p.evaluate(() => line.getAudioTracks()[0].enabled), false);
  await p.evaluate(() => talk(900, 'سر')); await p.waitForTimeout(1500); assert.equal(talks(seen).length, n); assert.match(await p.textContent('#call-note'), /muted/); await press(p, '#call-mic');
  // Camera off: he goes on without it.
  await press(p, '#call-camera'); assert.equal(await p.isVisible('#sight'), false); assert.equal(await p.evaluate(() => lens.getTracks()[0].readyState), 'ended'); await press(p, '#call-camera'); await p.waitForSelector('#sight:not([hidden])');
  // Captions, if you want them. The line drops and comes back.
  await press(p, '#call-captions'); assert.equal(await p.isVisible('#caption'), true); await shot('call-captions'); await press(p, '#call-captions');
  down = true; await p.evaluate(() => dispatchEvent(new Event('offline'))); await p.waitForFunction(() => /Reconnecting/.test(document.querySelector('#call-note').textContent)); await shot('call-poor'); down = false; await p.waitForFunction(() => document.body.dataset.link === 'good', null, {timeout: 20000});
  // Goodbye: he says it too, then hangs up, and everything goes off.
  // He sits off the middle, and shifts to another place when it is time.
  { const x = await p.evaluate(() => { const {x} = chiefFace.chair; chiefFace.chair.next = 0; return x; }); const space = await p.evaluate(() => chiefFace.space); assert.ok(Math.abs(x) >= .25 && space > .05, `${x} ${space}`);
    await p.waitForFunction(x => Math.abs(chiefFace.sat.x - x) > .2 && chiefFace.chair.next > performance.now() + 60000, x, {timeout: 20000}); }
  // His first reaction comes before the answer, is kept with it, and the answer is told not to react again.
  for (let i = 0; i < 80 && !seen.eleven.some(e => /Oh, lovely/.test(JSON.stringify(e.body ?? e))); i++) await p.waitForTimeout(500);
  seen.feels = 'good'; seen.slow = 1000; seen.reply = '[smile] قول لي شلون صار.'; await p.evaluate(() => { talk(1300, 'ولدي نجح بالمدرسة اليوم.'); }); await p.waitForFunction(() => /قول لي شلون صار/.test(localStorage['chief.history']), null, {timeout: 20000}); delete seen.feels; delete seen.slow;
  { const last = await p.evaluate(() => JSON.parse(localStorage['chief.history']).at(-1).content); assert.ok(OPENERS.ar.good.some(words => last.startsWith(`[smile] ${words}`)), last); assert.match(asked().system[1].text, /already let out a first small reaction/); await state('speaking'); await state('listening'); }
  seen.reply = '[smile] يلا، مع السلامة! [hangup]'; await p.evaluate(() => { talk(900, 'يلا مع السلامة.'); }); await state('speaking'); await p.waitForFunction(() => !document.body.dataset.call, null, {timeout: 20000});
  assert.match(await p.textContent('#status'), /Call ended, \d\d:\d\d/); assert.equal(await p.evaluate(() => lens.getTracks()[0].readyState + line.getTracks()[0].readyState), 'endedended'); assert.equal(await p.isVisible('#form'), true);
  await p.waitForTimeout(500); await shot('after');

  // You ring him. You see yourself while it rings, nothing of you is sent, and he has his hello ready when he picks up.
  seen.reply = '[smile] هلا والله! شلونك؟'; let asks = talks(seen).length; await p.click('#ring-me'); assert.equal(await call(), 'dialing'); await p.waitForSelector('#sight:not([hidden])'); await p.waitForTimeout(500); await shot('dialing');
  const wide = await p.locator('#sight').boundingBox(); assert.ok(wide.width >= 1280 && wide.height >= 720, JSON.stringify(wide)); assert.equal(await p.isVisible('#ring-answer'), false); assert.match(await p.textContent('#ring'), /nothing from them is sent until he picks up/);
  await p.waitForFunction(() => document.body.dataset.call === 'on', null, {timeout: 20000}); await state('speaking'); assert.equal(talks(seen).length, asks + 1); assert.match(asked().system[1].text, /They rang you, and you have just picked up/); assert.equal(typeof asked().messages.at(-1).content, 'string');
  await state('listening'); assert.ok((await p.locator('#sight').boundingBox()).width < 220);
  // What you ask his face to do, he does, even if he did it a moment ago.
  seen.reply = '[smile wink asked] چذي؟ شرايك فيها، زينة ولا أعيدها لك مرة ثانية؟'; for (let i = 0; i < 2; i++) { await p.evaluate(() => { talk(900, 'اغمز لي.'); }); await state('speaking'); assert.ok(await p.evaluate(() => chiefFace.moves.some(m => m.kind === 'wink' && m.size > 1.2))); await state('listening'); }
  // You laugh: he laughs with you, asks Claude nothing, and goes on listening.
  const laughAt = talks(seen).length; seen.words = '[يضحك]'; await p.evaluate(() => { document.querySelector('#stage').dataset.was = ''; window.aside = 0; const q = Audio.prototype.play ?? HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { aside++; return q.call(this); }; talk(1200, ''); });
  await p.waitForFunction(() => chiefFace.name === 'laugh', null, {timeout: 9000}); assert.equal(await p.evaluate(() => document.body.dataset.state), 'listening'); await shot('laugh'); await p.waitForTimeout(1200);
  assert.equal(talks(seen).length, laughAt); assert.equal(await p.evaluate(() => JSON.parse(localStorage['chief.history']).at(-1).content), '(They laugh.)'); assert.ok(await p.evaluate(() => aside) > 0, 'with a sound'); assert.ok(seen.eleven.some(e => /laughs/.test(e.body.text)));
  // Your laugh cuts into what he is saying: he laughs, then goes on from there.
  await p.waitForTimeout(5000); seen.reply = '[amused] وبعدين قام الريال وقال لي كلام طويل وايد عن البحر والسمك والقطوة وكل شي صار له ذاك اليوم من الصبح لين الليل وما خلص.'; await p.evaluate(() => { talk(900, 'كمل السالفة.'); }); await state('speaking'); await p.waitForTimeout(1500);
  seen.reply = '[laugh] إي والله! [smile] وما خلص للحين.'; await p.evaluate(() => { talk(1300, ''); }); await p.waitForFunction(() => /ما خلص للحين/.test(localStorage['chief.history']), null, {timeout: 20000});
  assert.equal(asked().messages.at(-1).content.at?.(-1).text ?? asked().messages.at(-1).content, '(They laugh.)'); assert.match(JSON.stringify(asked().messages.at(-2)), /\[stopped\]/); assert.match(asked().system[1].text, /just laughed out loud/); await state('listening');
  delete seen.words; seen.reply = '[smile] چذي؟';
  // His face follows a story while you are still telling it.
  seen.feels = 'concern strong'; await p.evaluate(() => { talk(2600, 'أمس كنت قاعد بالبيت مع يدتي و'); wire.half = 'أمس كنت قاعد بالبيت مع يدتي و'; }); await p.waitForFunction(() => chiefFace.name === 'concern' && document.body.dataset.state === 'listening', null, {timeout: 9000}); delete seen.feels; await p.evaluate(() => { wire.half = null; });
  delete seen.reply; await state('speaking'); await state('listening'); await press(p, '#call-end');
  // Hung up before he answers, everything goes off, and the call is in the list.
  asks = talks(seen).length; await p.click('#ring-me'); await p.waitForFunction(() => window.lens?.active); await p.click('#ring-decline'); assert.equal(await call(), undefined); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => lens.getTracks()[0].readyState + line.getTracks()[0].readyState), 'endedended');
  for (let i = 0; i < 2; i++) { await p.click('#ring-me'); await p.click('#ring-decline'); }
  // Now and then he can't take it. He says so, and rings you back.
  await p.evaluate(() => { const r = Math.random; Math.random = () => .01; document.querySelector('#ring-me').click(); setTimeout(() => { Math.random = r; }, 200); });
  await p.waitForFunction(() => /can’t talk/.test(document.querySelector('#ring-what').textContent), null, {timeout: 15000}); await shot('busy'); await p.waitForFunction(() => !document.body.dataset.call); assert.match(await p.evaluate(() => JSON.parse(localStorage['chief.history']).at(-1).content), /أدق|أكلمك/);
  await p.waitForFunction(() => document.body.dataset.call === 'ringing', null, {timeout: 75000}); await p.click('#ring-voice'); await state('speaking'); assert.match(asked().system[1].text, /said you would ring back/); await state('listening'); await press(p, '#call-end');
  // Asked to ring at a time, he does, and knows what it was about.
  seen.reply = '[smile] تم، أدق عليك! [ring: ' + await p.evaluate(() => { const d = new Date(Date.now() + 65000), n = v => String(v).padStart(2, '0'); return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}:${n(d.getMinutes())}`; }) + ', دوا يدتي]';
  await p.fill('#message', 'دق علي بعد دقيقة عشان دوا يدتي'); await p.press('#message', 'Enter'); await p.waitForFunction(() => JSON.parse(localStorage['chief.dates'] ?? '[]').length === 1); assert.match(asked().system[1].text, /You can ring them later/);
  await p.waitForFunction(() => document.body.dataset.call === 'ringing', null, {timeout: 75000}); seen.reply = '[smile] هلا، على الموعد!'; await p.evaluate(() => { been.length = 0; }); await p.click('#ring-voice'); await state('speaking'); assert.match(asked().system[1].text, /at the time you had agreed on[^]*دوا يدتي/); assert.equal(await p.evaluate(() => localStorage['chief.dates']), '[]'); await state('listening'); await press(p, '#call-end');
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage['chief.calls']).map(c => `${c.from} ${c.how}`)), ['him declined', 'him answered', 'you answered', 'you cancelled', 'you cancelled', 'you cancelled', 'you busy', 'him answered', 'him answered']);
  await p.close();

  // An iPhone Duo, folded and unfolded in the middle of a call. These are the page sizes Safari gives there.
  const DUO = {folded: [382, 580], 'folded-side': [594, 368], 'half-way': [466, 498], open: [669, 867], 'open-side': [951, 585], half: [385, 571]};
  const q = await (await browser.newContext({viewport: {width: 382, height: 580}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Mobile/15E148 Safari/604.1'})).newPage();
  q.on('pageerror', e => errors.push(e.message)); await q.addInitScript(pretend);
  const is = s => q.waitForFunction(s => document.body.dataset.state === s, s, {timeout: 40000}), snap = async name => { if (shots) await q.screenshot({path: `${shots}/${name}.png`}); };
  await q.goto(url); await q.fill('#code', withEleven.ACCESS_CODE); await q.press('#code', 'Enter'); await is('listening'); await q.tap('#mic'); await is('idle');
  seen.reply = '[smile] ألو؟ هلا والله!'; await q.evaluate(() => chiefCall.ring());
  for (const [name, [width, height]] of Object.entries(DUO)) {
    await q.setViewportSize({width, height}); await q.waitForTimeout(250);
    await q.evaluate(() => { document.querySelector('#ring-decline').click(); chiefCall.ring(); });      // slow machines outlast one ring
    await snap(`duo-ring-${name}`);
    for (const b of ['#ring h2', '#ring-decline', '#ring-voice', '#ring-answer', '#ring-in']) { const r = await q.locator(b).boundingBox(); assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= width && r.y + r.height <= height, `${b} fits when ${name}: ${JSON.stringify(r)}`); }
  }
  await q.setViewportSize({width: 382, height: 580}); await q.evaluate(() => { document.querySelector('#ring-decline').click(); chiefCall.ring(); }); await q.tap('#ring-answer'); await is('speaking');
  // On an iPhone his voice is on the loudspeaker only while the microphone cancels echo.
  assert.equal(await q.evaluate(() => asks.findLast(a => a !== 'video').echoCancellation), true);
  await is('listening'); await q.waitForFunction(() => chiefFace.you, null, {timeout: 40000});
  for (const [name, [width, height]] of Object.entries(DUO)) {
    await q.setViewportSize({width, height}); await q.waitForTimeout(1300); await snap(`duo-bare-${name}`); await show(q); await q.waitForTimeout(450); await snap(`duo-${name}`);
    const boxes = await q.evaluate(() => { const b = e => { const {left, top, right, bottom} = document.querySelector(e).getBoundingClientRect(); return {left, top, right, bottom}; }; return {who: b('#call-who'), you: b('#sight'), mic: b('#call-mic'), camera: b('#call-camera'), captions: b('#call-captions'), end: b('#call-end')}; });
    const all = Object.entries(boxes);
    for (const [what, r] of all) assert.ok(r.left >= 0 && r.top >= 0 && r.right <= width && r.bottom <= height, `${what} fits when ${name}: ${JSON.stringify(r)}`);
    all.forEach(([a, r], i) => all.slice(i + 1).forEach(([b, o]) => assert.ok(r.right <= o.left || o.right <= r.left || r.bottom <= o.top || o.bottom <= r.top, `${a} is clear of ${b} when ${name}`)));
    assert.equal(await q.evaluate(() => { const c = chiefFace.canvas; return c.width === Math.round(c.clientWidth*2) && c.height === Math.round(c.clientHeight*2); }), true);
  }
  assert.equal(await q.evaluate(() => document.body.dataset.call), 'on');
  // Left alone, the buttons go. A tap brings them back and another sends them away.
  await q.setViewportSize({width: 382, height: 580}); await show(q); await q.waitForSelector('[data-bare]', {timeout: 9000}); assert.equal(await q.isVisible('#call-end'), false);
  await q.touchscreen.tap(180, 330); await q.waitForSelector('body:not([data-bare])'); assert.equal(await q.isVisible('#call-end'), true); await q.waitForTimeout(400); await q.touchscreen.tap(180, 330); await q.waitForSelector('[data-bare]');
  // Your picture goes to the corner you drag it to.
  const mine = await q.locator('#sight').boundingBox(), hold = [mine.x + 40, mine.y + 50];
  assert.ok(mine.x > 191 && mine.y < 290); await q.mouse.move(...hold); await q.mouse.down(); for (let i = 1; i < 9; i++) await q.mouse.move(hold[0] - i*26, hold[1] + i*45); await q.waitForTimeout(80); await q.mouse.move(80, 420); await q.mouse.up(); await q.waitForTimeout(500);
  const now = await q.locator('#sight').boundingBox(); assert.ok(now.x < 60 && now.y > 290, JSON.stringify(now)); await snap('duo-dragged');
  // Folding takes the camera and the microphone away for a moment. Both come back by themselves, once each, and he hears you.
  await q.evaluate(() => { asks.length = 0; for (const s of [lens, line]) { const t = s.getTracks()[0]; t.stop(); t.dispatchEvent(new Event('ended')); } });
  await q.waitForFunction(() => asks.length === 2 && [lens, line].every(s => s.getTracks()[0].readyState === 'live')); assert.equal(await q.isVisible('#sight'), true);
  await q.waitForTimeout(600); await q.evaluate(() => { talk(900, 'فتحت التلفون.'); }); await is('speaking'); assert.match(JSON.stringify(asked().messages.at(-1)), /فتحت التلفون/); await is('listening');
  // So do the graphics.
  await q.evaluate(async () => { const x = chiefFace.gl.getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise(r => setTimeout(r, 300)); x.restoreContext(); });
  await q.waitForFunction(() => chiefFace.gl && chiefFace.canvas.isConnected && chiefFace.room && Object.keys(chiefFace.photos).length > 5, null, {timeout: 20000}); await q.waitForTimeout(3500); await snap('duo-restored');
  await press(q, '#call-end'); assert.equal(await q.evaluate(() => document.body.dataset.call), undefined); assert.equal(await q.evaluate(() => lens.getTracks()[0].readyState + line.getTracks()[0].readyState), 'endedended');
  assert.deepEqual(out, [], 'nothing is sent anywhere else'); assert.deepEqual(errors, []);
  console.log('Video call passed.');
} finally { await browser.close(); http.close(); http.closeAllConnections(); }
