// The stand-in face: an illustrated SVG rig. Swap this file to change Chief's look.
// Anything that replaces it needs the same small interface:
//   express(name), gesture(name), look(x, y), and the mode / mouth properties.

// bl, br: left and right brow raise. bi: inner brow lift (worry). fur: brows drawn together.
// lid: eye opening. sq: lower lid squint. smile: -1..1. open, wide: resting mouth shape.
const REST = {bl:0, br:0, bi:0, fur:0, lid:.8, sq:0, smile:.08, open:0, wide:0, tilt:0, hy:0, gx:0, gy:0};
export const EXPRESSIONS = {
  neutral:   {},
  soft:      {smile:.5, sq:.3, bl:.1, br:.1, tilt:2},
  smile:     {smile:1, sq:.6, bl:.2, br:.2, open:.3, wide:.6},
  laugh:     {smile:1, sq:1, lid:.42, bl:.45, br:.45, open:.8, wide:.6, hy:-8, tilt:-3},
  curious:   {bl:.25, br:.95, lid:.92, smile:.2, tilt:6},
  surprised: {bl:1.2, br:1.2, lid:1.2, open:.4, wide:-.3, smile:0, hy:-5},
  concern:   {bi:1, bl:.15, br:.15, fur:.4, lid:.78, smile:-.45, tilt:-4, hy:3},
  thinking:  {bl:-.1, br:.55, fur:.3, lid:.72, smile:-.1, gx:-.8, gy:-.8, tilt:-4},
  skeptical: {bl:-.45, br:.9, fur:.3, lid:.6, sq:.3, smile:-.15, wide:-.2, tilt:3},
};

const SVG = `<svg viewBox="0 0 600 600" preserveAspectRatio="xMidYMax meet" role="img" aria-label="Chief, an illustrated man with swept dark hair and a moustache">
<defs>
  <clipPath id="faceclip"><use href="#faceshape"/></clipPath>
  <clipPath id="eyeL"><path data-eye="0"/></clipPath><clipPath id="eyeR"><path data-eye="1"/></clipPath>
  <clipPath id="mouthclip"><path id="mouthin"/></clipPath>
  <clipPath id="torso"><path d="M20 600C30 520 80 492 178 468L245 440H355L422 468C520 492 570 520 580 600Z"/></clipPath>
</defs>
<circle id="disc" cx="300" cy="300" r="245" style="fill:var(--disc)"/>
<g id="body">
  <path d="M20 600C30 520 80 492 178 468L245 440H355L422 468C520 492 570 520 580 600Z" fill="#26304f"/>
  <path d="M400 440L600 470V600H440Z" fill="#1b2340" clip-path="url(#torso)"/>
  <path d="M236 446L300 600L364 446Z" fill="#fff0dc"/>
  <path d="M300 600L364 446L330 440Z" fill="#e6cdb2"/>
</g>
<g id="neck">
  <path d="M246 370V448Q300 520 354 448V370Z" fill="#b87850"/>
  <path d="M246 398Q300 470 354 390V424Q300 480 246 428Z" fill="#96593a"/>
</g>
<path d="M240 432L212 470L276 540L300 500Z" fill="#fffaf0"/><path d="M360 432L388 470L324 540L300 500Z" fill="#f2dfc8"/>
<g id="head">
  <g id="back"><path d="M176 262C160 130 232 78 306 80C392 82 440 138 424 262L410 300H190Z" fill="#1d1420"/></g>
  <g id="ears" fill="#b87850"><path d="M188 262C160 246 154 282 166 308C174 326 188 326 194 316Z"/><path d="M412 262C440 246 446 282 434 308C426 326 412 326 406 316Z"/>
    <path d="M182 276Q168 274 174 300M418 276Q432 274 426 300" stroke="#8c5033" stroke-width="4" fill="none" stroke-linecap="round"/></g>
  <path id="faceshape" d="M188 214C188 150 240 132 300 132C360 132 412 150 412 214V292C412 352 374 418 300 422C226 418 188 352 188 292Z" fill="#d6996a"/>
  <g clip-path="url(#faceclip)">
    <path id="plane" d="M372 120C392 220 392 320 330 430H440V120Z" fill="#c08152"/>
    <path d="M180 120H420V196C360 170 260 196 180 214Z" fill="#b9794c" opacity=".55"/>
    <g id="cheeks" fill="#dd7f5c"><ellipse cx="228" cy="312" rx="28" ry="17"/><ellipse cx="372" cy="312" rx="28" ry="17"/></g>
  </g>
  <g id="feat">
    <g id="lines" stroke="#a5663f" stroke-width="4" fill="none" stroke-linecap="round"><path d="M262 188Q300 180 338 188"/><path d="M270 202Q300 195 330 202"/></g>
    <path id="furrow" d="M294 226V244M306 226V244" stroke="#a5663f" stroke-width="4" stroke-linecap="round"/>
    <g id="eyes"></g>
    <path data-brow="0" fill="#1d1420"/><path data-brow="1" fill="#1d1420"/>
    <path id="folds" fill="none" stroke="#a5663f" stroke-width="4" stroke-linecap="round"/>
    <g id="mouth">
      <path id="lips" fill="#a34a42"/><path id="mouthfill" fill="#4a1420"/>
      <g clip-path="url(#mouthclip)"><path id="tongue" fill="#cf5b5b"/><path id="teeth" fill="#fff8ee"/></g>
      <path id="crease" fill="none" stroke="#5e2224" stroke-width="4.5" stroke-linecap="round"/>
      <path id="chin" d="M284 398Q300 392 316 398" fill="none" stroke="#b1734a" stroke-width="4" stroke-linecap="round"/>
    </g>
    <g id="nose"><path d="M302 246C304 272 322 296 325 308C327 322 312 326 300 326C288 326 274 321 277 308C278 303 283 300 286 296Z" fill="#c98a5b"/>
      <path d="M302 246C304 272 322 296 325 308C327 322 312 326 300 326C314 312 300 280 302 246Z" fill="#ab6c43"/>
      <path d="M284 318Q288 313 293 319M308 319Q313 313 317 318" stroke="#7d452b" stroke-width="4" fill="none" stroke-linecap="round"/></g>
    <path id="tache" fill="#1d1420"/>
  </g>
  <g id="front">
    <path d="M182 270C172 214 178 178 196 158C190 104 246 62 322 66C402 70 442 122 426 184C424 212 420 246 416 270C404 246 408 214 398 192C352 196 300 182 262 150C254 178 214 190 202 206C194 226 196 250 182 270Z" fill="#2a1d2c"/>
    <path d="M262 150C300 182 352 196 398 192C376 160 330 150 284 112M228 132C250 100 300 88 350 100" fill="none" stroke="#4b3548" stroke-width="7" stroke-linecap="round"/>
  </g>
</g></svg>`;

const eyeArt = (i, cx) => `<g clip-path="url(#eye${i ? 'R' : 'L'})"><rect x="${cx-40}" y="215" width="80" height="80" fill="#fffaf2"/>
  <g data-iris="${i}"><circle cx="${cx}" cy="263" r="14" fill="#5b3320"/><circle cx="${cx}" cy="263" r="7" fill="#150a0c"/><circle cx="${cx-5}" cy="257" r="4" fill="#fff"/></g></g>
  <path data-lid="${i}" fill="none" stroke="#1d1420" stroke-width="6" stroke-linecap="round"/>
  <path data-low="${i}" fill="none" stroke="#a5663f" stroke-width="3" stroke-linecap="round"/>`;

const n = v => v.toFixed(1);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Face {
  constructor(host) {
    host.innerHTML = SVG;
    this.host = host;
    const q = s => host.querySelector(s);
    q('#eyes').innerHTML = eyeArt(0, 246) + eyeArt(1, 354);
    this.el = {};
    for (const id of ['disc','body','neck','head','back','ears','plane','cheeks','feat','lines','furrow','folds','lips','mouthfill','mouthin','tongue','teeth','crease','chin','nose','tache','front']) this.el[id] = q('#' + id);
    for (const k of ['eye','iris','lid','low','brow']) this.el[k] = [0, 1].map(i => q(`[data-${k}="${i}"]`));
    this.now = {...REST, talk:0, tw:0, tp:0, lean:0, hx:0, energy:0};
    this.name = 'neutral';
    this.mode = 'idle';            // idle | listening | thinking | speaking
    this.mouth = () => null;       // returns {open, wide, round} while speaking
    this.point = {x:0, y:0, until:0};
    this.moves = [];
    this.blinkAt = 1200; this.blink0 = -1e4; this.gaze = {x:0, y:0, next:0};
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.last = 0;
    const tick = t => { this.frame(t); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }

  express(name) { if (EXPRESSIONS[name]) this.name = name; }
  // nod, shake or wink
  gesture(kind) { this.moves.push({kind, at: performance.now()}); }
  look(x, y) { this.point = {x: clamp(x, -1, 1), y: clamp(y, -1, 1), until: performance.now() + 2500}; }

  frame(t) {
    const dt = Math.min(.05, (t - this.last) / 1000); this.last = t;
    const calm = this.calm.matches, s = this.now;
    const to = {...REST, ...EXPRESSIONS[this.name]};
    const talk = this.mode === 'speaking' ? this.mouth(t) : null;

    // Small eye movements, so he never stares. He looks at you while listening.
    if (t > this.gaze.next) {
      const range = {listening:.08, thinking:.25, speaking:.25}[this.mode] ?? .35;
      this.gaze = {x:(Math.random()*2-1)*range, y:(Math.random()*2-1)*range*.5, next:t+700+Math.random()*2200};
    }
    to.gx += this.gaze.x; to.gy += this.gaze.y;
    if (t < this.point.until && this.mode !== 'thinking') { to.gx += this.point.x*.6; to.gy += this.point.y*.5; to.hx = this.point.x*5; }
    else to.hx = to.gx*5;
    to.lean = this.mode === 'listening' ? 1 : 0;

    // While talking, the words own the mouth opening and the mood keeps the corners.
    to.talk = talk ? talk.open : 0; to.tw = talk ? talk.wide : 0; to.tp = talk ? talk.round : 0;
    to.energy = talk ? talk.open : 0;
    if (talk) { to.open *= .15; to.smile *= .8; to.bl += talk.open*.12; to.br += talk.open*.12; }
    for (const k in s) {
      const rate = k === 'talk' || k === 'tw' || k === 'tp' ? 26 : k === 'gx' || k === 'gy' ? 22 : k === 'lid' ? 16 : k === 'energy' ? 5 : 8;
      s[k] += (to[k] - s[k]) * (1 - Math.exp(-dt*rate));
    }

    // Blinks, sway and gestures sit on top of the eased pose.
    if (t > this.blinkAt) { this.blink0 = t; this.blinkAt = t + (Math.random() < .15 ? 260 : 1900 + Math.random()*3400); }
    const b = (t - this.blink0) / 170, shut = b < 1 ? Math.sin(b*Math.PI) : 0;
    let nod = 0, turn = 0, wink = 0;
    this.moves = this.moves.filter(m => {
      const p = (t - m.at) / (m.kind === 'wink' ? 420 : 900); if (p > 1) return false;
      const w = Math.sin(p*Math.PI);
      if (m.kind === 'nod') nod += w*Math.sin(p*Math.PI*3)*9;
      if (m.kind === 'shake') turn += w*Math.sin(p*Math.PI*5)*13;
      if (m.kind === 'wink') wink = w;
      return true;
    });
    const sway = calm ? 0 : 1, breath = Math.sin(t/1500)*sway;
    const beat = s.energy*4*sway;
    const hx = s.hx + turn + Math.sin(t/2300)*2.2*sway;
    const hy = s.hy + nod + beat + breath*1.3 + s.gy*3;
    const tilt = s.tilt + Math.sin(t/3100)*1.1*sway;
    this.draw(s, {hx, hy, tilt, breath, shut, wink});
  }

  draw(s, {hx, hy, tilt, breath, shut, wink}) {
    const e = this.el, set = (el, k, v) => el.setAttribute(k, v);
    const grow = 1 + s.lean*.035;
    // Layers slide by different amounts, which reads as the head turning.
    set(e.head, 'transform', `translate(300 420) scale(${grow.toFixed(4)}) rotate(${n(tilt)}) translate(${n(-300+hx*.6)} ${n(-420+hy*.6)})`);
    set(e.neck, 'transform', `translate(${n(hx*.25)} ${n(breath*-1.2)})`);
    set(e.body, 'transform', `translate(0 ${n(breath*-2)})`);
    set(e.back, 'transform', `translate(${n(hx*-.5)} 0)`);
    set(e.ears, 'transform', `translate(${n(hx*-.45)} ${n(hy*-.3)})`);
    set(e.front, 'transform', `translate(${n(hx*.25)} ${n(hy*.25)})`);
    set(e.feat, 'transform', `translate(${n(hx*.9)} ${n(hy*.7)})`);
    set(e.nose, 'transform', `translate(${n(hx*.5)} ${n(hy*.3)})`);
    set(e.plane, 'transform', `translate(${n(hx*1.4)} 0)`);
    set(e.disc, 'r', n(245 + s.energy*16 + s.lean*8));

    const raise = (Math.max(0, s.bl) + Math.max(0, s.br)) / 2;
    set(e.lines, 'opacity', clamp(raise*1.1 - .35 + s.bi*.5, 0, .8).toFixed(2));
    set(e.furrow, 'opacity', clamp(s.fur*1.6 - .2, 0, .8).toFixed(2));
    set(e.cheeks, 'opacity', clamp(.12 + s.smile*.4, .05, .5).toFixed(2));
    set(e.cheeks, 'transform', `translate(${n(hx*.8)} ${n(-s.smile*7)})`);

    for (const i of [0, 1]) {
      const cx = i ? 354 : 246, d = i ? 1 : -1;
      const open = Math.max(0, s.lid*(1-shut)*(i ? 1-wink : 1)), low = 267 + 9*(1-s.sq*.75);
      const inner = cx - d*29, outer = cx + d*29, my = 266;
      const top = low - (low - 240)*open - (open > 1 ? 4 : 0);
      const peak = n(my + (top - my)*4/3);
      const upper = `C${cx-d*18} ${peak} ${cx+d*16} ${peak} ${outer} ${my-3}`;
      set(e.eye[i], 'd', `M${inner} ${my}${upper}Q${cx} ${n(2*low - my)} ${inner} ${my}Z`);
      set(e.lid[i], 'd', `M${inner} ${my}${upper}`);
      set(e.low[i], 'd', `M${inner+d*8} ${n(low+5)}Q${cx} ${n(low+9-s.sq*3)} ${outer-d*6} ${n(low+3)}`);
      set(e.low[i], 'opacity', (.35 + s.sq*.6).toFixed(2));
      set(e.iris[i], 'transform', `translate(${n(s.gx*11)} ${n(s.gy*7)})`);

      const r = i ? s.br : s.bl, x1 = cx - d*(30+s.fur*7), x2 = cx + d*40;
      const y1 = 228 - r*15 - s.bi*15 + s.fur*4, y2 = 229 - r*9 + s.bi*9, ym = 213 - r*20 - s.bi*1;
      set(e.brow[i], 'd', `M${n(x1)} ${n(y1-8)}Q${n(cx+d*6)} ${n(ym-8)} ${x2} ${n(y2)}Q${n(cx+d*6)} ${n(ym+9)} ${n(x1)} ${n(y1+8)}Q${n(x1-d*5)} ${n(y1)} ${n(x1)} ${n(y1-8)}Z`);
    }

    // Mouth. Corners follow the mood; opening and width follow the words.
    const open = Math.max(s.open, s.talk), round = s.tp, wide = s.wide*(1-round) + s.tw;
    const w = clamp(43 + wide*9 + Math.max(0, s.smile)*10 - round*20, 18, 66);
    const cy = 359 - s.smile*9 + open*3, up = 358 - open*4 + s.smile*5, lo = 360 + open*31 + s.smile*8;
    const L = n(300-w), R = n(300+w), Q = m => n(2*m - cy);
    const inside = `M${L} ${n(cy)}Q300 ${Q(up)} ${R} ${n(cy)}Q300 ${Q(lo)} ${L} ${n(cy)}Z`;
    set(e.mouthin, 'd', inside); set(e.mouthfill, 'd', inside);
    set(e.lips, 'd', `M${n(300-w-3)} ${n(cy)}Q300 ${Q(up-6)} ${n(300+w+3)} ${n(cy)}Q300 ${Q(lo+10-open*2)} ${n(300-w-3)} ${n(cy)}Z`);
    set(e.teeth, 'd', `M200 330H400V${n(up+6+open*3)}Q300 ${n(up+11+open*5+s.smile*3)} 200 ${n(up+6+open*3)}Z`);
    set(e.teeth, 'opacity', clamp(open*9 - .6, 0, 1).toFixed(2));
    set(e.tongue, 'd', `M250 420Q300 ${n(lo-10-open*8)} 350 420Z`);
    set(e.crease, 'd', `M${L} ${n(cy)}Q300 ${Q(up)} ${R} ${n(cy)}`);
    set(e.crease, 'opacity', clamp(1 - open*5, 0, 1).toFixed(2));
    const f = clamp(s.smile, 0, 1);
    set(e.folds, 'd', `M${n(248-f*6)} 322Q${n(300-w-16)} ${n(334-f*3)} ${n(300-w-13)} ${n(cy+2)}M${n(352+f*6)} 322Q${n(300+w+16)} ${n(334-f*3)} ${n(300+w+13)} ${n(cy+2)}`);
    set(e.folds, 'opacity', (f*.75).toFixed(2));
    set(e.chin, 'transform', `translate(0 ${n(open*12)})`);
    const tw = w + 9, ty = cy - 1 - s.smile*2;
    set(e.tache, 'd', `M300 ${n(up-23)}C${n(300-tw*.5)} ${n(up-31)} ${n(300-tw*.9)} ${n(ty-16)} ${n(300-tw)} ${n(ty)}C${n(300-tw*.7)} ${n(up-2)} ${n(300-tw*.3)} ${n(up-2)} 300 ${n(up-7)}C${n(300+tw*.3)} ${n(up-2)} ${n(300+tw*.7)} ${n(up-2)} ${n(300+tw)} ${n(ty)}C${n(300+tw*.9)} ${n(ty-16)} ${n(300+tw*.5)} ${n(up-31)} 300 ${n(up-23)}Z`);
  }
}
