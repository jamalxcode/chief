import {unfold} from './fakes.mjs';
// Drives the page in Chromium with stand-ins for Claude, the voice and the microphone.
// Run: node test/page.test.mjs [folder for screenshots]
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

import {chromium} from 'playwright';

const root = new URL('../public/', import.meta.url), shots = process.argv[2];
const types = {html:'text/html', css:'text/css', js:'text/javascript', json:'application/json', jpg:'image/jpeg', webp:'image/webp'};
const server = createServer(async (q, r) => {
  const path = q.url === '/' ? 'index.html' : q.url.slice(1);
  try { const body = await readFile(new URL(path, root)); r.setHeader('content-type', types[path.split('.').pop()] ?? 'text/plain'); r.end(body); }
  catch { r.statusCode = 404; r.end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/`;

function fakes() {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const T = window.T = {calls: [], lines: [], on: {}, stopped: 0};
  let chain = Promise.resolve(), gen = 0;
  const tts = {
    onLine: f => { T.on.line = f; }, onPosition: f => { T.on.pos = f; }, soundButton: async () => false,
    add([l]) {
      const g = gen;
      const p = chain.then(async () => {
        if (T.ttsError) throw {code: T.ttsError};
        for (let ms = 0; ms <= l.text.length*20; ms += 100) {
          if (g !== gen) throw {code:'stopped', reason:'stopped'};
          if (!ms) { T.lines.push(l.text); T.on.line({id: l.id, line: 0}); }
          T.on.pos({ms, id: l.id, line: 0}); await wait(100);
        }
        return {playedMs: l.text.length*20};
      });
      chain = p.catch(() => {}); return p;
    },
    async stop() { gen++; T.stopped++; },
  };
  const sample = async (input, {onText, signal}) => {
    T.calls.push(input);
    if (T.sampleError) throw {code: T.sampleError};
    const full = '[surprised] Wait, really? [smile nod] That is <b>brilliant</b> news. [curious] So what happens on Monday morning?';
    onText({text: 'Thinking...'});
    for (let i = 5; i < full.length; i += 9) { await wait(15); if (signal.aborted) throw {code:'aborted'}; onText({text: full.slice(0, i)}); }
    return {text: full, truncated: false};
  };
  const finals = new Set();
  const dictation = {
    start: async () => { T.mic = true; }, stop: async () => { T.mic = false; },
    onPartial: f => { T.partial = text => f({text}); }, onFinal: f => { finals.add(f); return () => finals.delete(f); }, onState: () => {},
  };
  T.final = text => [...finals].forEach(f => f({text}));
  window.claude = {use: async n => ({tts, sample, dictation})[n] ?? null};
}

const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
const errors = [];
async function open(opts = {}, fake = true) {
  const page = await (await browser.newContext({viewport: {width: 1000, height: 760}, ...opts})).newPage();
  page.on('pageerror', e => errors.push(e.message));
  if (fake) await page.addInitScript(fakes);
  await page.goto(url, {waitUntil: 'domcontentloaded'});
  await page.waitForSelector('#stage[data-ready]');
  return page;
}
const state = (p, s) => p.waitForFunction(s => document.body.dataset.state === s, s, {timeout: 25000});
const shot = (p, name) => shots && p.screenshot({path: `${shots}/${name}.png`});

try {
  const p = await open();
  await p.fill('#message', 'I got the job!'); await p.press('#message', 'Enter');
  await state(p, 'speaking');
  assert.equal(await p.textContent('#caption'), 'Wait, really?');
  // The mouth really moves while he talks.
  const seen = await p.evaluate(async () => { const s = new Set(); for (let i = 0; i < 40; i++) { s.add(chiefFace.opening.toFixed(1)); await new Promise(r => setTimeout(r, 25)); } return s.size; });
  assert.ok(seen > 10, `mouth shapes: ${seen}`);
  await shot(p, 'speaking');
  await state(p, 'idle');
  assert.deepEqual(await p.evaluate(() => T.lines), ['Wait, really?', 'That is <b>brilliant</b> news.', 'So what happens on Monday morning?']);
  assert.equal(await p.locator('#log li').count(), 2);
  assert.equal(await p.locator('#log span b').count(), 0, 'reply is text, not markup');

  // Voice in, with the pause ending the turn, and earlier turns sent along.
  await p.click('#mic'); await state(p, 'listening');
  await p.evaluate(() => T.partial('I was so worried'));
  await p.waitForTimeout(500); await shot(p, 'listening');
  await p.evaluate(() => T.final('I was so worried about it'));
  await state(p, 'speaking');
  const sent = await p.evaluate(() => T.calls.at(-1));
  assert.equal(sent.at(-1).content, 'I was so worried about it');
  assert.equal(sent.length, 5);

  // Interrupting stops the voice and goes straight to listening.
  await p.click('#mic'); await state(p, 'listening');
  assert.ok(await p.evaluate(() => T.stopped > 0 && T.mic));
  await p.click('#mic'); await state(p, 'idle');
  assert.match(await p.textContent('#caption'), /didn’t catch/);

  // When the voice is refused he carries on with captions.
  await p.evaluate(() => { T.ttsError = 'rate_limited'; });
  await p.fill('#message', 'hello'); await p.press('#message', 'Enter');
  await state(p, 'speaking'); assert.match(await p.textContent('#no-sound'), /can’t hear Chief/);
  await state(p, 'idle');
  await p.evaluate(() => { T.ttsError = null; T.sampleError = 'rate_limited'; });
  await p.fill('#message', 'hello'); await p.press('#message', 'Enter');
  await state(p, 'speaking'); assert.match(await p.textContent('#status'), /limit/);
  await state(p, 'idle');
  assert.equal(await p.inputValue('#message'), 'hello', 'unanswered message comes back');

  // The conversation survives a reload.
  const turns = await p.locator('#log li').count();
  await p.reload(); await p.waitForSelector('#stage[data-ready]');
  assert.equal(await p.locator('#log li').count(), turns);

  await p.click('#open-panel'); await unfold(p); await shot(p, 'panel');
  if (shots) for (const m of await p.locator('#moods button').all()) {
    await m.click(); await p.waitForTimeout(700);
    await p.screenshot({path: `${shots}/mood-${(await m.textContent()).toLowerCase()}.png`});
  }

  const phone = await open({viewport: {width: 360, height: 700}, colorScheme: 'dark'});
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await phone.waitForTimeout(600); await shot(phone, 'phone-dark');

  // Outside claude.ai he says plainly that he can't think there.
  const plain = await open({}, false);
  await plain.fill('#message', 'hi'); await plain.press('#message', 'Enter');
  await plain.waitForFunction(() => /own site/.test(document.querySelector('#status').textContent));

  // Left open while a newer Chief comes out, the page opens that one by itself, but never while you are writing.
  let newer = false; await plain.route('**/js/version.js*', r => newer ? r.fulfill({contentType: 'text/javascript', body: "export const VERSION = 'a newer one';"}) : r.continue());
  await plain.reload(); await plain.waitForFunction(() => document.body.dataset.state === 'idle'); newer = true;
  await plain.fill('#message', 'half a thought'); await plain.evaluate(() => { window.same = true; document.dispatchEvent(new Event('visibilitychange')); });
  await plain.waitForTimeout(600); assert.equal(await plain.evaluate(() => window.same), true);
  await plain.fill('#message', ''); await plain.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await plain.waitForFunction(() => !window.same && document.body.dataset.state === 'idle');

  // The pitch of his voice is followed up and down, and a sentence that has only begun gets a little more time.
  const heard = await plain.evaluate(async () => {
    const {tune, patience} = await import('/js/services.js'), s = new Float32Array(48000*2); let at = 0;
    for (let i = 0; i < s.length; i++) { at += (120 + 40*Math.sin(i/s.length*2*Math.PI))/48000*2*Math.PI; s[i] = .3*(Math.sin(at) + .5*Math.sin(2*at)); }
    const {pitch, swell} = tune(s, 48000, Array(50).fill(1)), quiet = tune(new Float32Array(48000), 48000, Array(25).fill(0));
    return {up: pitch[12], down: pitch[36], swell: swell[20], quiet: Math.max(...quiet.pitch.map(Math.abs)), waits: ['لما وصلت البيت', 'إذا تبي', 'ولدي نجح بالمدرسة', 'When I got home', 'If you want.'].map(text => patience(text))};
  });
  assert.ok(heard.up > .3 && heard.down < -.3 && heard.swell === 1 && heard.quiet === 0, JSON.stringify(heard)); assert.deepEqual(heard.waits, [1500, 950, 950, 1500, 600]);

  assert.deepEqual(errors, []);
  console.log('All page checks passed.');
} finally { await browser.close(); server.close(); }
