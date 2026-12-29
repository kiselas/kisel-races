import { test, expect, describe } from 'vitest';
import { makeState, drive, collide, crash, reset, DT } from '../src/game/physics.js';
import { VEHICLES } from '../src/game/vehicles.js';
import { makeTrack } from '../src/game/track.js';

/** Ровная площадка без стен: ось идёт прямо, дальше края не бывает */
const line = { n: 4000, step: 5, length: 20000, half: 1e4, wall: 1e5, shoulder: 0, grip: 1, wet: 0, flat: true }; for (const k of ['x', 'y', 'z', 'tx', 'tz', 'k', 'slope']) line[k] = new Float32Array(line.n); for (let i = 0; i < line.n; i++) { line.z[i] = i * 5; line.tz[i] = 1; }
line.wrap = s => s; line.index = s => Math.min(line.n - 1, Math.max(0, Math.floor(s / 5))); line.locate = (x, z, h, o = {}) => { o.i = line.index(z); o.s = z; o.d = x; return o; }; line.point = (s, d) => ({ x: d, y: 0, z: s, h: 0, tx: 0, tz: 1, lx: 1, lz: 0 });
const go = (o, input, sec, watch) => { for (let i = 0; i < sec / DT; i++) { drive(o, input, line); watch?.(o, i * DT); } return o; };

describe.each(Object.keys(VEHICLES))('%s', id => {
  const S = VEHICLES[id], fresh = (u = 0) => { const o = makeState(S, line, 2000); o.vz = u; o.u = u; return o; };
  test('разгоняется до сотни за разумное время и упирается в воздух', () => { let t100 = 0; const o = go(fresh(), { throttle: 1 }, 60, (o, t) => { if (!t100 && o.u > 27.8) t100 = t; }); expect(t100).toBeGreaterThan(2); expect(t100).toBeLessThan(5.5); expect(o.u).toBeGreaterThan(55); expect(o.u).toBeLessThan(100); expect(Math.abs(o.x)).toBeLessThan(.5); });
  test('тормозит со ста километров в час', () => { const o = fresh(27.8), z = o.z; let stop = 0; go(o, { brake: 1 }, 5, o => { if (!stop && o.u < .5) stop = o.z - z; }); expect(stop).toBeGreaterThan(25); expect(stop).toBeLessThan(60); });
  test('влево это влево, и обе стороны одинаковы', () => { const a = go(fresh(20), { steer: 1, throttle: .3 }, 1.5), b = go(fresh(20), { steer: -1, throttle: .3 }, 1.5); expect(a.x).toBeGreaterThan(3); expect(b.x).toBeCloseTo(-a.x, 1); });
  test('поворот не даёт больше сцепления, чем есть у шин', () => { go(fresh(30), { steer: 1, throttle: .4 }, 4, o => { expect(Math.abs(o.ay)).toBeLessThan(S.grip * 9.81 * 1.35); }); });
  test('числа не ломаются от любых команд', () => { const o = fresh(10); for (let i = 0; i < 6000; i++) { drive(o, { steer: Math.sin(i * .13) * 1.4, throttle: i % 7 > 2 ? 1 : 0, brake: i % 11 > 7 ? 1 : 0, hand: i % 190 > 150 ? 1 : 0, boost: i % 400 > 200 }, line); } for (const k of ['x', 'y', 'z', 'u', 'h', 'rpm', 'lean']) expect(Number.isFinite(o[k])).toBe(true); });
  test('форсаж ускоряет и кончается', () => { const a = go(fresh(30), { throttle: 1 }, 3), b = go(fresh(30), { throttle: 1, boost: true }, 3); expect(b.u).toBeGreaterThan(a.u + 1); expect(b.boost).toBeLessThan(.25); });
});
test('мотоцикл ложится в поворот, машина почти нет', () => { const run = id => { const o = makeState(VEHICLES[id], line, 2000); o.vz = o.u = 25; return go(o, { steer: 1, throttle: .3 }, 1.2).lean; }; expect(run('sportbike')).toBeGreaterThan(.55); expect(Math.abs(run('coupe'))).toBeLessThan(.12); });
test('ручник срывает машину в занос', () => { const o = makeState(VEHICLES.coupe, line, 2000); o.vz = o.u = 24; let most = 0; go(o, { steer: 1, hand: 1 }, 1.2, o => { most = Math.max(most, Math.abs(o.slip)); }); expect(most).toBeGreaterThan(.25); });
describe('занос', () => {
  const at = (id, u, T = line) => { const o = makeState(VEHICLES[id], T, 2000); o.vz = o.u = o.wf = o.wr = u; return o; }, deg = o => Math.abs(o.slip) * 57.3;
  const run = (o, f, sec, watch) => { for (let i = 0; i < sec / DT; i++) { drive(o, f(i * DT, o), line); watch?.(o, i * DT); } return o; };
  test('задний привод держит занос газом: угол живёт, но машину не разворачивает', () => { const L = []; run(at('coupe', 25), t => ({ steer: 1, hand: t < .4, throttle: t > .3 ? 1 : 0 }), 2.6, (o, t) => { if (t > .8) L.push(deg(o)); expect(deg(o)).toBeLessThan(58); }); expect(Math.min(...L)).toBeGreaterThan(14); });
  test('из заноса выходит контррулём, без удара в другую сторону', () => { let back = 0; const o = run(at('coupe', 25), t => ({ steer: t < .9 ? 1 : t < 1.5 ? -.6 : 0, hand: t < .45, throttle: t > .35 ? .8 : 0 }), 4, (o, t) => { if (t > 1.5) back = Math.max(back, o.slip * 57.3); }); expect(deg(o)).toBeLessThan(2); expect(back).toBeLessThan(12); });
  test('отпустили всё: выравнивается сама', () => { for (const id of Object.keys(VEHICLES)) expect(deg(run(at(id, 25), t => ({ steer: t < .7 ? 1 : 0, hand: t < .5, throttle: 0 }), 3.5))).toBeLessThan(3); });
  test('на мокром газ уводит корму заднему приводу, а полному почти нет', () => { const mean = id => { let q = 0, n = 0; const g = line.grip; line.grip = .86; run(at(id, 22), () => ({ steer: 1, throttle: 1 }), 3, o => { q += deg(o); n++; }); line.grip = g; return q / n; }; expect(mean('coupe')).toBeGreaterThan(mean('hatch') * 2); });
  test('на прямой с полным газом не виляет', () => { for (const id of Object.keys(VEHICLES)) run(at(id, 0), () => ({ throttle: 1 }), 8, o => expect(deg(o)).toBeLessThan(.5)); });
  test('на мокром скользит дальше, чем на сухом', () => { const path = grip => { const g = line.grip; line.grip = grip; const o = at('coupe', 25), z = o.z; run(o, t => ({ steer: t < .6 ? 1 : 0, hand: 1 }), 6); line.grip = g; return Math.hypot(o.z - z, o.x); }; expect(path(.86)).toBeGreaterThan(path(1) * 1.08); });
  test('с ручником задние колёса стоят, с газом с места буксуют', () => { const a = run(at('coupe', 25), () => ({ hand: 1 }), .5); expect(Math.abs(a.wr)).toBeLessThan(1); expect(a.u).toBeGreaterThan(8); let k = 0; run(at('coupe', 0), () => ({ steer: 1, throttle: 1 }), 1.5, o => { k = Math.max(k, o.wr - o.u); }); expect(k).toBeGreaterThan(.8); });
});
test('мотоцикл после падения встаёт на дорогу', () => { const T = makeTrack('city'), o = makeState(VEHICLES.sportbike, T, 100); o.vx = T.at(100).tx * 20; o.vz = T.at(100).tz * 20; crash(o); expect(o.fall).toBeGreaterThan(0); for (let i = 0; i < 3 / DT; i++) drive(o, { throttle: 0 }, T); expect(o.fall).toBe(0); expect(o.lean).toBeCloseTo(0, 1); expect(Math.abs(o.d)).toBeLessThan(T.half); });
test('стена держит и гасит удар', () => { for (const id of ['city', 'forest']) { const T = makeTrack(id), o = makeState(VEHICLES.coupe, T, 300); o.h += 1.2; o.vx = Math.sin(o.h) * 35; o.vz = Math.cos(o.h) * 35; for (let i = 0; i < 240; i++) { drive(o, { throttle: 1 }, T); expect(Math.abs(o.d)).toBeLessThan(T.wall + .05); } } });
test('в столкновении тяжёлая машина двигает лёгкий мотоцикл, импульс цел', () => { const a = makeState(VEHICLES.coupe, line, 2000), b = makeState(VEHICLES.sportbike, line, 2002.2); a.vz = 12; b.vz = 4; const before = a.vz * 1420 + b.vz * 268; expect(collide(a, b)).toBe(true); expect(a.vz * 1420 + b.vz * 268).toBeCloseTo(before, 3); expect(12 - a.vz).toBeLessThan(b.vz - 4); });
test('возврат ставит носом по ходу', () => { const T = makeTrack('forest'), o = makeState(VEHICLES.hatch, T, 900, 5); o.h += 3; reset(o, T); expect(Math.cos(o.h - T.at(900).h)).toBeGreaterThan(.99); });
