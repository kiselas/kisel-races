// Запекает модели: чертёж -> тело -> четыре уровня подробности -> сжатый файл public/models/<имя>.bin
//   node tools/bake.mjs [имя ...]      без имён все; каждая модель в своём процессе
//
// Вершина, 20 байт: место int16x3 и вес позы int16 | нормаль int8x3 и край int8 | цвет и затенение uint8x4 | шероховатость, металл, лак, вид uint8x4
// Вид: 0 просто, 1 фара, 2 стоп-сигнал, 3 дневной свет, 4 краска кузова (цвет меняет игра), 5 стекло, 6 вторая краска (шлем, накладки), 7 костюм и 8 шлем (рисунок кладёт шейдер)
import { createRequire } from 'node:module';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { serialize, deserialize } from 'node:v8';
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';
import { MeshoptEncoder as E } from 'meshoptimizer/encoder';

const need = createRequire(import.meta.url), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MODELS = {
  coupe: { kind: 'car', from: 'coupe' },
  hatch: { kind: 'car', from: 'car' },
  sportbike: { kind: 'bike', from: './drawings/sportbike.mjs' },
  classic: { kind: 'bike', from: './drawings/classic.mjs' },
  // поток: игрок на них не ездит, самый подробный уровень им не нужен
  sedan: { kind: 'car', from: './drawings/sedan.mjs', civil: true },
  van: { kind: 'car', from: './drawings/van.mjs', civil: true },
  bus: { kind: 'car', from: './drawings/bus.mjs', civil: true },
};
/** Сколько треугольников в каждом уровне: рядом, в кадре, вдали, на горизонте и для теней */
const BUDGET = { car: [120000, 30000, 7500, 1800], bike: [130000, 34000, 8500, 2200], civil: [17000, 16000, 4800, 1300] };
const LOOK = { // шероховатость, металл, лак
  paint: [.32, 0, 1], enamel: [.25, 0, 1], plastic: [.48, 0, 0], alloy: [.34, .85, 0], steel: [.32, 1, 0], chrome: [.12, 1, 0], glass: [.05, 0, 1], lens: [.12, 0, 1], lamp: [.3, 0, 0],
  rubber: [.85, 0, 0], leather: [.5, 0, 0], fabric: [.95, 0, 0], metal: [.45, .3, 0], gap: [1, 0, 0], print: [.5, 0, 0],
};
const COLOR = { glass: '#07090c', rubber: '#0f0f10', gap: '#030303', steel: '#9a9ea4', alloy: '#9a9da2', chrome: '#d5d8dc' };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Построенное тело лежит в кеше: другой набор уровней не ждёт новой постройки */
function built(Blueprint, spec) {
  const dir = path.join(root, 'node_modules/.cache/bake'), key = createHash('sha256').update(JSON.stringify(spec)).update(fs.readFileSync(need.resolve('./vendor/blueprint.cjs'))).digest('hex').slice(0, 20), file = path.join(dir, key);
  if (fs.existsSync(file)) return deserialize(fs.readFileSync(file));
  const { problems, lights, box, items } = Blueprint.build(spec, { quality: .8 }), B = { problems, lights, box, items: items.map(({ s, ...it }) => ({ ...it, m: { P: Float32Array.from(it.m.P), N: Float32Array.from(it.m.N), iv: it.m.iv, index: Uint32Array.from(it.m.index) } })) };
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, serialize(B)); return B;
}

async function bake(name) {
  const Blueprint = need('./vendor/blueprint.cjs'), kept = need('./vendor/drawings.cjs'), M = MODELS[name], spec = kept[M.from] || (await import(M.from)).default, t0 = Date.now();
  const B = built(Blueprint, spec), bad = B.problems.filter(p => p.level === 'error'); if (bad.length) throw new Error(`${name}: ${bad.map(p => p.message).join('; ')}`);
  await S.ready; await E.ready; const own = B.items[0].color, joints = spec.joints || [];
  // руки и ноги гонщика стоят на месте, тело двигается: вес 0 у кистей и стоп, 1 у груди и головы
  const weight = p => { if (!joints.length) return 1; let d = 9; for (const [x, y, z] of joints) d = Math.min(d, Math.hypot(Math.abs(p[0]) - x, p[1] - y, p[2] - z)); const k = clamp((d - .06) / .5, 0, 1); return k * k * (3 - 2 * k); };
  const groups = new Map(), lights = B.lights.map(l => ({ kind: l.light, at: l.at.map(v => +v.toFixed(4)) })); let plate = null;
  for (const it of B.items) {
    if (it.text) { if (it.name === 'plate') plate = { at: [0, 1, 2].map(k => +((it.lo[k] + it.hi[k]) / 2).toFixed(4)), size: it.text.size }; continue; }
    const rides = /^(rider|helmet|visor)/.test(it.name), g = it.spin ? `wheel${it.spin.at[2] > 0 ? 'F' : 'R'}${Math.abs(it.spin.at[0]) < .05 ? '' : it.spin.at[0] > 0 ? '+' : '-'}` : rides ? 'rider' : 'body';
    if (!groups.has(g)) groups.set(g, { name: g, at: it.spin ? it.spin.at : [0, 0, 0], r: 0, items: [] }); const G = groups.get(g); if (it.spin) G.r = Math.max(G.r, (it.hi[1] - it.lo[1]) / 2);
    const L = LOOK[it.mat] || LOOK.plastic, kind = it.light === 'tail' || it.mat === 'lens' && it.power ? 2 : it.mat === 'lamp' ? (/day/.test(it.name) ? 3 : /second/.test(it.name) ? 3 : it.light === 'tail' ? 2 : 1) : it.mat === 'glass' ? 5 : it.color === own && (it.mat === 'paint' || it.mat === 'enamel') ? 4 : /^helmet/.test(it.name) ? 8 : /rider (knees|shoulders)/.test(it.name) ? 6 : it.name === 'rider body' ? 7 : 0;
    G.items.push({ who: it.name, fill: !!(spec.parts[it.name] || {}).fill, m: it.m, look: [L[0] * 255, L[1] * 255, L[2] * 255, kind], color: hex(it.color || COLOR[it.mat] || '#808080'), weight: rides ? weight : null, size: Math.hypot(...[0, 1, 2].map(k => it.hi[k] - it.lo[k])) });
  }
  const list = [...groups.values()], span = Math.max(...[0, 1, 2].flatMap(k => [Math.abs(B.box.lo[k]), Math.abs(B.box.hi[k])])) * 1.02, chunks = [[], []], offset = [0, 0]; let where = 0; /* самый подробный уровень лежит в своём файле: его качают только для машины игрока */
  const keep = u8 => { const at = offset[where]; chunks[where].push(Buffer.from(u8)); offset[where] += u8.length; return [at, u8.length]; };
  /** Части с допуском err метров: мелочь, которой с этого расстояния не видно, выпадает целиком */
  const reduce = (it, err, far) => { if (it.size < err * 5 || far > 1 && it.fill) return new Uint32Array(0); const I = Uint32Array.from(it.m.index); if (!err) return I; it.PF ||= Float32Array.from(it.m.P); it.NF ||= Float32Array.from(it.m.N); return S.simplifyWithAttributes(I, it.PF, 3, it.NF, 3, [.35, .35, .35].map(v => v * Math.min(1, err * 80)), null, 0, err, ['ErrorAbsolute', 'Prune', ...(far ? ['Permissive'] : [])])[0]; };
  const all = list.flatMap(g => g.items), lods = BUDGET[M.civil ? 'civil' : M.kind].map((want, far) => { let a = .00005, b = .08, best = null; for (let i = 0; i < 9; i++) { const m = Math.sqrt(a * b), R = all.map(it => reduce(it, m, far)), n = R.reduce((s, r) => s + r.length / 3, 0); if (n > want) a = m; else { b = m; best = { R, n, err: m }; } } if (!best) best = { R: all.map(it => reduce(it, b, far)), n: 0, err: b }; best.n = best.R.reduce((s, r) => s + r.length / 3, 0); return best; });
  const out = list.map(g => ({ name: g.name, at: g.at.map(v => +v.toFixed(4)), r: +g.r.toFixed(4), lods: [] }));
  lods.forEach((L, level) => list.forEach((g, gi) => { where = level ? 0 : 1;
    const V = [], I = []; for (const it of g.items) { const R = L.R[all.indexOf(it)]; if (!R.length) continue; const map = new Map(), { P, N, iv } = it.m; for (const i of R) { let j = map.get(i); if (j === undefined) { j = V.length; map.set(i, j); const p = [P[i * 3] - g.at[0], P[i * 3 + 1] - g.at[1], P[i * 3 + 2] - g.at[2]]; V.push({ p, w: it.weight ? it.weight([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]) : 1, n: [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], e: iv ? iv[i * 4 + 1] : .5, ao: iv ? iv[i * 4] : 1, it }); } I.push(j); } }
    if (!I.length) { out[gi].lods.push(null); return; }
    let idx = Uint32Array.from(I); const [remap, unique] = E.reorderMesh(idx, true, true), A = new ArrayBuffer(unique * 8), Np = new Int8Array(unique * 4), C = new Uint8Array(unique * 4), Mt = new Uint8Array(unique * 4), Ps = new Int16Array(A);
    V.forEach((v, i) => { const j = remap[i]; if (j === 0xffffffff) return; for (let k = 0; k < 3; k++) { Ps[j * 4 + k] = Math.round(v.p[k] / span * 32767); Np[j * 4 + k] = Math.round(clamp(v.n[k], -1, 1) * 127); C[j * 4 + k] = v.it.color[k]; } Ps[j * 4 + 3] = Math.round(v.w * 32767); Np[j * 4 + 3] = Math.round(clamp(v.e, 0, 1) * 127); C[j * 4 + 3] = Math.round(clamp(v.ao, 0, 1) * 255); v.it.look.forEach((q, k) => { Mt[j * 4 + k] = Math.round(q); }); });
    const wide = unique > 65535, ib = wide ? idx : Uint16Array.from(idx), enc = (a, s) => keep(E.encodeVertexBufferLevel(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), unique, s, 3, 0));
    out[gi].lods.push({ v: unique, i: idx.length, wide, p: enc(Ps, 8), n: enc(Np, 4), c: enc(C, 4), m: enc(Mt, 4), x: keep(E.encodeIndexBuffer(new Uint8Array(ib.buffer, ib.byteOffset, ib.byteLength), idx.length, wide ? 4 : 2)) });
  }));
  const head = Buffer.from(JSON.stringify({ name, kind: M.kind, span, box: B.box, lights, plate, suit: joints[0], groups: out })), pad = Buffer.alloc((4 - (4 + head.length) % 4) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad.length);
  const file = path.join(root, 'public/models', `${name}.bin`); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.concat([len, head, pad, ...chunks[0]])); if (!M.civil) fs.writeFileSync(file.replace('.bin', '.hi.bin'), Buffer.concat(chunks[1]));
  if (process.env.WHO) lods.forEach((L, k) => console.log(k, all.map((it, i) => [it.who, L.R[i].length / 3]).sort((a, b) => b[1] - a[1]).slice(0, 9).map(q => q.join(' ')).join(', ')));
  console.log(`${name}: ${lods.map(l => `${Math.round(l.n)} (${(l.err * 1000).toFixed(1)} мм)`).join(', ')}; ${Math.round(fs.statSync(file).size / 1024)} + ${Math.round(offset[1] / 1024)} КБ, ${((Date.now() - t0) / 1000).toFixed(0)} с`);
}

const names = process.argv.slice(2);
if (names.length === 1) await bake(names[0]);
else await Promise.all((names.length ? names : Object.keys(MODELS)).map(n => new Promise((ok, no) => fork(fileURLToPath(import.meta.url), [n]).on('exit', c => c ? no(new Error(`${n}: не запеклось`)) : ok()))));
