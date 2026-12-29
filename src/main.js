// Игра целиком: гараж -> отсчёт -> гонка -> итоги. Здесь только порядок действий, остальное в своих файлах.
import '@fontsource-variable/sofia-sans-extra-condensed/wght.css';
import '@fontsource-variable/sofia-sans-extra-condensed/wght-italic.css';
import './ui/style.css';
import { Stage, guess } from './render/stage.js';
import { makeSession } from './session.js';
import { makeInput } from './input.js';
import { makeHud, makePads } from './ui/hud.js';
import { garage, options, pause, results, colorOf } from './ui/menu.js';
import { el, clock } from './ui/dom.js';
import { makeSound } from './audio/sound.js';
import { settings, best, record, save, keyOf } from './store.js';
import { LAPS } from './game/track.js';
import { makeDriver } from './game/driver.js';
import { VIEWS } from './render/chase.js';

const q = new URLSearchParams(location.search), ui = document.getElementById('ui'), canvas = document.getElementById('view'), touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches || q.has('touch');
const way = el('i'), what = el('p', { role: 'status' }, 'Загружаем'), cover = el('div.load', {}, el('h1', {}, 'Семь вёрст'), el('div.way', {}, way), what); ui.append(cover);
const progress = (k, s) => { way.style.setProperty('--k', k); if (s) what.textContent = s; };
const fail = e => { console.error(e); cover.classList.remove('off'); progress(0, /HDR|WebGL/i.test(e.message) ? 'Браузер не дал игре видеокарту. Включите аппаратное ускорение или откройте игру в другом браузере.' : `Игра не запустилась: ${e.message}`); };

async function start() {
  const stage = window.stage = new Stage(canvas); progress(.05, 'Загружаем');
  await Promise.all([document.fonts.load('800 80px "Sofia Sans Extra Condensed Variable"', 'КИНО'), document.fonts.load('italic 900 80px "Sofia Sans Extra Condensed Variable"', 'КИНО')]).catch(() => {});
  if (q.has('lab')) { stage.setQuality(q.get('q') || 'high'); window.makeSession = makeSession; window.ready = true; cover.remove(); return; }

  const forced = q.get('q'), auto = () => !forced && settings.quality === 'auto', G = window.game = { driver: { makeDriver }, state: 'load', S: null, paused: false, stage, get race() { return G.S?.race; } };
  stage.setQuality(forced || (auto() ? settings.measured || guess(stage.gpu) : settings.quality));
  const sound = G.sound = makeSound(() => settings), input = makeInput((name, e) => press(name, e), () => G.state === 'race' && !G.paused), pads = makePads(ui, input.touch); if (touch) input.touch.on = true;
  let menu = null, sheet = null, hud = null, board = null, busy = false, again = false;
  const closeSheet = () => { sheet?.free(); sheet = null; };

  /** Любая смена сцены идёт по одной: пока строится одна, вторая просьба ждёт и выполняется последней */
  const swap = async (opts, long) => {
    if (busy) { again = true; return false; } busy = true; G.ready = false; const cutTo = long || G.S?.track !== opts.track; if (cutTo) { progress(.05, 'Загружаем'); cover.classList.remove('off'); await new Promise(r => setTimeout(r, 60)); }
    try { if (G.S) { G.S.close(); G.S = null; } const S = await makeSession(stage, { ...opts, progress }); await S.warm(); G.S = S; G.ready = true; cover.classList.add('off'); return true; } catch (e) { fail(e); return false; } finally { busy = false; }
  };
  const showroom = async long => { do { again = false; await swap({ track: settings.track, vehicle: settings.vehicle, color: colorOf(settings.vehicle), show: true }, long); long = false; } while (again); frameRide(); };
  /** Техника стоит справа от списка, а на стоячем экране над ним */
  const frameRide = () => { const w = innerWidth, h = innerHeight, C = stage.camera; if (G.state !== 'garage' || !G.S?.orbit) { C.clearViewOffset(); return; } const tall = h > w; G.S.orbit.dist = (G.S.race.me.o.spec.kind === 'bike' ? 4 : 6.4) * (tall ? 1.7 : 1); C.setViewOffset(w, h, tall ? 0 : -w * .17, tall ? h * .19 : h * .06, w, h); };

  const toGarage = async () => {
    closeSheet(); hud?.free(); board?.free(); hud = board = null; pads.show(false); sound.quiet(); if (sound.on) sound.song('garage'); G.paused = false; G.state = 'garage'; menu ||= garage(ui, { pick(k) { if (k === 'color' && G.S) G.S.fleet.me.r.paint(colorOf(settings.vehicle)); else if (k !== 'level') showroom(); }, go: toRace, settings: openSettings, sound: n => { sound.song('garage'); sound.play(n); } });
    await showroom(!G.S); if (auto() && !settings.measured) measure();
  };
  const toRace = async () => {
    if (busy) return; sound.wake(); sound.play('tick'); closeSheet(); board?.free(); hud?.free(); menu?.free(); menu = board = hud = null; G.state = 'load'; G.paused = false; stage.camera.clearViewOffset();
    if (!await swap({ track: settings.track, vehicle: settings.vehicle, color: colorOf(settings.vehicle), level: settings.level, seed: q.has('seed') ? +q.get('seed') : Math.random() * 1e6 | 0, laps: +q.get('laps') || undefined, rivals: q.has('rivals') ? +q.get('rivals') : undefined, auto: q.has('auto'), flow: q.get('flow') || settings.flow, props: !q.has('bare') }, true)) return;
    const b = best[keyOf(settings.track, settings.vehicle)]; hud = makeHud(ui, G.race, { touch, best: b?.lap, onPause: () => press('pause') }); G.S.chase.view = settings.view; G.state = 'race'; G.over = 0; pads.show(touch); input.clear(); sound.race(G.race, { rain: G.S.world.look.rain, track: settings.track }); past = 0; slow = 0; stage.times.length = 0;
  };
  const setPause = v => { if (G.state !== 'race' || G.paused === v) return; G.paused = v; sound.hold(v); closeSheet(); pads.show(touch && !v); if (v) { sheet = pause(ui, { onGo: () => setPause(false), onAgain: () => { sound.hold(false); toRace(); }, onGarage: () => { sound.hold(false); toGarage(); }, onSettings: openSettings }); sheet.box.querySelector('button').focus(); } else { input.clear(); past = 0; } };
  const openSettings = () => { const back = sheet; if (back) back.box.hidden = true; const box = options(ui, { touch, onVolume: () => { sound.wake(); sound.level(); if (G.paused) sound.hold(true); }, onQuality: () => { stage.setQuality(auto() ? settings.measured || guess(stage.gpu) : settings.quality); G.still = true; }, onClose: () => { box.free(); G.options = null; if (back) { back.box.hidden = false; back.box.querySelector('button').focus(); } } }); G.options = box; box.box.querySelector('button').focus(); };
  const finish = () => { const r = G.race, me = r.me, rec = r.laps === LAPS ? record(settings.track, settings.vehicle, me.best, me.done, r.style.sum) : {}; G.state = 'done'; pads.show(false); hud.hide(true); r.rank(); board = results(ui, r, rec, { onAgain: toRace, onGarage: toGarage }); board.box.querySelector('.go').focus(); G.S.orbit = { a: 2.6, up: 1.5, dist: 6.4, look: .6, speed: .16, fov: 46 }; stage.camera.setViewOffset(innerWidth, innerHeight, innerHeight > innerWidth ? 0 : -innerWidth * .19, 0, innerWidth, innerHeight); };

  function press(name, e) {
    if (name === 'blur') { if (G.state === 'race' && !q.has('auto')) setPause(true); return; }
    if (name === 'mute') { hud?.say(sound.toggle() ? 'Звук выключен' : 'Звук включён'); return; }
    if (G.options) { if (name === 'pause') G.options.box.querySelector('.go').click(); return; }
    if (G.state === 'garage' && menu && !e) { if (name === 'prev') menu.turn(-1); else if (name === 'next') menu.turn(1); else if (name === 'ok' || name === 'pause') toRace(); return; }
    if (G.state === 'done' && !e) { if (name === 'ok') toRace(); return; }
    if (G.state !== 'race') return; if (name === 'pause') setPause(!G.paused); else if (G.paused) { if (name === 'ok' && !e) setPause(false); } else if (name === 'view') { const C = G.S.chase; C.view = settings.view = (C.view + 1) % VIEWS.length; save(); hud.say(VIEWS[C.view].name, '', 1); } else if (name === 'reset') G.race.reset();
  }
  const told = r => {
    for (const e of r.take()) {
      const mine = e.q?.me; if (e.kind === 'count' && e.n > 0) { hud.call(String(e.n)); sound.play('count'); } else if (e.kind === 'go') { hud.call('Ходу!', 'go'); sound.play('go'); } else if (e.kind === 'lap' && mine) { const top = e.time <= Math.min(e.q.best, best[keyOf(settings.track, settings.vehicle)]?.lap || 1e9), lastLap = e.q.lap === r.laps - 1; hud.say(`${lastLap ? 'Последний круг' : `Круг ${e.q.lap + 1}`}. Прошли за ${clock(e.time)}${top && e.q.lap > 1 ? ', лучший' : ''}`, top && e.q.lap > 1 ? 'best' : '', 3); sound.play(top && e.q.lap > 1 ? 'best' : 'lap'); } else if (e.kind === 'drift') { if (e.points > 200) hud.say(`Занос ${e.metres} м, угол ${e.angle}°: +${e.points}`, e.points > 400 ? 'best' : '', 2); } else if (e.kind === 'finish' && mine) { hud.call('Финиш', 'go'); sound.play('finish'); G.over = 2.4; } else if (e.kind === 'finish' && board) { r.rank(); board.show(); } else if (e.kind === 'hit' && mine) { sound.play('hit', e.power); input.rumble(e.power); } else if (e.kind === 'crash' && mine) { sound.play('crash'); input.rumble(1, 400); hud.say('Упали. Сейчас поднимемся'); } else if (e.kind === 'pass') { if (e.gap < 4) sound.near(Math.min(1, (1 - e.gap / 5) * e.fast / 45), -e.side * .8, e.big); } else if (e.kind === 'near') { input.rumble(.25 + .3 * e.k, 90); } else if (e.kind === 'horn') { const c = stage.camera.matrixWorld.elements, dx = e.o.x - stage.camera.position.x, dz = e.o.z - stage.camera.position.z, l = Math.hypot(dx, dz) || 1; sound.horn((dx * c[0] + dz * c[2]) / l, e.big); } else if (e.kind === 'prop') { G.S.burst(e); if (e.mine) { sound.knock(e.what, e.power, e.broken); input.rumble(.15 + .3 * e.power, 60); } } else if (e.kind === 'smash') { G.S.shards(e); if (e.mine) { sound.play('smash', e.power); input.rumble(.5 + e.power * .5, 260); } } else if (e.kind === 'bank') { hud.say(`+${e.points.toLocaleString('ru-RU')}`, e.points > 2000 ? 'best' : '', 1.6); sound.play('bank'); } else if (e.kind === 'thunder') sound.play('thunder'); else if (e.kind === 'burn') { hud.say(`Сгорело ${e.points.toLocaleString('ru-RU')}`, 'lost', 1.8); sound.play('burn'); } else if (e.kind === 'goal') { hud.say(`Задание выполнено. ${e.text}`, 'best', 3); sound.play('goal'); } else if (e.kind === 'land' && mine) { sound.play('land', e.power); input.rumble(e.power * .6, 120); }
    }
  };

  /** Сколько на самом деле успевает видеокарта: рисуем и ждём, пока она закончит. Пробуем подняться на уровень */
  const measure = () => { const S = G.S, order = ['low', 'medium', 'high', 'ultra'], one = () => { const L = []; for (let i = 0; i < 6; i++) { const t = performance.now(); S.update(1 / 60); stage.render(S.time, S.world); stage.gl.readPixels(0, 0, 1, 1, stage.gl.RGBA, stage.gl.UNSIGNED_BYTE, new Uint8Array(4)); if (i > 1) L.push(performance.now() - t); } return L.sort((a, b) => a - b)[1]; }; let i = order.indexOf(stage.level), ms = one(); while (i < 3 && ms < 9) { stage.setQuality(order[++i]); ms = one(); } while (i > 0 && ms > 13) { stage.setQuality(order[--i]); ms = one(); } settings.measured = stage.level; settings.ms = +ms.toFixed(1); save(); frameRide(); };

  let past = 0, slow = 0; addEventListener('resize', () => { stage.resize(); frameRide(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) press('blur'); past = 0; });
  const loop = now => {
    requestAnimationFrame(loop); const ms = past ? now - past : 16.7; past = now; const S = G.S; if (!S || !G.ready || busy) return; const I = input.read(), dt = Math.min(.1, ms / 1000);
    if (G.paused) { if (G.still || stage.fresh) { G.still = false; S.update(0); stage.render(S.time, S.world); } return; }
    if (G.state === 'race') { Object.assign(S.race.input, I); if (G.over > 0 && (G.over -= dt) <= 0) finish(); } S.update(dt, { back: G.state === 'race' && I.back }); told(S.race); if (G.state === 'race') hud.update(dt); sound.update(stage.camera, S.fans.near); stage.render(S.time, S.world); G.frames = (G.frames || 0) + 1;
    // разрешение держит частоту; если и на полу медленно, снижаем уровень
    if (G.state === 'race' && ms < 200) { const r = stage.pace(ms); if (r) { G.mid = r.mid; slow = r.floor && r.mid > 23 ? slow + 1 : 0; const order = ['low', 'medium', 'high', 'ultra'], i = order.indexOf(stage.level); if (auto() && slow > 2 && i > 0) { slow = 0; stage.setQuality(settings.measured = order[i - 1]); save(); hud.say('Упростили картинку ради скорости'); past = 0; } } }
  };
  requestAnimationFrame(loop); for (const k of ['track', 'vehicle', 'level']) if (q.get(k)) settings[k] = q.get(k); if (q.has('go')) await toRace(); else await toGarage(); G.up = true;
}
start().catch(fail);
