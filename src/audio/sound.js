// Весь звук делается в коде: двигатели, шины, дождь, удары, отсчёт. Файлов с записями нет.
import { clamp } from '../game/math.js';
import { makeMusic } from './music.js';

export function makeSound(volume) {
  let ctx = null, main, fx, wet, noise, ready = null, music = null, live = null, mute = false; const base = import.meta.env?.BASE_URL || './';
  const level = () => { if (!ctx) return; const v = volume(), t = ctx.currentTime; main.gain.setTargetAtTime(mute ? 0 : 1, t, .05); fx.gain.setTargetAtTime(v.sound ** 1.5, t, .05); music.level(v.music ** 1.5 * .55); };
  /** Браузер разрешает звук только после первого нажатия */
  const wake = () => {
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A({ latencyHint: 'interactive' }); main = ctx.createGain(); fx = ctx.createGain(); const press = ctx.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; fx.connect(main); main.connect(press).connect(ctx.destination);
      const N = ctx.sampleRate * 2, b = noise = ctx.createBuffer(2, N, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1; }
      // эхо улицы: затухающий шум
      const ir = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const k = i / d.length; lp += ((Math.random() * 2 - 1) - lp) * (.6 - .5 * k); d[i] = lp * Math.pow(1 - k, 3.2) * (i < 900 ? i / 900 : 1); } } const rev = ctx.createConvolver(); rev.buffer = ir; wet = ctx.createGain(); wet.gain.value = .22; wet.connect(rev).connect(fx);
      music = makeMusic(ctx, main); ready = ctx.audioWorklet ? ctx.audioWorklet.addModule(`${base}audio/engine.js`).then(() => true, () => false) : Promise.resolve(false); level();
    }
    if (ctx.state === 'suspended') ctx.resume(); return ctx;
  };
  const filter = (type, f, q = .7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  /** Шум, который всё время идёт, а громкость и тон меняются */
  const stream = (...chain) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = noise; s.loop = true; g.gain.value = 0; let n = s; for (const c of chain) n = n.connect(c); n.connect(g).connect(fx); s.start(0, Math.random()); return { g: g.gain, chain, stop() { s.stop(); g.disconnect(); } }; };
  const burst = (f, q, v, len, type = 'bandpass', to = f) => { const t = ctx.currentTime, s = ctx.createBufferSource(), g = ctx.createGain(), b = filter(type, f, q); s.buffer = noise; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(1e-4, t + len); s.connect(b).connect(g); g.connect(fx); g.connect(wet); s.start(t, Math.random(), len + .05); };
  const tone = (f, v, len, type = 'sine', to = f, at = 0) => { const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(1e-4, t + len); o.connect(g); g.connect(fx); g.connect(wet); o.start(t); o.stop(t + len + .05); };
  const motor = (kind, near) => { const n = new AudioWorkletNode(ctx, 'engine', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { kind } }), lp = filter('lowpass', 9000, .4), g = ctx.createGain(), pan = ctx.createStereoPanner(); g.gain.value = 0; n.connect(lp).connect(g).connect(pan).connect(fx); if (near) g.connect(wet); return { kind, rpm: n.parameters.get('rpm'), load: n.parameters.get('load'), g: g.gain, lp: lp.frequency, pan: pan.pan, stop() { n.port.postMessage('stop'); n.disconnect(); pan.disconnect(); } }; };

  const S = {
    wake, level, get on() { return !!ctx && ctx.state === 'running'; }, toggle() { mute = !mute; level(); return mute; }, get state() { return ctx?.state; },
    /** Начать заезд: завести двигатели и погоду */
    async race(R, { rain, track }) {
      S.quiet(); if (!wake()) return; const mark = live = { R, parts: [], others: [] }; music.play(track); if (!await ready || live !== mark) return;
      const add = p => (mark.parts.push(p), p), me = R.me.o.spec; mark.me = add(motor(me.model, true)); mark.others = [0, 1].map(() => null);
      mark.wind = add(stream(filter('lowpass', 500, .3))); mark.road = add(stream(filter('bandpass', 900, .5))); mark.squeal = add(stream(filter('bandpass', 950, 9), filter('peaking', 1900, 6))); mark.grit = add(stream(filter('bandpass', 320, .8))); mark.metal = add(stream(filter('bandpass', 2600, 5))); mark.jet = add(stream(filter('bandpass', 700, 1.6))); if (rain) { mark.rain = add(stream(filter('highpass', 1800, .3), filter('lowpass', 8200, .3))); mark.rain.g.setTargetAtTime(.034, ctx.currentTime, .8); } mark.wet = rain;
    },
    /** Раз в кадр. cam: откуда слушаем */
    update(cam) {
      const M = live; if (!M?.me || !ctx) return; const R = M.R, o = R.me.o, t = ctx.currentTime, set = (p, v, k = .035) => p.setTargetAtTime(v, t, k), v = clamp(Math.abs(o.u) / 70), slip = clamp((Math.abs(o.slip) - .1) * 3.4 + (o.hand && o.u > 4 ? .4 : 0) + (o.spin > .4 && o.throttle > .6 && o.u < 24 && !M.wet ? .3 : 0)) * (o.air || o.fall ? 0 : 1);
      const load = o.shift > 0 ? 0 : R.t < 0 ? R.input.throttle : o.throttle; set(M.me.rpm, o.rpm, .02); set(M.me.load, load, .02); set(M.me.g, o.fall ? .1 : .25 + .13 * load); set(M.me.lp, 2600 + 5200 * load + 3000 * o.rpm / o.spec.red);
      set(M.wind.g, v * v * .32); set(M.wind.chain[0].frequency, 260 + 900 * v); set(M.road.g, (M.wet ? .085 : .035) * Math.sqrt(v) * (o.air ? .1 : 1)); set(M.road.chain[0].frequency, (M.wet ? 1900 : 520) + 1400 * v); set(M.squeal.g, slip * (M.wet ? .05 : .24) * clamp(Math.abs(o.u) / 12)); set(M.squeal.chain[0].frequency, 780 + 260 * clamp(Math.abs(o.u) / 30) + 60 * Math.sin(t * 23)); set(M.grit.g, o.surface && !o.air ? .3 * Math.sqrt(v) : 0); set(M.metal.g, o.scrape * .16); set(M.jet.g, o.boosting ? .12 : 0, .08); set(M.jet.chain[0].frequency, o.boosting ? 1500 : 500, .25);
      // двое ближайших соперников слышны сами по себе, с набегающим тоном
      const near = R.list.filter(q => !q.me).map(q => ({ q, d: Math.hypot(q.o.x - cam.position.x, q.o.y - cam.position.y, q.o.z - cam.position.z) })).sort((a, b) => a.d - b.d).slice(0, 2), e = cam.matrixWorld.elements;
      M.others.forEach((m, i) => { const N = near[i]; if (!N || N.d > 70) { if (m) set(m.g, 0); return; } const p = N.q.o; if (!m || m.kind !== p.spec.model) { if (m) { m.stop(); M.parts.splice(M.parts.indexOf(m), 1); } m = M.others[i] = motor(p.spec.model); M.parts.push(m); } const dx = (p.x - cam.position.x) / N.d, dz = (p.z - cam.position.z) / N.d, to = (o.vx - p.vx) * dx + (o.vz - p.vz) * dz; set(m.rpm, p.rpm * clamp(340 / (340 - to), .8, 1.25), .03); set(m.load, R.t < 0 ? .3 : p.throttle); set(m.g, .2 / (1 + N.d * N.d * .012)); set(m.lp, 5200 / (1 + N.d * .035)); set(m.pan, clamp(dx * e[0] + dz * e[2], -1, 1) * .7); });
    },
    quiet() { if (!live) return; live.parts.forEach(p => p.stop()); live = null; music?.stop(); },
    hold(v) { if (!ctx) return; fx.gain.setTargetAtTime(v ? 0 : volume().sound ** 1.5, ctx.currentTime, .06); if (v) music.duck(true); else music.duck(false); },
    song(name) { if (wake()) music.play(name); },
    play(name, k = 1) {
      if (!ctx || ctx.state !== 'running') return;
      if (name === 'tick') tone(620, .07, .06, 'triangle', 760); else if (name === 'count') { tone(440, .3, .34); tone(880, .08, .2); } else if (name === 'go') { tone(880, .34, .8); tone(1320, .14, .7); } else if (name === 'lap') [660, 880].forEach((f, i) => tone(f, .16, .3, 'triangle', f, i * .09)); else if (name === 'best') [660, 830, 990, 1320].forEach((f, i) => tone(f, .17, .4, 'triangle', f, i * .085)); else if (name === 'finish') [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .2, .9, 'triangle', f, i * .11));
      else if (name === 'hit') { tone(120 + 40 * Math.random(), .75 * k, .22, 'sine', 42); burst(900, .8, .6 * k, .2, 'bandpass', 260); burst(3400, 3, .22 * k, .3); } else if (name === 'crash') { tone(95, .9, .35, 'sine', 36); for (let i = 0; i < 5; i++) setTimeout(() => ctx && burst(700 + Math.random() * 2600, 2.5, .3, .16), i * 90 + Math.random() * 50); } else if (name === 'land') { tone(90, .6 * k, .2, 'sine', 45); burst(420, .8, .3 * k, .14); }
    },
  };
  return S;
}
