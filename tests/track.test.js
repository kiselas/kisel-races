import { test, expect, describe } from 'vitest';
import { makeTrack, racingLine, LAP, LAPS, VERST, TRACKS } from '../src/game/track.js';

test('три круга это ровно семь вёрст', () => expect(LAP * LAPS).toBeCloseTo(7 * VERST, 6));
describe.each(Object.keys(TRACKS))('трасса %s', id => {
  const T = makeTrack(id);
  test('длина круга верна', () => expect(Math.abs(T.length - LAP)).toBeLessThan(1.5));
  test('шаг ровный, линия замкнута', () => { for (let i = 0; i < T.n; i++) { const j = (i + 1) % T.n; expect(Math.abs(Math.hypot(T.x[j] - T.x[i], T.z[j] - T.z[i]) - T.step)).toBeLessThan(.05); } });
  test('повороты шире, чем дорога со стеной', () => { let most = 0; for (const k of T.k) most = Math.max(most, Math.abs(k)); expect(1 / most).toBeGreaterThan(T.wall + 12); });
  test('участки дороги не налезают друг на друга', () => { let near = 1e9; for (let i = 0; i < T.n; i += 6) for (let j = 0; j < i; j += 6) if (Math.min(i - j, T.n - i + j) * T.step > 110) near = Math.min(near, Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j])); expect(near).toBeGreaterThan(2 * T.wall + 30); });
  test('уклон не круче девяти процентов', () => { for (const s of T.slope) expect(Math.abs(s)).toBeLessThan(.09); });
  test('место на трассе находится обратно', () => { for (const [s, d] of [[5, 0], [700, 3], [1500, -4], [T.length - 2, 2]]) { const p = T.point(s, d), q = T.locate(p.x, p.z); expect(Math.abs(q.d - d)).toBeLessThan(.1); expect(Math.abs(q.s - s)).toBeLessThan(.6); } });
  test('быстрая линия не выходит за дорогу', () => { for (const d of racingLine(T).d) expect(Math.abs(d)).toBeLessThan(T.half - 1); });
});
