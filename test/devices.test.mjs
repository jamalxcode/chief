// One memory on two devices, in Chromium: turned on here, joined there with a code, forgotten on one and so on
// both, and erased. And the calling screen at each size of an iPhone Duo.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {withEleven, install, fakeCalls} from './fakes.mjs';
const seen = install(); seen.ears = true;
const {default: chief, Memory} = await import('../server/index.js');
const settings = {...withEleven, MEMORY: fakeCalls(Memory)}, types = {html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', webp: 'image/webp', png: 'image/png', wasm: 'application/wasm'};
const http = createServer(async (q, r) => {
  if (q.url.startsWith('/api/')) {
    const c = []; for await (const x of q) c.push(x);
    const a = await chief.fetch(new Request('http://localhost' + q.url, {method: q.method, headers: q.headers, body: c.length ? Buffer.concat(c) : undefined}), settings);
    r.writeHead(a.status, Object.fromEntries(a.headers)); for await (const x of a.body) r.write(x); return r.end();
  }
  try { const b = await readFile(new URL('../public/' + (q.url === '/' ? 'index.html' : q.url.slice(1)), import.meta.url)); r.setHeader('content-type', types[q.url.split('.').pop()] ?? 'text/html'); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const url = `http://localhost:${http.address().port}/`, shots = process.argv[2], browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']}), errors = [];
try {
  const open = async (kept, locale = 'en-US') => {
    const p = await (await browser.newContext({viewport: {width: 382, height: 580}, hasTouch: true, locale})).newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(kept => { window.WebSocket = class { constructor() { setTimeout(() => this.onclose?.({}), 20); } send() {} close() {} }; if (!localStorage['chief.steps']) for (const k in kept) localStorage['chief.' + k] = JSON.stringify(kept[k]); }, {steps: null, news: 'x', ...kept});
    await p.goto(url); await p.fill('#code', settings.ACCESS_CODE); await p.press('#code', 'Enter'); await p.waitForSelector('#form:not([hidden])'); return p;
  };
  const panel = async p => { if (await p.isHidden('#panel')) await p.click('#open-panel'); if (!await p.evaluate(() => document.querySelector('#menu-you').open)) await p.click('#menu-you > summary'); if (!await p.evaluate(() => document.querySelector('#shared').open)) await p.click('#shared > summary'); };
  const says = (p, what) => p.waitForFunction(w => document.querySelector('#shared-status').textContent.includes(w), what, {timeout: 9000}), shot = async (p, name) => { if (shots) await p.screenshot({path: `${shots}/${name}.png`}); };
  const at = Date.now() - 60000, mac = await open({notes: [{text: 'عنده قطوة', at}], history: [{role: 'user', content: 'قطوتي مريضة'}, {role: 'assistant', content: '[concern] سلامتها'}], last: at, 'my-words': 'بوحمد'}), phone = await open({notes: [{text: 'Works at a bank', at: at + 1}]});
  assert.equal(settings.MEMORY.all.size, 0, 'nothing is stored until it is turned on');
  await panel(mac); await shot(mac, 'shared-off'); await mac.click('#shared-start'); await says(mac, 'On.'); assert.match(await mac.textContent('#notes-where'), /server/);
  await mac.click('#shared-add'); await mac.waitForSelector('#shared-code:not([hidden])'); const code = await mac.textContent('#shared-code'); assert.match(code, /^\d{3} \d{3}$/); await mac.locator('#shared-status').scrollIntoViewIfNeeded(); await shot(mac, 'shared-code');
  // A wrong code is turned away. The right one brings everything over.
  await panel(phone); await phone.click('#shared-have'); await phone.fill('#shared-digits', '000 001'); await phone.click('#shared-enter'); await says(phone, 'isn’t right'); await shot(phone, 'shared-join');
  await phone.fill('#shared-digits', code); await phone.click('#shared-enter'); await says(phone, 'Done');
  const notes = p => p.locator('#notes li').count(); assert.equal(await notes(phone), 2); assert.equal(await phone.inputValue('#my-words'), 'بوحمد');
  await mac.reload(); await mac.waitForFunction(() => document.querySelectorAll('#notes li').length === 2);
  // Forgotten on the phone, gone from the Mac.
  await phone.locator('#notes li button').first().click(); assert.equal(await notes(phone), 1); await phone.waitForTimeout(2200); await mac.reload(); await mac.waitForFunction(() => document.querySelectorAll('#notes li').length === 1);
  // Erased from one, the other keeps its own copy and says so.
  await panel(mac); await mac.click('#shared-erase'); await says(mac, 'Erased'); assert.equal([...settings.MEMORY.all.values()].filter(o => o.kept.size).length, 0);
  await phone.reload(); await phone.waitForFunction(() => localStorage['chief.memory'] === 'null'); assert.equal(await notes(phone), 1); assert.match(await phone.textContent('#shared-status'), /erased from another device/);

  await mac.close(); await phone.close(); const ar = await open({}, 'ar'); await panel(ar); await shot(ar, 'shared-ar'); await ar.click('#close-panel');
  // The microphone keeps him waiting here, so he doesn't pick up before the screen is looked at.
  await ar.evaluate(() => { const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = o => o.audio ? new Promise(() => {}) : get(o); });
  for (const [name, [width, height]] of Object.entries({folded: [382, 580], 'folded-side': [594, 368], open: [669, 867], 'open-side': [951, 585], half: [385, 571]})) {
    await ar.setViewportSize({width, height}); await ar.evaluate(() => chiefCall.dial()); await ar.waitForSelector('#sight:not([hidden])'); await ar.waitForTimeout(400); await shot(ar, `dial-${name}`);
    for (const b of ['#ring h2', '#ring-what', '#ring-decline', '#ring-camera', '#ring-out']) { const r = await ar.locator(b).boundingBox(); assert.ok(r && r.x >= 0 && r.y >= 0 && r.x + r.width <= width && r.y + r.height <= height, `${b} fits when ${name}: ${JSON.stringify(r)}`); }
    await ar.click('#ring-decline');
  }
  assert.deepEqual(errors, []); console.log('One memory on two devices passed.');
} finally { await browser.close(); http.close(); http.closeAllConnections(); }
