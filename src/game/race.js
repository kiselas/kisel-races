// Гонка: решётка, отсчёт, круги, места, финиш. Тоже без графики.
import { makeState, drive, collide, reset, DT } from './physics.js';
import { makeDriver, think } from './driver.js';
import { VEHICLES, COLORS } from './vehicles.js';
import { LAPS } from './track.js';
import { makeTraffic } from './traffic.js';
import { makeProps, layout } from './props.js';
import { makeStyle } from './style.js';
import { dent } from './damage.js';
import { clamp, random, angle } from './math.js';

export const LEVELS = { easy: { name: 'Прогулка', skill: [.8, .88] }, normal: { name: 'Гонка', skill: [.88, .96] }, hard: { name: 'Без жалости', skill: [.95, 1.01] } };
const NAMES = ['Аня Т.', 'Глеб', 'Рита К.', 'Тимур', 'Женя', 'Марк Л.', 'Соня', 'Ильдар', 'Вера', 'Костя'];
const COUNT = 3.6;

export function makeRace({ track: T, vehicle = 'coupe', color, rivals = 7, laps = LAPS, level = 'normal', seed = 7, auto = false, flow = 'off', props = false }) {
  const rnd = random(seed), kinds = Object.keys(VEHICLES), deck = [...kinds, ...kinds].map(id => [rnd(), id]).sort((a, b) => a[0] - b[0]).map(q => q[1]), /* каждой модели поровну */ names = NAMES.slice().sort(() => rnd() - .5), list = [], [lo, hi] = LEVELS[level].skill, total = rivals + 1, place = Math.min(rivals, 5), free = COLORS.filter(c => c !== (color || VEHICLES[vehicle].color));
  for (let i = 0; i < total; i++) {
    const me = i === place, id = me ? vehicle : deck[i % deck.length], S = VEHICLES[id], s = -9 - i * 7.5, o = makeState(S, T, s, (i % 2 ? 1 : -1) * T.half * .42);
    list.push({ id, me, name: me ? 'Вы' : names[i % names.length], color: me ? color || S.color : free[i % free.length], o, p: s, lap: 0, best: 0, last: 0, from: 0, times: [], done: 0, place: i + 1, wrong: 0, stuck: 0, driver: me && !auto ? null : makeDriver(T, S, { skill: me ? 1 : hi - (hi - lo) * (i / total) - rnd() * .02, seed: i * 13 + seed }) });
  }
  const R = { T, list, me: list[place], laps, total: laps * T.length, state: 'count', t: -COUNT, steps: 0, events: [], input: { steer: 0, throttle: 0, brake: 0, hand: 0, boost: false }, seed };
  // счёт за занос: метры боком, умноженные на угол. Удар или падение сжигают всё, короткая перекладка не рвёт цепочку
  const D = R.drift = { on: false, metres: 0, points: 0, angle: 0, top: 0, rest: 0, sum: 0, best: 0 };
  const drifting = (q, dt) => { const o = q.o, a = Math.abs(o.slip), side = a > .21 && o.u > 8 && !o.fall && !o.air && !o.surface; if (o.hit > .12 || o.fall || o.scrape > .3) { if (D.on && D.points > 40) tell('spoiled'); D.on = false; D.metres = D.points = D.top = 0; return; } if (side) { D.on = true; D.rest = .55; const m = Math.hypot(o.vx, o.vz) * dt; D.metres += m; D.points += m * a * 5.73; D.angle = a; D.top = Math.max(D.top, a); } else if (D.on && (D.rest -= dt) <= 0) { D.on = false; if (D.points > 40) { D.sum += D.points; D.best = Math.max(D.best, D.points); R.style.slide(D.points, Math.round(D.metres)); tell('drift', { points: Math.round(D.points), metres: Math.round(D.metres), angle: Math.round(D.top * 57.3) }); } D.metres = D.points = D.top = 0; } };
  const plan = props ? layout(T) : { list: [], closed: [] }; R.traffic = makeTraffic(T, { flow, seed, closed: plan.closed }); R.props = makeProps(T, plan, seed);
  const tell = (kind, more) => R.events.push({ kind, ...more });

  const bang = (A, B, v) => { dent(A, (B.x - A.x) / 4, (B.z - A.z) / 4, v * .6); dent(B, (A.x - B.x) / 4, (A.z - B.z) / 4, v * .6); }, seen = [], sight = (o, states) => { R.traffic.near(o.s, 12, 190, seen); for (const q of states) seen.push(q); return seen; };
  R.step = () => {
    const dt = DT, was = R.t; R.t = ++R.steps * dt - COUNT; if (was < 0) { const b = Math.floor(R.t); if (R.t >= 0) { R.state = 'race'; tell('go'); } else if (b !== Math.floor(was)) tell('count', { n: -b }); }
    const states = R.states ||= list.map(q => q.o), flows = R.traffic.list.length > 0; if (flows) R.traffic.step(states, R.me.o);
    for (const q of list) {
      const o = q.o; o.hit = 0; if (o.safe > 0) o.safe -= dt; let I = q.driver ? think(q.driver, o, flows ? sight(o, states) : states, q.p - R.me.p, R.t, dt) : R.input;
      if (R.t < 0) { I = { steer: 0, throttle: 0, brake: 0, hand: 0 }; o.rpm += (o.spec.idle + (q.me ? R.input.throttle : .5 + .4 * Math.sin(R.t * 5 + q.p)) * (o.spec.red - o.spec.idle) * .7 - o.rpm) * .06; q.p = -(T.length - o.s); continue; }
      if (q.done && !q.driver) { q.driver = makeDriver(T, o.spec, { skill: .72 }); } if (q.done && q.driver) q.driver.skill = Math.min(q.driver.skill, .72);
      // чужой хвост: в мешке за ним легче
      let draft = 0; for (const e of states) { if (e === o) continue; const dx = e.x - o.x, dz = e.z - o.z, f = dx * Math.sin(o.h) + dz * Math.cos(o.h), l = Math.abs(dx * Math.cos(o.h) - dz * Math.sin(o.h)); if (f > 3 && f < 26 && l < 1.7) draft = Math.max(draft, (1 - f / 30) * clamp(o.u / 30)); } o.draft += (draft - o.draft) * .03;
      const s0 = o.s, falling = o.fall > 0; drive(o, I, T, dt); if (!falling && o.fall > 0) tell('crash', { q }); if (o.land > .35 && !q.landed) tell('land', { q, power: o.land }); q.landed = o.land > .35;
      let ds = o.s - s0; if (ds > T.length / 2) ds -= T.length; if (ds < -T.length / 2) ds += T.length; q.p += ds;
      const lap = Math.floor(q.p / T.length); if (lap > q.lap && q.p > 0 && !q.done) { const time = R.t - q.from; q.lap = lap; q.last = time; q.times.push(time); q.best = q.best ? Math.min(q.best, time) : time; q.from = R.t; if (lap >= laps) { q.done = R.t; tell('finish', { q }); if (q.me) R.state = 'done'; } else tell('lap', { q, time }); }
      const i = o.i, way = Math.cos(angle(o.h - Math.atan2(T.tx[i], T.tz[i]))); q.wrong = way < -.3 && o.u > 3 ? q.wrong + dt : 0; if (q.driver) { q.stuck = Math.abs(o.u) < 2 && !o.fall || way < 0 ? q.stuck + dt : 0; if (q.stuck > 2.5) { reset(o, T); q.stuck = 0; } }
    }
    if (R.t >= 0) for (let i = 0; i < states.length; i++) for (let j = 0; j < i; j++) collide(states[i], states[j], bang);
    if (R.props.list.length) { R.props.step(flows ? [...states, ...R.traffic.states] : states, R.me.o); for (const e of R.props.take()) { if (e.by === R.me.o) R.style.prop(e); tell('prop', { ...e, kind: 'prop', mine: e.by === R.me.o }); } } if (flows) for (const e of R.traffic.take()) { tell('smash', { ...e, kind: 'smash', mine: e.by === R.me.o }); if (R.props.list.length && e.power > .3) { const o = e.o, at = { x: (o.x + e.by.x) / 2, y: o.y + .5, z: (o.z + e.by.z) / 2, i: o.i }; if (e.power > .5 && !o.bare) { o.bare = true; R.props.spill('bumper', 1, at, e.by.vx, e.by.vz); } R.props.spill('hub', e.power > .6 ? 2 : 1, at, e.by.vx, e.by.vz); R.props.spill('pane', 3 + e.power * 5 | 0, at, e.by.vx, e.by.vz); } }
    if (R.t >= 0) { drifting(R.me, dt); R.style.step(dt); }
    for (const q of list) if (q.o.hit > .08) tell('hit', { q, power: q.o.hit });
    if (R.steps % 12 === 0) R.rank();
  };
  R.rank = () => { const L = R.order = list.slice().sort((a, b) => a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.p - a.p); L.forEach((q, i) => { q.place = i + 1; }); return L; };
  R.reset = () => { if (R.state === 'race') reset(R.me.o, T); };
  R.take = () => { const e = R.events; R.events = []; return e; };
  R.rank(); R.style = makeStyle(R, tell); return R;
}
