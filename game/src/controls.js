// Input: the pilot's hands. Keyboard (and mouse wheel) drive a spring-loaded virtual stick — the
// elevator, aileron and rudder deflect while a key is held and self-centre when it is let go, and
// the throttle is set and stays. Discrete keys cycle the camera, drop flaps, trim to the current
// attitude, auto-level the wings, and restart the sortie. Everything keys off event.code so it is
// layout-independent and can be driven synthetically for a play-test.
import { CONTROLS } from './config.js';

export const ACTION_NONE = 0;
export const ACTION_CAMERA = 1;
export const ACTION_FLAP = 2;
export const ACTION_TRIM = 4;
export const ACTION_LEVEL = 8;
export const ACTION_RESTART = 16;

const HOLD_PITCH = new Set(['ArrowUp', 'ArrowDown']);
const HOLD_ROLL = new Set(['ArrowLeft', 'ArrowRight']);

export function createControls(target) {
  const held = new Set();
  let actions = ACTION_NONE;
  let enabled = true;

  const input = { throttle: 0.65, elevator: 0, aileron: 0, rudder: 0, flaps: 0 };
  let flaps = 0;

  function cycleFlaps() { flaps = flaps === 0 ? 0.5 : flaps === 0.5 ? 1 : 0; input.flaps = flaps; }

  function down(e) {
    if (!enabled) return;
    const c = e.code;
    if (HOLD_PITCH.has(c) || HOLD_ROLL.has(c) || c === 'KeyW' || c === 'KeyS'
      || c === 'KeyA' || c === 'KeyD' || c === 'KeyQ' || c === 'KeyE' || c === 'Space') {
      e.preventDefault();
    }
    if (held.has(c)) return;
    held.add(c);
    if (c === 'KeyC') actions |= ACTION_CAMERA;
    else if (c === 'KeyF') { cycleFlaps(); actions |= ACTION_FLAP; }
    else if (c === 'KeyT') actions |= ACTION_TRIM;
    else if (c === 'KeyR') actions |= ACTION_RESTART;
  }
  function up(e) { held.delete(e.code); }
  function wheel(e) {
    if (!enabled) return;
    input.throttle = Math.max(0, Math.min(1, input.throttle - Math.sign(e.deltaY) * 0.06));
    e.preventDefault();
  }
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  target.addEventListener('wheel', wheel, { passive: false });
  window.addEventListener('blur', () => held.clear());

  function heldAny(...codes) { for (const c of codes) if (held.has(c)) return true; return false; }
  function signOf(negCodes, posCodes) {
    return (heldAny(...posCodes) ? 1 : 0) - (heldAny(...negCodes) ? 1 : 0);
  }

  // Integrate the stick toward the held command, and self-centre faster when released.
  function update(dt) {
    const pitch = signOf(['ArrowDown'], ['ArrowUp']);      // Up = pull back = nose up
    const roll = signOf(['ArrowLeft', 'KeyA'], ['ArrowRight', 'KeyD']);
    const rudder = signOf(['KeyQ'], ['KeyE']);

    input.elevator = approach(input.elevator, pitch, CONTROLS.pitchRate * 3.2, dt, 6);
    input.aileron = approach(input.aileron, roll, CONTROLS.rollRate * 3.2, dt, 7);
    input.rudder = approach(input.rudder, rudder, CONTROLS.rudderRate * 3.2, dt, 6);

    const thr = signOf(['KeyS'], ['KeyW']);
    input.throttle = Math.max(0, Math.min(1, input.throttle + thr * CONTROLS.throttleRate * dt));

    // Holding Space eases the controls back to neutral (a trim-and-level button for beginners).
    if (held.has('Space')) {
      input.aileron = approach0(input.aileron, 4 * dt);
      input.elevator = approach0(input.elevator, 4 * dt);
    }
  }

  function approach(cur, targetv, rate, dt, release) {
    const step = rate * dt;
    if (targetv === 0) return approach0(cur, release * dt);
    if (cur < targetv) return Math.min(targetv, cur + step);
    if (cur > targetv) return Math.max(targetv, cur - step);
    return cur;
  }
  function approach0(cur, mag) {
    if (Math.abs(cur) <= mag) return 0;
    return cur - Math.sign(cur) * mag;
  }

  function setFlaps(v) { flaps = Math.max(0, Math.min(1, v)); input.flaps = flaps; }
  return {
    input,
    get flaps() { return flaps; },
    update,
    takeActions() { const a = actions; actions = ACTION_NONE; return a; },
    setEnabled(v) { enabled = v; if (!v) held.clear(); },
    dispose() {
      target.removeEventListener('keydown', down);
      target.removeEventListener('keyup', up);
      target.removeEventListener('wheel', wheel);
    },
  };
}

/** The control legend the HUD and briefing show. */
export const CONTROL_HELP = [
  ['↑ / ↓', 'elevator'],
  ['← / →', 'ailerons'],
  ['Q / E', 'rudder'],
  ['W / S', 'throttle'],
  ['F', 'flaps'],
  ['T', 'trim'],
  ['Space', 'auto-level'],
  ['C', 'camera'],
  ['R', 'restart'],
];
