// Missions: the reasons to fly. Three sorties with different goals — a courier haul (lift a crate
// from one strip and set it on another before the tank runs dry, graded on time and landing
// quality), a ring course (thread a glowing run of rings for accuracy), and a storm search-and-
// rescue (find a flare in low visibility and put a survivor down). It builds the ring and cargo
// markers as glowing three.js meshes, detects passes and arrivals against the flight state, and
// keeps the score. Positions are exposed so the screenshot scenes can frame them exactly.
import * as THREE from '../vendor/three.module.min.js';
import { createRandom } from './rng.js';
import { MISSION, WORLD, PALETTE } from './config.js';

export const M_COURIER = 'courier';
export const M_RING = 'ring';
export const M_SAR = 'sar';
export const MISSION_TYPES = [M_COURIER, M_RING, M_SAR];

export const MISSION_BRIEF = {
  [M_COURIER]: { title: 'Courier Haul', line: 'Pick up the crate at Cedar Bar, deliver to Haven Reach. Watch the fuel, bend the landing.' },
  [M_RING]: { title: 'Ring Course', line: 'Thread all six glowing rings, in order, low and fast. Accuracy pays.' },
  [M_SAR]: { title: 'Storm Rescue', line: 'A boat is down in the squall. Find the flare, mark it, and get the survivor to a strip.' },
};

function ringMesh(radius, color) {
  const g = new THREE.Group();
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 2.4, 8, 40),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.85 }),
  );
  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(radius - 4, 0.6, 6, 40),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff'), transparent: true, opacity: 0.5 }),
  );
  g.add(torus, inner);
  g.userData.torus = torus;
  return g;
}

function crateMesh() {
  const g = new THREE.Group();
  const crate = new THREE.Mesh(new THREE.BoxGeometry(MISSION.cargoSize * 2, MISSION.cargoSize * 2, MISSION.cargoSize * 2),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(PALETTE.crate), roughness: 0.9 }));
  const band = new THREE.Mesh(new THREE.BoxGeometry(MISSION.cargoSize * 2.1, MISSION.cargoSize * 0.4, MISSION.cargoSize * 2.1),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(PALETTE.crateBand) }));
  g.add(crate, band);
  return g;
}

export function createMissions(world, scene) {
  const rng = createRandom(WORLD.seed ^ 0x9911);
  const strips = world.layout.strips;
  const group = new THREE.Group();
  scene.add(group);

  let type = M_COURIER;
  let rings = [];
  let ringIndex = 0;
  let prevAlong = -1;
  let cargo = null;
  let carried = null;            // the crate strapped to the airframe once picked up
  let carrier = null;            // the aircraft group the crate is strapped to, set by the renderer
  let pickup = null, dropoff = null;
  let flare = null;
  let score = 0;
  let ringsPassed = 0;
  let phase = 'idle';
  let completed = false;
  let message = '';

  function clear() {
    group.clear();
    if (carried && carrier) carrier.remove(carried);
    carried = null;
    rings.length = 0; ringIndex = 0; prevAlong = -1; cargo = null; pickup = null; dropoff = null; flare = null;
    ringsPassed = 0; score = 0; completed = false; message = '';
  }

  function startRing() {
    clear();
    type = M_RING; phase = 'course';
    const origin = new THREE.Vector3(strips[0].x, strips[0].elev, strips[0].z);
    let dir = new THREE.Vector3(Math.cos(strips[0].heading), 0, Math.sin(strips[0].heading)).normalize();
    let pos = origin.clone().addScaledVector(dir, 260).add(new THREE.Vector3(0, 120, 0));
    for (let i = 0; i < MISSION.ringCount; i += 1) {
      // The course wanders: each ring turns a little off the last heading and steps up or down.
      const turn = rng.range(-0.5, 0.5);
      dir = new THREE.Vector3(dir.x * Math.cos(turn) - dir.z * Math.sin(turn), 0, dir.x * Math.sin(turn) + dir.z * Math.cos(turn)).normalize();
      pos = pos.clone().addScaledVector(dir, MISSION.ringGap);
      pos.y = Math.max(70, Math.min(320, pos.y + rng.range(-40, 40)));
      // A ring buried in a hillside is unthreadable and hid the whole cover scene behind a ridge:
      // lift every ring clear of the ground it passes over.
      pos.y = Math.max(pos.y, world.heightAt(pos.x, pos.z) + 45);
      const m = ringMesh(MISSION.ringRadius, PALETTE.accent);
      m.position.copy(pos);
      m.lookAt(pos.clone().add(dir));
      m.userData.dir = dir.clone();
      m.userData.passed = false;
      group.add(m);
      rings.push(m);
    }
  }

  function startCourier() {
    clear();
    type = M_COURIER; phase = 'pickup';
    pickup = { pos: new THREE.Vector3(strips[0].x, strips[0].elev, strips[0].z), strip: strips[0] };
    dropoff = { pos: new THREE.Vector3(strips[2].x, strips[2].elev, strips[2].z), strip: strips[2] };
    cargo = crateMesh();
    cargo.position.copy(pickup.pos).add(new THREE.Vector3(0, 6, 0));
    group.add(cargo);
    addZoneMarker(pickup.pos, PALETTE.accent, strips[0].heading);
  }

  /**
   * A drop-zone marker: four corner brackets around the landing area, aligned to the runway axis.
   * A ring here read as a helipad painted on the strip, which fought the runway markings; brackets
   * read as "the box you are aiming at" and leave the centreline and thresholds unambiguous.
   */
  function addZoneMarker(pos, color, heading = 0) {
    const mk = new THREE.Group();
    const half = 20, arm = 7, th = 0.7;
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.9 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bx = new THREE.Mesh(new THREE.BoxGeometry(arm, th, th), mat);
        bx.position.set(sx * half - sx * arm / 2, 0.5, sz * half);
        mk.add(bx);
        const bz = new THREE.Mesh(new THREE.BoxGeometry(th, th, arm), mat);
        bz.position.set(sx * half, 0.5, sz * half - sz * arm / 2);
        mk.add(bz);
      }
    }
    mk.position.copy(pos);
    mk.rotation.y = heading;
    group.add(mk);
    return mk;
  }

  function startSAR() {
    clear();
    type = M_SAR; phase = 'search';
    const ang = rng.range(0, Math.PI * 2);
    const dist = rng.range(1400, 2200);
    const bp = new THREE.Vector3(Math.cos(ang) * dist, 2, Math.sin(ang) * dist);
    flare = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(4, 10, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.flare) }));
    const glow = new THREE.Mesh(new THREE.SphereGeometry(16, 12, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.flare), transparent: true, opacity: 0.28 }));
    // A column of light above the flare: the one thing that reads as "someone is down there" through
    // rain and fog, and it is visible from the air long before the point source is.
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 9, 90, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.flare), transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.y = 45;
    flare.add(core, glow, beam);
    flare.position.copy(bp);
    group.add(flare);
    dropoff = { pos: new THREE.Vector3(strips[1].x, strips[1].elev, strips[1].z), strip: strips[1] };
    addZoneMarker(dropoff.pos, '#3bff7a', strips[1].heading);
  }

  function start(t) {
    if (t === M_RING) startRing();
    else if (t === M_SAR) startSAR();
    else startCourier();
  }

  // Distance from the aircraft to the current objective, for the HUD.
  function objectivePos() {
    if (type === M_RING) return rings[ringIndex] ? rings[ringIndex].position : null;
    if (type === M_COURIER) return (phase === 'pickup' ? pickup : dropoff)?.pos || null;
    if (type === M_SAR) return (phase === 'search' ? flare?.position : dropoff?.pos) || null;
    return null;
  }

  function update(dt, s) {
    const P = new THREE.Vector3(s.x, s.y, s.z);
    // Pulse the rings and rotate the target one.
    for (let i = 0; i < rings.length; i += 1) {
      const r = rings[i];
      const t = s.time * 3 + i;
      r.scale.setScalar(1 + Math.sin(t) * 0.03);
      if (i === ringIndex) r.rotation.z += dt * 0.6;
    }
    if (flare) { flare.children[0].scale.setScalar(1 + Math.sin(s.time * 8) * 0.3); flare.position.y = 2 + Math.sin(s.time * 2) * 1.5; }

    if (type === M_RING && ringIndex < rings.length) {
      const r = rings[ringIndex];
      const rel = P.clone().sub(r.position);
      const along = rel.dot(r.userData.dir);
      const radial = rel.clone().addScaledVector(r.userData.dir, -along).length();
      if (prevAlong < 0 && along >= 0 && radial < MISSION.ringRadius) {
        r.userData.passed = true;
        r.userData.torus.material.color.set('#3bff7a');
        ringsPassed += 1;
        score += MISSION.scoreRing;
        ringIndex += 1;
        message = `Ring ${ringsPassed}/${MISSION.ringCount}  +${MISSION.scoreRing}`;
        if (ringIndex >= rings.length) { completed = true; phase = 'done'; message = 'Course complete!'; }
      }
      prevAlong = along;
    } else if (type === M_COURIER) {
      if (phase === 'pickup' && P.distanceTo(pickup.pos) < 40 && s.y - world.heightAt(s.x, s.z) < 12) {
        phase = 'deliver';
        if (cargo) { group.remove(cargo); cargo = null; }
        // Strap the crate to the back of the fuselage so the haul is visible in flight, the way a
        // bush courier actually carries it. Deleting it at pickup made the cargo disappear from every
        // later frame, including the delivery shot.
        carried = crateMesh();
        carried.scale.setScalar(0.46);
        // A small expedition crate lashed to the rear deck, just behind the cabin and ahead of the fin.
        // Kept compact and aft of the wing, it reads as freight without swamping the fuselage silhouette
        // the way a full-size crate slung on the cabin did.
        carried.position.set(0, 0.95, 2.35);
        carried.rotation.y = 0.14;
        if (carrier) carrier.add(carried);
        addZoneMarker(dropoff.pos, PALETTE.accent, dropoff.strip ? dropoff.strip.heading : 0);
        score += 200;
        message = 'Cargo aboard — deliver to Haven Reach';
      } else if (phase === 'deliver' && P.distanceTo(dropoff.pos) < 45 && s.y - world.heightAt(s.x, s.z) < 8 && s.onGround) {
        phase = 'done'; completed = true;
        score += MISSION.scoreCourierBase + Math.round(Math.max(0, 400 - s.time) );
        message = 'Delivered!';
      }
    } else if (type === M_SAR) {
      if (phase === 'search' && flare && P.distanceTo(flare.position) < 120) {
        phase = 'return'; score += 300; message = 'Survivor sighted — fly to Gull Point';
        flare.children[1].material.color.set('#3bff7a');
      } else if (phase === 'return' && P.distanceTo(dropoff.pos) < 50 && s.onGround) {
        phase = 'done'; completed = true; score += 500; message = 'Survivor delivered!';
      }
    }
  }

  function objective() {
    const op = objectivePos();
    return {
      type, phase, completed, score, message,
      ringsPassed, ringTotal: MISSION.ringCount,
      title: MISSION_BRIEF[type].title,
      line: MISSION_BRIEF[type].line,
      target: op ? { x: op.x, y: op.y, z: op.z } : null,
    };
  }

  function awardLanding(quality) {
    if (quality > 0.6) { score += MISSION.scoreSmoothLanding; message = 'Smooth and aligned! +' + MISSION.scoreSmoothLanding; }
    else if (quality > 0.3) { score += 200; message = 'Firm landing. +200'; }
    else { score += 50; message = 'You bent the gear. +50'; }
  }

  start(M_COURIER);
  return {
    start, update, objective, awardLanding, group, rings,
    // The renderer hands over the aircraft group so a picked-up crate can be strapped to it and stay
    // visible for the rest of the haul.
    setCarrier(g) { carrier = g; },
    get type() { return type; },
    get cargo() { return cargo || carried; },
  };
}
