// The camera and his messages, both off until asked for, in Chromium with fake outside services.
// The full browser, since the smaller headless one always reports notifications as denied.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {env, install, REPLY, fakeCalls, unfold, talks} from './fakes.mjs';
const seen = install();
const {default: chief, Caller} = await import('../server/index.js');
const settings = {...env, CALLS: fakeCalls(Caller)};
const types = {html:'text/html', css:'text/css', js:'text/javascript', json:'application/json', webp:'image/webp', png:'image/png'};
const http = createServer(async (q, r) => {
  if (q.url.startsWith('/api/')) {
    const c = []; for await (const x of q) c.push(x);
    const a = await chief.fetch(new Request('http://localhost' + q.url, {method: q.method, headers: q.headers, body: c.length ? Buffer.concat(c) : undefined}), settings);
    r.writeHead(a.status, Object.fromEntries(a.headers)); for await (const x of a.body) r.write(x); return r.end();
  }
  const path = q.url === '/' ? 'index.html' : q.url.slice(1);
  try { const b = await readFile(new URL('../public/' + path, import.meta.url)); r.setHeader('content-type', types[path.split('.').pop()] ?? 'text/plain'); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const url = `http://localhost:${http.address().port}/`, browser = await chromium.launch({channel: 'chromium', args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']});
try {
  const context = await browser.newContext({permissions: ['camera', 'notifications']}), p = await context.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    // No speech, and a push service that always says yes.
    delete window.webkitSpeechRecognition; window.SpeechRecognition = undefined;
    let to = localStorage.push ? {endpoint: localStorage.push, unsubscribe: async () => { to = null; delete localStorage.push; }} : null;
    PushManager.prototype.subscribe = async o => { if (o.applicationServerKey.length !== 65) throw Error('bad key'); localStorage.push = 'https://fcm.googleapis.com/fcm/send/one'; return to = {endpoint: localStorage.push, unsubscribe: async () => { to = null; delete localStorage.push; }}; };
    PushManager.prototype.getSubscription = async () => to;
  });
  await p.goto(url); await p.fill('#code', env.ACCESS_CODE); await p.press('#code', 'Enter'); await p.waitForSelector('#form:not([hidden])');
  const say = async text => { const n = talks(seen).length; await p.fill('#message', text); await p.press('#message', 'Enter'); while (talks(seen).length === n) await p.waitForTimeout(50); return talks(seen).at(-1).body.messages.at(-1).content; };

  // Eyes closed: words only. Open: one small picture. Closed again, or behind another tab: words only.
  assert.equal(await say('hello'), 'hello');
  assert.equal(await p.isVisible('#sight'), false);
  await p.click('#open-panel'); await unfold(p); await p.click('#eyes-switch'); await p.waitForSelector('#sight:not([hidden])');
  await p.waitForFunction(() => document.querySelector('#sight video').videoWidth);
  const [picture, words] = await say('what do you see?');
  assert.equal(words.text, 'what do you see?'); const jpeg = Buffer.from(picture.source.data, 'base64');
  assert.deepEqual([...jpeg.subarray(0, 2)], [255, 216]); assert.ok(jpeg.length < 80_000, `${jpeg.length} bytes`);
  if (process.argv[2]) await p.screenshot({path: process.argv[2] + '/camera.png'});
  await p.click('#sight-stop'); assert.equal(await p.isVisible('#sight'), false);
  assert.equal(await say('and now?'), 'and now?');
  assert.ok(!JSON.stringify(await p.evaluate(() => ({...localStorage}))).includes(picture.source.data.slice(0, 40)), 'pictures are not kept');

  // His messages: nothing until turned on, then one line from him when the push lands.
  assert.equal(settings.CALLS.all.size, 0);
  await p.click('#open-panel'); await unfold(p); await p.click('#calls-switch'); await p.waitForFunction(() => /tomorrow/.test(document.querySelector('#calls-status').textContent));
  if (process.argv[2]) { await p.locator('#calls').scrollIntoViewIfNeeded(); await p.screenshot({path: process.argv[2] + '/calls.png'}); }
  await p.click('#calls-now'); while (!seen.pushes.length) await p.waitForTimeout(50);
  const cdp = await context.newCDPSession(p); let worker;
  cdp.on('ServiceWorker.workerRegistrationUpdated', e => { worker ??= e.registrations[0]?.registrationId; });
  await cdp.send('ServiceWorker.enable'); while (!worker) await p.waitForTimeout(50);
  seen.reply = '[smile] وينك؟ القطوة شلونها؟';
  await cdp.send('ServiceWorker.deliverPushMessage', {origin: url.slice(0, -1), registrationId: worker, data: ''});
  const shown = async tag => { for (let i = 0; i < 200; i++) { const said = await p.evaluate(async tag => (await (await navigator.serviceWorker.ready).getNotifications({tag}))[0]?.body, tag); if (said) return said; await p.waitForTimeout(100); } };
  assert.equal(await shown('chief'), 'وينك؟ القطوة شلونها؟'); assert.match(seen.claude.at(-1).body.system[1].text, /notification/);
  delete seen.reply;
  // Opening the page again, his line is part of the talk.
  await p.reload(); await p.waitForFunction(() => /القطوة/.test(document.querySelector('#log').textContent));
  await p.click('#open-panel'); await unfold(p); await p.click('#calls-switch'); await p.waitForFunction(() => document.querySelector('#calls-now').hidden);
  assert.equal(settings.CALLS.all.get('to:https://fcm.googleapis.com/fcm/send/one').kept.size, 0);
  // A call at a time you set: the server gets the time alone, the push says that he is calling, and here he rings.
  const kept = () => settings.CALLS.all.get('to:https://fcm.googleapis.com/fcm/send/one').kept;
  await p.fill('#date-time', '09:30'); await p.click('#date-every button:last-child'); await p.click('#date-set'); await p.waitForFunction(() => /ll ring: Every day, 9:30/.test(document.querySelector('#date-status').textContent));
  if (process.argv[2]) { await p.locator('#dates').scrollIntoViewIfNeeded(); await p.screenshot({path: process.argv[2] + '/dates.png'}); }
  assert.equal(kept().get('dates').length, 1); assert.equal(kept().get('next'), null); assert.equal(await p.isVisible('#calls-now'), false, 'messages stay off');
  kept().set('last', {kind: 'call', at: Date.now()}); await p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).forEach(n => n.close()));
  await cdp.send('ServiceWorker.deliverPushMessage', {origin: url.slice(0, -1), registrationId: worker, data: ''});
  assert.match(await shown('chief-call'), /يدق عليك/);
  // Seen much later, it is a missed call, and tomorrow's is still set.
  await p.evaluate(() => { localStorage['chief.dates'] = JSON.stringify(JSON.parse(localStorage['chief.dates']).map(d => ({...d, at: d.at - 2*864e5}))); }); await p.reload();
  await p.waitForFunction(() => JSON.parse(localStorage['chief.calls'] ?? '[]').at(-1)?.how === 'missed' && JSON.parse(localStorage['chief.dates'])[0].at > Date.now());
  await p.click('#open-panel'); await unfold(p); await p.click('#dates-list button'); while (kept().size) await p.waitForTimeout(50);
  assert.deepEqual(errors, []);
  console.log('Camera and messages passed.');
} finally { await browser.close(); http.close(); http.closeAllConnections(); }
