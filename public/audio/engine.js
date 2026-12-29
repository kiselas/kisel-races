// Двигатель, посчитанный по вспышкам. Каждый цилиндр толкает воздух в трубу, труба отвечает эхом: отсюда и тембр.
// Файл живёт отдельно: звуковой поток браузера грузит его сам.
const KINDS = {
  // fire: на какой доле цикла (два оборота) срабатывает цилиндр; pipe: длина трубы в секундах; low: срез низов; rough: разброс вспышек
  coupe: { fire: [0, .13, .25, .37, .5, .63, .75, .87], pipe: [.0071, .0058], back: .62, damp: .34, rough: .1, bite: 1.5 },
  hatch: { fire: [0, .25, .5, .75], pipe: [.0052, .0052], back: .56, damp: .42, rough: .07, bite: 1.2 },
  sportbike: { fire: [0, .25, .5, .75], pipe: [.0031, .0027], back: .5, damp: .6, rough: .05, bite: 1.05 },
  classic: { fire: [0, .375], pipe: [.0062, .0079], back: .66, damp: .36, rough: .16, bite: 1.7 },
};
class Engine extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'rpm', defaultValue: 900, minValue: 200, maxValue: 16000 }, { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1 }]; }
  constructor(o) {
    super(); const K = this.K = KINDS[o.processorOptions.kind] || KINDS.coupe; this.phase = Math.random(); this.gain = K.fire.map(() => 1); this.was = K.fire.map(() => 0); this.pipes = K.pipe.map(t => ({ b: new Float32Array(2048), n: Math.max(8, Math.round(t * sampleRate)), i: 0, lp: 0 })); this.dc = 0; this.last = 0; this.body = 0; this.noise = 0; this.pop = 0; this.seed = 1; this.load = 0; this.hold = 0; this.live = true; this.port.onmessage = () => { this.live = false; };
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 1073741823.5 - 1; }
  process(_, [out], P) {
    const L = out[0], R = out[1] || L, K = this.K, n = K.fire.length, k = P.rpm.length > 1, m = P.load.length > 1;
    for (let s = 0; s < L.length; s++) {
      const rpm = P.rpm[k ? s : 0], want = P.load[m ? s : 0]; this.load += (want - this.load) * .0012; const load = this.load, hz = rpm / 120; this.phase += hz / sampleRate; if (this.phase >= 1) this.phase -= 1;
      let push = 0; this.noise += (this.rnd() - this.noise) * .35;
      for (let c = 0; c < n; c++) {
        let p = this.phase - K.fire[c]; if (p < 0) p += 1; if (p < this.was[c]) { this.gain[c] = 1 + this.rnd() * K.rough * (1.6 - load); if (load < .08 && rpm > 4200 && this.rnd() > .965) this.pop = 1; } this.was[c] = p;
        const w = .11 + .05 * (1 - load); if (p < w) { const x = p / w, e = Math.sin(3.14159 * Math.sqrt(x)); push += e * e * this.gain[c] * (.25 + .75 * load) * (1 + this.noise * (.25 + .5 * load)); }
      }
      if (this.pop > .001) { push += this.rnd() * this.pop * 1.4; this.pop *= .9965; }
      const drive = push * 1.3; let a = 0, b = 0;
      this.pipes.forEach((q, j) => { const e = q.b[(q.i - q.n + 2048) & 2047]; q.lp += (e - q.lp) * K.damp; const v = drive - q.lp * K.back; q.b[q.i & 2047] = v; q.i++; if (j) b = v - e * .4; else a = v - e * .4; });
      const mix = a * .6 + b * .4; this.dc += (mix - this.dc) * .0018; let y = (mix - this.dc) * K.bite; this.body += (y - this.body) * (.09 + .22 * load); y = y * (.3 + .35 * load) + this.body * .85; y = Math.tanh(y * 1.15);
      L[s] = y * .7 + (a - b) * .05; R[s] = y * .7 - (a - b) * .05;
    }
    return this.live;
  }
}
registerProcessor('engine', Engine);
