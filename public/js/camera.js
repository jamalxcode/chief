// His eyes. Off until you turn them on, and off again whenever the page is opened. While on, one
// small picture goes with each thing you say; nothing is recorded, and the site keeps no copy.
const WIDE = 512;
const PHONE = /iphone|ipad|ipod/i.test(navigator.userAgent) || /macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1;

// Keeps a camera or microphone going when the device takes it away for a moment, as a phone that folds can: it has
// another camera on each side. `again` opens it anew, once in ten seconds at most; after that, or if it can't, `lost`.
let turnedAt = -Infinity, size = innerWidth*innerHeight;
addEventListener('resize', () => { const now = innerWidth*innerHeight; if (Math.abs(now/size - 1) > .25) turnedAt = performance.now(); size = now; });
const last = new Map();
export function keep(stream, wanted, again, lost) {
  let over = false;
  const kind = stream.getTracks()[0]?.kind, renew = async () => {
    if (over || !wanted()) return;
    over = true; stream.getTracks().forEach(t => { t.onended = t.onmute = null; t.stop(); });
    if (performance.now() - (last.get(kind) ?? -Infinity) < 10000) return lost();
    last.set(kind, performance.now());
    try { await again(); } catch { if (wanted()) lost(); }
  };
  stream.getTracks().forEach(t => {
    t.onended = renew;
    // Silent for a while after a fold means it is stuck. Otherwise you may have paused it yourself, so let it be.
    t.onmute = () => setTimeout(() => { if (t.muted && !document.hidden && performance.now() - turnedAt < 6000) renew(); }, 1500);
  });
}

// An iPhone Duo, opened: larger than any other iPhone and smaller than an iPad. Only there may the picture need turning.
const between = side => side > 500 && side < 740, unfolded = () => PHONE && (between(Math.min(screen.width, screen.height)) || between(Math.min(innerWidth, innerHeight)));

const kept = {get() { try { return Number(localStorage.getItem('chief.camera-turn')) % 4 || 0; } catch { return 0; } }, set(turn) { try { localStorage.setItem('chief.camera-turn', turn); } catch {} }};

export function eyes() {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  const video = document.createElement('video'), canvas = document.createElement('canvas');
  Object.assign(video, {muted: true, playsInline: true, autoplay: true});
  // Holds the video, which is turned inside it.
  const frame = document.createElement('div'); frame.className = 'view'; frame.append(video);
  const show = () => {
    const {turn} = me, {videoWidth: w, videoHeight: h} = video;
    frame.toggleAttribute('data-turned', turn > 0); frame.toggleAttribute('data-side', turn % 2 > 0);
    frame.style.setProperty('--turn', turn*90 + 'deg'); if (w) frame.style.setProperty('--shape', turn % 2 ? h/w : w/h);
  };
  video.addEventListener('resize', show); video.addEventListener('loadedmetadata', show);
  // Folded, the picture is right as it comes. Opened, it starts the way it was right last time.
  const fold = () => { const now = unfolded(); if (now === me.turns) return; me.turns = now; me.turn = now ? kept.get() : 0; show(); if (me.stream) me.onopen(); };
  addEventListener('resize', () => setTimeout(fold, 100));
  const start = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'user', width: {ideal: 640}}});
    if (!me.wanted) return stream.getTracks().forEach(t => t.stop());     // hung up while the browser was asking
    me.stream = stream; video.srcObject = stream; video.play().catch(() => {});
    keep(stream, () => me.stream === stream, start, () => me.close());
  };
  // A video that was moved or resized may stop by itself.
  video.addEventListener('pause', () => { if (me.stream) setTimeout(() => video.play().catch(() => {}), 200); });
  const me = {
    video, frame, turn: 0, turns: false, stream: null, onstop() {}, onopen() {},
    async open() {
      if (me.stream) return;
      me.wanted = true; fold(); await start();
      if (me.stream) me.onopen();
    },
    close() {
      me.wanted = false; if (!me.stream) return;
      me.stream.getTracks().forEach(t => { t.onended = t.onmute = null; t.stop(); });
      me.stream = video.srcObject = null; me.onstop();
    },
    // Your face says this many quarter turns stand you upright.
    face(turn) { if (turn === me.turn) return; me.turn = turn; kept.set(turn); show(); },
    // The picture as it is now, turned, on a canvas that the next one will use again.
    shot(most, turn = me.turn) {
      const side = turn % 2, [w, h] = [video.videoWidth, video.videoHeight], k = Math.min(1, most/w), c = canvas.getContext('2d');
      canvas.width = Math.round((side ? h : w)*k); canvas.height = Math.round((side ? w : h)*k);
      c.translate(canvas.width/2, canvas.height/2); c.rotate(turn*Math.PI/2); c.drawImage(video, -w*k/2, -h*k/2, w*k, h*k);
      return canvas;
    },
    // What he sees now, as a small JPEG in base64, or undefined with his eyes closed.
    look() { return me.stream && video.videoWidth ? me.shot(WIDE).toDataURL('image/jpeg', .7).split(',')[1] : undefined; },
  };
  return me;
}
