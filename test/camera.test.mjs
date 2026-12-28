// The camera of an opened iPhone Duo comes a quarter turn off in Safari. He finds out from your face which way is up.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const types = {js: 'text/javascript', css: 'text/css', png: 'image/png', wasm: 'application/wasm'}, shots = process.env.SHOTS;
const PAGE = `<!doctype html><link rel="stylesheet" href="/css/site.css"><body data-call="on"><figure id="sight"></figure>
<script>
const im = new Image(), c = document.createElement('canvas'), cam = window.cam = {quarter: 0, who: true}; im.src = '/originals/01-neutral.png';
setInterval(() => { const side = cam.quarter % 2, g = c.getContext('2d'), [w, h] = cam.shape ?? [480, 640]; if (c.width !== (side ? h : w)) { c.width = side ? h : w; c.height = side ? w : h; }
  g.fillStyle = '#889'; g.fillRect(0, 0, 640, 640); g.save(); g.translate(c.width/2, c.height/2); g.rotate(cam.quarter*Math.PI/2); if (cam.who) g.drawImage(im, -170, -180, 340, 340*im.height/im.width || 1); g.restore(); }, 40);
navigator.mediaDevices.getUserMedia = async () => c.captureStream(25);
</script><script type="module">
import {eyes} from '/js/camera.js'; import {watch} from '/js/watch.js';
const e = window.e = eyes(); document.querySelector('#sight').prepend(e.frame); window.faces = [];
let seer; e.onopen = () => { seer?.stop(); seer = watch(e, {at: f => faces.push(f), smile() {}, wave() {}, thumb() {}, left() {}, back() {}}); }; await e.open(); window.ready = true;
</script>`;

test('sideways on an opened iPhone Duo, he turns you upright', async () => {
  const http = createServer(async (q, r) => {
    const path = q.url.split('?')[0]; if (path === '/') { r.setHeader('content-type', 'text/html'); return r.end(PAGE); }
    try { const b = await readFile(new URL((path.startsWith('/originals') ? '..' : '../public') + path, import.meta.url)); r.setHeader('content-type', types[path.split('.').pop()] ?? 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); }
  }).listen(0), url = `http://localhost:${http.address().port}/`;
  const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']});
  try {
    const open = async (width, height, userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Mobile/15E148 Safari/604.1') => {
      const p = await (await browser.newContext({viewport: {width, height}, screen: {width, height}, userAgent})).newPage(); p.on('pageerror', e => console.log('page:', e.message)); return p;
    };
    const p = await open(669, 951), turn = n => p.waitForFunction(n => e.turn === n, n, {timeout: 30000});
    for (const [quarter, right] of [[3, 1], [1, 3], [2, 2]]) {
      await p.goto(url); await p.waitForFunction(() => window.ready); await p.evaluate(q => { localStorage.clear(); cam.quarter = q; }, quarter);
      const from = Date.now(); await turn(right); if (shots) console.log(`${quarter} quarters off: upright after ${Date.now() - from} ms`);
      await p.evaluate(() => { faces.length = 0; }); await p.waitForFunction(() => faces.length > 3); assert.ok(await p.evaluate(() => Math.abs(faces.at(-1).roll) < 20));
      if (shots) { await p.waitForTimeout(200); await p.locator('#sight').screenshot({path: `${shots}/camera-${quarter}.png`}); await p.evaluate(() => { document.body.dataset.call = 'dialing'; }); await p.screenshot({path: `${shots}/dialing-${quarter}.png`}); }
      // What goes to Claude is upright too.
      const [w, h] = await p.evaluate(async () => { const im = new Image(); im.src = 'data:image/jpeg;base64,' + e.look(); await im.decode(); return [im.width, im.height]; }); assert.ok(h > w);
    }
    // Kept for the next call. Leaving the picture doesn't lose it, and once Safari is put right he follows.
    await p.evaluate(() => { cam.quarter = 3; }); await turn(1); await p.reload(); await p.waitForFunction(() => window.ready); assert.equal(await p.evaluate(() => e.turn), 1); await p.evaluate(() => { cam.quarter = 3; });
    await p.evaluate(() => { cam.who = false; }); await p.waitForTimeout(2500); assert.equal(await p.evaluate(() => e.turn), 1); await p.evaluate(() => { cam.who = true; cam.quarter = 0; }); await turn(0);
    // Folded in the middle: nothing is turned. Other phones and Macs are left alone, even if you lie down.
    await p.evaluate(() => { cam.quarter = 3; }); await turn(1); await p.evaluate(() => { cam.quarter = 0; Object.defineProperty(screen, 'width', {value: 382}); }); await p.setViewportSize({width: 382, height: 580}); await turn(0);
    for (const q of [await open(402, 874), await open(1280, 720, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15')]) {
      await q.goto(url); await q.waitForFunction(() => window.ready); await q.evaluate(() => { cam.quarter = 1; }); await q.waitForTimeout(3000); assert.equal(await q.evaluate(() => e.turn), 0);
      if (shots) { await q.evaluate(() => { cam.quarter = 0; }); await q.waitForTimeout(300); await q.locator('#sight').screenshot({path: `${shots}/camera-other-${await q.evaluate(() => innerWidth)}.png`}); }
    }
  } finally { await browser.close(); http.close(); http.closeAllConnections(); }
});
