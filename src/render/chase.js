// Камера за машиной: тянется, но не приклеена; на скорости дальше и шире, у мотоцикла немного ложится вместе с ним.
import * as T3 from 'three';
import { clamp, lerp, ease, angle, smooth } from '../game/math.js';
export const VIEWS = [{ name: 'Сзади', back: 5.1, up: 1.72, look: 1.02, fov: 62 }, { name: 'Дальше', back: 7.6, up: 2.7, look: 1.1, fov: 58 }, { name: 'С капота', back: -.55, up: 1.06, look: 1.0, fov: 74, hood: true }];
export function makeChase(camera) {
  const C = { view: 0, h: null, dist: 5, shake: 0, roll: 0, fov: 62, y: 0, t: 0 }, at = new T3.Vector3();
  C.update = (o, dt, { back = false, boost = false, count = 0 } = {}) => {
    const V = VIEWS[C.view], bike = o.spec.kind === 'bike', v = clamp(o.u / 70), way = o.u > 4 ? Math.atan2(o.vx, o.vz) : o.h, aim = o.h + angle(way - o.h) * (.55 + .25 * clamp(Math.abs(o.slip) * 3 - .4)); C.t += dt; if (C.h === null) { C.h = aim; C.y = o.y; } C.h = C.h + angle(aim - C.h) * (1 - Math.exp(-(V.hood ? 40 : 7.5) * dt)); C.y = V.hood ? o.y : ease(C.y, o.y, 14, dt); C.dist = ease(C.dist, V.back * (bike ? .8 : 1) * (1 + (V.hood ? 0 : .1 * v + (boost ? .1 : 0) - o.ax * .004)), 5, dt); C.shake = Math.max(C.shake * Math.exp(-6 * dt), o.hit * .5, o.land * .35, v > .55 ? (v - .55) * .05 : 0, o.surface ? v * .1 : 0, o.scrape * .06);
    const h = V.hood ? o.h : back ? C.h + Math.PI : C.h, s = Math.sin(h), c = Math.cos(h), k = C.shake, n = f => Math.sin(C.t * f) * .6 + Math.sin(C.t * f * 1.73 + 1) * .4, up = V.up * (bike && !V.hood ? .94 : 1) + (V.hood && bike ? .32 : 0), side = V.hood && bike ? o.lean * .34 : bike ? o.lean * .22 : -o.r * .12;
    // перед стартом камера облетает машину и садится за ней
    const w = V.hood || back ? 0 : 1 - smooth((count + 3.6) / 2.5); if (w > 0) { const f = h + w * 2.5, r = C.dist + w * 1.1, hi = lerp(up, .75, w); camera.position.set(o.x - Math.sin(f) * r, C.y + hi, o.z - Math.cos(f) * r); at.set(o.x + s * 9 * (1 - w), C.y + lerp(V.look, .6, w), o.z + c * 9 * (1 - w)); camera.up.set(0, 1, 0); camera.lookAt(at); camera.fov = C.fov = lerp(V.fov, 44, w); return C; }
    camera.position.set(o.x - s * C.dist + c * side + n(31) * k * .16, C.y + up + n(37) * k * .13, o.z - c * C.dist - s * side + n(29) * k * .16); at.set(o.x + s * 9 + c * side * .3, C.y + V.look * (V.hood ? up : 1) + (V.hood ? (o.pitch - (o.wheelie || 0)) * -9 : 0), o.z + c * 9 - s * side * .3); camera.up.set(0, 1, 0); camera.lookAt(at);
    C.roll = ease(C.roll, bike ? o.lean * (V.hood ? .72 : .2) : clamp(-o.r * .02, -.03, .03), 8, dt); camera.rotateZ(C.roll * (back ? -1 : 1)); C.fov = ease(C.fov, V.fov + 15 * v * v + (boost ? 8 : 0), 4, dt); camera.fov = C.fov; return C;
  };
  C.cut = () => { C.h = null; }; return C;
}
