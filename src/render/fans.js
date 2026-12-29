// Зрители за ограждением: прыгают, хлопают, снимают на телефон, машут флагами, в городе стоят под зонтами.
// Одна сетка на позу, движение считает видеокарта. Чем ближе игрок, тем громче и веселее. Ближе ограды никто не подходит.
import * as T3 from 'three';
import { Mesher } from './mesher.js';
import { loose } from './things.js';
import { verge } from '../game/track.js';
import { GATES, RIVER } from '../game/moscow.js';
import { random, clamp } from '../game/math.js';

const SKIN = 0, COAT = 1, PANTS = 2, HAIR = 3, FIXED = 4, ACCENT = 5, POSES = ['jump', 'clap', 'phone', 'umbrella', 'flag'];
/** Фигура лицом к +z, руки опущены: поднимает их вершинная программа. part: чем красить, limb: 0 тело, 1 и 2 руки, 3 флаг */
function figure(pose) {
  const m = new Mesher(), part = [], limb = [], P = (id, l, fn) => { const from = m.n; fn(m); for (let i = from; i < m.n; i++) { part[i] = id; limb[i] = l; } }, flat = (from, k) => { for (let i = from; i < m.n; i++) m.P[i * 3 + 2] *= k; };
  for (const e of [-1, 1]) { P(PANTS, 0, m => m.look('#ffffff', { rough: .9 }).tube([[e * .1, .06, 0], [e * .1, .48, .015], [e * .09, .9, 0]], [.062, .075, .098], 6)); P(FIXED, 0, m => m.look('#1c1a19', { rough: .7 }).box(e * .1, .05, .035, 0, .11, .1, .26)); }
  P(COAT, 0, m => { const from = m.n; m.look('#ffffff', { rough: .85 }).lathe(0, 0, 0, [[.19, .8], [.2, .95], [.185, 1.12], [.215, 1.33], [.19, 1.44], [.07, 1.5]], 9); flat(from, .66); });
  P(SKIN, 0, m => { m.look('#ffffff', { rough: .6 }).lathe(0, 0, 0, [[.05, 1.46], [.05, 1.53], [.088, 1.56], [.104, 1.64], [.09, 1.72], [.04, 1.77]], 8).box(0, 1.635, .105, 0, .026, .04, .03); });
  P(HAIR, 0, m => m.look('#ffffff', { rough: .95 }).lathe(0, 0, -.014, [[.108, 1.65], [.115, 1.7], [.1, 1.76], [.05, 1.8], [0, 1.808]], 8).box(0, 1.62, -.088, 0, .16, .13, .05));
  for (const e of [-1, 1]) { const l = e < 0 ? 1 : 2; P(COAT, l, m => m.look('#ffffff', { rough: .85 }).tube([[e * .215, 1.42, 0], [e * .235, 1.16, 0], [e * .235, .93, .02]], [.066, .056, .046], 6)); P(SKIN, l, m => m.look('#ffffff', { rough: .6 }).box(e * .235, .87, .025, 0, .06, .11, .07, true)); }
  if (pose === 'phone') { P(FIXED, 2, m => m.look('#101114', { rough: .3 }).box(.235, .8, .05, 0, .085, .16, .012, true)); P(FIXED, 4, m => m.look('#dfe9ff', { rough: .3, glow: 3 }).box(.235, .8, .042, 0, .07, .14, .006, true)); }
  if (pose === 'umbrella') { P(FIXED, 0, m => m.look('#3a3d42', { rough: .4, metal: .6 }).tube([[.16, 1.2, .2], [.12, 2.16, .1]], .009, 4)); P(ACCENT, 0, m => { m.look('#ffffff', { rough: .45 }); const n = 8, at = (r, y, j) => { const a = j / n * 6.28318; return [.12 + Math.cos(a) * r, y, .1 + Math.sin(a) * r]; }; for (let j = 0; j < n; j++) for (const [r0, y0, r1, y1] of [[.6, 1.93, .4, 2.08], [.4, 2.08, .01, 2.17]]) { m.quad(at(r0, y0, j + 1), at(r0, y0, j), at(r1, y1, j), at(r1, y1, j + 1)); m.quad(at(r0, y0, j), at(r0, y0, j + 1), at(r1, y1 - .01, j + 1), at(r1, y1 - .01, j)); } }); }
  if (pose === 'flag') { P(FIXED, 3, m => m.look('#cfc8ba', { rough: .6 }).tube([[.24, 1.75, .12], [.24, 3.05, .12]], .012, 5)); P(ACCENT, 3, m => { m.look('#ffffff', { rough: .8 }); const n = 7; for (let i = 0; i < n; i++) { const a = .25 + i / n * .95, b = .25 + (i + 1) / n * .95, z = .12; m.quad([a, 2.42, z], [b, 2.42, z], [b, 3.02, z], [a, 3.02, z]).quad([b, 2.42, z], [a, 2.42, z], [a, 3.02, z], [b, 3.02, z]); } }); }
  const src = m.geometry(), g = new T3.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color', 'look']) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); const L = new Float32Array(m.n * 2); for (let i = 0; i < m.n; i++) { L[i * 2] = part[i]; L[i * 2 + 1] = limb[i]; } g.setAttribute('limb', new T3.BufferAttribute(L, 2)); g.boundingSphere = new T3.Sphere(new T3.Vector3(), 1e6); return g;
}
const VERT = `in vec3 position;in vec4 normal,color,look,at,who;in vec2 limb;out vec3 vP,vN;out vec4 vC,vL;flat out float vA;
vec3 pick(float h){int i=int(h*9.);return i==0?vec3(.20,.24,.33):i==1?vec3(.55,.13,.12):i==2?vec3(.78,.75,.68):i==3?vec3(.16,.17,.19):i==4?vec3(.80,.56,.14):i==5?vec3(.18,.36,.30):i==6?vec3(.42,.46,.52):i==7?vec3(.52,.30,.44):vec3(.75,.33,.12);}
void turnX(inout vec3 p,inout vec3 n,vec3 o,float a){float c=cos(a),s=sin(a);p-=o;p=vec3(p.x,p.y*c+p.z*s,-p.y*s+p.z*c)+o;n=vec3(n.x,n.y*c+n.z*s,-n.y*s+n.z*c);}
void turnZ(inout vec3 p,inout vec3 n,vec3 o,float a){float c=cos(a),s=sin(a);p-=o;p=vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z)+o;n=vec3(n.x*c-n.y*s,n.x*s+n.y*c,n.z);}
void main(){vec3 p=position,n=normal.xyz;float h=who.y,t=uT*(4.6+h*2.4)+h*50.,d=distance(at.xz,uCar[0].xy),e=.12+.88*smoothstep(48.,12.,d);int pose=int(who.z),part=int(limb.x),l=int(limb.y);if(l==4)l=2;
float wob=sin(t),beat=abs(wob);
if(l==1||l==2){float s=l==1?-1.:1.,a=.12,z=0.;if(pose==0){a=mix(.35,2.75,e)+.25*wob*e;z=s*.22;}else if(pose==1){a=mix(1.5,2.5,e)+.08*wob;z=-s*(.16+.24*(.5+.5*sin(t*2.6))*step(.2,e));}else if(pose==2){a=l==2?1.95+.04*wob:.25;z=l==2?-.16:0.;}else if(pose==3){a=l==2?1.1:.15+e*(1.9+.4*wob);z=l==2?-.12:-.1;}else{a=l==2?2.75:.2+e*(1.9+.4*wob);}
vec3 o=vec3(s*.215,1.42,0.);turnZ(p,n,o,z);turnX(p,n,o,a);}
if(l==3){vec3 o=vec3(.24,1.8,.12);if(part==5){float x=(p.x-.24);p.z+=sin(x*7.-uT*9.-h*20.)*.13*x;n.x+=cos(x*7.-uT*9.-h*20.)*.5;}turnZ(p,n,o,.35*sin(uT*(2.+h)+h*9.)*(.4+.6*e));}
/* качается с ноги на ногу, а когда едут рядом, прыгает и отклоняется от ограды */
float up=pose==0?beat*.24*e*e:pose==4?beat*.1*e*e:0.;p.x+=.035*sin(uT*1.3+h*30.)*p.y;p.z-=.1*p.y*smoothstep(9.,4.,d);p.y+=up;
float c=cos(who.x),s=sin(who.x);p=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c)*at.w;n=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c);vP=p+at.xyz;vN=n;
vec3 k=part==0?mix(vec3(.88,.68,.56),vec3(.52,.35,.26),fract(h*37.)*fract(h*11.)):part==1?pick(h):part==2?pick(fract(h*7.3))*.42:part==3?(fract(h*13.)>.6?pick(fract(h*5.1)):mix(vec3(.12,.09,.07),vec3(.45,.32,.18),fract(h*17.))):part==5?(fract(h*3.7)>.5?pick(fract(h*21.)):vec3(.86,.12,.24)):color.rgb;
vC=vec4(k,1.);vL=look;if(int(limb.y)==4){/* изредка вспышка */float f=floor(uT*3.+h*60.);vL.z*=1.+7.*step(.965,h12(vec2(f,h*97.)))*step(fract(uT*3.+h*60.),.35);}

#ifdef CITY
/* рассеянный свет витрин и прожекторов: ночью толпа не чёрная */if(vL.z<.01)vL.z+=.0016+.0014*(1.-sat(n.y));
#endif
vA=.35;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;

/** Кто где стоит: у старта тесно, у поворотов кучками, дальше поодиночке. Мосты, арки и столбы обходят */
export function places(T) {
  const rnd = random(T.id === 'city' ? 311 : 312), city = T.id === 'city', out = [], L = T.length, lamps = Math.round(L / 27), bend = s => { let k = 0; for (let e = -26; e <= 26; e += 6.5) { const v = T.at(s + e).k; if (Math.abs(v) > Math.abs(k)) k = v; } return k; };
  for (const side of [-1, 1]) for (let s = 0; s < L; s += .74) {
    const u = s > L / 2 ? s - L : s, k = bend(s), here = T.at(s), group = Math.sin(s * .071 + side * 2) + Math.sin(s * .023 + side) * .8; let want = Math.abs(u) < 130 ? .78 : Math.abs(k) > .012 ? .5 : group > 1.05 ? .55 : group > .55 ? .1 : 0; if (rnd() > want) continue;
    if (Math.abs(u) < 1.6 || city && (here.z > RIVER.z0 - 6 && here.z < RIVER.z1 + 6 || Object.values(GATES).some(g => Math.abs(g - s) < 13))) continue;
    if (Math.abs(here.k) > .01 && (here.k > 0 ? -1 : 1) === side) continue; // снаружи поворота стоят щиты со стрелками
    if (city) { const i = Math.round((s - 6) / (L / lamps)); if (Math.abs(s - 6 - i * L / lamps) < .55 && (i % 2 ? 1 : -1) === side) continue; }
    const row = rnd() > (Math.abs(u) < 130 ? .45 : .72) ? 1 : 0, d = side * (T.wall + .72 + row * .52 + rnd() * .14), p = T.point(s + rnd() * .2, d), r = rnd(), kid = rnd() < .12;
    out.push({ s, d, x: p.x, y: city ? .16 : p.y + verge(Math.abs(d)), z: p.z, size: kid ? .66 + rnd() * .12 : .94 + rnd() * .14, rot: Math.atan2(-p.lx * side, -p.lz * side) + (rnd() - .5) * .7, seed: rnd(), pose: r < .3 ? 0 : r < .52 ? 1 : r < .72 ? 2 : r < .93 ? city ? 3 : 0 : 4 });
  }
  return out;
}

export function makeFans(scene, T, share = 1) {
  const all = places(T).filter((q, i) => (i * .618034) % 1 < share), m = loose('fans', VERT), kinds = POSES.map((pose, i) => { const n = all.filter(q => q.pose === i).length; if (!n) return null; const g = figure(pose), at = new T3.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T3.DynamicDrawUsage), who = new T3.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T3.DynamicDrawUsage); g.setAttribute('at', at); g.setAttribute('who', who); const o = new T3.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; scene.add(o); return { o, g, at, who, n: 0 }; });
  const reach = share < .6 ? 85 : 150, dir = new T3.Vector3(), X = { all, kinds, near: 0, seen: 0, update(camera, o) {
    camera.getWorldDirection(dir); const e = camera.position; let near = 0; X.seen = 0; for (const k of kinds) if (k) k.n = 0;
    for (const q of all) { const a = q.x - o.x, b = q.z - o.z; if (a * a + b * b < 700) near++; const x = q.x - e.x, z = q.z - e.z, d = Math.hypot(x, z); if (d > reach || d > 4 && x * dir.x + z * dir.z < d * .3) continue; const K = kinds[q.pose], i = K.n++ * 4, A = K.at.array, W = K.who.array; A[i] = q.x; A[i + 1] = q.y; A[i + 2] = q.z; A[i + 3] = q.size; W[i] = q.rot; W[i + 1] = q.seed; W[i + 2] = q.pose; X.seen++; }
    X.near = clamp(near / (34 * share)); for (const k of kinds) if (k) { k.g.instanceCount = k.n; k.o.visible = k.n > 0; k.at.needsUpdate = k.who.needsUpdate = true; }
  }, free() { for (const k of kinds) if (k) { scene.remove(k.o); k.g.dispose(); } m.dispose(); } };
  return X;
}
