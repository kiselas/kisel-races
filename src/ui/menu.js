// Гараж, пауза, итоги, настройки. Кнопки настоящие: по ним ходят и мышь, и Tab, и геймпад.
import { FLOW } from '../game/traffic.js';
import { el, clock, outline } from './dom.js';
import { VEHICLES, COLORS } from '../game/vehicles.js';
import { TRACKS, LAPS } from '../game/track.js';
import { LEVELS } from '../game/race.js';
import { QUALITY } from '../render/stage.js';
import { settings, best, save } from '../store.js';
import { trackOf } from '../session.js';

// сайт, где лежит игра, может назвать адрес своего раздела игр: <meta name="games-home" content="/games">
const home = document.querySelector('meta[name=games-home]')?.content;
const STATS = ['Скорость', 'Повороты', 'Тормоза'], ids = Object.keys(VEHICLES);
const COLOR_NAMES = { '#8c0f16': 'вишнёвый', '#c2151b': 'красный', '#d8a013': 'янтарный', '#1c3f8f': 'синий', '#e6e4de': 'белый', '#1f4a3a': 'тёмно-зелёный', '#d4531a': 'рыжий', '#23262d': 'графитовый', '#6b2a86': 'сливовый' };
export const colorOf = id => settings.colors[id] || VEHICLES[id].color;
const mapOf = id => { const { P } = outline(trackOf(id), 10); return `<svg viewBox="-4 -4 108 108" aria-hidden="true"><path d="M${P.map(p => p.map(v => (v * 100).toFixed(1)).join(' ')).join('L')}Z"/></svg>`; };
const logo = () => el('div.logo', {}, el('h1', {}, 'Семь вёрст'), el('div.stripe'), el('p', {}, 'Три круга. Ровно семь вёрст, 7,47 км'));

/** on: { pick(), go(), sound(name) } */
export function garage(root, on) {
  const name = el('h2'), about = el('p'), kind = el('small'), stats = el('div.stats'), swatches = el('div.swatches', { role: 'group', 'aria-label': 'Цвет' }), rec = el('p.rec'), box = el('div.screen.garage');
  const show = () => {
    const S = VEHICLES[settings.vehicle], b = best[`${settings.track}/${settings.vehicle}`]; name.textContent = S.name; about.textContent = S.about; kind.textContent = S.kind === 'bike' ? 'Мотоцикл' : 'Машина';
    stats.replaceChildren(...STATS.map((t, i) => el('div', {}, el('span', {}, t), el('i', { style: `--k:${S.stats[i]}` })))); rec.textContent = b ? `Ваш рекорд: круг ${clock(b.lap)}, заезд ${clock(b.race)}` : 'Рекорда здесь ещё нет';
    const now = colorOf(settings.vehicle); swatches.replaceChildren(...[...new Set([S.color, ...COLORS])].slice(0, 8).map(c => el('button', { type: 'button', style: `--c:${c}`, 'aria-label': COLOR_NAMES[c] || 'цвет', 'aria-pressed': String(c === now), onclick: () => { settings.colors[settings.vehicle] = c; save(); on.sound('tick'); show(); on.pick('color'); } })));
    box.querySelectorAll('[data-set]').forEach(e => e.setAttribute('aria-pressed', String(settings[e.dataset.set] === e.dataset.v)));
  };
  const turn = d => { settings.vehicle = ids[(ids.indexOf(settings.vehicle) + d + ids.length) % ids.length]; save(); on.sound('tick'); show(); on.pick('vehicle'); };
  const choose = (set, v) => () => { if (settings[set] === v) return; settings[set] = v; save(); on.sound('tick'); show(); on.pick(set); };
  const tracks = Object.entries(TRACKS).map(([id, T]) => { const b = el('button.track', { type: 'button', 'data-set': 'track', 'data-v': id, onclick: choose('track', id) }); b.innerHTML = mapOf(id); b.append(el('span', {}, el('b', {}, T.name), el('small', {}, T.about))); return b; });
  box.append(logo(),
    el('section.ride', {}, kind, el('div.name', {}, el('button.arrow', { type: 'button', 'aria-label': 'Предыдущая', onclick: () => turn(-1) }, '‹'), name, el('button.arrow', { type: 'button', 'aria-label': 'Следующая', onclick: () => turn(1) }, '›')), about, stats, swatches, rec),
    el('section.plan', {}, el('div.tracks', {}, tracks), el('div.levels', { role: 'group', 'aria-label': 'Соперники' }, el('small', {}, 'Соперники'), Object.entries(LEVELS).map(([id, L]) => el('button', { type: 'button', 'data-set': 'level', 'data-v': id, onclick: choose('level', id) }, L.name)))),
    el('div.start', {}, el('button.go', { type: 'button', onclick: () => on.go() }, 'На старт')), el('nav.top', {}, home && el('a.quiet', { href: home }, 'Игротека'), el('button.quiet', { type: 'button', onclick: () => on.settings() }, 'Настройки')));
  root.append(box); show(); return { box, turn, show, busy(v) { box.classList.toggle('busy', v); }, free() { box.remove(); } };
}

export function options(root, { onQuality, onVolume, onClose, touch }) {
  const range = (key, label) => { const i = el('input', { type: 'range', min: 0, max: 1, step: .05, value: settings[key], 'aria-label': label, oninput: () => { settings[key] = +i.value; save(); onVolume(); } }); return el('label.row', {}, el('span', {}, label), i); };
  const list = [['auto', 'Сама'], ...Object.entries(QUALITY).map(([k, q]) => [k, q.name])], pics = el('div.choice', { role: 'group', 'aria-label': 'Картинка' }, list.map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(settings.quality === k), onclick: e => { settings.quality = k; save(); pics.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); onQuality(); } }, t)));
  const flows = el('div.choice', { role: 'group', 'aria-label': 'Поток машин' }, Object.entries(FLOW).map(([k, q]) => el('button', { type: 'button', 'aria-pressed': String(settings.flow === k), title: 'Со следующей гонки', onclick: e => { settings.flow = k; save(); flows.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, q.name)));
  const keys = [['↑ ↓ ← →  или  W A S D', 'газ, тормоз, руль'], ['Пробел', 'ручник'], ['Shift', 'форсаж'], ['C', 'камера'], ['B', 'взгляд назад'], ['R', 'вернуться на дорогу'], ['Esc', 'пауза'], ['M', 'звук']];
  const box = el('div.screen.sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Настройки' }, el('div.card', {}, el('h2', {}, 'Настройки'), el('div.row', {}, el('span', {}, 'Картинка'), pics), el('div.row', {}, el('span', {}, 'Поток'), flows), range('sound', 'Звуки'), range('music', 'Музыка'), touch ? el('p', {}, 'Газ держится сам. Слева руль, справа тормоз, ручник и форсаж.') : el('dl.keys', {}, keys.flatMap(([k, t]) => [el('dt', {}, k), el('dd', {}, t)])), el('p.dim', {}, 'Геймпад: стик, курки, A форсаж, X ручник, Y камера.'), el('button.go', { type: 'button', onclick: onClose }, 'Готово')));
  root.append(box); return { box, free() { box.remove(); } };
}

export function pause(root, { onGo, onAgain, onGarage, onSettings }) {
  const box = el('div.screen.sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Пауза' }, el('div.card.small', {}, el('h2', {}, 'Пауза'), el('button.go', { type: 'button', onclick: onGo }, 'Дальше'), el('button.quiet', { type: 'button', onclick: onAgain }, 'Заново'), el('button.quiet', { type: 'button', onclick: onSettings }, 'Настройки'), el('button.quiet', { type: 'button', onclick: onGarage }, 'В гараж')));
  root.append(box); return { box, free() { box.remove(); } };
}

const TITLES = ['Первое место', 'Второе место', 'Третье место'];
export function results(root, race, rec, { onAgain, onGarage }) {
  const me = race.me, table = el('table'), Y = race.style, brave = el('div.tally', {}, el('p', {}, `Кураж ${Y.sum.toLocaleString('ru-RU')}`, rec.style ? el('em', {}, 'Рекорд') : null), el('ul.goals', {}, Y.goals.map(q => el(q.done ? 'li.done' : 'li', {}, q.line)))), box = el('div.screen.finish', {}, el('div.board', {}, el('small', {}, TRACKS[race.T.id].name), el('h2', {}, TITLES[me.place - 1] || `${me.place}-е место`), el('p', {}, `${race.laps === LAPS ? 'Семь вёрст' : 'Заезд'} за ${clock(me.done)}. Лучший круг ${clock(me.best)}`, rec.race || rec.lap ? el('em', {}, rec.race ? 'Рекорд заезда' : 'Рекорд круга') : null), brave, table, el('div.start', {}, el('button.quiet', { type: 'button', onclick: onGarage }, 'В гараж'), el('button.go', { type: 'button', onclick: onAgain }, 'Ещё раз'))));
  const show = () => { const first = race.order[0].done; table.replaceChildren(...race.order.map(q => el(q.me ? 'tr.me' : 'tr', {}, el('td', {}, String(q.place)), el('td', {}, el('i', { style: `--c:${q.color}` }), q.name), el('td', {}, VEHICLES[q.id].name), el('td', {}, q.done ? q.done === first ? clock(q.done) : `+${(q.done - first).toFixed(2).replace('.', ',')}` : 'едет'), el('td', {}, q.best ? clock(q.best) : '–')))); };
  root.append(box); show(); return { box, show, free() { box.remove(); } };
}
