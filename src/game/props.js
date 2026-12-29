// Всё, что можно сбить: конусы, барьеры, коробки, ящики, бочки, тюки сена. Стоят на местах и ничего не стоят процессору,
// пока их не тронут; потом летят, катятся, ломаются. Когда игрок уехал, всё возвращается на место к следующему кругу.
import { DT, G, crash } from './physics.js';
import { verge } from './track.js';
import { GATES } from './moscow.js';
import { clamp, random, wrap } from './math.js';

/** half: половины ширины, высоты и длины; crack: с какой скорости ломается и на что */
export const PROPS = {
  cone: { half: [.19, .37, .19], mass: 4, points: 10, name: 'конус' },
  barrier: { half: [.62, .42, .24], mass: 30, points: 25, name: 'барьер' },
  sign: { half: [.42, .62, .16], mass: 9, points: 20, name: 'знак' },
  box: { half: [.31, .26, .31], mass: 5, points: 10, crack: 13, into: 'flap', name: 'ящик с почтой' },
  crate: { half: [.4, .4, .4], mass: 24, points: 20, crack: 8, into: 'plank', name: 'ящик' },
  barrel: { half: [.29, .44, .29], mass: 26, points: 20, name: 'бочонок' },
  bale: { half: [.5, .38, .72], mass: 70, points: 30, crack: 11, into: 'straw', name: 'тюк сена' },
  melon: { half: [.17, .17, .17], mass: 7, points: 15, crack: 5, into: 'rind', n: 4, round: true, name: 'арбуз' },
  pumpkin: { half: [.24, .19, .24], mass: 7, points: 15, crack: 5, into: 'slab', n: 4, round: true, name: 'тыква', said: 'Сбита тыква' },
  mirror: { half: [.8, .95, .22], mass: 34, points: 60, crack: 3, into: 'pane', n: 14, name: 'зеркало', said: 'Сбито зеркало' },
};
export const SHARDS = { flap: { half: [.28, .012, .24] }, plank: { half: [.055, .014, .39] }, straw: { half: [.16, .07, .2] }, rind: { half: [.08, .025, .07] }, slab: { half: [.09, .025, .08] }, pane: { half: [.16, .006, .15] }, bumper: { half: [.8, .09, .16] }, hub: { half: [.2, .025, .2] } };
export const POOL = 130;

/** Где что стоит. Одинаково в каждой гонке: места запоминаются, как повороты */
export function layout(T) {
  const rnd = random(T.id === 'city' ? 71 : 72), list = [], closed = [], put = (kind, s, d, up = 0, turn = 0) => list.push({ kind, s: T.wrap(s), d, up, turn });
  const calm = (a, b, k) => { for (let s = a; s <= b; s += 5) if (Math.abs(T.at(s).k) > k) return false; return true; }, free = (s, pad) => s > 170 && s < T.length - 150 && !(T.id === 'city' && Object.values(GATES).some(g => Math.abs(g - s) < pad));
  /** Горка: ряд внизу, над ним поменьше */
  const heap = (kind, s, d, n, rows = 3) => { const [w, h, l] = PROPS[kind].half, pitch = Math.max(w, l) * 2 + .06; for (let y = 0; y < rows && n - y > 0; y++) for (let i = 0; i < n - y; i++) put(kind, s + (i - (n - y - 1) / 2) * pitch, d + (rnd() - .5) * .06, y * h * 2, (rnd() - .5) * .16 + (l > w ? 0 : (rnd() * 4 | 0) * Math.PI / 2)); };
  if (T.id === 'city') {
    // ремонт крайней полосы: знак, косой ряд конусов, барьеры и стройка за ними
    let last = -1e9, side = 1;
    for (let s = 200; s < T.length - 210; s += 5) {
      if (s - last < 330 || !calm(s - 10, s + 44, .002) || !free(s, 60) || !free(s + 36, 40)) continue; last = s; side = -side; const dir = side < 0 ? 1 : -1, len = 36, at = t => dir > 0 ? s + t : s + len - t; closed.push({ s0: s, s1: s + len, d: side * 5.7 });
      put('sign', at(-4), side * 6.4); for (let i = 0; i < 6; i++) put('cone', at(i * 2), side * (7.5 - i * .7)); for (let i = 0; i < 9; i++) put('cone', at(12 + i * 2.7), side * 3.95); for (let i = 0; i < 3; i++) put('barrier', at(13), side * (4.9 + i * 1.32));
      heap('box', at(20), side * 6.6, 3, 2); for (let i = 0; i < 4; i++) put('barrel', at(25 + (i >> 1) * .7), side * (5.6 + (i % 2) * .7)); heap('crate', at(31), side * 6.4, 3, 2);
    }
    // у стен: коробки и ящики от магазинов
    for (let s = 215; s < T.length - 180; s += 62 + rnd() * 34) { const side = rnd() > .5 ? 1 : -1, r = rnd(); if (!free(s, 18) || closed.some(z => s > z.s0 - 14 && s < z.s1 + 14 && z.d * side > 0)) continue; heap(r < .45 ? 'box' : r < .8 ? 'crate' : 'barrel', s, side * 8.15, r < .45 ? 4 : 3, r < .8 ? 3 : 1); }
  } else {
    // тюки и ящики на обочине, гуще снаружи поворотов
    for (let s = 190; s < T.length - 160; s += 38 + rnd() * 30) { const k = T.at(s).k, side = Math.abs(k) > .004 ? -Math.sign(k) : rnd() > .5 ? 1 : -1, r = rnd(); heap(r < .5 ? 'bale' : r < .8 ? 'crate' : 'barrel', s, side * (r < .5 ? 8.2 : 7.7), r < .5 ? 3 : 4, r < .5 ? 2 : r < .8 ? 3 : 1); }
  }
  // арбузный развал и зеркала в городе, тыквы в лесу: зерно своё, прежние места от них не сдвинулись
  { const r = random(73), city = T.id === 'city', busy = (s, d) => list.some(e => Math.abs(e.s - s) < 5 && Math.abs(e.d - d) < 1.6); for (let s = 240; s < T.length - 170; s += city ? 210 : 235) { let at = s; while (at < s + 90 && (!free(at, 22) || !calm(at - 5, at + 5, .006) || busy(at, 8) && busy(at, -8) || closed.some(z => at > z.s0 - 16 && at < z.s1 + 16))) at += 5; if (at >= s + 90) continue; const side = busy(at, 8) ? -1 : 1, d = side * (city ? 7.9 : 7.6); if (busy(at, d)) continue;
    const kind = city ? 'melon' : 'pumpkin', w = PROPS[kind].half[0] * 2 + .02, h = PROPS[kind].half[1] * 2 * .86, n = city ? 5 : 4; for (let y = 0; y < 3; y++) for (let i = 0; i < n - y; i++) for (let j = 0; j < 3 - y; j++) put(kind, at + (i - (n - y - 1) / 2) * w, d + (j - (2 - y) / 2) * w, y * h, r() * 6.283); put('crate', at + 1.7, d, 0, .1); put('crate', at + 1.7, d, .8, .3); if (city) for (const e of [0, 1]) if (!busy(at - 7 - e * 2.4, side * 7.4)) put('mirror', at - 7 - e * 2.4, side * 7.4, 0, side * (.5 + e * .2)); } }
  // конусы по осевой перед поворотами
  let gap = -1e9; for (let i = 0; i < T.n; i++) { const s = i * T.step; if (s - gap < 210 || Math.abs(T.k[(i + 26) % T.n]) < .012 || Math.abs(T.k[i]) > .004 || !free(s, 26)) continue; gap = s; for (let q = 0; q < 7; q++) put('cone', s - 6 + q * 5, 0); }
  return { list, closed };
}

export function makeProps(T, plan = layout(T), seed = 5) {
  const rnd = random(seed), X = { list: [], shards: [], events: [], awake: new Set() }, cells = new Map(), CELL = 6, key = (a, b) => a * 4096 + b, cell = v => Math.floor(v / CELL), tmp = {};
  const floor = (p, q) => { const i = q.i, j = (i + 1) % T.n, along = clamp(((p.x - T.x[i]) * T.tx[i] + (p.z - T.z[i]) * T.tz[i]) / T.step, 0, 1); return T.y[i] + (T.y[j] - T.y[i]) * along + (!T.flat && Math.abs(q.d) > T.half ? verge(Math.abs(q.d)) : 0); };
  const lift = p => { cells.get(p.cell)?.delete(p); p.cell = undefined; }, file = p => { const k = key(cell(p.x), cell(p.z)); if (k === p.cell) return; lift(p); p.cell = k; if (!cells.has(k)) cells.set(k, new Set()); cells.get(k).add(p); };
  const around = (x, z, r = 1) => { const out = [], a = cell(x), b = cell(z); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const C = cells.get(key(a + i, b + j)); if (C) for (const p of C) out.push(p); } return out; };
  const home = p => { Object.assign(p, { x: p.home.x, y: p.home.y, z: p.home.z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, q: p.home.q.slice(), still: 0, gone: false, moved: false, i: p.home.i, base: p.home.base }); file(p); X.awake.delete(p); };
  for (const e of plan.list) { const P = PROPS[e.kind], o = T.point(e.s, e.d), i = T.index(e.s), h = o.h + e.turn, p = { kind: e.kind, P, half: P.half, id: X.list.length, s: e.s, home: { x: o.x, z: o.z, i, q: [0, Math.sin(h / 2), 0, Math.cos(h / 2)] } }; p.home.base = floor(o, { i, d: e.d }); p.home.y = p.home.base + P.half[1] + e.up; home(p); X.list.push(p); }
  for (let i = 0; i < POOL; i++) X.shards.push({ id: i, kind: 'plank', gone: true, shard: true, half: SHARDS.plank.half, q: [0, 0, 0, 1], life: 0 }); let turn = 0;
  /** Разбудить; то, что стояло сверху, остаётся без опоры */
  const wake = p => { if (X.awake.has(p)) return; X.awake.add(p); p.moved = true; p.still = 0; for (const e of around(p.x, p.z)) if (!e.gone && e !== p && e.y > p.y + .1 && Math.hypot(e.x - p.x, e.z - p.z) < Math.max(p.half[0], p.half[2]) + Math.max(e.half[0], e.half[2])) wake(e); };
  const smash = (p, vx, vz) => {
    p.gone = p.moved = true; lift(p); X.awake.delete(p); X.spill(p.P.into, p.P.n || (p.P.into === 'flap' ? 4 : 7), p, vx, vz);
  };
  /** Высыпать обломки: from это место, vx и vz скорость того, кто ударил */
  X.spill = (into, n, p, vx, vz) => {
    for (let i = 0; i < n; i++) { const e = X.shards[turn++ % POOL], a = rnd() * 6.283, w = 9 + rnd() * 18, q = [rnd() - .5, rnd() - .5, rnd() - .5, rnd() - .5], l = Math.hypot(...q) || 1; Object.assign(e, { kind: into, half: SHARDS[into].half, gone: false, life: 7 + rnd() * 3, still: 0, i: p.i, x: p.x + (rnd() - .5) * .5, y: p.y + (rnd() - .3) * .5, z: p.z + (rnd() - .5) * .5, vx: vx * (.35 + rnd() * .6) + Math.cos(a) * 2.4, vy: 1.6 + rnd() * 4.2, vz: vz * (.35 + rnd() * .6) + Math.sin(a) * 2.4, wx: (rnd() - .5) * w, wy: (rnd() - .5) * w, wz: (rnd() - .5) * w, q: q.map(c => c / l) }); X.awake.add(e); }
  };
  /** Машина против предмета: кузов прямоугольный, предмет круглый */
  const strike = (o, p) => {
    if (o.y > p.y + p.half[1] || p.y - p.half[1] > o.y + (o.spec.model === 'bus' ? 3 : 1.35)) return; const sn = Math.sin(o.h), cs = Math.cos(o.h), dx = p.x - o.x, dz = p.z - o.z, a = dx * cs - dz * sn, b = dx * sn + dz * cs, [w, l] = o.spec.half, r = Math.max(p.half[0], p.half[2]) * .92; if (Math.abs(a) > w + r || Math.abs(b) > l + r) return;
    let na = a - clamp(a, -w, w), nb = b - clamp(b, -l, l), e = Math.hypot(na, nb); if (e > r) return; if (e > 1e-4) { na /= e; nb /= e; } else if (w - Math.abs(a) < l - Math.abs(b)) { na = Math.sign(a) || 1; nb = 0; e = Math.abs(a) - w; } else { na = 0; nb = Math.sign(b) || 1; e = Math.abs(b) - l; }
    const nx = na * cs + nb * sn, nz = -na * sn + nb * cs, vn = (o.vx - p.vx) * nx + (o.vz - p.vz) * nz, fresh = !p.moved; wake(p); p.x += nx * (r - e); p.z += nz * (r - e); if (vn <= .05) return;
    const m = p.P.mass, M = o.spec.mass, j = vn * 1.3, mine = j * m / (M + m), k = M / (M + m), broken = vn > (p.P.crack || 1e9);
    if (!o.way) { o.vx -= nx * mine; o.vz -= nz * mine; if (o.spec.kind === 'bike' && mine > 3.4) crash(o); }
    if (fresh || broken || vn > 5) X.events.push({ kind: 'prop', what: p.kind, name: p.P.name, said: p.P.said, points: fresh ? p.P.points : 0, by: o, power: Math.min(1, vn / 16), x: p.x, y: p.y, z: p.z, broken }); if (broken) return smash(p, o.vx, o.vz);
    p.vx += nx * j * k + (o.vx - p.vx) * .22; p.vz += nz * j * k + (o.vz - p.vz) * .22; p.vy = Math.max(p.vy, vn * (.07 + .15 * rnd())); const w0 = vn * .25 / (.4 + p.half[1]); p.wx += (nz + rnd() - .5) * w0; p.wz += (-nx + rnd() - .5) * w0; p.wy += (rnd() - .5) * vn * .5;
  };
  const move = (p, dt) => {
    // воздух: лёгкий конус тормозит об него куда сильнее, чем тяжёлая бочка
    { const c = p.shard ? .03 : p.half[0] * p.half[1] * 1.2 / p.P.mass, g = 1 / (1 + c * Math.hypot(p.vx, p.vy, p.vz) * dt); p.vx *= g; p.vy *= g; p.vz *= g; }
    p.vy -= G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const loc = T.locate(p.x, p.z, p.i, tmp); p.i = loc.i;
    { const [x, y, z, w] = p.q, h = dt / 2, q = [x + (p.wx * w + p.wy * z - p.wz * y) * h, y + (p.wy * w + p.wz * x - p.wx * z) * h, z + (p.wz * w + p.wx * y - p.wy * x) * h, w - (p.wx * x + p.wy * y + p.wz * z) * h], n = Math.hypot(...q) || 1; for (let i = 0; i < 4; i++) p.q[i] = q[i] / n; }
    // насколько низко при таком наклоне опускаются углы: высоты трёх собственных осей
    const [a, b, c, d] = p.q, H = p.half, up = [2 * (a * b + c * d), 1 - 2 * (a * a + c * c), 2 * (b * c - a * d)], reach = p.P?.round ? H[1] : Math.abs(up[0]) * H[0] + Math.abs(up[1]) * H[1] + Math.abs(up[2]) * H[2]; let base = floor(p, loc);
    if (!p.shard && p.vy < 0) for (const e of around(p.x, p.z)) if (e !== p && !X.awake.has(e) && Math.abs(e.x - p.x) < e.half[0] + H[0] - .1 && Math.abs(e.z - p.z) < e.half[2] + H[2] - .1 && e.y + e.half[1] < p.y) base = Math.max(base, e.y + e.half[1]);
    p.base = base; let v = Math.hypot(p.vx, p.vz); if (p.y - reach < base + .004) {
      p.y = base + reach; if (p.vy < 0) p.vy = p.vy < -1.4 ? -p.vy * .3 : 0; const round = p.P?.round, f = Math.max(0, v - (round ? 2.6 : 8.5) * dt) / (v || 1), g = Math.exp((round ? -1.5 : -5.5) * dt); if (round) { const k = Math.min(1, 9 * dt); p.wx += (p.vz / H[1] - p.wx) * k; p.wz += (-p.vx / H[1] - p.wz) * k; } p.vx *= f; p.vz *= f; v *= f; p.wx *= g; p.wy *= g; p.wz *= g;
      // валится на ближайшую грань: ось, что ближе всех к вертикали, тянется встать вертикально
      let m = 0; for (let i = 1; i < 3; i++) if (Math.abs(up[i]) > Math.abs(up[m])) m = i; const s = Math.sign(up[m]) || 1, ax = m === 0 ? 1 - 2 * (b * b + c * c) : m === 1 ? 2 * (a * b - c * d) : 2 * (a * c + b * d), az = m === 0 ? 2 * (a * c - b * d) : m === 1 ? 2 * (b * c + a * d) : 1 - 2 * (a * a + b * b), pull = round ? 0 : 34 * dt * s; p.wx -= az * pull; p.wz += ax * pull;
      if (v < .12 && Math.abs(p.vy) < .3 && Math.hypot(p.wx, p.wy, p.wz) < .5) p.still += dt; else p.still = 0;
    }
    const lim = T.wall - .25; if (Math.abs(loc.d) > lim && p.y < base + 2.2) { const s = Math.sign(loc.d), lx = T.tz[loc.i] * s, lz = -T.tx[loc.i] * s, over = Math.abs(loc.d) - lim, out = p.vx * lx + p.vz * lz; p.x -= lx * over; p.z -= lz * over; if (out > 0) { p.vx -= lx * out * 1.4; p.vz -= lz * out * 1.4; } }
    if (p.shard) { p.life -= dt; if (p.life <= 0) { p.gone = true; X.awake.delete(p); } return; } file(p);
    if (v > 1.5) for (const e of around(p.x, p.z)) {
      const dx = e.x - p.x, dz = e.z - p.z, l = Math.hypot(dx, dz) || 1e-3, r = (Math.max(H[0], H[2]) + Math.max(e.half[0], e.half[2])) * .85; if (e === p || l > r || Math.abs(e.y - p.y) > H[1] + e.half[1]) continue; const nx = dx / l, nz = dz / l, vn = (p.vx - e.vx) * nx + (p.vz - e.vz) * nz; if (vn < .4) continue;
      const k = p.P.mass / (p.P.mass + e.P.mass); wake(e); e.vx += nx * vn * 1.2 * k; e.vz += nz * vn * 1.2 * k; e.vy = Math.max(e.vy, vn * .1); p.vx -= nx * vn * 1.2 * (1 - k); p.vz -= nz * vn * 1.2 * (1 - k); e.wx += nz * vn * .6; e.wz -= nx * vn * .6;
    }
    if (p.still > .45) { p.vx = p.vy = p.vz = p.wx = p.wy = p.wz = 0; X.awake.delete(p); }
  };
  let n = 0; const back = T.length / 2;
  /** cars: все, кто может задеть, и гонщики, и поток; me: игрок, от него считаем, когда вернуть на место */
  X.step = (cars, me, dt = DT) => {
    for (const o of cars) { if (o.safe > 0 || Math.hypot(o.vx, o.vz) < .2) continue; for (const p of around(o.x, o.z, o.spec.circles ? 2 : 1)) if (!p.gone) strike(o, p); }
    if (X.awake.size) for (const p of [...X.awake]) move(p, dt);
    if (++n % 40 === 0) for (const p of X.list) if (p.moved) { const g = wrap(me.s - p.s + back, T.length) - back; if ((g > 110 || g < -330) && Math.hypot(p.x - me.x, p.z - me.z) > 90) home(p); }
  };
  X.take = () => { const e = X.events; X.events = []; return e; }; return X;
}
