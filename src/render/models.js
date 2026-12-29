// Модели, запечённые tools/bake.mjs: распаковка и подбор подробности по расстоянию.
import * as T3 from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { variant } from './gpu.js';

const base = import.meta.env?.BASE_URL || './', kept = new Map();
const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`Не загрузился файл ${url}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };

function unpack(L, data, span) {
  if (!L) return null; const g = new T3.BufferGeometry(), read = (key, size, C, norm = true) => { const out = new Uint8Array(L.v * size); MeshoptDecoder.decodeVertexBuffer(out, L.v, size, data.subarray(L[key][0], L[key][0] + L[key][1])); return new T3.BufferAttribute(new C(out.buffer), 4, norm); };
  g.setAttribute('position', read('p', 8, Int16Array)); g.setAttribute('normal', read('n', 4, Int8Array)); g.setAttribute('color', read('c', 4, Uint8Array)); g.setAttribute('look', read('m', 4, Uint8Array));
  const s = L.wide ? 4 : 2, I = new Uint8Array(L.i * s); MeshoptDecoder.decodeIndexBuffer(I, L.i, s, data.subarray(L.x[0], L.x[0] + L.x[1])); g.setIndex(new T3.BufferAttribute(L.wide ? new Uint32Array(I.buffer) : new Uint16Array(I.buffer), 1)); g.boundingSphere = new T3.Sphere(new T3.Vector3(), Math.max(3.2, span * 1.15)); return g;
}
/** Обычные уровни приходят сразу, самый подробный по просьбе (hi) */
export async function loadModel(name, hi = false) {
  let M = kept.get(name); if (!M) kept.set(name, M = (async () => { await MeshoptDecoder.ready; const file = await get(`${base}models/${name}.bin`), n = new DataView(file.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(file.subarray(4, 4 + n))), data = file.subarray(4 + n); for (const q of head.groups) q.geo = q.lods.map((L, i) => i ? unpack(L, data, head.span) : null); return head; })());
  const m = await M; if (hi && !m.hi) m.hi = (async () => { const data = await get(`${base}models/${name}.hi.bin`); for (const q of m.groups) q.geo[0] = unpack(q.lods[0], data, m.span); })(); if (hi) await m.hi; return m;
}

const lin = c => { const q = new T3.Color(c); return new T3.Vector3(q.r, q.g, q.b); };
/** Живая машина или мотоцикл: корень, колёса, поза. mat: материал vehicle */
export function rig(model, mat, { color, paint2 = '#dcdad4', mask = .4 } = {}) {
  const own = { uSpan: { value: model.span }, uPaint: { value: lin(color) }, uPaint2: { value: lin(paint2) }, uGlow: { value: new T3.Vector3(1, .4, 0) }, uPose: { value: new T3.Vector4() }, uFlash: { value: 0 }, uMask: { value: mask }, uSuit: { value: new T3.Vector3(...(model.suit || [0, 0, 0])) }, uBlink: { value: new T3.Vector2() }, uCabin: { value: 0 } }, dents = Array.from({ length: 4 }, () => new T3.Vector4(0, 0, 0, 0)), m = variant(mat, own), mb = variant(mat, { ...own, uDent: { value: dents } }), mr = variant(mat, { ...own, uPose: { value: new T3.Vector4(0, 0, 0, 1) } }), root = new T3.Group(), body = new T3.Group(), parts = []; root.add(body);
  for (const g of model.groups) { const spin = g.name.startsWith('wheel'), hold = new T3.Group(); hold.position.set(...g.at); const o = new T3.Mesh(g.geo[1], g.name === 'rider' ? mr : spin ? m : mb); o.frustumCulled = true; hold.add(o); (spin ? root : body).add(hold); parts.push({ g, o, hold, spin, front: g.name[5] === 'F' }); }
  const R = { root, body, dents, parts, model, own, pose: mr.uniforms.uPose.value, lod: 1, wheels: parts.filter(p => p.spin), front: Math.max(...model.groups.filter(g => g.r).map(g => g.at[2])), back: Math.min(...model.groups.filter(g => g.r).map(g => g.at[2])),
    level(n) { if (n === R.lod) return; R.lod = n; for (const p of parts) { let k = n; while (k < 3 && !p.g.geo[k]) k++; p.o.geometry = p.g.geo[k] || p.g.geo[1]; p.o.visible = !!p.g.geo[k]; } },
    paint(c) { own.uPaint.value.copy(lin(c)); }, free() { m.dispose(); mb.dispose(); mr.dispose(); } };
  root.traverse(o => { if (o.isMesh) { o.layers.enable(1); o.layers.enable(4); } }); return R;
}
