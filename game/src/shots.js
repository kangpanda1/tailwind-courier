// The screenshot scenes, selected by ?shot=<name>. Each one is an honest render of the running
// game: it starts the real mission, places the real airframe in a representative moment and lets
// the real camera, water, sky and HUD settle, rather than drawing a mock-up. Poses are set from the
// world's own geometry (a ring centre, a runway axis) so the framing is exact and reproducible.
import { createState, bodyAxes, airspeed } from './flight-model.js';
import { M_COURIER, M_RING, M_SAR } from './missions.js';
import { CAM_CHASE, CAM_COCKPIT, CAM_EXTERNAL } from './camera.js';
import { AIRCRAFT } from './config.js';

const atan = Math.atan2;

/** Point the aircraft's velocity exactly along its nose so a posed frame flies clean (angle of attack ~ 0). */
function alignVelocity(s, v) {
  const a = bodyAxes(s.yaw, s.pitch, s.roll);
  s.vx = a.fx * v; s.vy = a.fy * v; s.vz = a.fz * v;
}

/** Yaw whose level forward (-sin, -cos) equals the horizontal direction (dx, dz). */
function yawTo(dx, dz) { return atan(-dx, -dz); }

export function stageShot(name, G) {
  const { world, missions } = G;
  const strips = world.layout.strips;
  let s;
  G.setWeather(0);

  if (name === 'cockpit') {
    missions.start(M_COURIER);
    const st = strips[0];
    const ux = Math.sin(st.heading), uz = Math.cos(st.heading);   // runway axis
    // Short final measured FROM THE THRESHOLD, not the strip centre: an earlier pose at "70 m out"
    // subtracted from the centre point, which with a ~380 m strip put the camera over mid-runway.
    // The altitude has to agree with the pitch, though. Setting y = elev + 6 while standing 259 m
    // out drew a glide that met the ground 20 m SHORT of the threshold, so the strip read as a
    // plateau cresting above the cowl — exactly the "runway disappears over a hill" flaw. Deriving
    // y from the same 1-in-10 slope makes the nose line land on the threshold instead.
    const thrU = st.len / 2 + 60;
    const glide = Math.atan(1 / 10);                      // a real bush-strip glide slope
    s = createState(0, 0, 0, 0, 28);
    s.x = st.x - ux * thrU; s.z = st.z - uz * thrU; s.y = st.elev + thrU * Math.tan(glide);
    s.yaw = yawTo(ux, uz); s.pitch = -glide; s.roll = 0;
    s.throttle = 0.45; s.flaps = 0.6; s.fuel = AIRCRAFT.fuelKg * 0.6;
    alignVelocity(s, 28);
    return { s, mode: CAM_COCKPIT, hud: 'flight', opts: {} };
  }

  if (name === 'storm') {
    missions.start(M_SAR);
    G.setWeather(0.9);
    const flare = missions.objective().target;
    // Fly low and nose-down so the flare is actually in frame: at 190 m altitude with a level nose it
    // sat 44 degrees below the field of view, which is why the objective never appeared on screen.
    s = createState(0, 0, 0, 0, 41);
    // The flare sits on open water, but hills can rise just metres from the shoreline: staging a
    // fixed bearing put the airframe inside a slope, and walking one bearing out to 900 m hid the
    // flare beyond the rain. Try the four cardinal approaches and keep the shortest one from which
    // the descent line to the flare clears the ground — deterministic, same seed every run.
    const bearings = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    let bx = 0, bz = 0, dist = 0;
    for (const [cx, cz] of bearings) {
      for (let d = 150; d <= 400; d += 50) {
        const sy0 = Math.max(74, world.heightAt(flare.x + cx * d, flare.z + cz * d) + 26);
        let clear = true;
        for (let t = 0.1; t <= 0.95; t += 0.15) {
          const gx = flare.x + cx * d * t, gz = flare.z + cz * d * t;
          const glide = flare.y + (sy0 - flare.y) * t;              // descent line flare -> staging
          if (world.heightAt(gx, gz) > glide - 10) { clear = false; break; }
        }
        if (clear) { bx = cx; bz = cz; dist = d; break; }
      }
      if (dist) break;
    }
    if (!dist) { bx = -1; bz = 0; dist = 210; }
    s.x = flare.x + bx * dist; s.z = flare.z + bz * dist;
    s.y = Math.max(74, world.heightAt(s.x, s.z) + 26);
    const dx = -bx * dist, dz = -bz * dist;                        // travel direction: toward the flare
    s.yaw = yawTo(dx, dz); s.pitch = -Math.atan((s.y - flare.y) / Math.hypot(dx, dz)) - 0.05; s.roll = 0.06;
    s.throttle = 0.7; s.fuel = AIRCRAFT.fuelKg * 0.42; s.damage = 0.08;
    alignVelocity(s, 41);
    return { s, mode: CAM_CHASE, hud: 'flight', opts: { inset: true }, framing: { dist: 11.5, height: 3.8, look: 5.0, damp: 5.5, fov: 55 } };
  }

  if (name === 'delivery') {
    missions.start(M_COURIER);
    // Put the sortie through its real pickup step before posing it, so the crate is genuinely aboard
    // and the drop-zone marker at the far strip is live: the shot renders a state the game reaches,
    // rather than a state the screenshot code pretends about.
    const st0 = strips[0];
    const picked = createState(st0.x, st0.elev + 2, st0.z, 0, 0);
    picked.onGround = true;
    missions.update(0.016, picked);
    const st = strips[2];
    const ux = Math.sin(st.heading), uz = Math.cos(st.heading);
    s = createState(0, 0, 0, 0, 26);
    s.x = st.x + ux * 40; s.z = st.z + uz * 40; s.y = st.elev + AIRCRAFT.gearHeight;
    // A taildragger sits nose-up on the ground: at zero pitch the tailwheel hangs 0.75 m clear of the
    // strip, which is what made the plane look like it was floating. 0.195 rad brings all three wheels
    // onto the asphalt at once.
    s.yaw = yawTo(ux, uz); s.pitch = 0.195; s.roll = 0;
    s.throttle = 0.35; s.fuel = AIRCRAFT.fuelKg * 0.3; s.onGround = true;
    alignVelocity(s, 26);
    const grade = { title: 'SMOOTH TOUCHDOWN', quality: 0.82, vspeed: -90, align: 0.92, knots: 51, points: 600 };
    // A front three-quarter external view: from straight behind, the tail, the tailplane and the crate
    // on the cabin overlap and the whole airframe reads as a box. Three-quarters forward shows the
    // orange cowl, the spinning prop, the struts and the wheels actually on the strip, which is the
    // story this frame has to tell.
    return { s, mode: CAM_CHASE, hud: 'grade', grade, framing: { dist: 16, height: 5.0, look: 1.0, damp: 5.5, fov: 48 } };
  }

  // Default: the cover — the plane lined up on the first ring of the course, low golden sun. The ring
  // is 46 m across, so it only reads whole at ~170 m from the lens; the aircraft is staged 150 m short
  // of it and the camera pulled back on a long lens, which keeps the airframe dominant while leaving
  // the whole hoop in frame ahead of the nose instead of clipped by the screen corners.
  missions.start(M_RING);
  const r0 = missions.rings[0];
  const C = r0.position, D = r0.userData.dir;
  s = createState(0, 0, 0, 0, 47);
  s.x = C.x - D.x * 190; s.z = C.z - D.z * 190; s.y = C.y - 6;
  // The course climbs ring to ring: the ground under the staging point can sit above the ring centre,
  // burying the airframe. Keep it a pilot's hand above the local terrain.
  s.y = Math.max(s.y, world.heightAt(s.x, s.z) + 12);
  s.yaw = yawTo(D.x, D.z); s.pitch = 0.05; s.roll = 0.22;
  s.throttle = 0.78; s.fuel = AIRCRAFT.fuelKg * 0.72;
  alignVelocity(s, 47);
  return { s, mode: CAM_CHASE, hud: 'flight', opts: {}, framing: { dist: 18, height: 4.2, look: 1.5, damp: 5.5, fov: 40 } };
}
