// Машина на четырёх колёсах: у передней и задней оси своя скорость вращения. Отсюда всё остальное само:
// пробуксовка, блокировка, снос, занос газом и ручником. Помощники только придерживают, чтобы хватило клавиатуры.
import { clamp, lerp, smooth, ease } from './math.js';
const G = 9.81;
/** Где шина держит лучше всего: увод около восьми градусов, проскальзывание около одиннадцати процентов */
const SIDE = .145, LONG = .11, SPIN = 58; // SPIN: сколько килограммов «весит» раскрутка оси

/** Сколько держит шина. s = 1 это предел сцепления, дальше она скользит и держит слабее, но не бросает совсем */
export const hold = (s, keep) => s < 1 ? s * (1.5 - .5 * s * s) : 1 - (1 - keep) * smooth((s - 1) / 3.2);

/** Одна ось: сила вдоль и поперёк при скорости колёс ws. Скорость колёс после шага кладёт в out.ws */
function axle(out, ws, u, side, load, mu, keep, drive, brake, dt) {
  const den = Math.max(3, Math.abs(u)), a = side / SIDE, N = Math.max(0, load) * mu; let k = 0, s = 0, K = 0;
  for (let i = 0; i < 3; i++) { // неявный шаг: колесо лёгкое, явный раскачался бы
    k = (ws - u) / den / LONG; s = Math.hypot(k, a) || 1e-6; K = N * hold(s, keep) / s / LONG / den;
    const stop = brake * (Math.abs(ws) > .05 ? Math.sign(ws) : Math.sign(u) * Math.min(1, Math.abs(u))); let w = (out.was * SPIN + dt * (drive - stop + K * u)) / (SPIN + dt * K); if (brake && w * (out.was || u) < 0) w = 0; ws = lerp(ws, w, .8);
  }
  k = (ws - u) / den / LONG; s = Math.hypot(k, a) || 1e-6; const F = N * hold(s, keep) / s; out.ws = ws; out.x = F * k; out.y = -F * a; out.s = s; out.k = k; return out;
}
const F = {}, R = {};

/** i: { steer, th, br, hand, back, mu, keep, force(ws), drag, dt } */
export function car(o, i, u, w, dt) {
  const S = o.spec, L = S.base, a = L * (1 - S.front), b = L * S.front, { mu, keep, hand, br, th, back } = i, all = S.drive ?? 0; // drive: доля тяги на передних колёсах
  const v = Math.max(3, Math.abs(u)), way = u < 0 ? -1 : 1, beta = Math.atan2(w, v), off = Math.abs(beta), drift = o.drifting = ease(o.drifting || 0, smooth((off - .09) / .13) * smooth((Math.abs(u) - 5) / 5), 9, dt);
  // руль: передние колёса сами разворачиваются по ходу (так работает кастор), игрок добавляет поверх
  const lim = Math.min(.6, Math.atan(L * mu * G * 1.05 / Math.max(36, u * u)) + .055), into = o.steer * beta < 0 ? 1 - .85 * smooth((off - .5) / .3) : 1, self = clamp(Math.atan2(w + a * o.r * .55, v), -.62, .62) * lerp(.6, .93, drift) * smooth(Math.abs(u) / 8);
  o.delta = clamp(o.steer * lerp(lim, Math.max(lim, .3), drift) * into + self * way, -.66, .66);
  // вес: при разгоне приседает назад, при торможении клюёт носом
  const press = S.mass * (G + S.down * G * u * u), shift = clamp(o.ax / G * .21, -.26, .26), Nf = press * (S.front - shift), Nr = press * (1 - S.front + shift) * S.rear, cd = Math.cos(o.delta), sd = Math.sin(o.delta);
  const vf = w + a * o.r, vr = w - b * o.r, uf = u * cd + vf * sd, sf = (vf * cd - u * sd) / v, sr = vr / v; F.was = o.wf ?? u; R.was = o.wr ?? u;
  // электроника: на прямой не даёт буксовать, в заносе отпускает
  const free = lerp(1.05 + (S.loose || 0) * Math.abs(o.steer), 3.8, Math.max(drift, hand)), rear = i.force(Math.max(0, R.was)), eased = k => 1 - .93 * smooth((k - free * .7) / (free * .6)), abs = k => 1 - .9 * smooth((-k - .75) / .55);
  const kr = (R.was - u) / v / LONG, kf = (F.was - uf) / v / LONG, reverse = back ? -S.mass * 3.2 * clamp(5 + u, 0, 1) : 0, stop = Math.min(br * S.brake, mu * G * 1.15) * S.mass * (back ? 0 : 1);
  axle(F, F.was, uf, sf, Nf, mu, keep, (reverse || rear * eased(kf)) * all, stop * .63 * abs(kf), dt);
  axle(R, R.was, u, sr, Nr, mu * (1 - (S.loose ? .13 : .05) * drift * th), keep, (reverse || rear * eased(kr)) * (1 - all), hand ? S.mass * 16 : stop * .37 * abs(kr), dt); o.wf = F.ws; o.wr = R.ws;
  // шине нужно прокатиться, чтобы упереться: без этого машина дёргается, как на рельсах
  const roll = Math.min(60, 9 + Math.abs(u) / .42); o.fyF = ease(o.fyF || 0, F.y, roll, dt); o.fyR = ease(o.fyR || 0, R.y, roll, dt);
  const fx = F.x * cd - o.fyF * sd + R.x, fy = o.fyF * cd + F.x * sd + o.fyR, I = S.mass * a * b * 1.2; o.ax = ease(o.ax, fx / S.mass, 10, dt); o.ay = fy / S.mass;
  let un = u + ((fx - i.drag) / S.mass + o.r * w) * dt, wn = w + (fy / S.mass - o.r * u) * dt; if (!back && (br > .05 || hand) && u > 0 && un < 0) un = 0;
  o.r += (a * (o.fyF * cd + F.x * sd) - b * o.fyR) / I * dt;
  // дальше сорока градусов занос сам не растёт: разворот только если держать ручник
  const more = o.r * beta < 0 ? smooth((off - .58) / .3) * (hand ? .25 : 1) : 0; o.r *= 1 - Math.min(.5, (.7 + 1.5 * drift + 9 * more) * dt);
  const slow = 1 - smooth((Math.abs(u) - 1.5) / 3); if (slow > 0 && !hand) { const k = slow * (1 - Math.exp(-20 * dt)); wn = lerp(wn, 0, k); o.r = lerp(o.r, un * Math.tan(o.delta) / L, k); }
  o.slip = Math.atan2(wn, Math.max(4, Math.abs(un))); o.spin = clamp((R.k - 1.2) / 5) ; o.lock = clamp((-R.k - 1.6) / 4) + clamp((-F.k - 1.6) / 4); o.skid = clamp(Math.max((R.s - 1.15) / 2.2, (F.s - 1.4) / 2.6)) * smooth(Math.max(Math.abs(u), Math.abs(R.ws)) / 5); o.lean = ease(o.lean, clamp(-o.ay / G * .06, -.08, .08), 7, dt);
  return [un, wn];
}
