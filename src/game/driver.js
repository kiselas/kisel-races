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
export function makeDriver(T, S, { skill = 1, seed = 1 } = {}) { return { T, S, ...plan(T, S), skill, off: 0, want: 0, seed, calm: 0, out: { steer: 0, throttle: 0, brake: 0, hand: 0, boost: false }, p: {} }; }

/** others: все на трассе; gap: метров до игрока (плюс впереди него) */
export function think(D, o, others, gap, t, dt) {
  const { T, S, line, out, p } = D, N = T.n, u = Math.max(0, o.u), bike = S.kind === 'bike';
  // кто мешает впереди и с какой стороны его обойти
  let shift = 0, wall = 1e9; for (const q of others) { if (q === o || q.fall > 0 && bike) continue; let ds = q.s - o.s; if (ds < -T.length / 2) ds += T.length; if (ds > T.length / 2) ds -= T.length; const wide = o.spec.half[0] + q.spec.half[0] + .5, dd = q.d - o.d, close = u - q.u; if (ds > -3.5 && ds < 7 + Math.max(0, close) * 1.6 + u * .16 && Math.abs(dd) < wide + .5) { const side = Math.abs(dd) > .3 ? -Math.sign(dd) : D.seed % 2 ? 1 : -1, room = T.half - 1 - side * q.d; shift += (room > wide ? side : -side) * (wide + .7 - Math.abs(dd)); if (ds > 2 && Math.abs(dd) < wide - .35 && close > 0) wall = Math.min(wall, q.u + Math.sqrt(2 * 6 * Math.max(0, ds - 5))); } }
  D.want = clamp(D.want * (1 - .5 * dt) + shift * 2.6 * dt, -5, 5); D.off = ease(D.off, D.want, 2.2, dt);
  const ahead = (bike ? 7 : 6) + u * (bike ? .5 : .42), s = o.s + ahead, i = T.index(s), lim = T.half - o.spec.half[0] - .5, d = clamp(line.d[i] + D.off, -lim, lim); T.point(s, d, p); const dx = p.x - o.x, dz = p.z - o.z, away = Math.hypot(dx, dz) || 1, turn = angle(Math.atan2(dx, dz) - Math.atan2(o.vx + Math.sin(o.h) * 2, o.vz + Math.cos(o.h) * 2)), bend = 2 * Math.sin(turn) / away, mu = S.grip * T.grip;
  if (bike) out.steer = clamp(Math.atan(lerp(bend, line.k[T.index(o.s + u * .34 + 2)], .55) * Math.max(16, u * u) / G) / Math.atan(mu * 1.04) * (u < 9 ? 2.2 : 1.04), -1, 1); else { const v = Math.max(6, u), most = Math.min(.6, Math.atan(S.base * mu * G * 1.05 / (v * v)) + .055); out.steer = clamp((Math.atan(S.base * bend) * 1.25 + (bend * u - o.r) * .05) / most, -1, 1); }
  // немного ждёт отставшего игрока и тянется за убежавшим: гонка не рассыпается
  const pull = clamp(-gap / 260, -.055, .05), fast = D.skill * (1 + pull) * (1 + .008 * Math.sin(t * .37 + D.seed * 2.1)), off = Math.abs(o.d - line.d[o.i]), v = Math.min(D.v[T.index(o.s + u * .1 + 2)] * fast * (off > 3.5 ? .96 : 1), wall), e = v - u;
  out.throttle = clamp(e * .6 + .25) * (Math.abs(o.slip) > .22 && !bike ? .45 : 1); out.brake = e < -.6 ? clamp(-e * .32) : 0; if (out.brake > .05) out.throttle = 0; out.boost = e > 6 && Math.abs(out.steer) < .25 && o.boost > .6 || o.boosting && o.boost > .15 && e > 3; out.hand = 0; return out;
}
