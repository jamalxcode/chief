// Watches Chief through a whole conversation and stops an update that would break his face.
// It steps his clock through listening, thinking, talking, moods, glances and blinks at the size of a large
// Mac window, and measures every frame: torn or folded skin, a pinched neck, holes the room shows through,
// eyes that don't match or go white, and sudden jumps. Pictures of the worst moments go to the folder given.
//   node tools/face_check.mjs [folder for pictures] [another copy of public/ to check]
import {createServer} from 'node:http';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

// With NOURA=1 it is Noura's page that is watched instead of his.
const NOURA = !!process.env.NOURA;
const TYPES = {html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', webp: 'image/webp'};

// How far each measure may go. They were set from a face that looks right, and turn away the two versions
// of 27 December 2026 that didn't: the one with the pinched neck, and the one with mismatched eyes.
export const LIMITS = {
  folded: {most: 0, says: 'skin folded over itself'},
  neck: {least: .92, says: 'neck pinched, against its width at rest'},
  holes: {most: 40, says: 'holes in him that the room shows through, in pixels'},
  uneven: {most: 1.25, says: 'one eye open wider than the other'},
  white: {least: .21, says: 'eyes with too little iris in them'},
  jump: {most: 7, says: 'his head jumping between two frames'},
};

const TALK = [
  ['listening', 'soft', 2.5], ['thinking', 'thinking', 2.5],
  ['speaking', 'smile', 'هلا والله! شلونك اليوم؟ وايد مشتاقين لك.'], ['listening', 'curious', 3], ['listening', 'surprised', 1.5], ['thinking', 'thinking', 3],
  ['speaking', 'surprised', 'Wait, really? You got the job?', 'strong'], ['speaking', 'laugh', 'لا والله! عاد هذي ما تنبلع.', 'strong'], ['listening', 'smile', 3], ['idle', 'soft', 4],
  ['speaking', 'concern', 'أوف، الله يعينك. إنت فيك شي؟'], ['listening', 'concern', 3], ['thinking', 'thinking', 2, 'strong'],
  ['speaking', 'skeptical', 'Five minutes? You always say five minutes, my friend.'], ['speaking', 'amused', 'شدعوة، هذا سؤال؟ مچبوس طبعاً، ولا تنسى الدقوس.'], ['listening', 'smile', 2],
  ['speaking', 'serious', 'Послушай, это важно. Я бы сначала позвонил врачу.'], ['speaking', 'curious', 'Alors, qu’est-ce que tu vas faire maintenant ?', 'slight'], ['idle', 'neutral', 3], ['thinking', 'soft', 2.5],
  ['speaking', 'laugh', 'მართლა? ეს რა კარგი ამბავია!'], ['listening', 'soft', 3],
];

// Runs in the page.
async function watch({talk, seed, sheet}) {
  const {visemes, shapeAt} = await import('/js/visemes.js');
  const f = window.chiefFace, m = f.mesh, gl = f.gl;
  let a = seed; Math.random = () => { a = a*16807 % 2147483647; return a/2147483647; };
  let t = performance.now() + 1e4; performance.now = () => t;
  const frame = f.frame.bind(f); f.frame = () => {};           // only this script moves his clock
  // The room turns pure green, so whatever is green is not him.
  f.behind = () => { gl.clearColor(0, 1, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); };
  const w = f.canvas.width, h = f.canvas.height, px = new Uint8Array(w*h*4);
  let looking = false; const real = [gl.drawElements, gl.drawArrays].map(d => d.bind(gl));
  gl.drawElements = (...x) => looking && real[0](...x); gl.drawArrays = (...x) => looking && real[1](...x);
  const at = (x, y) => [(x*(f.shown ?? f.view)[0] + (f.shown ?? f.view)[2] + 1)/2*w, (y*(f.shown ?? f.view)[1] + (f.shown ?? f.view)[3] + 1)/2*h];       // from the bottom, as pixels are read
  const rings = new Set([...m.eyes.flatMap(e => [...e.up, ...e.low]), ...m.lipUp, ...m.lipLow]);
  const area = (p, [i, j, k]) => (p[j*2] - p[i*2])*(p[k*2+1] - p[i*2+1]) - (p[k*2] - p[i*2])*(p[j*2+1] - p[i*2+1]);
  // Skin around the mouth and eyes closes on purpose; everything else must keep facing out. The photo's top edge is
  // only backdrop, which is cut away.
  const flat = Float32Array.from(m.base.flat ? m.base.flat() : m.base), skin = [];
  const T = Array.isArray(m.tri[0]) ? m.tri : Array.from({length: m.tri.length/3}, (_, i) => m.tri.slice(i*3, i*3 + 3));
  const nearMouth = i => m.lipUp.some(l => Math.hypot(flat[i*2] - flat[l*2], flat[i*2+1] - flat[l*2+1]) < 24);
  for (const tri of T) if (!tri.some(i => rings.has(i) || nearMouth(i) || flat[i*2+1] < 1) && Math.abs(area(flat, tri)) > 12) skin.push([tri, Math.sign(area(flat, tri))]);
  const green = i => px[i*4+1] > 150 && px[i*4] < 110 && px[i*4+2] < 110;
  const steady = [4, 10, 234, 454];        // nose, brow, ears

  const look = () => {
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const P = f.posed, chin = at(P[152*2], P[152*2+1]), top = at(P[10*2], P[10*2+1]), size = top[1] - chin[1];
    let neck = 1e9, holes = 0;
    for (let y = Math.round(chin[1] - size*.16); y < top[1]; y += 2) {
      if (y < 0) continue;
      let l = Math.round(chin[0]), r = l; const row = y*w;
      // From the outside in, so a hole inside him counts as a hole.
      l = Math.max(0, Math.round(chin[0] - size*.75)); r = Math.min(w - 1, Math.round(chin[0] + size*.75));
      while (l < r && green(row + l)) l++; while (r > l && green(row + r)) r--;
      if (y < chin[1] - size*.02 && y > chin[1] - size*.1) neck = Math.min(neck, r - l);
      const inset = (r - l)*.09;               // loose hairs at the edge are fine
      for (let x = Math.ceil(l + inset); x < r - inset; x++) if (px[(row + x)*4+1] > px[(row + x)*4]*1.25 + 25) holes++;
    }
    // How much of each open eye is dark.
    let white = 1;
    for (const e of m.eyes) {
      let dark = 0, all = 0;
      for (let k = 2; k < 7; k++) for (let s = .15; s < .9; s += .05) {
        const [ux, uy] = [P[e.up[k]*2], P[e.up[k]*2+1]], [lx, ly] = [P[e.low[k]*2], P[e.low[k]*2+1]], [x, y] = at(ux + (lx - ux)*s, uy + (ly - uy)*s), i = (Math.round(y)*w + Math.round(x))*4;
        all++; if (px[i] + px[i+1] + px[i+2] < (f.who?.iris ?? 240)) dark++;
      }
      white = Math.min(white, dark/all);
    }
    return {neck: neck/size, holes, white};
  };

  let shut = [0, 0], still = 0; const draw = f.draw.bind(f);
  f.draw = q => { shut = [q.shutL, q.shutR]; return draw(q); };
  const eye = e => {
    const P = f.posed, n = e.up.length - 1, [x0, y0, x1, y1] = [P[e.up[0]*2], P[e.up[0]*2+1], P[e.up[n]*2], P[e.up[n]*2+1]], long = Math.hypot(x1 - x0, y1 - y0);
    let open = 0; for (let k = 2; k < 7; k++) open += Math.hypot(P[e.low[k]*2] - P[e.up[k]*2], P[e.low[k]*2+1] - P[e.up[k]*2+1])/5;
    return open/long;
  };
  const settle = n => { for (let i = 0; i < n; i++) { t += 16.7; looking = i === n - 1; frame(t); } };
  f.mouth = () => null; f.mode = 'idle'; f.express('neutral'); settle(150);
  const rest = look(), worst = {}, seen = [];
  const note = (k, v, what) => { const w = worst[k] ??= {v, what, n: 0}; const less = k === 'neck' || k === 'white'; if (less ? v < w.v : v > w.v) Object.assign(w, {v, what}); };

  let old = null, count = 0;
  for (const [mode, mood, said, level] of talk) {
    f.mode = mode; f.express(mood, level);
    const line = typeof said === 'string' ? visemes(said) : null, long = line ? line.total*70 + 250 : said*1000, from = t;
    f.mouth = () => { if (!line) return null; const ms = t - from; return ms < line.total*70 ? {...shapeAt(line, ms/70), force: .55 + .45*Math.sin(ms/90)} : null; };
    if (mode !== 'listening' && count % 2) f.glance(1100);
    let i = 0;
    for (; t - from < long; i++) {
      t += 16.7; count++;
      if (line && i % 55 === 30) f.accent();
      if (i % 70 === 45) f.gesture(['nod', 'shake', 'shrug', 'down', 'lean', 'back'][count % 6], 1, count % 6 > 2);
      if (i === 10 && mood === 'laugh') f.chuckle(1500); if (i === 10 && mood === 'concern') f.sigh();
      if (i % 90 === 70) f.blink();
      if (mode === 'listening' && i % 40 < 25) f.hearing(.6);
      // In half the talk you are on camera, moving about, and he follows you to the edges.
      f.see?.(...count % 1400 < 700 ? [Math.sin(count/47)*1.3, Math.sin(count/31)*1.2] : [null]);
      if (count % 500 === 250) f.look(...[[.8, 1, 1700], [-1, .1, 2200], [1, -.2, 1400]][count/500 % 3 | 0]);     // a sip, or something in the room
      looking = count % 9 === 0; frame(t);
      const P = f.posed, what = `${mood} while ${mode}, ${((t - from)/1000).toFixed(1)} s in`;
      let folded = 0; for (const [tri, side] of skin) if (area(P, tri)*side < -2) folded++;
      note('folded', folded, what);
      if (old) note('jump', Math.max(...steady.map((v, j) => Math.hypot(P[v*2] - old[j*2], P[v*2+1] - old[j*2+1]))), what);
      old = steady.flatMap(v => [P[v*2], P[v*2+1]]);
      still = Math.max(...shut) < .02 ? still + 1 : 0;
      const [L, R] = m.eyes.map(eye);
      if (still > 3 && mood !== 'skeptical') note('uneven', Math.max(L/R, R/L), what);
      if (!looking) continue;
      const now = look();
      note('neck', now.neck/rest.neck, what); note('holes', now.holes, what);
      if (still > 3 && mood !== 'laugh') note('white', now.white, what);
      if (sheet && count % 63 === 0) {
        const c = document.createElement('canvas'); c.width = c.height = 300;
        const [cx, cy] = at(256, 230), S = h*.92; c.getContext('2d').drawImage(f.canvas, cx - S/2, h - cy - S/2, S, S, 0, 0, 300, 300);
        seen.push({what, picture: c.toDataURL('image/jpeg', .85)});
      }
    }
  }
  const all = document.createElement('canvas'), wide = 8; all.width = wide*300; all.height = Math.ceil(seen.length/wide)*300; const x = all.getContext('2d'); x.font = '15px sans-serif';
  for (const [i, s] of seen.entries()) { const im = new Image(); im.src = s.picture; await im.decode(); x.drawImage(im, i%wide*300, (i/wide|0)*300); x.fillStyle = '#000'; x.fillText(s.what, i%wide*300 + 6, (i/wide|0)*300 + 18); }
  f.gl = null;
  return {worst, frames: count, sheet: seen.length ? all.toDataURL('image/jpeg', .85) : null};
}

export async function check({root = new URL('../public/', import.meta.url), seed = 7, sheet = false} = {}) {
  const http = createServer(async (q, r) => {
    const path = q.url === '/' ? 'index.html' : q.url.slice(1).split('?')[0];
    try { const b = NOURA && path === 'index.html' ? (await readFile(new URL(path, root), 'utf8')).replace('<html ', '<html data-self="noura" ') : await readFile(new URL(path, root)); r.setHeader('content-type', TYPES[path.split('.').pop()] ?? 'text/plain'); r.end(b); } catch { r.statusCode = 404; r.end(); }
  }).listen(0);
  const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  try {
    const p = await browser.newPage({viewport: {width: 1728, height: 950}}), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(`http://localhost:${http.address().port}/`);
    await p.waitForFunction(() => window.chiefFace?.view && chiefFace.all, null, {timeout: 60000});
    await p.evaluate(async () => { await chiefFace.all; await chiefFace.sit('day'); });
    const {worst, frames, sheet: picture} = await p.evaluate(watch, {talk: TALK, seed, sheet});
    const faults = Object.entries(LIMITS).filter(([k, l]) => !(worst[k] && (l.most === undefined || worst[k].v <= l.most) && (l.least === undefined || worst[k].v >= l.least)))
      .map(([k, l]) => `${l.says}: ${worst[k]?.v.toFixed(2)} (limit ${l.most ?? l.least}), ${worst[k]?.what}`);
    return {worst, frames, picture, faults: [...faults, ...errors.map(e => 'page error: ' + e)]};
  } finally { await browser.close(); http.close(); http.closeAllConnections(); }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , folder, root] = process.argv;
  // The same talk twice, with his small habits falling at other moments the second time.
  let bad = false;
  for (const seed of [7, 5555]) {
    const {worst, frames, picture, faults} = await check({seed, sheet: folder && seed === 7, ...(root && {root: pathToFileURL(resolve(root) + '/')})});
    if (picture) { await mkdir(folder, {recursive: true}); await writeFile(`${folder}/face.jpg`, Buffer.from(picture.split(',')[1], 'base64')); }
    console.log(`Watched ${frames} frames.`);
    for (const [k, {v, what}] of Object.entries(worst)) console.log(`  ${k.padEnd(7)} ${v.toFixed(2).padStart(7)}   ${what}`);
    if (faults.length) { bad = true; console.log('His face is not right:\n- ' + faults.join('\n- ')); }
  }
  if (bad) process.exit(1);
  console.log('His face is fine all the way through.');
}
