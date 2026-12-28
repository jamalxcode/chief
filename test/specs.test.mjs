// The acceptance check from docs/specs.md, on every screen: how many choices each shows, that a press is felt, and
// that waiting is never blank.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {withEleven, install} from './fakes.mjs';
const seen = install(); seen.ears = true;
const {default: chief} = await import('../server/index.js');
const types = {html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', webp: 'image/webp', png: 'image/png', wasm: 'application/wasm'};
let slow = 0;
const http = createServer(async (q, r) => {
  if (q.url.startsWith('/api/')) {
    const c = []; for await (const x of q) c.push(x);
    if (slow && /login|fix/.test(q.url)) await new Promise(done => setTimeout(done, slow));
    const a = await chief.fetch(new Request('http://localhost' + q.url, {method: q.method, headers: q.headers, body: c.length ? Buffer.concat(c) : undefined}), withEleven);
    r.writeHead(a.status, Object.fromEntries(a.headers)); for await (const x of a.body) r.write(x); return r.end();
  }
  if (slow && /assets/.test(q.url)) await new Promise(done => setTimeout(done, slow));
  try { const b = await readFile(new URL('../public/' + (q.url === '/' ? 'index.html' : q.url.slice(1)), import.meta.url)); r.setHeader('content-type', types[q.url.split('.').pop()] ?? 'text/html'); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']}), shots = process.argv[2];
try {
  const p = await (await browser.newContext({viewport: {width: 382, height: 580}, hasTouch: true, locale: 'en-US'})).newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    window.WebSocket = class { constructor() { setTimeout(() => this.onclose?.({}), 20); } send() {} close() {} };
    window.felt = []; Navigator.prototype.vibrate = pattern => { felt.push([].concat(pattern).length); return true; };
    window.ticks = 0; const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (at) { ticks++; return start.call(this, at); };
  });
  const choices = within => p.evaluate(within => [...document.querySelectorAll(within)].flatMap(w => [...w.querySelectorAll('button,summary,input,textarea,[role=group]')]).filter(e => e.checkVisibility({visibilityProperty: true}) && !e.closest('[role=group] *') && e.getBoundingClientRect().height && !e.matches('#close-panel,#card-close,#panel > details > summary') || e.matches('#panel > details > summary') && within === '#panel').map(e => e.id || e.textContent), within);
  const few = async (screen, within) => { const c = await choices(within); assert.ok(c.length && c.length <= 5, `${screen}: ${c.join(', ')}`); console.log(`${screen}: ${c.length} choices`); };
  const shot = async name => { if (shots) await p.screenshot({path: `${shots}/${name}.png`}); };

  // Waiting for his face shows his outline, and says so after two seconds. So does checking the code.
  slow = 3200; await p.goto(`http://localhost:${http.address().port}/`); await p.waitForSelector('#gate:not([hidden])');
  assert.notEqual(await p.evaluate(() => getComputedStyle(document.querySelector('#stage'), '::before').content), 'none'); await few('Access code', 'header,main'); await shot('spec-gate');
  await p.fill('#code', withEleven.ACCESS_CODE); await p.click('#enter');
  assert.deepEqual(await p.evaluate(() => felt), [3], 'a weighty press'); await p.waitForSelector('#enter[aria-busy]', {timeout: 1000}); await p.waitForFunction(() => /Checking the code/.test(document.querySelector('#status').textContent), null, {timeout: 3500});
  slow = 0; await p.waitForSelector('#form:not([hidden])'); await p.waitForSelector('#stage[data-ready]', {timeout: 30000}); assert.equal(await p.isVisible('[aria-busy]'), false);
  // Someone new sees four first steps, and nothing about what changed.
  assert.match(await p.textContent('#card-text'), /1 of 4/); assert.equal(await p.locator('#steps li').count(), 4);
  await few('Main', 'header,main'); await shot('spec-main');
  await p.waitForFunction(() => ['listening', 'speaking'].includes(document.body.dataset.state), null, {timeout: 20000});
  // The menu: five groups, one open at a time, five settings at most in each.
  await p.evaluate(() => { felt.length = 0; ticks = 0; }); await p.click('#open-panel'); assert.deepEqual(await p.evaluate(() => felt), [1], 'a light press'); assert.ok(await p.evaluate(() => ticks) >= 1);
  await few('Menu', '#panel'); await shot('spec-menu');
  for (const id of ['log', 'him', 'you', 'eyes', 'settings']) { await p.click(`#menu-${id} > summary`); await p.waitForTimeout(150); assert.equal(await p.locator('#panel > details[open]').count(), 1); await few(`Menu, ${id}`, `#menu-${id}`); await shot(`spec-menu-${id}`); }
  await p.click('#menu-eyes > summary'); await p.click('#dates > summary'); await few('Menu, a call at a time', '#dates'); await p.locator('#dates').scrollIntoViewIfNeeded(); await shot('spec-dates'); await p.click('#menu-settings > summary');
  assert.match(await p.textContent('#card-text'), /2 of 4/, 'opening Settings shows how to add him to the Home Screen');
  // With the sound off there are no ticks, and he doesn't ring aloud. Phones still vibrate.
  await p.click('#sound'); await p.click('#close-panel'); await p.evaluate(() => { ticks = 0; felt.length = 0; }); await p.click('#ring-me'); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => ticks), 0); assert.ok(await p.evaluate(() => felt.length));
  await few('Calling', '#ring'); await shot('spec-dialing'); await p.waitForFunction(() => /Tap for the buttons/.test(document.querySelector('#call-note').textContent), null, {timeout: 20000}); await few('Call', '#call'); await shot('spec-call');
  await p.evaluate(() => document.querySelector('#call-end').click());
  // Later, someone who has been here before is told what is new, once.
  await p.evaluate(() => { localStorage['chief.steps'] = 'null'; localStorage['chief.history'] = JSON.stringify([{role: 'user', content: 'هلا'}, {role: 'assistant', content: '[smile] هلا'}]); });
  await p.reload(); await p.waitForSelector('#card:not([hidden])'); assert.match(await p.textContent('#card-text'), /^New/); await shot('spec-news'); await few('Main, with news', 'header,main'); await p.click('#card-close'); await p.reload(); await p.waitForSelector('#stage[data-ready]'); assert.equal(await p.isVisible('#card'), false);
  assert.deepEqual(errors, []); console.log('The specs hold.');
} finally { await browser.close(); http.close(); http.closeAllConnections(); }
