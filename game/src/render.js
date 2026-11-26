// The renderer: it builds the three.js scene once (sun and sky lights, the coast, the sky, the
// aircraft, the mission markers) and each frame places the airframe from the flight state, spins
// the prop, drives the camera rig, scrolls the water and clouds, and draws. Orientation is composed
// as q = qYaw * qPitch * qRoll so the mesh's axes match the flight model's Euler product exactly.
import * as THREE from '../vendor/three.module.min.js';
import { CAMERA, SKY, WORLD } from './config.js';
import { createWorld } from './world.js';
import { createSky } from './sky.js';
import { createAircraft } from './aircraft.js';
import { createMissions } from './missions.js';
import { createCamera, CAM_CHASE } from './camera.js';

const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);

export function createRenderer(glCanvas) {
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, window.innerWidth / window.innerHeight, CAMERA.near, CAMERA.far);
  const rig = createCamera(camera);

  const world = createWorld(WORLD.seed);
  rig.setHeightAt(world.heightAt);
  const sky = createSky(scene, world.sunDir);

  // Light: the low sun, a sky/ground hemisphere, and a touch of ambient so shadowed faces stay legible.
  scene.add(world.sun);
  const hemi = new THREE.HemisphereLight(new THREE.Color(SKY.zenith), new THREE.Color('#4a3a2a'), 0.7);
  scene.add(hemi);
  scene.add(new THREE.AmbientLight(0xffffff, 0.18));

  const built = world.buildScene();
  scene.add(built.group);
  const waterMat = built.water.material;

  // A soft contact shadow that sits on the terrain under the aircraft and fades with altitude, so
  // a low pass or touchdown reads as the plane really resting over the ground, not floating.
  const shadowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'); const rg = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    rg.addColorStop(0, 'rgba(0,0,0,0.6)'); rg.addColorStop(0.55, 'rgba(0,0,0,0.28)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0 }));
  shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = -1; scene.add(shadow);

  const aircraft = createAircraft();
  scene.add(aircraft.group);
  const missions = createMissions(world, scene);
  missions.setCarrier(aircraft.group);

  const qy = new THREE.Quaternion(), qx = new THREE.Quaternion(), qz = new THREE.Quaternion();
  const quat = new THREE.Quaternion();

  function placeAircraft(s) {
    aircraft.group.position.set(s.x, s.y, s.z);
    qy.setFromAxisAngle(Y, s.yaw); qx.setFromAxisAngle(X, s.pitch); qz.setFromAxisAngle(Z, s.roll);
    quat.copy(qy).multiply(qx).multiply(qz);
    aircraft.group.quaternion.copy(quat);
    aircraft.setSpin(s.propSpin);
    aircraft.applyDamage(s.damage);
  }

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }

  // Force an exact backing-store size (device-pixel-ratio 1) for a screenshot, independent of the
  // viewport, so a headless window that reserves chrome height still yields a precise 1280x720 canvas.
  function setSize(w, h) {
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    glCanvas.width = w; glCanvas.height = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function syncWater() {
    waterMat.uniforms.uCam.value.copy(camera.position);
  }

  /** Place, aim and draw one frame. dt advances the camera damping, clouds and rain. */
  function draw(s, dt, mode) {
    placeAircraft(s);
    // Ground the plane with a contact shadow that grows and fades with height above the surface.
    const gh = world.heightAt(s.x, s.z);
    const agl = Math.max(0, s.y - gh);
    shadow.position.set(s.x, gh + 0.2, s.z);
    const sc = 7 + Math.min(34, agl * 0.5);
    shadow.scale.set(sc, sc * 0.62, 1);
    shadow.material.opacity = Math.max(0, 0.55 - agl * 0.012);
    rig.update(dt, s);
    sky.update(dt, camera.position);
    waterMat.uniforms.uTime.value = s.time;
    syncWater();
    renderer.render(scene, camera);
  }

  return {
    renderer, scene, camera, rig, world, sky, aircraft, missions, built,
    resize, setSize, draw, placeAircraft,
    setMode(m) { rig.setMode(m); },
    setFraming(f) { rig.setFraming(f); },
    get mode() { return rig.mode; },
    setWeather(g) {
      sky.setWeather(g);
      const f = scene.fog;
      waterMat.uniforms.uFogColor.value.copy(f.color);
      waterMat.uniforms.uFogNear.value = f.near;
      waterMat.uniforms.uFogFar.value = f.far;
    },
    exposure(v) { renderer.toneMappingExposure = v; },
  };
}
