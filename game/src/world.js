// The world: a deterministic fjord coast built from one integer seed, so the same seed always
// gives the same islands, the same forest and the same airstrips, and a staged shot reproduces.
// It exposes an analytic heightAt(x, z) the flight model reads for ground effect and collisions,
// and buildScene() which turns that height field into three.js meshes (terrain, water, trees,
// strips) with one style: warm low sun, cool water, snow-capped backdrop peaks.
import * as THREE from '../vendor/three.module.min.js';
import { createRandom } from './rng.js';
import { WORLD, SKY, PALETTE } from './config.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }

/** Build the island layout, the backdrop ring and the courier strips from the seed. */
function generateLayout(rng) {
  const islands = [];
  const n = WORLD.islandCount;
  for (let i = 0; i < n; i += 1) {
    const ang = (i / n) * Math.PI * 2 + rng.range(-0.4, 0.4);
    const dist = rng.range(700, 2600);
    const r = rng.range(900, WORLD.maxIslandRadius);
    const h = rng.range(150, WORLD.hillHeight);
    islands.push({
      cx: Math.cos(ang) * dist, cz: Math.sin(ang) * dist, r, h,
      ridge: rng.range(0.05, 0.18), phase: rng.range(0, 6.28),
    });
  }
  // A far ring of tall, snow-backed peaks frames the coast and reads as "mountains behind".
  const peaks = [];
  const pn = 16;
  for (let i = 0; i < pn; i += 1) {
    const ang = (i / pn) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const dist = rng.range(4200, 6200);
    peaks.push({
      cx: Math.cos(ang) * dist, cz: Math.sin(ang) * dist,
      r: rng.range(1100, 1900), h: rng.range(520, 980),
      ridge: rng.range(0.12, 0.3), phase: rng.range(0, 6.28),
    });
  }
  // Three courier strips sit on the flanks of the three biggest near islands, coast-side.
  const sorted = [...islands].sort((a, b) => b.h * b.r - a.h * a.r);
  const strips = [];
  for (let i = 0; i < 3 && i < sorted.length; i += 1) {
    const is = sorted[i];
    const outAng = Math.atan2(is.cz, is.cx) + (i - 1) * 0.5;
    const px = is.cx + Math.cos(outAng) * is.r * 0.5;
    const pz = is.cz + Math.sin(outAng) * is.r * 0.5;
    strips.push({
      x: px, z: pz,
      heading: rng.range(0, Math.PI),
      len: rng.range(340, 460), wid: 26,
      name: ['Cedar Bar', 'Gull Point', 'Haven Reach'][i],
    });
  }
  strips.forEach((st) => { st.elev = rawHeight(st.x, st.z, { islands, peaks }) + 2; });
  return { islands, peaks, strips };
}

function bumpH(x, z, b) {
  const d = Math.hypot(x - b.cx, z - b.cz) / b.r;
  if (d >= 1) return 0;
  let f = 1 - d * d; f *= f;
  return b.h * f + b.ridge * b.h * Math.sin((x - b.cx) * 0.012 + b.phase) * f;
}
function rawHeight(x, z, layout) {
  let h = 0;
  for (let i = 0; i < layout.islands.length; i += 1) h = Math.max(h, bumpH(x, z, layout.islands[i]));
  for (let i = 0; i < layout.peaks.length; i += 1) h = Math.max(h, bumpH(x, z, layout.peaks[i]));
  return h;
}

export function createWorld(seed = WORLD.seed) {
  const rng = createRandom(seed);
  const layout = generateLayout(rng);
  const sunDir = norm3(SKY.sunDir);

  // Terrain height with the strip pads carved level, so a runway is a flat, landable shelf.
  // Two distance shaping terms keep the horizon honest. Land sinks below sea level towards the edge
  // of the mesh — without that falloff the square boundary stood up as a 360 m wall on the horizon.
  // And far peaks are flattened: the islands are scattered on a rough ring around the world centre, so
  // seen from inside it their equal-height crests trace a curved band across the view and read as an
  // arc of floating ground. Tapering amplitude with range turns that band into an ordinary low range.
  const FADGE_IN = 5400, FADGE_OUT = 6600;
  function edgeFade(x, z) {
    const r = Math.hypot(x, z);
    if (r <= FADGE_IN) return 1;
    if (r >= FADGE_OUT) return 0;
    return 1 - smooth(FADGE_IN, FADGE_OUT, r);
  }
  function farFlatten(x, z) {
    const r = Math.hypot(x, z);
    return r < 2400 ? 1 : 1 - 0.62 * smooth(2400, 5200, r);
  }
  function heightAt(x, z) {
    let h = rawHeight(x, z, layout) * edgeFade(x, z) * farFlatten(x, z);
    for (let i = 0; i < layout.strips.length; i += 1) {
      const st = layout.strips[i];
      const dx = x - st.x, dz = z - st.z;
      // The strip's axis direction everywhere else in the game is (sin h, cos h) in (x, z) — the
      // pad carve must use the same convention, or the flat apron lies rotated off the real runway
      // and the airframe sits on the blend bulge instead of the flat.
      const u = dx * Math.sin(st.heading) + dz * Math.cos(st.heading);   // along the runway
      const w = dx * Math.cos(st.heading) - dz * Math.sin(st.heading);   // across it
      const edgeU = st.len / 2 + 140, edgeW = st.wid / 2 + 110;
      const pad = 1 - Math.max(smooth(edgeU - 120, edgeU, Math.abs(u)), smooth(edgeW - 90, edgeW, Math.abs(w)));
      if (pad > 0) h = h * (1 - pad) + st.elev * pad;
    }
    return h;
  }
  function slopeAt(x, z) {
    const e = 4;
    const hx = heightAt(x + e, z) - heightAt(x - e, z);
    const hz = heightAt(x, z + e) - heightAt(x, z - e);
    return Math.hypot(hx, hz) / (2 * e);
  }

  const sun = new THREE.DirectionalLight(new THREE.Color(SKY.sunColor), 2.6);
  sun.position.set(sunDir[0] * 3000, sunDir[1] * 3000, sunDir[2] * 3000);

  function buildTerrain() {
    const half = WORLD.terrainHalf, seg = WORLD.terrainSeg;
    const geo = new THREE.PlaneGeometry(half * 2, half * 2, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const grass = new THREE.Color(PALETTE.grass);
    const rock = new THREE.Color(PALETTE.rock);
    const snow = new THREE.Color(PALETTE.snow);
    const sand = new THREE.Color('#cbb89a');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = heightAt(x, z);
      pos.setY(i, h);
      const sl = slopeAt(x, z);
      if (h < 3) c.copy(sand).lerp(grass, smooth(0, 3, h));
      else {
        c.copy(grass).lerp(rock, smooth(60, 200, h + sl * 120));
        c.lerp(snow, smooth(300, 460, h));
      }
      const shade = 0.82 + 0.18 * (1 - clamp(sl * 0.6, 0, 1));
      colors[i * 3] = c.r * shade; colors[i * 3 + 1] = c.g * shade; colors[i * 3 + 2] = c.b * shade;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.0, flatShading: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'terrain';
    return mesh;
  }

  function buildWater() {
    const geo = new THREE.PlaneGeometry(WORLD.extent * 2, WORLD.extent * 2, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color(SKY.waterDeep) },
        uShallow: { value: new THREE.Color(SKY.waterShallow) },
        uSpec: { value: new THREE.Color(SKY.waterSpec) },
        uSun: { value: new THREE.Vector3(sunDir[0], sunDir[1], sunDir[2]) },
        uCam: { value: new THREE.Vector3() },
        uFogNear: { value: WORLD.fogNear },
        uFogFar: { value: WORLD.fogFar },
        uFogColor: { value: new THREE.Color(SKY.horizon) },
      },
      vertexShader: `
        varying vec3 vW; varying vec2 vG;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vW = wp.xyz; vG = position.xz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        precision highp float;
        uniform float uTime, uFogNear, uFogFar;
        uniform vec3 uDeep, uShallow, uSpec, uSun, uCam, uFogColor;
        varying vec3 vW; varying vec2 vG;
        // Two scrolling sine bands fake swell; their gradient gives a moving facet normal cheaply.
        vec3 waveNormal(vec2 p) {
          float t = uTime * 0.5;
          float dx = 0.6*sin(p.x*0.02 + t) + 0.35*sin(p.x*0.05 - t*1.4) + 0.2*sin((p.x+p.y)*0.03 + t*0.8);
          float dz = 0.6*sin(p.y*0.022 - t) + 0.35*sin(p.y*0.045 + t*1.2) + 0.2*sin((p.y-p.x)*0.03 - t*0.8);
          return normalize(vec3(-dx*0.4, 1.0, -dz*0.4));
        }
        void main() {
          vec3 n = waveNormal(vG);
          vec3 view = normalize(uCam - vW);
          float fres = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 3.0);
          vec3 col = mix(uDeep, uShallow, fres*0.8 + 0.1);
          vec3 h = normalize(uSun + view);
          float spec = pow(clamp(dot(n, h), 0.0, 1.0), 220.0);
          col += uSpec * spec * 1.6;                 // the sun glitters a road across the water
          col = mix(col, uShallow, 0.15);
          float dist = length(uCam - vW);
          float fog = clamp((dist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
          col = mix(col, uFogColor, fog);
          gl_FragColor = vec4(col, 0.94);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0;
    mesh.renderOrder = 0;
    mesh.name = 'water';
    return mesh;
  }

  function buildTrees() {
    // Nothing may stand on a strip or its approach corridor: a pine planted at a threshold turned
    // the cockpit shot into an obstacle course and made the markings read as broken. Same pad
    // transform as the carve: u along the runway axis (sin h, cos h), w across it.
    const clearOfStrip = (x, z) => {
      for (const st of layout.strips) {
        const dx = x - st.x, dz = z - st.z;
        const u = dx * Math.sin(st.heading) + dz * Math.cos(st.heading);
        const w = dx * Math.cos(st.heading) - dz * Math.sin(st.heading);
        const halfW = st.wid / 2 + 40, halfU = st.len / 2 + 45;
        if (Math.abs(u) < halfU && Math.abs(w) < halfW) return false;
        if (u < -halfU && u > -halfU - 240 && Math.abs(w) < 34) return false; // final-approach corridor
      }
      return true;
    };
    const spots = [];
    const r2 = createRandom(0xa17c);
    let guard = 0;
    while (spots.length < WORLD.treeCount && guard < WORLD.treeCount * 12) {
      guard += 1;
      const x = r2.range(-4600, 4600), z = r2.range(-4600, 4600);
      if (!clearOfStrip(x, z)) continue;
      const h = heightAt(x, z);
      if (h < 10 || h > 300) continue;
      if (slopeAt(x, z) > 0.5) continue;
      spots.push([x, h, z, r2.range(0.7, 1.5)]);
    }
    const count = spots.length;
    const cone = new THREE.ConeGeometry(3.2, 12, 6);
    cone.translate(0, 9, 0);
    const trunk = new THREE.CylinderGeometry(0.6, 0.9, 4, 5);
    trunk.translate(0, 2, 0);
    const coneMesh = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ color: new THREE.Color(PALETTE.tree), roughness: 1, flatShading: true }), count);
    const trunkMesh = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: new THREE.Color(PALETTE.trunk), roughness: 1 }), count);
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    for (let i = 0; i < count; i += 1) {
      const [x, y, z, sc] = spots[i];
      m.makeScale(sc, sc * (0.8 + (i % 5) * 0.1), sc);
      m.setPosition(x, y, z);
      coneMesh.setMatrixAt(i, m);
      trunkMesh.setMatrixAt(i, m);
      col.set(PALETTE.tree).offsetHSL(0, 0, ((i * 37) % 20 - 10) / 200);
      coneMesh.setColorAt(i, col);
    }
    coneMesh.instanceMatrix.needsUpdate = true;
    const group = new THREE.Group();
    group.add(coneMesh, trunkMesh);
    group.name = 'trees';
    return group;
  }

  function buildStrip(st) {
    const g = new THREE.Group();
    g.position.set(st.x, st.elev, st.z);
    g.rotation.y = st.heading;
    const halfLen = st.len / 2;
    // Asphalt shelf with centreline dashes and threshold bars.
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(st.wid, st.len),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(PALETTE.runway), roughness: 0.9 }),
    );
    pad.rotation.x = -Math.PI / 2; pad.position.y = 0.05;
    g.add(pad);
    const stripeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.runwayStripe) });
    for (let u = -halfLen + 20; u < halfLen - 20; u += 34) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 12), stripeMat);
      dash.rotation.x = -Math.PI / 2; dash.position.set(0, 0.08, u);
      g.add(dash);
    }
    // Threshold bars.
    for (const end of [-halfLen + 6, halfLen - 6]) {
      for (let w = -st.wid / 2 + 3; w <= st.wid / 2 - 3; w += 5) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 6), stripeMat);
        bar.rotation.x = -Math.PI / 2; bar.position.set(w, 0.08, end);
        g.add(bar);
      }
    }
    // Aiming point bars: the pair every pilot sights for on final.
    for (const side of [-1, 1]) {
      for (let k = 0; k < 2; k += 1) {
        const aim = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 10), stripeMat);
        aim.rotation.x = -Math.PI / 2;
        aim.position.set(side * (st.wid / 2 - 5), 0.08, side * (halfLen - 130) - side * k * 14);
        g.add(aim);
      }
    }
    // Edge and threshold lights: small emissive beads that read as a lit strip at dusk.
    const lightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.runwayLight) });
    const haloMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.runwayLight), transparent: true, opacity: 0.22, depthWrite: false });
    const bead = (x, y, z, r = 0.5, halo = false) => {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 6), lightMat);
      lamp.position.set(x, y, z);
      g.add(lamp);
      if (halo) {
        const hl = new THREE.Mesh(new THREE.SphereGeometry(r * 3.4, 8, 8), haloMat);
        hl.position.set(x, y, z);
        g.add(hl);
      }
      return lamp;
    };
    for (let u = -halfLen; u <= halfLen; u += 12) {
      for (const w of [-st.wid / 2 - 1.5, st.wid / 2 + 1.5]) {
        bead(w, 0.32, u, 0.45, Math.abs(u) > halfLen - 14);   // halos on the threshold lights
      }
    }
    // Approach lighting system: a bar of white lights on the centreline out to the final approach fix,
    // the thing that makes a strip read as genuinely lit from the air rather than merely marked.
    const alsWhite = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6d8') });
    const alsAmber = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffab3d') });
    for (let i = 1; i <= 9; i += 1) {
      const z = -halfLen - i * 13;
      const mat = i > 6 ? alsAmber : alsWhite;      // last three bars amber, as in a real ALS
      for (const w of [-2.6, 0, 2.6]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.5, 6, 6), mat);
        lamp.position.set(w, 0.3, z);
        g.add(lamp);
        const hl = new THREE.Mesh(new THREE.SphereGeometry(1.7, 8, 8), haloMat);
        hl.position.copy(lamp.position);
        g.add(hl);
      }
    }
    // PAPI: four wing bars on the left of the threshold, two red and two white, the glide slope read.
    const papi = new THREE.Group();
    for (let i = 0; i < 4; i += 1) {
      const barMat = i < 2 ? new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff4d4d') })
        : new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff') });
      const panelLight = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 0.3), barMat);
      panelLight.position.set(0, 2.4, i * 3.2);
      panelLight.rotation.x = -0.35;
      papi.add(panelLight);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 5), new THREE.MeshStandardMaterial({ color: 0x777777 }));
      post.position.set(0, 1.2, i * 3.2);
      papi.add(post);
    }
    papi.position.set(-st.wid / 2 - 9, 0, -halfLen + 26);
    g.add(papi);
    // A hangar and a stack of courier crates beside the threshold.
    const hangar = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 22), new THREE.MeshStandardMaterial({ color: new THREE.Color(PALETTE.hangar), roughness: 0.8 }));
    box.position.y = 4; hangar.add(box);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 22, 12, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: new THREE.Color('#5a2c26'), roughness: 0.7 }));
    roof.rotation.x = Math.PI / 2; roof.rotation.z = Math.PI; roof.position.y = 8; hangar.add(roof);
    hangar.position.set(st.wid / 2 + 16, 0, -halfLen + 40);
    g.add(hangar);
    const crateMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(PALETTE.crate), roughness: 0.9 });
    const bandMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(PALETTE.crateBand), roughness: 0.9 });
    for (let i = 0; i < 3; i += 1) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), crateMat);
      crate.position.set(-st.wid / 2 - 8, 1.5, -halfLen + 30 + i * 4);
      g.add(crate);
      const band = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.5, 3.1), bandMat);
      band.position.copy(crate.position); band.position.y = 1.5;
      g.add(band);
    }
    // A windsock on a mast, pointing downwind.
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 7, 5), new THREE.MeshStandardMaterial({ color: 0x888888 }));
    mast.position.set(st.wid / 2 + 4, 3.5, halfLen - 20); g.add(mast);
    const sock = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4, 8, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.windsock), side: THREE.DoubleSide }));
    sock.rotation.z = Math.PI / 2; sock.position.set(st.wid / 2 + 6.5, 6.6, halfLen - 20); g.add(sock);
    return g;
  }

  function buildScene() {
    const group = new THREE.Group();
    const terrain = buildTerrain();
    const water = buildWater();
    const trees = buildTrees();
    group.add(terrain, water, trees);
    const stripGroups = layout.strips.map((st) => { const g = buildStrip(st); group.add(g); return g; });
    return { group, terrain, water, trees, strips: stripGroups };
  }

  return {
    layout, sunDir, sun,
    heightAt, slopeAt,
    buildScene,
    stripAt: (i) => layout.strips[i],
  };
}
