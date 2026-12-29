// Музыка: пять петель, сделанных для этой игры (откуда они, сказано в public/licenses.txt). В гонке две сменяют друг друга.
// Границы петли в секундах: вокруг неё в файле лежит запас, чтобы добавка декодера не давала щелчка на стыке.
const LOOPS = { night: [.25, 75.24998, 2], neon: [.25, 46.70764, 3], forest: [.25, 64.19175, 2], grove: [.25, 31.73084, 3], garage: [.25, 42.91812, 1e6] };
const LISTS = { city: ['night', 'neon'], forest: ['forest', 'grove'], garage: ['garage'] }, FADE = 2.4;

export function makeMusic(ctx, out, base = './') {
  const bus = ctx.createGain(), soft = ctx.createBiquadFilter(), kept = new Map(); let vol = 0, low = false, heat = 0, list = null, at = 0, now = null, turn = 0; bus.gain.value = 0; soft.type = 'lowpass'; soft.Q.value = .4; soft.frequency.value = 16000; soft.connect(bus).connect(out);
  const load = name => { if (!kept.has(name)) kept.set(name, fetch(`${base}audio/${name}.mp3`).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b)).catch(() => { kept.delete(name); return null; })); return kept.get(name); };
  const tune = () => { const t = ctx.currentTime; bus.gain.setTargetAtTime(list ? vol * (low ? .7 : 1) : 0, t, .2); soft.frequency.setTargetAtTime(low ? 480 : 7000 + 12000 * heat, t, .18); };
  const start = (buffer, name, t, fade) => { const [a, b, turns] = LOOPS[name], s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer; s.loop = true; s.loopStart = a; s.loopEnd = b; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + fade); s.connect(g).connect(soft); s.start(t, a); return { s, g, end: t + (b - a) * turns }; };
  const drop = (q, t, fade) => { if (!q) return; q.g.gain.cancelScheduledValues(t); q.g.gain.setValueAtTime(1, t); q.g.gain.linearRampToValueAtTime(0, t + fade); q.s.stop(t + fade + .05); };
  /** Следующая вещь списка: загружаем заранее, входит, пока уходит прошлая */
  const next = async mine => { const name = list[at++ % list.length], b = await load(name); if (mine !== turn || !b) return; const t = Math.max(ctx.currentTime + .05, now ? now.end - FADE : 0), was = now; now = start(b, name, t, was ? FADE : .15); drop(was, t, FADE); if (list.length > 1) { load(list[at % list.length]); wait(mine); } };
  const wait = mine => { const ms = Math.max(500, (now.end - FADE - 4 - ctx.currentTime) * 1000); setTimeout(() => { if (mine !== turn) return; if (now.end - FADE - ctx.currentTime > 5) wait(mine); else next(mine); }, Math.min(ms, 4000)); };
  return {
    level(v) { vol = v; tune(); }, duck(v) { low = v; tune(); }, heat(v) { if (Math.abs(v - heat) > .04) { heat = v; tune(); } }, get playing() { return now && list ? list[(at - 1) % list.length] : ''; },
    play(name) { const L = LISTS[name]; low = false; if (!L || list === L) return tune(); drop(now, ctx.currentTime, .6); now = null; for (const k of kept.keys()) if (!L.includes(k)) kept.delete(k); list = L; at = 0; next(++turn); tune(); },
    stop() { turn++; drop(now, ctx.currentTime, .6); now = null; list = null; tune(); },
  };
}
