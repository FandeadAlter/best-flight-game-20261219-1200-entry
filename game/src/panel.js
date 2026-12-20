// Lit instrument panel, HUD readouts, compass strip, warnings and the storm decision card.
import { clamp, wrapDeg, angDiff } from './world.js';
import { altitudeFt, aglFt, distanceToDestKm, bearingTo, nextRing } from './flight.js';
import { roundRect } from './render.js';

const DEG = Math.PI / 180;

export function drawPanel(ctx, W, H, flight) {
  const panelH = Math.max(96, H * 0.245);
  const top = H - panelH;
  const grad = ctx.createLinearGradient(0, top, 0, H);
  grad.addColorStop(0, '#2b3138');
  grad.addColorStop(0.12, '#1d2126');
  grad.addColorStop(1, '#121519');
  ctx.fillStyle = grad;
  ctx.fillRect(0, top, W, panelH);
  ctx.fillStyle = '#e8762c';
  ctx.fillRect(0, top, W, 3);
  // Amber panel backlight wash.
  const wash = ctx.createRadialGradient(W / 2, top + panelH * 0.4, 40, W / 2, top + panelH * 0.4, W * 0.55);
  wash.addColorStop(0, 'rgba(255,176,66,0.13)');
  wash.addColorStop(1, 'rgba(255,176,66,0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, top, W, panelH);

  const r = panelH * 0.375;
  const cy = top + panelH * 0.52;
  const gauges = [
    { label: 'AIRSPEED', unit: 'kt', value: Math.round(flight.speedKt), frac: flight.speedKt / 190, ticks: 10 },
    { label: 'ALTITUDE', unit: 'ft', value: altitudeFt(flight).toLocaleString('en-US'), frac: (altitudeFt(flight) % 1000) / 1000, ticks: 10 },
    { label: 'HEADING', unit: '°', value: String(Math.round(flight.heading)).padStart(3, '0'), frac: flight.heading / 360, ticks: 12, compass: true },
    { label: 'VERT SPEED', unit: 'ft/m', value: Math.round(flight.vsFpm / 10) * 10, frac: 0.5 + clamp(flight.vsFpm, -1500, 1500) / 3000, ticks: 8 },
    { label: 'FUEL', unit: 'L', value: Math.round(flight.fuel), frac: flight.fuel / flight.fuelCap, ticks: 8, warn: flight.fuel / flight.fuelCap < 0.18 },
    { label: 'ENGINE', unit: '%', value: Math.round(flight.throttle * 100), frac: flight.throttle, ticks: 10 },
  ];
  const span = Math.min(W * 0.86, gauges.length * r * 2.32);
  const startX = W / 2 - span / 2 + r;
  const step = (span - r * 2) / (gauges.length - 1);
  gauges.forEach((g, i) => drawGauge(ctx, startX + i * step, cy, r, g));

  // Flap / gear annunciators at the panel edges.
  annunciator(ctx, 26, top + 16, 'GEAR', flight.gearDown ? 'DOWN' : 'UP', flight.gearDown ? '#35e065' : '#ffb62e');
  annunciator(ctx, 26, top + panelH - 44, 'FLAPS', ['UP', 'T/O', 'FULL'][flight.flaps], flight.flaps ? '#ffb62e' : '#8a94a0');
  const dmg = Math.round(flight.damage);
  annunciator(ctx, W - 118, top + 16, 'DAMAGE', dmg + '%', dmg > 45 ? '#ff5040' : dmg > 12 ? '#ffb62e' : '#35e065');
  annunciator(ctx, W - 118, top + panelH - 44, 'WIND', `${flight.weather.windKt}kt`, '#9fd4e8');
}

function annunciator(ctx, x, y, label, value, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, 92, 30, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,120,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillStyle = '#c8b490';
  ctx.fillText(label, x + 9, y + 13);
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.fillText(value, x + 9, y + 27);
}

function drawGauge(ctx, cx, cy, r, g) {
  // Bezel + lit face.
  ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.fillStyle = '#0b0d10'; ctx.fill();
  ctx.strokeStyle = '#4a5058'; ctx.lineWidth = 2; ctx.stroke();
  const face = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
  face.addColorStop(0, '#2e343c');
  face.addColorStop(1, '#161a1f');
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = face; ctx.fill();
  ctx.shadowColor = 'rgba(255,176,66,0.55)';
  ctx.shadowBlur = 9;
  ctx.strokeStyle = 'rgba(255,196,100,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, Math.PI * 2); ctx.stroke();
  ctx.shadowBlur = 0;
  // Ticks.
  for (let i = 0; i <= g.ticks; i++) {
    const a = (135 + (i / g.ticks) * 270) * DEG;
    const inner = r * (i % 2 === 0 ? 0.78 : 0.86);
    ctx.strokeStyle = '#e8dcc2';
    ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  if (g.compass) {
    ctx.font = `800 ${r * 0.34}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('N', cx, cy - r * 0.52);
    ctx.fillStyle = '#c8d4de';
    ctx.fillText('S', cx, cy + r * 0.72);
    ctx.fillText('E', cx + r * 0.62, cy + r * 0.12);
    ctx.fillText('W', cx - r * 0.62, cy + r * 0.12);
  }
  // Needle.
  const na = (135 + clamp(g.frac, 0, 1) * 270) * DEG;
  ctx.strokeStyle = g.warn ? '#ff5040' : '#ffb62e';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18);
  ctx.lineTo(cx + Math.cos(na) * r * 0.8, cy + Math.sin(na) * r * 0.8);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = '#e8e2d4'; ctx.fill();
  // Digital readout + label under the needle hub.
  ctx.textAlign = 'center';
  ctx.font = `800 ${Math.max(13, r * 0.36)}px ui-monospace, monospace`;
  ctx.fillStyle = g.warn ? '#ff7060' : '#ffe9bb';
  ctx.fillText(`${g.value}`, cx, cy + r * 0.52);
  ctx.font = `700 ${Math.max(8, r * 0.2)}px system-ui, sans-serif`;
  ctx.fillStyle = '#c8b490';
  ctx.fillText(`${g.label} ${g.unit}`, cx, cy + r * 0.78);
}

export function drawHud(ctx, W, H, flight) {
  // Compass strip across the top centre.
  const stripW = Math.min(420, W * 0.36), stripX = W / 2 - stripW / 2;
  ctx.fillStyle = 'rgba(12,20,28,0.62)';
  roundRect(ctx, stripX, 12, stripW, 40, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,140,0.4)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const hdg = wrapDeg(Math.round((flight.heading + d) / 15) * 15);
    const rel = angDiff(hdg, flight.heading);
    if (Math.abs(rel) > 62) continue;
    const x = W / 2 + (rel / 62) * (stripW / 2 - 14);
    const card = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[hdg];
    ctx.font = card ? '800 17px system-ui, sans-serif' : '700 12px system-ui, sans-serif';
    ctx.fillStyle = card ? '#ffd98a' : 'rgba(230,240,246,0.85)';
    if (card || hdg % 30 === 0) ctx.fillText(card || String(Math.round(hdg / 10)).padStart(2, '0'), x, 38);
    ctx.fillRect(x - 1, 43, 2, 6);
  }
  ctx.fillStyle = '#ffb62e';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, 10); ctx.lineTo(W / 2 + 7, 10); ctx.lineTo(W / 2, 20);
  ctx.closePath(); ctx.fill();
  // Big readouts either side of the strip.
  readout(ctx, stripX - 148, 12, 'SPD', `${Math.round(flight.speedKt)} kt`);
  readout(ctx, stripX - 148, 58, 'ALT', `${altitudeFt(flight).toLocaleString('en-US')} ft`);
  readout(ctx, stripX + stripW + 16, 12, 'HDG', `${String(Math.round(flight.heading)).padStart(3, '0')}°`);
  readout(ctx, stripX + stripW + 16, 58, 'AGL', `${aglFt(flight).toLocaleString('en-US')} ft`);

  // Objective card, top-left.
  const s = flight.sortie;
  ctx.fillStyle = 'rgba(12,20,28,0.66)';
  roundRect(ctx, 14, 12, 264, 92, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,150,60,0.55)'; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillStyle = '#ffb62e';
  ctx.fillText(`SORTIE ${s.id}/12 → ${s.to.toUpperCase()}`, 28, 34);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = '#eef4f8';
  ctx.fillText(s.cargo, 28, 55);
  const ring = nextRing(flight);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = '#ffd98a';
  const obj = ring
    ? `${ring.gate ? 'Approach gate' : `Mail ring ${ring.index + 1}`} · rings ${flight.ringsTaken}/${flight.route.rings.length}`
    : `Land at ${s.to} · ${distanceToDestKm(flight).toFixed(1)} km`;
  ctx.fillText(obj, 28, 76);
  ctx.fillStyle = 'rgba(220,235,244,0.85)';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(`Destination ${distanceToDestKm(flight).toFixed(1)} km · pay ${s.pay} cr`, 28, 94);

  // Direction arrow to the next ring / destination, under the compass strip.
  const target = ring || { x: flight.destRw.cx, z: flight.destRw.cz };
  const rel = angDiff(bearingTo(flight, target.x, target.z), flight.heading);
  ctx.save();
  ctx.translate(W / 2, 78);
  ctx.rotate(rel * DEG);
  ctx.fillStyle = '#ffb62e';
  ctx.beginPath();
  ctx.moveTo(0, -15); ctx.lineTo(9, 9); ctx.lineTo(0, 3); ctx.lineTo(-9, 9);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // Cold-chain timer.
  if (flight.coldLeft !== Infinity) {
    const urgent = flight.coldLeft < 60;
    ctx.fillStyle = urgent ? 'rgba(160,30,20,0.8)' : 'rgba(12,40,60,0.75)';
    roundRect(ctx, W - 196, 12, 182, 44, 10); ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = '#dff2ff';
    const t = Math.max(0, Math.ceil(flight.coldLeft));
    ctx.fillText(`❄ COLD-BOX ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, W - 105, 40);
  }
  // Storm radar blips (only with the radar refit).
  if (flight.refits.has('radar') && flight.weather.cells.length) {
    const rx = W - 86, ry = 118, rr = 62;
    ctx.fillStyle = 'rgba(8,24,20,0.78)';
    ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(90,230,170,0.6)'; ctx.stroke();
    for (const cell of flight.weather.cells) {
      const relB = angDiff(bearingTo(flight, cell.x, cell.z), flight.heading) * DEG;
      const d = Math.min(1, Math.hypot(cell.x - flight.x, cell.z - flight.z) / 9000);
      const bx = rx + Math.sin(relB) * d * (rr - 8), by = ry - Math.cos(relB) * d * (rr - 8);
      ctx.beginPath(); ctx.arc(bx, by, 10 + cell.strength * 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,90,60,0.75)'; ctx.fill();
    }
    ctx.fillStyle = '#bff5dc';
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.fillText('STORM RADAR', rx, ry + rr + 14);
  }

  // Centre message + warnings.
  if (flight.messageT > 0 && flight.message) {
    ctx.font = '800 19px system-ui, sans-serif';
    const tw = ctx.measureText(flight.message).width + 36;
    ctx.fillStyle = 'rgba(12,20,28,0.72)';
    roundRect(ctx, W / 2 - tw / 2, 116, tw, 36, 18); ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9bb';
    ctx.fillText(flight.message, W / 2, 140);
  }
  const warnings = [];
  if (flight.stall) warnings.push('STALL — nose down, add power');
  if (flight.fuel <= 0) warnings.push('FUEL EMPTY — glide to a strip');
  else if (flight.fuel / flight.fuelCap < 0.15) warnings.push('LOW FUEL');
  if (flight.inStorm > 0.35) warnings.push('IN THE STORM CELL');
  if (aglFt(flight) < 220 && flight.speedKt > 70 && distanceToDestKm(flight) > 1.2) warnings.push('TERRAIN — climb');
  warnings.slice(0, 2).forEach((w, i) => {
    if (Math.sin(flight.time * 7) < -0.25 && i === 0) return;
    ctx.font = '900 20px system-ui, sans-serif';
    const tw = ctx.measureText(w).width + 40;
    ctx.fillStyle = 'rgba(170,32,20,0.88)';
    roundRect(ctx, W / 2 - tw / 2, 108 + i * 42, tw, 34, 9); ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.fillText(w, W / 2, 131 + i * 42);
  });

  if (flight.awaitingStormChoice) drawStormChoice(ctx, W, H, flight);
}

function readout(ctx, x, y, label, value) {
  ctx.fillStyle = 'rgba(12,20,28,0.62)';
  roundRect(ctx, x, y, 132, 40, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,140,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillStyle = '#c8b490';
  ctx.fillText(label, x + 12, y + 16);
  ctx.font = '800 19px ui-monospace, monospace';
  ctx.fillStyle = '#ffe9bb';
  ctx.fillText(value, x + 12, y + 36);
}

function drawStormChoice(ctx, W, H, flight) {
  const w = 540, h = 160, x = W / 2 - w / 2, y = H * 0.365;
  ctx.fillStyle = 'rgba(10,16,24,0.92)';
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = '#ffb62e'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillStyle = '#ffb62e';
  ctx.fillText('⛈ STORM CELL ON THE ROUTE', W / 2, y + 40);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = '#e8f0f6';
  ctx.fillText('A black cell sits across your track. The mail, the fuel and the', W / 2, y + 68);
  ctx.fillText('airframe all have opinions. Yours is the one that counts.', W / 2, y + 90);
  // Two choice buttons (also clickable; main.js hit-tests these rects).
  choiceButton(ctx, x + 28, y + 108, 240, 44, '[1] DIVERT', 'safe · +120 cr', '#2e7d46');
  choiceButton(ctx, x + w - 268, y + 108, 240, 44, '[2] PUSH THROUGH', 'rough · +380 cr', '#b03a2e');
  flight.stormButtons = [
    { choice: 'divert', x: x + 28, y: y + 108, w: 240, h: 44 },
    { choice: 'push', x: x + w - 268, y: y + 108, w: 240, h: 44 },
  ];
}
function choiceButton(ctx, x, y, w, h, label, sub, color) {
  ctx.fillStyle = color;
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(label, x + w / 2, y + 20);
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(sub, x + w / 2, y + 37);
}
