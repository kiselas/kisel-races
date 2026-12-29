// Мелкое и летучее: дождь, свечение огней, конусы света, брызги, дым, пыль, листья, искры.
import * as T3 from 'three';
import { U, material } from './gpu.js';
import { hash } from '../game/math.js';

const quad = () => { const g = new T3.InstancedBufferGeometry(); g.setAttribute('corner', new T3.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = new T3.Sphere(new T3.Vector3(), 1e6); return g; };
const add = (scene, g, m, order = 5) => { const o = new T3.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.layers.set(3); o.matrixAutoUpdate = false; scene.add(o); return o; };
const GLOW = { side: T3.DoubleSide, transparent: true, depthWrite: false, blending: T3.CustomBlending, blendSrc: T3.OneFactor, blendDst: T3.OneFactor, blendSrcAlpha: T3.ZeroFactor, blendDstAlpha: T3.OneFactor };

export function makeRain(scene, count) {
  const g = quad(), S = new Float32Array(count * 4); for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) S[i * 4 + k] = hash(i, k + 3); g.setAttribute('seed', new T3.InstancedBufferAttribute(S, 4)); g.instanceCount = count;
  const m = material({ name: 'rain', uniforms: { uMove: { value: new T3.Vector3() } }, ...GLOW, blendSrcAlpha: T3.OneFactor, // лишняя доля в четвёртом числе говорит накоплению: здесь свежее, старое не брать
    vertex: `in vec2 corner;in vec4 seed;uniform vec3 uMove;out float vA;out vec2 vC;out vec3 vL;void main(){vec3 B=vec3(26.,15.,26.),v=vec3(1.4,-10.-3.*seed.w,.6);vec3 p=seed.xyz*B+v*uT;p=mod(p-cameraPosition+B*.5,B)-B*.5+cameraPosition;vec3 s=(v-uMove)*.022;vec3 d=normalize(p-cameraPosition),w=normalize(cross(s,d));float l=length(p-cameraPosition);float wd=max(.0021,l*.00075);vec3 q=p+s*corner.y*.5+w*corner.x*wd;vC=corner;vA=smoothstep(1.2,3.5,l)*smoothstep(13.,8.,l)*step(.05,q.y)*min(1.,.0021/wd+.35);
vL=vec3(.012,.014,.02)+uHor*.35;
#ifdef CITY
vL+=lamps(p.xz)*.24;
#endif
vL+=beams(p,vec3(0.,1.,0.),1.)*.32;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`, fragment: `in float vA;in vec2 vC;in vec3 vL;void main(){float k=vA*(1.-abs(vC.x))*(1.-vC.y*vC.y);frag=vec4(vL*k,k*.75);}` });
  const o = add(scene, g, m, 9); return { mesh: o, move: m.uniforms.uMove.value, free() { scene.remove(o); g.dispose(); m.dispose(); } };
}
export function makeGlows(scene, list) {
  const g = quad(), P = [], C = [], c = new T3.Color(); for (const q of list) { P.push(q.x, q.y, q.z, q.r); c.set(q.c); C.push(c.r * q.k, c.g * q.k, c.b * q.k, q.lamp ? 1 : 0); } g.setAttribute('at', new T3.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('tint', new T3.InstancedBufferAttribute(new Float32Array(C), 4)); g.instanceCount = list.length;
  const m = material({ name: 'glow', ...GLOW, vertex: `in vec2 corner;in vec4 at,tint;out vec2 vC;out vec3 vT;void main(){vec3 d=at.xyz-cameraPosition;float l=length(d);vec4 p=viewMatrix*vec4(at.xyz-d/l*min(1.2,l*.3),1.);p.xy+=corner*at.w*(1.+l*.006);vC=corner;vT=tint.rgb*exp(-l*uFog.x*1.4)*smoothstep(1.5,7.,l);gl_Position=projectionMatrix*p;}`, fragment: `in vec2 vC;in vec3 vT;void main(){float r=length(vC);if(r>1.)discard;float k=1.-r;frag=vec4(vT*(k*k*.5+pow(k,7.)*1.6),1.);}` });
  const o = add(scene, g, m, 6); o.layers.enable(1); return { mesh: o, free() { scene.remove(o); g.dispose(); m.dispose(); } };
}
/** Огни машин издалека: пятна света, которые каждый кадр ставит парк машин */
export function makeHalos(scene, max) {
  const G = makeGlows(scene, Array.from({ length: max }, () => ({ x: 0, y: 0, z: 0, r: 0, c: '#000000', k: 0 }))), g = G.mesh.geometry, A = g.attributes.at.setUsage(T3.DynamicDrawUsage), C = g.attributes.tint.setUsage(T3.DynamicDrawUsage); let n = 0; g.instanceCount = 0;
  return { free: G.free, begin() { n = 0; }, put(x, y, z, r, a, b, c) { if (n >= max) return; const i = n++ * 4; A.array[i] = x; A.array[i + 1] = y; A.array[i + 2] = z; A.array[i + 3] = r; C.array[i] = a; C.array[i + 1] = b; C.array[i + 2] = c; }, end() { g.instanceCount = n; G.mesh.visible = n > 0; A.needsUpdate = C.needsUpdate = true; } };
}
export function makeCones(scene, list) {
  const g = new T3.InstancedBufferGeometry(), P = [], I = [], n = 20; for (let i = 0; i <= n; i++) { const a = i / n * 6.28318; P.push(Math.cos(a), 0, Math.sin(a), Math.cos(a), 1, Math.sin(a)); if (i < n) { const k = i * 2; I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } } g.setAttribute('position', new T3.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I); g.boundingSphere = new T3.Sphere(new T3.Vector3(), 1e6); const A = [], C = [], c = new T3.Color(); for (const q of list) { A.push(q.x, q.y, q.z); c.set(q.c); C.push(c.r, c.g, c.b); } g.setAttribute('at', new T3.InstancedBufferAttribute(new Float32Array(A), 3)); g.setAttribute('tint', new T3.InstancedBufferAttribute(new Float32Array(C), 3)); g.instanceCount = list.length;
  const m = material({ name: 'cone', ...GLOW, side: T3.DoubleSide, vertex: `in vec3 position,at,tint;out vec3 vP,vT,vN;out float vH;void main(){float r=mix(.18,4.6,position.y);vP=at+vec3(position.x*r,-position.y*8.5,position.z*r);vN=normalize(vec3(position.x,.5,position.z));vH=position.y;vT=tint;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`, fragment: `in vec3 vP,vT,vN;in float vH;void main(){vec3 v=cameraPosition-vP;float l=length(v);float e=pow(sat(abs(dot(normalize(vN),v/l))),2.2);float k=e*pow(sat(1.-vH),1.6)*exp(-l*uFog.x*1.2)*smoothstep(2.,9.,l);k*=.7+.6*nz(vP.xy*.05+vec2(uT*.02,uT*.35));frag=vec4(vT*k*.085,1.);}` });
  const o = add(scene, g, m, 5); return { mesh: o, free() { scene.remove(o); g.dispose(); m.dispose(); } };
}
/** Следы шин: кольцо из полосок, старые гаснут первыми */
export function makeMarks(scene, max) {
  const P = new Float32Array(max * 12), A = new Float32Array(max * 4), I = []; for (let i = 0; i < max; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); const g = new T3.BufferGeometry(), p = new T3.BufferAttribute(P, 3).setUsage(T3.DynamicDrawUsage), a = new T3.BufferAttribute(A, 1).setUsage(T3.DynamicDrawUsage); g.setAttribute('position', p); g.setAttribute('dark', a); g.setIndex(I);
  const m = material({ name: 'marks', side: T3.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, blending: T3.CustomBlending, blendSrc: T3.ZeroFactor, blendDst: T3.OneMinusSrcAlphaFactor, blendSrcAlpha: T3.ZeroFactor, blendDstAlpha: T3.OneFactor, vertex: `in vec3 position;in float dark;out float vA;out vec3 vP;void main(){vA=dark;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragment: `in float vA;in vec3 vP;void main(){frag=vec4(0.,0.,0.,vA*(.6+.5*fine(vP.xz*.9))*exp(-length(vP-cameraPosition)*.012)*mix(1.,.55,uWet));}` });
  const o = add(scene, g, m, 3), last = new Map(); let n = 0; return { mesh: o, get count() { return n; },
    draw(key, on, x, y, z, w, dark, h) { const q = last.get(key); if (!on) { if (q) last.delete(key); return; } if (!q) { last.set(key, { x, y, z, d: 0, a: null, b: null }); return; } const dx = x - q.x, dz = z - q.z, l = Math.hypot(dx, dz); if (l < .32) return; if (l > 6) { last.delete(key); return; } const nx = dz / l * w, nz = -dx / l * w, c = [x + nx, y + .012, z + nz], e = [x - nx, y + .012, z - nz], a0 = q.a || [q.x + nx, q.y + .012, q.z + nz], b0 = q.b || [q.x - nx, q.y + .012, q.z - nz], i = n % max; P.set([...a0, ...b0, ...e, ...c], i * 12); const k = dark * .62; A.set([q.d, q.d, k, k], i * 4); n++; p.needsUpdate = a.needsUpdate = true; last.set(key, { x, y, z, d: k, a: c, b: e }); },
    free() { scene.remove(o); g.dispose(); m.dispose(); } };
}
/** Живые частицы: место и скорость считает процессор, рисует один вызов. Вид: 0 брызги, 1 дым, 2 пыль, 3 искра, 4 лист, 5 пламя из трубы */
export function makeDots(scene, max) {
  const g = quad(), at = new Float32Array(max * 4), more = new Float32Array(max * 4), A = new T3.InstancedBufferAttribute(at, 4).setUsage(T3.DynamicDrawUsage), M = new T3.InstancedBufferAttribute(more, 4).setUsage(T3.DynamicDrawUsage); g.setAttribute('at', A); g.setAttribute('more', M); g.instanceCount = 0;
  const m = material({ name: 'dots', transparent: true, depthWrite: false, blending: T3.CustomBlending, blendSrc: T3.OneFactor, blendDst: T3.OneMinusSrcAlphaFactor, blendSrcAlpha: T3.OneFactor, blendDstAlpha: T3.OneFactor, vertex: `in vec2 corner;in vec4 at,more;out vec2 vC,vR;out vec3 vL;out float vA;flat out float vK,vS;flat out vec3 vU;void main(){float a=more.z*6.28+more.x*more.w;vec2 c=vec2(corner.x*cos(a)-corner.y*sin(a),corner.x*sin(a)+corner.y*cos(a));vR=c;vU=mat3(viewMatrix)*uSunD;if(more.y>3.5&&more.y<4.5)c.y*=.35+.65*abs(sin(uT*7.+more.z*40.));vec4 p=viewMatrix*vec4(at.xyz,1.);p.xy+=c*at.w;vC=corner;vK=more.y;vS=more.z;vA=more.x*(more.y<2.5?smoothstep(1.4,5.2,-p.z):1.);vL=mix(uHor,uZen,.4)*1.1;
#ifdef CITY
vL+=lamps(at.xz)*.55;
#endif
#ifdef SUN
vL+=uSunC*(.1+.22*pow(max(dot(normalize(at.xyz-cameraPosition),uSunD),0.),6.));
#endif
vL+=beams(at.xyz,vec3(0.,1.,0.),1.)*.5;for(int i=0;i<CARN;i++){vec2 d=at.xz-uCar[i].xy+uCar[i].zw*uCar2[i].y;vL+=vec3(1.,.04,.02)*uCar2[i].z*.5/(1.+dot(d,d)*2.);}gl_Position=projectionMatrix*p;}`,
    fragment: `in vec2 vC,vR;in vec3 vL;in float vA;flat in float vK,vS;flat in vec3 vU;void main(){float r=length(vC);if(vK>4.5){if(r>1.)discard;float k=1.-r;frag=vec4((vec3(.25,.45,1.)*k*k*9.+vec3(1.,.55,.2)*pow(k,5.)*16.)*vA,0.);return;}if(vK>3.5){float w=smoothstep(.52,.4,abs(vC.x)+.45*vC.y*vC.y);if(w<.1||r>1.)discard;vec3 c=mix(vec3(.75,.4,.04),vec3(.6,.13,.03),fract(vS*7.));frag=vec4(c*vL*w,w);return;}if(r>1.)discard;if(vK>2.5){frag=vec4(vec3(1.,.55,.18)*(1.-r)*14.*vA,0.);return;}if(vK>.5){/* клуб: шар из шума, который рвётся по краям и тает; свет сверху или от солнца */float t=uT*.05,f=nz(vC*.13+vS*7.+t)*.62+fine(vC*.055+vS*3.-t)*.38,b=1.-r*r,a=sat((b*1.25+f*1.5-1.28+vA*.35)*1.5)*sat(vA*1.6)*(vK<1.5?.46:.4);if(a<.004)discard;vec3 n=vec3(vR,sqrt(max(b,0.)));n.xy+=(f-.5)*1.4;n=normalize(n);
#ifdef SUN
float l=.62+.62*max(dot(n,vU),0.)+.2*n.y;
#else
float l=.72+.5*n.y;
#endif
vec3 c=(vK<1.5?vec3(.78):vec3(.52,.4,.28))*l*(.8+.4*f);frag=vec4(c*vL*a,a*.85);return;}
float k=1.-r;k*=k;float n=.55+.9*nz(vC*.11+vS*7.);float a=.3;vec3 c=vec3(.85,.9,1.);a*=k*n*vA;frag=vec4(c*vL*a,a*.45);}` });
  const o = add(scene, g, m, 8), L = []; let seed = 1; return { mesh: o, list: L,
    emit(kind, x, y, z, vx, vy, vz, size, life, grow = 1) { if (L.length >= max) L.shift(); L.push({ kind, x, y, z, vx, vy, vz, size, life, age: 0, grow, r: hash(seed++, 9) }); },
    update(dt) { let n = 0; for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.age += dt; if (p.age >= p.life) { L.splice(i, 1); continue; } const k = p.kind; p.vy -= (k === 0 ? 5 : k === 3 ? 14 : k === 4 ? 1.4 : -.5) * dt; const f = Math.exp(-(k === 3 ? .6 : k === 4 ? 1.6 : 2.4) * dt); p.vx *= f; p.vz *= f; if (k !== 3) p.vy *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (k === 3 && p.y < .02) { p.y = .02; p.vy *= -.35; } } for (const p of L) { const q = p.age / p.life, i = n * 4; at[i] = p.x; at[i + 1] = p.y; at[i + 2] = p.z; at[i + 3] = p.size * (1 + p.grow * q); more[i] = p.kind === 4 ? 1 : Math.min(1, q * 8) * (1 - q); more[i + 1] = p.kind; more[i + 2] = p.r; more[i + 3] = p.kind === 4 ? 9 : 1.2; n++; } g.instanceCount = n; A.needsUpdate = true; M.needsUpdate = true; o.visible = n > 0; },
    free() { scene.remove(o); g.dispose(); m.dispose(); } };
}
