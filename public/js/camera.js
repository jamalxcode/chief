// His eyes. Off until you turn them on, and off again whenever the page is opened. While on, one
// small picture goes with each thing you say; nothing is recorded, and the site keeps no copy.
const WIDE = 512;

export function eyes() {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  const video = document.createElement('video'), canvas = document.createElement('canvas');
  Object.assign(video, {muted: true, playsInline: true, autoplay: true});
  const me = {
    video, stream: null, onstop() {},
    async open() {
      if (me.stream) return;
      const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'user', width: {ideal: 640}}});
      me.stream = stream; video.srcObject = stream;
      stream.getTracks().forEach(t => { t.onended = () => me.close(); });
      video.play().catch(() => {});
    },
    close() {
      if (!me.stream) return;
      me.stream.getTracks().forEach(t => { t.onended = null; t.stop(); });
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
