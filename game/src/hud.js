// The heads-up display and the cockpit, drawn on the 2D overlay above the 3D scene. In chase and
// external views it flies a modern glass HUD: an airspeed tape on the left, an altitude tape on the
// right, a heading strip across the top, a flight-director crosshair, vertical-speed and G readouts,
// a fuel and RPM bar, and flashing STALL / OVERSPEED / LOW FUEL warnings — with altitude, speed and
// heading always legible, which is what a flight HUD has to show. In the cockpit view it also paints
// the dashboard: a shaded panel carrying the lit six-pack, raked window posts and a yoke, so the
// frame reads as a cockpit someone is actually sitting in. Overlay screens (title, briefing, the
// landing grade and mission complete) round out the game.
import { HUD, AIRCRAFT } from './config.js';
import { createInstrumentPanel } from './instruments.js';
import { CAM_COCKPIT } from './camera.js';
import { CONTROL_HELP } from './controls.js';

const panel = createInstrumentPanel();

function tape(ctx, x, cy, h, value, unit, perTick, label, color) {
  const half = h / 2;
  ctx.save();
  ctx.beginPath(); ctx.rect(x - 78, cy - half, 150, h); ctx.clip();
  ctx.fillStyle = HUD.panel; ctx.fillRect(x - 78, cy - half, 150, h);
  ctx.strokeStyle = HUD.panelEdge; ctx.lineWidth = 1; ctx.strokeRect(x - 78, cy - half, 150, h);
  ctx.font = `13px ${HUD.font}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  const pxPerUnit = 2.1;
  const top = value + half / pxPerUnit, bot = value - half / pxPerUnit;
  const start = Math.ceil(bot / perTick) * perTick;
  for (let v = start; v <= top; v += perTick) {
    const y = cy - (v - value) * pxPerUnit;
    const major = Math.round(v / perTick) % 2 === 0;
    ctx.strokeStyle = color; ctx.globalAlpha = major ? 0.9 : 0.5; ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x + 30, y); ctx.lineTo(x + (major ? 46 : 40), y); ctx.stroke();
    if (major) { ctx.globalAlpha = 0.95; ctx.fillStyle = color; ctx.fillText(String(Math.round(v)), x + 26, y); }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // The current value in a boxed pointer.
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(x - 78, cy); ctx.lineTo(x - 68, cy - 11); ctx.lineTo(x - 68, cy + 11); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#04120b'; roundRect(ctx, x - 66, cy - 15, 74, 30, 4); ctx.fill();
  ctx.fillStyle = color; ctx.font = `bold 22px ${HUD.font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(Math.round(value)), x - 29, cy);
  ctx.font = `11px ${HUD.uiFont}`; ctx.fillStyle = HUD.dim; ctx.fillText(unit, x - 29, cy + 22);
  ctx.textAlign = 'left'; ctx.fillStyle = HUD.dim; ctx.font = `bold 12px ${HUD.uiFont}`;
  ctx.fillText(label, x - 78, cy - half - 12);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function headingStrip(ctx, cx, y, w, hdg) {
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - w / 2, y - 16, w, 32); ctx.clip();
  ctx.fillStyle = HUD.panel; ctx.fillRect(cx - w / 2, y - 16, w, 32);
  ctx.strokeStyle = HUD.panelEdge; ctx.strokeRect(cx - w / 2, y - 16, w, 32);
  ctx.font = `13px ${HUD.font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const pxPerDeg = 2.4;
  for (let d = -60; d <= 60; d += 5) {
    let deg = ((Math.round(hdg) + d) % 360 + 360) % 360;
    const x = cx + d * pxPerDeg;
    const major = deg % 10 === 0;
    ctx.strokeStyle = HUD.phosphor; ctx.globalAlpha = major ? 0.8 : 0.4; ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x, y + (major ? -12 : -8)); ctx.lineTo(x, y + 12); ctx.stroke();
    if (major) {
      ctx.globalAlpha = 1; ctx.fillStyle = HUD.phosphor;
      const card = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg];
      ctx.fillText(card || String(deg / 10).padStart(2, '0'), x, y - 2);
    }
  }
  ctx.globalAlpha = 1; ctx.restore();
  ctx.fillStyle = HUD.amber; ctx.beginPath(); ctx.moveTo(cx, y + 16); ctx.lineTo(cx - 6, y + 26); ctx.lineTo(cx + 6, y + 26); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#04120b'; roundRect(ctx, cx - 26, y + 26, 52, 22, 4); ctx.fill();
  ctx.fillStyle = HUD.amber; ctx.font = `bold 16px ${HUD.font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(Math.round(hdg)).padStart(3, '0'), cx, y + 37);
}

function crosshair(ctx, cx, cy, rd) {
  ctx.strokeStyle = HUD.phosphor; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 8, cy); ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 26, cy);
  ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6); ctx.stroke();
  // Pitch ladder drifting with the nose, centred on the flight path.
  ctx.save(); ctx.translate(cx, cy + rd.pitchDeg * 3.2); ctx.rotate(-rd.roll);
  ctx.strokeStyle = 'rgba(138,255,193,0.5)'; ctx.lineWidth = 1.5; ctx.font = `10px ${HUD.font}`; ctx.textAlign = 'center';
  for (const p of [-20, -10, 0, 10, 20]) {
    const y = -p * 3.2; const w = p === 0 ? 40 : 26;
    ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(-w * 0.4, y); ctx.moveTo(w * 0.4, y); ctx.lineTo(w, y); ctx.stroke();
    if (p !== 0) ctx.fillText(String(Math.abs(p)), w + 12, y + 3);
  }
  ctx.restore();
}

function bar(ctx, x, y, w, h, frac, color, label, valueText) {
  ctx.fillStyle = HUD.panel; roundRect(ctx, x, y, w, h, 3); ctx.fill();
  ctx.fillStyle = color; roundRect(ctx, x, y, Math.max(2, w * Math.max(0, Math.min(1, frac))), h, 3); ctx.fill();
  ctx.strokeStyle = HUD.panelEdge; ctx.lineWidth = 1; roundRect(ctx, x, y, w, h, 3); ctx.stroke();
  ctx.fillStyle = HUD.ink; ctx.font = `11px ${HUD.uiFont}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 10);
  ctx.textAlign = 'right'; ctx.fillStyle = color; ctx.fillText(valueText, x + w, y - 10);
}

function warn(ctx, cx, y, text, color, blink) {
  if (blink && Math.floor(performance.now() / 250) % 2 === 0) return;
  ctx.font = `bold 20px ${HUD.uiFont}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 24;
  ctx.fillStyle = 'rgba(20,4,4,0.7)'; roundRect(ctx, cx - w / 2, y - 15, w, 30, 5); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 2; roundRect(ctx, cx - w / 2, y - 15, w, 30, 5); ctx.stroke();
  ctx.fillStyle = color; ctx.fillText(text, cx, y);
}

function objectiveBanner(ctx, x, y, obj) {
  ctx.textBaseline = 'top'; ctx.textAlign = 'left';
  ctx.fillStyle = HUD.panel; roundRect(ctx, x, y, 320, 78, 6); ctx.fill();
  ctx.strokeStyle = HUD.panelEdge; ctx.lineWidth = 1; roundRect(ctx, x, y, 320, 78, 6); ctx.stroke();
  ctx.fillStyle = HUD.amber; ctx.font = `bold 16px ${HUD.uiFont}`; ctx.fillText(obj.title.toUpperCase(), x + 12, y + 8);
  ctx.fillStyle = HUD.phosphor; ctx.font = `12px ${HUD.uiFont}`;
  let line = '';
  if (obj.type === 'ring') line = `Rings ${obj.ringsPassed}/${obj.ringTotal}`;
  else if (obj.type === 'courier') line = obj.phase === 'pickup' ? 'Pick up the crate' : obj.phase === 'deliver' ? 'Deliver to Haven Reach' : 'Delivered';
  else line = obj.phase === 'search' ? 'Find the flare' : obj.phase === 'return' ? 'Return to Gull Point' : 'Rescued';
  ctx.fillText(line, x + 12, y + 30);
  if (obj.target) {
    ctx.fillStyle = HUD.ink; ctx.font = `12px ${HUD.font}`;
    ctx.fillText(`DIST ${(Math.hypot(obj.target.dx, obj.target.dz) / 1000).toFixed(2)} km`, x + 12, y + 52);
    // dy is the height difference TO the target, so spell out the sense instead of printing a signed
    // number that reads like a broken altitude.
    const dy = Math.round(obj.target.dy);
    const hint = Math.abs(dy) < 25 ? 'AT LEVEL' : dy < 0 ? `DESCEND ${-dy}` : `CLIMB ${dy}`;
    ctx.fillText(hint, x + 150, y + 52);
  }
  ctx.fillStyle = HUD.phosphor; ctx.font = `bold 14px ${HUD.font}`; ctx.textAlign = 'right';
  ctx.fillText(`${obj.score}`, x + 308, y + 52);
  ctx.textAlign = 'left';
}

function cockpitFrame(ctx, w, h, rd) {
  // Glareshield and panel across the lower third, with the six-pack lit on it.
  const panelTop = h * 0.66;
  // The panel face: dark moulded composite, lighter along its curved top edge so it catches the sky.
  const grad = ctx.createLinearGradient(0, panelTop - 40, 0, h);
  grad.addColorStop(0, '#2b333d'); grad.addColorStop(0.12, '#1a212a'); grad.addColorStop(0.6, '#10161d'); grad.addColorStop(1, '#070b0f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, panelTop + 30);
  ctx.quadraticCurveTo(w / 2, panelTop - 40, w, panelTop + 30); ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  // A bright lip along the glareshield, the single strongest cue that this is a physical dashboard.
  ctx.strokeStyle = 'rgba(150,172,196,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, panelTop + 30); ctx.quadraticCurveTo(w / 2, panelTop - 40, w, panelTop + 30); ctx.stroke();
  // Panel seam and moulded ribs, so the face is not one flat black sheet.
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, h * 0.82); ctx.quadraticCurveTo(w / 2, h * 0.80, w, h * 0.82); ctx.stroke();
  for (const rx of [0.22, 0.78]) {
    ctx.strokeStyle = 'rgba(255,255,255,0.045)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(w * rx, panelTop + 40); ctx.lineTo(w * rx, h); ctx.stroke();
  }
  // Window posts (the wing struts) framing the view.
  ctx.strokeStyle = '#12181f'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(w * 0.28, panelTop - 20); ctx.lineTo(w * 0.2, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.72, panelTop - 20); ctx.lineTo(w * 0.8, 0); ctx.stroke();

  // The six flight instruments, centred on the panel in the basic-T arrangement.
  panel.cluster(ctx, w / 2, h * 0.83, Math.min(1.05, w / 1240), { ...rd, pitch: rd.pitchDeg * Math.PI / 180 });
  // Engine gauges sit outboard on a real panel, not inside the flight cluster.
  panel.engineStrip(ctx, w * 0.90, h * 0.80, Math.min(1.05, w / 1240), rd);
  // Left pedestal: throttle, mixture and carb heat levers.
  throttleQuadrant(ctx, w * 0.10, h * 0.86);
  // Radio and moving-map units under the cluster, vents and breakers in the corners.
  radioStack(ctx, w * 0.365, h * 0.955, 84, 52);
  gpsUnit(ctx, w * 0.635, h * 0.955, 104, 56);
  ventGrille(ctx, w * 0.06, h * 0.72, 58, 24);
  ventGrille(ctx, w * 0.94, h * 0.94, 58, 24);
  breakerRow(ctx, w * 0.045, h * 0.955, 5);
  // A yoke in front of the pilot.
  ctx.strokeStyle = '#1a2128'; ctx.lineWidth = 14; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(w / 2 - 70, h - 8); ctx.lineTo(w / 2 - 70, h - 52); ctx.lineTo(w / 2 + 70, h - 52); ctx.lineTo(w / 2 + 70, h - 8); ctx.stroke();
  ctx.fillStyle = '#20262e'; roundRect(ctx, w / 2 - 26, h - 66, 52, 26, 6); ctx.fill();
}

/** Throttle, mixture and carb-heat levers on the left pedestal — the detail a bush-plane panel needs. */
function throttleQuadrant(ctx, cx, cy) {
  ctx.fillStyle = '#0c1218'; roundRect(ctx, cx - 34, cy - 34, 68, 68, 6); ctx.fill();
  ctx.strokeStyle = '#39424c'; ctx.lineWidth = 1; roundRect(ctx, cx - 34, cy - 34, 68, 68, 6); ctx.stroke();
  const levers = [['THR', -18, HUD.phosphor], ['MIX', 0, HUD.dim], ['CARB', 18, HUD.dim]];
  for (const [tag, dx, col] of levers) {
    ctx.fillStyle = '#1b232b'; roundRect(ctx, cx + dx - 5, cy - 26, 10, 40, 3); ctx.fill();
    // The throttle is pushed forward, the mixture rich, so the quadrant reads as "flying".
    const knobY = tag === 'THR' ? cy - 20 : cy - 10;
    ctx.fillStyle = col === HUD.phosphor ? '#11161d' : '#2b333c';
    roundRect(ctx, cx + dx - 7, knobY, 14, 9, 3); ctx.fill();
    ctx.fillStyle = col; ctx.fillRect(cx + dx - 5, knobY + 3, 10, 2);
    ctx.fillStyle = HUD.dim; ctx.font = `8px ${HUD.uiFont}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(tag, cx + dx, cy + 18);
  }
}

function breakerRow(ctx, x, y, n) {
  ctx.fillStyle = 'rgba(8,12,16,0.85)'; roundRect(ctx, x - 6, y - 12, n * 14 + 12, 24, 4); ctx.fill();
  for (let i = 0; i < n; i += 1) {
    ctx.fillStyle = '#2c343d'; roundRect(ctx, x + i * 14, y - 7, 9, 14, 2); ctx.fill();
    ctx.fillStyle = i === 2 ? HUD.amber : '#454e58'; ctx.fillRect(x + i * 14 + 2, y - 4, 5, 3);
  }
}

function ventGrille(ctx, cx, cy, vw, vh) {
  ctx.fillStyle = 'rgba(6,9,13,0.9)'; roundRect(ctx, cx - vw / 2, cy - vh / 2, vw, vh, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(120,138,158,0.22)'; ctx.lineWidth = 1.5;
  for (let i = 1; i < 5; i += 1) {
    const y = cy - vh / 2 + (vh / 5) * i;
    ctx.beginPath(); ctx.moveTo(cx - vw / 2 + 4, y); ctx.lineTo(cx + vw / 2 - 4, y); ctx.stroke();
  }
}

function radioStack(ctx, cx, cy, rw, rh) {
  ctx.fillStyle = '#0b1015'; roundRect(ctx, cx - rw / 2, cy - rh / 2, rw, rh, 5); ctx.fill();
  ctx.strokeStyle = '#39424c'; ctx.lineWidth = 1; roundRect(ctx, cx - rw / 2, cy - rh / 2, rw, rh, 5); ctx.stroke();
  // Two stacked line-of-sight radios, each with a green frequency window.
  for (let i = 0; i < 2; i += 1) {
    const yy = cy - rh / 2 + 5 + i * (rh / 2);
    ctx.fillStyle = '#04140c'; roundRect(ctx, cx - rw / 2 + 6, yy, rw * 0.52, rh / 2 - 10, 3); ctx.fill();
    ctx.fillStyle = HUD.phosphor; ctx.font = `11px ${HUD.font}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(i === 0 ? '118.30' : '122.80', cx - rw / 2 + 10, yy + (rh / 2 - 10) / 2);
    ctx.fillStyle = '#2b333c'; ctx.beginPath(); ctx.arc(cx + rw / 2 - 12, yy + (rh / 2 - 10) / 2, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5b656f'; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(cx + rw / 2 - 12, yy + (rh / 2 - 10) / 2 - 5); ctx.lineTo(cx + rw / 2 - 12, yy + (rh / 2 - 10) / 2 + 5); ctx.stroke();
  }
}

function gpsUnit(ctx, cx, cy, gw, gh) {
  ctx.fillStyle = '#0a0f14'; roundRect(ctx, cx - gw / 2, cy - gh / 2, gw, gh, 5); ctx.fill();
  ctx.strokeStyle = '#39424c'; ctx.lineWidth = 1; roundRect(ctx, cx - gw / 2, cy - gh / 2, gw, gh, 5); ctx.stroke();
  // A little moving map: the coastline, the course leg and the aircraft symbol at the tail of it.
  const mx = cx - gw / 2 + 5, my = cy - gh / 2 + 5, mw = gw - 10, mh = gh - 16;
  ctx.save(); ctx.beginPath(); ctx.rect(mx, my, mw, mh); ctx.clip();
  ctx.fillStyle = '#062230'; ctx.fillRect(mx, my, mw, mh);
  ctx.fillStyle = 'rgba(90,150,90,0.55)';
  ctx.beginPath(); ctx.moveTo(mx, my + mh * 0.7); ctx.quadraticCurveTo(mx + mw * 0.4, my + mh * 0.35, mx + mw, my + mh * 0.6);
  ctx.lineTo(mx + mw, my + mh); ctx.lineTo(mx, my + mh); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = HUD.amber; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(mx + mw * 0.2, my + mh * 0.85); ctx.lineTo(mx + mw * 0.8, my + mh * 0.2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = HUD.phosphor;
  ctx.beginPath(); ctx.moveTo(mx + mw * 0.2, my + mh * 0.85); ctx.lineTo(mx + mw * 0.16, my + mh * 0.95); ctx.lineTo(mx + mw * 0.24, my + mh * 0.95); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = HUD.dim; ctx.font = `9px ${HUD.uiFont}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('NAV', cx, cy + gh / 2 - 6);
}

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Force an exact logical size with device-pixel-ratio 1, for a screenshot canvas.
  function setSize(pw, ph) {
    dpr = 1; w = pw; h = ph;
    canvas.width = pw; canvas.height = ph;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function drawFlightHud(rd, obj, mode, opts = {}) {
    ctx.clearRect(0, 0, w, h);
    if (mode === CAM_COCKPIT) { cockpitFrame(ctx, w, h, rd); if (opts.inset) attitudeInset(ctx, w, h, rd); return; }
    crosshair(ctx, w / 2, h / 2, rd);
    tape(ctx, 120, h / 2, h * 0.5, rd.knots, 'KT', 10, 'AIRSPEED', HUD.phosphor);
    tape(ctx, w - 120, h / 2, h * 0.5, rd.altitudeFt, 'FT', 100, 'ALTITUDE', HUD.phosphor);
    headingStrip(ctx, w / 2, 40, 320, rd.heading);
    // Vertical speed, clear of the altitude tape so neither label is overlapped.
    ctx.save(); ctx.translate(w - 236, h / 2);
    const vs = Math.max(-1, Math.min(1, rd.vspeedFpm / 2000));
    ctx.fillStyle = HUD.panel; roundRect(ctx, -14, -90, 28, 180, 4); ctx.fill();
    ctx.strokeStyle = HUD.panelEdge; roundRect(ctx, -14, -90, 28, 180, 4); ctx.stroke();
    ctx.fillStyle = vs < 0 ? HUD.caution : HUD.phosphor;
    const bh = Math.abs(vs) * 88;
    ctx.fillRect(-10, vs < 0 ? 0 : -bh, 20, bh);
    ctx.fillStyle = HUD.dim; ctx.font = `11px ${HUD.font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('V/S', 0, -104);
    ctx.fillStyle = HUD.ink; ctx.fillText(String(Math.round(rd.vspeedFpm)), 0, 104);
    ctx.restore();
    // G-load and heading-under-you.
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = HUD.ink; ctx.font = `bold 14px ${HUD.font}`;
    ctx.fillText(`${rd.gLoad.toFixed(1)} G`, 120, h / 2 + h * 0.25 + 12);
    // Fuel and RPM bars, bottom centre.
    bar(ctx, w / 2 - 120, h - 60, 110, 12, rd.fuelPct / 100, rd.fuelPct < 15 ? HUD.danger : HUD.phosphor, 'FUEL', `${Math.round(rd.fuelPct)}%`);
    bar(ctx, w / 2 + 10, h - 60, 110, 12, rd.rpm / AIRCRAFT.maxRpm, rd.rpm > AIRCRAFT.maxRpm * 0.95 ? HUD.danger : HUD.amber, 'RPM', String(Math.round(rd.rpm)));
    objectiveBanner(ctx, 20, 20, obj);
    // Damage readout.
    if (rd.damage > 0.02) bar(ctx, w - 230, h - 60, 110, 12, 1 - rd.damage, rd.damage > 0.6 ? HUD.danger : HUD.caution, 'AIRFRAME', `${Math.round((1 - rd.damage) * 100)}%`);
    // Warnings.
    let wy = h * 0.28;
    if (rd.stalled) { warn(ctx, w / 2, wy, 'STALL', HUD.danger, true); wy += 40; }
    if (rd.overspeed) { warn(ctx, w / 2, wy, 'OVERSPEED', HUD.danger, true); wy += 40; }
    if (rd.fuelPct < 12) { warn(ctx, w / 2, wy, 'LOW FUEL', HUD.caution, false); wy += 40; }
    if (rd.damage > 0.5) warn(ctx, w / 2, wy, 'AIRFRAME DAMAGE', HUD.caution, false);
    if (obj.message) {
      ctx.fillStyle = HUD.phosphor; ctx.font = `bold 18px ${HUD.uiFont}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(obj.message, w / 2, h * 0.14);
    }
    // An inset attitude gauge is asked for by instrument-flying shots in any camera mode, so honour it
    // here too rather than only on the cockpit path above.
    if (opts.inset) attitudeInset(ctx, w, h, rd);
  }

  function drawOverlay(title, lines, prompt, extra) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(6,10,18,0.72)'; ctx.fillRect(0, 0, w, h);
    const pw = Math.min(720, w - 80), ph = 380 + (extra ? 120 : 0);
    const px = (w - pw) / 2, py = (h - ph) / 2;
    ctx.fillStyle = 'rgba(10,18,28,0.95)'; roundRect(ctx, px, py, pw, ph, 14); ctx.fill();
    ctx.strokeStyle = HUD.panelEdge; ctx.lineWidth = 2; roundRect(ctx, px, py, pw, ph, 14); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = HUD.amber; ctx.font = `bold 46px ${HUD.uiFont}`; ctx.fillText(title, w / 2, py + 66);
    ctx.fillStyle = HUD.ink; ctx.font = `18px ${HUD.uiFont}`;
    lines.forEach((ln, i) => ctx.fillText(ln, w / 2, py + 128 + i * 30));
    if (extra) {
      ctx.font = `14px ${HUD.font}`; ctx.fillStyle = HUD.phosphor;
      extra.forEach((ln, i) => ctx.fillText(ln, w / 2, py + 128 + lines.length * 30 + 20 + i * 24));
    }
    if (prompt) {
      ctx.fillStyle = HUD.amber; ctx.font = `bold 22px ${HUD.uiFont}`;
      ctx.fillText(prompt, w / 2, py + ph - 44);
    }
  }

  function drawHelp() {
    ctx.fillStyle = 'rgba(6,10,18,0.8)'; ctx.fillRect(w - 300, 120, 280, 30 + CONTROL_HELP.length * 26);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = HUD.amber; ctx.font = `bold 16px ${HUD.uiFont}`; ctx.fillText('CONTROLS', w - 284, 140);
    ctx.font = `14px ${HUD.font}`;
    CONTROL_HELP.forEach(([key, what], i) => {
      ctx.fillStyle = HUD.phosphor; ctx.fillText(key, w - 284, 168 + i * 26);
      ctx.fillStyle = HUD.ink; ctx.fillText(what, w - 190, 168 + i * 26);
    });
  }

  function attitudeInset(ctxRef, ww, hh, rd) {
    // A single lit attitude gauge in the corner, so an instrument-flying shot shows the wings level.
    const cx = ww - 92, cy = hh - 150, r = 62;
    ctx.save();
    ctx.fillStyle = 'rgba(6,10,18,0.55)'; roundRect(ctx, cx - r - 8, cy - r - 8, (r + 8) * 2, (r + 8) * 2, 10); ctx.fill();
    ctx.restore();
    panel.gauge(ctx, 'attitude', cx, cy, r, { ...rd, label: 'ATTITUDE', pitch: rd.pitchDeg * Math.PI / 180 });
  }

  function drawGradeCard(grade, keepHud) {
    // The landing report: how the touch-down read, in a card over the scene. Called with keepHud it
    // composites onto the tapes already drawn, which is how a still frame shows the readouts and the
    // score at once; the play-mode grade screen clears, as before.
    if (!keepHud) ctx.clearRect(0, 0, w, h);
    const cw = 360, ch = 168, cx = (w - cw) / 2, cy = h - ch - 40;
    ctx.fillStyle = 'rgba(8,16,26,0.9)'; roundRect(ctx, cx, cy, cw, ch, 12); ctx.fill();
    ctx.strokeStyle = grade.quality > 0.6 ? HUD.phosphor : grade.quality > 0.3 ? HUD.caution : HUD.danger;
    ctx.lineWidth = 2; roundRect(ctx, cx, cy, cw, ch, 12); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = HUD.amber; ctx.font = `bold 26px ${HUD.uiFont}`; ctx.fillText(grade.title, w / 2, cy + 34);
    ctx.font = `15px ${HUD.font}`; ctx.fillStyle = HUD.ink; ctx.textAlign = 'left';
    ctx.fillText(`Vertical speed   ${Math.round(grade.vspeed)} fpm`, cx + 26, cy + 74);
    ctx.fillText(`Alignment        ${Math.round(grade.align * 100)}%`, cx + 26, cy + 100);
    ctx.fillText(`Touch-down speed ${Math.round(grade.knots)} kt`, cx + 26, cy + 126);
    ctx.textAlign = 'right'; ctx.fillStyle = HUD.phosphor; ctx.font = `bold 22px ${HUD.font}`;
    ctx.fillText(`+${grade.points}`, cx + cw - 26, cy + 100);
  }

  return { resize, setSize, drawFlightHud, drawOverlay, drawHelp, drawGradeCard, get size() { return { w, h }; } };
}
