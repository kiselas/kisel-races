// Общее для всех поверхностей: одни данные кадра, один свет, один воздух. Материалы ниже по файлам дописывают только своё.
import * as T3 from 'three';
import { hash } from '../game/math.js';

export const CARS = 8, HEADS = 3;
const v3 = (x = 0, y = 0, z = 0) => ({ value: new T3.Vector3(x, y, z) }), v4 = (...a) => ({ value: new T3.Vector4(...a) }), f = x => ({ value: x }), list = (n, C) => ({ value: Array.from({ length: n }, () => new C()) });

/** Данные кадра: одна и та же ссылка лежит во всех материалах */
export const U = {
  uT: f(0), uPass: f(0), uFrame: f(0), uWet: f(0), uRain: f(0), uRes: { value: new T3.Vector2(1, 1) }, uEye: v3(), // uEye: глаз игрока, даже когда рисуется тень
  uMist: v4(0, 0, 1, 0), uBolt: v4(0, 0, 1, 0), // uMist: густота у земли, высота низины, спад, клочья. uBolt: откуда зарница и сила
  uSunD: v3(0, 1, 0), uSunC: v3(), uZen: v3(), uHor: v3(), uGnd: v3(), uFogC: v3(), uFog: v4(0, 0, 0, 0), // густота, спад по высоте, свечение к солнцу, свечение от огней
  tNoise: f(null), tLight: f(null), uLightR: v4(0, 0, 1, 1), tEnv: f(null), uEnvK: f(1), tRefl: f(null), uReflM: { value: new T3.Matrix4() }, uReflK: f(0),
  uCar: list(CARS, T3.Vector4), uCar2: list(CARS, T3.Vector4), uHeadP: list(HEADS, T3.Vector4), uHeadD: list(HEADS, T3.Vector4),
  tSh0: f(null), tSh1: f(null), uShM: { value: [new T3.Matrix4(), new T3.Matrix4()] }, uShK: f(0),
};

/** Шум, который повторяется: r мягкий, g мелкий, b зерно, a ячейки. Считается один раз при запуске */
export function noiseTexture() {
  const N = 256, px = new Uint8Array(N * N * 4), grid = (F, s) => { const a = new Float32Array(F * F); for (let i = 0; i < a.length; i++) a[i] = hash(i + s * 7919, s); return (x, y) => { x *= F / N; y *= F / N; const X = x | 0, Y = y | 0, u = x - X, v = y - Y, a_ = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (i, j) => a[((Y + j) % F) * F + (X + i) % F]; return (q(0, 0) * (1 - a_) + q(1, 0) * a_) * (1 - b) + (q(0, 1) * (1 - a_) + q(1, 1) * a_) * b; }; };
  const A = [4, 8, 16, 32].map((F, i) => grid(F, i + 1)), B = [32, 64, 128].map((F, i) => grid(F, i + 11)), P = Array.from({ length: 24 * 24 }, (_, i) => [hash(i, 51), hash(i, 52)]);
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k += 4) {
    px[k] = 255 * Math.min(1, Math.max(0, ((A[0](x, y) * .5 + A[1](x, y) * .27 + A[2](x, y) * .15 + A[3](x, y) * .08) - .5) * 1.5 + .5)); px[k + 1] = 255 * (B[0](x, y) * .5 + B[1](x, y) * .3 + B[2](x, y) * .2); px[k + 2] = 255 * hash(x * 311 + 7, y);
    const g = 24 / N, X = Math.floor(x * g), Y = Math.floor(y * g); let m = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = P[((Y + j + 24) % 24) * 24 + (X + i + 24) % 24], dx = X + i + p[0] - x * g, dy = Y + j + p[1] - y * g; m = Math.min(m, dx * dx + dy * dy); } px[k + 3] = 255 * Math.min(1, Math.sqrt(m));
  }
  const t = new T3.DataTexture(px, N, N); t.wrapS = t.wrapT = T3.RepeatWrapping; t.magFilter = T3.LinearFilter; t.minFilter = T3.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export const COMMON = `
precision highp float;precision highp int;precision highp sampler2DShadow;
#define PI 3.14159265
uniform float uFrame,uT,uWet,uRain,uEnvK,uReflK,uShK;uniform int uPass;uniform vec2 uRes;
uniform vec3 uSunD,uSunC,uZen,uHor,uGnd,uFogC,cameraPosition,uEye;uniform vec4 uFog,uLightR,uMist,uBolt;
uniform sampler2D tNoise,tLight;uniform samplerCube tEnv;
uniform vec4 uCar[${CARS}],uCar2[${CARS}],uHeadP[${HEADS}],uHeadD[${HEADS}];
float sat(float x){return clamp(x,0.,1.);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float nz(vec2 p){return texture(tNoise,p).r;}
float fine(vec2 p){return texture(tNoise,p).g;}
/* зерно выборок каждый кадр другое: накопление кадров превращает его в ровный тон */
float dith(vec2 p){return fract(52.9829189*fract(dot(p+uFrame*5.588238,vec2(.06711056,.00583715))));}
vec3 lin(vec3 c){return c*c*(c*.305306+.682171)+c*.012523;}
/* свет фонарей и вывесок, собранный на карту сверху */
vec3 lamps(vec2 p){return texture(tLight,(p-uLightR.xy)*uLightR.zw).rgb;}
/* небо без облаков: им же светит воздух */
vec3 air(vec3 d){float y=max(d.y,0.),m=max(dot(d,uSunD),0.);vec3 c=mix(uHor,uZen,1.-pow(1.-y,3.));c+=uSunC*uFog.z*(.09*pow(m,6.)+.16*pow(m,48.))*exp(-y*3.);return mix(c,uGnd,smoothstep(0.,-.08,d.y)*.6);}
/* туман с высотой: у земли гуще */
vec3 fogged(vec3 c,vec3 p){vec3 v=p-cameraPosition;float l=length(v),a=uFog.y,dy=v.y;float k=abs(dy*a)>1e-3?(1.-exp(-dy*a))/(dy*a):1.;float u=uFog.x*l*exp(-max(cameraPosition.y,0.)*a)*k;/* клочья медленно плывут, в низинах туман лежит слоем */vec2 q=mix(cameraPosition.xz,p.xz,.6);float w=nz(q*.0055+uT*vec2(.0016,.0009));u*=1.+uMist.w*(w-.5)*2.2;float hc=exp(-max(cameraPosition.y-uMist.y,0.)*uMist.z),hp=exp(-max(p.y-uMist.y,0.)*uMist.z);u+=uMist.x*min(l,160.)*mix(hc,hp,.65)*smoothstep(6.,45.,l)*sat(w*2.4-.55);float t=1.-exp(-u);
vec3 d=v/max(l,1e-3),f=uFogC;f+=uSunC*uFog.z*(.1*pow(max(dot(d,uSunD),0.),5.)+.22*pow(max(dot(d,uSunD),0.),36.));
#ifdef CITY
f+=lamps(mix(cameraPosition.xz,p.xz,.72))*uFog.w*exp(-max(p.y-6.,0.)*.09);
#endif
return mix(c,f,t);}
/* фары: пятно с резкой верхней границей */
vec3 beams(vec3 p,vec3 n,float soft){vec3 s=vec3(0.);for(int i=0;i<HEADN;i++){vec4 P=uHeadP[i];if(P.w<=0.)continue;vec3 v=p-P.xyz;float d2=dot(v,v);if(d2>14400.)continue;float l=sqrt(d2);vec3 d=v/l,f=uHeadD[i].xyz,r=normalize(cross(f,vec3(0.,1.,0.)));float z=dot(d,f);if(z<.55)continue;float x=dot(d,r)/z,y=d.y/z-f.y;
float g=exp(-x*x*7.)*.6+exp(-x*x*34.)*1.1;g*=smoothstep(.012,-.03,y-.02*smoothstep(0.,.2,x))*exp(-max(-y-.03,0.)*4.5)+.05*exp(-abs(y)*9.);s+=vec3(1.,.95,.86)*P.w*g*(max(dot(n,-d),0.)*(1.-soft)+soft)/(d2*.5+58.);}return s;}
/* тень и стоп-сигналы машин на дороге */
void under(vec3 p,out float ao,out vec3 red){ao=1.;red=vec3(0.);for(int i=0;i<CARN;i++){vec4 c=uCar[i],e=uCar2[i];vec2 d=p.xz-c.xy;float q2=dot(d,d);if(q2>90.||abs(p.y-e.w)>3.)continue;vec2 l=vec2(d.x*c.w-d.y*c.z,d.x*c.z+d.y*c.w);vec2 q=abs(l)-e.xy*.86;float b=length(max(q,0.))+min(max(q.x,q.y),0.);ao*=1.-.93*smoothstep(.5,-.32,b);
vec2 t=vec2(max(abs(l.x)-e.x*.7,0.),l.y+e.y+.35);/* свет расходится назад клином, без резкого края у бампера */float z=max(-t.y,0.);t.x/=1.+z*.45;red+=vec3(1.,.035,.02)*e.z*smoothstep(.55,-1.3,t.y)/(1.+t.x*t.x*2.2+z*z*.8)*smoothstep(8.,2.,z);}}
`;
const SHADOW = `
#ifdef SUN
uniform sampler2DShadow tSh0,tSh1;uniform mat4 uShM[2];
float sh0(vec3 q){return textureLod(tSh0,q,0.);}float sh1(vec3 q){return textureLod(tSh1,q,0.);}
float sunVis(vec3 p,vec3 n){if(uShK<.5)return 1.;float nl=dot(n,uSunD);vec3 w=p+n*(.03+.09*(1.-sat(nl)));vec3 a=(uShM[0]*vec4(w,1.)).xyz;float j=dith(gl_FragCoord.xy)*6.283;vec2 r=vec2(cos(j),sin(j));
if(all(lessThan(abs(a.xy-.5),vec2(.485)))&&a.z<1.){float s=0.;
#if SHQ>1
for(int i=0;i<9;i++){float t=float(i)*2.4,q=sqrt((float(i)+.5)/9.);vec2 o=vec2(cos(t),sin(t))*q;o=vec2(o.x*r.x-o.y*r.y,o.x*r.y+o.y*r.x);s+=sh0(vec3(a.xy+o*.0011,a.z));}return s/9.;
#else
for(int i=0;i<3;i++){float t=float(i)*2.094;vec2 o=vec2(cos(t),sin(t));o=vec2(o.x*r.x-o.y*r.y,o.x*r.y+o.y*r.x);s+=sh0(vec3(a.xy+o*.0008,a.z));}return s/3.;
#endif
}
vec3 b=(uShM[1]*vec4(p+n*.35,1.)).xyz;if(any(greaterThan(abs(b.xy-.5),vec2(.49)))||b.z>1.)return 1.;return .25*(sh1(vec3(b.xy+vec2(.0002,.0005),b.z))+sh1(vec3(b.xy+vec2(-.0005,.0002),b.z))+sh1(vec3(b.xy+vec2(-.0002,-.0005),b.z))+sh1(vec3(b.xy+vec2(.0005,-.0002),b.z)));}
#else
float sunVis(vec3 p,vec3 n){return 1.;}
#endif
`;
/** Высота в метрах наклоняет нормаль; чего меньше пикселя, того нет, иначе земля кипит */
const BUMP = `vec3 bump(vec3 n,vec3 p,float h){vec3 a=dFdx(p),b=dFdy(p),r1=cross(b,n),r2=cross(n,a);float d=dot(a,r1);vec3 m=abs(d)*n-sign(d)*(dFdx(h)*r1+dFdy(h)*r2);float l=dot(m,m);return l>1e-24&&l<1e24?m*inversesqrt(l):n;}`;
const GGX = `float ggx(vec3 n,vec3 v,vec3 l,float r){vec3 h=normalize(v+l);float a=r*r,nh=max(dot(n,h),0.),d=nh*nh*(a*a-1.)+1.;return min(a*a/(PI*d*d)*.25/max(.1,pow(max(dot(l,h),0.),2.)*(r+.5)),60.);}`;

const all = new Set(); let defs = { HEADN: HEADS, CARN: CARS, SHQ: 2 };
/** Материал: вершинная и пиксельная часть, свои данные и свои ключи. Общее приписывается само */
export function material({ name, vertex, fragment, uniforms = {}, defines = {}, ...rest }) {
  const m = new T3.RawShaderMaterial({ name, glslVersion: T3.GLSL3, uniforms: { ...U, ...uniforms }, defines: { ...defs, ...defines }, vertexShader: `${COMMON}\nuniform mat4 modelMatrix,viewMatrix,projectionMatrix;\n${vertex}`, fragmentShader: `${COMMON}${SHADOW}${BUMP}${GGX}\nlayout(location=0) out vec4 frag;\n${fragment}`, ...rest });
  m.own = defines; all.add(m); m.addEventListener('dispose', () => all.delete(m)); return m;
}
/** Тот же материал со своими числами (цвет кузова, стоп-сигнал): программа общая */
export function variant(m, uniforms) { const c = new T3.RawShaderMaterial({ name: m.name, glslVersion: T3.GLSL3, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, uniforms: { ...m.uniforms, ...uniforms }, defines: { ...m.defines }, side: m.side }); c.own = m.own; all.add(c); return c; }
export function setDefines(d) { defs = { ...defs, ...d }; for (const m of all) { m.defines = { ...defs, ...m.own }; m.needsUpdate = true; } }
export function world(kind) { const d = { ...defs }; delete d.CITY; delete d.SUN; d[kind] = 1; defs = d; for (const m of all) { m.defines = { ...d, ...m.own }; m.needsUpdate = true; } }

/** Треугольник на весь экран */
export function screen(fragment, uniforms = {}, defines = {}) {
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const m = new T3.RawShaderMaterial({ glslVersion: T3.GLSL3, uniforms, defines, depthTest: false, depthWrite: false, vertexShader: 'in vec3 position;out vec2 uv;void main(){uv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `precision highp float;precision highp sampler2D;in vec2 uv;layout(location=0) out vec4 frag;${fragment}` });
  const o = new T3.Mesh(g, m); o.frustumCulled = false; const s = new T3.Scene(); s.add(o); const c = new T3.Camera(); return { material: m, uniforms: m.uniforms, draw(R, to) { R.setRenderTarget(to); R.render(s, c); } };
}
