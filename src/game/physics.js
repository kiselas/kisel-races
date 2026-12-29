// Как едут машина и мотоцикл. Шаг постоянный (1/120 с), никаких обращений к графике: то же самое считают тесты.
//
// Угол курса h растёт влево, вперёд смотрит (sin h, cos h), влево (cos h, -sin h). steer: +1 влево, -1 вправо.
// Машина: две оси, у каждой увод и круг трения. Мотоцикл: ложится в поворот, и поворачивает его наклон, а не руль.
import { clamp, lerp, smooth, step, ease, angle } from './math.js';
export const DT = 1 / 120, G = 9.81;

export function makeState(spec, T, s = 0, d = 0) {
  const p = T.point(s, d);
  return { spec, x: p.x, y: p.y, z: p.z, h: p.h, vx: 0, vy: 0, vz: 0, r: 0, u: 0, w: 0, steer: 0, delta: 0, lean: 0, leanV: 0, pitch: 0, roll: 0, ax: 0, ay: 0, gear: 1, rpm: spec.idle, shift: 0, slip: 0, spin: 0, turn: 0, boost: 1, boosting: false, brake: 0, throttle: 0, hand: 0, s: T.wrap(s), d, i: T.index(s), surface: 0, air: false, down: 0, fall: 0, hit: 0, scrape: 0, draft: 0, wheelie: 0, land: 0 };
}

/** Что под колёсами: 0 асфальт, 1 обочина, 2 трава. Сколько держит и сколько тянет назад */
const GROUND = [[1, 0], [.8, .5], [.62, 1.5]];

const steerLimit = (S, u, mu) => { const v = Math.max(6, u); return Math.min(.6, Math.atan(S.base * mu * G * 1.05 / (v * v)) + .055); };

/** input: { steer, throttle, brake, hand, boost } */
export function drive(o, input, T, dt = DT) {
  const S = o.spec, bike = S.kind === 'bike', q = T.locate(o.x, o.z, o.i, tmp); o.i = q.i; o.s = q.s; o.d = q.d;
  const a = Math.abs(o.d); o.surface = a < T.half + .35 ? 0 : a < T.half + T.shoulder ? 1 : 2;
  const [hold, tow] = GROUND[T.flat ? 0 : o.surface], mu = S.grip * T.grip * hold, i = o.i, slope = T.slope[i] * Math.cos(o.h - Math.atan2(T.tx[i], T.tz[i]));
  let sh = Math.sin(o.h), ch = Math.cos(o.h), u = o.vx * sh + o.vz * ch, w = o.vx * ch - o.vz * sh;
  if (o.fall > 0) return tumble(o, T, dt, u); if (bike && !o.air) u = Math.hypot(o.vx, o.vz) * (u < 0 ? -1 : 1); // мотоцикл в заносе едет под углом к себе, но скорость та же
  const th = clamp(input.throttle || 0), br = clamp(input.brake || 0), hand = input.hand ? 1 : 0; o.throttle = th; o.brake = br; o.hand = hand;
  o.boosting = !!input.boost && o.boost > .02 && th > .1 && !o.air; o.boost = clamp(o.boost + dt * (o.boosting ? -.3 : .018 + .1 * o.draft + (Math.abs(o.slip) > .16 && u > 14 ? .11 : 0)));
  // руль: клавиша не бывает нажата наполовину, поэтому он идёт к цели не сразу, а назад быстрее
  const want = clamp(input.steer || 0, -1, 1), rate = (Math.abs(want) < Math.abs(o.steer) || want * o.steer < 0 ? 6.5 : 4.2) * (bike ? .9 : 1); o.steer = step(o.steer, want, rate * dt);
  gearbox(o, th, dt);
  const push = o.boosting ? 1.34 : 1, power = S.power * push * (o.shift > 0 ? .25 : 1), speed = Math.max(0, u), force = Math.min(power / Math.max(5, speed), S.mass * S.launch * (o.boosting ? 1.12 : 1)) * th;
  const air = S.drag * (1 - .32 * o.draft) * u * Math.abs(u), roll = (S.mass * (.12 + tow) * Math.min(1, Math.abs(u) / 2)) * Math.sign(u), grade = S.mass * G * slope;
  const g = o.air ? 0 : G, back = br > .05 && u < 1.2 && th < .05; // стоим и держим тормоз: задний ход
  if (o.air) { o.vy -= G * dt; o.vx *= 1 - .01 * dt; } else if (bike) {
    // сколько из круга трения забрали разгон и тормоз, столько не осталось повороту
    const stop = Math.min(br * S.brake, mu * G * .98) * (u > .3 ? 1 : 0), tail = hand * 3.4 * (u > 2 ? 1 : 0), grab = mu * G, asked = Math.abs(Math.tan(o.lean) * G), drivePull = Math.min(force / S.mass, grab * Math.sqrt(Math.max(.09, 1 - Math.min(1, asked / grab) ** 2)) * 1.03) /* электроника отдаёт тяге то, что осталось от поворота, и ещё чуть-чуть на занос */, along = back ? -2.2 * clamp(3 + u, 0, 1) : drivePull - stop - tail;
    const flatOut = Math.sqrt(Math.max(.1, 1 - (Math.min(.94, Math.abs(along) / grab)) ** 2)), most = Math.atan(mu * 1.04), aim = o.steer * most * smooth(u / 9);
    const stiff = (30 * S.roll) * (1 - .28 * smooth((u - 25) / 50)); o.leanV += ((aim - o.lean) * stiff - o.leanV * 8.6 * Math.sqrt(S.roll)) * dt; o.leanV = clamp(o.leanV, -3 * S.roll, 3 * S.roll); o.lean += o.leanV * dt;
    const need = Math.tan(o.lean) * G, can = grab * flatOut, lat = clamp(need, -can, can), over = Math.max(0, Math.abs(need) - can) / G; // просим больше, чем есть: сносит наружу
    const byBar = o.steer * .5 * (1 - smooth(u / 9)), slide = clamp((hand * .5 + over * .55 + Math.max(0, force / S.mass - can) * .03) * Math.sign(o.lean || o.steer || 1) * Math.min(1, Math.abs(o.lean) * 2.2), -.55, .55);
    o.slip = ease(o.slip, slide, 5, dt); const r = lat / Math.max(6, u) + u * Math.tan(byBar) / S.base; o.r = r; o.h += (r + (o.slip - (o.slipWas || 0)) / dt * .75) * dt; o.slipWas = o.slip;
    const path = o.h - o.slip * .75, un = u + (along - (air + roll + grade) / S.mass - Math.abs(o.slip) * 6 * smooth(u / 8) - over * 2) * dt; u = !back && br > .05 && un < 0 ? 0 : un; o.vx = Math.sin(path) * u; o.vz = Math.cos(path) * u; o.ax = along; o.ay = lat; o.delta = clamp(byBar + Math.atan(S.base * r / Math.max(5, u)) * .6 - o.slip * .7, -.5, .5);
    const lift = clamp((drivePull - G * .74) / (G * .3)) * (1 - Math.min(1, Math.abs(o.lean) * 1.6)) * smooth((u - 2) / 4); o.wheelie = ease(o.wheelie, lift * .3 - clamp((stop - G * .88) / G * 1.4) * .12, 4.5, dt);
  } else {
    const L = S.base, a1 = L * (1 - S.front), b1 = L * S.front, press = S.mass * (G + S.down * G * u * u), lim = steerLimit(S, u, mu), slipNow = Math.atan2(w, Math.max(3, Math.abs(u)));
    // руль сам ловит занос наполовину: с клавиатуры иначе не поймать
    o.delta = clamp(o.steer * lim + clamp(slipNow, -.55, .55) * .62 * smooth(u / 8), -.62, .62); const shiftW = clamp(o.ax / G * .22, -.3, .3), Ff = press * (S.front - shiftW), Fr = press * (1 - S.front + shiftW) * S.rear;
    const locked = hand && u > 1, dr = back ? -S.mass * 3 * clamp(5 + u, 0, 1) : force, bk = Math.min(br * S.brake * S.mass, press * mu) * (u > .2 && !back ? 1 : 0), fxF = clamp(-(bk * .62) + dr * (S.model === 'hatch' ? .45 : 0), -Ff * mu, Ff * mu), fxR = locked ? -Fr * mu * .62 : clamp(-(bk * .38) + dr * (S.model === 'hatch' ? .55 : 1), -Fr * mu, Fr * mu);
    const v = Math.max(3.5, Math.abs(u)), af = Math.atan2(w + a1 * o.r, v) - o.delta * Math.sign(u || 1), ar = Math.atan2(w - b1 * o.r, v), tyre = al => Math.sin(1.42 * Math.atan(9.5 * al)), left = (fx, F) => Math.sqrt(Math.max(.05, 1 - (fx / (F * mu)) ** 2));
    const fyF = -Ff * mu * tyre(af) * left(fxF, Ff), fyR = -Fr * mu * tyre(ar) * (locked ? .42 : left(fxR * .9, Fr)), cd = Math.cos(o.delta), sd = Math.sin(o.delta), I = S.mass * a1 * b1 * 1.15;
    const fx = fxF * cd - fyF * sd + fxR - air - roll - grade, fy = fyF * cd + fxF * sd + fyR; o.ax = ease(o.ax, (fxF * cd - fyF * sd + fxR) / S.mass, 12, dt); o.ay = fy / S.mass;
    const slow = 1 - smooth((Math.abs(u) - 2) / 4); let un = u + (fx / S.mass + o.r * w) * dt, wn = w + (fy / S.mass - o.r * u) * dt; if (!back && br > .05 && u > 0 && un < 0) un = 0; o.r += (a1 * (fyF * cd + fxF * sd) - b1 * fyR) / I * dt; o.r *= 1 - (.9 + 1.6 * Math.abs(slipNow)) * dt;
    if (slow > 0) { const k = slow * (1 - Math.exp(-20 * dt)); wn = lerp(wn, 0, k); o.r = lerp(o.r, un * Math.tan(o.delta) / L, k); } // у самой остановки шины не уводит
    o.h += o.r * dt; sh = Math.sin(o.h); ch = Math.cos(o.h); u = un; w = wn; o.vx = u * sh + w * ch; o.vz = u * ch - w * sh; o.slip = Math.atan2(w, Math.max(4, Math.abs(u)));
    o.lean = ease(o.lean, clamp(-o.ay / G * .05, -.07, .07), 7, dt); o.spin = clamp(dr / (Fr * mu) - .9, 0, 1) * (u < 22 ? 1 : .3) + (locked ? 1 : 0);
  }
  o.pitch = ease(o.pitch, clamp(-o.ax / G * (bike ? .05 : .032), -.06, .06), 8, dt); o.h = angle(o.h);
  o.x += o.vx * dt; o.z += o.vz * dt; o.u = u; o.w = w; o.turn += u / S.wheel * dt;
  height(o, T, dt); walls(o, T);
}
const tmp = {};

/** Земля под колёсами: дорога уходит вниз быстрее, чем падает машина, значит она летит */
function height(o, T, dt) {
  const i = o.i, j = (i + 1) % T.n, k = clamp(((o.x - T.x[i]) * T.tx[i] + (o.z - T.z[i]) * T.tz[i]) / T.step, -1, 1), y = k >= 0 ? lerp(T.y[i], T.y[j], k) : lerp(T.y[i], T.y[(i + T.n - 1) % T.n], -k), up = (o.vx * T.tx[i] + o.vz * T.tz[i]) * T.slope[i];
  if (o.air) { o.y += o.vy * dt; if (o.y <= y) { o.land = clamp((up - o.vy) / 5); o.air = false; o.y = y; o.vy = up; } } else if (o.y > y + .1 || o.vy - up > 1.3) { o.air = o.y > y + .04; if (!o.air) o.vy = up; } else { o.vy = up; o.y = y; }
  if (!o.air) o.y = y; o.ground = y; o.land = Math.max(0, o.land - dt * 3);
}
/** Стены вдоль дороги: гасят скорость поперёк, трут вдоль. Мотоцикл от сильного удара падает */
function walls(o, T) {
  const lim = T.wall - o.spec.half[0]; o.scrape = 0; if (Math.abs(o.d) <= lim) return; const i = o.i, lx = T.tz[i], lz = -T.tx[i], d = (o.x - T.x[i]) * lx + (o.z - T.z[i]) * lz, side = Math.sign(d), over = Math.abs(d) - lim; if (over <= 0) return;
  o.x -= lx * side * over; o.z -= lz * side * over; o.d = side * lim; const vn = (o.vx * lx + o.vz * lz) * side; if (vn <= 0) return;
  const bike = o.spec.kind === 'bike', vt = o.vx * T.tx[i] + o.vz * T.tz[i], rub = Math.min(Math.abs(vt), vn * .42 + .06); o.vx -= lx * side * vn * 1.22 + T.tx[i] * Math.sign(vt) * rub; o.vz -= lz * side * vn * 1.22 + T.tz[i] * Math.sign(vt) * rub; o.scrape = clamp(Math.abs(vt) / 30); if (vn > 2) o.hit = Math.max(o.hit, clamp(vn / 14));
  const way = Math.atan2(T.tx[i] * Math.sign(vt || 1), T.tz[i] * Math.sign(vt || 1)), turn = angle(way - o.h); if (Math.abs(turn) < 1.4) { o.h += turn * (vn > 2 ? .35 : .08); o.r *= .4; } if (bike) { o.lean *= .5; o.leanV = 0; if (vn > 8.5) crash(o); }
}
export function crash(o) { if (o.fall > 0) return; o.fall = 1e-6; o.hit = 1; o.leanV = 0; o.side = Math.sign(o.lean || o.d || 1); }
/** Мотоцикл лежит на боку и скользит; через две с половиной секунды гонщик снова в седле */
function tumble(o, T, dt, u) {
  o.fall += dt; const v = Math.hypot(o.vx, o.vz), k = Math.max(0, v - 7.5 * dt) / (v || 1); o.vx *= k; o.vz *= k; o.x += o.vx * dt; o.z += o.vz * dt; o.h += o.side * Math.min(2.4, v * .16) * dt; o.lean = ease(o.lean, o.side * 1.42, 7, dt); o.u = u * k; o.w = 0; o.throttle = 0; o.brake = 0; o.boosting = false; o.rpm = ease(o.rpm, o.spec.idle, 3, dt); o.scrape = clamp(v / 20) * .7; o.wheelie = 0; o.slip = 0; o.slipWas = 0;
  const q = T.locate(o.x, o.z, o.i, tmp); o.i = q.i; o.s = q.s; o.d = q.d; o.scrape = clamp(v / 20) * .7; height(o, T, dt); const s = o.scrape; walls(o, T); o.scrape = s; if (o.fall > 2.4) reset(o, T);
}
/** Поставить на дорогу по ходу движения */
export function reset(o, T, speed = 9) { const d = clamp(o.d, -T.half * .55, T.half * .55), p = T.point(o.s, d); Object.assign(o, { x: p.x, y: p.y, z: p.z, h: p.h, vx: p.tx * speed, vz: p.tz * speed, vy: 0, u: speed, w: 0, r: 0, lean: 0, leanV: 0, slip: 0, slipWas: 0, fall: 0, air: false, d, i: T.index(o.s), safe: 1.6, wheelie: 0, gear: 1 }); }

function gearbox(o, th, dt) {
  const S = o.spec, per = Math.max(0, o.u) / S.wheel * 9.549 * S.final; o.shift = Math.max(0, o.shift - dt); let rpm = per * S.gears[o.gear - 1];
  if (o.shift <= 0) { if (rpm > S.red * .965 && o.gear < S.gears.length) { o.gear++; o.shift = S.kind === 'bike' ? .09 : .16; } else if (o.gear > 1 && per * S.gears[o.gear - 2] < S.red * (.56 + .22 * th)) { o.gear--; o.shift = .08; } rpm = per * S.gears[o.gear - 1]; }
  const free = S.idle + (S.red * .55 - S.idle) * th; o.rpm = ease(o.rpm, clamp(Math.max(rpm, o.u < 6 ? free * (1 - o.u / 9) : S.idle), S.idle, S.red * 1.01), 16, dt);
}

/** Столкновения: у машины три круга вдоль кузова, у мотоцикла два */
const CIRCLES = { car: [[-1.3, .92], [0, .96], [1.3, .92]], bike: [[-.55, .42], [.55, .42]] };
export function collide(A, B, onHit) {
  const dx = B.x - A.x, dz = B.z - A.z; if (dx * dx + dz * dz > 30 || Math.abs(A.y - B.y) > 1.5 || A.safe > 0 || B.safe > 0) return false; let deep = 0, nx = 0, nz = 0;
  for (const [a, ra] of CIRCLES[A.spec.kind]) for (const [b, rb] of CIRCLES[B.spec.kind]) { const x = dx + Math.sin(B.h) * b - Math.sin(A.h) * a, z = dz + Math.cos(B.h) * b - Math.cos(A.h) * a, l = Math.hypot(x, z) || 1e-4, p = ra + rb - l; if (p > deep) { deep = p; nx = x / l; nz = z / l; } }
  if (!deep) return false; const ma = A.spec.mass, mb = B.spec.mass, ka = mb / (ma + mb), kb = 1 - ka; A.x -= nx * deep * ka; A.z -= nz * deep * ka; B.x += nx * deep * kb; B.z += nz * deep * kb;
  const v = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz; if (v < 0) { const j = -v * 1.25; for (const [o, k, s] of [[A, ka, -1], [B, kb, 1]]) { o.vx += nx * j * k * s; o.vz += nz * j * k * s; const kick = j * k; o.r += clamp(kick * .05, 0, .5) * Math.sign(nx * Math.cos(o.h) - nz * Math.sin(o.h)) * -s; if (kick > 1) o.hit = Math.max(o.hit, clamp(kick / 9)); if (o.spec.kind === 'bike' && kick > 7.5) crash(o); } if (onHit) onHit(A, B, -v); }
  return true;
}
