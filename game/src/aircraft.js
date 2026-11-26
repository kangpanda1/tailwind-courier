// The aircraft mesh: a high-wing single-engine tailwheel bush plane assembled from primitives so
// it reads as built, not drawn — a cream fuselage, a signature orange cowl and spinner, a braced
// wing with lit tips, a proper tail, fixed gear with tires, and a two-blade prop that spins with
// the engine. Nose points toward body -Z to match the flight model. Exposes the prop and gear so
// the renderer can spin the disc and compress the legs on touchdown.
import * as THREE from '../vendor/three.module.min.js';
import { PALETTE, AIRCRAFT } from './config.js';

function std(color, opts = {}) {
  const { rough, metal, ...rest } = opts;
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: rough ?? 0.6, metalness: metal ?? 0.05, ...rest });
}
function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}
function cylinderBetween(a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

export function createAircraft() {
  const group = new THREE.Group();
  const body = std(PALETTE.fuselage, { rough: 0.5 });
  const trim = std(PALETTE.fuselageTrim, { rough: 0.5 });
  const accent = std(PALETTE.accent, { rough: 0.45 });
  const deep = std(PALETTE.accentDeep, { rough: 0.5 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(PALETTE.glass), roughness: 0.1, metalness: 0, transmission: 0.6, transparent: true, opacity: 0.55 });
  const dark = std(PALETTE.prop, { rough: 0.7 });
  const tire = std(PALETTE.tire, { rough: 0.95 });
  const strut = std(PALETTE.strut, { rough: 0.4, metal: 0.3 });

  // Fuselage: a stepped body, a blunter cowl up front, a slimming tail cone.
  group.add(box(1.5, 1.5, 3.4, body, 0, 0, 0.2));
  group.add(box(1.55, 1.35, 1.4, accent, 0, -0.02, -2.0));          // cowl (the orange nose band)
  group.add(box(1.2, 1.0, 1.6, body, 0, 0.05, 2.1));                // rear fuselage
  group.add(box(0.9, 0.7, 1.0, trim, 0, -0.1, 3.0));                // tail cone
  // Cabin glass: windshield raked back, side glazing, a bubble rear window.
  const wind = box(1.25, 0.9, 0.9, glassMat, 0, 0.55, -0.9);
  wind.rotation.x = -0.35; group.add(wind);
  group.add(box(1.28, 0.7, 1.4, glassMat, 0, 0.5, 0.4));
  // High wing with a little taper and orange tips.
  const wing = box(9.4, 0.24, 1.9, body, 0, 1.02, -0.1);
  group.add(wing);
  group.add(box(0.9, 0.26, 1.7, accent, -4.5, 1.02, -0.1));
  group.add(box(0.9, 0.26, 1.7, accent, 4.5, 1.02, -0.1));
  group.add(box(9.4, 0.06, 0.5, deep, 0, 1.14, 0.7));               // wing trailing accent line
  // V-struts from the shear web to each wing, and flying wires.
  const wl = new THREE.Vector3(-3.4, 1.0, -0.1), wr = new THREE.Vector3(3.4, 1.0, -0.1);
  group.add(cylinderBetween(new THREE.Vector3(0.55, -0.55, -0.4), wl, 0.06, strut));
  group.add(cylinderBetween(new THREE.Vector3(-0.55, -0.55, -0.4), wr, 0.06, strut));
  // Tail: vertical fin + rudder, horizontal stab + elevator.
  group.add(box(0.18, 1.7, 1.5, accent, 0, 0.9, 3.2));
  group.add(box(0.16, 1.2, 0.9, deep, 0, 1.0, 3.9));
  group.add(box(4.2, 0.18, 1.1, body, 0, 0.35, 3.4));
  group.add(box(4.2, 0.12, 0.5, deep, 0, 0.42, 4.0));

  // Fixed tailwheel gear: two sloping legs to fat tires, plus a small tailwheel.
  const gear = new THREE.Group();
  const legL = cylinderBetween(new THREE.Vector3(0.7, -0.5, -0.6), new THREE.Vector3(1.7, -1.5, -0.2), 0.09, strut);
  const legR = cylinderBetween(new THREE.Vector3(-0.7, -0.5, -0.6), new THREE.Vector3(-1.7, -1.5, -0.2), 0.09, strut);
  gear.add(legL, legR);
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelL = new THREE.Mesh(wheelGeo, tire); wheelL.position.set(1.7, -1.5, -0.2);
  const wheelR = new THREE.Mesh(wheelGeo, tire); wheelR.position.set(-1.7, -1.5, -0.2);
  const hubMat = std(PALETTE.spinner, { rough: 0.4 });
  const hubL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.36, 10).rotateZ(Math.PI / 2), hubMat); hubL.position.copy(wheelL.position);
  const hubR = hubL.clone(); hubR.position.copy(wheelR.position);
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 10).rotateZ(Math.PI / 2), tire);
  tailWheel.position.set(0, -0.95, 3.6);
  gear.add(wheelL, wheelR, hubL, hubR, tailWheel);
  group.add(gear);

  // Prop: a spinner cone and two blades that spin about the shaft (Z).
  const prop = new THREE.Group();
  prop.position.set(0, 0, -3.0);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.7, 12), std(PALETTE.spinner, { rough: 0.3, metal: 0.2 }));
  spinner.rotation.x = -Math.PI / 2; spinner.position.z = -0.2;
  prop.add(spinner);
  const blade = new THREE.BoxGeometry(0.14, AIRCRAFT.propRadius * 2, 0.05);
  const b1 = new THREE.Mesh(blade, dark);
  const b2 = new THREE.Mesh(blade, dark); b2.rotation.z = Math.PI / 2;
  prop.add(b1, b2);
  group.add(prop);

  // Nav and landing lights: red left, green right, white tail, a bright beam under the cowl.
  const lamp = (color, x, y, z, r = 0.16) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color) }));
    m.position.set(x, y, z); return m;
  };
  group.add(lamp('#ff3b3b', -4.6, 1.02, -0.1));
  group.add(lamp('#3bff7a', 4.6, 1.02, -0.1));
  group.add(lamp('#ffffff', 0, 1.4, 3.9, 0.12));
  const landing = lamp('#fff4d0', 0, -0.7, -1.6, 0.2);
  group.add(landing);

  group.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });

  return {
    group, prop, gear,
    setSpin(rad) { prop.rotation.z = rad; },
    // Scorch the airframe as damage climbs: dents the cowl and greys the paint.
    applyDamage(d) {
      const g = Math.min(1, d);
      accent.color.set(PALETTE.accent).lerp(new THREE.Color('#3a3a3a'), g * 0.7);
      body.color.set(PALETTE.fuselage).lerp(new THREE.Color('#4a4a4a'), g * 0.6);
    },
  };
}
