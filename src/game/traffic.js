// Обычные машины на дороге: попутные справа, встречные слева. Едут по своим полосам, держат дистанцию, перестраиваются,
// тормозят перед затором. От удара слетают с полосы, крутятся, встают на аварийку и потом едут дальше.
// Живут на всём круге сразу, поэтому перед игроком никто не появляется из воздуха.
import { DT, G, collide, height, walls, makeState } from './physics.js';
import { dent, mend } from './damage.js';
import { clamp, random, angle, ease, step } from './math.js';

// масса меньше настоящей: от столкновения игрок теряет ход, но гонка на этом не кончается
const car = { kind: 'car', idle: 800, red: 6000, wheel: .32 };
export const CIVIL = {
  sedan: { ...car, model: 'sedan', mass: 900, half: [.92, 2.32] },
  taxi: { ...car, model: 'sedan', mass: 900, half: [.92, 2.32], taxi: true },
  hatch: { ...car, model: 'hatch', mass: 760, half: [.9, 1.95] },
  van: { ...car, model: 'van', mass: 1500, half: [1.02, 2.72], circles: [[-1.75, 1], [0, 1.02], [1.75, 1]] },
  bus: { ...car, model: 'bus', mass: 5200, half: [1.27, 5.4], circles: [[-4.15, 1.27], [-2.1, 1.28], [0, 1.28], [2.1, 1.28], [4.15, 1.27]], wheel: .48 },
};
const PAINT = ['#8a8d92', '#e6e4de', '#23262d', '#3b4452', '#5c1512', '#2e4a5c', '#6b665a', '#1f3328', '#a9a297', '#34506e'];
const ROADS = {
  city: { lanes: [[-5.7, 1], [-2.1, 1], [2.1, -1], [5.7, -1]], gap: [118, 104], speed: [13.5, 16.5], kinds: ['sedan', 'taxi', 'hatch', 'sedan', 'van', 'taxi', 'hatch', 'sedan', 'bus'] },
  forest: { lanes: [[-2.75, 1], [2.75, -1]], gap: [215, 190], speed: [15, 17.5], kinds: ['sedan', 'van', 'hatch', 'sedan', 'hatch'] },
};
export const FLOW = { off: { name: 'Без машин', k: 0 }, normal: { name: 'Обычный', k: 1 }, dense: { name: 'Час пик', k: 1.7 } };

/** closed: [{ s0, s1, d }]: где полоса перекрыта ремонтом */
export function makeTraffic(T, { flow = 'normal', seed = 1, closed = [] } = {}) {
  const Q = ROADS[T.id], k = FLOW[flow].k, rnd = random(seed * 7 + 3), X = { list: [], states: [], events: [], lanes: Q.lanes }, half = T.length / 2, rel = (a, b) => { let v = a - b; if (v < -half) v += T.length; else if (v > half) v -= T.length; return v; };
  if (!k) { X.step = () => {}; X.near = () => []; return X; }
  // сначала места, потом машины: по каждую сторону дороги они стоят примерно через равные промежутки
  for (const dir of [1, -1]) { const mine = Q.lanes.map((l, i) => [i, l[1]]).filter(l => l[1] === dir).map(l => l[0]), n = Math.round(T.length / Q.gap[dir > 0 ? 0 : 1] * k); let was = '';
    for (let i = 0; i < n; i++) {
      const s = (i + .5 + (rnd() - .5) * .5) / n * T.length; if (dir > 0 ? s < 150 || s > T.length - 190 : s < 330 || s > T.length - 60) continue; // решётка и разгон свободны
      let kind; do kind = Q.kinds[rnd() * Q.kinds.length | 0]; while (kind === 'bus' && (was === 'bus' || X.list.filter(c => c.kind === 'bus').length > 2)); was = kind; const open = mine.filter(l => !closed.some(z => Math.abs(z.d - Q.lanes[l][0]) < 1.7 && s > z.s0 - 45 && s < z.s1 + 45)), lane = kind === 'bus' ? open.reduce((a, b) => Math.abs(Q.lanes[b][0]) > Math.abs(Q.lanes[a][0]) ? b : a) : open[rnd() * open.length | 0], o = makeState(CIVIL[kind], T, s, Q.lanes[lane][0]);
      o.way = dir; const c = { id: X.list.length, kind, o, lane, dir, base: Q.speed[0] + rnd() * (Q.speed[1] - Q.speed[0]) - (kind === 'bus' ? 2 : 0), color: kind === 'taxi' ? '#d9a514' : kind === 'bus' ? '#2763ad' : kind === 'van' ? ['#e6e4de', '#c9c4b8', '#3b4452'][rnd() * 3 | 0] : PAINT[rnd() * PAINT.length | 0], state: 'drive', wait: 0, cap: 99, blink: 0, turn: 4 + rnd() * 20, honk: 0, yaw: 0, passed: 0 };
      o.u = c.base; X.list.push(c); X.states.push(o); place(c);
    } }
  function place(c) { const o = c.o; T.point(o.s, o.d, o); o.y = o.ground = o.y; o.h = angle(o.h + (c.dir < 0 ? Math.PI : 0) + c.yaw); o.vx = o.tx * o.u * c.dir; o.vz = o.tz * o.u * c.dir; o.i = T.index(o.s); }
  const shut = (c, d, reach) => { let m = 1e9; for (const z of closed) if (Math.abs(z.d - d) < 1.7) { const g = c.dir > 0 ? rel(z.s0, c.o.s) : rel(c.o.s, z.s1); if (g > -(z.s1 - z.s0) && g < reach) m = Math.min(m, Math.max(0, g)); } return m; };
  /** Свободно ли в полосе d рядом с машиной */
  const clear = (c, d, racers) => { for (const q of X.list) if (q !== c && (Math.abs(q.o.d - d) < 2 || q.state === 'drive' && Q.lanes[q.lane][0] === d)) { const g = rel(q.o.s, c.o.s) * c.dir, room = 12 + q.o.spec.half[1] + c.o.spec.half[1]; if (g < room && g > -room - Math.max(0, q.o.u - c.o.u) * 3) return false; } for (const o of racers) if (Math.abs(o.d - d) < 2.2) { const g = rel(o.s, c.o.s) * c.dir; if (g > -45 && g < 14) return false; } return shut(c, d, 60) > 50; };
  /** Скорость, с которой сейчас можно ехать: кто впереди, крут ли поворот, не перекрыта ли полоса */
  const look = (c, racers) => {
    const o = c.o, d = Q.lanes[c.lane][0], front = o.spec.half[1]; let cap = c.base, queue = false; const see = (q, us, into) => { const g = rel(q.s, o.s) * c.dir - front - q.spec.half[1]; if (g > -3 && g < 60 && (into || Math.abs(q.d - o.d) < o.spec.half[0] + q.spec.half[0] + .25)) { const v = Math.max(0, us); cap = Math.min(cap, Math.sqrt(v * v + 6.8 * Math.max(0, g - 4)) * (g < 4 ? clamp(g / 4) : 1)); if (g < 14 && v < 3) queue = true; } };
    for (const q of X.list) if (q !== c) see(q.o, q.o.u * (q.state === 'drive' ? q.dir * c.dir : 0), q.state === 'drive' && q.lane === c.lane && rel(q.o.s, o.s) * c.dir > 0); for (const q of racers) see(q, (q.vx * o.tx + q.vz * o.tz) * c.dir); cap = Math.min(cap, Math.sqrt(2 * 3 * Math.max(0, shut(c, d, 70) - 13)));
    for (let m = 0; m < 40; m += 8) cap = Math.min(cap, Math.sqrt(3.6 / Math.max(1e-4, Math.abs(T.k[T.index(o.s + m * c.dir)]))) + m * .16); c.cap = cap;
    // перестроиться: перед ремонтом обязательно, без повода изредка
    const near = Q.lanes.findIndex((l, i) => i !== c.lane && l[1] === c.dir); if (near >= 0 && Math.abs(o.d - d) < .1) { const must = shut(c, d, 70) < 70; if (!queue && (must || c.kind !== 'bus' && c.turn < 0) && clear(c, Q.lanes[near][0], racers)) { c.blink = Math.sign(Q.lanes[near][0] - d) * c.dir; c.lane = near; c.turn = 9 + rnd() * 22; } else if (c.turn < 0) c.turn = 3; }
  };
  const drive = (c, dt) => {
    const o = c.o, d = Q.lanes[c.lane][0]; c.turn -= dt; const was = o.u, stop = o.u - c.cap; o.u = stop > 0 ? Math.max(c.cap, o.u - (stop > 2 ? 7.5 : 4) * dt) : Math.min(c.cap, o.u + 2.2 * dt); o.brake = stop > .4 || c.cap < .5 ? 1 : 0; o.ax = ease(o.ax, (o.u - was) / dt, 6, dt);
    const side = clamp((d - o.d) * 1.1, -1.5, 1.5) * clamp(o.u / 6); o.d += side * dt; if (Math.abs(d - o.d) < .06) c.blink = 0; c.yaw = ease(c.yaw, Math.atan2(side, Math.max(3, o.u)) * c.dir, 5, dt);
    o.s = T.wrap(o.s + c.dir * o.u * dt / (1 - T.k[o.i] * o.d)); place(c); o.turn += o.u / o.spec.wheel * dt; o.turnR = o.turn; o.delta = clamp(T.k[o.i] * 2.7 * c.dir + c.yaw, -.5, .5); o.pitch = clamp(-o.ax * .0045, -.03, .03); o.hit = 0; o.scrape = 0; o.r = 0; o.rpm = 1200 + o.u * 90; o.skid = 0;
  };
  /** Слетел с полосы: скользит юзом, крутится, трётся о стену */
  const slide = (c, dt) => {
    const o = c.o, q = T.locate(o.x, o.z, o.i, tmp); o.hit = 0; o.i = q.i; o.s = q.s; o.d = q.d; o.tx = T.tx[q.i]; o.tz = T.tz[q.i]; const v = Math.hypot(o.vx, o.vz); if (!o.air) { const n = Math.max(0, v - 5.4 * dt) / (v || 1); o.vx *= n; o.vz *= n; o.r *= Math.exp(-(v > 2 ? .9 : 5) * dt); } else o.vy -= G * dt;
    o.x += o.vx * dt; o.z += o.vz * dt; o.h = angle(o.h + o.r * dt); o.u = o.vx * Math.sin(o.h) + o.vz * Math.cos(o.h); height(o, T, dt); walls(o, T); o.skid = o.air ? 0 : clamp(v / 9); o.brake = 1; o.ax = 0; o.pitch = ease(o.pitch, 0, 5, dt); o.tilt = ease(o.tilt || 0, o.air ? clamp(o.r * .16, -.5, .5) : 0, o.air ? 4 : 9, dt);
    if (v < .35 && Math.abs(o.r) < .15) { c.state = 'stand'; c.wait = 0; o.vx = o.vz = o.r = o.u = o.skid = 0; }
  };
  const stand = (c, dt, me, racers) => {
    const o = c.o; o.hit = o.scrape = 0; c.wait += dt; const head = T.at(o.s, tmp).h + (c.dir < 0 ? Math.PI : 0), off = angle(o.h - head), far = me ? Math.abs(rel(me.s, o.s)) : 1e9, behind = me ? rel(me.s, o.s) : 0;
    if (Math.abs(off) < .6 && c.wait > 3 && clear(c, Q.lanes[c.lane][0], racers)) { c.state = 'drive'; c.yaw = off; c.cap = 0; o.u = 0; return; }
    // стоял поперёк, а игрок уже далеко: эвакуатор успел
    if (c.wait > 4 && (behind > 90 || far > 260) && clear(c, Q.lanes[c.lane][0], racers)) { mend(o); o.d = Q.lanes[c.lane][0]; o.tilt = 0; c.yaw = 0; o.u = 4; c.cap = 0; c.state = 'drive'; place(c); }
  };
  const tmp = {}; let n = 0;
  const struck = (c, vx, vz, other) => {
    const o = c.o, dx = o.vx - vx, dz = o.vz - vz, kick = Math.hypot(dx, dz); if (kick < 1.3 && c.state !== 'slide') return kick; const rx = other.x - o.x, rz = other.z - o.z, l = Math.hypot(rx, rz) || 1, arm = Math.min(l * .5, o.spec.half[1]);
    dent(o, rx / l, rz / l, kick); o.r = clamp(o.r + (dx * rz - dz * rx) / l * arm / (o.spec.half[1] * o.spec.half[1] * .62), -5.5, 5.5); if (kick > 9 && !o.air && o.spec.mass < 3000) { o.vy = Math.min(4.2, kick * .16); o.y += .05; o.air = true; } c.state = 'slide'; c.wait = 0; c.blink = 0; return kick;
  };
  /** racers: состояния гонщиков, me: состояние игрока */
  X.step = (racers, me, dt = DT) => {
    n++; for (const c of X.list) { if (c.state === 'drive') { if ((n + c.id) % 8 === 0) look(c, racers); drive(c, dt); } else if (c.state === 'slide') slide(c, dt); else stand(c, dt, me, racers); if (c.honk > 0) c.honk -= dt; }
    for (const c of X.list) {
      const o = c.o; for (const q of racers) { const ux = q.vx, uz = q.vz, vx = o.vx, vz = o.vz; if (Math.abs(q.x - o.x) > 8 || Math.abs(q.z - o.z) > 8) continue; if (collide(q, o)) { const kick = struck(c, vx, vz, q), mine = Math.hypot(q.vx - ux, q.vz - uz); dent(q, (o.x - q.x) / 4, (o.z - q.z) / 4, mine); if (kick > 1.3) X.events.push({ kind: 'smash', o, by: q, power: clamp(Math.max(kick, mine) / 16) }); } }
      if (c.state === 'slide') for (const q of X.list) if (q !== c && Math.abs(q.o.x - o.x) < 9 && Math.abs(q.o.z - o.z) < 9) { const vx = q.o.vx, vz = q.o.vz, ax = o.vx, az = o.vz; if (collide(o, q.o)) { struck(q, vx, vz, o); struck(c, ax, az, q.o); } }
    }
  };
  /** Кто рядом с этим местом трассы: их видят соперники */
  X.near = (s, back, ahead, out = []) => { out.length = 0; for (const o of X.states) { const g = rel(o.s, s); if (g > -back && g < ahead) out.push(o); } return out; };
  X.rel = rel; X.take = () => { const e = X.events; X.events = []; return e; }; return X;
}
