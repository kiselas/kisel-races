// Поток в кадре. Машин на круге десятки, а кузовов немного: ближайшие к камере берут их по очереди, дальние видны огнями.
import * as T3 from 'three';
import { rig, loadModel } from './models.js';
import { Mesher } from './mesher.js';
import * as surf from './surfaces.js';

const POOL = { sedan: 7, hatch: 4, van: 4, bus: 2 }, REACH = 230;
function lampTexture() { const c = document.createElement('canvas'); c.width = 256; c.height = 72; const x = c.getContext('2d'); x.fillStyle = '#ffc12e'; x.fillRect(0, 0, 256, 72); x.fillStyle = '#17181c'; for (let i = 0; i < 16; i++) x.fillRect(i * 16, i % 2 ? 0 : 8, 16, 8); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 54px "Sofia Sans Extra Condensed Variable",Arial,sans-serif'; x.fillText('ТАКСИ', 128, 45); const t = new T3.CanvasTexture(c); t.anisotropy = 8; return t; }

export async function makeCrowd(root, race, mat) {
  const X = { active: [], slots: [] }, list = race.traffic.list; if (!list.length) return { ...X, update() {}, free() {} };
  const models = [...new Set(list.map(c => c.o.spec.model))]; await Promise.all(models.map(m => loadModel(m))); const trash = [];
  // шашечка на крыше такси: светится сама
  const lamp = new Mesher().look('#ffb52a', { rough: .4, glow: 1.6 }).box(0, .07, 0, 0, .5, .15, .17).geometry(), lampM = surf.prop(), tex = lampTexture(), face = new T3.PlaneGeometry(.48, .135), faceM = surf.plate(tex); trash.push(lamp, lampM, tex, face, faceM);
  for (const name of models) { const m = await loadModel(name), n = Math.min(POOL[name], list.filter(c => c.o.spec.model === name).length); for (let i = 0; i < n; i++) {
    const r = rig(m, mat, { color: '#888888', mask: .35 }); r.root.rotation.order = 'YXZ'; r.root.visible = false; root.add(r.root); const s = { name, c: null, r, q: { me: false, name: '', o: null, place: 0 }, S: null, bob: 0, bobV: 0, lean: 0, spray: 0, brake: 0, look: 0, tuck: 0, civil: true };
    if (name === 'sedan') { s.sign = new T3.Group(); s.sign.position.set(0, 1.45, -.22); s.sign.add(new T3.Mesh(lamp, lampM)); for (const e of [1, -1]) { const f = new T3.Mesh(face, faceM); f.position.set(0, .07, e * .087); f.rotation.y = e > 0 ? 0 : Math.PI; s.sign.add(f); } s.sign.traverse(o => o.layers.enable(1)); r.body.add(s.sign); }
    X.slots.push(s);
  } }
  const dir = new T3.Vector3(), take = new Map(models.map(m => [m, []]));
  X.update = camera => {
    camera.getWorldDirection(dir); const p = camera.position; for (const L of take.values()) L.length = 0;
    for (const c of list) { const x = c.o.x - p.x, z = c.o.z - p.z, d = c.far = Math.hypot(x, z); if (d < REACH && (d < 16 || x * dir.x + z * dir.z > -4)) take.get(c.o.spec.model).push(c); }
    X.active.length = 0;
    for (const [name, L] of take) {
      const S = X.slots.filter(s => s.name === name); L.sort((a, b) => a.far - b.far); if (L.length > S.length) L.length = S.length; for (const s of S) if (s.c && !L.includes(s.c)) { s.c.slot = null; s.c = null; s.r.root.visible = false; }
      for (const c of L) { let s = c.slot; if (!s || s.c !== c) { s = S.find(e => !e.c); if (!s) continue; s.c = c; c.slot = s; s.q.o = c.o; s.q.name = `т${c.id}`; s.S = c.o.spec; s.slope = undefined; s.r.paint(c.color); if (s.sign) s.sign.visible = c.kind === 'taxi'; } s.blink = c.state === 'drive' ? c.blink : 2; X.active.push(s); }
    }
  };
  X.free = () => { X.slots.forEach(s => s.r.free()); trash.forEach(t => t.dispose()); list.forEach(c => { c.slot = null; }); }; return X;
}
