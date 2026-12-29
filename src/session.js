// Один заезд: мир, машины, камера, частицы и гонка вместе. Экран и кнопки живут в ui, здесь их нет.
import * as T3 from 'three';
import { U, world as setWorld } from './render/gpu.js';
import { makeTrack } from './game/track.js';
import { makeRace } from './game/race.js';
import { DT } from './game/physics.js';
import { makeFleet } from './render/fleet.js';
import { makeChase } from './render/chase.js';
import { makeRain, makeGlows, makeCones, makeDots, makeMarks } from './render/particles.js';
import { loadModel, rig } from './render/models.js';
import { makeThings } from './render/things.js';
import { makeFans } from './render/fans.js';
import * as surf from './render/surfaces.js';
import { clamp } from './game/math.js';

const tracks = new Map();
export const trackOf = id => { if (!tracks.has(id)) tracks.set(id, makeTrack(id)); return tracks.get(id); };
const BUILD = { city: () => import('./render/city.js').then(m => m.buildCity), forest: () => import('./render/forest.js').then(m => m.buildForest) };
const PARKED = ['#3b4452', '#8a8d92', '#7a1a16', '#c8c4ba', '#1c2026', '#2e4a5c', '#b98a1c', '#40352c'];
const breathe = () => new Promise(r => setTimeout(r));

/** Мир трассы строится один раз и живёт, пока не выберут другую */
let kept = null;
async function worldOf(stage, id, progress) {
  if (kept?.id === id) return kept;
  if (kept) { kept.free(); kept = null; }
  const T = trackOf(id), scene = stage.scene; setWorld(id === 'city' ? 'CITY' : 'SUN'); progress(.1, 'Прокладываем дорогу'); await breathe();
  const build = await BUILD[id](); progress(.25, id === 'city' ? 'Зажигаем вывески' : 'Сажаем лес'); await breathe();
  const W = await build(T, scene, { stage }), mat = surf.vehicle(), parked = [];
  const dome = new T3.Mesh(new T3.SphereGeometry(900, 40, 24), surf.sky()); dome.frustumCulled = false; dome.renderOrder = 2; dome.layers.enable(1); dome.layers.enable(2); scene.add(dome);
  // машины у тротуара: те же модели, самые простые уровни
  if (W.parked?.length) for (const kind of ['coupe', 'hatch']) {
    const m = await loadModel(kind);
    for (const p of W.parked.filter(q => q.kind === kind)) {
      const r = rig(m, mat, { color: PARKED[p.n], mask: 1 }); r.own.uGlow.value.set(0, 0, 0); r.root.position.set(p.x, .15, p.z); r.root.rotation.y = p.h; r.root.updateMatrixWorld(true);
      r.root.traverse(o => { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; }); W.group.add(r.root); parked.push(r);
    }
  }
  if (id === 'city') W.mirror = { visible: true };
  return kept = { id, T, W, dome, parked, free() { parked.forEach(r => r.free()); mat.dispose(); W.free(); scene.remove(dome); dome.geometry.dispose(); dome.material.dispose(); } };
}
function light(L, shadows) {
  U.uSunD.value.set(...L.sunD).normalize();
  for (const [k, v] of [['uSunC', L.sunC], ['uZen', L.zen], ['uHor', L.hor], ['uGnd', L.gnd], ['uFogC', L.fog]]) U[k].value.set(...v);
  U.uFog.value.set(...L.air); U.uMist.value.set(...(L.mist || [0, 0, 1, 0])); U.uBolt.value.w = 0; U.uWet.value = L.wet; U.uRain.value = L.rain; U.uEnvK.value = 1; U.uReflK.value = 1; U.uShK.value = shadows ? 1 : 0;
}

/** show: гараж. Одна машина на старте, гонка стоит, камера ходит вокруг */
export async function makeSession(stage, { track = 'city', show = false, progress = () => {}, ...opts }) {
  const S = { track, time: 0, left: 0, show, free: false }, { T, W, dome, parked } = await worldOf(stage, track, progress), L = W.look, scene = stage.scene; S.T = T; S.world = W; stage.look = show ? { ...L, ev: L.ev * (L.garage || 1) } : L; light(L, W.shadows); if (show) U.uEnvK.value = L.garageK || 1;
  progress(.6, 'Выкатываем технику'); await breathe();
  const race = S.race = makeRace({ track: T, ...opts, ...(show ? { rivals: 0 } : {}) }), fleet = S.fleet = await makeFleet(scene, race, { hi: stage.q.lod === 0 }), things = S.things = makeThings(scene, race.props), chase = S.chase = makeChase(stage.camera), cull = new T3.Vector3(); let extras = [];
  const dress = q => {
    extras.forEach(e => e.free()); extras = []; S.rain = L.rain ? makeRain(scene, q.rain) : null; if (S.rain) extras.push(S.rain); if (W.glows?.length) extras.push(makeGlows(scene, W.glows)); if (q.cones && W.cones?.length) extras.push(makeCones(scene, W.cones));
    S.dots = makeDots(scene, q.dots); extras.push(S.dots); extras.push(S.fans = makeFans(scene, T, q.fans)); if (!show) extras.push(fleet.marks = makeMarks(scene, q.lod ? 500 : 1400)); if (W.quality) W.quality(q); if (q.lod === 0) loadModel(fleet.me.S.model, true);
  };
  dress(stage.q); stage.onQuality = dress; stage.mine = fleet.me.r.body; stage.was = {}; stage.focus = new T3.Vector3(); stage.fresh = 2; progress(.8, 'Греем двигатель'); await breathe();
  /** Камера кругом: гараж и финиш */
  S.orbit = show ? { a: .7, up: .95, dist: 5.6, look: .62, speed: .1, fov: 40 } : null;
  const orbit = (o, dt) => { const q = S.orbit, C = stage.camera, h = o.h + q.a; q.a += q.speed * dt; C.position.set(o.x + Math.sin(h) * q.dist, o.y + q.up, o.z + Math.cos(h) * q.dist); C.up.set(0, 1, 0); C.fov = q.fov; C.lookAt(o.x, o.y + q.look, o.z); };
  /** dt секунд прошло: досчитать физику и поставить всех по местам */
  S.update = (dt, { back = false } = {}) => {
    S.time += dt; let n = 0; if (!show) { S.left += dt; while (S.left >= DT && n++ < 30) { race.step(); S.left -= DT; } if (n >= 30) S.left = 0; } const o = race.me.o;
    if (!S.free) { if (S.orbit) orbit(o, dt); else chase.update(o, Math.max(dt, 1e-4), { back, boost: o.boosting, count: race.t }); }
    S.dots.update(dt); fleet.update(Math.max(dt, 1e-4), stage.camera, { T, dots: dt > 0 && !show ? S.dots : null, wet: L.wet > .5, night: track === 'city', detail: stage.q.lod === 0 }); things.update(stage.camera); S.fans.update(stage.camera, o); weather(dt, o); stage.focus.set(o.x, o.y + .85, o.z);
    for (const r of parked) { const d = cull.copy(r.root.position).distanceTo(stage.camera.position); r.root.visible = d < 190; if (d < 190) r.level(d < 30 ? 2 : 3); }
    if (S.rain) S.rain.move.set(o.vx, o.vy, o.vz).multiplyScalar(S.free || S.orbit ? 0 : 1); stage.speed = S.orbit ? 0 : clamp((o.u - 22) / 50) + (o.boosting ? .35 : 0); stage.shutter = dt > 0 && !S.orbit ? .55 * Math.min(1, (1 / 60) / dt) : 0; if (W.update) W.update(S.time, stage.camera, o, S.dots, dt); dome.position.copy(stage.camera.position);
  };
  /** Зарница раз в полминуты: небо мягко светлеет, гром приходит позже. И пар из решёток у тротуара */
  let bolt = 0, wait = 14, puff = 0, thunder = 0; const vents = L.bolt ? Array.from({ length: 16 }, (_, i) => { const s = (i + .5) / 16 * T.length, p = T.point(s, (i % 2 ? 1 : -1) * (T.wall - .7)); return Math.abs(p.k) < .01 && !(p.z > 290 && p.z < 398) ? p : null; }).filter(Boolean) : [];
  const weather = (dt, o) => {
    if (!L.bolt || !dt) return; wait -= dt; if (wait < 0) { wait = 24 + Math.random() * 22; bolt = 1; thunder = 1.3 + Math.random() * 1.6; const a = Math.random() * 6.283; U.uBolt.value.set(Math.sin(a), 0, Math.cos(a), 0); } bolt = Math.max(0, bolt - dt * 1.5); const k = U.uBolt.value.w = bolt * bolt * (3 - 2 * bolt) * Math.min(1, (1 - bolt) * 9);
    U.uZen.value.set(...L.zen).addScalar(k * .012); U.uHor.value.set(...L.hor).addScalar(k * .016); if (thunder > 0 && (thunder -= dt) <= 0) race.events.push({ kind: 'thunder' });
    puff += dt * 7; if (puff > 1) { puff = 0; for (const v of vents) { const d = Math.hypot(v.x - o.x, v.z - o.z); if (d < 65 && Math.random() < .8) S.dots.emit(1, v.x + (Math.random() - .5) * .5, .15, v.z + (Math.random() - .5) * .5, .5 + Math.random() * .4, 1.3 + Math.random() * .5, .3, .4, 2.4 + Math.random(), 4.4); } }
  };
  const R = Math.random, spray = (n, kind, x, y, z, vx, vz, wide, up, size, life, grow) => { for (let i = 0; i < n; i++) S.dots.emit(kind, x + (R() - .5) * .6, y + (R() - .3) * .4, z + (R() - .5) * .6, vx + (R() - .5) * wide, up * (.4 + R()), vz + (R() - .5) * wide, size * (.6 + R() * .8), life * (.6 + R() * .7), grow); };
  /** Пыль, щепа и солома от сбитого */
  S.burst = e => { const o = e.by; if (Math.hypot(e.x - stage.camera.position.x, e.z - stage.camera.position.z) > 70) return; const wet = e.what === 'melon' || e.what === 'pumpkin'; if (e.broken && !wet && e.what !== 'mirror') spray(e.what === 'bale' ? 9 : 5, 2, e.x, e.y, e.z, o.vx * .4, o.vz * .4, 4, 1.6, .4, 1, 3.4); if (e.what === 'bale') spray(16, 4, e.x, e.y, e.z, o.vx * .5, o.vz * .5, 7, 3.4, .06, 1.8, 0); if (e.broken && wet) spray(2, 0, e.x, e.y, e.z, o.vx * .4, o.vz * .4, 5, 2.6, .1, .5, 1.4); if (e.broken && e.what === 'mirror') spray(8, 3, e.x, e.y, e.z, o.vx * .4, o.vz * .4, 6, 3, .02, .4, 0); if (e.what === 'barrel' || e.what === 'barrier') spray(6, 0, e.x, e.y, e.z, o.vx * .4, o.vz * .4, 3, 2, .22, .7, 2.6); };
  /** Осколки и искры от столкновения с чужой машиной */
  S.shards = e => { const a = e.o, b = e.by, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2; if (Math.hypot(x - stage.camera.position.x, z - stage.camera.position.z) > 90) return; const n = 6 + e.power * 26 | 0; spray(n, 3, x, a.y + .6, z, b.vx * .5, b.vz * .5, 9, 4.5, .035, .55, 0); spray(4 + e.power * 6 | 0, 1, x, a.y + .5, z, b.vx * .3, b.vz * .3, 3, 1.2, .5, 1.1, 3.6); };
  // первый проход собирает программы видеокарты, чтобы гонка не споткнулась на старте
  S.warm = async () => { S.update(0); const R = stage.R; if (R.compileAsync) await R.compileAsync(scene, stage.camera).catch(() => {}); stage.fresh = 2; stage.render(0, W); progress(1, 'Поехали'); };
  S.close = () => { extras.forEach(e => e.free()); fleet.free(); things.free(); stage.onQuality = null; };
  return S;
}
