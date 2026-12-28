// Looks for your face and hand in the camera's picture, on your own device. Pictures come in and only
// numbers go out: where your face is, how much you smile, and what your hand is doing.
// A plain worker rather than a module, since the vision library loads itself with importScripts.
(() => {
// Nothing leaves this site from here, whatever the library would like to report.
const near = url => new URL(url, self.location.href).origin === self.location.origin, fetching = self.fetch, open = XMLHttpRequest.prototype.open;
self.fetch = (what, how) => near(what.url ?? what) ? fetching(what, how) : Promise.reject(TypeError('Only this site.'));
XMLHttpRequest.prototype.open = function (how, url, ...more) { if (!near(url)) throw Error('Only this site.'); return open.call(this, how, url, ...more); };

self.exports = {}; self.module = {exports: self.exports};
importScripts('../vendor/mediapipe/vision.js');
const {FaceLandmarker, GestureRecognizer} = self.module.exports.FaceLandmarker ? self.module.exports : self.exports;
const at = name => new URL('../vendor/mediapipe/' + name, self.location.href).href;
const files = {wasmLoaderPath: at('vision_wasm_internal.js'), wasmBinaryPath: at('vision_wasm_internal.wasm')};

let faces, hands;
const ready = (async () => {
  faces = await FaceLandmarker.createFromOptions(files, {baseOptions: {modelAssetPath: at('face.task')}, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true});
  postMessage({ready: true});
  hands = await GestureRecognizer.createFromOptions(files, {baseOptions: {modelAssetPath: at('gesture.task')}, runningMode: 'VIDEO', numHands: 1});
})();
ready.catch(e => postMessage({failed: String(e?.message ?? e)}));

self.onmessage = ({data: {picture, turn, time}}) => {
  const seen = {time, turn};
  try {
    const {faceLandmarks: [points], faceBlendshapes: [shapes]} = faces.detectForVideo(picture, time);
    if (points) {
      const xs = points.map(p => p.x), ys = points.map(p => p.y), left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
      const much = name => shapes?.categories.find(c => c.categoryName === name)?.score ?? 0;
      seen.face = {x: (left + right)/2, y: (top + bottom)/2, size: bottom - top, roll: Math.atan2((points[10].x - points[152].x)*picture.width, (points[152].y - points[10].y)*picture.height)*180/Math.PI, smile: (much('mouthSmileLeft') + much('mouthSmileRight'))/2, open: much('jawOpen')};
    }
    if (hands) {
      const {landmarks: [hand], gestures: [[best] = []] = []} = hands.recognizeForVideo(picture, time);
      seen.hand = hand ? {x: hand[9].x, y: hand[9].y, size: Math.hypot(hand[9].x - hand[0].x, hand[9].y - hand[0].y), sign: best?.categoryName ?? 'None'} : null;
    }
  } catch (e) { seen.failed = String(e?.message ?? e); }
  picture.close(); postMessage(seen);
};
})();
