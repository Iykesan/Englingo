// Hands microphone sound to the page in blocks of 4096 samples
registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(4096); this.n = 0; }
  process([input]) {
    if (input[0]) { this.b.set(input[0], this.n); this.n += input[0].length; if (this.n >= 4096) { this.port.postMessage(this.b.slice()); this.n = 0; } }
    return true;
  }
});
