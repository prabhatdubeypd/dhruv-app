class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Int16Array(1600); this.n = 0; }
  process([i]) {
    const c = i[0];
    if (c) for (let k = 0; k < c.length; k++) { this.b[this.n++] = Math.max(-1, Math.min(1, c[k])) * 32767; if (this.n === 1600) { this.port.postMessage(this.b.slice().buffer); this.n = 0; } }
    return true;
  }
}
registerProcessor("mic", Mic);
