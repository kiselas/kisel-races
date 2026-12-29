// Соперник за рулём: та же физика, что у игрока, те же педали. Знает быструю линию и скорость в каждой её точке.
import { clamp, lerp, ease, angle } from './math.js';
import { racingLine, speedProfile } from './track.js';
import { G } from './physics.js';

const known = new WeakMap();
export function plan(T, S) {
  let M = known.get(T); if (!M) known.set(T, M = { line: racingLine(T, 1.9), lineBike: racingLine(T, 1.3), v: new Map() }); const line = S.kind === 'bike' ? M.lineBike : M.line; let v = M.v.get(S);
  if (!v) { const bike = S.kind === 'bike', mu = S.grip * T.grip; M.v.set(S, v = speedProfile(T, line, { grip: mu * (bike ? .87 : .93), down: bike ? 0 : S.down, power: S.power, mass: S.mass, brake: Math.min(S.brake, mu * G) * .84, drag: S.drag, top: 95, launch: S.launch })); }
  return { line, v };
}
export function makeDriver(T, S, { skill = 1, seed = 1 } = {}) { return { T, S, ...plan(T, S), skill, off: 0, want: 0, lane: 0, busy: 0,  seed, calm: 0, out: { steer: 0, throttle: 0, brake: 0, hand: 0, boost: false }, p: {} }; }

const none = { wall: 1e9 };
function dodge(D, o, others, u, lim) {
  const { T, line } = D, half = T.length / 2, near = D.near ||= []; let n = 0;
  for (const q of others) { if (!q.way) continue; let ds = q.s - o.s; if (ds < -half) ds += T.length; if (ds > half) ds -= T.length; const long = o.spec.half[1] + q.spec.half[1], along = (q.vx * T.tx[q.i] + q.vz * T.tz[q.i]), close = u - along; if (ds < -long - 1 || ds > long + 6 + Math.max(0, close) * 2.3) continue; const e = near[n] ||= {}; n++; e.d = q.d; e.wide = o.spec.half[0] + q.spec.half[0] + .55; e.t = Math.max(0, ds - long) / Math.max(1, close); e.ds = ds - long; e.along = along; }
  if (!n) { D.busy = Math.max(0, D.busy - .008); return none; } if (!D.busy) D.lane = o.d; D.busy = Math.min(1, D.busy + .03);
  const own = line.d[T.index(o.s + 8 + u * .6)]; let best = 1e9, to = D.lane; for (let k = -6; k <= 6; k++) { const c = lim * k / 6; let cost = .1 * Math.abs(c - own) + .16 * Math.abs(c - D.lane) + .1 * Math.abs(c - o.d); for (let i = 0; i < n; i++) { const e = near[i], over = e.wide - Math.abs(c - e.d); if (over > 0) cost += (3 + over * 3) / (.35 + e.t * .7); /* по пути туда не зацепить того, кто между */ if ((e.d - o.d) * (e.d - c) < 0 && e.t < Math.abs(c - o.d) * .22) cost += 6; } if (cost < best) { best = cost; to = c; } }
  D.lane += clamp(to - D.lane, -.09, .09); none2.wall = 1e9; for (let i = 0; i < n; i++) { const e = near[i]; if (e.ds > 0 && Math.abs(o.d - e.d) < e.wide - .3 && e.t < 1.1 + Math.abs(to - o.d) * .1) none2.wall = Math.min(none2.wall, Math.max(4, e.along + Math.sqrt(2 * 7 * Math.max(0, e.ds - 1)) + 5)); } return none2;
}
const none2 = { wall: 1e9 };
/** others: все на трассе; gap: метров до игрока (плюс впереди него) */
export function think(D, o, others, gap, t, dt) {
  const { T, S, line, out, p } = D, u = Math.max(0, o.u), bike = S.kind === 'bike', lim = T.half - o.spec.half[0] - .5;
  // кто мешает впереди и с какой стороны его обойти
  let shift = 0, wall = 1e9; for (const q of others) { if (q === o || q.way || q.fall > 0 && bike) continue; let ds = q.s - o.s; if (ds < -T.length / 2) ds += T.length; if (ds > T.length / 2) ds -= T.length; const wide = o.spec.half[0] + q.spec.half[0] + .5, dd = q.d - o.d, close = u - q.u; if (ds > -3.5 && ds < 7 + Math.max(0, close) * 1.6 + u * .16 && Math.abs(dd) < wide + .5) { const side = Math.abs(dd) > .3 ? -Math.sign(dd) : D.seed % 2 ? 1 : -1, room = T.half - 1 - side * q.d; shift += (room > wide ? side : -side) * (wide + .7 - Math.abs(dd)); if (ds > 2 && Math.abs(dd) < wide - .35 && close > 0) wall = Math.min(wall, q.u + Math.sqrt(2 * 6 * Math.max(0, ds - 5))); } }
  // поток: выбираем, где ехать, из десятка мест поперёк дороги. Дорого там, где скоро кто-то окажется
  const lane = dodge(D, o, others, u, lim); if (lane.wall < wall) wall = lane.wall;
  D.want = clamp(D.want * (1 - .5 * dt) + shift * 2.6 * dt, -5, 5); D.off = ease(D.off, D.want, 2.2, dt);
  const ahead = (bike ? 7 : 6) + u * (bike ? .5 : .42), s = o.s + ahead, i = T.index(s), d = clamp(line.d[i] * (1 - D.busy) + D.lane * D.busy + D.off, -lim, lim); T.point(s, d, p); const dx = p.x - o.x, dz = p.z - o.z, away = Math.hypot(dx, dz) || 1, turn = angle(Math.atan2(dx, dz) - Math.atan2(o.vx + Math.sin(o.h) * 2, o.vz + Math.cos(o.h) * 2)), bend = 2 * Math.sin(turn) / away, mu = S.grip * T.grip;
  if (bike) out.steer = clamp(Math.atan(lerp(bend, line.k[T.index(o.s + u * .34 + 2)], .55) * Math.max(16, u * u) / G) / Math.atan(mu * 1.04) * (u < 9 ? 2.2 : 1.04), -1, 1); else { const v = Math.max(6, u), most = Math.min(.6, Math.atan(S.base * mu * G * 1.05 / (v * v)) + .055); out.steer = clamp((Math.atan(S.base * bend) * 1.25 + (bend * u - o.r) * .05) / most, -1, 1); }
  // немного ждёт отставшего игрока и тянется за убежавшим: гонка не рассыпается
  const pull = clamp(-gap / 260, -.055, .05), fast = D.skill * (1 + pull) * (1 + .008 * Math.sin(t * .37 + D.seed * 2.1)), off = Math.abs(o.d - line.d[o.i]), v = Math.min(D.v[T.index(o.s + u * .1 + 2)] * fast * (off > 3.5 ? .96 : 1), wall), e = v - u;
  out.throttle = clamp(e * .6 + .25) * (Math.abs(o.slip) > .22 && !bike ? .45 : 1); out.brake = e < -.6 ? clamp(-e * .32) : 0; if (out.brake > .05) out.throttle = 0; out.boost = e > 6 && Math.abs(out.steer) < .25 && o.boost > .6 || o.boosting && o.boost > .15 && e > 3; out.hand = 0; return out;
}
