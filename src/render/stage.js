// Кадр по порядку: отражение в дороге, окружение для кузова, тени, сама сцена в HDR, лучи в воздухе, свечение, смаз, цвет.
import * as T3 from 'three';
import { U, noiseTexture, screen, setDefines } from './gpu.js';
import { clamp } from '../game/math.js';

export const QUALITY = {
  low: { name: 'Низкая', lines: 720, floor: .55, msaa: 0, refl: .3, taps: 5, cube: 64, faces: 1, cubeEvery: 2, shadow: 1024, far: 0, bloom: 4, blur: 0, vol: 0, rain: 1400, cones: false, detail: 0, heads: 1, cars: 3, rings: 1, shq: 1, lod: 1, trees: .55, grass: .25, dots: 160, lens: 0 },
  medium: { name: 'Средняя', lines: 900, floor: .6, msaa: 0, refl: .4, taps: 7, cube: 128, faces: 2, cubeEvery: 1, shadow: 1536, far: 1024, bloom: 5, blur: 6, vol: 0, rain: 3000, cones: true, detail: 0, heads: 2, cars: 5, rings: 2, shq: 1, lod: 1, trees: .8, grass: .5, dots: 260, lens: 0 },
  high: { name: 'Высокая', lines: 1080, floor: .7, msaa: 4, refl: .5, taps: 11, cube: 256, faces: 3, cubeEvery: 1, shadow: 2048, far: 1536, bloom: 6, blur: 10, vol: 14, rain: 6000, cones: true, detail: 1, heads: 3, cars: 8, rings: 3, shq: 2, lod: 0, trees: 1, grass: .8, dots: 420, lens: 1 },
  ultra: { name: 'Предел', lines: 2160, floor: 1, msaa: 4, refl: .75, taps: 15, cube: 256, faces: 6, cubeEvery: 1, shadow: 3072, far: 2048, bloom: 6, blur: 16, vol: 26, rain: 9000, cones: true, detail: 1, heads: 3, cars: 8, rings: 3, shq: 2, lod: 0, trees: 1, grass: 1, dots: 600, lens: 1 },
};
const HALF = { type: T3.HalfFloatType, minFilter: T3.LinearFilter, magFilter: T3.LinearFilter, depthBuffer: false };

export class Stage {
  constructor(canvas) {
    const R = this.R = new T3.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }); R.outputColorSpace = T3.LinearSRGBColorSpace; R.toneMapping = T3.NoToneMapping; R.autoClear = false; R.info.autoReset = false;
    const gl = this.gl = R.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'); this.gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''; if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('Видеокарта не умеет рисовать в HDR');
    this.scene = new T3.Scene(); this.scene.matrixWorldAutoUpdate = true; this.camera = new T3.PerspectiveCamera(60, 16 / 9, .12, 1800); this.camera.layers.enable(3); this.mirror = new T3.PerspectiveCamera(); this.mirror.layers.set(1); this.shift = new T3.Matrix4();
    U.tNoise.value = noiseTexture(); this.scale = 1; this.times = []; this.frame = 0; this.shutter = .5; this.look = { ev: 1, bloom: 1, grade: 'night' }; this.speed = 0; this.flash = 0;
    this.blank = new T3.CubeTexture(Array.from({ length: 6 }, () => { const c = document.createElement('canvas'); c.width = c.height = 1; return c; })); this.blank.needsUpdate = true; this.last = new T3.Matrix4(); this.fresh = 2; this.buildPost();
  }
  buildPost() {
    this.down = screen(`uniform sampler2D t;uniform vec2 px;uniform float first;void main(){vec3 a=texture(t,uv).rgb*.125;for(int i=0;i<4;i++){vec2 s=vec2(i&1,i>>1)*2.-1.;a+=texture(t,uv+s*px).rgb*.125+texture(t,uv+s*px*2.).rgb*.03125+texture(t,uv+vec2(s.x*float(1-(i>>1)),s.y*float(i>>1))*px*2.).rgb*.0625;}if(first>.5){float l=max(a.r,max(a.g,a.b));a=min(a,vec3(40.));a*=smoothstep(.35,2.2,l)*.9+.02;}frag=vec4(max(a,0.),1.);}`, { t: { value: null }, px: { value: new T3.Vector2() }, first: { value: 0 } });
    this.up = screen(`uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec3 a=texture(t,uv).rgb*4.;for(int i=0;i<4;i++){vec2 s=vec2(i&1,i>>1)*2.-1.;a+=texture(t,uv+s*px).rgb+texture(t,uv+vec2(s.x*float(1-(i>>1)),s.y*float(i>>1))*px).rgb*2.;}frag=vec4(texture(b,uv).rgb+a/16.*k,1.);}`, { t: { value: null }, b: { value: null }, px: { value: new T3.Vector2() }, k: { value: 1 } });
    // смаз: точка кадра знает, где она была кадр назад; сам игрок остаётся резким
    this.blur = screen(`uniform sampler2D t,z;uniform mat4 back;uniform float shut;uniform vec2 res;void main(){vec4 c=texture(t,uv);if(c.a<.05){frag=c;return;}float d=texture(z,uv).r;vec4 q=back*vec4(vec3(uv,d)*2.-1.,1.);vec2 v=(uv-(q.xy/q.w*.5+.5))*shut*c.a;float l=length(v*vec2(res.x/res.y,1.));if(l<.0012){frag=c;return;}v*=min(1.,.075/l);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 s=c.rgb;float w=1.;for(int i=0;i<N;i++){float k=(float(i)+j)/float(N)-.5;vec4 e=textureLod(t,uv+v*k,0.);float m=step(.05,e.a);s+=min(e.rgb,vec3(30.))*m;w+=m;}frag=vec4(s/w,c.a);}`, { t: { value: null }, z: { value: null }, back: { value: new T3.Matrix4() }, shut: { value: .5 }, res: { value: new T3.Vector2() } }, { N: 8 });
    this.final = screen(`uniform sampler2D t,b,rays,tN;uniform vec2 res,src;uniform float ev,bk,T,spd,lens,night,rk,flash;uniform vec3 fade;
vec3 aces(vec3 x){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(B*x,0.,1.);}
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){vec2 u=uv,c=uv-.5;
if(lens>.5){/* редкие капли на стекле камеры, сползают и преломляют */vec2 g=uv*vec2(res.x/res.y,1.)*7.;g.y+=T*.02;vec2 i=floor(g);float r=h(i),l=fract(T*.05+r);if(r>.87){vec2 o=vec2(h(i+3.),h(i+7.)-.25*l)*.6+.2,d=fract(g)-o;float R=.05+.09*h(i+5.),q=length(d*vec2(1.,.85));if(q<R)u-=d*(1.-q/R)*.11*smoothstep(0.,.1,l)*smoothstep(1.,.7,l);}}
float e=dot(c,c);vec2 ca=c*e*(.0035+.006*spd);vec3 x;vec2 px=1./src;
#ifdef FXAA
{vec3 L=vec3(.299,.587,.114);
#define S(o) (texture(t,u+(o)*px).rgb)
#define Y(q) dot(q/(1.+q),L)
vec3 m=S(vec2(0.));float a1=Y(S(vec2(-1.,-1.))),b1=Y(S(vec2(1.,-1.))),c1=Y(S(vec2(-1.,1.))),d1=Y(S(vec2(1.,1.))),m1=Y(m),lo=min(m1,min(min(a1,b1),min(c1,d1))),hi=max(m1,max(max(a1,b1),max(c1,d1)));if(hi-lo<max(.02,hi*.1))x=m;else{vec2 d=vec2(-((a1+b1)-(c1+d1)),(a1+c1)-(b1+d1));float rd=max((a1+b1+c1+d1)*.03125,.0078);d=clamp(d/(min(abs(d.x),abs(d.y))+rd),-6.,6.);vec3 A=.5*(S(d*-.1667)+S(d*.1667)),B=A*.5+.25*(S(d*-.5)+S(d*.5));float q=Y(B);x=q<lo||q>hi?A:B;}}
#else
x=vec3(texture(t,u-ca).r,texture(t,u).g,texture(t,u+ca).b);
#endif
/* чуть резче после растягивания */
vec3 nb=(texture(t,u+vec2(px.x,0.)).rgb+texture(t,u-vec2(px.x,0.)).rgb+texture(t,u+vec2(0.,px.y)).rgb+texture(t,u-vec2(0.,px.y)).rgb)*.25;x=max(x+clamp(x-nb,-.12*x,.12*x)*.7,0.);
x+=texture(rays,u).rgb*rk;x+=texture(b,u).rgb*bk;x*=ev*(1.-e*(.75+.35*spd));x=aces(x);
float y=dot(x,vec3(.2126,.7152,.0722));x=mix(vec3(y),x,mix(1.1,1.16,night));vec3 cold=mix(vec3(.012,.014,.012),vec3(.004,.012,.03),night),hot=mix(vec3(1.03,1.,.95),vec3(1.03,1.,.97),night);x=x*hot+cold*pow(1.-y,4.);x=mix(x,x*x*(3.-2.*x),mix(.3,.22,night));
x=pow(max(x,0.),vec3(1./2.2));x+=(h(uv*res+fract(T)*91.)-.5)*(.022*(1.-y)+.006);x=mix(x,vec3(1.),flash);frag=vec4(mix(fade,x,1.),1.);}`, { t: { value: null }, b: { value: null }, rays: { value: null }, tN: U.tNoise, res: { value: new T3.Vector2() }, src: { value: new T3.Vector2() }, ev: { value: 1 }, bk: { value: .1 }, T: U.uT, spd: { value: 0 }, lens: { value: 0 }, night: { value: 1 }, rk: { value: 0 }, flash: { value: 0 }, fade: { value: new T3.Vector3() } });
  }
  setQuality(id) {
    const q = this.q = QUALITY[id]; this.level = id; setDefines({ HEADN: q.heads, CARN: q.cars, SHQ: q.shq, TAPS: q.taps, DETAIL: q.detail, RINGS: q.rings, ...(q.vol ? { VOL: q.vol } : {}) });
    this.blur.material.defines = { N: Math.max(1, q.blur) }; this.blur.material.needsUpdate = true; this.final.material.defines = q.msaa ? {} : { FXAA: 1 }; this.final.material.needsUpdate = true; this.scale = 1; this.times.length = 0;
    if (this.cube) this.cube.dispose(); this.cube = new T3.WebGLCubeRenderTarget(q.cube, { type: T3.HalfFloatType, generateMipmaps: true, minFilter: T3.LinearMipmapLinearFilter, magFilter: T3.LinearFilter }); this.eye = new T3.CubeCamera(.4, 900, this.cube); this.eye.layers.set(2); this.eye.children.forEach(c => c.layers.set(2)); this.eye.coordinateSystem = this.R.coordinateSystem; this.eye.updateCoordinateSystem(); U.tEnv.value = this.cube.texture; this.face = 0; this.fresh = 2; this.resize(true); if (this.onQuality) this.onQuality(q, id);
  }
  resize(force) {
    const w = innerWidth, h = innerHeight, q = this.q, lines = Math.min(h * Math.min(devicePixelRatio || 1, 2), q.lines), H = Math.round(lines / 2) * 2, W = Math.round(H * w / h / 2) * 2; if (!force && W === this.W && H === this.H && this.made === this.scale) return; this.W = W; this.H = H; this.made = this.scale; this.R.setSize(W, H, false);
    const rw = this.rw = Math.max(64, Math.round(W * this.scale / 2) * 2), rh = this.rh = Math.max(64, Math.round(H * this.scale / 2) * 2); for (const k of ['hdr', 'soft', 'refl']) if (this[k]) { if (this[k].depthTexture) this[k].depthTexture.dispose(); this[k].dispose(); this[k] = null; } (this.chain || []).flat().forEach(t => t.dispose());
    const depth = new T3.DepthTexture(rw, rh, T3.UnsignedIntType); this.hdr = new T3.WebGLRenderTarget(rw, rh, { ...HALF, depthBuffer: true, depthTexture: depth, samples: q.msaa }); if (q.blur) this.soft = new T3.WebGLRenderTarget(rw, rh, HALF);
    this.refl = new T3.WebGLRenderTarget(Math.round(rw * q.refl), Math.round(rh * q.refl), { ...HALF, depthBuffer: true, generateMipmaps: true, minFilter: T3.LinearMipmapLinearFilter }); this.chain = []; for (let i = 0, a = rw >> 1, b = rh >> 1; i < q.bloom && b > 6; i++, a >>= 1, b >>= 1) this.chain.push([new T3.WebGLRenderTarget(a, b, HALF), new T3.WebGLRenderTarget(a, b, HALF)]);
    this.camera.aspect = w / h; this.fresh = 2; if (this.onSize) this.onSize(rw, rh);
  }
  /** Камера под дорогой смотрит вверх на тот же мир */
  reflect() {
    const c = this.camera, m = this.mirror, d = new T3.Vector3(); c.getWorldDirection(d); m.position.set(c.position.x, -c.position.y, c.position.z); m.up.set(0, 1, 0).applyQuaternion(c.quaternion); m.up.y *= -1; m.lookAt(m.position.x + d.x, m.position.y - d.y, m.position.z + d.z); m.projectionMatrix.copy(c.projectionMatrix); m.projectionMatrixInverse.copy(c.projectionMatrixInverse); m.updateMatrixWorld(true); this.shift.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse); return this.shift;
  }
  pass(to, camera, pass) { const R = this.R; U.uPass.value = pass; R.setRenderTarget(to); R.clear(true, true, false); R.render(this.scene, camera); U.uPass.value = 0; }
  render(t, world) {
    const R = this.R, q = this.q, c = this.camera; this.frame++; U.uT.value = t; R.info.reset(); c.updateProjectionMatrix(); c.updateMatrixWorld(true); this.scene.updateMatrixWorld(); U.uRes.value.set(this.rw, this.rh); U.uEye.value.copy(c.position);
    if (world.shadows) world.shadows.render(R, c, this.focus);
    // окружение снимается по одной-шести граням за кадр
    if (this.focus && (this.fresh || this.frame % q.cubeEvery === 0)) { const hide = this.hidden; if (hide) hide.visible = false; if (this.fresh || this.face === 0) { this.eye.position.copy(this.focus); this.eye.updateMatrixWorld(true); } const n = this.fresh ? 6 : q.faces, tex = this.cube.texture; tex.generateMipmaps = false; U.uPass.value = 2; U.tEnv.value = this.blank; for (let i = 0; i < n; i++) { tex.generateMipmaps = this.face === 5; R.setRenderTarget(this.cube, this.face); R.clear(true, true, false); R.render(this.scene, this.eye.children[this.face]); this.face = (this.face + 1) % 6; } U.uPass.value = 0; U.tEnv.value = tex; if (hide) hide.visible = true; }
    if (world.mirror && world.mirror.visible !== false) { const m = this.reflect(); world.roadMaterial.uniforms.uReflM.value.copy(m); this.pass(this.refl, this.mirror, 1); world.roadMaterial.uniforms.tRefl.value = this.refl.texture; }
    this.pass(this.hdr, c, 0);
    const now = new T3.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); let src = this.hdr.texture;
    if (q.blur && this.soft) { const u = this.blur.uniforms; u.t.value = src; u.z.value = this.hdr.depthTexture; u.back.value.copy(this.fresh ? now : this.last).multiply(now.clone().invert()); u.shut.value = this.shutter; u.res.value.set(this.rw, this.rh); this.blur.draw(R, this.soft); src = this.soft.texture; } this.last.copy(now);
    const f = this.final.uniforms; if (world.rays && q.vol) { f.rays.value = world.rays.draw(R, this.hdr.depthTexture, now); f.rk.value = 1; } else { f.rays.value = this.chain[0][0].texture; f.rk.value = 0; }
    let from = src, sw = this.rw, sh = this.rh; const d = this.down.uniforms, u = this.up.uniforms; this.chain.forEach(([a], i) => { d.t.value = from; d.px.value.set(1 / sw, 1 / sh); d.first.value = i ? 0 : 1; this.down.draw(R, a); from = a.texture; sw = a.width; sh = a.height; }); let top = this.chain[this.chain.length - 1][0]; for (let i = this.chain.length - 2; i >= 0; i--) { const [a, b] = this.chain[i]; u.t.value = top.texture; u.b.value = a.texture; u.px.value.set(1 / top.width, 1 / top.height); u.k.value = .92; this.up.draw(R, b); top = b; }
    const L = this.look; f.t.value = src; f.b.value = top.texture; f.res.value.set(this.W, this.H); f.src.value.set(this.rw, this.rh); f.ev.value = L.ev; f.bk.value = L.bloom * .085; f.spd.value = this.speed; f.lens.value = q.lens && U.uRain.value > .2 ? 1 : 0; f.night.value = L.grade === 'night' ? 1 : 0; f.flash.value = this.flash; this.final.draw(R, null); if (this.fresh) this.fresh--;
  }
  /** Сколько точек кадра не числа: одна такая точка смазом превращается в белую черту. Нужно проверкам */
  /** Одинокие слепящие точки на машине игрока: яркая точка, вокруг которой в двух шагах темно */
  specks() { const w = this.rw, h = this.rh, d = new Uint16Array(w * h * 4), f = T3.DataUtils.fromHalfFloat; this.R.readRenderTargetPixels(this.hdr, 0, 0, w, h, d); const v = (x, y) => { const k = (y * w + x) * 4; return Math.max(f(d[k]), f(d[k + 1]), f(d[k + 2])); }; let n = 0; for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) { if (f(d[(y * w + x) * 4 + 3]) > .02) continue; const a = v(x, y); if (a < 2) continue; let m = 0; for (const [i, j] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2]]) m += v(x + i, y + j) / 8; if (a > m * 7) n++; } return n; }
  broken() { const d = new Uint16Array(this.rw * this.rh * 4); this.R.readRenderTargetPixels(this.hdr, 0, 0, this.rw, this.rh, d); let n = 0; for (let i = 0; i < d.length; i++) if (i % 4 < 3 && (d[i] & 0x7c00) === 0x7c00) n++; return n; }
  /** Разрешение подстраивается под частоту: сначала оно, и только потом уровень. ms: сколько занял кадр */
  pace(ms, target = 1000 / 58) {
    const L = this.times; L.push(ms); if (L.length < 45) return null; const s = L.slice().sort((a, b) => a - b), mid = s[22]; L.length = 0; const was = this.scale;
    if (mid > target * 1.13) this.scale = Math.max(this.q.floor, this.scale * clamp(Math.sqrt(target / mid), .8, .96)); else if (mid < target * .99 && s[40] < target * 1.25) this.scale = Math.min(1, this.scale + .025); if (Math.abs(this.scale - was) > .012) this.resize(true); else this.scale = was; return { mid, bad: s[40], floor: this.scale <= this.q.floor + .01 };
  }
}
/** С какого уровня начать: по имени видеокарты */
export const guess = gpu => { const g = gpu.toLowerCase(); if (/swiftshader|llvmpipe|basic render/.test(g)) return 'low'; if (/rtx\s*(a?[3-9]0\d\d|a[2-9]000)|rx\s*[67]\d00|m[1-9]\s*(pro|max|ultra)|arc\s*[ab]7/.test(g)) return 'ultra'; if (/rtx|gtx\s*1[06][678]|radeon pro|apple m[2-9]|apple gpu|arc/.test(g) && !/mobile/.test(g)) return 'high'; if (/gtx|iris|apple|vega|radeon|780m|680m|quadro/.test(g)) return 'medium'; return 'low'; };
