// Вмятины. У каждой машины их до четырёх: место на кузове (влево, вверх, вперёд) и глубина в метрах. Рисует их шейдер, на езду они не влияют.
import { clamp } from './math.js';
export const DENTS = 4;
/** Удар с направления (nx, nz): это сторона, с которой стоит препятствие. kick: на сколько метров в секунду дёрнуло */
export function dent(o, nx, nz, kick) {
  if (o.spec.kind === 'bike' || kick < 1.6) return; const D = o.dents ||= Array.from({ length: DENTS }, () => [0, 0, 0, 0]), [w, l] = o.spec.half, a = nx * Math.cos(o.h) - nz * Math.sin(o.h), b = nx * Math.sin(o.h) + nz * Math.cos(o.h), t = Math.min(w / (Math.abs(a) || 1e-6), l / (Math.abs(b) || 1e-6)), x = a * t, z = b * t, deep = clamp(kick * .016, .025, .26);
  let q = D.find(e => e[3] > 0 && Math.hypot(e[0] - x, e[2] - z) < .75) || D.find(e => !e[3]); if (!q) { q = D.reduce((m, e) => e[3] < m[3] ? e : m); q[3] = 0; } if (!q[3]) { q[0] = x; q[1] = .55; q[2] = z; } q[3] = Math.min(.36, q[3] + deep); o.dentsN = (o.dentsN || 0) + 1;
}
export function mend(o) { if (o.dents) { for (const e of o.dents) e.fill(0); o.dentsN++; o.bare = false; } }
