// Трасса: осевая линия через каждый метр с небольшим, ширина, кривизна. Только числа, без графики.
// Вдоль трассы идёт s (метры от черты), поперёк d (плюс влево по ходу).
import { clamp, lerp, wrap, smooth } from './math.js';

/** Семь вёрст в три круга: верста 1066,8 м */
export const VERST = 1066.8, LAPS = 3, LAP = 7 * VERST / LAPS;

/** Ночная Москва: ломаная, у каждого угла свой радиус. [x, z, радиус]. Порядок мест как в городе, расстояния свои:
    Красная площадь, спуск к набережной, вдоль Кремля, подвесной мост, башни на том берегу, арочный мост, высотка, театр и обратно */
const CITY = [[.8, -110, 300], [0, 262, 42], [-215, 292, 130], [-436, 262, 44], [-474, 452, 40], [-668, 440, 44], [-662, 92, 40], [-500, 60, 38], [-492, -128, 36], [-262, -150, 44], [-196, -282, 46], [0, -274, 40]];
/** Лес: плавная кривая через точки. [x, z, высота] */
const FOREST = [[0, -260, 6], [-8, -120, 4], [18, 20, 9], [-30, 150, 17], [20, 280, 24], [150, 330, 21], [250, 250, 13], [235, 120, 10], [320, 20, 16], [450, 40, 25], [540, -60, 27], [500, -190, 18], [380, -210, 9], [290, -300, 5], [170, -390, 8], [50, -380, 9]];

export const TRACKS = {
  city: { name: 'Ночная Москва', about: 'Кремль, два моста и высотка под дождём', points: CITY, kind: 'streets', half: 8, wall: 9.4, shoulder: 0, grip: .86, wet: 1, flat: true },
  forest: { name: 'Лесная дорога', about: 'Подъёмы, слепые повороты, низкое солнце', points: FOREST, kind: 'curve', half: 5.6, wall: 9.6, shoulder: 2.2, grip: 1, wet: 0, flat: false },
};

function streets(P) {
  const out = [], n = P.length;
  for (let i = 0; i < n; i++) {
    const a = P[(i + n - 1) % n], p = P[i], b = P[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb], half = Math.acos(clamp(ua[0] * ub[0] + ua[1] * ub[1], -1, 1)) / 2;
    const t = Math.min(p[2] / Math.tan(half), la * .49, lb * .49), r = t * Math.tan(half), m = [ua[0] + ub[0], ua[1] + ub[1]], lm = Math.hypot(...m), c = [p[0] + m[0] / lm * r / Math.sin(half), p[1] + m[1] / lm * r / Math.sin(half)];
    const A = [p[0] + ua[0] * t, p[1] + ua[1] * t], B = [p[0] + ub[0] * t, p[1] + ub[1] * t], a0 = Math.atan2(A[1] - c[1], A[0] - c[0]); let da = Math.atan2(B[1] - c[1], B[0] - c[0]) - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
    for (let k = 0; k <= 24; k++) { const q = a0 + da * k / 24; out.push([c[0] + Math.cos(q) * r, 0, c[1] + Math.sin(q) * r]); }
  }
  return out;
}
function curve(P) {
  const out = [], n = P.length, at = i => P[(i + n) % n];
  for (let i = 0; i < n; i++) for (let k = 0; k < 40; k++) { const t = k / 40, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; const q = [0, 1, 2].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)); out.push([q[0], q[2], q[1]]); }
  return out;
}
/** Точки через равные промежутки по длине замкнутой линии */
function even(P, count) {
  const n = P.length, len = [0]; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; len.push(len[i] + Math.hypot(b[0] - a[0], b[2] - a[2])); }
  const all = len[n], out = []; let j = 0; for (let i = 0; i < count; i++) { const want = i / count * all; while (len[j + 1] < want) j++; const k = (want - len[j]) / (len[j + 1] - len[j] || 1), a = P[j], b = P[(j + 1) % n]; out.push([0, 1, 2].map(q => lerp(a[q], b[q], k))); }
  return { P: out, all };
}

export function makeTrack(id) {
  const D = TRACKS[id]; if (!D) throw new Error(`нет трассы «${id}»`);
  const N = 1660; let { P } = even(D.kind === 'streets' ? streets(D.points) : curve(D.points), N);
  // углы входят в поворот постепенно: так едут и так строят дороги
  for (let q = 0; q < (D.flat ? 26 : 10); q++) P = P.map((p, i) => { const a = P[(i + N - 1) % N], b = P[(i + 1) % N]; return p.map((v, k) => v * .5 + (a[k] + b[k]) * .25); });
  let E = even(P, N); const k0 = LAP / E.all; E = even(E.P.map(p => [p[0] * k0, p[1], p[2] * k0]), N); P = E.P;
  const step = E.all / N, f = () => new Float32Array(N), T = { id, ...D, n: N, step, length: E.all, x: f(), y: f(), z: f(), tx: f(), tz: f(), k: f(), slope: f() };
  P.forEach((p, i) => { T.x[i] = p[0]; T.y[i] = p[1]; T.z[i] = p[2]; });
  for (let i = 0; i < N; i++) { const a = (i + N - 1) % N, b = (i + 1) % N, dx = T.x[b] - T.x[a], dz = T.z[b] - T.z[a], l = Math.hypot(dx, dz); T.tx[i] = dx / l; T.tz[i] = dz / l; T.slope[i] = (T.y[b] - T.y[a]) / l; }
  // кривизна: плюс значит поворот влево (угол курса растёт)
  for (let i = 0; i < N; i++) { const a = (i + N - 2) % N, b = (i + 2) % N, h = Math.atan2(T.tx[b], T.tz[b]) - Math.atan2(T.tx[a], T.tz[a]); T.k[i] = Math.atan2(Math.sin(h), Math.cos(h)) / (4 * step); }
  const wrapS = s => wrap(s, T.length);
  T.wrap = wrapS;
  T.index = s => Math.floor(wrapS(s) / step) % N;
  /** Место на оси и её направление; влево от хода смотрит (tz, -tx) */
  T.at = (s, out = {}) => { const q = wrapS(s) / step, i = Math.floor(q) % N, j = (i + 1) % N, k = q - Math.floor(q), tx = lerp(T.tx[i], T.tx[j], k), tz = lerp(T.tz[i], T.tz[j], k), l = Math.hypot(tx, tz); out.x = lerp(T.x[i], T.x[j], k); out.y = lerp(T.y[i], T.y[j], k); out.z = lerp(T.z[i], T.z[j], k); out.tx = tx / l; out.tz = tz / l; out.lx = out.tz; out.lz = -out.tx; out.k = lerp(T.k[i], T.k[j], k); out.slope = lerp(T.slope[i], T.slope[j], k); out.h = Math.atan2(out.tx, out.tz); return out; };
  T.point = (s, d, out = {}) => { const p = T.at(s, out); p.x += p.lx * d; p.z += p.lz * d; return p; };
  /** Где на трассе точка: рядом с прошлым местом (hint), а без него по всей длине */
  T.locate = (x, z, hint = -1, out = {}) => {
    let best = 1e18, bi = 0; const look = i => { const dx = x - T.x[i], dz = z - T.z[i], q = dx * dx + dz * dz; if (q < best) { best = q; bi = i; } };
    if (hint < 0) for (let i = 0; i < N; i++) look(i); else for (let q = -14; q <= 14; q++) look((hint + q + N) % N);
    const dx = x - T.x[bi], dz = z - T.z[bi], along = dx * T.tx[bi] + dz * T.tz[bi]; out.i = bi; out.s = wrapS(bi * step + along); out.d = dx * T.tz[bi] - dz * T.tx[bi]; return out;
  };
  return T;
}

/** Быстрая линия: срезает углы внутри ширины. margin: сколько оставить до края */
export function racingLine(T, margin = 1.5) {
  const N = T.n, lim = T.half - margin, d = new Float32Array(N), px = i => T.x[i] + T.tz[i] * d[i], pz = i => T.z[i] - T.tx[i] * d[i];
  for (const gap of [32, 16, 8, 4, 2]) for (let q = 0; q < 90; q++) for (let i = 0; i < N; i++) { const a = (i + N - gap) % N, b = (i + gap) % N, mx = (px(a) + px(b)) / 2, mz = (pz(a) + pz(b)) / 2, want = (mx - T.x[i]) * T.tz[i] - (mz - T.z[i]) * T.tx[i]; d[i] = clamp(lerp(d[i], want, .55), -lim, lim); }
  let e = d; for (let q = 0; q < 12; q++) e = e.map((v, i) => (e[(i + N - 1) % N] + v * 2 + e[(i + 1) % N]) / 4);
  const x = new Float32Array(N), z = new Float32Array(N), k = new Float32Array(N); for (let i = 0; i < N; i++) { x[i] = T.x[i] + T.tz[i] * e[i]; z[i] = T.z[i] - T.tx[i] * e[i]; }
  for (let i = 0; i < N; i++) { const a = (i + N - 4) % N, b = (i + 4) % N, h1 = Math.atan2(x[i] - x[a], z[i] - z[a]), h2 = Math.atan2(x[b] - x[i], z[b] - z[i]), h = Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)); k[i] = h / (Math.hypot(x[b] - x[a], z[b] - z[a]) / 2 || 1); }
  return { d: e, k };
}
/** Скорость в каждой точке линии: сколько держат шины в повороте, разгон до неё и торможение после */
export function speedProfile(T, line, { grip, down = 0, power, mass, brake, drag, top, launch = 9 }) {
  const N = T.n, v = new Float32Array(N), g = 9.81; for (let i = 0; i < N; i++) { const k = Math.abs(line.k[i]), room = k - grip * g * down; v[i] = Math.min(top, room > 1e-5 ? Math.sqrt(grip * g / room) : top); }
  for (let r = 0; r < 2; r++) for (let q = 2 * N; q > 0; q--) { const i = q % N, j = (q + 1) % N, lat = v[j] * v[j] * Math.abs(line.k[j]), left = Math.sqrt(Math.max(.12, 1 - (lat / (grip * g * (1 + down * v[j] * v[j]))) ** 2)); v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * (brake * left + g * T.slope[i]) * T.step)); }
  for (let q = 0; q < 2 * N; q++) { const i = q % N, j = (q + 1) % N, a = Math.min(launch, power / mass / Math.max(4, v[i])) - drag * v[i] * v[i] / mass - g * T.slope[i]; v[j] = Math.min(v[j], Math.sqrt(Math.max(9, v[i] * v[i] + 2 * a * T.step))); }
  return v;
}
/** Лес: как земля уходит от края дороги. Плоская обочина, потом канавка */
export const verge = d => -.03 - .1 * smooth((d - 5.6) / 2) - .3 * smooth((d - 9.8) / 1.6) + .16 * smooth((d - 11.8) / 1.6);
