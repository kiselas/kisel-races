/** el('div.card', { onclick }, 'текст', ребёнок...) */
export function el(sel, props = {}, ...kids) {
  const [tag, ...cls] = sel.split('.'), e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
}
/** Меняет текст, только если он другой: иначе браузер перекладывает страницу каждый кадр */
export const text = (e, s) => { if (e.shown !== s) { e.shown = s; e.textContent = s; } };
/** 74.312 -> 1:14,31 */
export const clock = (t, digits = 2) => { if (!(t > 0) && t !== 0) return '–'; const u = 10 ** digits, n = Math.floor(t * u), m = Math.floor(n / u / 60), s = Math.floor(n / u) % 60; return `${m}:${String(s).padStart(2, '0')}${digits ? ',' + String(n % u).padStart(digits, '0') : ''}`; };
export const plural = (n, one, few, many) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; };
/** Контур трассы для карты: точки в квадрате 0..1 */
export function outline(T, every = 6) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < T.n; i++) { a = Math.min(a, T.x[i]); b = Math.max(b, T.x[i]); c = Math.min(c, T.z[i]); d = Math.max(d, T.z[i]); } const k = 1 / Math.max(b - a, d - c), ox = (1 - (b - a) * k) / 2, oz = (1 - (d - c) * k) / 2, at = (x, z) => [1 - (ox + (x - a) * k), 1 - (oz + (z - c) * k)], P = []; for (let i = 0; i < T.n; i += every) P.push(at(T.x[i], T.z[i])); return { P, at }; }
