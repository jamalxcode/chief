// Drives Chief's site in WebKit, Safari's engine, and records what comes out of the speakers.
// By hand only:  node tools/webkit_check.mjs
// Needs Linux with webkit2gtk-driver, xvfb and pulseaudio. It is not Safari itself: a Mac's own
// sound system and Safari's settings are not part of it.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {spawn, execSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {withEleven, install} from '../test/fakes.mjs';
const realFetch = globalThis.fetch, seen = install();
const {default: chief} = await import('../server/index.js');
const wait = ms => new Promise(r => setTimeout(r, ms));

const types = {html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', webp: 'image/webp'};
const http = createServer(async (q, r) => {
  if (q.url.startsWith('/api/')) {
    const c = []; for await (const x of q) c.push(x);
    const a = await chief.fetch(new Request('http://localhost' + q.url, {method: q.method, headers: q.headers, body: c.length ? Buffer.concat(c) : undefined}), withEleven);
    const h = Object.fromEntries(a.headers);
    if (h['set-cookie']) h['set-cookie'] = h['set-cookie'].replace('Secure; ', '');   // plain http here
    r.writeHead(a.status, h); r.end(Buffer.from(await a.arrayBuffer())); return;
  }
  try { const p = q.url === '/' ? 'index.html' : q.url.slice(1); const b = await readFile(new URL('../public/' + p, import.meta.url)); r.setHeader('content-type', types[p.split('.').pop()] ?? 'text/plain'); r.end(b); }
  catch { r.statusCode = 404; r.end(); }
}).listen(0);

const kids = [], run = (cmd, args, env = {}) => { const k = spawn(cmd, args, {env: {...process.env, DISPLAY: ':77', PULSE_SERVER: 'unix:/tmp/chief-pulse', ...env}, stdio: ['ignore', 'pipe', 'ignore']}); kids.push(k); return k; };
run('Xvfb', [':77', '-screen', '0', '1280x900x24']);
run('pulseaudio', ['-n', '--exit-idle-time=-1', '--daemonize=no', '-L', 'module-native-protocol-unix socket=/tmp/chief-pulse auth-anonymous=1', '-L', 'module-null-sink sink_name=out']);
await wait(1500);
run('WebKitWebDriver', ['--port=4477']);
// Loudness of the speakers, ten times a second.
const heard = []; let rest = Buffer.alloc(0);
run('parec', ['-d', 'out.monitor', '--format=s16le', '--rate=16000', '--channels=1', '--latency-msec=50']).stdout.on('data', d => {
  rest = Buffer.concat([rest, d]);
  for (; rest.length >= 3200; rest = rest.subarray(3200)) { let s = 0; for (let i = 0; i < 3200; i += 2) s += (rest.readInt16LE(i)/32768)**2; heard.push({at: Date.now(), loud: Math.sqrt(s/1600)}); }
});
const soundSince = t => heard.filter(h => h.at > t && h.loud > .01).length/10;
await wait(1000);

const wd = async (method, path, body) => { const r = await realFetch('http://127.0.0.1:4477' + path, {method, body: body && JSON.stringify(body)}); const {value} = await r.json(); if (value?.error) throw Error(value.message || value.error); return value; };
let s;
try {
  const {sessionId} = await wd('POST', '/session', {capabilities: {alwaysMatch: {'webkitgtk:browserOptions': {binary: execSync('ls /usr/lib/*/webkit2gtk-4.1/MiniBrowser').toString().trim(), args: ['--automation']}}}});
  s = '/session/' + sessionId;
  const js = (script, ...args) => wd('POST', s + '/execute/sync', {script, args});
  const el = async q => Object.values(await wd('POST', s + '/element', {using: 'css selector', value: q}))[0];
  const click = async q => wd('POST', `${s}/element/${await el(q)}/click`, {});
  const type = async (q, text) => wd('POST', `${s}/element/${await el(q)}/value`, {text});
  const until = async (script, what) => { for (let i = 0; i < 150; i++) { if (await js(script)) return; await wait(100); } throw Error(`Never: ${what}. State ${await js('return document.body.dataset.state')}; ${await js('return document.querySelector("#talk").innerText')}`); };
  const state = x => until(`return document.body.dataset.state === '${x}'`, x);

  await wd('POST', s + '/url', {url: `http://localhost:${http.address().port}/`});
  console.log(await js('return navigator.userAgent'));
  await js(`MediaDevices.prototype.getUserMedia = async want => { window.want = want;
    const c = new AudioContext(), out = c.createMediaStreamDestination(), hum = c.createOscillator(), voice = window.voiceLevel = c.createGain();
    voice.gain.value = .0005; hum.connect(voice).connect(out); hum.start(); return out.stream; };`);
  seen.ears = true;
  await until('return !document.querySelector("#gate").hidden', 'the access code');
  await type('#code', withEleven.ACCESS_CODE);
  let t = Date.now(); await click('#enter');
  await state('listening');
  console.log('microphone asked for:', JSON.stringify(await js('return window.want')));
  assert.ok(soundSince(t) > .8, 'he speaks first, aloud');

  // No press after the code: speak, and he must be heard.
  for (const turn of [1, 2]) {
    t = Date.now();
    await js('voiceLevel.gain.value = .3; setTimeout(() => voiceLevel.gain.value = .0005, 900)');
    await state('speaking'); await state('listening');
    console.log(`turn ${turn}: ${soundSince(t).toFixed(1)} s of sound from the speakers`);
    assert.ok(soundSince(t) > 1);
  }
  assert.equal(await js('return document.querySelector("#no-sound").hidden'), true);

  t = Date.now(); await click('#open-panel'); await click('#menu-settings summary'); await click('#test-sound');
  await until('return /Page:/.test(document.querySelector("#sound-report").textContent)', 'the sound report');
  console.log(await js('return document.querySelector("#sound-report").textContent'));
  assert.ok(soundSince(t) > .8);
  console.log('All WebKit checks passed.');
} catch (e) { console.log(e.stack); process.exitCode = 1; }
finally { if (s) await wd('DELETE', s).catch(() => {}); kids.forEach(k => k.kill()); http.close(); http.closeAllConnections(); }
