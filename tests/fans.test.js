import { test, expect } from 'vitest';
import { places } from '../src/render/fans.js';
import { makeTrack } from '../src/game/track.js';
import { GATES, RIVER } from '../src/game/moscow.js';

test.each(['city', 'forest'])('%s: зрители стоят только за оградой, у старта тесно, у моста и арок пусто', id => {
  const T = makeTrack(id), L = places(T); expect(L.length).toBeGreaterThan(400); expect(L.length).toBeLessThan(2000);
  for (const q of L) { const loc = T.locate(q.x, q.z); expect(Math.abs(loc.d)).toBeGreaterThan(T.wall + .5); if (id === 'city') { expect(q.z > RIVER.z0 && q.z < RIVER.z1).toBe(false); for (const g of Object.values(GATES)) expect(Math.abs(q.s - g)).toBeGreaterThan(9); } }
  const start = L.filter(q => q.s < 100).length / 100, rest = L.length / T.length; expect(start).toBeGreaterThan(rest * 2); expect(places(T)).toEqual(L);
});
