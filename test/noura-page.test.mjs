// Noura's own page, in Chromium with the real server and fake outside services: a talk in Arabic and English in her
// voice, kept apart from Chief's.  Run: node test/noura-page.test.mjs [folder for screenshots]
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {env, withEleven, install, talks} from './fakes.mjs';
const seen = install();
const {default: site} = await import('../server/index.js');

const types = {html:'text/html', css:'text/css', js:'text/javascript', json:'application/json', webmanifest:'application/json', png:'image/png', webp:'image/webp'};
const file = async path => { const name = path === '/' ? 'index.html' : path.slice(1); try { return new Response(await readFile(new URL('../public/' + name, import.meta.url)), {headers: {'content-type': types[name.split('.').pop()] ?? 'text/plain'}}); } catch { return new Response('', {status: 404}); } };
const settings = {...withEleven, ASSETS: {fetch: u => file(new URL(u).pathname)}};
const missing = [], asked = [];
const http = createServer(async (q, r) => {
  // As Cloudflare does: a file if there is one, or else the server.
  const {pathname} = new URL(q.url, 'http://localhost'), body = await new Promise(d => { const c = []; q.on('data', x => c.push(x)).on('end', () => d(Buffer.concat(c))); });
  if (pathname.startsWith('/api/')) asked.push({path: q.url, from: new URL(q.headers.referer).pathname});
  let a = pathname.startsWith('/api/') ? null : await file(pathname);
  if (!a?.ok) a = await site.fetch(new Request('http://localhost' + q.url, {method: q.method, headers: q.headers, body: body.length ? body : undefined}), settings);
  if (a.status === 404) missing.push(pathname);
  r.writeHead(a.status, Object.fromEntries(a.headers)); if (a.body) for await (const c of a.body) r.write(c); r.end();
}).listen(0);
const url = `http://localhost:${http.address().port}`, browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']});
const errors = [], shots = process.argv[2];
try {
  const context = await browser.newContext({locale: 'en-US', viewport: {width: 1100, height: 800}}), p = await context.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(url + '/noura', {waitUntil: 'domcontentloaded'});
  await p.waitForSelector('#gate:not([hidden])');
  assert.equal(await p.title(), 'Noura'); assert.equal(await p.textContent('h1'), 'Noura'); assert.match(await p.textContent('#caption'), /I’m Noura/);
  await p.fill('#code', env.ACCESS_CODE); await p.press('#code', 'Enter'); await p.waitForSelector('#form:not([hidden])');
  await p.waitForSelector('#stage[data-ready]', {timeout: 30000});
  assert.equal(await p.evaluate(() => chiefFace.who.name), 'Noura');
  const answer = async (words, reply) => {
    seen.reply = reply; const n = talks(seen).length;
    await p.fill('#message', words); await p.press('#message', 'Enter');
    await p.waitForFunction(() => document.body.dataset.state === 'speaking', null, {timeout: 30000});
    await p.waitForFunction(() => ['idle', 'listening'].includes(document.body.dataset.state), null, {timeout: 60000});
    return talks(seen)[n].body;
  };
  const first = await answer('شلونج نورة؟', '[smile] زينة الحمد لله! [amused] للحين أدور شغل. [remember: اسمه مرزوق]');
  assert.match(first.system[0].text, /^You are Noura Labib/); assert.match(first.system[1].text, /backdrop/); assert.doesNotMatch(first.system[1].text, /Qadsia|fish/);
  if (shots) await p.screenshot({path: shots + '/noura.png'});
  const second = await answer('How should I start a hard email?', '[thinking] With what you need from them. [smile] Then the reason.');
  assert.ok(second.messages.some(m => /زينة الحمد لله/.test(m.content)), 'she remembers what was said'); assert.match(second.system[1].text, /مرزوق/);
  assert.ok(seen.eleven.length); for (const {url} of seen.eleven) assert.match(url, /KxMRrXEjbJ6kZ93yT3fq/, 'never his voice');
  assert.equal(seen.claude.filter(c => /made-up daily life/.test(JSON.stringify(c.body.system ?? ''))).length, 0, 'his daily life is not hers');
  const kept = await p.evaluate(() => Object.keys(localStorage)); assert.ok(kept.includes('noura.history')); assert.ok(!kept.includes('chief.history') && !kept.includes('chief.notes'), kept.join());
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => !e.children.length && !['SCRIPT', 'STYLE'].includes(e.tagName) && /\bchief\b/i.test(e.textContent + (e.placeholder ?? '') + (e.ariaLabel ?? ''))).map(e => e.id || e.textContent)), [], 'his name is nowhere on her page');

  // Letters one by one: the voice gets commas and no direction to go slowly, and the player waits between them.
  seen.gaps = true; const from = seen.eleven.length;
  await p.evaluate(() => { window.stops = []; const pause = HTMLMediaElement.prototype.pause, play = HTMLMediaElement.prototype.play; let at = 0; HTMLMediaElement.prototype.pause = function () { if (!this.paused && this.currentTime) at = performance.now(); return pause.call(this); }; HTMLMediaElement.prototype.play = function () { if (at && this.currentTime) stops.push({ms: performance.now() - at, at: this.currentTime}); at = 0; return play.call(this); }; window.lips = []; const mouth = chiefFace.mouth; chiefFace.mouth = () => { const m = mouth(); if (m) lips.push(Object.keys(m.photos).length ? 1 : 0); return m; }; });
  await answer('قولي الحروف شوي شوي', '[calm slow] ألف... باء... تاء... طاء... ظاء... فاء...'); seen.gaps = false;
  const letters = seen.eleven.slice(from).map(e => e.body.text).filter(l => /طاء/.test(l)); assert.deepEqual(letters, ['ألف، باء، تاء، طاء، ظاء، فاء.']);
  const {stops, lips} = await p.evaluate(() => ({stops, lips})); assert.equal(stops.length, 5, JSON.stringify(stops)); for (const {ms} of stops) assert.ok(ms > 450 && ms < 900, String(ms));
  assert.ok(lips.filter((l, i) => l && !lips[i - 1]).length >= 6, 'her lips open again for each');

  // She changes language when asked, and goes on hearing that one.
  await p.evaluate(() => document.querySelectorAll('#panel details').forEach(d => { d.open = true; }));
  for (const [ask, say, code] of [['Speak Chinese with me', '[smile] 好的，我们说中文吧。 [hear: zh]', 'zh-CN'], ['Can we do Filipino?', '[smile] Sige, mag-Filipino tayo! [hear: fil]', 'fil-PH'], ['اردو میں بات کریں؟', '[smile] جی بالکل، شروع کرتے ہیں۔ [hear: ur]', 'ur-PK']]) {
    await answer(ask, say); assert.equal(await p.evaluate(() => JSON.parse(localStorage['noura.hears'])), code);
  }
  assert.equal(await p.locator('#languages button').count(), 12);

  // Long words don't move her picture: they go along inside their own two lines.
  const place = () => p.evaluate(() => { const {top, height} = document.querySelector('#stage canvas').getBoundingClientRect(), c = document.querySelector('#caption'); return {top, height, words: c.clientHeight, more: c.scrollHeight - c.clientHeight}; }), short = await place();
  await p.evaluate(() => { window.moved = 0; document.querySelector('#caption').addEventListener('scroll', () => { moved = Math.max(moved, document.querySelector('#caption').scrollTop); }); });
  await answer('عطيني كلمات طويلة وايد مع كل حرف '.repeat(6), '[smile] ' + 'عندي لك كلمات وايد حلوة عن البحر والسوق والديوانية '.repeat(8) + 'وبس.'); const long = await place();
  assert.ok(long.more > 20, 'longer than its place'); assert.deepEqual([long.top, long.height, long.words], [short.top, short.height, short.words]); assert.ok(await p.evaluate(() => moved) > 20, 'and moves along with her voice');

  // A line that keeps coming, though it takes more than 8 seconds in all, is asked for once and heard.
  seen.trickle = 4800; const before = seen.eleven.length; await p.evaluate(() => { lips.length = 0; }); await answer('شنو أخبارج؟', '[smile] الحمد لله تمام، وانت شلونك اليوم.'); seen.trickle = 0;
  assert.equal(seen.eleven.slice(before).filter(e => /الحمد لله/.test(e.body.text)).length, 1, 'asked for once'); assert.ok(await p.evaluate(() => lips.some(l => l)), 'and said');

  // Chief's page, in the same browser: himself, with no trace of her.
  const his = await context.newPage(); his.on('pageerror', e => errors.push(e.message)); const n = talks(seen).length, spoken = seen.eleven.length;
  await his.goto(url, {waitUntil: 'domcontentloaded'}); await his.waitForSelector('#form:not([hidden])');
  assert.equal(await his.title(), 'Chief'); assert.equal(await his.evaluate(() => chiefFace.who.name), 'Chief'); assert.equal(await his.locator('a[href*=noura]').count(), 0);
  seen.reply = '[smile] هلا والله!'; await his.fill('#message', 'هلا'); await his.press('#message', 'Enter');
  await his.waitForFunction(() => /هلا والله/.test(document.querySelector('#caption').textContent), null, {timeout: 30000});
  const body = talks(seen)[n].body; assert.match(body.system[0].text, /^You are Chief/); assert.doesNotMatch(JSON.stringify([body.system, body.messages]), /مرزوق|Noura/);
  assert.ok(seen.eleven.slice(spoken).some(e => /KylrHp6ZWnFm3rme6tlU/.test(e.url)), 'he has his own voice');
  // Every request says whose page it came from, so neither can be given the other's voice.
  for (const {path, from} of asked) assert.equal(/\?self=noura$/.test(path), from === '/noura', `${path} from ${from}`);
  assert.ok(new Set(asked.map(a => a.from)).size === 2);

  // Her page in Arabic.
  await p.evaluate(() => localStorage.setItem('noura.page', '"ar"')); await p.reload(); await p.waitForSelector('#form:not([hidden])');
  assert.equal(await p.getAttribute('#message', 'aria-label'), 'رسالة إلى نورة'); assert.doesNotMatch(await p.evaluate(() => document.body.textContent), /چيف/);
  assert.deepEqual(missing.filter(m => !/favicon/.test(m)), []); assert.deepEqual(errors, []);
  console.log('Noura’s page: all good');
} finally { await browser.close(); http.close(); }
