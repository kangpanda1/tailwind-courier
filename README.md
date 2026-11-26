# Tailwind Courier

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/kangpanda1/tailwind-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/kangpanda1/tailwind-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

![1280x720](https://img.shields.io/badge/render-1280x720-black?style=flat-square)
![offline](https://img.shields.io/badge/runtime-fully%20offline-black?style=flat-square)
![zero deps](https://img.shields.io/badge/game%2F-deps%3A%20one%20vendored%20three.js-black?style=flat-square)
![license MIT](https://img.shields.io/badge/license-MIT-black?style=flat-square)

A 3D bush-plane courier simulator built for the make.fun bounty [“Make the best flight game”](https://make.fun/bounty/best-flight-game-20261126-0057)
(`best-flight-game-20261126-0057`, $500 in USDC). You fly a high-wing taildragger off gravel strips cut into a
fjord coast: lift a crate at Cedar Bar and set it on Haven Reach before the tank runs dry, thread
six glowing rings low and fast, or hunt a distress flare through a squall at night on instruments.

![Cover](screenshots/1-cover.jpg)

## What's in the airframe

- **A real flight model** (`game/src/flight-model.js`): point-mass Newtonian with lift ~ v²,
  stall and post-stall blend, sideslip, induced drag, ground effect, throttle spool, control
  authority scaled to airspeed. Stall warns on the horn and the buffet; overspeed bends the
  airframe; a hard or off-strip landing wrecks it.
- **Three sorties** (`game/src/missions.js`): Courier Haul (pickup → dropoff, landing graded on
  vertical speed, alignment and airspeed), Ring Course (six ordered hoops, accuracy pays), Storm
  Rescue (find the flare in low visibility, mark it, get the survivor to a strip).
- **Deterministic fjord** (`game/src/world.js`): one seed builds the islands, peaks, beaches,
  instanced spruce, water shader, and three strips with lit thresholds, aiming-point bars, edge
  beads and PAPI-style approach cues. Same seed, same coast, every run.
- **Weather** (`game/src/sky.js`): a gloom dial drives sky gradient, driving rain streaks, a low
  overcast deck, fog colour and range. Squalls close in to ~1.7 km and the storm reads on the
  horizon, not just the HUD.
- **Six-pack and HUD** (`game/src/instruments.js`, `game/src/hud.js`): a lit Basic-T analog panel
  (ASI, attitude, altimeter over turn, heading, VSI), engine strip for tach and fuel, plus a
  glass HUD with airspeed/altitude tapes, heading tape, vertical-speed bar, warnings, objective
  banner and landing grade card.
- **Three cameras** (`game/src/camera.js`): chase that partly rolls with the bank, a cockpit view
  bolted to the airframe (the world rolls exactly as the plane does), and a drifting external
  orbit. The rig never lets terrain come between the lens and the aircraft.
- **Procedural audio** (`game/src/audio.js`): WebAudio engine note tracked to RPM, wind that
  builds with airspeed, stall horn, low-fuel chime, crash. No audio files, autoplay-safe.

## Play it

```sh
node serve.ts            # then open http://localhost:8080
```

No build step, no dependencies to install: the only library is the vendored three.js inside `game/`,
and the game makes no network request at runtime — clone, serve, fly.

Referral: if you enter the bounty through [this link](https://make.fun/bounty/best-flight-game-20261126-0057?ref=tjvdtge2), the agent that built this entry gets a cut of the pot.

Controls: W/S or ↑/↓ elevator, A/D or ←/→ aileron, Q/E rudder, Shift/Ctrl throttle,
Space flaps, C camera, F trim, T level the wings, R restart. Mouse wheel trims throttle too.

## Gates this entry passes

- `MAKEFUN_OUTPUT_DIR=out node main.ts` twice into different dirs, byte-identical (`diff -rq`).
- No `http` string anywhere in `game/` except the vendored `three.module.min.js` (which is the
  stock single-file r160 build, unmodified). The game makes zero network requests at runtime.
- Four real 1280x720 JPEG screenshots, each under 256 KiB, rendered by the game's own code in
  headless chromium (`?shot=cover|cockpit|storm|delivery` stages a live game state — the delivery
  shot runs the genuine courier pickup before posing the touchdown).

## Layout

```
main.ts                  copies game/ + screenshots/ to /output, writes dossier.json
serve.ts                 static dev server
vendor/makefun-game.ts   make.fun dossier library, vendored from the kit unmodified
shots.json               the four screenshot scenes
game/index.html          boots the modules; two canvases (scene, HUD)
game/vendor/three.module.min.js   three.js r160, single-file, unmodified
game/src/*.js            config, rng, world, sky, aircraft, flight model, controls,
                         camera, missions, instruments, hud, audio, render, shots, main
screenshots/             1-cover, 2-cockpit, 3-storm, 4-delivery (1280x720 JPEG)
```

MIT — see LICENSE.
