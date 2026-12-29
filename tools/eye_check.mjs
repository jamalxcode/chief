// Measures Chief's eyes against real people's: how often and how fast he blinks, how long he looks at you and away,
// how fast his eyes jump, how alike they open, and whether his head goes with his voice.
//   node tools/eye_check.mjs [another copy of public/ to measure]
// Real people, from what has been published:
// - Blinks: about 17 a minute at rest and 26 while talking, with wide differences (Bentivoglio and others, 1997).
// - A blink: shut in 76 ms, closed for 58, 97% open again 299 ms after it began (Kwon and others, 2013; blinks on purpose).
//   Ours average 380 to 415, since the longer blinks that go with a nod count too.
// - Looking: while talking, 3.1 s at the other person and 0.9 s away; while listening, 7.9 s and 0.4 s. A jump of A
//   degrees takes about 25 + 2.4 A ms (Lee, Badler and Badler, Eyes Alive, 2002).
// - Two men talking, measured in a filmed interview: about 20 and 40 blinks a minute, often 1 to 1.5 s apart; heads nearly
//   still (under .06 of a face a second) about 5% of the time talking and 24 to 44% quiet. Chief aims for the calmer man, and stays a little
//   calmer still: following a face in a film shakes a bit by itself, so 5% is likely too low.
// - Pitch: head movement goes with most of its rise and fall (Munhall and others, 2004).
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

// With NOURA=1 it is Noura's page that is watched instead of his.
const NOURA = !!process.env.NOURA;
const TYPES = {html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', webp: 'image/webp'};
// What passes, wide enough for one person to differ from the next.
export const PEOPLE = {
  'blinks a minute, talking': [15, 27, 20], 'blinks a minute, listening': [9, 26, 17], 'ms to shut': [55, 100, 76], 'ms closed': [30, 90, 58], 'ms until 97% open': [240, 430, 299],
  's looking at you, talking': [1.8, 6, 3.1], 's looking away, talking': [.4, 1.5, .9], 's looking at you, listening': [4, 16, 7.9], 's looking away, listening': [.2, .8, .4],
  'ms for a jump of the eyes': [25, 90, 45], 'one eye open more than the other, in %': [0, 12, 5], 'head with the pitch, 0 to 1': [.4, .97, .8],
  'blinks under 1.6 s after the last, in %': [15, 60, 35], '% of the time his head is nearly still, talking': [0, 36, 5], '% of the time his head is nearly still, listening': [25, 80, 35],
};

async function measure() {
  const f = window.chiefFace, m = f.mesh, gl = f.gl; await f.all;
  let a = 7; Math.random = () => { a = a*16807 % 2147483647; return a/2147483647; };
  let t = performance.now() + 1e4; performance.now = () => t; const frame = f.frame.bind(f); f.frame = () => {}; gl.drawElements = gl.drawArrays = () => {};
  const draw = f.draw.bind(f); let q; f.draw = x => { q = x; return draw(x); };
  const {visemes, shapeAt} = await import('/js/visemes.js'), line = visemes('هلا والله! شلونك اليوم؟ وايد مشتاقين لك. شنو سويت اليوم مع الربع؟');
  const STEP = 1000/120, all = {speaking: [], listening: []};
  const open = e => { const P = f.posed, n = e.up.length - 1; let o = 0; for (let k = 2; k < 7; k++) o += Math.hypot(P[e.low[k]*2] - P[e.up[k]*2], P[e.low[k]*2+1] - P[e.up[k]*2+1])/5; return o/Math.hypot(P[e.up[n]*2] - P[e.up[0]*2], P[e.up[n]*2+1] - P[e.up[0]*2+1]); };
  f.near = true; f.resize();
  for (let turn = 0; turn < 40; turn++) {
    const mode = turn % 2 ? 'speaking' : 'listening', from = t, row = all[mode]; f.mode = mode; f.express(['soft', 'smile', 'curious', 'amused'][turn % 4]);
    const pitch = x => Math.sin(x/390)*.6 + Math.sin(x/170 + turn)*.3;
    f.mouth = () => { if (mode !== 'speaking') return null; const x = t - from, on = Math.sin(x/700) > -.7; return {...shapeAt(line, x/70 % line.total), force: on ? .7 : 0, sway: {pitch: pitch(x), swell: on ? .7 : .1}}; };
    let said = t + 600, leant = t + 500;
    while (t - from < 15000) { t += STEP; if (mode === 'speaking' && t > said) { if (Math.random() < .5) f.blink(); said = t + 2000 + Math.random()*2500; } if (mode === 'speaking' && t > leant) { f.accent(); leant = t + 900 + Math.random()*1400; } frame(t); if (t - from > 1200) row.push({t, turn, shut: Math.max(q.shutL, q.shutR), x: Math.asin(f.now.gx*6/8.8*5.9/12)*57.3, y: Math.asin(f.now.gy*3/8.8*5.9/12)*57.3, L: open(m.eyes[0]), R: open(m.eyes[1]), nod: q.nod, down: f.now.gy > .05, hx: f.posed[2], hy: f.posed[3], tall: Math.abs(f.posed[21] - f.posed[305]), pitch: mode === 'speaking' ? pitch(t - from) : 0}); }
  }
  const mean = v => v.reduce((x, y) => x + y, 0)/Math.max(1, v.length), out = {}, close = [], shuts = [], closeds = [], opens = [], jumps = [];
  for (const [mode, name] of [['speaking', 'talking'], ['listening', 'listening']]) {
    const row = all[mode], with_ = [], away = []; let blinks = 0, since = row[0].t, was = false, last = 0;
    for (let i = 1; i < row.length; i++) {
      const p = row[i - 1], r = row[i]; if (r.turn !== p.turn) { since = r.t; was = false; continue; }
      if (p.shut < .5 && r.shut >= .5) {
        blinks++; if (last && row[i - Math.round((r.t - last)/STEP)]?.turn === r.turn) close.push(r.t - last < 1600 ? 1 : 0); last = r.t; let s = i, e = i; while (s > 1 && row[s - 1].shut > .02 && row[s - 1].shut < row[s].shut) s--;
        let c = i; while (row[c]?.shut < .97 && c - i < 30) c++; let d = c; while (row[d]?.shut >= .97) d++; e = d; while (row[e]?.shut > .03 && e - d < 90) e++;
        if (row[e]?.turn === r.turn && !row[s].down && !row[e].down && row[c].shut >= .97 && e - d < 90) { shuts.push((c - s)*STEP); closeds.push((d - c)*STEP); opens.push((e - s)*STEP); }
      }
      const off = Math.hypot(r.x, r.y) > (was ? 3 : 5);
      if (off !== was) { (was ? away : with_).push((r.t - since)/1000); since = r.t; was = off; }
    }
    let calm = 0, seen = 0; for (let i = 5; i < row.length; i += 5) if (row[i].turn === row[i - 5].turn) { seen++; if (Math.hypot(row[i].hx - row[i - 5].hx, row[i].hy - row[i - 5].hy)/row[i].tall/(5*STEP/1000) < .06) calm++; }
    out['% of the time his head is nearly still, ' + name] = 100*calm/seen;
    out['blinks a minute, ' + name] = blinks/(row.length*STEP/60000); out['s looking at you, ' + name] = mean(with_.filter(s => s > .15)); out['s looking away, ' + name] = mean(away.filter(s => s > .1));
    for (let i = 12; i < row.length - 12; i++) { const d = Math.abs(row[i + 11].x - row[i - 1].x); if (d > 5 && row[i].turn === row[i - 12].turn && Math.abs(row[i].x - row[i - 1].x) > .1*d && Math.abs(row[i - 1].x - row[i - 2].x) < .02*d) { let e = i; while (Math.abs(row[e].x - row[i - 1].x) < .85*d) e++; jumps.push((e - i + 1)*STEP); i += 12; } }
  }
  const still = [...all.speaking, ...all.listening].filter(r => r.shut < .02), S = all.speaking, at = 20;
  out['blinks under 1.6 s after the last, in %'] = 100*mean(close);
  Object.assign(out, {'ms to shut': mean(shuts), 'ms closed': mean(closeds), 'ms until 97% open': mean(opens), 'ms for a jump of the eyes': mean(jumps), 'one eye open more than the other, in %': mean(still.map(r => Math.abs(r.L/r.R - 1)))*100});
  const cor = (x, y) => { const p = mean(x), q = mean(y); return x.reduce((s, v, i) => s + (v - p)*(y[i] - q), 0)/Math.sqrt(x.reduce((s, v) => s + (v - p)**2, 0)*y.reduce((s, v) => s + (v - q)**2, 0)); };
  // Against its own second or so, since slow changes of pose are not the voice's.
  const near = S.map((r, i) => i > 150 && i < S.length - 150 && S[i - 150].turn === S[i + 150].turn ? r.nod - (S[i - 150].nod + S[i + 150].nod + S[i - 75].nod + S[i + 75].nod)/4 : null), tune = S.map((r, i) => near[i] === null ? null : r.pitch - (S[i - 150].pitch + S[i + 150].pitch + S[i - 75].pitch + S[i + 75].pitch)/4), keep = near.map((_, i) => i).filter(i => near[i] !== null && near[i + 12] !== undefined && near[i + 12] !== null);
  out['head with the pitch, 0 to 1'] = Math.max(...[0, 6, 12].map(d => -cor(keep.map(i => near[i + d]), keep.map(i => tune[i]))));
  return out;
}

export async function eyes(root = new URL('../public/', import.meta.url)) {
  const http = createServer(async (q, r) => { const path = q.url === '/' ? 'index.html' : q.url.slice(1).split('?')[0]; try { const b = NOURA && path === 'index.html' ? (await readFile(new URL(path, root), 'utf8')).replace('<html ', '<html data-self="noura" ') : await readFile(new URL(path, root)); r.setHeader('content-type', TYPES[path.split('.').pop()] ?? 'text/plain'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
  const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  try {
    const p = await browser.newPage({viewport: {width: 951, height: 585}}); await p.goto(`http://localhost:${http.address().port}/`);
    await p.waitForFunction(() => window.chiefFace?.view && chiefFace.all, null, {timeout: 60000});
    const found = await p.evaluate(measure);
    return {found, faults: Object.entries(PEOPLE).filter(([k, [least, most]]) => !(found[k] >= least && found[k] <= most)).map(([k, [least, most]]) => `${k}: ${found[k]?.toFixed(2)}, people ${least} to ${most}`)};
  } finally { await browser.close(); http.close(); http.closeAllConnections(); }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {found, faults} = await eyes(...process.argv[2] ? [pathToFileURL(resolve(process.argv[2]) + '/')] : []);
  for (const [k, [least, most, usual]] of Object.entries(PEOPLE)) console.log(`${k.padEnd(52)} ${found[k].toFixed(2).padStart(8)}   people about ${usual}, passes from ${least} to ${most}`);
  if (faults.length) { console.log('Not like a person:\n- ' + faults.join('\n- ')); process.exit(1); }
  console.log('His eyes and head move like a person’s.');
}
