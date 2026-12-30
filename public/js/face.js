// Chief's face: 37 photos of him, bent and blended in WebGL. Every photo shares one mesh, so
// any mix of them lines up. The upper and lower face mix separately, which lets the mouth talk
// while the eyes keep the mood. A few photos show at any moment; the rest wait their turn.
// Assets come from tools/build_face.py. The rest of the app uses only:
//   express(name, level), gesture(name, size, asked), glance(ms), blink(), inhale(), sigh(), chuckle(ms), look(x, y),
//   hearing(level), and the mode / mouth properties.
// The numbers here are his. Another character (see her.js) brings its own pictures and says only what differs.

// up, low: how much of each photo the upper and lower face take; the rest is neutral.
// shut: eyelids lowered. tilt in degrees, nod in pixels, turn and gaze (gx, gy) from -1 to 1.
export const EXPRESSIONS = {
  neutral:   {},
  rest:      {up:{soft:.3, listen:.12}, low:{soft:.34, smile:.1}},   // nothing in particular: calm and awake, not smiling
  soft:      {up:{soft:.6, smile:.35, joy:.1}, low:{soft:.55, smile:.45}, tilt:1},
  smile:     {up:{smile:.65, joy:.45}, low:{smile:1}, tilt:1.5},
  amused:    {up:{amused:.75, joy:.35}, low:{amused:1}, tilt:-1.5},
  laugh:     {up:{joy:1}, low:{joy:1}, tilt:-2.5, nod:-4},
  curious:   {up:{listen:.8}, low:{listen:.4, soft:.4}, tilt:3},
  surprised: {up:{shock:1}, low:{shock:.8, surprised:.2}, nod:-5},
  concern:   {up:{worried:1}, low:{worried:1}, tilt:-2.5, nod:2},
  thinking:  {up:{listen:.9}, low:{ponder:1}, tilt:1, turn:1.2, gx:.8, gy:-.8},
  skeptical: {up:{question:1}, low:{question:1}, tilt:3, turn:.3},
  serious:   {up:{serious:1}, low:{serious:1}},
};
// How much of a mood's photo shows. What is left behind when a mood passes, fading over some seconds.
// Which photo of him turned stands in for each straight one: calm, smile, aa or mm. The rest have none, so there
// the straight photo is bent to fit.
const ASIDE = {listen:'calm', soft:'calm', smile:'smile', joy:'smile', amused:'smile', laugh:'smile', ah:'aa', aaa:'aa', mbp:'mm', mm:'mm'};
const TURNED = ['smile', 'aa', 'mm', 'closed'];
// He never turns further than this. Up to here one straight photo bends cleanly. Past 1.35 the photos of him turned
// would take over, but his neck and jaw don't yet meet them well, so they are not even loaded.
const WIDEST = 1, BIG = WIDEST > 1.35;
// Blending softens a photo, so his surprise is pushed a little past the one it comes from.
const PUSH = {shock: 1.45};
const LEVEL = {slight: .52, strong: 1}, USUAL = .8;
const TRACE = {laugh: 'smile', amused: 'smile', smile: 'smile', concern: 'worried'};
// How far each mood brings him towards you, or away.
const CLOSE = {surprised: -.035, laugh: -.02, concern: .025, curious: .015, skeptical: -.012};
const WARM = ['laugh', 'amused', 'smile'], GRAVE = ['concern', 'serious'];
// Things a face does for a moment without meaning to: part, photo, how much, how long in ms.
const FLICKERS = [['low', 'mm', .4, 420], ['low', 'smile', .32, 1100], ['up', 'surprised', .22, 320], ['up', 'focused', .4, 520], ['low', 'question', .3, 700]];
// How long before the same movement may come again by itself, in ms, and where each look goes.
const REST = {nod: 5000, down: 14000, lean: 25000, back: 20000, shake: 14000, wink: 60000, shrug: 25000, away: 6000, brows: 7000};
// Moods come over him and leave him slowly; a fright or a laugh is quicker. Per second.
const COMES = {surprised: 9, laugh: 5.5}, SLOWLY = 2.4, LEAVES = 1.25, AT_ONCE = 8;
// A smile is never quite even, and he has a side he favours.
const SMILES = ['smile', 'amused', 'joy', 'laugh'];
const LOOKS = {left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1]};
const EVEN = .8, WIDE = 1.1;      // how alike his two eyes open, and how wide at most
const LASTS = {down: 1900, lean: 3200, back: 1700, wink: 420, brows: 1300, eyes: 1700, beat: 460, swallow: 700, lips: 1100, settle: 1200};      // ms
const FIRST = ['neutral', 'soft', 'listen', 'closed'];   // enough to show him while the rest arrive
const SLOTS = 6;       // photos blended at once, besides the neutral one and the closed eyes
// The same sounds said with force.
const STRONG = {ah:'aaa', ee:'eee', oo:'ooo', mbp:'mm', fv:'ff'};
const BACK = .86;      // how much of the height he fills, sitting back in his room
const CROP = 430;      // how far down the photo shows; below this the shoulders run off its sides
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = p => p*p*(3 - 2*p);
const around = r => (Math.random()*2 - 1)*r;
// A slow wander between -1 and 1 that never visibly repeats.
const drift = (t, seed) => (Math.sin(t/1310 + seed) + Math.sin(t/2090 + seed*2.3) + Math.sin(t/3370 + seed*4.1))/2.4;
// The same without any rhythm: every so often, never evenly, it makes for somewhere else, and gets there smoothly.
class Wander {
  constructor() { this.at = around(.6); this.pace = 0; this.goal = this.at; this.left = 0; }
  step(dt) {
    if ((this.left -= dt) < 0) { this.left = .5 + Math.random()*Math.random()*4; if (Math.random() < .8) this.goal = around(1.15); this.quick = 1.8 + Math.random()*1.8; }
    this.pace += ((this.goal - this.at)*this.quick**2 - this.pace*2*this.quick)*dt; this.at += this.pace*dt;
    return this.at;
  }
}

// What he does unprompted: how far his head shifts (turn, tilt, nod), how often in ms, how far
// his eyes roam, and how likely each shift brings raised brows or a small nod.
const HABITS = {
  idle:      {shift:[1, 1.6, 2], every:[2600, 3600], eyes:.2, brow:.25, nod:0},
  listening: {shift:[.7, 2.4, 2.5], every:[1300, 1700], eyes:.08, brow:.4, nod:.45},
  thinking:  {shift:[1.1, 2, 2.5], every:[900, 1300], eyes:.4, brow:.5, nod:0},
  speaking:  {shift:[1.5, 2, 2], every:[1100, 1900], eyes:.12, brow:.3, nod:.12},
};
// What the rest of his face does as he talks, a phrase at a time: photo, how much, and when it fits.
const PLAYS = [
  {up:{surprised:.5}}, {up:{shock:.3}, low:{surprised:.1}}, {up:{listen:.6}}, {up:{question:.5}, not:WARM}, {up:{focused:.55}, not:WARM},
  {up:{joy:.42}, low:{smile:.35}, not:GRAVE}, {up:{smile:.6}, low:{smile:.3}, not:GRAVE}, {up:{worried:.5}, not:WARM}, {},
];
// Small things bodies do, well apart so they never become a tic.
const HUMAN = ['swallow', 'lips', 'settle', 'settle'];

// The light each room throws on him: on his dark side, on his bright side, the way from one to the other (right and
// up), and what the phone in his hand adds to the front of his face once it is dark.
export const ROOMS = {
  morning: [[.8, .77, .76], [1.09, 1.04, .97], [-.9, .35]],
  day:     [[.84, .82, .81], [1.08, 1.05, 1.01], [-.9, .4]],
  sunset:  [[.7, .6, .55], [1.16, .97, .77], [-1, .15]],
  night:   [[.68, .6, .54], [1, .88, .75], [-.7, .75], [.07, .08, .1]],
  'car-day': [[.62, .64, .68], [1.14, 1.12, 1.1], [1, -.05]], 'car-sunset': [[.56, .47, .45], [1.14, .97, .81], [1, -.05]], 'car-night': [[.44, .44, .5], [.88, .77, .66], [1, .1], [.26, .29, .35]],
  'cafe-day': [[.78, .74, .7], [1.05, 1, .93], [-.5, .8]], 'cafe-sunset': [[.68, .57, .48], [1.12, .94, .72], [-.6, .8]], 'cafe-night': [[.62, .54, .48], [1, .87, .72], [-.3, 1], [.08, .09, .11]],
  'balcony-day': [[.88, .89, .93], [1.08, 1.07, 1.05], [.4, .9]], 'balcony-sunset': [[.68, .6, .64], [1.12, .9, .75], [.9, .2]], 'balcony-night': [[.54, .52, .57], [.9, .79, .68], [.3, 1], [.24, .26, .32]],
};
const lightOf = room => { const [dark, bright, way, glow] = ROOMS[room]; return [dark, bright, [...way, 0], glow ?? [0, 0, 0]]; };
// Only the diwaniya has a pot of karak on the table. The names of the other places have a dash in them.
const placeOf = name => name.includes('-') ? name.split('-')[0] : 'diwaniya', steams = name => +!name.includes('-');
// His head is round as far as light goes, and `head` says where it is on the canvas: its middle, and one over its size.
const LIT = `uniform vec3 dark,bright,way,glow; uniform highp vec4 head;
vec3 lit(){vec2 n=(gl_FragCoord.xy-head.xy)*head.zw; float far=length(n); n/=max(1.,far); float front=sqrt(max(0.,1.-dot(n,n)));
  return mix(dark,bright,smoothstep(-.95,.8,dot(n,way.xy)+front*.22))+glow*front;}`;

// zone: how much is lower face, inside the face, eyelid, and below the eye.
const SKIN_VS = `attribute vec2 pos,t0,t1,t2,t3,t4,t5,t6,t7; attribute vec4 tv,tx,ty; attribute vec4 zone; uniform vec4 view; varying vec4 vt,vx,vy;
varying vec4 v01,v23,v45,v67; varying vec4 vz;
void main(){v01=vec4(t0,t1);v23=vec4(t2,t3);v45=vec4(t4,t5);v67=vec4(t6,t7);vz=zone;vt=tv;vx=tx;vy=ty;gl_Position=vec4(pos*view.xy+view.zw,0.,1.);}`;
// The light is worked out here, since eight varyings are all that some phones promise.
const SKIN_FS = `precision mediump float; uniform sampler2D s0,s1,s2,s3,s4,s5,s6,s7; uniform float up[6],low[6]; uniform vec2 shut; uniform sampler2D matte,turned; uniform float room,side;
uniform sampler2D tSmile,tAa,tMm,tShut; uniform vec4 upT,lowT; uniform float gleam; uniform vec4 part; uniform float staged; ${LIT} varying highp vec4 vt,vx,vy;
varying highp vec4 v01,v23,v45,v67; varying vec4 vz;
void main(){float w[6]; float sum=0.;
  for(int i=0;i<6;i++){w[i]=mix(up[i],low[i],vz.x)*vz.y;sum+=w[i];}
  float k=1./max(1.,sum);
  vec3 c=texture2D(s0,v01.xy).rgb*max(0.,1.-sum)+(texture2D(s2,v23.xy).rgb*w[0]+texture2D(s3,v23.zw).rgb*w[1]+texture2D(s4,v45.xy).rgb*w[2]+texture2D(s5,v45.zw).rgb*w[3]+texture2D(s6,v67.xy).rgb*w[4]+texture2D(s7,v67.zw).rgb*w[5])*k;
  // The upper lid slides down as its photo fades in; the lashes below appear only once it lands.
  float closing=v01.x<.5?shut.x:shut.y, lid=vz.z*mix(smoothstep(0.,.6,closing),smoothstep(.86,1.,closing),vz.w);
  if(staged>.5){
    // With photos of lids on their way down, the blink passes through those first.
    vec2 q=v01.x<.5?part.xz:part.yw; lid=vz.z*smoothstep(.86,1.,closing);
    c=mix(c,texture2D(tAa,vx.xy).rgb,vz.z*q.x*(1.-vz.w)); c=mix(c,texture2D(tShut,vy.xy).rgb,vz.z*q.y*(1.-vz.w*.5));
  }
  c=mix(c,texture2D(s1,v01.zw).rgb,lid);
  // Teeth are the pale part of the mouth, without the red of lips and tongue.
  float pale=min(c.g,c.b); c=min(vec3(1.),c*(1.+gleam*smoothstep(.3,.6,pale)*(1.-smoothstep(.14,.3,c.r-pale))));
  if(room>.5||side>.001){
    // In a room, take away the grey behind him. His hair and shirt are dark and his skin has colour,
    // so each pixel tells how much of it is him; the matte says where to look.
    vec3 m=texture2D(matte,v01.xy).rgb; float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));
    float own=max(pow(clamp((m.g-(c.r+c.g+c.b)/3.-.02)/(m.g-.27),0.,1.),.85),clamp((hi-lo-.05)/.15,0.,1.));
    float a=max(own*m.b,m.r);
    vec4 him=vec4(max(c-(1.-a)*m.g,0.),a);
    // The photo's very top edge has no room to blend, and showed as a dotted line over hair that comes close to it.
    him*=step(.0015,v01.y);
    // Turned well to one side, he comes from photos of him turned: calm, smiling, saying aa or mm, eyes closed.
    // vt.z is where they always show: hair, ears, cheeks and jaw. His features come from them too, as far as
    // one of the five fits what his face is doing (g.w is the part that none does). vt.w is his neck.
    vec4 t=texture2D(turned,vt.xy), g=mix(upT,lowT,vz.x)*vz.y; float fits=1.-g.w;
    vec3 ct=(t.rgb*max(0.,fits-g.x-g.y-g.z)+texture2D(tSmile,vx.xy).rgb*g.x+texture2D(tAa,vx.zw).rgb*g.y+texture2D(tMm,vy.xy).rgb*g.z)/max(fits,.001);
    t.rgb=mix(mix(t.rgb,ct,smoothstep(0.,.08,fits)),texture2D(tShut,vy.zw).rgb,lid);
    float w=side*max(vt.z,max(fits,lid)*smoothstep(0.,.5,vz.y));
    // On his neck only skin blends with skin, so neither collar shows through.
    float bare=smoothstep(.16,.36,min(c.r,t.r));
    him=mix(mix(him,vec4(t.rgb*t.a,t.a),w),mix(him,vec4(t.rgb*him.a,him.a),w*t.a*bare),vt.w);
    // Half way, where the two edges differ a little, he stays solid instead of letting the room through.
    float firm=mix(him.a,smoothstep(.3,.7,him.a),4.*w*(1.-w)); him=vec4(him.rgb*firm/max(him.a,.01),firm);
    if(room<.5)him=vec4(him.rgb+(1.-him.a)*m.g,1.);
    gl_FragColor=vec4(him.rgb*lit(),him.a); return;
  }
  // Melt the photo's edges into the backdrop around it.
  vec2 v0=v01.xy, e=clamp(v0,vec2(.004),vec2(.996,.8));
  c=mix(texture2D(s0,vec2(v0.x<.5?.004:.996,e.y),4.5).rgb,c,smoothstep(0.,.05,min(v0.x,1.-v0.x)));
  c=mix(texture2D(s0,vec2(e.x,.004),2.5).rgb,c,smoothstep(0.,.05,v0.y));
  gl_FragColor=vec4(c,1.);}`;
// Eyeballs and the backdrop. The gaze slides the iris without moving the lids.
const HOLE_VS = `attribute vec2 pos,ta; attribute float shade; uniform vec4 view; varying vec2 a; varying float s;
void main(){a=ta;s=shade;gl_Position=vec4(pos*view.xy+view.zw,0.,1.);}`;
const HOLE_FS = `precision highp float; uniform sampler2D A; uniform float soft; uniform vec4 iris; uniform float irisR; ${LIT}
varying vec2 a; varying float s;
void main(){float g=irisR>0.?1.-smoothstep(irisR*.9,irisR*2.3,distance(a,iris.xy+iris.zw)):0.;
  gl_FragColor=vec4(texture2D(A,a-iris.zw*g,soft).rgb*s*lit(),1.);}`;
// His upper lashes, from the photo of his eyes closed. They only darken what lies under them, and ride on the lid.
const LASH_FS = `precision highp float; uniform sampler2D A; varying vec2 a; varying float s;
void main(){float dark=dot(texture2D(A,a).rgb,vec3(1.))/max(.05,dot(texture2D(A,a,3.5).rgb,vec3(1.)));
  gl_FragColor=vec4(vec3(mix(1.,smoothstep(.15,.95,dark),s)),1.);}`;
// The room, filling the stage like a photo behind him, and fading from one hour to the next.
const ROOM_VS = `attribute vec2 pos; uniform vec2 fit; varying vec2 a; void main(){a=pos*fit*vec2(.5,-.5)+.5;gl_Position=vec4(pos,0.,1.);}`;
const ROOM_FS = `precision highp float; uniform sampler2D A,B; uniform float turn,t,still,karak; uniform vec2 sway; varying vec2 a;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.7,78.2)))*437.5);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 p=(a-.5)*.97+.5+sway; vec3 c=mix(texture2D(A,p),texture2D(B,p),turn).rgb;
  // Light from the window drifts as if leaves moved outside it, less towards the far wall.
  c*=1.+still*(noise(vec2(p.x*2.2-t*.05,p.y*1.6+t*.03))-.5)*.16*(1.1-p.x);
  // Steam from the karak on the table.
  float up=(.89-p.y)/.46, curl=(noise(vec2(p.y*9.+t*.4,t*.12))-.5)*.05*up;
  vec2 q=vec2((p.x-.122-curl)/(.013+.03*up),p.y);
  float plume=exp(-q.x*q.x)*smoothstep(0.,.1,up)*smoothstep(1.,.15,up);
  float wisp=smoothstep(.25,.8,noise(vec2(q.x*1.3+noise(vec2(p.y*16.+t*.7,1.))*1.6,p.y*15.+t*.8)));
  c=mix(c,vec3(1.,.94,.86)*(.42+.62*smoothstep(.1,.6,c.r)),still*karak*plume*wisp*.7);
  gl_FragColor=vec4(c,1.);}`;

// What belongs to one character. pictures: where the files are. cut: what takes away the grey behind them.
// neck: where the shoulders start, and over how far. crop: how far down the photo shows. eyes: the photo whose eyeballs show.
// lids: photos of the lids half and almost down, if there are any. Without them a blink goes straight to the closed photo.
// almond: how much sooner the corners of an eye close than its middle.
export const CHIEF = {
  name: 'Chief', label: 'Chief, a man with dark curly hair and a short beard', pictures: 'assets/', cut: 'assets/rooms/matte.webp',
  expressions: EXPRESSIONS, push: PUSH, strong: STRONG, neck: [315, 70], crop: CROP, eyes: 'listen',
};

export class Face {
  constructor(host, who = CHIEF) {
    this.host = host; this.who = who;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', who.label);
    host.append(this.canvas);
    this.name = 'neutral'; this.level = USUAL;
    this.felt = {up: {}, low: {}}; this.favours = Math.random() < .5 ? -1 : 1; this.skew = 0; this.tired = 0;
    this.trace = null; this.flick = {next: 4000}; this.air = {until: 0}; this.lungs = 0; this.breathing = 0; this.shaking = null;
    this.mode = 'idle';            // idle | listening | thinking | speaking
    this.mouth = () => null;       // while speaking, returns {open, photos, force}: see voice.js
    this.opening = 0;              // current lip gap
    this.now = {up: {}, low: {}, shut:0, tilt:0, nod:0, turn:0, gx:0, gy:0, lean:0, close:0, energy:0};
    this.follow = {turn:0, tilt:0}; this.settled = {x:0, tilt:0};
    this.chair = {x:0, low:0, size:0, tilt:0, from:null, at:0, next:Infinity}; this.sat = {x:0, low:0, size:0, tilt:0}; this.space = 0;     // his body, a moment behind his head
    this.play = {next:0}; this.human = 14000;
    this.point = {x:0, y:0, until:0};
    this.gaze = {x:0, y:0, next:0};
    this.pose = {turn:0, tilt:0, nod:0, brow:0, face:'listen', next:0, mode:'idle'};
    this.heard = 0;                // how loudly you are speaking, 0 to 1
    this.moves = []; this.lately = {}; this.lastly = {};      // his last few of each kind, and when each movement last came
    this.blinkAt = 1200; this.blink0 = -1e4; this.last = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.rooms = {}; this.room = null; // which room he sits in; none is the grey studio
    this.ready = this.load().catch(e => { console.error(e); this.still(); });
  }

  // `quick` for a face he was asked to make.
  express(name, level, quick = false) {
    if (!this.who.expressions[name]) return;
    // No two smiles are alike: a little stronger or weaker, and more on one side.
    if (name !== this.name) { this.vary = .88 + Math.random()*.2; this.lop = this.favours*(Math.random() < .15 ? -1 : 1)*(.1 + Math.random()*.22); }
    this.quick = quick;
    if (name !== this.name && TRACE[this.name]) this.trace = {photo: TRACE[this.name], left: .42*this.level};
    if (GRAVE.includes(name) && this.trace?.photo === 'smile' || WARM.includes(name)) this.trace = null;
    if (name === 'surprised' && this.name !== name) this.blink(180);
    this.name = name; this.level = LEVEL[level] ?? USUAL;
  }
  // People blink as one thought ends and the next begins.
  blink(wait = 0) { this.blinkAt = Math.min(this.blinkAt, performance.now() + wait); }
  // Looks aside for a moment, then back at you, and stays with you a while.
  glance(ms) {
    const t = performance.now(), side = Math.random() < .5 ? -1 : 1;
    // Down as well as up. A blink often covers the change.
    this.gaze = {x: side*(.35 + Math.random()*.25), y: Math.random() < .4 ? .2 + Math.random()*.25 : -.12 - Math.random()*.25, next: t + ms, back: true};
    if (Math.random() < .35 && t - this.blink0 > 700) this.blink();
  }
  // One of these, though not one of the last two, or the last one if there are few.
  other(what, all, fits = () => true) {
    const last = this.lately[what] ??= [], fit = all.filter(fits), unused = fit.filter(x => !last.includes(x)), from = unused.length ? unused : fit, one = from[Math.random()*from.length | 0];
    last.push(one); if (last.length > Math.min(2, new Set(all).size/2 | 0)) last.shift();
    return one;
  }
  inhale() { const t = performance.now(); if (t > this.air.until) this.air = {kind: 'in', at: t, until: t + 420}; }
  sigh() { const t = performance.now(); this.air = {kind: 'sigh', at: t, until: t + 2100}; }
  chuckle(ms) { this.shaking = {at: performance.now(), ms}; }
  // nod, shake, wink, shrug, or away for a glance aside. On request also brows, eyes (shut a moment) and a look
  // left, right, up or down. The same one doesn't come again too soon unless you asked for it: people don't
  // have one move they repeat.
  gesture(kind, size = 1, asked = false) {
    const t = performance.now(), rest = REST[kind] ?? 0;
    if (!asked && t - (this.lastly[kind] ?? -Infinity) < rest) return false;
    this.lastly[kind] = t;
    if (kind === 'down') { this.look(around(.5), 1, 1500); this.point.far = 2; this.moves.push({kind, size, at: t}); return true; }
    if (LOOKS[kind]) { this.look(...LOOKS[kind], 1500); this.point.far = 2.4; return true; }
    if (kind === 'away') return this.glance(900 + Math.random()*500);
    // A nod while listening often comes with a longer blink, which reads as "I've got it".
    if (kind === 'nod' && this.mode === 'listening' && Math.random() < .5) { this.agrees = true; this.blink(120); }
    this.moves.push({kind, size: asked ? Math.max(size, 1.25) : size, at: t, ...(asked && kind === 'wink' && {ms: 700})}); return true;
  }
  // He leans on a word: a small dip of the head, and now and then the brows go up with it.
  accent() {
    if (this.who.lively?.vary) {
      // Her dips are never twice as deep or as long, some go up, and some words do without.
      const kind = Math.random(); if (kind < .15) return;
      this.moves.push({kind: 'beat', size: (kind < .32 ? -.5 : .35 + Math.random()*.85)*(.7 + Math.random()*.5), side: around(.8), ms: 360 + Math.random()*420, at: performance.now()});
      if (Math.random() < .5) this.brows = .3 + Math.random()*.9;
      return;
    }
    this.moves.push({kind: 'beat', size: .6 + Math.random()*.6, side: Math.random() - .5, at: performance.now()});
    if (Math.random() < .6) this.brows = .7 + Math.random()*.5;
  }
  // Called while you speak, so he leans in and reacts to your voice.
  hearing(level) { this.heard = Math.max(this.heard, clamp(level, 0, 1)); }
  // Where you are in front of him, from the camera, -1 to 1 each way. Null when he can't tell.
  see(x, y) { this.you = x === null ? null : {x: clamp(x, -1, 1), y: clamp(y, -1, 1)}; }
  // Somewhere for a moment. With `away` set he takes his eyes off you to do it.
  look(x, y, away = 0) { this.point = {x: clamp(x, -1, 1), y: clamp(y, -1, 1), away: !!away, until: performance.now() + (away || 2500)}; }

  // Loads what cuts him out of the grey behind him.
  cut() {
    return this.cutting ??= fetch(this.who.cut).then(r => { if (!r.ok) throw Error(`matte: ${r.status}`); return r.blob(); }).then(b => createImageBitmap(b)).then(im => { this.matte = this.texture(im); }).catch(e => { this.cutting = null; throw e; });
  }

  // Seats him in a room, or back in the studio with null. Call it again as the light changes.
  async sit(name) {
    await this.ready;
    if (!this.gl || name === this.seat) return;
    this.seat = name;
    if (name) {
      const load = n => this.rooms[n] ??= fetch(`assets/rooms/${n}.webp`).then(r => { if (!r.ok) throw Error(`${n}: ${r.status}`); return r.blob(); }).then(b => createImageBitmap(b)).then(im => ({ratio: im.width/im.height, texture: this.texture(im)}));
      try { const [view] = await Promise.all([load(name), this.cut()]); if (this.seat !== name) return; name = {name, view, light: lightOf(name), at: performance.now(), from: this.room, moved: !!this.room && placeOf(this.room.name) !== placeOf(name)}; name.from && (name.from.from = null); }
      catch (e) { console.error(e); this.seat = this.room?.name ?? null; delete this.rooms[name]; return; }
    }
    this.room = name; document.body.toggleAttribute('data-room', !!name);
  }

  // Without WebGL he is a still photo with a voice.
  still() {
    const img = new Image();
    img.src = this.who.pictures + 'neutral.webp'; img.alt = this.who.name; img.className = 'still';
    this.host.replaceChildren(img);
  }

  async load() {
    const get = async f => { const r = await fetch(this.who.pictures + f); if (!r.ok) throw Error(`${f}: ${r.status}`); return r; };
    const photo = n => get(n + '.webp').then(r => r.blob()).then(b => createImageBitmap(b));
    const [mesh, ...images] = await Promise.all([get('face.json').then(r => r.json()), ...FIRST.map(photo)]);
    const m = this.mesh = mesh, n = m.base.length;
    const flat = a => Float32Array.from(a.flat());
    this.base = flat(m.base); this.pos = new Float32Array(n*2); this.posed = new Float32Array(n*2);
    this.delta = Object.fromEntries(Object.entries(m.deltas).map(([k, v]) => [k, flat(v)]));
    // How much of each point is shoulder and chest: nothing on the head, nothing at the photo's sides.
    this.torso = Float32Array.from(m.base, ([x, y], i) => { const d = clamp((y - this.who.neck[0])/this.who.neck[1], 0, 1); return (1 - m.head[i]*.75)*d*d*(3 - 2*d)*Math.sqrt(Math.max(0, Math.sin(clamp(x/m.size, 0, 1)*Math.PI))); });
    this.zone = Float32Array.from(m.base.flatMap((_, i) => [m.lower[i], m.inner[i], Math.max(...m.lids[i].map(Math.abs)), +(Math.min(...m.lids[i]) < 0)]));

    const how = {alpha:false, antialias:true}, two = this.canvas.getContext('webgl2', how);
    const gl = this.gl = two ?? this.canvas.getContext('webgl', how);
    if (!gl) throw Error('WebGL is unavailable');
    // A phone may take the graphics away, for one when you fold it. He holds still until they are back.
    this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.gl = null; const t = setTimeout(() => this.still(), 8000); this.canvas.addEventListener('webglcontextrestored', () => { clearTimeout(t); if (!this.canvas.isConnected) this.host.replaceChildren(this.canvas); const seat = this.seat; Object.assign(this, {turns: null, rooms: {}, room: null, seat: null, matte: null, cutting: null}); this.load().then(() => this.sit(seat)).catch(() => this.still()); }, {once: true}); }, {once: true});
    this.photos = {};              // name: {texture, uv}, once it has arrived
    const buffer = (data, kind = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
    const add = (name, image) => {
      if (!this.gl) return;
      const uv = new Float32Array(n*2);
      uv.set(flat(m.uv[m.panels.indexOf(name)]));
      this.photos[name] = {texture: this.texture(image), uv: buffer(uv)};
    };
    images.forEach((im, i) => add(FIRST[i], im));
    // The photos of him turned, and where each point of his face falls in them.
    const picture = f => fetch(`${this.who.pictures}${f}.webp`).then(r => { if (!r.ok) throw Error(`${f}: ${r.status}`); return r.blob(); }).then(b => createImageBitmap(b, {premultiplyAlpha: 'none'}));
    const turned = async side => {
      const seen = m.seen[side], [calm, ...rest] = await Promise.all([picture('turn' + side), ...TURNED.map(k => picture(`turn${side}-${k}`))]);
      if (!this.gl) return;
      const pairs = (a, b) => buffer(Float32Array.from(a.flatMap((q, i) => [...q, ...b[i]])));
      return {
        swell: flat(m.swell[side]), texture: this.texture(calm, gl.RGBA), more: rest.map(im => this.texture(im)), seen,
        uv: pairs(seen.calm, m.rim.map((v, i) => [v, m.neck[i]])), uvs: [pairs(seen.smile, seen.aa), pairs(seen.mm, seen.closed)],
      };
    };
    // Mouths next, since he may be asked to talk at once. One that fails to load is just not used.
    const rest = [...m.mouths, ...m.panels.filter(p => !m.mouths.includes(p) && !FIRST.includes(p))];
    this.all = Promise.all([BIG && this.cut().then(() => Promise.all([turned('L'), turned('R')])).then(([L, R]) => { if (L && R) this.turns = {L, R}; }).catch(e => console.error(e)), ...[0, 1, 2, 3].map(async () => { while (rest.length) { const p = rest.shift(); await photo(p).then(im => add(p, im)).catch(e => console.error(e)); } })]);
    this.wall = this.program(ROOM_VS, ROOM_FS); this.wallBuf = buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    this.skin = this.program(SKIN_VS, SKIN_FS); this.hole = this.program(HOLE_VS, HOLE_FS); this.lash = this.program(HOLE_VS, LASH_FS);
    this.zoneBuf = buffer(this.zone);
    this.tris = buffer(Uint16Array.from(m.tri.flat()), gl.ELEMENT_ARRAY_BUFFER); this.triCount = m.tri.length*3;
    this.posBuf = gl.createBuffer(); this.holeBuf = gl.createBuffer(); this.lipBuf = gl.createBuffer();
    this.watching ??= new ResizeObserver(() => { this.resize(); if (this.gl && this.view) this.frame(this.last); }); this.watching.observe(this.host);     // drawn at once, or he would blink out
    this.resize();
    const tick = t => { if (!this.gl) return; this.frame(t); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }

  texture(image, kind = this.gl.RGB) {
    const gl = this.gl, texture = gl.createTexture(), two = 'WebGL2RenderingContext' in window && gl instanceof WebGL2RenderingContext;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, kind, kind, gl.UNSIGNED_BYTE, image);
    if (two) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, two ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    image.close();
    return texture;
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
    const CROP = this.who.crop, s = Math.min((h - 40)/(CROP - 14)*BACK, w/390), side = clamp(w/h - 1.1, 0, .5)*.2;    // a little to one side where there is room
    this.view = [2*s/w, -2*s/h, -2*s*this.mesh.pivot[0]/w - side, 2*s*CROP/h - 1];
    // On a call he holds the phone himself, at arm's length.
    if (this.near) {
      const {size} = this.mesh;
      // Held upright his whole photo fits across, shoulders and all. On its side only its upper part fills the edges.
      const upright = w/450*(size - 20) < h*.86, s = upright ? w/450 : Math.max(w > h ? h*.76/(CROP - 14) : w/470, h*.62/(CROP - 14)), low = upright ? size - 6 : CROP;
      this.view = [2*s/w, -2*s/h, -2*s*this.mesh.pivot[0]/w, 2*s*low/h - 1];
      // How far from the middle he may sit. Upright, his shoulders have to go on filling the picture.
      this.space = upright ? .07 : clamp((w/h - .9)*.34, .06, .17);
    } else this.space = 0;
  }

  // Nobody holds a phone dead centre. Each call he sits somewhere else in the picture, and every few minutes he shifts.
  settleIn() {
    const side = Math.random() < .5 ? -1 : 1;
    this.chair = {...this.sat = {x: side*(.5 + Math.random()*.5), low: Math.random(), size: around(1), tilt: around(1)}, from: null, at: 0, next: performance.now() + 80000 + Math.random()*80000};
  }
  shift(t) {
    const from = {...this.sat}, side = Math.sign(from.x) || 1, stays = Math.random() < .65;
    let x; do x = (stays ? side : -side)*(stays ? .3 + Math.random()*.7 : .25 + Math.random()*.35); while (Math.abs(x - from.x) < .25);
    this.chair = {x, low: Math.random(), size: around(1), tilt: -Math.sign(from.tilt || 1)*(.4 + Math.random()*.6), from, at: t, next: t + 130000 + Math.random()*170000};
    this.air = {kind: 'in', at: t, until: t + 420}; this.blink(500);
  }

  frame(t) {
    const dt = Math.max(0, Math.min(.05, (t - this.last)/1000)); this.last = t; this.step = dt;
    const s = this.now, e = this.who.expressions[this.name], still = this.calm.matches ? .35 : 1, habit = HABITS[this.mode];
    const talk = this.mouth(), live = this.who.lively ?? {}, far = live.head ?? 1;     // see HER in her.js
    const full = this.level*(WARM.includes(this.name) ? this.vary ?? 1 : 1), to = {shut: (e.shut ?? 0) + this.tired*.13, close: CLOSE[this.name]*full || 0, tilt: (e.tilt ?? 0)*full, nod: (e.nod ?? 0)*full, turn: (e.turn ?? 0)*full, gx: e.gx ?? 0, gy: e.gy ?? 0, lean: this.mode === 'listening' ? 1 + this.heard*.6 : 0, energy: 0};
    this.heard *= Math.exp(-dt*2.5);
    const up = {}, low = {};
    const comes = this.quick ? AT_ONCE : COMES[this.name] ?? SLOWLY;
    for (const [part, side] of [['up', up], ['low', low]]) {
      const felt = this.felt[part];
      for (const k in {...felt, ...e[part]}) {
        const goal = (e[part]?.[k] ?? 0)*full, was = felt[k] ?? 0;
        felt[k] = was + (goal - was)*(1 - Math.exp(-dt*(goal > was ? comes : this.quick ? AT_ONCE : LEAVES)));
        if (felt[k] > .004) side[k] = felt[k]; else if (!goal) delete felt[k];
      }
    }
    this.skew += ((this.lop ?? 0) - this.skew)*(1 - Math.exp(-dt*2.5));
    if (this.trace) {
      this.trace.left *= Math.exp(-dt/4.5);
      const {photo, left} = this.trace;
      up[photo] = (up[photo] ?? 0) + left*.7; low[photo] = (low[photo] ?? 0) + left;
      if (left < .03) this.trace = null;
    }
    // A flicker now and then: a lip press, a half smile, a lift of the brow.
    const f = this.flick;
    if (t > f.next && !f.what) {
      f.what = this.other('flick', FLICKERS, ([part, photo]) => (part === 'up' || !talk) && !(photo === 'smile' && GRAVE.includes(this.name))); f.at = t;
    }
    if (f.what) {
      const [part, photo, much, ms] = f.what, p = (t - f.at)/ms;
      if (p >= 1) this.flick = {next: t + 3500 + Math.random()*7500};
      else { const side = part === 'up' ? up : low; side[photo] = (side[photo] ?? 0) + much*Math.sin(p*Math.PI); }
    }
    if (talk) {
      // Words own the mouth. The mood stays only as a hint around it.
      const said = Object.values(talk.photos).reduce((a, b) => a + b, 0), keep = 1 - .75*Math.min(1, said);
      for (const k in low) low[k] *= ['laugh', 'joy', 'amused', 'smile', 'surprised', 'shock'].includes(k) ? keep*.35 : keep;
      if (low.laugh || low.joy || low.amused || low.smile) low.soft = (low.soft ?? 0) + keep*.6;
      // Louder syllables open wider, and the loudest borrow from the stronger photos.
      const force = talk.force ?? .6, lift = clamp((force - .4)/.45, 0, 1)*.9;
      for (const [k, v] of Object.entries(talk.photos)) {
        const w = v*(['mbp', 'fv', 'oo', 'w'].includes(k) ? 1 : .66 + .5*force);
        low[k] = w*(this.who.strong[k] ? 1 - lift : 1);
        if (this.who.strong[k]) low[this.who.strong[k]] = w*lift;
      }
      to.energy = talk.open*(.5 + force*.8);
      up.listen = (up.listen ?? 0) + s.energy*.22;
    }

    // Hers wander without a rhythm, and each phrase has its own manner: see `how` below.
    const vary = live.vary, wander = vary ? this.wanders ??= Array.from({length: 9}, () => new Wander()) : null, how = vary ? this.how ??= {dip: 1, chin: 1, brow: 1, stay: 0, pace: 1} : null;
    this.brows = (this.brows ?? 0)*Math.exp(-dt*(live.brows ? 2.6 : 4.5));
    if (talk?.sway && !['concern', 'serious'].includes(this.name)) up.surprised = (up.surprised ?? 0) + clamp((this.voiced?.pitch ?? 0) - (live.brows ? .1 : .35), 0, .5)*(live.brows ?? .5)*(how?.brow ?? 1);     // brows rise with the pitch
    if (this.brows > .02 && !['concern', 'serious'].includes(this.name)) up.surprised = (up.surprised ?? 0) + this.brows*(live.brows ?? .5);

    // His brows, eyes and cheeks change with each phrase, and more so when he is loud.
    if (talk && t > this.play.next) {
      this.play = {what: this.other('play', PLAYS, p => !p.not?.includes(this.name)), much: .7 + Math.random()*.4, next: t + 900 + Math.random()*1500};
    }
    if (talk) {
      const {what, much} = this.play, now = much*(.55 + s.energy*.6);
      for (const k in what.up) up[k] = (up[k] ?? 0) + what.up[k]*now;
      for (const k in what.low) low[k] = (low[k] ?? 0) + what.low[k]*now*.6;
    } else this.play.next = 0;
    // Now and then he swallows, wets his lips or shifts in his seat, never while he talks.
    if (t > this.human && !talk) {
      const kind = this.other('human', HUMAN); this.moves.push({kind, size: 1, at: t});
      this.human = t + 22000 + Math.random()*26000;
    }
    for (const m of this.moves) {
      const p = clamp((t - m.at)/(m.ms ?? LASTS[m.kind] ?? 950), 0, 1), w = Math.sin(p*Math.PI);
      if (m.kind === 'brows') up.surprised = (up.surprised ?? 0) + Math.min(1, w*1.6)*Math.min(.9, m.size*.75);
      if (m.kind === 'swallow') low.mm = (low.mm ?? 0) + w*.6;
      if (m.kind === 'lips') { low.mm = (low.mm ?? 0) + Math.sin(clamp(p*1.7, 0, 1)*Math.PI)*.8; low.soft = (low.soft ?? 0) + Math.sin(clamp(p*1.7 - .7, 0, 1)*Math.PI)*.35; }
      if (m.kind === 'settle' && !m.done) { m.done = true; this.settled = {x: around(9), tilt: around(1.6)}; this.air = {kind: 'in', at: t, until: t + 420}; }
    }

    // A real change of posture: he lifts himself a little and comes down somewhere else.
    if (this.near && t > this.chair.next && this.mode === 'listening' && this.heard < .05) this.shift(t);
    const seat = this.chair, moved = seat.from ? clamp((t - seat.at)/1500, 0, 1) : 1;
    for (const k of ['x', 'low', 'size', 'tilt']) this.sat[k] = seat.from ? seat.from[k] + (seat[k] - seat.from[k])*smooth(moved) : seat[k];
    this.rising = Math.sin(moved*Math.PI)*still;

    // When he has said his piece he is looking at you: it's your turn.
    if (this.mode === 'listening' && this.was === 'speaking' && this.gaze.back) this.gaze = {x: 0, y: 0, next: t + 900 + Math.random()*900};
    this.was = this.mode;
    // Small eye movements, so he never stares. He looks at you while listening.
    if (t > this.gaze.next && this.gaze.back) { this.gaze = {x: 0, y: 0, next: t + 1500 + Math.random()*900}; if (Math.random() < .35 && t - this.blink0 > 700) this.blink(); }
    if (t > this.gaze.next) {
      // People look away about a third of the time they talk, to find the next words.
      if (talk && Math.random() < .3) this.glance(500 + Math.random()*800);
      // Listening, they hardly leave the other person, and only for a moment.
      else if (this.mode === 'listening' && Math.random() < .09) this.glance(280 + Math.random()*350);
      // Looking at someone, eyes hop between theirs and their mouth, once or twice a second. Held still, they look dead.
      else this.gaze = {x: around(habit.eyes + .1), y: around(habit.eyes*.5 + .07), next: t + 280 + Math.random()*Math.random()*2200};
    }
    // Every so often he settles into a new pose; sooner when what he is doing changes.
    const pose = this.pose;
    if (t > pose.next || pose.mode !== this.mode) {
      const [turn, tilt, nod] = habit.shift, [least, more] = habit.every;
      Object.assign(pose, {turn: around(turn), tilt: around(tilt), nod: around(nod), face: Math.random() < .7 ? 'listen' : 'focused', brow: Math.random() < habit.brow ? .25 + Math.random()*.25 : 0, next: t + least + Math.random()*more, mode: this.mode});
      if (Math.random() < habit.nod) this.gesture('nod', .55 + Math.random()*.25);
    }
    to.turn += pose.turn*still; to.tilt += pose.tilt*still; to.nod += pose.nod*still;
    up[pose.face] = (up[pose.face] ?? 0) + pose.brow;
    up.listen = (up.listen ?? 0) + (this.mode === 'listening' ? this.heard*.25 : 0);
    to.gx += this.gaze.x; to.gy += this.gaze.y;
    to.close += this.heard*.012;
    for (const m of this.moves) { if (m.kind === 'lean') to.close += .075*m.size; if (m.kind === 'back') to.close -= .045*m.size; }
    if (this.you && !(this.point.away && t < this.point.until)) {
      // Quick to start and slow to settle, as eyes and then a head are. He still looks away to think.
      const near = this.mode === 'thinking' ? .2 : 1, at = this.eyed ??= {x: 0, y: 0}, k = 1 - Math.exp(-dt*7);
      at.x += (this.you.x*near - at.x)*k; at.y += (this.you.y*near - at.y)*k;
      // Mostly his head follows. His eyes stay near the lens, or he would seem to look past you.
      to.gx += at.x*.14; to.gy += at.y*.1; to.turn += at.x*.3;
    } else if (t < this.point.until && this.mode !== 'thinking') { const far = this.point.far ?? (this.point.away ? 1.7 : 1); to.gx += this.point.x*.35*far; to.gy += this.point.y*.3*far; }
    to.gx = clamp(to.gx, -.9, .9); to.gy = clamp(to.gy, -.9, .7);
    to.turn += to.gx*(this.gaze.back ? 1.1 : .6);

    const ease = (from, goal, rate) => from + (goal - from)*(1 - Math.exp(-dt*rate));
    // Lips move much faster than moods.
    for (const p in this.photos) {
      s.up[p] = ease(s.up[p] ?? 0, up[p] ?? 0, 7);
      s.low[p] = ease(s.low[p] ?? 0, low[p] ?? 0, this.mesh.mouths.includes(p) ? 17 : talk ? 14 : 8);
    }
    const rates = {close: this.name === 'surprised' ? 6 : 1.9, gx:42, gy:42, shut:14, energy:4, turn:3.5, tilt:3, nod:3.5};
    for (const k in to) s[k] = ease(s[k], to[k], rates[k] ?? 5);

    // Blinks, sway and gestures sit on top of the eased pose.
    // One quick blink every few seconds, never evenly, and now and then two together.
    if (t > this.blinkAt) { this.blink0 = t; this.blinkAt = t + (Math.random() < (talk ? .26 : .24) ? 700 + Math.random()*800 : 2500 - Math.log(1 - Math.random()*.95)*(talk ? 5600 : 3000)); this.lazy = .9 + Math.random()*.25; this.held = this.agrees ? 170 : 0; this.agrees = false; }
    // As measured in people: shut in under 80 ms, closed for about 50, most of the way open in the next 140, and the last
    // bit slowly. A lid that lingers just above the lower one looks like a lizard's. People blink more while they talk,
    // and unevenly: two or three close together, then none for a while.
    // Tired, his lids are heavier and slower.
    const shutting = (t - this.blink0)/(1 + this.tired*.7)/(this.lazy ?? 1), b = shutting < 100 ? shutting : Math.max(100, shutting - (this.held ?? 0)), blink = b < 78 ? smooth(b/78) : b < 126 ? 1 : b < 266 ? 1 - .88*Math.sin((b - 126)/140*Math.PI/2) : b < 440 ? .12*(1 - (b - 266)/174)**2 : 0;
    let nod = 0, turn = 0, wink = 0, closed = 0, lids = 0;
    this.moves = this.moves.filter(m => {
      const p = (t - m.at)/(m.ms ?? LASTS[m.kind] ?? 950); if (p > 1) return false;
      const w = Math.sin(p*Math.PI);
      if (m.kind === 'nod') nod += w*Math.sin(p*Math.PI*3)*7*(m.size ?? 1);
      if (m.kind === 'beat') { nod += w*w*4.5*m.size*far; turn += w*w*m.side*.5*far; }
      if (m.kind === 'shake') turn += w*Math.sin(p*Math.PI*4)*1.1;
      if (m.kind === 'wink') wink = Math.min(1, w*(m.size > 1.2 ? 1.5 : 1));
      if (m.kind === 'down') { const held = Math.min(1, w*2); lids = Math.max(lids, held*.3); nod += held*4.5*m.size; }
      if (m.kind === 'lean') nod += Math.min(1, w*2)*2.5;
      if (m.kind === 'eyes') closed = Math.min(1, w*3);
      if (m.kind === 'swallow') nod += w*w*3 - Math.sin(p*Math.PI*2)*1.2;
      return true;
    });
    // The upper lids go down with his eyes.
    lids = Math.max(lids, clamp(s.gy, 0, 1)*.45);
    // While he talks his head mostly keeps moving a little; listening, it calms down.
    this.roams = ease(this.roams ?? 0, talk ? 1 : this.mode === 'listening' ? .62 : .3, talk ? 3 : 1.2); this.roamed = (this.roamed ?? 0) + dt*1000*(.4 + this.roams*.6);
    const pace = dt*(.4 + this.roams*.6), roam = seed => (vary ? wander[seed].step(pace*2.3) : drift(this.roamed*4.4, seed))*this.roams*still, sway = seed => vary ? wander[seed].step(dt*.9) : drift(t, seed);
    // Breathing: slow at rest, a breath in before he talks, let out as he goes.
    const grave = GRAVE.includes(this.name), air = this.air, since = t - air.at;
    this.breathing += (vary ? 1 + wander[4].step(dt*.5)*.35 : 1)*dt*2*Math.PI/(grave ? 5.6 : this.mode === 'thinking' ? 3.6 : 4.4);
    let want = Math.sin(this.breathing)*.5 + Math.sin(this.breathing*2)*.08, rate = 6;
    if (t < air.until) { want = air.kind === 'in' ? 1.1 : since < 700 ? 2.3 : -1.5; rate = air.kind === 'in' ? 7 : since < 700 ? 4.5 : 2.4; }
    else if (talk) { want = -.35 + Math.sin(this.breathing)*.2; rate = .9; }
    this.lungs = ease(this.lungs, want*still, rate);
    let shake = 0, lift = this.lungs*3.1;
    if (this.shaking) {
      const p = (t - this.shaking.at)/this.shaking.ms;
      if (p >= 1) this.shaking = null; else shake = Math.sin((t - this.shaking.at)/1000*2*Math.PI*4.6)*Math.sin(Math.min(1, p*1.15)*Math.PI)*still;
    }
    for (const m of this.moves) if (m.kind === 'shrug') { const w = Math.sin(Math.min(1, (t - m.at)/950)*Math.PI); lift += w*w*13*m.size; }
    // His shoulders come round after his head, less far and later, and stay a while.
    const body = this.follow, goal = this.settled;
    body.turn = ease(body.turn, (s.turn + turn*.3)*still, 2.1); body.tilt = ease(body.tilt, (s.tilt*.5 + goal.tilt + (this.near ? this.sat.tilt*1.3 : 0))*still, 1.8);
    body.x = ease(body.x ?? 0, goal.x*still, 2.2);
    // His head goes with his voice through the whole sentence: chin up as it rises, down and forward as it swells or falls
    // away at the end. Each phrase leans to one side, seldom the same way as the last.
    const heard = talk?.sway, v = this.voiced ??= {pitch: 0, swell: 0, side: 1, tip: 1, low: true, turn: 0, tilt: 0};
    v.pitch = ease(v.pitch, heard?.pitch ?? 0, heard ? 16 : 5); v.swell = ease(v.swell, heard?.swell ?? 0, heard ? 16 : 5);
    if (v.swell < .3) v.low = true;
    else if (v.low && v.swell > .45) { v.low = false; if (vary) this.manner(v); else v.side = (Math.random() < .7 ? -Math.sign(v.side) : Math.sign(v.side))*(.4 + Math.random()*.6); if (!vary) v.tip = around(1); if (live.brows && Math.random() < (vary ? .4 : .65)) this.brows = Math.max(this.brows, .5 + Math.random()*.5); }
    // Between two phrases her head needn't come back to the middle: it may stay where the last one left it.
    const held = how && heard ? how.stay + (1 - how.stay)*v.swell : v.swell, quick = how?.pace ?? 1;
    v.turn = ease(v.turn, v.side*held*1.1, 4*quick); v.tilt = ease(v.tilt, v.tip*held*1.5, 3.2*quick);
    if (how) for (const k of ['dip', 'chin']) v[k] = ease(v[k] ?? 1, how[k], 3);
    this.draw({
      body, shoulders: lift + shake*5 + this.rising*7,
      turn: s.turn + turn + v.turn*far*still + sway(1)*.8*still + roam(5),
      nod: s.nod + nod + shake*2 + (t < air.until && air.kind === 'sigh' && since > 600 ? Math.sin(Math.min(1, (since - 600)/1500)*Math.PI)*5 : 0) + s.gy*2 + (s.energy*(heard ? .8 : 3) + (v.swell*.8*(v.dip ?? 1) - v.pitch*(v.chin ?? 1))*5.5*far)*still + sway(2)*1.8*still + roam(6)*7.5,
      tilt: s.tilt + v.tilt*far*still + roam(8)*3 + (this.near ? this.sat.tilt*.9 + this.rising*(this.chair.x - (this.chair.from?.x ?? this.chair.x))*2 : 0)*still + sway(3)*1.1*still + (vary ? sway(7) : Math.sin(t/900))*s.energy*.6*still,
      breath: this.lungs*2.2,
      shutL: clamp(Math.max(s.shut + lids + blink, wink, closed), 0, 1), shutR: clamp(Math.max(s.shut + lids + blink, closed), 0, 1),
    });
  }

  // How she goes with the next phrase: which way, how much with the chin and how much with the brows. Often one of them hardly moves.
  manner(v) {
    const some = (least, most) => Math.random() < .25 ? least : least + Math.random()*(most - least);
    this.how = {dip: Math.random() < .2 ? -.5 : some(.3, 1.9), chin: some(.55, 1.6), brow: some(.2, 2.3), stay: Math.random() < .5 ? .3 + Math.random()*.5 : 0, pace: .6 + Math.random()*.9};
    v.side = around(1.15); v.tip = around(1.15);
  }

  draw({turn, nod, tilt, breath, shoulders = 0, shutL, shutR, body = {turn: 0, tilt: 0, x: 0}}) {
    const widest = this.who.lively?.widest ?? WIDEST; turn = widest*Math.tanh(turn/widest); if (this.who.lively?.vary) nod = 26*Math.tanh(nod/26);
    const gl = this.gl, m = this.mesh, s = this.now, n = m.base.length;
    const {base, pos, posed, delta} = this;
    pos.set(base);
    // The fold above each eye tucks in as it opens, so it isn't pushed any further.
    const crease = this.crease ??= Float32Array.from({length: n}, (_, i) => Math.max(...m.eyes.flatMap(e => e.up.map(u => clamp(2 - Math.hypot(base[i*2] - base[u*2], base[i*2+1] - base[u*2+1])/18, 0, 1)))));
    // The strongest few photos; what is left of any other is too faint to miss.
    const mix = Object.keys(this.photos).filter(p => delta[p] && p !== 'closed').map(p => ({p, d: delta[p], up: s.up[p] ?? 0, low: s.low[p] ?? 0}))
      .filter(k => Math.max(k.up, k.low) > .012).sort((a, b) => Math.max(b.up, b.low) - Math.max(a.up, a.low)).slice(0, SLOTS);
    const total = side => Math.max(1, mix.reduce((a, k) => a + k[side], 0)), allUp = total('up'), allLow = total('low');
    for (const k of mix) {
      k.up /= allUp; k.low /= allLow;
      const lop = SMILES.includes(k.p) ? this.skew : 0;
      const push = 1 + ((this.who.push[k.p] ?? 1) - 1)*clamp(1.4 - Math.abs(turn)*.8, 0, 1);    // turned, his far cheek has no room for it
      for (let i = 0; i < n; i++) {
        const w = (k.up + (k.low - k.up)*m.lower[i])*(1 + (push - 1)*(1 - crease[i]))*(lop ? 1 + lop*m.lower[i]*clamp((base[i*2] - m.pivot[0])/50, -1, 1) : 1);
        pos[i*2] += k.d[i*2]*w; pos[i*2+1] += k.d[i*2+1]*w;
      }
    }

    // Few faces open both eyes alike, and blended photos make it worse, so bring them most of the way to the same
    // height. Nor may they open much past the photo his eyeballs come from, or the irises stretch.
    const LIDS = ['blinkL', 'blinkR'], mean = (eye, f) => [2, 3, 4, 5, 6].reduce((a, k) => a + f(eye.up[k], eye.low[k]), 0)/5;
    const open = m.eyes.map(eye => mean(eye, (u, l) => pos[l*2+1] - pos[u*2+1])), middle = (open[0] + open[1])/2;
    m.eyes.forEach((eye, k) => {
      const d = delta[LIDS[k]], most = mean(eye, (u, l) => m.eyeShape[l][1] - m.eyeShape[u][1])*WIDE;
      const lower = (open[k] - Math.min(most, open[k] + (middle - open[k])*EVEN))/mean(eye, u => d[u*2+1]);
      for (let i = 0; i < 468; i++) pos[i*2+1] += d[i*2+1]*lower;
    });

    // Lids travel from wherever the expression left them down to the lower lid.
    [[shutL, 'blinkL', m.eyes[0]], [shutR, 'blinkR', m.eyes[1]]].forEach(([shut, key, eye]) => {
      if (shut < .001) return;
      const mid = eye.up[4], want = delta[key][mid*2+1];
      const gap = pos[eye.low[4]*2+1] - pos[mid*2+1] - .4, k = shut*Math.max(0, gap/want);
      const ring = new Set(eye.up);
      for (let i = 0; i < n; i++) if (!ring.has(i)) { pos[i*2] += delta[key][i*2]*k; pos[i*2+1] += delta[key][i*2+1]*k; }
      // The lid's edge lands exactly on the lower lid, all the way along.
      // It gets there from the corners inwards, so the opening keeps its almond shape instead of turning into a flat slit.
      eye.up.slice(1, -1).forEach((u, at, all) => {
        const there = 1 - Math.pow(1 - shut, 1 + Math.abs(at/(all.length - 1)*2 - 1)*(this.who.almond ?? 1.1));
        let j = 1;
        while (j < eye.low.length - 1 && pos[eye.low[j]*2] < pos[u*2]) j++;
        const a = eye.low[j-1], b = eye.low[j], f = clamp((pos[u*2] - pos[a*2])/(pos[b*2] - pos[a*2]), 0, 1);
        pos[u*2+1] += (pos[a*2+1] + (pos[b*2+1] - pos[a*2+1])*f - pos[u*2+1])*there;
      });
    });

    this.opening = pos[14*2+1] - pos[13*2+1];

    // Turn the head the way his turned photos do.
    const [px, py] = m.pivot, a = tilt*Math.PI/180, cos = Math.cos(a), sin = Math.sin(a), grow = 1 + s.lean*.03;
    const side = turn > 0 ? delta.turnR : delta.turnL, far = Math.tanh(Math.abs(turn)*.32), turns = this.turns;
    const swing = 9*Math.tanh(body.turn*.4), lean = body.tilt*Math.PI/180;
    for (let i = 0; i < n; i++) {
      const x = pos[i*2], y = pos[i*2+1], h = m.head[i], near = 14 - Math.min(m.z[i], 12)*.35;
      const qx = x - px + side[i*2]*far, qy = y - py + side[i*2+1]*far + nod*(.6 + near*.012);
      const rx = (qx*cos - qy*sin)*grow + px, ry = (qx*sin + qy*cos)*grow + py;
      posed[i*2] = x + (rx - x)*h; posed[i*2+1] = y + (ry - y)*h - breath*.9*(.4 + .6*h) - shoulders*this.torso[i];
      // The body leans and swings a little under it, and carries the head along.
      posed[i*2] += body.x + swing*this.torso[i]; posed[i*2+1] += (x - px)*lean*this.torso[i];
    }
    // Past half way the turned photo takes over his outline, in a third of a second.
    const which = turn > 0 ? 'R' : 'L', full = turns?.[which];
    this.aside = clamp((this.aside ?? 0) + (this.step ?? 0)*(full && (this.showing === which || !this.aside) && far > (this.aside > 0 ? .26 : .4) ? 2.8 : -2.8), 0, 1);
    // Swinging back fast, it has to be gone by the time he faces you.
    if (this.showing) this.aside = Math.min(this.aside, this.showing === which ? clamp((far - .04)/.2, 0, 1) : 0);
    if (this.aside > 0 && (!this.showing || this.aside < .15)) this.showing = which;
    if (!turns) this.aside = 0;
    if (!this.aside) this.showing = null;
    // As it does, his outline grows into the one in that photo, so the two never show side by side.
    const into = this.showing && turns[this.showing].swell, grown = this.aside*this.aside*(3 - 2*this.aside);
    if (into) for (let i = 0; i < n; i++) { posed[i*2] += into[i*2]*grown; posed[i*2+1] += into[i*2+1]*grown; }
    // Keep the photo's outer edge still, so it meets the backdrop.
    if (!this.room) for (let i = 468; i < n; i++) if (base[i*2] < 1 || base[i*2] > m.size-1 || base[i*2+1] < 1) { posed[i*2] = base[i*2]; posed[i*2+1] = base[i*2+1]; }

    // Leaning in or back, he comes nearer or goes further off as a whole, from where he sits.
    const sat = this.near ? this.sat : {x: 0, low: 0, size: 0}, near = (1 + (this.now.close ?? 0))*(1 + sat.size*.035);
    this.shown = [this.view[0]*near, this.view[1]*near, this.view[2]*near + sat.x*this.space, (this.view[3] + 1)*near - 1 - sat.low*.05];
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.lit();
    if (this.room) this.behind(); else {
    // The backdrop carries on past the photo's sides.
    const off = 4000, S = m.size, e = 2/S;
    const patch = (x0, y0, x1, y1, u0, v0, u1, v1, soft = 4.5) => this.fill([[x0,y0,u0,v0], [x1,y0,u1,v0], [x0,y1,u0,v1], [x1,y1,u1,v1]].map(q => [...q, 1]), 'neutral', undefined, 0, soft);
    for (const [x0, x1, u] of [[-off, 1, e], [S-1, S+off, 1-e]]) { patch(x0, 0, x1, S*.8, u, e, u, .8); patch(x0, S*.8, x1, S, u, .8, u, .8); }
    patch(-off, -off, 0, 1, e, e, e, e); patch(0, -off, S, 1, e, e, 1-e, e, 2.5); patch(S, -off, S+off, 1, 1-e, e, 1-e, e);
    }

    // Eyes: a steady eyeball that the lids slide over.
    const [r0, r1] = m.eyeUv, toUv = (x, y) => [r0[0]*x + r0[1]*y + r0[2], r1[0]*x + r1[1]*y + r1[2]], E = m.eyeBox;
    m.eyes.forEach((eye, side) => {
      const dim = 1 - .65*(side ? shutR : shutL);   // the lid's shadow
      const lid = side ? shutR : shutL, down = 1 - smooth(clamp((lid - .62)/.3, 0, 1));      // once the lid hides them, eyes come back to the middle, or only white shows
      // Opened wider than in the photo they come from, they grow sideways too, so the iris stays round.
      const tall = [3, 4, 5].reduce((a, k) => { const u = eye.up[k], l = eye.low[k]; return a + (pos[l*2+1] - pos[u*2+1])/(m.eyeShape[l][1] - m.eyeShape[u][1] - .9); }, 0)/3, wider = Math.sqrt(Math.max(1, tall));
      const rows = [];
      eye.up.forEach((u, k) => {
        const l = eye.low[k], top = m.eyeShape[u][1] + .6, bottom = m.eyeShape[l][1] - .3;
        const edge = k === 0 || k === eye.up.length - 1;
        const at = i => { const x0 = pos[i*2] + (m.eyeShape[i][0] - pos[i*2])*(edge ? 1 : .5), x = edge ? x0 : eye.iris[0] + (x0 - eye.iris[0])/wider, y = pos[i*2+1]; return toUv(x, edge ? m.eyeShape[i][1] : clamp(y, Math.min(top, bottom), bottom)); };
        const U = at(u), L = at(l);
        rows.push([posed[u*2], posed[u*2+1], ...U, .84*dim], [posed[l*2], posed[l*2+1], ...L, dim]);
      });
      const c = toUv(...eye.iris), keep = far*Math.sign(turn)*.75;    // he keeps looking at you as his head turns
      this.fill(rows, this.who.eyes, [...c, clamp(s.gx - keep*.8, -1, 1)*6/E*down, clamp(s.gy - nod*.03 + lid*.5, -1, 1)*3/E], eye.irisR/E);
    });

    const p = this.skin;
    gl.useProgram(p.p);
    const feed = (buf, name, size = 2, stride = 0, at = 0) => { const loc = p.a(name); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, at); };
    const used = ['neutral', 'closed', ...mix.map(k => k.p)];
    while (used.length < SLOTS + 2) used.push('neutral');
    used.forEach((name, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.photos[name].texture); gl.uniform1i(p.u('s' + i), i); });
    gl.uniform1f(p.u('room'), this.room ? 1 : 0); gl.uniform1i(p.u('matte'), SLOTS + 2); gl.uniform1i(p.u('turned'), SLOTS + 3);
    const over = this.showing && this.turns[this.showing]; gl.uniform1f(p.u('side'), 0);
    if (this.matte) { gl.activeTexture(gl.TEXTURE0 + SLOTS + 2); gl.bindTexture(gl.TEXTURE_2D, this.matte); }
    if (over) [over.texture, ...over.more].forEach((tex, i) => { gl.activeTexture(gl.TEXTURE0 + SLOTS + 3 + i); gl.bindTexture(gl.TEXTURE_2D, tex); });
    ['tSmile', 'tAa', 'tMm', 'tShut'].forEach((name, i) => gl.uniform1i(p.u(name), SLOTS + 4 + i));
    // How much of each turned photo fits his face now, above and below.
    const share = part => { const sum = {}; for (const k of mix) { const a = ASIDE[k.p] ?? 'none'; sum[a] = (sum[a] ?? 0) + k[part]; } return ['smile', 'aa', 'mm', 'none'].map(a => sum[a] ?? 0); };
    gl.uniform4fv(p.u('upT'), share('up')); gl.uniform4fv(p.u('lowT'), share('low'));
    if (this.room) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    this.shine(p);
    const six = f => Array.from({length: SLOTS}, (_, i) => mix[i] ? f(mix[i], i) : 0);
    gl.uniform4fv(p.u('view'), this.shown);

    // Behind the lips: teeth and tongue from whichever photos have the mouth open, uncovered
    // from the top down as the lips part.
    const gapOf = (d, k) => Math.max(0, d[m.lipLow[k]*2+1] - d[m.lipUp[k]*2+1] + base[m.lipLow[k]*2+1] - base[m.lipUp[k]*2+1]);
    // `teeth` in the character: which photo's teeth stand behind the lips of which. Mixed, bright teeth in one and the dark
    // of the mouth in another made a grey blur, so there the strongest one shows, and only for a moment two.
    const teeth = this.who.teeth, holds = k => { const p = teeth?.[k.p]; return p && this.photos[p] && delta[p] ? p : k.p; };
    let inside = six(k => k.low*m.lipUp.reduce((a, _, j) => a + gapOf(k.d, j), 0));
    if (teeth) { const all = {}; mix.forEach((k, i) => { const p = holds(k); all[p] = (all[p] ?? 0) + inside[i]; }); inside = six(k => { const p = holds(k), sum = all[p] ?? 0; all[p] = 0; return sum**3; }); }
    const most = inside.reduce((a, b) => a + b, 0);
    if (most > .5) {
      const wide = 2 + (SLOTS + 2)*2, rows = [];
      // Turned, the teeth come from the turned photo too, if there is one with his mouth open.
      const open = name => over && this.aside > .5 && ['smile', 'aa'].includes(ASIDE[name]) ? ASIDE[name] : null;
      const shown = i => i > 1 && mix[i-2] ? holds(mix[i-2]) : used[i];
      const uvOf = (name, i) => open(name) ? over.seen[open(name)] : m.uv[m.panels.indexOf(shown(i))];
      const bind = turned => used.forEach((name, i) => { if (!open(name) && shown(i) !== name) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.photos[turned ? shown(i) : name].texture); } if (open(name)) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, turned ? over.more[TURNED.indexOf(open(name))] : this.photos[name].texture); } });
      bind(true);
      m.lipUp.forEach((u, j) => {
        const l = m.lipLow[j], gap = Math.max(0, pos[l*2+1] - pos[u*2+1]), over = [], under = [];
        used.forEach((name, i) => {
          const T = uvOf(name, i), full = i > 1 && mix[i-2] ? gapOf(delta[shown(i)], j) : 0, share = clamp(gap/Math.max(1, full), 0, 1);
          over.push(...T[u]); under.push(T[u][0] + (T[l][0] - T[u][0])*share, T[u][1] + (T[l][1] - T[u][1])*share);
        });
        rows.push(posed[u*2], posed[u*2+1], ...over, posed[l*2], posed[l*2+1], ...under);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lipBuf); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(rows), gl.DYNAMIC_DRAW);
      feed(this.lipBuf, 'pos', 2, wide*4, 0);
      used.forEach((_, i) => feed(this.lipBuf, 't' + i, 2, wide*4, 8 + i*8));
      const zone = p.a('zone'); gl.disableVertexAttribArray(zone); gl.vertexAttrib4f(zone, 1, 1, 0, 0);
      gl.uniform1fv(p.u('up'), six(() => 0)); gl.uniform1fv(p.u('low'), inside.map(v => v/most)); gl.uniform2f(p.u('shut'), 0, 0);
      gl.uniform1f(p.u('gleam'), this.who.lively?.gleam ?? 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, m.lipUp.length*2);
      gl.uniform1f(p.u('gleam'), 0); bind(false);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf); gl.bufferData(gl.ARRAY_BUFFER, posed, gl.DYNAMIC_DRAW);
    feed(this.posBuf, 'pos'); feed(this.zoneBuf, 'zone', 4);
    used.forEach((name, i) => feed(this.photos[name].uv, 't' + i));
    if (over) { feed(over.uv, 'tv', 4); feed(over.uvs[0], 'tx', 4); feed(over.uvs[1], 'ty', 4); gl.uniform1f(p.u('side'), this.aside*this.aside*(3 - 2*this.aside)); }
    else for (const name of ['tv', 'tx', 'ty']) gl.disableVertexAttribArray(p.a(name));
    const stages = !over && (shutL > 0 || shutR > 0) && this.who.lids?.map(n => this.photos[n]), staged = !!stages && stages.every(Boolean);
    gl.uniform1f(p.u('staged'), staged ? 1 : 0);
    if (staged) {
      // They borrow the places of the turned photos, which never show at the same time.
      stages.forEach((photo, i) => { gl.activeTexture(gl.TEXTURE0 + SLOTS + [5, 7][i]); gl.bindTexture(gl.TEXTURE_2D, photo.texture); feed(photo.uv, ['tx', 'ty'][i]); });
      const down = (a, b, v) => smooth(clamp((v - a)/(b - a), 0, 1));
      gl.uniform4f(p.u('part'), down(0, .4, shutL), down(0, .4, shutR), down(.45, .82, shutL), down(.45, .82, shutR));
    }
    gl.uniform1fv(p.u('up'), six(k => k.up)); gl.uniform1fv(p.u('low'), six(k => k.low)); gl.uniform2f(p.u('shut'), shutL, shutR);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.tris);
    gl.drawElements(gl.TRIANGLES, this.triCount, gl.UNSIGNED_SHORT, 0);
    if (!staged) m.eyes.forEach((eye, side) => this.lashes(eye, side ? shutR : shutL, posed));
    gl.disable(gl.BLEND);
  }

  // They point at you while his eyes are open, so they show only as the lid comes down. Once it lands, the photo has them.
  lashes(eye, shut, posed) {
    const seen = clamp((shut - .12)/.4, 0, 1)*clamp((1 - shut)/.14, 0, 1); if (seen < .01) return;
    const {gl, lash: p, mesh: m} = this, uv = m.uv[m.panels.indexOf('closed')], long = 9*clamp(shut*1.3, .3, 1), low = 9/m.size;
    const rows = eye.up.map((u, k) => { const s = seen*Math.sin(k/(eye.up.length - 1)*Math.PI)**.5; return [[posed[u*2], posed[u*2+1] - .6, uv[u][0], uv[u][1] - low*.07, s], [posed[u*2], posed[u*2+1] + long, uv[u][0], uv[u][1] + low, s]]; }).flat();
    gl.useProgram(p.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.photos.closed.texture);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.holeBuf); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(rows.flat()), gl.DYNAMIC_DRAW);
    [['pos', 2, 0], ['ta', 2, 8], ['shade', 1, 16]].forEach(([name, size, at]) => { const loc = p.a(name); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 20, at); });
    gl.uniform4fv(p.u('view'), this.shown); gl.uniform1i(p.u('A'), 0);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ZERO, gl.ONE);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, rows.length);
  }

  // The light on him now, easing over when the room changes.
  lit() {
    const r = this.room; this.turn = r?.from ? Math.min(1, (performance.now() - r.at)/(r.moved ? 500 : 2500)) : 1;
    const plain = [[1, 1, 1], [1, 1, 1], [1, 0, 0], [0, 0, 0]], to = r?.light ?? plain, from = r?.from?.light ?? to;
    this.light = to.map((side, i) => side.map((v, k) => from[i][k] + (v - from[i][k])*this.turn));
  }
  shine(p) {
    ['dark', 'bright', 'way', 'glow'].forEach((name, i) => this.gl.uniform3fv(p.u(name), this.light[i]));
    // Top of the face, chin and both temples, with some room for his hair.
    const {posed: q, shown: v} = this, x = i => (q[i*2]*v[0] + v[2] + 1)/2*this.canvas.width, y = i => (q[i*2+1]*v[1] + v[3] + 1)/2*this.canvas.height;
    this.gl.uniform4f(p.u('head'), (x(234) + x(454))/2, (y(10) + y(152))/2, 1/Math.max(1, (x(454) - x(234))*.58), 1/Math.max(1, (y(10) - y(152))*.66));
  }
  behind() {
    const gl = this.gl, p = this.wall, {view, from} = this.room, wide = this.canvas.width/this.canvas.height/view.ratio;
    gl.useProgram(p.p);
    [from?.view ?? view, view].forEach((v, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, v.texture); gl.uniform1i(p.u('AB'[i]), i); });
    // The view sways a touch, as if someone held the camera, and he moves less than the wall behind him.
    const t = performance.now(), still = this.calm.matches ? 0 : 1;
    gl.uniform1f(p.u('t'), t/1000 % 3600); gl.uniform1f(p.u('still'), still); gl.uniform2f(p.u('sway'), drift(t*.35, 7)*.006*still, drift(t*.3, 9)*.004*still);
    gl.uniform1f(p.u('turn'), this.turn); gl.uniform1f(p.u('karak'), (from ? steams(from.name) : steams(this.room.name))*(1 - this.turn) + steams(this.room.name)*this.turn); gl.uniform2f(p.u('fit'), Math.min(1, wide), Math.min(1, 1/wide));
    const loc = p.a('pos'); gl.bindBuffer(gl.ARRAY_BUFFER, this.wallBuf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // Draws a strip whose rows are x, y, uv, shade, from one photo.
  fill(rows, name, iris = [0, 0, 0, 0], irisR = 0, soft = 0) {
    const gl = this.gl, p = this.hole;
    gl.useProgram(p.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.photos[name].texture);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.holeBuf); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(rows.flat()), gl.DYNAMIC_DRAW);
    [['pos', 2, 0], ['ta', 2, 8], ['shade', 1, 16]].forEach(([name, size, at]) => { const loc = p.a(name); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 20, at); });
    gl.uniform4fv(p.u('view'), this.shown); gl.uniform1i(p.u('A'), 0); gl.uniform1f(p.u('soft'), soft); this.shine(p);
    gl.uniform4fv(p.u('iris'), iris); gl.uniform1f(p.u('irisR'), irisR);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, rows.length);
  }
}
