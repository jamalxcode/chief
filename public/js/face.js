// Chief's face: the six photos of his expression sheet, bent and blended in WebGL.
// Every photo shares one mesh, so any mix of expressions lines up. The upper and lower
// face mix separately, which lets the mouth talk while the eyes keep the mood.
// Assets come from tools/build_face.py. The rest of the app uses only:
//   express(name), gesture(name), look(x, y), hearing(level), and the mode / mouth properties.

// up, low: how much of each photo the upper and lower face take; the rest is neutral.
// open: resting mouth opening. shut: eyelids lowered. tilt in degrees, nod in pixels.
export const EXPRESSIONS = {
  neutral:   {},
  soft:      {up:{soft:1}, low:{soft:1}, tilt:1},
  smile:     {up:{smile:.9}, low:{smile:1}, tilt:1.5},
  laugh:     {up:{smile:1.1}, low:{smile:1.1}, open:.45, shut:.3, tilt:-2.5, nod:-4},
  curious:   {up:{raised:.75, soft:.2}, low:{soft:.4}, tilt:3},
  surprised: {up:{raised:1.25}, low:{raised:.5}, open:.55, nod:-3},
  concern:   {up:{worried:1}, low:{worried:1}, tilt:-2.5, nod:2},
  thinking:  {up:{raised:.4, worried:.25}, low:{worried:.3}, tilt:-2.5, gx:-.8, gy:-.7},
  skeptical: {up:{raised:.35, worried:.35}, low:{worried:.25}, shut:.28, tilt:3, turn:.4},
};
const PANELS = ['neutral', 'smile', 'talk', 'raised', 'worried', 'soft'];
const CROP = 452;      // photo rows shown; below this the shoulders run off the photo's sides
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const around = r => (Math.random()*2 - 1)*r;
// A slow wander between -1 and 1 that never visibly repeats.
const drift = (t, seed) => (Math.sin(t/1310 + seed) + Math.sin(t/2090 + seed*2.3) + Math.sin(t/3370 + seed*4.1))/2.4;

// What he does unprompted: how far his head shifts (turn, tilt, nod), how often in ms, how far
// his eyes roam, and how likely each shift brings raised brows or a small nod.
const HABITS = {
  idle:      {shift:[.55, 1.6, 2], every:[2600, 3600], eyes:.3, brow:.25, nod:0},
  listening: {shift:[.35, 2.4, 2.5], every:[1300, 1700], eyes:.08, brow:.4, nod:.45},
  thinking:  {shift:[.7, 2, 2.5], every:[900, 1300], eyes:.4, brow:.5, nod:0},
  speaking:  {shift:[.6, 1.8, 2], every:[900, 1500], eyes:.16, brow:.3, nod:.12},
};

const SKIN_VS = `attribute vec2 pos,t0,t1,t2,t3,t4,t5; attribute vec2 zone; uniform vec4 view;
varying vec2 v0,v1,v2,v3,v4,v5,vz;
void main(){v0=t0;v1=t1;v2=t2;v3=t3;v4=t4;v5=t5;vz=zone;gl_Position=vec4(pos*view.xy+view.zw,0.,1.);}`;
const SKIN_FS = `precision mediump float; uniform sampler2D s0,s1,s2,s3,s4,s5; uniform float up[6],low[6];
varying highp vec2 v0,v1,v2,v3,v4,v5,vz;
void main(){float w[6]; float m=vz.x, sum=0.;
  for(int i=1;i<6;i++){w[i]=mix(up[i],low[i],m)*vz.y;sum+=w[i];}
  float k=1./max(1.,sum); w[0]=max(0.,1.-sum);
  vec3 c=texture2D(s0,v0).rgb*w[0]+(texture2D(s1,v1).rgb*w[1]+texture2D(s2,v2).rgb*w[2]+texture2D(s3,v3).rgb*w[3]+texture2D(s4,v4).rgb*w[4]+texture2D(s5,v5).rgb*w[5])*k;
  // Melt the photo's edges into the backdrop around it.
  vec2 e=clamp(v0,vec2(.004),vec2(.996,.8));
  c=mix(texture2D(s0,vec2(v0.x<.5?.004:.996,e.y),4.5).rgb,c,smoothstep(0.,.05,min(v0.x,1.-v0.x)));
  c=mix(texture2D(s0,vec2(e.x,.004),2.5).rgb,c,smoothstep(0.,.05,v0.y));
  gl_FragColor=vec4(c,1.);}`;
const HOLE_VS = `attribute vec2 pos,ta,tb; attribute float shade; uniform vec4 view; varying vec2 a,b; varying float s;
void main(){a=ta;b=tb;s=shade;gl_Position=vec4(pos*view.xy+view.zw,0.,1.);}`;
// Eyes and the inside of the mouth. The gaze slides the iris without moving the lids.
const HOLE_FS = `precision highp float; uniform sampler2D A,B; uniform float blend, soft; uniform vec4 iris; uniform float irisR;
varying vec2 a,b; varying float s;
void main(){float g=irisR>0.?1.-smoothstep(irisR*.9,irisR*2.3,distance(a,iris.xy+iris.zw)):0.;
  gl_FragColor=vec4(mix(texture2D(A,a-iris.zw*g,soft).rgb,texture2D(B,b).rgb,blend)*s,1.);}`;

export class Face {
  constructor(host) {
    this.host = host;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Chief, a man with dark curly hair and a short beard');
    host.append(this.canvas);
    this.name = 'neutral';
    this.mode = 'idle';            // idle | listening | thinking | speaking
    this.mouth = () => null;       // returns {open, wide, round} while speaking
    this.opening = 0;              // current lip gap in photo pixels
    this.now = {up: PANELS.map(() => 0), low: PANELS.map(() => 0), talk:0, wide:0, round:0, shut:0, tilt:0, nod:0, turn:0, gx:0, gy:0, lean:0, energy:0};
    this.point = {x:0, y:0, until:0};
    this.gaze = {x:0, y:0, next:0};
    this.pose = {turn:0, tilt:0, nod:0, brow:0, next:0, mode:'idle'};
    this.heard = 0;                // how loudly you are speaking, 0 to 1
    this.moves = [];
    this.blinkAt = 1200; this.blink0 = -1e4; this.last = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.ready = this.load().catch(e => { console.error(e); this.still(); });
  }

  express(name) { if (EXPRESSIONS[name]) this.name = name; }
  // nod, shake or wink
  gesture(kind, size = 1) { this.moves.push({kind, size, at: performance.now()}); }
  // Called while you speak, so he leans in and reacts to your voice.
  hearing(level) { this.heard = Math.max(this.heard, clamp(level, 0, 1)); }
  look(x, y) { this.point = {x: clamp(x, -1, 1), y: clamp(y, -1, 1), until: performance.now() + 2500}; }

  // Without WebGL he is a still photo with a voice.
  still() {
    const img = new Image();
    img.src = 'assets/neutral.jpg'; img.alt = 'Chief'; img.className = 'still';
    this.host.replaceChildren(img);
  }

  async load() {
    const get = async f => { const r = await fetch('assets/' + f); if (!r.ok) throw Error(`assets/${f}: ${r.status}`); return r; };
    const [mesh, ...images] = await Promise.all([
      get('face.json').then(r => r.json()),
      ...PANELS.map(n => get(n + '.jpg').then(r => r.blob()).then(b => createImageBitmap(b))),
    ]);
    const m = this.mesh = mesh, n = m.base.length;
    const flat = a => Float32Array.from(a.flat());
    this.base = flat(m.base); this.pos = new Float32Array(n*2); this.posed = new Float32Array(n*2);
    this.delta = Object.fromEntries(Object.entries(m.deltas).map(([k, v]) => [k, flat(v)]));
    this.zone = new Float32Array(n*2);
    for (let i = 0; i < n; i++) { this.zone[i*2] = m.lower[i]; this.zone[i*2+1] = m.inner[i]; }

    const gl = this.gl = this.canvas.getContext('webgl', {alpha:false, antialias:true});
    if (!gl) throw Error('WebGL is unavailable');
    this.canvas.addEventListener('webglcontextlost', () => { this.gl = null; this.still(); });
    images.forEach((im, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    });
    this.skin = this.program(SKIN_VS, SKIN_FS); this.hole = this.program(HOLE_VS, HOLE_FS);
    const buffer = (data, kind = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
    this.uv = m.uv.map(u => buffer(flat(u)));
    this.zoneBuf = buffer(this.zone);
    this.tris = buffer(Uint16Array.from(m.tri.flat()), gl.ELEMENT_ARRAY_BUFFER); this.triCount = m.tri.length*3;
    this.posBuf = gl.createBuffer(); this.holeBuf = gl.createBuffer();
    new ResizeObserver(() => this.resize()).observe(this.host);
    this.resize();
    const tick = t => { if (!this.gl) return; this.frame(t); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }

  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [kind, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(kind);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const seen = {}, once = (k, f) => k in seen ? seen[k] : seen[k] = f();
    return {p, u: n => once('u' + n, () => gl.getUniformLocation(p, n)), a: n => once('a' + n, () => gl.getAttribLocation(p, n))};
  }

  resize() {
    const {clientWidth: w, clientHeight: h} = this.host, d = Math.min(devicePixelRatio || 1, 2);
    if (!w || !h) return;
    this.canvas.width = Math.round(w*d); this.canvas.height = Math.round(h*d);
    // Stand him on the bottom edge, as large as fits with his hair below the header.
    const s = Math.min((h - 40)/(CROP - 14), w/290);
    this.view = [2*s/w, -2*s/h, -2*s*this.mesh.pivot[0]/w, 2*s*CROP/h - 1];
  }

  frame(t) {
    const dt = Math.min(.05, (t - this.last)/1000); this.last = t;
    const s = this.now, e = EXPRESSIONS[this.name], still = this.calm.matches ? .35 : 1, habit = HABITS[this.mode];
    const talk = this.mode === 'speaking' ? this.mouth() : null;
    const to = {talk: e.open ?? 0, wide:0, round:0, shut: e.shut ?? 0, tilt: e.tilt ?? 0, nod: e.nod ?? 0, turn: e.turn ?? 0, gx: e.gx ?? 0, gy: e.gy ?? 0, lean: this.mode === 'listening' ? 1 + this.heard*.6 : 0, energy: 0};
    this.heard *= Math.exp(-dt*2.5);
    const up = {...e.up}, low = {...e.low};
    if (talk) {
      // Words own the mouth. A toothy smile becomes a closed one so lips can meet.
      low.soft = (low.soft ?? 0)*.7 + (low.smile ?? 0)*.7; low.smile = (low.smile ?? 0)*.12;
      if (low.worried) low.worried *= .7;
      to.talk = talk.open*1.15; to.wide = talk.wide; to.round = talk.round; to.energy = talk.open;
      up.raised = (up.raised ?? 0) + s.energy*.22;
    }

    // Small eye movements, so he never stares. He looks at you while listening.
    if (t > this.gaze.next) {
      this.gaze = {x: around(habit.eyes), y: around(habit.eyes*.5), next: t + 600 + Math.random()*1700};
    }
    // Every so often he settles into a new pose; sooner when what he is doing changes.
    const pose = this.pose;
    if (t > pose.next || pose.mode !== this.mode) {
      const [turn, tilt, nod] = habit.shift, [least, more] = habit.every;
      Object.assign(pose, {turn: around(turn), tilt: around(tilt), nod: around(nod), brow: Math.random() < habit.brow ? .25 + Math.random()*.25 : 0, next: t + least + Math.random()*more, mode: this.mode});
      if (Math.random() < habit.nod) this.gesture('nod', .55 + Math.random()*.25);
    }
    to.turn += pose.turn*still; to.tilt += pose.tilt*still; to.nod += pose.nod*still;
    up.raised = (up.raised ?? 0) + pose.brow + (this.mode === 'listening' ? this.heard*.25 : 0);
    to.gx += this.gaze.x; to.gy += this.gaze.y;
    if (t < this.point.until && this.mode !== 'thinking') { to.gx += this.point.x*.55; to.gy += this.point.y*.45; }
    to.turn += to.gx*.6;

    const ease = (from, goal, rate) => from + (goal - from)*(1 - Math.exp(-dt*rate));
    PANELS.forEach((p, i) => { s.up[i] = ease(s.up[i], up[p] ?? 0, 7); s.low[i] = ease(s.low[i], low[p] ?? 0, 8); });
    const rates = {talk:24, wide:18, round:18, gx:24, gy:24, shut:14, energy:4, turn:3.5, tilt:3, nod:3.5};
    for (const k in to) s[k] = ease(s[k], to[k], rates[k] ?? 5);

    // Blinks, sway and gestures sit on top of the eased pose.
    if (t > this.blinkAt) { this.blink0 = t; this.blinkAt = t + (Math.random() < .15 ? 280 : 2000 + Math.random()*3400); }
    const b = (t - this.blink0)/190, blink = b < 1 ? Math.sin(b*Math.PI)**.7 : 0;
    let nod = 0, turn = 0, wink = 0;
    this.moves = this.moves.filter(m => {
      const p = (t - m.at)/(m.kind === 'wink' ? 420 : 950); if (p > 1) return false;
      const w = Math.sin(p*Math.PI);
      if (m.kind === 'nod') nod += w*Math.sin(p*Math.PI*3)*7*(m.size ?? 1);
      if (m.kind === 'shake') turn += w*Math.sin(p*Math.PI*5)*1.1;
      if (m.kind === 'wink') wink = w;
      return true;
    });
    this.draw({
      turn: s.turn + turn + drift(t, 1)*.6*still,
      nod: s.nod + nod + s.gy*2 + s.energy*3*still + drift(t, 2)*1.8*still,
      tilt: s.tilt + drift(t, 3)*1.1*still + Math.sin(t/900)*s.energy*.6*still,
      breath: Math.sin(t/680)*1.7*still,
      shutL: clamp(Math.max(s.shut + blink, wink), 0, 1), shutR: clamp(s.shut + blink, 0, 1),
    });
  }

  draw({turn, nod, tilt, breath, shutL, shutR}) {
    const gl = this.gl, m = this.mesh, s = this.now, n = m.base.length;
    const {base, pos, posed, delta} = this;
    pos.set(base);
    const keys = PANELS.slice(1).map((p, i) => ({d: delta[p], up: s.up[i+1], low: s.low[i+1] + (p === 'talk' ? s.talk : 0)})).filter(k => k.up > .001 || k.low > .001);
    for (const {d, up, low} of keys) for (let i = 0; i < n; i++) {
      const w = up + (low - up)*m.lower[i];
      pos[i*2] += d[i*2]*w; pos[i*2+1] += d[i*2+1]*w;
    }

    // Lids travel from wherever the expression left them down to the lower lid.
    [[shutL, 'blinkL', m.eyes[0]], [shutR, 'blinkR', m.eyes[1]]].forEach(([shut, key, eye]) => {
      if (shut < .001) return;
      const mid = eye.up[4], want = delta[key][mid*2+1];
      const gap = pos[eye.low[4]*2+1] - pos[mid*2+1] - .4, k = shut*Math.max(0, gap/want);
      const ring = new Set(eye.up);
      for (let i = 0; i < n; i++) if (!ring.has(i)) pos[i*2+1] += delta[key][i*2+1]*k;
      // The lid's edge lands exactly on the lower lid, all the way along.
      for (const u of eye.up.slice(1, -1)) {
        let j = 1;
        while (j < eye.low.length - 1 && pos[eye.low[j]*2] < pos[u*2]) j++;
        const a = eye.low[j-1], b = eye.low[j], f = clamp((pos[u*2] - pos[a*2])/(pos[b*2] - pos[a*2]), 0, 1);
        pos[u*2+1] += (pos[a*2+1] + (pos[b*2+1] - pos[a*2+1])*f - pos[u*2+1])*shut;
      }
    });

    // Wide and round lips scale the mouth sideways, fading into the cheeks.
    const [mx, my] = m.mouth, stretch = s.wide*.09 - s.round*.24;
    for (let i = 0; i < n; i++) {
      const dx = pos[i*2] - mx, dy = pos[i*2+1] - my - s.talk*5;
      const g = Math.exp(-((dx/46)**2 + (dy/30)**2));
      if (g > .01) { pos[i*2] += dx*g*stretch; pos[i*2+1] += dy*g*s.round*.12; }
    }
    this.opening = pos[14*2+1] - pos[13*2+1];

    // Turn the head: near points move further than far ones. Shoulders stay put.
    const [px, py] = m.pivot, a = tilt*Math.PI/180, cos = Math.cos(a), sin = Math.sin(a), grow = 1 + s.lean*.03;
    const place = (x, y, h, z, o, at) => {
      const near = 14 - Math.min(z, 12)*.35, qx = x - px + turn*near*.22, qy = y - py + nod*(.6 + near*.012);
      const rx = (qx*cos - qy*sin)*grow + px, ry = (qx*sin + qy*cos)*grow + py;
      o[at] = x + (rx - x)*h; o[at+1] = y + (ry - y)*h - breath*.9*(.4 + .6*h);
    };
    for (let i = 0; i < n; i++) place(pos[i*2], pos[i*2+1], m.head[i], m.z[i], posed, i*2);
    // Keep the photo's outer edge still, so it meets the backdrop.
    for (let i = 468; i < n; i++) if (base[i*2] < 1 || base[i*2] > m.size-1 || base[i*2+1] < 1) { posed[i*2] = base[i*2]; posed[i*2+1] = base[i*2+1]; }

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    // The backdrop carries on past the photo's sides.
    const far = 4000, S = m.size, e = 2/S;
    const patch = (x0, y0, x1, y1, u0, v0, u1, v1, soft = 4.5) => this.fill([[x0,y0,u0,v0], [x1,y0,u1,v0], [x0,y1,u0,v1], [x1,y1,u1,v1]].map(q => [...q, q[2], q[3], 1]), 0, 0, 0, undefined, 0, soft);
    for (const [x0, x1, u] of [[-far, 1, e], [S-1, S+far, 1-e]]) { patch(x0, 0, x1, S*.8, u, e, u, .8); patch(x0, S*.8, x1, S, u, .8, u, .8); }
    patch(-far, -far, 0, 1, e, e, e, e); patch(0, -far, S, 1, e, e, 1-e, e, 2.5); patch(S, -far, S+far, 1, 1-e, e, 1-e, e);

    // Behind the lips: his open mouth, uncovered from the top teeth down as they part.
    const smile = Math.max(0, s.low[1]), parted = s.talk;
    const gapOf = (d, k) => d[m.lipLow[k]*2+1] - d[m.lipUp[k]*2+1] + base[m.lipLow[k]*2+1] - base[m.lipUp[k]*2+1];
    const rows = [], grin = smile/(smile + parted + .001);
    m.lipUp.forEach((u, k) => {
      const l = m.lipLow[k], gap = Math.max(0, pos[l*2+1] - pos[u*2+1]);
      const uvs = panel => {
        const T = m.uv[PANELS.indexOf(panel)], share = clamp(gap/Math.max(1, gapOf(delta[panel], k)), 0, 1);
        return [T[u], [T[u][0] + (T[l][0]-T[u][0])*share, T[u][1] + (T[l][1]-T[u][1])*share]];
      };
      const A = uvs('talk'), B = uvs('smile');
      rows.push([posed[u*2], posed[u*2+1], ...A[0], ...B[0], .72 + grin*.3], [posed[l*2], posed[l*2+1], ...A[1], ...B[1], .95 + grin*.08]);
    });
    this.fill(rows, 2, 1, grin);

    // Eyes: a steady eyeball that the lids slide over.
    const [r0, r1] = m.eyeUv, toUv = (x, y) => [(r0[0]*x + r0[1]*y + r0[2])/S, (r1[0]*x + r1[1]*y + r1[2])/S];
    m.eyes.forEach(eye => {
      const rows = [];
      eye.up.forEach((u, k) => {
        const l = eye.low[k], top = m.eyeShape[u][1] + .6, bottom = m.eyeShape[l][1] - .3;
        const edge = k === 0 || k === eye.up.length - 1;
        const at = i => { const x = pos[i*2] + (m.eyeShape[i][0] - pos[i*2])*(edge ? 1 : .5), y = pos[i*2+1]; return toUv(x, edge ? m.eyeShape[i][1] : clamp(y, Math.min(top, bottom), bottom)); };
        const U = at(u), L = at(l);
        rows.push([posed[u*2], posed[u*2+1], ...U, ...U, .84], [posed[l*2], posed[l*2+1], ...L, ...L, 1]);
      });
      const c = toUv(...eye.iris);
      this.fill(rows, 3, 3, 0, [...c, s.gx*5/S, s.gy*2.4/S], eye.irisR/S);
    });

    const p = this.skin;
    gl.useProgram(p.p);
    const feed = (buf, name) => { const at = p.a(name); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0); };
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf); gl.bufferData(gl.ARRAY_BUFFER, posed, gl.DYNAMIC_DRAW);
    feed(this.posBuf, 'pos'); feed(this.zoneBuf, 'zone');
    this.uv.forEach((b, i) => { feed(b, 't' + i); gl.uniform1i(p.u('s' + i), i); });
    gl.uniform4fv(p.u('view'), this.view);
    gl.uniform1fv(p.u('up'), s.up.map(v => clamp(v, 0, 1)));
    gl.uniform1fv(p.u('low'), s.low.map((v, i) => clamp(v + (i === 2 ? s.talk : 0), 0, 1)));
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.tris);
    gl.drawElements(gl.TRIANGLES, this.triCount, gl.UNSIGNED_SHORT, 0);
  }

  // Draws a strip whose rows are x, y, uvA, uvB, shade.
  fill(rows, A, B, blend, iris = [0, 0, 0, 0], irisR = 0, soft = 0) {
    const gl = this.gl, p = this.hole;
    gl.useProgram(p.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.holeBuf); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(rows.flat()), gl.DYNAMIC_DRAW);
    [['pos', 2, 0], ['ta', 2, 8], ['tb', 2, 16], ['shade', 1, 24]].forEach(([name, size, at]) => { const loc = p.a(name); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 28, at); });
    gl.uniform4fv(p.u('view'), this.view);
    gl.uniform1i(p.u('A'), A); gl.uniform1i(p.u('B'), B); gl.uniform1f(p.u('blend'), blend); gl.uniform1f(p.u('soft'), soft);
    gl.uniform4fv(p.u('iris'), iris); gl.uniform1f(p.u('irisR'), irisR);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, rows.length);
  }
}
