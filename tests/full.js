// Полная гонка без графики: восемь машин и мотоциклов, три круга.
import { makeRace } from '../src/game/race.js';
import { makeTrack } from '../src/game/track.js';
export function full(expect, id, level, flow = 'off') {
  const T = makeTrack(id), kinds = ['coupe', 'hatch', 'sportbike', 'classic'], R = makeRace({ track: T, level, vehicle: kinds[level.length % 4], auto: true, seed: 11, flow, props: flow !== 'off' }); let falls = 0, hits = 0, out = 0; const top = {};
  while (R.list.some(q => !q.done) && R.t < 420) { R.step(); for (const e of R.take()) { if (e.kind === 'crash') falls++; if (e.kind === 'hit' && e.power > .3) hits++; } if (R.steps % 60 === 0) for (const q of R.list) { if (Math.abs(q.o.d) > T.half + .8) out++; top[q.id] = Math.max(top[q.id] || 0, q.o.u); } }
  const L = R.rank(), times = L.map(q => q.done), best = {}; for (const q of L) best[q.id] = Math.min(best[q.id] || 1e9, q.best);
  if (process.env.SHOW) console.log(id, level, 'финиш', times.map(t => t.toFixed(1)).join(' '), 'лучшие', JSON.stringify(best, (k, v) => typeof v === 'number' ? +v.toFixed(1) : v), 'падений', falls, 'ударов', hits, 'вне дороги', out, 'км/ч', JSON.stringify(top, (k, v) => typeof v === 'number' ? Math.round(v * 3.6) : v));
  expect(times.every(t => t > 0)).toBe(true); expect(L.map(q => q.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]); expect(times[7] - times[0]).toBeLessThan(flow !== 'off' ? 100 : level === 'easy' ? 60 : 45); expect(falls).toBeLessThan(flow !== 'off' ? 16 : 9);
}
