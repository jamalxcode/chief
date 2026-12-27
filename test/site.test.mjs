// Drives Chief's own site in Chromium: the real page and server, with fake outside services.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {env, withEleven, install} from './fakes.mjs';
const seen = install();
const {default: chief} = await import('../server/index.js');

const types = {html:'text/html', css:'text/css', js:'text/javascript', json:'application/json', jpg:'image/jpeg'};
let settings = env;
const http = createServer(async (q, r) => {
  if (q.url.startsWith('/api/')) {
    const body = await new Promise(d => { const c = []; q.on('data', x => c.push(x)).on('end', () => d(Buffer.concat(c))); });
    const a = await chief.fetch(new Request('http://localhost' + q.url, {method: q.method, headers: q.headers, body: body.length ? body : undefined}), settings);
    r.writeHead(a.status, Object.fromEntries(a.headers));
    for await (const c of a.body) r.write(c);
    return r.end();
  }
  const path = q.url === '/' ? 'index.html' : q.url.slice(1);
  try { const b = await readFile(new URL('../public/' + path, import.meta.url)); r.setHeader('content-type', types[path.split('.').pop()] ?? 'text/plain'); r.end(b); }
  catch { r.statusCode = 404; r.end(); }
}).listen(0);

function fakeMic() {
  window.webkitSpeechRecognition = class {
    start() { window.mic = this; setTimeout(() => this.onstart()); }
    stop() { setTimeout(() => this.onend()); }
    abort() { this.onend(); }
    say(text, isFinal) { this.onresult({resultIndex: 0, results: [Object.assign([{transcript: text}], {isFinal})]}); }
  };
  delete window.SpeechRecognition;
}
const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required']});
const errors = [], url = `http://localhost:${http.address().port}/`;
const state = (p, s) => p.waitForFunction(s => document.body.dataset.state === s, s, {timeout: 25000});
const said = p => p.evaluate(() => window.captions);
try {
  const p = await (await browser.newContext({locale: 'en-US'})).newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(fakeMic);
  await p.addInitScript(() => { window.captions = []; addEventListener('DOMContentLoaded', () => new MutationObserver(() => captions.push(document.querySelector('#caption').textContent)).observe(document.querySelector('#caption'), {childList: true})); });
  await p.goto(url, {waitUntil: 'domcontentloaded'});
  await p.waitForSelector('#gate:not([hidden])');
  await p.fill('#code', 'nope'); await p.press('#code', 'Enter');
  await p.waitForFunction(() => /isn’t right/.test(document.querySelector('#status').textContent));
  await p.fill('#code', env.ACCESS_CODE); await p.press('#code', 'Enter');
  await p.waitForSelector('#form:not([hidden])');
  if (process.argv[2]) await p.screenshot({path: process.argv[2] + '/site.png'});

  // Azure only: he hears, thinks, and speaks with moving lips.
  await p.click('#mic'); await state(p, 'listening');
  assert.equal(await p.evaluate(() => mic.lang), 'ar-KW');
  await p.evaluate(() => { mic.say('I got the', false); mic.say('I got the job', true); });
  await state(p, 'speaking');
  const shapes = await p.evaluate(async () => { const s = new Set(); for (let i = 0; i < 30; i++) { s.add(chiefFace.opening.toFixed(1)); await new Promise(r => setTimeout(r, 25)); } return s.size; });
  assert.ok(shapes > 8, `mouth shapes: ${shapes}`);
  await state(p, 'idle');
  assert.equal(seen.claude.at(-1).body.messages.at(-1).content, 'I got the job');
  assert.deepEqual((await said(p)).slice(-3), ['Wait, really?', 'هذا خبر وايد حلو.', 'So what happens on Monday?']);
  assert.equal(seen.azure.length, 3);
  assert.equal(await p.textContent('#status'), '');

  // The code is remembered, both voices are offered, and exact timing drives the lips.
  settings = withEleven;
  await p.reload(); await p.waitForSelector('#voices button >> nth=1', {state: 'attached'});
  assert.equal(await p.isVisible('#gate'), false);
  await p.click('#open-panel'); await p.click('#voices button:has-text("ElevenLabs")');
  await state(p, 'speaking'); await state(p, 'idle');
  assert.equal(seen.eleven.length, 1);

  // Cutting in stops the sound at once.
  await p.click('#close-panel');
  await p.fill('#message', 'hello'); await p.press('#message', 'Enter'); await state(p, 'speaking');
  await p.click('#mic'); await state(p, 'listening');
  await p.click('#mic'); await state(p, 'idle');

  // Both voices down: captions still carry the reply.
  seen.fail = {eleven: 500, azure: 500};
  await p.fill('#message', 'hello'); await p.press('#message', 'Enter');
  await p.waitForFunction(() => /captions/.test(document.querySelector('#status').textContent));
  await state(p, 'idle');

  settings = {ACCESS_CODE: 'x'};
  await p.reload(); await p.fill('#message', 'hi'); await p.press('#message', 'Enter');
  await p.waitForFunction(() => /ANTHROPIC_API_KEY/.test(document.querySelector('#status').textContent));
  assert.deepEqual(errors, []);
  console.log('All site checks passed.');
} finally { await browser.close(); http.close(); http.closeAllConnections(); }
