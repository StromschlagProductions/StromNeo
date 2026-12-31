// 32 ms mono frames. The worklet deliberately emits silence to the speakers.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Float32Array(512);
    this.pos = 0;
  }
  process(inputs) {
    for (const sample of inputs[0][0] || []) {
      this.frame[this.pos++] = sample;
      if (this.pos === this.frame.length) {
        this.port.postMessage(this.frame);
        this.pos = 0;
      }
    }
    return true;
  }
}
registerProcessor('strom-capture', Capture);
