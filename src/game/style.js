// Кураж: очки за риск. Впритирку, по встречке, боком, сбитые конусы, обгоны: всё падает в одну копилку и растит множитель.
// Несколько секунд без риска, и копилка переходит в счёт. Ударился, и она сгорает.
import { clamp, random } from './math.js';
export const HOLD = 3.4, TOP = 10;

/** Задания на заезд: выпадают три */
export const GOALS = {
  near: { need: 10, name: 'Впритирку', flow: true },
  against: { need: 600, name: 'По встречке', unit: ' м', flow: true },
  slide: { need: 350, name: 'Боком', unit: ' м' },
  props: { need: 60, name: 'Сбить', props: true },
  mult: { need: 7, name: 'Множитель' },
  combo: { need: 4000, name: 'Очков за серию' },
  passes: { need: 7, name: 'Обогнать', rivals: true },
  jumps: { need: 4, name: 'Взлететь', only: 'forest' },
};
export function makeStyle(R, tell) {
  const st = { near: 0, against: 0, slide: 0, props: 0, mult: 1, combo: 0, passes: 0, jumps: 0 }, S = { pot: 0, mult: 1, left: 0, sum: 0, best: 0, label: '', stats: st, goals: [], against: { on: false, metres: 0 } }, seen = new Map(), rnd = random(R.seed * 11 + 5);
  let place = R.me.place, air = 0, heap = 0, heapT = 0, off = 0, passT = 0; const flow = R.traffic.list.length > 0;
  const pool = Object.keys(GOALS).filter(k => { const g = GOALS[k]; return (!g.flow || flow) && (!g.props || R.props.list.length) && (!g.rivals || R.list.length > 3) && (!g.only || g.only === R.T.id); });
  while (S.goals.length < 3 && pool.length) { const id = pool.splice(rnd() * pool.length | 0, 1)[0], g = GOALS[id], need = R.laps < 3 && id !== 'mult' && id !== 'combo' ? Math.ceil(g.need * R.laps / 3) : g.need; S.goals.push({ id, need, name: g.name, done: false, now: 0, line: `${g.name}: 0 из ${need}${g.unit || ''}` }); }
  /** act: на сколько поступок растит множитель; fuel: сколько даёт форсажа */
  S.add = (points, label, act = 1, fuel = 0) => { S.pot += points; S.mult = Math.min(TOP, S.mult + act); S.left = HOLD; S.label = label; st.mult = Math.max(st.mult, S.mult); R.me.o.boost = clamp(R.me.o.boost + fuel); };
  const clear = () => { S.pot = 0; S.mult = 1; S.left = 0; S.label = ''; };
  const bank = () => { const got = Math.round(S.pot * S.mult); S.sum += got; st.combo = S.best = Math.max(S.best, got); if (got > 250) tell('bank', { points: got, mult: S.mult }); clear(); };
  const burn = () => { const lost = Math.round(S.pot * S.mult); if (lost > 150) tell('burn', { points: lost }); clear(); S.against.on = false; S.against.metres = 0; off = .8; };
  S.slide = (points, metres) => { st.slide += metres; S.add(points, `Занос ${metres} м`, metres > 45 ? 2 : 1, .08); };
  S.prop = e => { if (!e.points) return; st.props++; heap++; heapT = .8; S.add(e.points, heap > 1 ? `Сбито ${heap}` : e.said || `Сбит ${e.name}`, heap % 6 === 1 ? 1 : 0, .008); };
  S.step = dt => {
    const o = R.me.o, u = Math.hypot(o.vx, o.vz), T = R.traffic; if (R.me.done) { if (S.pot) bank(); return; } if (off > 0) off -= dt; if (passT > 0) passT -= dt; if (heapT > 0 && (heapT -= dt) <= 0) heap = 0; if (o.hit > .12 || o.fall) burn();
    // мимо чужих машин
    for (const c of T.list) {
      const q = c.o, g = T.rel(q.s, o.s); if (Math.abs(g) > 40) { if (seen.size) seen.delete(c); continue; } const was = seen.get(c); seen.set(c, g);
      const fast = (o.vx - q.vx) * Math.sin(o.h) + (o.vz - q.vz) * Math.cos(o.h), side = q.d - o.d, gap = Math.abs(side) - q.spec.half[0] - o.spec.half[0], meet = c.dir < 0 && c.state === 'drive';
      if (meet && g > 8 && g < 38 && gap < .5 && fast > 24 && c.honk <= 0) { c.honk = 4; tell('horn', { o: q, big: c.kind === 'bus' }); }
      if (was === undefined || was <= 0 || g > 0 || fast < 9) continue; tell('pass', { side: Math.sign(side), gap, fast, big: c.kind === 'bus' }); if (gap > 1.25 || gap < -.2 || off > 0 || o.fall || c.state === 'slide') continue;
      const k = 1 - clamp(gap / 1.25); st.near++; S.add(Math.round((70 + 130 * k) * (meet ? 1.7 : 1)), meet ? 'Встречный впритирку' : 'Впритирку', 1, .06 + .08 * k); tell('near', { meet, k, side: Math.sign(side) });
    }
    const A = S.against, on = flow && o.d > 1.1 && o.u > 18 && !R.me.wrong && !o.surface;
    if (on) { const m = u * dt; A.on = true; A.metres += m; st.against += m; if (A.metres > 25) { S.pot += m * .9; S.left = Math.max(S.left, 1.2); S.label = `По встречке ${Math.round(A.metres)} м`; } } else if (A.on) { if (A.metres > 90) S.add(A.metres * .4, `По встречке ${Math.round(A.metres)} м`, 1, .06); A.on = false; A.metres = 0; }
    if (o.air) air += dt; else { if (air > .32 && !o.fall && off <= 0) { st.jumps++; S.add(80 + air * 160, 'Полёт', 1, .05); } air = 0; }
    if (R.me.place < place && R.t > 3 && passT <= 0) { st.passes++; passT = 1; S.add(120, 'Обгон', 1, .05); } place = R.me.place;
    if (S.left > 0 && !R.drift.on && (S.left -= dt) <= 0) bank();
    for (const g of S.goals) { if (g.done) continue; const now = Math.min(g.need, Math.floor(st[g.id])); if (now !== g.now) { g.now = now; g.line = `${g.name}: ${now} из ${g.need}${GOALS[g.id].unit || ''}`; } if (now >= g.need) { g.done = true; S.sum += 1500; tell('goal', { text: g.line }); } }
  };
  return S;
}
