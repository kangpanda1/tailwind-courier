// Sound, all synthesised: no borrowed samples. The engine is a detuned saw pair whose frequency
// tracks RPM through a low-pass, layered with a filtered-noise prop-wash roar; wind noise rises
// with airspeed; a horn wails near the stall angle; a chime beeps on low fuel; a crash is a burst
// of noise through a fast decay. The AudioContext is only built after a real user gesture (the
// autoplay policy), and every method is safe to call when audio is off, so a headless render never
// touches it.
import { AIRCRAFT } from './config.js';

export function createAudio() {
  let ctx = null, master = null, ready = false, on = true;
  let engOscA, engOscB, engGain, engFilter;
  let windSrc, windGain, windFilter;
  let hornGain, chimeTimer = 0, lowFuel = false;

  function noiseBuffer() {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function start() {
    if (ready || !on) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);

    engGain = ctx.createGain(); engGain.gain.value = 0.0;
    engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 900;
    engOscA = ctx.createOscillator(); engOscA.type = 'sawtooth'; engOscA.frequency.value = 60;
    engOscB = ctx.createOscillator(); engOscB.type = 'square'; engOscB.frequency.value = 61;
    engOscA.connect(engFilter); engOscB.connect(engFilter); engFilter.connect(engGain); engGain.connect(master);
    engOscA.start(); engOscB.start();

    const nb = noiseBuffer();
    windSrc = ctx.createBufferSource(); windSrc.buffer = nb; windSrc.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.7;
    windGain = ctx.createGain(); windGain.gain.value = 0.0;
    windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(master); windSrc.start();

    hornGain = ctx.createGain(); hornGain.gain.value = 0.0;
    const horn = ctx.createOscillator(); horn.type = 'square'; horn.frequency.value = 420;
    horn.connect(hornGain); hornGain.connect(master); horn.start();

    ready = true;
  }

  function update(rd, dt) {
    if (!ready) return;
    const rpmFrac = rd.rpm / AIRCRAFT.maxRpm;
    const f = 40 + rpmFrac * 130;
    engOscA.frequency.setTargetAtTime(f, ctx.currentTime, 0.05);
    engOscB.frequency.setTargetAtTime(f * 1.01, ctx.currentTime, 0.05);
    engFilter.frequency.setTargetAtTime(500 + rpmFrac * 2200, ctx.currentTime, 0.08);
    engGain.gain.setTargetAtTime(0.05 + rpmFrac * 0.22, ctx.currentTime, 0.1);
    const spd = Math.min(1, rd.knots / 120);
    windGain.gain.setTargetAtTime(spd * spd * 0.18, ctx.currentTime, 0.15);
    windFilter.frequency.setTargetAtTime(500 + spd * 1600, ctx.currentTime, 0.2);
    hornGain.gain.setTargetAtTime(rd.stalled ? 0.16 : 0.0, ctx.currentTime, 0.03);
    if (rd.fuelPct < 12 && !lowFuel) { lowFuel = true; chime(660); chimeTimer = 0; }
    if (rd.fuelPct > 16) lowFuel = false;
    if (lowFuel) { chimeTimer -= dt; if (chimeTimer <= 0) { chime(880); chimeTimer = 1.2; } }
  }

  function chime(freq) {
    if (!ready) return;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    o.connect(g); g.connect(master);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    o.start(); o.stop(ctx.currentTime + 0.4);
  }

  function crash() {
    if (!ready) return;
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer();
    const g = ctx.createGain(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200;
    src.connect(lp); lp.connect(g); g.connect(master);
    g.gain.setValueAtTime(0.6, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.7);
    src.start(); src.stop(ctx.currentTime + 0.8);
  }

  function blip(freq) { chime(freq); }

  return {
    start, update, crash, blip,
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); },
    setEnabled(v) { on = v; if (master) master.gain.value = v ? 0.5 : 0; },
  };
}
