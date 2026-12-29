// Клавиатура, геймпад и пальцы сводятся к одному: руль -1..1 (плюс влево), газ, тормоз, ручник, форсаж.
import { clamp } from './game/math.js';

const KEYS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hand', ShiftLeft: 'boost', ShiftRight: 'boost', KeyB: 'back' };
const ONCE = { KeyC: 'view', KeyR: 'reset', Escape: 'pause', KeyP: 'pause', KeyM: 'mute', Enter: 'ok' };
const dead = v => Math.abs(v) < .12 ? 0 : (v - Math.sign(v) * .12) / .88;

/** tell(name): разовые нажатия (вид, пауза, назад на дорогу). Пока playing() ложно, клавиши остаются странице */
export function makeInput(tell, playing) {
  const down = new Set(), touch = { left: 0, right: 0, brake: 0, hand: 0, boost: 0, on: false }, was = {}, out = { steer: 0, throttle: 0, brake: 0, hand: 0, boost: false, back: false };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const once = ONCE[e.code], key = KEYS[e.code]; if (once && !e.repeat) tell(once, e); if (!playing() || !key) return; down.add(key + e.code); e.preventDefault();
  });
  addEventListener('keyup', e => { const key = KEYS[e.code]; if (key) down.delete(key + e.code); });
  addEventListener('blur', () => { down.clear(); tell('blur'); });
  const held = k => { for (const q of down) if (q.startsWith(k)) return 1; return 0; };
  const pad = () => { for (const p of navigator.getGamepads?.() || []) if (p?.connected && p.buttons.length > 9) return p; return null; };
  return {
    touch, out, clear() { down.clear(); },
    /** Раз в кадр */
    read() {
      const p = pad(), b = i => p?.buttons[i]?.value || 0, press = (name, v) => { if (v > .5 && !was[name]) tell(name); was[name] = v > .5; };
      let steer = held('left') - held('right') + touch.left - touch.right, gas = held('gas'), brake = Math.max(held('brake'), touch.brake), hand = Math.max(held('hand'), touch.hand), boost = held('boost') || touch.boost, back = held('back');
      if (touch.on && !brake) gas = 1; // на телефоне газ держит сама машина: пальцам хватает руля и тормоза
      if (p) {
        steer += -dead(p.axes[0] || 0) + b(14) - b(15); gas = Math.max(gas, b(7)); brake = Math.max(brake, b(6)); hand = Math.max(hand, b(2), b(1)); boost ||= b(0) > .5 || b(5) > .5; back ||= b(4) > .5; press('view', b(3)); press('pause', b(9)); press('reset', b(8)); press('ok', b(0)); press('up', b(12)); press('downward', b(13)); press('prev', b(14)); press('next', b(15));
      }
      out.steer = clamp(steer, -1, 1); out.throttle = clamp(gas); out.brake = clamp(brake); out.hand = hand > .5 ? 1 : 0; out.boost = !!boost; out.back = !!back; return out;
    },
    /** Толчок в руки, если геймпад умеет */
    rumble(k, ms = 180) { pad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(k), weakMagnitude: clamp(k * .7) }).catch?.(() => {}); },
  };
}
