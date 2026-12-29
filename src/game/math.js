export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = k => { k = clamp(k); return k * k * (3 - 2 * k); };
export const wrap = (v, m) => ((v % m) + m) % m;
export const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
/** Приближается к цели одинаково при любой частоте кадров */
export const ease = (v, to, rate, dt) => to + (v - to) * Math.exp(-rate * dt);
export const step = (v, to, by) => v < to ? Math.min(to, v + by) : Math.max(to, v - by);
/** Случайные числа с зерном: одна и та же гонка на любой машине */
export function random(seed = 1) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const hash = (i, j = 0) => { let n = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
