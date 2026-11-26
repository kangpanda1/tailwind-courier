// The camera: three rigs that follow the aircraft without fighting the pilot. Chase sits behind
// and above and only partly rolls with the bank (a fully-rolling chase is nauseating), cockpit is
// bolted to the airframe so the world rolls exactly as the plane does (that is the instrument
// flying view), and external orbits wide to show the whole plane against the coast. Positions are
// critically damped toward their rig's target each frame, so switching views glides rather than
// snaps, and the camera never lags enough to fight a quick input.
import * as THREE from '../vendor/three.module.min.js';
import { CAMERA } from './config.js';
import { bodyAxes } from './flight-model.js';

export const CAM_CHASE = 'chase';
export const CAM_COCKPIT = 'cockpit';
export const CAM_EXTERNAL = 'external';
export const CAM_MODES = [CAM_CHASE, CAM_COCKPIT, CAM_EXTERNAL];

const WORLD_UP = new THREE.Vector3(0, 1, 0);

export function createCamera(camera) {
  let mode = CAM_CHASE;
  let orbit = 0;
  let framing = null;          // per-shot chase framing override, or null for the game default
  let heightAt = null;         // world ground height, set once the world exists
  const smoothPos = new THREE.Vector3();
  const smoothTarget = new THREE.Vector3();
  const smoothUp = new THREE.Vector3(0, 1, 0);
  let primed = false;

  function axesOf(s) {
    const a = bodyAxes(s.yaw, s.pitch, s.roll);
    return {
      f: new THREE.Vector3(a.fx, a.fy, a.fz),
      u: new THREE.Vector3(a.ux, a.uy, a.uz),
      r: new THREE.Vector3(a.rx, a.ry, a.rz),
    };
  }

  function desired(s, dt) {
    const pos = new THREE.Vector3(s.x, s.y, s.z);
    const { f, u, r } = axesOf(s);
    if (mode === CAM_COCKPIT) {
      const o = CAMERA.cockpit.offset;
      const p = pos.clone().addScaledVector(f, o[2]).addScaledVector(u, o[1]).addScaledVector(r, o[0]);
      const t = p.clone().addScaledVector(f, CAMERA.cockpit.look).addScaledVector(u, -0.4);
      return { p, t, up: u.clone(), damp: CAMERA.cockpit.damp };
    }
    if (mode === CAM_EXTERNAL) {
      // A shot that pins an orbit wants a static camera, so only the free-look game view drifts.
      if (!framing) orbit += dt * 0.25;
      const e = framing || CAMERA.external;
      const dir = new THREE.Vector3(Math.cos(orbit), 0, Math.sin(orbit));
      const p = pos.clone().addScaledVector(dir, e.dist).addScaledVector(WORLD_UP, e.height)
        .addScaledVector(f, e.push || 4);
      return { p, t: pos.clone().addScaledVector(f, 2), up: WORLD_UP.clone(), damp: e.damp || 4 };
    }
    // Chase. A shot may override the framing to bring the airframe larger into frame.
    const c = framing || CAMERA.chase;
    const up = WORLD_UP.clone().lerp(u, 0.35).normalize();
    const p = pos.clone().addScaledVector(f, -c.dist).addScaledVector(up, c.height);
    const t = pos.clone().addScaledVector(f, c.look);
    return { p, t, up, damp: c.damp };
  }

  function update(dt, s) {
    const d = desired(s, dt);
    // A shot may narrow the lens: a longer focal length pulls the backdrop in and lets the airframe
    // fill the frame from a safe distance, instead of crowding it inside the cockpit canopy.
    const wantFov = framing && framing.fov ? framing.fov : CAMERA.fov;
    if (Math.abs(camera.fov - wantFov) > 1e-3) { camera.fov = wantFov; camera.updateProjectionMatrix(); }
    if (!primed) { smoothPos.copy(d.p); smoothTarget.copy(d.t); smoothUp.copy(d.up); primed = true; }
    const k = 1 - Math.exp(-d.damp * dt);
    smoothPos.lerp(d.p, k);
    smoothTarget.lerp(d.t, k);
    smoothUp.lerp(d.up, k).normalize();
    // Never let terrain come between the lens and the subject. The old clamp compared the camera to
    // the nine points of a 64 m square around it, but a strip cut into a hillside has a blend bulge
    // just outside the pad: the clamp hiked the camera 17 m up and the hill it fled still filled the
    // forward view. Sampling the target-to-camera segment instead bounds exactly the ground that can
    // occlude, and keeps the rig as low as the line of sight allows. Cockpit view is bolted to the
    // airframe and must not be moved.
    if (heightAt && mode !== CAM_COCKPIT) {
      let need = -Infinity;
      for (let i = 0; i <= 8; i += 1) {
        const t = i / 8;
        const sx = smoothTarget.x + (smoothPos.x - smoothTarget.x) * t;
        const sz = smoothTarget.z + (smoothPos.z - smoothTarget.z) * t;
        need = Math.max(need, heightAt(sx, sz) + 1.5);
      }
      if (smoothPos.y < need) smoothPos.y = need;
    }
    camera.position.copy(smoothPos);
    camera.up.copy(smoothUp);
    camera.lookAt(smoothTarget);
  }

  function reset(s) { primed = false; void s; }
  function cycle() { mode = CAM_MODES[(CAM_MODES.indexOf(mode) + 1) % CAM_MODES.length]; return mode; }

  return {
    update, reset, cycle,
    setMode(m) { mode = m; primed = false; },
    setFraming(f) { framing = f; primed = false; },
    setHeightAt(fn) { heightAt = fn; },
    get mode() { return mode; },
    setOrbit(a) { orbit = a; },
  };
}
