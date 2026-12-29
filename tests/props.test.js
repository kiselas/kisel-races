import { test, expect } from 'vitest';
import { makeProps, layout, PROPS } from '../src/game/props.js';
import { makeTrack } from '../src/game/track.js';
import { makeState } from '../src/game/physics.js';
import { VEHICLES } from '../src/game/vehicles.js';

const tracks = { city: makeTrack('city'), forest: makeTrack('forest') }, T = tracks.city, one = (kind, more = []) => makeProps(T, { list: [{ kind, s: 60, d: 0, up: 0, turn: 0 }, ...more], closed: [] });
/** Машина едет прямо по оси мимо отметки 60 м */
const pass = (X, id, v, sec = 1.2, d = 0) => { const o = makeState(VEHICLES[id], T, 52, d), q = T.at(52); o.vx = q.tx * v; o.vz = q.tz * v; o.u = v; for (let i = 0; i < sec * 120; i++) { o.x += o.vx / 120; o.z += o.vz / 120; X.step([o], o); } return o; }, rest = (X, sec, s = 100) => { const o = makeState(VEHICLES.coupe, T, s, 0); for (let i = 0; i < sec * 120; i++) X.step([], o); };

test.each(['city', 'forest'])('%s: всё внутри стен, решётка свободна, горки стоят сами', id => { const X = makeProps(tracks[id]), me = makeState(VEHICLES.coupe, tracks[id], 0, 0); expect(X.list.length).toBeGreaterThan(200); for (const p of X.list) { expect(p.s > 150 && p.s < tracks[id].length - 120).toBe(true); const q = tracks[id].locate(p.x, p.z); expect(Math.abs(q.d) + .2).toBeLessThan(tracks[id].wall); } for (let i = 0; i < 240; i++) X.step([me], me); expect(X.awake.size).toBe(0); });
test('конус отлетает, ложится на землю и машину почти не держит', () => { const X = one('cone'), o = pass(X, 'coupe', 30), p = X.list[0]; expect(Math.hypot(o.vx, o.vz)).toBeGreaterThan(29.5); expect(Math.hypot(p.x - p.home.x, p.z - p.home.z)).toBeGreaterThan(5); expect(Math.hypot(p.x - p.home.x, p.z - p.home.z)).toBeLessThan(60); expect(X.take()[0]).toMatchObject({ what: 'cone', points: PROPS.cone.points, by: o }); rest(X, 8, 60); expect(X.awake.size).toBe(0); expect(p.y).toBeGreaterThan(.1); expect(p.y).toBeLessThan(.45); expect(Math.hypot(...p.q)).toBeCloseTo(1, 5); });
test('на место возвращается, только когда игрок уехал', () => { const X = one('cone'), p = X.list[0]; pass(X, 'coupe', 30); rest(X, 2, 90); expect(p.moved).toBe(true); rest(X, 1, 260); expect(p.moved).toBe(false); expect(p.x).toBe(p.home.x); });
test('ящик на скорости разлетается в щепки, а на малой просто едет', () => { const A = one('crate'), B = one('crate'); pass(A, 'coupe', 25, .6); pass(B, 'coupe', 4, 2.4); expect(A.list[0].gone).toBe(true); expect(A.shards.filter(e => !e.gone).length).toBe(7); expect(B.list[0].gone).toBe(false); expect(B.list[0].moved).toBe(true); rest(A, 12); expect(A.shards.every(e => e.gone)).toBe(true); });
test('выбил нижний, верхний упал', () => { const h = PROPS.barrel.half[1], X = one('barrel', [{ kind: 'barrel', s: 60, d: 0, up: 2 * h, turn: 0 }]); pass(X, 'coupe', 14, .8); rest(X, 6, 60); expect(X.list[1].y).toBeLessThan(h * 1.3); });
test('мотоцикл роняет тюк сена, а не конус', () => { expect(pass(one('cone'), 'sportbike', 30).fall).toBe(0); expect(pass(one('bale'), 'sportbike', 30).fall).toBeGreaterThan(0); });
