// His eyes. Off until you turn them on, and off again whenever the page is opened. While on, one
// small picture goes with each thing you say; nothing is recorded, and the site keeps no copy.
const WIDE = 512;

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

export function eyes() {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  const video = document.createElement('video'), canvas = document.createElement('canvas');
  Object.assign(video, {muted: true, playsInline: true, autoplay: true});
  const start = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'user', width: {ideal: 640}}});
    if (!me.wanted) return stream.getTracks().forEach(t => t.stop());     // hung up while the browser was asking
    me.stream = stream; video.srcObject = stream; video.play().catch(() => {});
    keep(stream, () => me.stream === stream, start, () => me.close());
  };
  // A video that was moved or resized may stop by itself.
  video.addEventListener('pause', () => { if (me.stream) setTimeout(() => video.play().catch(() => {}), 200); });
  const me = {
    video, stream: null, onstop() {}, onopen() {},
    async open() {
      if (me.stream) return;
      me.wanted = true; await start();
      if (me.stream) me.onopen();
    },
    close() {
      me.wanted = false; if (!me.stream) return;
      me.stream.getTracks().forEach(t => { t.onended = t.onmute = null; t.stop(); });
      me.stream = video.srcObject = null; me.onstop();
    },
    // What he sees now, as a small JPEG in base64, or undefined with his eyes closed.
    look() {
      if (!me.stream || !video.videoWidth) return;
      canvas.width = Math.min(WIDE, video.videoWidth); canvas.height = Math.round(canvas.width*video.videoHeight/video.videoWidth);
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', .7).split(',')[1];
    },
  };
  return me;
}
