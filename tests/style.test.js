import { test, expect } from 'vitest';
import { makeRace } from '../src/game/race.js';
import { GOALS } from '../src/game/style.js';
import { makeTrack } from '../src/game/track.js';

const T = makeTrack('city'), started = opts => { const R = makeRace({ track: T, rivals: 0, seed: 3, ...opts }); while (R.t < .1) R.step(); R.take(); return R; };
/** Поставить игрока позади чужой машины сбоку от неё и дать проехать мимо */
const slip = gap => { const R = started({ flow: 'normal' }), c = R.traffic.list.find(c => c.kind !== 'bus' && c.dir > 0 && Math.abs(T.at(c.o.s).k) < 1e-3 && Math.abs(T.at(c.o.s + 40).k) < 1e-3 && !R.traffic.list.some(q => q !== c && Math.abs(R.traffic.rel(q.o.s, c.o.s)) < 60 && q.dir > 0)), o = R.me.o, d = c.o.d + c.o.spec.half[0] + o.spec.half[0] + gap, p = T.point(c.o.s - 9, d); Object.assign(o, { x: p.x, z: p.z, h: p.h, vx: p.tx * 34, vz: p.tz * 34, u: 34, wf: 34, wr: 34, i: T.index(c.o.s - 9), s: T.wrap(c.o.s - 9), d }); for (let i = 0; i < 110; i++) { R.input.throttle = 1; R.step(); } return R; };

test('впритирку даёт очки, широкий обгон нет', () => { const A = slip(.5), B = slip(2.2); expect(A.style.stats.near).toBe(1); expect(A.style.pot).toBeGreaterThan(80); expect(A.style.mult).toBe(2); expect(A.take().some(e => e.kind === 'near')).toBe(true); expect(B.style.stats.near).toBe(0); });
test('копилка переходит в счёт с множителем, а удар её сжигает', () => { const R = started({}), Y = R.style; Y.add(100, 'проба', 2); expect(Y.mult).toBe(3); while (Y.left > 0) R.step(); expect(Y.sum).toBe(300); expect(Y.pot).toBe(0); expect(Y.mult).toBe(1); Y.add(500, 'проба'); R.me.o.hit = .5; Y.step(1 / 120); expect(Y.pot).toBe(0); expect(Y.sum).toBe(300); expect(R.take().some(e => e.kind === 'burn' && e.points === 1000)).toBe(true); });
test('заданий три, все разные и выполнимые', () => { for (let seed = 0; seed < 40; seed++) { const R = makeRace({ track: T, seed, rivals: seed % 2 ? 7 : 0 }), ids = R.style.goals.map(g => g.id); expect(new Set(ids).size).toBe(3); for (const id of ids) { expect(GOALS[id].flow || GOALS[id].props || GOALS[id].only).toBeFalsy(); if (!(seed % 2)) expect(GOALS[id].rivals).toBeFalsy(); } } });
test('выполненное задание засчитывается один раз', () => { const R = started({}), Y = R.style, g = Y.goals[0], was = Y.sum; Y.stats[g.id] = g.need; Y.step(1 / 120); Y.step(1 / 120); expect(g.done).toBe(true); expect(Y.sum - was).toBe(1500); expect(R.take().filter(e => e.kind === 'goal').length).toBe(1); });
