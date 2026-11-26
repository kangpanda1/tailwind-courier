// The flight model: Newtonian point-mass forces plus a rate-commanded attitude, kept in plain
// numbers with no graphics dependency so it can be unit-reasoned about and driven from a scene.
//
// Convention (matches the aircraft mesh and three.js): the nose points toward body -Z, up is body
// +Y, right is body +X. Attitude is yaw (psi, about world up), pitch (theta) and roll (phi), built
// as R = Ry(psi) * Rx(theta) * Rz(phi). Airflow physics produce angle of attack and sideslip from
// the gap between where the nose points and where the plane is actually going, which is what makes
// pulling too hard too slow lead to a real stall.
import { AIRCRAFT as A } from './config.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Body axes from yaw/pitch/roll, computed directly from the Euler product (no matrix objects). */
export function bodyAxes(yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const ct = Math.cos(pitch), st = Math.sin(pitch);
  const cf = Math.cos(roll), sf = Math.sin(roll);
  return {
    fx: -sy * ct, fy: st, fz: -cy * ct,
    ux: -cy * sf + sy * st * cf, uy: ct * cf, uz: sy * sf + cy * st * cf,
    rx: cy * cf + sy * st * sf, ry: ct * sf, rz: -sy * cf + cy * st * sf,
  };
}

/** A fresh aircraft state flying north (-Z) and level at `airspeed` m/s at `alt` metres. */
export function createState(x, y, z, heading, airspeed) {
  const ax = bodyAxes(heading, 0, 0);
  return {
    x, y, z,
    vx: ax.fx * airspeed, vy: 0, vz: ax.fz * airspeed,
    yaw: heading, pitch: 0, roll: 0,
    throttle: 0.65,
    elevatorTrim: 0, aileronTrim: 0, rudderTrim: 0,
    fuel: A.fuelKg,
    damage: 0,
    onGround: false,
    crashed: false,
    time: 0,
    alpha: 0, beta: 0, gLoad: 1, rpm: A.cruiseRpm, propSpin: 0,
  };
}

/**
 * Advance the state by `dt` seconds under the given control inputs.
 * @param controls {throttle, elevator, aileron, rudder, flaps} each roughly [-1,1] (throttle [0,1]).
 * @param terrainHeight the ground height in metres under the aircraft (for ground effect).
 * @returns {stalled, overspeed, flamed} event flags raised by this step.
 */
export function step(s, dt, controls, terrainHeight) {
  if (s.crashed) {
    // A wrecked airframe just falls and spins down; the scene handles the aftermath.
    s.vy -= A.gravity * dt;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    s.roll += 2.2 * dt; s.yaw += 0.8 * dt;
    s.time += dt;
    return { stalled: false, overspeed: false, flamed: false };
  }

  const throttle = clamp(controls.throttle ?? s.throttle, 0, 1);
  s.throttle = throttle;
  const elevator = clamp((controls.elevator ?? 0) + s.elevatorTrim, -1, 1);
  const aileron = clamp((controls.aileron ?? 0) + s.aileronTrim, -1, 1);
  const rudder = clamp((controls.rudder ?? 0) + s.rudderTrim, -1, 1);

  const ax = bodyAxes(s.yaw, s.pitch, s.roll);
  let V = Math.hypot(s.vx, s.vy, s.vz);
  const eps = 0.001;
  if (V < eps) V = eps;

  // Forward airspeed along the nose, angle of attack and sideslip from the velocity triangle.
  const vf = s.vx * ax.fx + s.vy * ax.fy + s.vz * ax.fz;
  const vUp = s.vx * ax.ux + s.vy * ax.uy + s.vz * ax.uz;
  const vRight = s.vx * ax.rx + s.vy * ax.ry + s.vz * ax.rz;
  const alpha = Math.atan2(-vUp, Math.max(vf, 2));
  const beta = Math.asin(clamp(vRight / V, -1, 1));
  s.alpha = alpha; s.beta = beta;

  // Lift coefficient with a smooth post-stall drop-off: attached flow follows the lift curve, then
  // the wing sheds lift as the AoA passes the stall angle, so a hard pull at low speed sinks.
  // Flaps add camber (more lift and more drag) for take-off and landing.
  const flaps = controls.flaps || 0;
  const attached = (A.cl0 + 0.32 * flaps) + A.clSlope * alpha;
  const stallBlend = 1 / (1 + Math.exp((Math.abs(alpha) - A.alphaStall) * 9));
  const cl = attached * (0.42 + 0.58 * stallBlend);

  const q = 0.5 * A.rho * V * V;
  const liftMag = q * cl * A.wingArea;
  // Ground effect: within a wingspan of the surface, lift rises and sink is damped on final.
  const agl = s.y - terrainHeight;
  const ge = agl < 6 ? 1 + 0.55 * (1 - agl / 6) : 1;
  const liftFinal = liftMag * (s.onGround ? 0 : ge);

  const cd = A.parasiteDrag + A.clDrag * cl * cl + 1.4 * beta * beta + 0.03 * flaps;
  const dragMag = q * cd * A.wingArea;

  // Thrust builds with throttle and falls off slightly with airspeed; a slipped or stalled wing
  // and a tail strike sap it. Prop wash and P-factor nudge the yaw the pilot must trim out.
  const thrustMag = throttle * A.maxThrust * clamp(1 - V / (A.vne * 1.6), 0.35, 1) * (1 - 0.5 * (1 - stallBlend) * 0.3);

  // Assemble acceleration: lift along body up, drag opposite the velocity, thrust along the nose,
  // gravity down. Divide aerodynamic forces by the current mass (fuel burns off during the sortie).
  const mass = dryMass() + s.fuel;
  const invV = 1 / V;
  const axSum = (liftFinal * ax.ux - dragMag * s.vx * invV + thrustMag * ax.fx) / mass;
  const aySum = (liftFinal * ax.uy - dragMag * s.vy * invV + thrustMag * ax.fy) / mass - A.gravity;
  const azSum = (liftFinal * ax.uz - dragMag * s.vz * invV + thrustMag * ax.fz) / mass;

  s.gLoad = liftFinal / (mass * A.gravity);

  s.vx += axSum * dt; s.vy += aySum * dt; s.vz += azSum * dt;
  s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;

  // Rate-commanded attitude: control authority scales with airspeed but never dies, so the plane
  // answers at a standstill on the strip and at Vne alike. Aerodynamic tendencies restore the nose
  // and align the tail, which is what turns an over-pull into a recoverable stall rather than a spin.
  const auth = clamp(V / A.cruiseSpeed, 0.32, 1.35);
  const centred = 1 - clamp(Math.abs(aileron) * 3, 0, 1);
  const p = aileron * A.rollAuthority * auth
    - A.levelAssist * s.roll * centred
    + rudder * 0.12 * auth;
  const qq = elevator * A.pitchAuthority * auth
    - A.pitchStatic * alpha * clamp(V / A.cruiseSpeed, 0.5, 1.5);
  const rr = rudder * A.yawAuthority * auth
    + aileron * A.adverseYaw * auth
    - 0.9 * beta * auth
    - throttle * 0.06 * (1 + Math.sin(s.pitch)); // prop torque, worse at high nose-up

  s.roll += p * dt;
  s.pitch = clamp(s.pitch + qq * dt, -1.15, 1.15);
  s.yaw = wrap(s.yaw + rr * dt);

  // Fuel and engine note.
  const burn = A.fuelBurn * throttle * dt * (1 + 0.4 * Math.max(0, s.gLoad - 1));
  s.fuel = Math.max(0, s.fuel - burn);
  const flamed = s.fuel <= 0 && throttle > 0.02;
  const power = flamed ? 0 : throttle;
  s.rpm += ((power * A.maxRpm - s.rpm) * 2.2) * dt;
  s.propSpin += (s.rpm / 60) * Math.PI * 2 * dt;

  s.time += dt;
  const overspeed = V > A.vne;
  return { stalled, overspeed, flamed };
}

function dryMass() { return A.mass - A.fuelKg; }
export function totalMass(s) { return dryMass() + s.fuel; }
export function airspeed(s) { return Math.hypot(s.vx, s.vy, s.vz); }
export function verticalSpeed(s) { return s.vy; }
export function fuelFraction(s) { return s.fuel / A.fuelKg; }
export function headingDegrees(s) {
  // Compass: forward horizontal projected, 0 = north (-Z), increasing clockwise.
  const deg = Math.atan2(-Math.sin(s.yaw), -Math.cos(s.yaw)) * 180 / Math.PI;
  return (deg + 360) % 360;
}
export function wrap(a) { const t = (a + Math.PI) % (Math.PI * 2); return (t < 0 ? t + Math.PI * 2 : t) - Math.PI; }

/** Read-outs for the HUD and instruments, in display units. */
export function readOut(s) {
  const V = airspeed(s);
  return {
    knots: V * 1.9438,
    mph: V * 2.2369,
    altitudeFt: s.y * 3.2808,
    vspeedFpm: s.vy * 196.85,
    heading: headingDegrees(s),
    gLoad: s.gLoad,
    fuelPct: fuelFraction(s) * 100,
    rpm: s.rpm,
    alphaDeg: s.alpha * 180 / Math.PI,
    stalled: Math.abs(s.alpha) > A.alphaStall * 1.05 && !s.onGround,
    overspeed: V > A.vne,
    damage: s.damage,
  };
}
