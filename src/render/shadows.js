// Тени от солнца: ближняя карта едет за машиной, дальняя накрывает весь лес и считается один раз.
import * as T3 from 'three';
import { U, screen } from './gpu.js';

const target = n => { const d = new T3.DepthTexture(n, n, T3.UnsignedIntType); d.compareFunction = T3.LessEqualCompare; d.minFilter = d.magFilter = T3.LinearFilter; return new T3.WebGLRenderTarget(n, n, { depthTexture: d, depthBuffer: true, generateMipmaps: false }); };
const BIAS = new T3.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
/** center и span: что накрывает дальняя карта */
export function makeShadows(scene, { center, span, dir }) {
  const sun = new T3.Vector3(...dir).normalize(), cams = [new T3.OrthographicCamera(), new T3.OrthographicCamera()]; let maps = [null, null], size = [0, 0], old = true; cams.forEach(c => c.layers.set(4));
  const aim = (c, at, w, h, back, front) => { c.left = -w; c.right = w; c.top = h; c.bottom = -h; c.near = 1; c.far = back + front; c.position.copy(at).addScaledVector(sun, back); c.up.set(0, 1, 0); c.lookAt(at); c.updateProjectionMatrix(); c.updateMatrixWorld(true); };
  const X = new T3.Vector3(), Y = new T3.Vector3(), Z = new T3.Vector3(), P = new T3.Vector3(), ahead = new T3.Vector3();
  const shoot = (R, i) => { U.tSh0.value = U.tSh1.value = null; U.uPass.value = 3; const auto = R.autoClear; R.setRenderTarget(maps[i]); R.clear(true, true, false); R.render(scene, cams[i]); R.autoClear = auto; U.uPass.value = 0; U.uShM.value[i].copy(BIAS).multiply(cams[i].projectionMatrix).multiply(cams[i].matrixWorldInverse); };
  return {
    focus: null, sun,
    quality(q) { const want = [q.shadow, Math.max(q.far * 2, 2048)]; want.forEach((n, i) => { if (size[i] === n) return; maps[i]?.depthTexture.dispose(); maps[i]?.dispose(); maps[i] = target(n); size[i] = n; if (i) old = true; }); },
    render(R, camera, at) {
      if (old) { old = false; aim(cams[1], center, span, span * .62, 700, 700); shoot(R, 1); }
      camera.getWorldDirection(ahead); ahead.y = 0; ahead.normalize(); P.copy(at || camera.position).addScaledVector(ahead, 13); const half = 25, texel = 2 * half / size[0]; Z.copy(sun); X.set(0, 1, 0).cross(Z).normalize(); Y.copy(Z).cross(X); // место привязано к точкам карты: иначе края теней дрожат
      const a = Math.round(P.dot(X) / texel) * texel, b = Math.round(P.dot(Y) / texel) * texel, c = P.dot(Z); P.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(Z, c); aim(cams[0], P, half, half, 95, 60); shoot(R, 0); U.tSh0.value = maps[0].depthTexture; U.tSh1.value = maps[1].depthTexture;
    },
    free() { maps.forEach(m => { m?.depthTexture.dispose(); m?.dispose(); }); U.tSh0.value = U.tSh1.value = null; },
  };
}
/** Лучи: идём от глаза к точке и спрашиваем карты теней, светло ли в воздухе */
export function makeRays(stage) {
  const pass = screen(`precision highp sampler2DShadow;uniform sampler2D tZ,tNoise;uniform sampler2DShadow tSh0,tSh1;uniform mat4 uShM[2],back;uniform vec3 eye,uSunD,uSunC;uniform float uT,power;void main(){float d=textureLod(tZ,uv,0.).r;vec4 q=back*vec4(vec3(uv,d)*2.-1.,1.);vec3 v=q.xyz/q.w-eye;float l=length(v);v/=l;l=min(l,120.);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float s=0.;for(int i=0;i<N;i++){float k=(float(i)+j)/float(N);float t=l*k*k;vec3 p=eye+v*t;float w=l*2.*k/float(N);vec3 a=(uShM[0]*vec4(p,1.)).xyz;float e;if(all(lessThan(abs(a.xy-.5),vec2(.49)))&&a.z<1.)e=textureLod(tSh0,a,0.);else{a=(uShM[1]*vec4(p,1.)).xyz;e=textureLod(tSh1,a,0.);}float h=exp(-max(p.y-eye.y+1.5,0.)*.07);s+=e*w*h*(.6+.8*textureLod(tNoise,p.xz*.012+vec2(p.y*.03,uT*.006),0.).r);}float m=max(dot(v,uSunD),0.);frag=vec4(uSunC*s*power*(.22+1.1*pow(m,5.)+2.4*pow(m,28.)),1.);}`, { tZ: { value: null }, tNoise: U.tNoise, tSh0: U.tSh0, tSh1: U.tSh1, uShM: U.uShM, back: { value: new T3.Matrix4() }, eye: U.uEye, uSunD: U.uSunD, uSunC: U.uSunC, uT: U.uT, power: { value: .0011 } }, { N: 14 });
  const soft = screen(`uniform sampler2D t;uniform vec2 px;void main(){vec3 s=texture(t,uv).rgb*.25;for(int i=0;i<4;i++){vec2 o=vec2(i&1,i>>1)*2.-1.;s+=texture(t,uv+o*px*1.2).rgb*.125+texture(t,uv+o.yx*vec2(px.x,0.)*2.4*float(i&1)+o*vec2(0.,px.y)*2.4*float(1-(i&1))).rgb*.0625;}frag=vec4(s,1.);}`, { t: { value: null }, px: { value: new T3.Vector2() } });
  const make = () => new T3.WebGLRenderTarget(Math.max(8, stage.rw >> 2), Math.max(8, stage.rh >> 2), { type: T3.HalfFloatType, minFilter: T3.LinearFilter, magFilter: T3.LinearFilter, depthBuffer: false }); let a = null, b = null, n = 0;
  return { pass, draw(R, depth, now) { if (!a || a.width !== Math.max(8, stage.rw >> 2) || a.height !== Math.max(8, stage.rh >> 2)) { a?.dispose(); b?.dispose(); a = make(); b = make(); } if (n !== stage.q.vol) { n = stage.q.vol; pass.material.defines = { N: n }; pass.material.needsUpdate = true; } pass.uniforms.tZ.value = depth; pass.uniforms.back.value.copy(now).invert(); pass.draw(R, a); soft.uniforms.t.value = a.texture; soft.uniforms.px.value.set(1 / a.width, 1 / a.height); soft.draw(R, b); return b.texture; }, free() { a?.dispose(); b?.dispose(); } };
}
