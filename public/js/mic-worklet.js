// Turns the microphone into short 16 kHz pieces, on the audio thread.
const RATE = 16000, PIECE = 800;   // 50 ms

registerProcessor('mic', class extends AudioWorkletProcessor {
  piece = new Int16Array(PIECE); filled = 0; sum = 0; count = 0; phase = 0; power = 0;

  process([[input]]) {
    if (!input) return true;
    for (const v of input) {
      // Average the samples that fall within each output sample.
      this.sum += v; this.count++; this.phase += RATE;
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      const s = Math.max(-1, Math.min(1, this.sum/this.count));
      this.sum = this.count = 0; this.power += s*s;
      this.piece[this.filled++] = s*32767;
      if (this.filled === PIECE) {
        this.port.postMessage({sound: this.piece, loud: Math.sqrt(this.power/PIECE)});
        this.piece = new Int16Array(PIECE); this.filled = 0; this.power = 0;
      }
    }
    return true;
  }
});
