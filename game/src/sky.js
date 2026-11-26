// Sky, sun, clouds and weather: one atmospheric style wrapped around the coast. It owns the scene
// background, the fog (matched to the water shader's fog so distance fades agree), a warm low sun
// with a glow, drifting low-poly cloud banks, and a rain curtain that setWeather() can bring in for
// the storm-search mission.
import * as THREE from '../vendor/three.module.min.js';
import { createRandom } from './rng.js';
import { SKY, WORLD, PALETTE } from './config.js';

export function createSky(scene, sunDir) {
  const zenith = new THREE.Color(SKY.zenith);
  const horizon = new THREE.Color(SKY.horizon);

  scene.fog = new THREE.Fog(horizon.getHex(), WORLD.fogNear, WORLD.fogFar);
  scene.background = horizon.clone();

  // A big inverted sphere shaded from zenith to horizon, with a sun bloom where the view meets the
  // sun direction. It is the whole backdrop, so the coast always reads under a real sky.
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uZenith: { value: zenith.clone() },
      uHorizon: { value: horizon.clone() },
      uStormZenith: { value: new THREE.Color(SKY.stormZenith) },
      uStormHorizon: { value: new THREE.Color(SKY.stormHorizon) },
      uSun: { value: new THREE.Vector3(sunDir[0], sunDir[1], sunDir[2]) },
      uSunColor: { value: new THREE.Color(SKY.sunColor) },
      uGloom: { value: 0 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `,
    fragmentShader: `
      precision highp float;
      varying vec3 vDir;
      uniform vec3 uZenith, uHorizon, uStormZenith, uStormHorizon, uSun, uSunColor; uniform float uGloom;
      void main(){
        float up = clamp(vDir.y*0.5+0.5, 0.0, 1.0);
        float sd = max(dot(normalize(vDir), normalize(uSun)), 0.0);
        // Clear golden-hour sky.
        vec3 clearSky = mix(uHorizon, uZenith, pow(up, 0.55));
        clearSky += uSunColor * pow(sd, 8.0) * 0.32;
        clearSky += uSunColor * pow(sd, 220.0) * 0.9;
        // Squall: flat grey, sun smothered.
        vec3 stormSky = mix(uStormHorizon, uStormZenith, pow(up, 0.55));
        stormSky += uSunColor * pow(sd, 220.0) * 0.15 * (1.0 - uGloom);
        gl_FragColor = vec4(mix(clearSky, stormSky, uGloom), 1.0);
      }`,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(12000, 32, 20), skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // Cloud banks: clusters of squashed spheres, softly lit, drifting east.
  const rng = createRandom(0xc10d);
  const cloudMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#fdf3e6'), roughness: 1, metalness: 0, transparent: true, opacity: 0.92, flatShading: true });
  const clouds = new THREE.Group();
  const puffs = [];
  for (let i = 0; i < SKY.cloudCount; i += 1) {
    const bank = new THREE.Group();
    const bx = rng.range(-4000, 4000), bz = rng.range(-4000, 4000), by = rng.range(420, 900);
    bank.position.set(bx, by, bz);
    const n = rng.int(4, 8);
    for (let j = 0; j < n; j += 1) {
      const rad = rng.range(60, 150);
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 1), cloudMat);
      puff.position.set(rng.range(-160, 160), rng.range(-24, 24), rng.range(-90, 90));
      puff.scale.y = 0.5;
      bank.add(puff);
    }
    clouds.add(bank);
    puffs.push({ bank, drift: rng.range(3, 8) });
  }
  scene.add(clouds);

  // Rain: falling streaks rather than dots. Each drop is a short line segment, so it reads as driving
  // rain at any camera angle; square point sprites were being mistaken for a star field.
  const rainCount = 2200;
  const rainGeo = new THREE.BufferGeometry();
  const rp = new Float32Array(rainCount * 6);          // two vertices per streak
  const streakLen = 2.6, spread = 170, span = 110;
  for (let i = 0; i < rainCount; i += 1) {
    const x = (rng.next() - 0.5) * spread, y = rng.next() * span, z = (rng.next() - 0.5) * spread;
    rp[i * 6] = x; rp[i * 6 + 1] = y; rp[i * 6 + 2] = z;          // head
    rp[i * 6 + 3] = x + 0.35; rp[i * 6 + 4] = y + streakLen; rp[i * 6 + 5] = z; // tail, tilted by wind
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: new THREE.Color('#c3d2de'), transparent: true, opacity: 0, depthWrite: false });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  scene.add(rain);

  // A low overcast ceiling: a flat, ragged deck the aircraft descends into, so a squall has a visible
  // base rather than only distant cloud puffs.
  const deckMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#6a737d'), roughness: 1, metalness: 0, transparent: true, opacity: 0, side: THREE.DoubleSide, flatShading: true, depthWrite: false });
  const deck = new THREE.Group();
  for (let i = 0; i < 30; i += 1) {
    const rad = rng.range(180, 420);
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 1), deckMat);
    puff.position.set(rng.range(-2600, 2600), rng.range(210, 300), rng.range(-2600, 2600));
    puff.scale.y = 0.32;
    deck.add(puff);
  }
  deck.visible = false;
  scene.add(deck);

  let gloom = 0;

  function setWeather(g) {
    gloom = Math.max(0, Math.min(1, g));
    skyMat.uniforms.uGloom.value = gloom;
    rainMat.opacity = gloom * 0.55;
    deckMat.opacity = Math.min(0.92, gloom * 1.05);
    deck.visible = gloom > 0.15;
    const fogCol = horizon.clone().lerp(new THREE.Color(SKY.stormHorizon), gloom);
    scene.fog.color = fogCol;
    scene.fog.near = THREE.MathUtils.lerp(WORLD.fogNear, 40, gloom);
    scene.fog.far = THREE.MathUtils.lerp(WORLD.fogFar, 1150, gloom);
    scene.background = fogCol.clone();
    cloudMat.color.set('#fdf3e6').lerp(new THREE.Color('#5c626a'), gloom);
  }

  function update(dt, camPos) {
    for (let i = 0; i < puffs.length; i += 1) {
      const b = puffs[i].bank;
      b.position.x += puffs[i].drift * dt;
      if (b.position.x > 4200) b.position.x = -4200;
    }
    if (gloom > 0.02) {
      deck.position.x = camPos.x; deck.position.z = camPos.z;
      rain.position.set(camPos.x, camPos.y - 45, camPos.z);
      const arr = rainGeo.attributes.position.array;
      const fall = (150 + gloom * 170) * dt;
      for (let i = 0; i < rainCount; i += 1) {
        const o = i * 6;
        arr[o + 1] -= fall; arr[o + 4] -= fall;      // move head and tail together, keeping the streak length
        if (arr[o + 1] < 0) {
          const lift = span + streakLen;
          arr[o + 1] += lift; arr[o + 4] += lift;
        }
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
  }

  setWeather(0);
  return { setWeather, update, skyDome, clouds };
}
