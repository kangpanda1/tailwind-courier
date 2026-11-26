// Every tunable number and colour for Tailwind, in one place, so the flight feel and the look are
// adjusted without hunting through the modules. Units are metric and seconds: metres, m/s, radians.

// ---- World generation (a deterministic fjord coast) -----------------------------------------
export const WORLD = {
  seed: 20261126,
  extent: 9000,          // half-size of the sea plane, metres
  seaLevel: 0,
  terrainHalf: 6800,     // terrain mesh covers +/- this many metres, far enough to show the backdrop peaks
  terrainSeg: 212,
  islandCount: 7,
  maxIslandRadius: 1500,
  hillHeight: 360,       // tallest near peak, metres
  treeCount: 5600,       // instanced conifers across the islands
  fogNear: 900,
  fogFar: 7200,
};

// ---- Sky, sun and water ---------------------------------------------------------------------
export const SKY = {
  zenith: '#3d8ede',     // a bright daylight blue: darker values come out mauve after ACES tone mapping
  horizon: '#ffd0a4',    // warm haze at the waterline (low golden sun), kept pale so it does not mud the blue
  sunColor: '#fff8dc',
  sunDir: [-0.42, 0.30, -0.86], // normalized in sky.js; a low western sun for long warm light
  stormZenith: '#5d6874',  // overcast ceiling: a mid grey, not black — a squall is dim daylight, not night
  stormHorizon: '#8e979f',
  waterDeep: '#0e2f4c',
  waterShallow: '#2f7fa8',
  waterSpec: '#ffe9c0',
  cloudCount: 26,
};

// ---- The aircraft: a high-wing single-engine tailwheel bush plane ---------------------------
export const AIRCRAFT = {
  mass: 1100,            // kg, all up with cargo
  gravity: 9.81,
  wingArea: 16.2,        // m^2
  rho: 1.05,             // air density at low altitude
  maxThrust: 4200,       // N at full throttle, static
  clSlope: 5.2,          // lift-curve slope per radian
  cl0: 0.16,             // zero-AoA camber
  alphaStall: 0.28,      // rad (~16 deg): beyond this the wing drops its lift
  clDrag: 0.055,         // induced drag factor
  parasiteDrag: 0.028,   // flat plate drag
  rollAuthority: 2.6,    // rad/s at full aileron, scaled by airspeed
  pitchAuthority: 1.5,
  yawAuthority: 0.55,
  adverseYaw: 0.28,      // yaw induced by aileron
  pitchStatic: 0.9,      // nose-weighs-down restoring tendency
  levelAssist: 0.55,     // gentle roll auto-level when the stick is centred
  cruiseSpeed: 42,       // m/s reference for control scaling
  stallSpeed: 23,        // m/s at cruise configuration
  vne: 92,               // m/s never exceed
  gearHeight: 1.85,      // metres from the airframe origin to the wheels: the main tyres bottom at
                         // -1.92 and the tailwheel, once the tail is lowered to its parked incidence,
                         // at the same height, so 1.85 is what lets all three rest on the strip.
  fuelKg: 118,           // full tank mass of avgas
  fuelBurn: 0.0062,      // kg per second per unit throttle
  cruiseRpm: 2350,
  maxRpm: 2700,
  propRadius: 0.95,
};

// ---- Control mapping and feel ---------------------------------------------------------------
export const CONTROLS = {
  pitchRate: 1.7,        // rad/s of elevator commanded per second of key hold
  rollRate: 2.2,
  rudderRate: 1.6,
  throttleRate: 0.55,    // per second
  trimRate: 0.5,
  deadzone: 0.06,
  maxStick: 1,
};

// ---- Cameras --------------------------------------------------------------------------------
export const CAMERA = {
  chase: { dist: 13, height: 4.2, look: 6.5, damp: 5.5 },
  cockpit: { offset: [0, 1.02, 0.4], look: 22, damp: 14 },
  external: { dist: 20, height: 6, orbit: 0.5 },
  fov: 62,
  near: 0.4,
  far: 16000,
};
// ---- Instruments and HUD --------------------------------------------------------------------
export const HUD = {
  font: 'ui-monospace, "SF Mono", "Consolas", monospace',
  uiFont: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  phosphor: '#8affc1',
  dim: '#3f7d63',
  amber: '#ffcf6b',
  caution: '#ff9f43',
  danger: '#ff5a5a',
  ink: '#eaf2ff',
  panel: 'rgba(9,16,26,0.62)',
  panelEdge: 'rgba(138,255,193,0.35)',
};

// ---- Mission design -------------------------------------------------------------------------
export const MISSION = {
  ringCount: 6,
  ringRadius: 46,        // metres, the glowing course rings
  ringGap: 620,          // metres between successive rings
  cargoSize: 1.6,
  scoreCourierBase: 1000,
  scoreRing: 250,
  scoreSmoothLanding: 600,
};

export const PALETTE = {
  fuselage: '#f4efe4',
  fuselageTrim: '#c9d3dd',
  accent: '#ff7a1e',     // the signature orange of the cowl, wingtips and tail flash
  accentDeep: '#e5484d',
  cabin: '#1b2735',
  glass: '#bfe4f2',
  wheel: '#20242c',
  tire: '#141414',
  strut: '#d7dde4',
  prop: '#2b2f36',
  spinner: '#ffce4a',
  crate: '#b9793a',
  crateBand: '#6a4420',
  runway: '#3a3f47',
  runwayStripe: '#e8edf2',
  runwayLight: '#fff2b0',
  hangar: '#7c3b32',
  windsock: '#ff7a1e',
  tree: '#2f5d34',
  treeDark: '#254a2b',
  trunk: '#3a2c20',
  rock: '#6b6257',
  snow: '#eef4f8',
  grass: '#4a7a3f',
  flare: '#ff5a3c',
};

/** localStorage key for the best score (this browser only; no network). */
export const BEST_KEY = 'tailwind.best';

/** Fixed simulation step, seconds: 60 physics updates a second whatever the frame rate. */
export const STEP = 1 / 60;
