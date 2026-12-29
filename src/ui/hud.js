// Приборы в гонке. Числа меняются, только когда меняются; карта рисуется на холсте.
import { el, text, clock, outline } from './dom.js';
import { VERST } from '../game/track.js';
import { placeAt } from '../game/moscow.js';
import { HOLD } from '../game/style.js';
import { clamp } from '../game/math.js';

export function makeHud(root, race, { touch, best = 0, onPause } = {}) {
  const T = race.T, H = { root: el('div.hud') }, big = race.list.length;
  const place = el('b'), of = el('i', {}, `/${big}`), lap = el('b'), time = el('b'), last = el('b'), top = el('b'), rows = el('ol.rows'), left = el('span'), post = el('div.post', {}, el('i')), speed = el('b.speed'), gear = el('b.gear'), rpm = el('i'), boost = el('i'), spot = el('b.spot'), map = el('canvas.map', { width: 260, height: 260 }), call = el('div.call'), note = el('div.note'), wrong = el('div.wrong', {}, 'Не туда'), flash = el('div.edge'), drift = el('div.drift'), deg = el('b'), pts = el('span'); drift.append(deg, pts);
  const brave = el('div.brave'), sum = el('b'), pot = el('b'), mult = el('i'), what = el('span'), left2 = el('i'), goals = el('ul.goals'); brave.append(el('div.sum', {}, el('small', {}, 'Кураж '), sum), el('div.pot', {}, pot, mult), what, el('div.fuse', {}, left2)); const marks = race.style.goals.map(q => { const li = el('li', {}, q.line); goals.append(li); return li; });
  H.root.append(
    el('div.at.tl', {}, el('div.place', {}, place, of), rows, goals),
    el('div.at.tr', {}, el('div.time', {}, el('small', {}, 'Круг '), lap), el('div.now', {}, time), el('div.time', {}, el('small', {}, 'Прошлый '), last), el('div.time', {}, el('small', {}, 'Лучший '), top), brave),
    el('div.at.bl', {}, T.id === 'city' && spot, map),
    el('div.at.bc', {}, post, left),
    el('div.at.br', {}, el('div.dial', {}, speed, el('span', {}, 'км/ч'), gear), el('div.bar.rpm', {}, rpm), el('div.bar.boost', {}, boost), el('small', {}, 'Форсаж')),
    call, note, drift, wrong, flash, el('button.pause', { type: 'button', 'aria-label': 'Пауза', onclick: onPause }, el('i'), el('i')));
  const lines = race.list.map(() => { const n = el('b'), name = el('span'), gap = el('i'), li = el('li', {}, n, name, gap); rows.append(li); return { li, n, name, gap }; });
  root.append(H.root); H.root.classList.toggle('touch', !!touch);

  const g = map.getContext('2d'), S = map.width, pad = 22, { P, at } = outline(T), px = ([x, y]) => [pad + x * (S - 2 * pad), pad + y * (S - 2 * pad)], path = new Path2D(); P.forEach((p, i) => path[i ? 'lineTo' : 'moveTo'](...px(p))); path.closePath();
  const drawMap = () => {
    g.clearRect(0, 0, S, S); g.lineJoin = 'round'; g.strokeStyle = 'rgba(6,7,11,.65)'; g.lineWidth = 15; g.stroke(path); g.strokeStyle = '#f2efe6'; g.lineWidth = 6; g.stroke(path);
    const s = px(at(T.x[0], T.z[0])), a = Math.atan2(-T.tx[0], -T.tz[0]); g.save(); g.translate(...s); g.rotate(-a); g.fillStyle = '#e8174b'; g.fillRect(-10, -2.5, 20, 5); g.restore();
    for (const c of race.traffic.list) { const [x, y] = px(at(c.o.x, c.o.z)); g.fillStyle = 'rgba(6,7,11,.85)'; g.fillRect(x - 3.6, y - 3.6, 7.2, 7.2); g.fillStyle = '#ffb43a'; g.fillRect(x - 2, y - 2, 4, 4); }
    for (const q of [...race.list].sort((x, y) => x.me - y.me)) { const [x, y] = px(at(q.o.x, q.o.z)); g.beginPath(); g.arc(x, y, q.me ? 10 : 6.5, 0, 7); g.fillStyle = q.me ? '#e8174b' : q.color; g.fill(); g.lineWidth = q.me ? 3.5 : 2; g.strokeStyle = q.me ? '#fff' : 'rgba(6,7,11,.8)'; g.stroke(); }
  };
  let n = 0, noteT = 0, callT = 0;
  H.say = (s, kind = '', sec = 2.2) => { text(note, s); note.className = `note on ${kind}`; noteT = sec; };
  H.call = (s, kind = '') => { text(call, s); call.className = 'call'; void call.offsetWidth; call.className = `call on ${kind}`; callT = 1.1; };
  H.update = dt => {
    const me = race.me, o = me.o; n++; if (noteT > 0 && (noteT -= dt) <= 0) note.classList.remove('on'); if (callT > 0 && (callT -= dt) <= 0) call.classList.remove('on');
    text(speed, String(Math.round(Math.abs(o.u) * 3.6))); text(gear, o.u < -.5 ? 'R' : String(o.gear)); rpm.style.transform = `scaleX(${clamp(o.rpm / o.spec.red).toFixed(3)})`; rpm.parentNode.classList.toggle('hot', o.rpm > o.spec.red * .92); boost.style.transform = `scaleX(${o.boost.toFixed(3)})`; boost.parentNode.classList.toggle('on', o.boosting);
    wrong.classList.toggle('on', me.wrong > .7); flash.style.opacity = o.boosting ? .8 : clamp(o.hit * 1.5);
    const D = race.drift, sl = D.on && D.metres > 3; drift.classList.toggle('on', sl); if (sl) { text(deg, `${Math.round(D.angle * 57.3)}°`); text(pts, `${Math.round(D.metres)} м боком`); drift.style.setProperty('--k', clamp(D.angle / .7).toFixed(2)); }
    const Y = race.style, hot = Y.pot > 0; brave.classList.toggle('on', hot); if (hot) { text(pot, String(Math.round(Y.pot))); text(mult, `×${Y.mult}`); text(what, Y.label); left2.style.transform = `scaleX(${clamp(Y.left / HOLD).toFixed(3)})`; brave.style.setProperty('--k', clamp((Y.mult - 1) / 6).toFixed(2)); }
    if (n % 3 === 0) drawMap(); if (n % 5) return; if (T.id === 'city') text(spot, placeAt(o.s / T.length));
    text(sum, Y.sum.toLocaleString('ru-RU')); marks.forEach((li, i) => { text(li, Y.goals[i].line); li.classList.toggle('done', Y.goals[i].done); });
    text(place, String(me.place)); text(lap, `${Math.min(race.laps, me.lap + 1)} из ${race.laps}`); text(time, clock(Math.max(0, (me.done || race.t) - (me.done ? 0 : me.from)), 1)); text(last, me.last ? clock(me.last) : '–'); text(top, me.best || best ? clock(Math.min(me.best || 1e9, best || 1e9)) : '–');
    const all = race.total, gone = clamp(me.p / all), rest = Math.max(0, all - me.p) / VERST; post.firstChild.style.clipPath = `inset(0 ${((1 - gone) * 100).toFixed(2)}% 0 0)`; text(left, rest < .02 ? 'Финиш' : `Осталось ${rest.toFixed(1).replace('.', ',')} версты`);
    const L = race.order, i0 = Math.max(0, Math.min(me.place - 3, L.length - 5)); lines.forEach((q, i) => { const e = L[i + i0], on = !!e && i < 5; q.li.hidden = !on; if (!on) return; text(q.n, String(e.place)); text(q.name, e.name); const d = e.p - me.p; text(q.gap, e.me ? '' : e.done ? 'финиш' : `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(0)} м`); q.li.classList.toggle('me', e.me); });
  };
  H.hide = v => H.root.classList.toggle('off', v); H.free = () => H.root.remove(); race.rank(); H.update(0); drawMap(); return H;
}
/** Кнопки для пальцев. Руль слева, тормоз, ручник и форсаж справа, газ держится сам */
export function makePads(root, touch) {
  const pad = (key, label, cls) => { const b = el(`button.pad.${cls}`, { type: 'button', 'aria-label': label }, el('span', {}, label)), set = v => e => { e.preventDefault(); touch[key] = v; b.classList.toggle('on', !!v); if (v) b.setPointerCapture?.(e.pointerId); }; b.addEventListener('pointerdown', set(1)); for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(e, set(0)); b.addEventListener('contextmenu', e => e.preventDefault()); return b; };
  const box = el('div.pads', {}, pad('left', 'Влево', 'l1'), pad('right', 'Вправо', 'l2'), pad('boost', 'Форсаж', 'r1'), pad('hand', 'Ручник', 'r2'), pad('brake', 'Тормоз', 'r3')); root.append(box); return { show(v) { box.classList.toggle('on', v); if (!v) for (const k of ['left', 'right', 'brake', 'hand', 'boost']) touch[k] = 0; }, free() { box.remove(); } };
}
