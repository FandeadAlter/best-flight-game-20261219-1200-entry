// Software-3D renderer on Canvas2D: chase camera over the archipelago, terrain mesh,
// sea, mail rings, runway strips, props, storm cells, and the courier plane itself.
import { ISLANDS } from './config.js';
import { clamp, lerp, wrapDeg, angDiff, terrainHeight, terrainColor, shadeColor, mixColor, hash2, RUNWAYS, runwayLocal } from './world.js';
import { nextRing, dropPoint } from './flight.js';

const DEG = Math.PI / 180;
const heightCache = new Map();
function cachedHeight(x, z) {
  const key = x + ',' + z;
  let h = heightCache.get(key);
  if (h === undefined) {
    h = terrainHeight(x, z);
    if (heightCache.size > 60000) heightCache.clear();
    heightCache.set(key, h);
  }
  return h;
}

// Camera basis from the plane's heading/pitch/roll (camera rolls a little less than the plane).
export function makeCamera(flight, W, H, mode) {
  const h = flight.heading * DEG;
  const fwdH = { x: Math.sin(h), z: Math.cos(h) };
  const shakeX = flight.shake ? (hash2(Math.floor(flight.time * 24), 3) - 0.5) * flight.shake * 14 : 0;
  const shakeY = flight.shake ? (hash2(7, Math.floor(flight.time * 24)) - 0.5) * flight.shake * 10 : 0;
  let cam, target;
  if (mode === 'cockpit') {
    cam = { x: flight.x, y: flight.y + 2.2, z: flight.z };
    target = { x: flight.x + fwdH.x * 400, y: flight.y + Math.sin(flight.pitch * DEG) * 400 - 18, z: flight.z + fwdH.z * 400 };
  } else {
    cam = { x: flight.x - fwdH.x * 46, y: flight.y + 15 - flight.pitch * 0.22, z: flight.z - fwdH.z * 46 };
    target = { x: flight.x + fwdH.x * 210, y: flight.y - 16 + Math.sin(flight.pitch * DEG) * 120, z: flight.z + fwdH.z * 210 };
  }
  let fwd = norm3({ x: target.x - cam.x, y: target.y - cam.y, z: target.z - cam.z });
  let right = norm3(cross3(fwd, { x: 0, y: 1, z: 0 }));
  let up = cross3(right, fwd);
  const rollRad = -flight.roll * (mode === 'cockpit' ? 1 : 0.55) * DEG;
  const cr = Math.cos(rollRad), sr = Math.sin(rollRad);
  const right2 = add3(scale3(right, cr), scale3(up, sr));
  const up2 = add3(scale3(up, cr), scale3(right, -sr));
  return {
    cam, fwd, right: right2, up: up2, W, H,
    focal: H * 1.18, cx: W / 2 + shakeX, cy: H * 0.44 + shakeY,
  };
}
const norm3 = (v) => { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };
const cross3 = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const scale3 = (v, s) => ({ x: v.x * s, y: v.y * s, z: v.z * s });
const add3 = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

export function project(camera, x, y, z) {
  const rx = x - camera.cam.x, ry = y - camera.cam.y, rz = z - camera.cam.z;
  const cz = rx * camera.fwd.x + ry * camera.fwd.y + rz * camera.fwd.z;
  if (cz < 3) return null;
  const cx = rx * camera.right.x + ry * camera.right.y + rz * camera.right.z;
  const cy = rx * camera.up.x + ry * camera.up.y + rz * camera.up.z;
  return { x: camera.cx + camera.focal * cx / cz, y: camera.cy - camera.focal * cy / cz, depth: cz, scale: camera.focal / cz };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawScene(ctx, W, H, flight, sky, scatter, clouds, mode) {
  const camera = makeCamera(flight, W, H, mode);
  drawSky(ctx, W, H, flight, sky, camera);
  drawTerrain(ctx, camera, flight, sky);
  drawRunways(ctx, camera, flight, sky);
  drawProps(ctx, camera, flight, scatter, sky);
  drawClouds(ctx, camera, flight, clouds, sky);
  drawStorms(ctx, camera, flight);
  drawRings(ctx, camera, flight);
  drawIslandLabels(ctx, camera, flight);
  if (mode === 'cockpit') drawCockpitNose(ctx, W, H, flight);
  else drawPlane(ctx, W, H, flight);
  return camera;
}

function drawSky(ctx, W, H, flight, sky, camera) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.55, sky.mid);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Sun disc + glow at its azimuth relative to heading.
  const rel = angDiff(sky.sunAz, flight.heading);
  if (Math.abs(rel) < 95) {
    const sx = W / 2 + Math.tan(rel * DEG) * camera.focal;
    const sy = H * 0.44 - Math.tan(sky.sunEl * 0.62) * camera.focal + flight.pitch * 2.2;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.42);
    glow.addColorStop(0, sky.sun);
    glow.addColorStop(0.16, sky.sun + 'cc');
    glow.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - H * 0.42, sy - H * 0.42, H * 0.84, H * 0.84);
    ctx.beginPath(); ctx.arc(sx, sy, H * 0.045, 0, Math.PI * 2);
    ctx.fillStyle = '#fffbe8'; ctx.fill();
  }
}

const CELL = 165, EXTENT = 6200;
const colorCache = new Map();
function drawTerrain(ctx, camera, flight, sky) {
  const cx = Math.round((flight.x + Math.sin(flight.heading * DEG) * 2400) / CELL) * CELL;
  const cz = Math.round((flight.z + Math.cos(flight.heading * DEG) * 2400) / CELL) * CELL;
  const quads = [];
  for (let gx = cx - EXTENT; gx < cx + EXTENT; gx += CELL) {
    for (let gz = cz - EXTENT; gz < cz + EXTENT; gz += CELL) {
      const mx = gx + CELL / 2, mz = gz + CELL / 2;
      const dCam = Math.hypot(mx - camera.cam.x, mz - camera.cam.z);
      if (dCam > EXTENT + 1400) continue;
      // Skip quads well behind the camera.
      const behind = (mx - camera.cam.x) * camera.fwd.x + (mz - camera.cam.z) * camera.fwd.z;
      if (behind < -700) continue;
      quads.push({ gx, gz, dCam });
    }
  }
  quads.sort((a, b) => b.dCam - a.dCam);
  const fogRgb = sky.horizon;
  for (const q of quads) {
    const corners = [[q.gx, q.gz], [q.gx + CELL, q.gz], [q.gx + CELL, q.gz + CELL], [q.gx, q.gz + CELL]];
    const pts = [];
    let ok = true, hSum = 0, hMax = -999, hMin = 999;
    for (const [x, z] of corners) {
      const h = Math.max(cachedHeight(x, z), -4);
      hSum += h; hMax = Math.max(hMax, h); hMin = Math.min(hMin, h);
      const p = project(camera, x, h, z);
      if (!p) { ok = false; break; }
      pts.push(p);
    }
    if (!ok) continue;
    const hAvg = hSum / 4;
    const cacheKey = q.gx + ',' + q.gz + ',' + sky.top;
    let color = colorCache.get(cacheKey);
    if (color === undefined) {
      const slope = (hMax - hMin) / CELL;
      color = terrainColor(q.gx + CELL / 2, q.gz + CELL / 2, hAvg, slope, sky);
      const shade = (hAvg < 0.5 ? 1 : clamp(1 + ((cachedHeight(q.gx, q.gz) - cachedHeight(q.gx + CELL, q.gz)) / CELL) * 0.9, 0.72, 1.22)) * sky.ambient;
      color = shadeColor(color, shade);
      if (colorCache.size > 80000) colorCache.clear();
      colorCache.set(cacheKey, color);
    }
    const fogT = clamp((q.dCam - 2600) / 6200, 0, 0.82);
    if (fogT > 0) color = mixColor(rgbToHex(color), fogRgb, fogT);
    poly(ctx, pts, color);
    if (hAvg < 0 && q.dCam < 4200 && hash2(q.gx, q.gz + Math.floor(flight.time * 2)) > 0.86) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.4;
      const mx = (pts[0].x + pts[2].x) / 2, my = (pts[0].y + pts[2].y) / 2;
      ctx.beginPath(); ctx.moveTo(mx - 7, my); ctx.lineTo(mx + 7, my); ctx.stroke();
    }
  }
}
function rgbToHex(rgb) {
  const m = rgb.match(/\d+/g).map(Number);
  return '#' + m.map((v) => v.toString(16).padStart(2, '0')).join('');
}

function drawRunways(ctx, camera, flight, sky) {
  const sorted = [...RUNWAYS].sort((a, b) =>
    Math.hypot(b.cx - flight.x, b.cz - flight.z) - Math.hypot(a.cx - flight.x, a.cz - flight.z));
  for (const rw of sorted) {
    const dist = Math.hypot(rw.cx - flight.x, rw.cz - flight.z);
    if (dist > 9500) continue;
    const y = rw.elev + 1.2;
    const corner = (along, across) => project(camera,
      rw.cx + rw.dir.x * along + rw.side.x * across, y,
      rw.cz + rw.dir.z * along + rw.side.z * across);
    const hl = rw.length / 2, hw = rw.width / 2;
    const pts = [corner(-hl, -hw), corner(hl, -hw), corner(hl, hw), corner(-hl, hw)];
    if (pts.some((p) => !p)) continue;
    poly(ctx, pts, dist > 5000 ? '#4a4f55' : '#33383e');
    if (dist > 5200) continue;
    // Threshold piano keys + centreline dashes.
    ctx.fillStyle = 'rgba(245,245,240,0.92)';
    for (let i = -2; i <= 2; i++) {
      const a = corner(-hl + 14, i * hw * 0.36 - 3), b = corner(-hl + 74, i * hw * 0.36 - 3);
      const c = corner(-hl + 74, i * hw * 0.36 + 3), d = corner(-hl + 14, i * hw * 0.36 + 3);
      if (a && b && c && d) poly(ctx, [a, b, c, d], 'rgba(245,245,240,0.92)');
    }
    for (let along = -hl + 130; along < hl - 90; along += 120) {
      const a = corner(along, -2.4), b = corner(along + 56, -2.4), c = corner(along + 56, 2.4), d = corner(along, 2.4);
      if (a && b && c && d) poly(ctx, [a, b, c, d], 'rgba(245,245,240,0.85)');
    }
    // Edge lights, brighter at dusk.
    const glow = sky.ambient < 0.9 ? 1 : 0.55;
    for (let along = -hl; along <= hl; along += 110) {
      for (const sideSign of [-1, 1]) {
        const p = corner(along, sideSign * (hw + 7));
        if (!p) continue;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, p.scale * 1.6), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,214,120,${glow})`; ctx.fill();
      }
    }
    // PAPI lights beside the threshold, coloured by your glide slope to this strip.
    if (rw === flight.destRw && dist < 4200) {
      const local = runwayLocal(rw, flight.x, flight.z);
      const glide = Math.atan2(flight.y - rw.elev, Math.max(-local.along, 60)) / DEG;
      for (let i = 0; i < 4; i++) {
        const p = corner(-hl + 60, -hw - 26 - i * 15);
        if (!p) continue;
        const white = glide > 3.4 - i * 0.55;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, p.scale * 2.6), 0, Math.PI * 2);
        ctx.fillStyle = white ? '#ffffff' : '#ff3b30'; ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
      }
    }
    // Apron, hangar and windsock.
    if (dist < 3800) {
      const ap = [corner(60, hw + 16), corner(300, hw + 16), corner(300, hw + 130), corner(60, hw + 130)];
      if (ap.every(Boolean)) poly(ctx, ap, '#565d63');
      const hangarBase = corner(180, hw + 120);
      if (hangarBase) drawBox(ctx, camera, rw.cx + rw.dir.x * 180 + rw.side.x * (hw + 120), rw.elev,
        rw.cz + rw.dir.z * 180 + rw.side.z * (hw + 120), 90, 26, 60, rw.heading, '#8a5a3c', '#c96f4a');
      drawWindsock(ctx, camera, flight, rw);
    }
  }
}

function drawBox(ctx, camera, x, y, z, w, h, d, headingDeg, wall, roof) {
  const hd = headingDeg * DEG;
  const dir = { x: Math.sin(hd), z: Math.cos(hd) }, side = { x: Math.cos(hd), z: -Math.sin(hd) };
  const pt = (a, b, up) => project(camera, x + dir.x * a + side.x * b, y + up, z + dir.z * a + side.z * b);
  const faces = [
    { pts: [pt(-d / 2, -w / 2, h), pt(d / 2, -w / 2, h), pt(d / 2, w / 2, h), pt(-d / 2, w / 2, h)], fill: roof },
    { pts: [pt(-d / 2, -w / 2, 0), pt(d / 2, -w / 2, 0), pt(d / 2, -w / 2, h), pt(-d / 2, -w / 2, h)], fill: wall },
    { pts: [pt(d / 2, -w / 2, 0), pt(d / 2, w / 2, 0), pt(d / 2, w / 2, h), pt(d / 2, -w / 2, h)], fill: shadeColor(mixColor(wall, '#000000', 0), 0.8) },
  ];
  for (const f of faces) if (f.pts.every(Boolean)) poly(ctx, f.pts, f.fill);
}

function drawWindsock(ctx, camera, flight, rw) {
  const x = rw.cx + rw.dir.x * -rw.length * 0.32 + rw.side.x * (rw.width / 2 + 60);
  const z = rw.cz + rw.dir.z * -rw.length * 0.32 + rw.side.z * (rw.width / 2 + 60);
  const base = project(camera, x, rw.elev, z);
  const top = project(camera, x, rw.elev + 22, z);
  if (!base || !top) return;
  ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = Math.max(1, top.scale * 0.5);
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
  const windTo = (flight.weather.windFrom + 180) * DEG;
  const tip = project(camera, x + Math.sin(windTo) * 17, rw.elev + 20.5, z + Math.cos(windTo) * 17);
  if (tip) {
    ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = Math.max(2, top.scale * 2.2);
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
  }
}

function drawProps(ctx, camera, flight, scatter, sky) {
  const near = (p, r) => Math.hypot(p.x - flight.x, p.z - flight.z) < r;
  const items = [];
  for (const b of scatter.boats) if (near(b, 5200)) items.push({ kind: 'boat', ...b, d: Math.hypot(b.x - flight.x, b.z - flight.z) });
  for (const h of scatter.houses) if (near(h, 3400)) items.push({ kind: 'house', ...h, d: Math.hypot(h.x - flight.x, h.z - flight.z) });
  for (const p of scatter.palms) if (near(p, 2600)) items.push({ kind: 'palm', ...p, d: Math.hypot(p.x - flight.x, p.z - flight.z) });
  items.sort((a, b) => b.d - a.d);
  for (const it of items.slice(0, 340)) {
    if (it.kind === 'palm') drawPalm(ctx, camera, it);
    else if (it.kind === 'house') drawBox(ctx, camera, it.x, it.y, it.z, it.w, it.w * 0.62, it.w * 0.8, hash2(it.x, it.z) * 180, it.tone, it.roof);
    else drawBoat(ctx, camera, it, flight.time);
  }
  // Lighthouse at the drop point on the airdrop sortie.
  if (flight.sortie.special === 'drop') {
    const dp = dropPoint(flight);
    const base = project(camera, dp.x, 0, dp.z);
    const top = project(camera, dp.x, 64, dp.z);
    if (base && top) {
      ctx.strokeStyle = '#f4f1e8'; ctx.lineWidth = Math.max(3, top.scale * 7);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      ctx.strokeStyle = '#d1495b'; ctx.lineWidth = Math.max(3, top.scale * 7);
      ctx.beginPath(); ctx.moveTo(lerp(base.x, top.x, 0.4), lerp(base.y, top.y, 0.4));
      ctx.lineTo(lerp(base.x, top.x, 0.62), lerp(base.y, top.y, 0.62)); ctx.stroke();
      const beam = 0.5 + 0.5 * Math.sin(flight.time * 1.4);
      ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(4, top.scale * 9) * (0.7 + beam * 0.5), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,240,170,${0.35 + beam * 0.4})`; ctx.fill();
    }
  }
}

function drawPalm(ctx, camera, palm) {
  const base = project(camera, palm.x, palm.y, palm.z);
  const top = project(camera, palm.x + palm.lean * 14, palm.y + 21 * palm.s, palm.z);
  if (!base || !top) return;
  ctx.strokeStyle = '#7a5a38';
  ctx.lineWidth = Math.max(1, top.scale * 1.1);
  ctx.beginPath(); ctx.moveTo(base.x, base.y);
  ctx.quadraticCurveTo(base.x + (top.x - base.x) * 0.3, (base.y + top.y) / 2, top.x, top.y); ctx.stroke();
  ctx.strokeStyle = '#2e8b4f';
  ctx.lineWidth = Math.max(1, top.scale * 0.9);
  const frond = Math.max(4, top.scale * 11 * palm.s);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + palm.lean * 4;
    ctx.beginPath(); ctx.moveTo(top.x, top.y);
    ctx.quadraticCurveTo(top.x + Math.cos(a) * frond * 0.7, top.y + Math.sin(a) * frond * 0.28 - frond * 0.32,
      top.x + Math.cos(a) * frond, top.y + Math.sin(a) * frond * 0.42 + frond * 0.18);
    ctx.stroke();
  }
}

function drawBoat(ctx, camera, boat, time) {
  const bob = Math.sin(time * 0.9 + boat.x * 0.01) * 0.8;
  const p = project(camera, boat.x, 2 + bob, boat.z);
  if (!p) return;
  const s = Math.max(2.5, p.scale * 26 * boat.s);
  ctx.fillStyle = '#8a4a32';
  ctx.beginPath();
  ctx.moveTo(p.x - s, p.y); ctx.lineTo(p.x + s, p.y); ctx.lineTo(p.x + s * 0.62, p.y + s * 0.34); ctx.lineTo(p.x - s * 0.62, p.y + s * 0.34);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f1e8';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - s * 1.15); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + s * 0.72, p.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(p.x - s * 1.5, p.y + s * 0.42); ctx.lineTo(p.x + s * 1.5, p.y + s * 0.42); ctx.stroke();
}

function drawClouds(ctx, camera, flight, clouds, sky) {
  const sorted = clouds
    .map((c) => ({ ...c, d: Math.hypot(c.x - flight.x, c.z - flight.z) }))
    .filter((c) => c.d < 15000)
    .sort((a, b) => b.d - a.d);
  for (const c of sorted.slice(0, 42)) {
    const p = project(camera, c.x, c.y, c.z);
    if (!p) continue;
    const w = p.scale * c.s;
    if (w < 8) continue;
    const alpha = clamp(1.15 - c.d / 15000, 0.25, 0.92);
    ctx.fillStyle = sky.ambient < 0.9 ? `rgba(240,220,215,${alpha})` : `rgba(255,255,255,${alpha})`;
    for (let i = 0; i < 5; i++) {
      const ox = (hash2(c.x, i * 3) - 0.5) * w * 1.15;
      const oy = (hash2(i * 7, c.z) - 0.5) * w * 0.22;
      const r = w * (0.24 + hash2(i, c.x) * 0.2);
      ctx.beginPath(); ctx.ellipse(p.x + ox, p.y + oy, r, r * 0.52, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = `rgba(120,140,165,${alpha * 0.35})`;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.13, w * 0.52, w * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawStorms(ctx, camera, flight) {
  for (const cell of flight.weather.cells) {
    const d = Math.hypot(cell.x - flight.x, cell.z - flight.z);
    if (d > 16000) continue;
    const top = project(camera, cell.x, 1150, cell.z);
    const base = project(camera, cell.x, 0, cell.z);
    if (!top || !base) continue;
    const w = top.scale * cell.r * 1.25;
    // Rain shaft.
    const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
    grad.addColorStop(0, 'rgba(70,90,110,0.55)');
    grad.addColorStop(1, 'rgba(70,90,110,0.12)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(top.x - w * 0.72, top.y + w * 0.1);
    ctx.lineTo(top.x + w * 0.72, top.y + w * 0.1);
    ctx.lineTo(base.x + w * 0.95, base.y);
    ctx.lineTo(base.x - w * 0.95, base.y);
    ctx.closePath(); ctx.fill();
    // Anvil cloud mass.
    for (let i = 0; i < 9; i++) {
      const ox = (hash2(cell.x, i * 11) - 0.5) * w * 1.7;
      const oy = (hash2(i * 5, cell.z) - 0.5) * w * 0.34;
      const r = w * (0.3 + hash2(i * 3, cell.x) * 0.26);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(52,64,78,0.94)' : 'rgba(74,88,104,0.92)';
      ctx.beginPath(); ctx.ellipse(top.x + ox, top.y + oy, r, r * 0.58, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Occasional lightning fork, deterministic per half-second.
    if (hash2(Math.floor(flight.time * 2), cell.x) > 0.82 && d < 9000) {
      ctx.strokeStyle = 'rgba(255,246,180,0.95)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      let lx = top.x + (hash2(cell.z, Math.floor(flight.time * 2)) - 0.5) * w;
      let ly = top.y + w * 0.18;
      ctx.moveTo(lx, ly);
      for (let i = 0; i < 5; i++) { lx += (hash2(i, flight.time) - 0.5) * 26; ly += (base.y - top.y) / 5.4; ctx.lineTo(lx, ly); }
      ctx.stroke();
    }
  }
}

function drawRings(ctx, camera, flight) {
  const next = nextRing(flight);
  const sorted = [...flight.route.rings].sort((a, b) =>
    Math.hypot(b.x - flight.x, b.z - flight.z) - Math.hypot(a.x - flight.x, a.z - flight.z));
  for (const ring of sorted) {
    const dist = Math.hypot(ring.x - flight.x, ring.y - flight.y, ring.z - flight.z);
    if (dist > 11000) continue;
    const centre = project(camera, ring.x, ring.y, ring.z);
    if (!centre) continue;
    const isNext = ring === next;
    const radiusM = ring.gate ? 74 : 58;
    const hd = ring.heading * DEG;
    const side = { x: Math.cos(hd), z: -Math.sin(hd) };
    const pts = [];
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const p = project(camera,
        ring.x + side.x * Math.cos(a) * radiusM,
        ring.y + Math.sin(a) * radiusM,
        ring.z + side.z * Math.cos(a) * radiusM);
      if (!p) { pts.length = 0; break; }
      pts.push(p);
    }
    if (!pts.length) continue;
    // Beacon pillar to the sea for the next ring.
    if (isNext && !ring.taken) {
      const foot = project(camera, ring.x, 0, ring.z);
      if (foot) {
        const grad = ctx.createLinearGradient(0, centre.y, 0, foot.y);
        grad.addColorStop(0, 'rgba(255,196,64,0.5)');
        grad.addColorStop(1, 'rgba(255,196,64,0.02)');
        ctx.fillStyle = grad;
        const bw = Math.max(3, centre.scale * 9);
        ctx.fillRect(centre.x - bw / 2, centre.y, bw, foot.y - centre.y);
      }
    }
    const pulse = isNext ? 1 + Math.sin(flight.time * 4.2) * 0.06 : 1;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = centre.x + (p.x - centre.x) * pulse, y = centre.y + (p.y - centre.y) * pulse;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    if (ring.taken) {
      ctx.strokeStyle = 'rgba(120,230,150,0.4)';
      ctx.lineWidth = Math.max(2, centre.scale * 3.4);
      ctx.stroke();
    } else {
      ctx.shadowColor = isNext ? 'rgba(255,180,40,0.95)' : 'rgba(255,180,40,0.45)';
      ctx.shadowBlur = isNext ? 22 : 8;
      ctx.strokeStyle = ring.gate ? '#ffd24a' : isNext ? '#ffb62e' : 'rgba(255,182,46,0.72)';
      ctx.lineWidth = Math.max(3, centre.scale * (isNext ? 6.4 : 4.6));
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,246,214,0.95)';
      ctx.lineWidth = Math.max(1.2, centre.scale * 1.8);
      ctx.stroke();
      // Ring number tag (next ring only, clear of the HUD).
      if (!isNext) continue;
      const tagY = centre.y - Math.max(16, centre.scale * radiusM) - 12;
      ctx.font = `700 ${Math.max(11, Math.min(19, centre.scale * 15))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,26,34,0.72)';
      if (tagY < 108) continue;
      const label = ring.gate ? 'APPROACH GATE' : `MAIL RING ${ring.index + 1}`;
      const tw = ctx.measureText(label).width + 16;
      roundRect(ctx, centre.x - tw / 2, tagY - 13, tw, 22, 11); ctx.fill();
      ctx.fillStyle = '#ffd98a';
      ctx.fillText(label, centre.x, tagY + 3);
    }
  }
}

function drawIslandLabels(ctx, camera, flight) {
  ctx.textAlign = 'center';
  for (const isl of ISLANDS) {
    const d = Math.hypot(isl.x - flight.x, isl.z - flight.z);
    const isDest0 = isl.name === flight.sortie.to;
    if (d < 2700 || d > (isDest0 ? 12000 : 5200)) continue;
    const p = project(camera, isl.x, Math.max(isl.h, 60) + 130, isl.z);
    if (!p) continue;
    const isDest = isl.name === flight.sortie.to;
    ctx.font = `700 ${isDest ? 15 : 12}px system-ui, sans-serif`;
    const label = isDest ? `▼ ${isl.name} — ${(d / 1000).toFixed(1)} km` : isl.name;
    const tw = ctx.measureText(label).width + 18;
    ctx.fillStyle = isDest ? 'rgba(255,150,40,0.92)' : 'rgba(16,28,40,0.55)';
    roundRect(ctx, p.x - tw / 2, p.y - 12, tw, 24, 12); ctx.fill();
    ctx.fillStyle = isDest ? '#231303' : 'rgba(235,245,250,0.92)';
    ctx.fillText(label, p.x, p.y + 4);
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// The courier plane from chase view: high wing, orange/cream livery, lit nav lights.
export function drawPlane(ctx, W, H, flight) {
  const cx = W / 2;
  const cy = H * 0.525 - flight.pitch * H * 0.0035;
  const s = H / 480;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-flight.roll * DEG * 0.88);
  ctx.scale(s, s);
  const blink = Math.sin(flight.time * 6) > 0.55;
  // Tailplane + fin (nearest the camera).
  poly(ctx, [{ x: -118, y: 86 }, { x: 118, y: 86 }, { x: 96, y: 108 }, { x: -96, y: 108 }], '#e8762c');
  poly(ctx, [{ x: -118, y: 86 }, { x: -96, y: 108 }, { x: -78, y: 104 }, { x: -92, y: 88 }], '#c95a1e');
  poly(ctx, [{ x: 118, y: 86 }, { x: 96, y: 108 }, { x: 78, y: 104 }, { x: 92, y: 88 }], '#c95a1e');
  poly(ctx, [{ x: -7, y: 96 }, { x: 7, y: 96 }, { x: 4, y: 34 }, { x: -4, y: 34 }], '#f4ead8');
  poly(ctx, [{ x: -7, y: 96 }, { x: 7, y: 96 }, { x: 5, y: 62 }, { x: -5, y: 62 }], '#e8762c');
  ctx.fillStyle = '#274b63';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BND', 0, 58);
  ctx.restore();
  drawPlaneBody(ctx, W, H, flight, cx, cy, s, blink);
}

function drawPlaneBody(ctx, W, H, flight, cx, cy, s, blink) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-flight.roll * DEG * 0.88);
  ctx.scale(s, s);
  // Main wing first (behind fuselage top), wide with orange tips.
  poly(ctx, [{ x: -318, y: -16 }, { x: 318, y: -16 }, { x: 292, y: 20 }, { x: -292, y: 20 }], '#f0e3cb');
  poly(ctx, [{ x: -318, y: -16 }, { x: -238, y: -16 }, { x: -224, y: 20 }, { x: -292, y: 20 }], '#e8762c');
  poly(ctx, [{ x: 318, y: -16 }, { x: 238, y: -16 }, { x: 224, y: 20 }, { x: 292, y: 20 }], '#e8762c');
  ctx.strokeStyle = 'rgba(90,70,50,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-292, 8); ctx.lineTo(292, 8); ctx.stroke();
  ctx.fillStyle = '#274b63';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PK-BND', -150, 9);
  ctx.fillText('MAIL', 150, 9);
  // Wing struts down to the fuselage.
  ctx.strokeStyle = '#8a7a66'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-128, 14); ctx.lineTo(-30, 58); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(128, 14); ctx.lineTo(30, 58); ctx.stroke();
  // Fuselage with shaded flanks and a cheatline.
  const body = ctx.createLinearGradient(-36, 0, 36, 0);
  body.addColorStop(0, '#c9bda6');
  body.addColorStop(0.5, '#fdf6e9');
  body.addColorStop(1, '#c9bda6');
  ctx.beginPath();
  ctx.moveTo(-17, -58);
  ctx.quadraticCurveTo(-36, -6, -27, 66);
  ctx.quadraticCurveTo(-16, 104, 0, 106);
  ctx.quadraticCurveTo(16, 104, 27, 66);
  ctx.quadraticCurveTo(36, -6, 17, -58);
  ctx.quadraticCurveTo(0, -70, -17, -58);
  ctx.closePath();
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,50,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  poly(ctx, [{ x: -30, y: 34 }, { x: 30, y: 34 }, { x: 27, y: 52 }, { x: -27, y: 52 }], '#e8762c');
  // Cabin windows band.
  poly(ctx, [{ x: -24, y: -34 }, { x: 24, y: -34 }, { x: 27, y: -12 }, { x: -27, y: -12 }], '#1d3a4d');
  ctx.fillStyle = 'rgba(160,215,240,0.75)';
  ctx.fillRect(-20, -31, 15, 15); ctx.fillRect(5, -31, 15, 15);
  // Nose + spinning prop disc.
  ctx.beginPath(); ctx.ellipse(0, -62, 17, 12, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e8762c'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -66, 66, 15, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,36,32,0.20)'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,36,32,0.4)'; ctx.lineWidth = 3; ctx.stroke();
  const pa = flight.time * 38;
  ctx.strokeStyle = 'rgba(30,28,26,0.75)'; ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * 62, -66 + Math.sin(pa) * 13);
  ctx.lineTo(-Math.cos(pa) * 62, -66 - Math.sin(pa) * 13);
  ctx.stroke();
  // Belly cargo pod + fixed gear with tundra tyres.
  poly(ctx, [{ x: -21, y: 56 }, { x: 21, y: 56 }, { x: 15, y: 84 }, { x: -15, y: 84 }], '#274b63');
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText('POS', 0, 74);
  if (flight.gearDown) {
    ctx.strokeStyle = '#5a5148'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-24, 52); ctx.lineTo(-52, 96); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(24, 52); ctx.lineTo(52, 96); ctx.stroke();
    for (const gx of [-56, 56]) {
      ctx.beginPath(); ctx.ellipse(gx, 104, 13, 17, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#22252a'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(gx, 104, 6, 8, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#c8ccd2'; ctx.fill();
    }
  }
  // Nav lights + beacon.
  ctx.beginPath(); ctx.arc(-316, -2, 6, 0, Math.PI * 2); ctx.fillStyle = '#ff3b30'; ctx.fill();
  ctx.beginPath(); ctx.arc(316, -2, 6, 0, Math.PI * 2); ctx.fillStyle = '#35e065'; ctx.fill();
  if (blink) {
    ctx.beginPath(); ctx.arc(0, 40, 7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,60,40,0.95)'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 40, 16, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,60,40,0.28)'; ctx.fill();
  }
  ctx.restore();
}

function drawCockpitNose(ctx, W, H, flight) {
  const cx = W / 2, baseY = H * 0.78, s = H / 480;
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(s, s);
  poly(ctx, [{ x: -120, y: 90 }, { x: 120, y: 90 }, { x: 46, y: -38 }, { x: -46, y: -38 }], '#e8762c');
  ctx.beginPath(); ctx.ellipse(0, -42, 150, 26, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,36,32,0.16)'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,36,32,0.35)'; ctx.lineWidth = 4; ctx.stroke();
  ctx.restore();
}

export { wrapDeg };
