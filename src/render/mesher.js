// Собирает тысячи мелких тел в несколько сеток: одна сетка на участок трассы, один вызов отрисовки.
import * as T3 from 'three';

const hex = new Map(), rgb = c => { if (Array.isArray(c)) return c; let q = hex.get(c); if (!q) hex.set(c, q = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))); return q; };
/** Простое тело: цвет, шероховатость, металл и собственный свет в каждой вершине */
export class Mesher {
  constructor() { this.P = []; this.N = []; this.C = []; this.M = []; this.I = []; this.n = 0; }
  look(color, { rough = .7, metal = 0, glow = 0, wet = 1 } = {}) { this.c = rgb(color); this.m = [rough * 255, metal * 255, glow * 255 / 40, wet * 255]; return this; }
  v(x, y, z, a, b, c) { this.P.push(x, y, z); this.N.push(a * 127, b * 127, c * 127, 0); this.C.push(this.c[0], this.c[1], this.c[2], 255); this.M.push(...this.m); return this.n++; }
  /** Четыре угла против часовой стрелки, если смотреть снаружи */
  quad(a, b, c, d) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1, k = [a, b, c, d].map(p => this.v(...p, n[0] / l, n[1] / l, n[2] / l)); this.I.push(k[0], k[1], k[2], k[0], k[2], k[3]); return this; }
  tri(a, b, c) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; this.I.push(...[a, b, c].map(p => this.v(...p, n[0] / l, n[1] / l, n[2] / l))); return this; }
  /** Тело вращения: profile [[радиус, высота], ...] снизу вверх. flat: грани вместо гладкого, color(ряд, доля): своя краска у каждой клетки, swell(ряд, доля): выпуклость */
  lathe(x, y, z, profile, n, { turn = 0, flat = false, color, swell } = {}) {
    const R = profile.length, pos = (i, j) => { const f = turn + j / n * 6.283185, r = profile[i][0] * (swell ? swell(i, j % n) : 1); return [x + Math.cos(f) * r, y + profile[i][1], z + Math.sin(f) * r]; };
    if (flat && !color) { for (let i = 1; i < R; i++) for (let j = 0; j < n; j++) this.quad(pos(i - 1, j + 1), pos(i - 1, j), pos(i, j), pos(i, j + 1)); return this; }
    const nor = (i, j) => { const a = profile[Math.max(0, i - 1)], b = profile[Math.min(R - 1, i + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1, f = turn + j / n * 6.283185; return [Math.cos(f) * dy / l, -dr / l, Math.sin(f) * dy / l]; };
    if (color) { for (let i = 1; i < R; i++) for (let j = 0; j < n; j++) { this.c = rgb(color(i - 1, j)); const k = [[i - 1, j + 1], [i - 1, j], [i, j], [i, j + 1]].map(q => this.v(...pos(...q), ...nor(...q))); this.I.push(k[0], k[1], k[2], k[0], k[2], k[3]); } return this; }
    const rows = profile.map((_, i) => Array.from({ length: n + 1 }, (_, j) => this.v(...pos(i, j), ...nor(i, j)))); for (let i = 1; i < R; i++) for (let j = 0; j < n; j++) { const [a, b, c, d] = [rows[i - 1][j + 1], rows[i - 1][j], rows[i][j], rows[i][j + 1]]; this.I.push(a, b, c, a, c, d); } return this;
  }
  /** Ящик: середина, угол вокруг вертикали, размеры (вдоль своей x, вверх, вдоль своей z). skip: какие стороны не нужны (bottom) */
  box(x, y, z, turn, w, h, d, bottom = false) {
    const c = Math.cos(turn), s = Math.sin(turn), p = (i, j, k) => { const a = i * w / 2, b = k * d / 2; return [x + a * c + b * s, y + j * h / 2, z - a * s + b * c]; };
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)).quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1)).quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1)).quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1)).quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)); if (bottom) this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)); return this;
  }
  /** Труба через точки */
  tube(pts, r, n = 8) {
    const R = i => Array.isArray(r) ? r[i] : r, rows = []; let u = null; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t) || 1, T = t.map(v => v / l); if (!u) u = Math.abs(T[1]) < .9 ? [0, 1, 0] : [1, 0, 0]; const d = u[0] * T[0] + u[1] * T[1] + u[2] * T[2]; u = u.map((v, k) => v - T[k] * d); const q = Math.hypot(...u) || 1; u = u.map(v => v / q); const w = [T[1] * u[2] - T[2] * u[1], T[2] * u[0] - T[0] * u[2], T[0] * u[1] - T[1] * u[0]], row = []; for (let j = 0; j <= n; j++) { const f = j / n * 6.28318, e = [0, 1, 2].map(k => u[k] * Math.cos(f) + w[k] * Math.sin(f)); row.push(this.v(p[0] + e[0] * R(i), p[1] + e[1] * R(i), p[2] + e[2] * R(i), ...e)); } rows.push(row); });
    for (let i = 1; i < rows.length; i++) for (let j = 0; j < n; j++) { const a = rows[i - 1][j], b = rows[i][j]; this.I.push(a, a + 1, b, b, a + 1, b + 1); } return this;
  }
  geometry() {
    if (!this.n) return null; const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(new Float32Array(this.P), 3)); g.setAttribute('normal', new T3.BufferAttribute(new Int8Array(this.N.map(Math.round)), 4, true)); g.setAttribute('color', new T3.BufferAttribute(new Uint8Array(this.C), 4, true)); g.setAttribute('look', new T3.BufferAttribute(new Uint8Array(this.M.map(v => Math.min(255, Math.round(v)))), 4, true)); g.setIndex(this.n > 65535 ? new T3.BufferAttribute(new Uint32Array(this.I), 1) : new T3.BufferAttribute(new Uint16Array(this.I), 1)); g.computeBoundingSphere(); return g;
  }
}
/** Сетка с любыми своими числами: { имя: сколько на вершину } */
export class Sheet {
  constructor(more) { this.P = []; this.N = []; this.I = []; this.more = more; this.A = {}; for (const k of Object.keys(more)) this.A[k] = []; this.n = 0; }
  v(p, n, q) { this.P.push(...p); this.N.push(...n); for (const k of Object.keys(this.more)) this.A[k].push(...q[k]); return this.n++; }
  quad(P, n, Q) { const k = P.map((p, i) => this.v(p, n, Q[i])); this.I.push(k[0], k[1], k[2], k[0], k[2], k[3]); }
  geometry() { if (!this.n) return null; const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(new Float32Array(this.P), 3)); g.setAttribute('normal', new T3.BufferAttribute(new Float32Array(this.N), 3)); for (const [k, s] of Object.entries(this.more)) g.setAttribute(k, new T3.BufferAttribute(new Float32Array(this.A[k]), s)); g.setIndex(this.n > 65535 ? new T3.BufferAttribute(new Uint32Array(this.I), 1) : new T3.BufferAttribute(new Uint16Array(this.I), 1)); g.computeBoundingSphere(); return g; }
}
