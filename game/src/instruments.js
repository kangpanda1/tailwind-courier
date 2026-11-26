// Steam gauges, drawn on the 2D overlay: a six-pack that looks flown rather than diagrammed. Each
// dial has a lit face, a machined bezel, calibrated ticks and numerals, and a red needle that
// trails the aircraft state. The attitude indicator rolls and pitches with the plane; the turn
// coordinator's ball slips with sideslip; the ASI carries the coloured arc band and a red Vne
// line; the altimeter, fuel and tach read true. createInstrumentPanel lays them out for the
// cockpit view and as a corner cluster for chase/external.
import { HUD, AIRCRAFT } from './config.js';

const TAU = Math.PI * 2;
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bezel(ctx, cx, cy, r, label) {
  // Machined bezel ring.
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#2a323c'); g.addColorStop(0.7, '#141a20'); g.addColorStop(1, '#05080b');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  // Instrument backlight: a soft glow rising from behind the frosted face so the dial reads as lit.
  const bl = ctx.createRadialGradient(cx, cy + r * 0.1, r * 0.15, cx, cy, r * 0.86);
  bl.addColorStop(0, 'rgba(150,220,180,0.16)'); bl.addColorStop(0.7, 'rgba(90,170,140,0.07)'); bl.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bl; ctx.beginPath(); ctx.arc(cx, cy, r * 0.86, 0, TAU); ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.07); ctx.strokeStyle = '#454e58';
  ctx.beginPath(); ctx.arc(cx, cy, r - ctx.lineWidth * 0.5, 0, TAU); ctx.stroke();
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(180,200,220,0.25)';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, 0, TAU); ctx.stroke();
  ctx.fillStyle = HUD.phosphor; ctx.font = `bold ${Math.round(r * 0.15)}px ${HUD.uiFont}`; ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.84);
}
function needle(ctx, cx, cy, angle, len, w, color) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(-w, 0); ctx.lineTo(0, -len); ctx.lineTo(w, 0); ctx.lineTo(0, len * 0.25); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#d7dde4'; ctx.beginPath(); ctx.arc(cx, cy, w * 1.6, 0, TAU); ctx.fill();
}
function ticks(ctx, cx, cy, r, from, to, count, major, numerals) {
  ctx.strokeStyle = HUD.dim; ctx.lineWidth = 1;
  for (let i = 0; i <= count; i += 1) {
    const a = from + (to - from) * (i / count);
    const big = i % major === 0;
    const r2 = r - (big ? r * 0.2 : r * 0.11);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r * 0.82), cy + Math.sin(a) * (r * 0.82));
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
    if (big && numerals) {
      ctx.fillStyle = HUD.ink; ctx.font = `${Math.round(r * 0.17)}px ${HUD.uiFont}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const nr = r - r * 0.36;
      ctx.fillText(String(numerals(i)), cx + Math.cos(a) * nr, cy + Math.sin(a) * nr);
    }
  }
}

function attitude(ctx, cx, cy, r, rd) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, 0, TAU); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-rd.roll);
  const shift = rd.pitch * r * 1.4;
  ctx.fillStyle = '#3d6fb0'; ctx.fillRect(-r, -r + shift, r * 2, r);      // sky
  ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-r, shift, r * 2, r);           // ground
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-r * 0.8, shift); ctx.lineTo(r * 0.8, shift); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.font = `${Math.round(r * 0.14)}px ${HUD.uiFont}`; ctx.textAlign = 'center';
  for (const p of [-20, -10, 10, 20]) {
    const yy = shift - (p / 30) * r * 0.8; const w = (Math.abs(p) % 20 === 0 ? r * 0.4 : r * 0.22);
    ctx.beginPath(); ctx.moveTo(-w, yy); ctx.lineTo(w, yy); ctx.stroke();
    if (Math.abs(p) % 20 === 0) ctx.fillText(String(Math.abs(p)), w + r * 0.12, yy + 3);
  }
  ctx.restore();
  // Fixed miniature aircraft and bank scale.
  ctx.strokeStyle = HUD.amber; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx - r * 0.34, cy); ctx.lineTo(cx - r * 0.12, cy); ctx.moveTo(cx + r * 0.12, cy); ctx.lineTo(cx + r * 0.34, cy); ctx.stroke();
  ctx.fillStyle = HUD.amber; ctx.beginPath(); ctx.arc(cx, cy, r * 0.05, 0, TAU); ctx.fill();
  for (const a of [-60, -30, 0, 30, 60]) {
    const ang = (-90 + a) * Math.PI / 180;
    ctx.strokeStyle = a === 0 ? HUD.amber : HUD.dim; ctx.lineWidth = a === 0 ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r * 0.82, cy + Math.sin(ang) * r * 0.82);
    ctx.lineTo(cx + Math.cos(ang) * r * 0.72, cy + Math.sin(ang) * r * 0.72); ctx.stroke();
  }
  // Bank pointer that follows roll.
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-rd.roll);
  ctx.fillStyle = HUD.amber; ctx.beginPath(); ctx.moveTo(0, -r * 0.82); ctx.lineTo(-r * 0.06, -r * 0.7); ctx.lineTo(r * 0.06, -r * 0.7); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function asi(ctx, cx, cy, r, knots) {
  const maxK = Math.round(AIRCRAFT.vne * 1.9438 * 1.1);
  ticks(ctx, cx, cy, r * 0.82, -Math.PI * 0.75, Math.PI * 0.75, 12, 2, (i) => Math.round((maxK * i) / 12 / 10) * 10);
  // Colour band: green cruise, yellow caution, a red line at Vne.
  const arc = (a0, a1, col) => { ctx.strokeStyle = col; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.arc(cx, cy, r * 0.66, a0, a1); ctx.stroke(); };
  const ang = (k) => -Math.PI * 0.75 + (k / maxK) * Math.PI * 1.5;
  arc(ang(AIRCRAFT.stallSpeed * 1.9438), ang(AIRCRAFT.cruiseSpeed * 1.9438), '#3bff7a55');
  arc(ang(AIRCRAFT.cruiseSpeed * 1.9438), ang(AIRCRAFT.vne * 1.9438), '#ffcf6b55');
  ctx.strokeStyle = HUD.danger; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang(AIRCRAFT.vne * 1.9438)) * r * 0.5, cy + Math.sin(ang(AIRCRAFT.vne * 1.9438)) * r * 0.5);
  ctx.lineTo(cx + Math.cos(ang(AIRCRAFT.vne * 1.9438)) * r * 0.82, cy + Math.sin(ang(AIRCRAFT.vne * 1.9438)) * r * 0.82); ctx.stroke();
  needle(ctx, cx, cy, ang(knots) + Math.PI / 2, r * 0.72, r * 0.05, HUD.danger);
  ctx.fillStyle = HUD.ink; ctx.font = `bold ${Math.round(r * 0.24)}px ${HUD.font}`; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(knots)), cx, cy + r * 0.4);
}

function altimeter(ctx, cx, cy, r, ft) {
  ticks(ctx, cx, cy, r * 0.82, -Math.PI * 0.75, Math.PI * 0.75, 10, 1, (i) => i);
  const ft1000 = ((ft % 1000) / 1000);
  needle(ctx, cx, cy, -Math.PI * 0.75 + ft1000 * TAU * 0.75 + Math.PI / 2, r * 0.7, r * 0.05, HUD.danger); // short hand: hundreds
  const k = Math.floor(ft / 1000) % 10;
  needle(ctx, cx, cy, -Math.PI * 0.75 + (k / 10) * TAU * 0.75 + Math.PI / 2, r * 0.42, r * 0.06, '#e8edf2'); // long hand: thousands
  ctx.fillStyle = '#0a0d12'; roundRect(ctx, cx + r * 0.1, cy - r * 0.16, r * 0.42, r * 0.32, 3); ctx.fill();
  ctx.fillStyle = HUD.phosphor; ctx.font = `${Math.round(r * 0.2)}px ${HUD.font}`; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(ft)), cx + r * 0.31, cy + r * 0.06);
}

// Heading indicator: a compass card that rotates under a fixed lubber line. This is one of the six
// flight instruments and its absence is what made the old panel an invalid six-pack.
function headingGauge(ctx, cx, cy, r, hdg) {
  ctx.fillStyle = '#0a0d12'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, 0, TAU); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, TAU); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-hdg * Math.PI / 180);
  for (let d = 0; d < 360; d += 10) {
    const a = (d - 90) * Math.PI / 180;
    const long = d % 30 === 0;
    ctx.strokeStyle = HUD.ink; ctx.lineWidth = long ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
    ctx.lineTo(Math.cos(a) * r * (long ? 0.66 : 0.73), Math.sin(a) * r * (long ? 0.66 : 0.73));
    ctx.stroke();
    if (long) {
      ctx.fillStyle = HUD.ink; ctx.font = `${Math.round(r * 0.17)}px ${HUD.uiFont}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const card = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d];
      const tr = r * 0.53;
      ctx.fillText(card || String(d / 10).padStart(2, '0'), Math.cos(a) * tr, Math.sin(a) * tr);
    }
  }
  ctx.restore();
  // Fixed lubber line and the airplane symbol at the centre of the card.
  ctx.fillStyle = HUD.amber; ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.82); ctx.lineTo(cx - r * 0.07, cy - r * 0.66); ctx.lineTo(cx + r * 0.07, cy - r * 0.66); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = HUD.ink; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.3); ctx.lineTo(cx, cy + r * 0.3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - r * 0.22, cy); ctx.lineTo(cx + r * 0.22, cy); ctx.stroke();
  ctx.fillStyle = HUD.phosphor; ctx.font = `bold ${Math.round(r * 0.2)}px ${HUD.font}`; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(((hdg % 360) + 360) % 360)).padStart(3, '0'), cx, cy + r * 0.56);
}

// Vertical speed indicator: fpm, with the standard up/down arc and numerals.
function vsi(ctx, cx, cy, r, fpm) {
  ticks(ctx, cx, cy, r * 0.82, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5, 8, 2, (i) => (i <= 4 ? i : 8 - i));
  ctx.strokeStyle = '#3bff7a55'; ctx.lineWidth = r * 0.07;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.66, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 0.5); ctx.stroke();
  ctx.strokeStyle = '#ff5a5a55'; ctx.lineWidth = r * 0.07;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.66, Math.PI * 0.75 + Math.PI, Math.PI * 0.75 + Math.PI * 1.5); ctx.stroke();
  const clamped = Math.max(-2000, Math.min(2000, fpm));
  const a = Math.PI * 0.75 + ((clamped + 2000) / 4000) * Math.PI * 1.5;
  needle(ctx, cx, cy, a + Math.PI / 2, r * 0.7, r * 0.05, HUD.ink);
  ctx.fillStyle = HUD.dim; ctx.font = `${Math.round(r * 0.14)}px ${HUD.uiFont}`; ctx.textAlign = 'center';
  ctx.fillText('UP', cx + r * 0.42, cy - r * 0.3); ctx.fillText('DN', cx - r * 0.42, cy + r * 0.34);
}

function turnCoord(ctx, cx, cy, r, rd) {
  // Roll rate needle (2-min turn) and a slip ball.
  ctx.fillStyle = '#0a0d12'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, 0, TAU); ctx.fill();
  ctx.strokeStyle = HUD.dim; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx - r * 0.5, cy - r * 0.3); ctx.lineTo(cx + r * 0.5, cy - r * 0.3); ctx.stroke();
  ctx.save(); ctx.translate(cx, cy - r * 0.05); ctx.rotate(-rd.roll * 0.6);
  ctx.strokeStyle = HUD.ink; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-r * 0.4, 0); ctx.lineTo(r * 0.4, 0); ctx.stroke();
  ctx.fillStyle = HUD.ink; ctx.beginPath(); ctx.arc(0, 0, r * 0.06, 0, TAU); ctx.fill();
  ctx.restore();
  // Slip ball in a curved tube at the bottom.
  const bx = cx + Math.max(-1, Math.min(1, rd.beta * 3)) * r * 0.3;
  ctx.fillStyle = '#11161d'; roundRect(ctx, cx - r * 0.4, cy + r * 0.45, r * 0.8, r * 0.22, 6); ctx.fill();
  ctx.fillStyle = HUD.danger; ctx.beginPath(); ctx.arc(bx, cy + r * 0.56, r * 0.09, 0, TAU); ctx.fill();
  ctx.strokeStyle = HUD.dim; ctx.beginPath(); ctx.moveTo(cx - r * 0.12, cy + r * 0.45); ctx.lineTo(cx - r * 0.12, cy + r * 0.67); ctx.moveTo(cx + r * 0.12, cy + r * 0.45); ctx.lineTo(cx + r * 0.12, cy + r * 0.67); ctx.stroke();
}

function fuel(ctx, cx, cy, r, pct) {
  ticks(ctx, cx, cy, r * 0.82, -Math.PI * 0.75, Math.PI * 0.75, 4, 1);
  ctx.fillStyle = HUD.dim; ctx.font = `${Math.round(r * 0.16)}px ${HUD.uiFont}`; ctx.textAlign = 'center';
  ctx.fillText('E', cx + Math.cos(Math.PI * 0.75) * r * 0.6, cy + Math.sin(Math.PI * 0.75) * r * 0.6 + 4);
  ctx.fillText('F', cx + Math.cos(-Math.PI * 0.75) * r * 0.6, cy + Math.sin(-Math.PI * 0.75) * r * 0.6 + 4);
  const a = Math.PI * 0.75 - (pct / 100) * Math.PI * 1.5;
  // Half a tank is normal, so only a dry tank should scream red.
  needle(ctx, cx, cy, a + Math.PI / 2, r * 0.6, r * 0.05, pct < 15 ? HUD.danger : HUD.ink);
}

function tach(ctx, cx, cy, r, rpm) {
  ticks(ctx, cx, cy, r * 0.82, -Math.PI * 0.75, Math.PI * 0.75, 9, 3, (i) => Math.round((AIRCRAFT.maxRpm / 100) * (i / 9)));
  const a = -Math.PI * 0.75 + (rpm / AIRCRAFT.maxRpm) * Math.PI * 1.5;
  ctx.strokeStyle = '#ff5a5a55'; ctx.lineWidth = r * 0.08; ctx.beginPath();
  ctx.arc(cx, cy, r * 0.66, -Math.PI * 0.75 + (AIRCRAFT.cruiseRpm / AIRCRAFT.maxRpm) * Math.PI * 1.5, Math.PI * 0.75); ctx.stroke();
  needle(ctx, cx, cy, a + Math.PI / 2, r * 0.7, r * 0.05, HUD.danger);
  ctx.fillStyle = HUD.ink; ctx.font = `bold ${Math.round(r * 0.2)}px ${HUD.font}`; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(rpm / 100)), cx, cy + r * 0.4);
}

export function createInstrumentPanel() {
  /** Draw one labelled dial of the given kind at (cx, cy) radius r. */
  function gauge(ctx, kind, cx, cy, r, rd) {
    bezel(ctx, cx, cy, r, rd.label || '');
    if (kind === 'attitude') attitude(ctx, cx, cy, r, rd);
    else if (kind === 'asi') asi(ctx, cx, cy, r, rd.knots);
    else if (kind === 'alt') altimeter(ctx, cx, cy, r, rd.altitudeFt);
    else if (kind === 'turn') turnCoord(ctx, cx, cy, r, rd);
    else if (kind === 'heading') headingGauge(ctx, cx, cy, r, rd.heading);
    else if (kind === 'vsi') vsi(ctx, cx, cy, r, rd.vspeedFpm);
    else if (kind === 'fuel') fuel(ctx, cx, cy, r, rd.fuelPct);
    else if (kind === 'tach') tach(ctx, cx, cy, r, rd.rpm);
  }

  /**
   * The six flight instruments in the standard basic-T arrangement: airspeed, attitude and altitude
   * across the top row, turn coordinator, heading and vertical speed beneath it. Engine gauges are
   * drawn separately by engineStrip, because on a real panel they live outside the flight cluster.
   */
  function cluster(ctx, cx, cy, scale, rd) {
    const r = 42 * scale;
    const gx = 96 * scale, gy = 88 * scale;
    const cells = [
      ['asi', -gx, -gy, { ...rd, label: 'AIRSPEED' }],
      ['attitude', 0, -gy, { ...rd, label: 'ATTITUDE' }],
      ['alt', gx, -gy, { ...rd, label: 'ALTITUDE' }],
      ['turn', -gx, 0, { ...rd, label: 'TURN COORD' }],
      ['heading', 0, 0, { ...rd, label: 'HEADING' }],
      ['vsi', gx, 0, { ...rd, label: 'VERT SPEED' }],
    ];
    for (const [kind, dx, dy, data] of cells) gauge(ctx, kind, cx + dx, cy + dy, r, data);
  }

  /** The engine row: tachometer and fuel, as the smaller pair below the flight instruments. */
  function engineStrip(ctx, cx, cy, scale, rd) {
    const r = 26 * scale;
    gauge(ctx, 'tach', cx - r * 2.1, cy, r, { ...rd, label: 'RPM x100' });
    gauge(ctx, 'fuel', cx + r * 2.1, cy, r, { ...rd, label: 'FUEL' });
  }

  return { gauge, cluster, engineStrip };
}
