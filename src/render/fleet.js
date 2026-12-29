// Все машины и мотоциклы гонки в кадре: поза из физики, подробность по расстоянию, фары, стоп-сигналы, брызги из-под колёс.
import * as T3 from 'three';
import { U, HEADS, CARS } from './gpu.js';
import { rig, loadModel } from './models.js';
import { makeCrowd } from './crowd.js';
import { makeHalos } from './particles.js';
import * as surf from './surfaces.js';
import { VEHICLES } from '../game/vehicles.js';
import { clamp, lerp, angle, ease } from '../game/math.js';

/** Номер на заднем крае: рисуем свой, выдуманный */
function plateTexture(text) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#e9e7df'; x.fillRect(0, 0, 256, 64); x.strokeStyle = '#17181c'; x.lineWidth = 5; x.strokeRect(5, 5, 246, 54); x.fillStyle = '#17181c'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 50px "Sofia Sans Extra Condensed Variable",Arial,sans-serif'; x.fillText(text, 128, 35, 230); const t = new T3.CanvasTexture(c); t.anisotropy = 8; return t; }

export async function makeFleet(scene, race, { hi = true } = {}) {
  const mat = surf.vehicle(), ids = [...new Set(race.list.map(q => q.id))]; await Promise.all(ids.map(id => loadModel(VEHICLES[id].model, hi && id === race.me.id)));
  const F = { list: [], root: new T3.Group(), mat }; scene.add(F.root); const plates = [];
  for (const q of race.list) {
    const S = VEHICLES[q.id], m = await loadModel(S.model), r = rig(m, mat, { color: q.color, mask: q.me ? 0 : .35, paint2: q.me ? '#dcdad4' : ['#dcdad4', '#1d1f24', '#c9a227', '#a81810'][q.place % 4] }); F.root.add(r.root); r.root.rotation.order = 'YXZ';
    if (m.plate && q.me) { const t = plateTexture('К 007 ВЁ'), p = new T3.Mesh(new T3.PlaneGeometry(m.plate.size[0] * .96, m.plate.size[1] * .94), surf.plate(t)); p.position.set(m.plate.at[0], m.plate.at[1], m.plate.at[2] - .012); p.rotation.y = Math.PI; if (S.kind === 'bike') { p.rotation.order = 'YXZ'; p.rotation.x = -.3; } p.layers.enable(1); r.body.add(p); plates.push(t); }
    F.list.push({ q, S, r, prev: {}, bob: 0, bobV: 0, lean: 0, spray: 0, brake: 0, look: 0, tuck: 0, head: m.lights.filter(l => l.kind === 'head') });
  }
  const crowd = F.crowd = await makeCrowd(F.root, race, mat), halos = makeHalos(scene, 220), V = new T3.Vector3(), hd = new T3.Vector3();
  const shine = (o, eye, night, brake, bike) => { const x = eye.x - o.x, z = eye.z - o.z, d = Math.hypot(x, z); if (d < 7 || d > 420) return; const near = clamp((d - 7) / 16); const sn = Math.sin(o.h), cs = Math.cos(o.h), f = (x * sn + z * cs) / d, [w, l] = o.spec.half, y = o.y + (o.spec.model === 'bus' ? .7 : o.spec.model === 'van' ? .84 : .66), sides = bike ? [0] : [-1, 1]; if (f > .15) { const k = (night ? .85 : .2) * f * f * near; for (const s of sides) halos.put(o.x + cs * s * w * .68 + sn * l, y, o.z - sn * s * w * .68 + cs * l, .62 + .5 * f, k, k * .9, k * .72); } else if (f < -.1 && night) { const k = (.16 + brake * .7) * -f * near; for (const s of sides) halos.put(o.x + cs * s * w * .74 - sn * l, y + .12, o.z - sn * s * w * .74 - cs * l, .42 + brake * .3, k, k * .05, k * .03); } };
  /** k: доля шага физики, на которую кадр ушёл вперёд */
  F.update = (dt, camera, { lamps = 1, detail = 1, night = true, dots, T, wet }) => {
    crowd.update(camera); halos.begin(); const order = [], all = crowd.active.length ? [...F.list, ...crowd.active] : F.list, tick = U.uT.value * 1.45 % 1 < .5 ? 1 : 0;
    for (const e of all) {
      const o = e.q.o, r = e.r, bike = e.S.kind === 'bike', dist = V.set(o.x, o.y, o.z).distanceTo(camera.position), slope = o.air ? clamp(-o.vy * .02, -.12, .2) : T.slope[o.i] * Math.cos(angle(o.h - Math.atan2(T.tx[o.i], T.tz[o.i])));
      r.root.visible = e.q.me || dist > 2.7; // чужая машина не проезжает сквозь глаз
      r.level(e.q.me ? (detail && r.model.hi ? 0 : 1) : dist < 26 ? 1 : dist < 75 ? 2 : 3); e.bobV += (-e.bob * 190 - e.bobV * 13 - o.land * 26 + (Math.random() - .5) * Math.min(1, Math.abs(o.u) / 40) * (o.surface ? 9 : 1.6)) * dt; e.bob = clamp(e.bob + e.bobV * dt, -.07, .05); e.slope = ease(e.slope ?? slope, slope, 9, dt);
      r.root.position.set(o.x, o.y, o.z); if (o.fall > 0) { e.lean = o.lean; r.root.position.y += .12; } else e.lean = ease(e.lean, o.lean, 26, dt); const wh = Math.max(0, o.wheelie), st = Math.min(0, o.wheelie), lift = wh + st; if (lift) { const z0 = lift > 0 ? r.back : r.front; r.root.position.x += Math.sin(o.h) * z0 * (1 - Math.cos(lift)); r.root.position.y += Math.abs(Math.sin(lift) * z0); r.root.position.z += Math.cos(o.h) * z0 * (1 - Math.cos(lift)); }
      r.root.rotation.set(-Math.atan(e.slope) - lift + (bike ? 0 : 0), o.h, bike ? -e.lean : 0); r.body.rotation.set(o.pitch * (bike ? .6 : 1), 0, bike ? 0 : -o.lean - (o.tilt || 0));
      if (o.dentsN !== e.dentsN) { e.dentsN = o.dentsN; (o.dents || []).forEach((q, i) => r.dents[i].set(...q)); } if (e.civil) { const b = e.blink === 2 ? [tick, tick] : [e.blink > 0 ? tick : 0, e.blink < 0 ? tick : 0]; r.own.uBlink.value.set(...b); r.own.uCabin.value = e.name === 'bus' && night ? 1.5 : 0; } r.body.position.y = e.bob;
      for (const w of r.wheels) { w.o.rotation.x = (w.front ? o.turn : o.turnR || 0) % 6.28318; if (w.front) w.hold.rotation.y = o.delta * (bike ? .8 : 1); }
      const speed = clamp(o.u / 45), into = clamp(o.lean / .8, -1, 1); if (bike) { e.look = ease(e.look, o.fall ? 0 : into, 6, dt); e.tuck = ease(e.tuck, o.brake > .1 ? -.6 : speed * o.throttle, 4, dt); r.pose.set(e.look * .17, e.tuck, e.look * .42, 1); }
      e.brake = ease(e.brake, o.brake > .05 || o.hand ? 1 : 0, 22, dt); r.own.uGlow.value.set(night ? 1 : .22, (night ? .5 : .12) + e.brake * 3.4, 0); r.own.uFlash.value = o.safe > 0 ? .12 * (.5 + .5 * Math.sin(U.uT.value * 26)) : 0; order.push({ e, dist: e.q.me ? -1 : dist, o });
      if (dots && dist < 55) wake(e, o, dt, dots, wet, T);
    }
    for (const e of F.list) if (!e.q.me) shine(e.q.o, camera.position, night, e.brake, e.S.kind === 'bike'); for (const c of race.traffic.list) shine(c.o, camera.position, night, c.o.brake ? 1 : 0, false); halos.end();
    order.sort((a, b) => a.dist - b.dist); let h = 0;
    for (let i = 0; i < CARS; i++) { const c = U.uCar.value[i], c2 = U.uCar2.value[i], q = order[i]; if (!q) { c.set(1e5, 1e5, 0, 1); c2.set(0, 0, 0, 0); continue; } const o = q.o, [w, l] = o.spec.half; c.set(o.x, o.z, Math.sin(o.h), Math.cos(o.h)); c2.set(w, l, (night ? .5 : .03) + q.e.brake * (night ? 3.2 : .5), o.y); if (o.air) c2.x *= .7; }
    for (const { e, o, dist } of order) { if (h >= HEADS || !night || dist > 90) break; const P = U.uHeadP.value[h], D = U.uHeadD.value[h], z = o.spec.half[1] + .05; P.set(o.x + Math.sin(o.h) * z, o.y + (o.spec.kind === 'bike' ? .86 : .66), o.z + Math.cos(o.h) * z, o.fall ? 0 : 330 * lamps * (o.spec.kind === 'bike' ? .8 : 1)); hd.set(Math.sin(o.h), -.045 + (o.wheelie || 0), Math.cos(o.h)).normalize(); D.set(hd.x, hd.y, hd.z, 0); h++; } for (; h < HEADS; h++) U.uHeadP.value[h].w = 0;
  };
  function wake(e, o, dt, dots, wet, T) {
    const v = Math.abs(o.u), sn = Math.sin(o.h), cs = Math.cos(o.h), bike = e.S.kind === 'bike', out = (d, f) => [o.x + cs * d + sn * f, o.z - sn * d + cs * f], R = Math.random; if (o.air) return;
    e.spray += dt * (wet ? clamp((v - 6) / 34) * (e.q.me ? 70 : 26) : 0); while (e.spray > 1) { e.spray--; const s = bike ? 0 : R() > .5 ? .78 : -.78, [x, z] = out(s + (R() - .5) * .2, e.r.back - .3); dots.emit(0, x, o.y + .14, z, o.vx * .42 + (R() - .5) * 2, 1.1 + R() * 1.7, o.vz * .42 + (R() - .5) * 2, .2 + R() * .22, .5 + R() * .45, 2.8); }
    const skid = o.skid || 0; e.smoke = (e.smoke || 0) + dt * skid * (e.q.me ? 54 : 28) * (wet ? .5 : 1); while (e.smoke > 1) { e.smoke--; const s = bike ? 0 : R() > .5 ? .78 : -.78, [x, z] = out(s, e.r.back); dots.emit(o.surface ? 2 : wet ? 0 : 1, x, o.y + .16, z, o.vx * .2 + (R() - .5), .6 + R() * .6, o.vz * .2 + (R() - .5), wet ? .36 : .5, (wet ? .8 : 1.5) + R() * 1.1, wet ? 3.4 : 5.4); /* на мокром при сильном срыве из-под шин ещё и пар */if (wet && !o.surface && skid > .4 && R() < .6) dots.emit(1, x, o.y + .2, z, o.vx * .16 + (R() - .5), .8 + R() * .7, o.vz * .16 + (R() - .5), .42, 1.1 + R() * 1.1, 5); }
    if (o.boosting) { e.fire = (e.fire || 0) + dt * 80; while (e.fire > 1) { e.fire--; const [x, z] = out(bike ? .16 : R() > .5 ? .5 : -.5, -e.S.half[1] - .05); dots.emit(5, x, o.y + (bike ? .42 : .3), z, o.vx * .93 - sn * 2, .1, o.vz * .93 - cs * 2, bike ? .11 : .16, .09 + R() * .07, -.5); } }
    if (e.civil && e.c.state !== 'drive' && o.dents?.some(q => q[3] > .1)) { e.steam = (e.steam || 0) + dt * 9; while (e.steam > 1) { e.steam--; const [x, z] = out((R() - .5) * .8, e.S.half[1] * .72); dots.emit(1, x, o.y + .95, z, (R() - .5) * .5, 1.5 + R(), (R() - .5) * .5, .32, 1.6 + R() * 1.2, 4.5); } }
    if (e.q.me || !wet) { const on = skid > .16 && !o.surface; for (const s of bike ? [0] : [-1, 1]) { const [x, z] = out(s * .74, e.r.back); F.marks?.draw(`${e.q.name}${s}`, on, x, o.y, z, bike ? .1 : .13, clamp(skid * 1.3), o.h); } }
    if (!wet) { e.dust = (e.dust || 0) + dt * clamp((v - 5) / 25) * (o.surface ? 46 : 3); while (e.dust > 1) { e.dust--; const s = bike ? 0 : R() > .5 ? .8 : -.8, [x, z] = out(s, e.r.back); dots.emit(2, x, o.y + .12, z, o.vx * .25 + (R() - .5), .7 + R(), o.vz * .25 + (R() - .5), .28, .9 + R() * .8, 4); } if (v > 14 && R() < dt * 16) { const [x, z] = out((R() - .5) * 2.6, e.r.back - .4); dots.emit(4, x, o.y + .06, z, o.vx * .35 + (R() - .5) * 3, 1.4 + R() * 2.4, o.vz * .35 + (R() - .5) * 3, .05 + R() * .035, 1.6 + R() * 1.6, 0); } }
    if (o.scrape > .12 && R() < dt * 90 * o.scrape) { const side = Math.sign(o.d), i = o.i, f = o.fall ? 0 : side * e.S.half[0], x = o.x + T.tz[i] * f, z = o.z - T.tx[i] * f; for (let k = 0; k < 3; k++) dots.emit(3, x + sn * (R() - .5) * 2, o.y + (o.fall ? .05 : .3 + R() * .3), z + cs * (R() - .5) * 2, o.vx * .7 + (R() - .5) * 4, 1 + R() * 3, o.vz * .7 + (R() - .5) * 4, .03, .3 + R() * .4, 0); }
  }
  F.me = F.list.find(e => e.q.me); F.free = () => { crowd.free(); halos.free(); scene.remove(F.root); F.list.forEach(e => e.r.free()); mat.dispose(); plates.forEach(t => t.dispose()); }; return F;
}
