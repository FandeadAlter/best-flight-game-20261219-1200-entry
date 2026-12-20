// Deterministic archipelago: island heightfield, runways, scatter props, route rings.
import { ISLANDS, islandByName } from './config.js';

const DEG = Math.PI / 180;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapDeg = (d) => ((d % 360) + 360) % 360;
export const angDiff = (a, b) => ((a - b + 540) % 360) - 180;

// Small deterministic hash noise so terrain and scatter are identical every run.
export function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function valueNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash2(xi, zi), hash2(xi + 1, zi), u), lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v);
}
export function fbm(x, z) {
  return valueNoise(x, z) * 0.55 + valueNoise(x * 2.3, z * 2.3) * 0.3 + valueNoise(x * 5.1, z * 5.1) * 0.15;
}

// Runway geometry in world space: centre, unit axes, threshold points.
export function runwayGeom(island) {
  const rw = island.runway;
  const hdg = rw.heading * DEG;
  const dir = { x: Math.sin(hdg), z: Math.cos(hdg) };       // along strip, heading direction
  const side = { x: Math.cos(hdg), z: -Math.sin(hdg) };     // across strip
  const elev = 14;
  return {
    island, heading: rw.heading, length: rw.length, width: 46, elev,
    cx: island.x, cz: island.z, dir, side,
    threshold: { x: island.x - dir.x * rw.length / 2, z: island.z - dir.z * rw.length / 2 },
    farEnd: { x: island.x + dir.x * rw.length / 2, z: island.z + dir.z * rw.length / 2 },
  };
}
export const RUNWAYS = ISLANDS.filter((i) => i.runway).map(runwayGeom);
export const runwayOf = (islandName) => RUNWAYS.find((r) => r.island.name === islandName);

// Distance from a point to a runway centreline segment, and along-strip position.
export function runwayLocal(rw, x, z) {
  const dx = x - rw.cx, dz = z - rw.cz;
  return { along: dx * rw.dir.x + dz * rw.dir.z, across: dx * rw.side.x + dz * rw.side.z };
}
export function onRunway(rw, x, z, margin = 0) {
  const l = runwayLocal(rw, x, z);
  return Math.abs(l.along) <= rw.length / 2 + margin && Math.abs(l.across) <= rw.width / 2 + margin;
}

// Terrain height in metres. Sea floor is negative; islands rise as noisy cones,
// volcanoes as steep cones with a crater dip; runway plateaus are flattened.
export function terrainHeight(x, z) {
  let h = -26;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.hypot(dx, dz);
    if (d > isl.r * 1.45) continue;
    const t = clamp(1 - d / isl.r, 0, 1);
    let base;
    if (isl.volcano) {
      base = isl.h * Math.pow(t, 1.55);
      if (t > 0.93) base -= (t - 0.93) * isl.h * 2.4; // crater bowl
    } else {
      base = isl.h * Math.pow(t, 1.25);
    }
    const rough = (fbm(x / 420, z / 420) - 0.5) * 2 * (14 + isl.h * 0.16) * t;
    const beach = -8 + t * 26; // shoreline shelf
    h = Math.max(h, Math.max(beach, base + rough));
  }
  // Flatten a plateau around every runway so strips sit on honest ground.
  for (const rw of RUNWAYS) {
    const l = runwayLocal(rw, x, z);
    const da = Math.abs(l.along) - rw.length / 2;
    const dc = Math.abs(l.across) - rw.width / 2;
    const outside = Math.hypot(Math.max(da, 0), Math.max(dc, 0));
    if (outside < 340) {
      const t = clamp(outside / 340, 0, 1);
      const smooth = t * t * (3 - 2 * t);
      h = lerp(rw.elev, h, smooth);
    }
    // Cleared approach corridor: terrain is capped under a glide profile on final,
    // so every strip can be landed on without threading a hillside.
    if (l.along > -2700 && l.along < rw.length / 2 && Math.abs(l.across) < 380) {
      const cap = rw.elev + clamp((-l.along - 520) * 0.05, 0, 175);
      if (h > cap) {
        const t = clamp(Math.abs(l.across) / 380, 0, 1);
        h = lerp(cap, h, t * t * (3 - 2 * t));
      }
    }
  }
  return h;
}

// Colour ramp for a terrain vertex: depth, height, slope, volcano ash.
export function terrainColor(x, z, h, slope, sky) {
  const n = fbm(x / 260 + 9, z / 260 + 9);
  if (h < 0.5) {
    const depth = clamp(-h / 26, 0, 1);
    return mixColor(sky.seaFar, sky.sea, clamp(depth * 0.92 + (fbm(x / 1500 + 4, z / 1500) - 0.5) * 0.22, 0, 1));
  }
  if (h < 5) return mixColor('#e8d29a', '#d9bd7f', n);                    // sand
  if (h < 26) return mixColor('#5da85c', '#7fbf62', n);                   // coastal green
  if (h < 130) return mixColor('#2e7d46', '#4c9a52', n);                  // jungle
  if (h < 300) return mixColor('#3c6e4a', '#6b7c52', n);                  // high forest
  if (slope > 0.55) return mixColor('#6e6259', '#8a7a68', n);             // rock
  return mixColor('#7a6a58', '#9a8a74', n);                               // ash / summit
}
export function mixColor(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp(pa >> 16, pb >> 16, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${bl})`;
}
export function shadeColor(rgb, f) {
  const m = rgb.match(/\d+/g).map(Number);
  return `rgb(${clamp(Math.round(m[0] * f), 0, 255)},${clamp(Math.round(m[1] * f), 0, 255)},${clamp(Math.round(m[2] * f), 0, 255)})`;
}

// Deterministic palm / house / boat scatter, generated once per island.
export function buildScatter() {
  const palms = [], houses = [], boats = [];
  for (const isl of ISLANDS) {
    for (let i = 0; i < isl.palms * 6 && palms.length < 2300; i++) {
      const a = hash2(isl.x + i * 3.7, isl.z - i * 1.3) * Math.PI * 2;
      const d = isl.r * (0.25 + hash2(i * 1.9, isl.x) * 0.72);
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h > 4 && h < 150 && !RUNWAYS.some((rw) => onRunway(rw, x, z, 90))) {
        palms.push({ x, z, y: h, s: 0.8 + hash2(x, z) * 0.7, lean: hash2(z, x) * 0.5 - 0.25 });
      }
    }
    if (isl.town) {
      for (let i = 0; i < 26; i++) {
        const a = hash2(isl.z + i * 5.1, isl.x + i) * Math.PI * 2;
        const d = isl.r * (0.32 + hash2(i * 2.3, isl.z) * 0.4);
        const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
        const h = terrainHeight(x, z);
        if (h > 5 && h < 90 && !RUNWAYS.some((rw) => onRunway(rw, x, z, 120))) {
          houses.push({ x, z, y: h, w: 14 + hash2(x * 2, z) * 16, tone: isl.town, roof: hash2(z * 2, x) > 0.5 ? '#a84a3a' : '#7a4a32' });
        }
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = hash2(isl.x - i * 7.7, isl.z + i * 2.9) * Math.PI * 2;
      const d = isl.r * (1.12 + hash2(i, isl.z) * 0.5);
      boats.push({ x: isl.x + Math.cos(a) * d, z: isl.z + Math.sin(a) * d, heading: hash2(i * 3, isl.x) * 360, s: 0.8 + hash2(i, i * 7) * 0.9 });
    }
  }
  return { palms, houses, boats };
}

// Golden mail rings along a gentle S-curve between two islands, ending on final approach.
export function buildRoute(sortie) {
  const from = islandByName(sortie.from), to = islandByName(sortie.to);
  const rw = runwayOf(sortie.to);
  const start = { x: from.x, z: from.z };
  // Final approach fix: 2.6 km out from the threshold, aligned with the strip.
  const fix = { x: rw.threshold.x - rw.dir.x * 2600, z: rw.threshold.z - rw.dir.z * 2600 };
  const dx = fix.x - start.x, dz = fix.z - start.z;
  const dist = Math.hypot(dx, dz);
  const px = -dz / dist, pz = dx / dist;
  const rings = [];
  for (let i = 0; i < sortie.rings; i++) {
    const t = (i + 1) / (sortie.rings + 1);
    const sway = Math.sin(t * Math.PI * 1.6 + sortie.id) * dist * 0.10 * Math.sin(t * Math.PI);
    const x = start.x + dx * t + px * sway;
    const z = start.z + dz * t + pz * sway;
    const ground = Math.max(terrainHeight(x, z), 0);
    const cruise = 340 + Math.sin(t * Math.PI) * 260 + (hash2(x, z) - 0.5) * 90;
    const y = Math.max(ground + 150, cruise);
    const heading = wrapDeg(Math.atan2(dx, dz) / DEG + Math.cos(t * Math.PI * 1.6 + sortie.id) * 14);
    rings.push({ x, y, z, heading, taken: false, index: i });
  }
  // The last ring is the approach gate, square with the runway.
  rings.push({
    x: rw.threshold.x - rw.dir.x * 1500, y: rw.elev + 86, z: rw.threshold.z - rw.dir.z * 1500,
    heading: rw.heading, taken: false, index: rings.length, gate: true,
  });
  return { rings, fix, dist };
}

// Storm / squall cells parked over the route midpoint, drifting slowly.
export function buildWeather(sortie, route) {
  if (sortie.weather === 'clear') return { cells: [], windKt: 4, windFrom: 90 };
  const mid = route.rings[Math.floor(route.rings.length / 2)];
  const cells = [];
  const count = sortie.weather === 'storm' ? 3 : sortie.weather === 'squall' ? 2 : 1;
  for (let i = 0; i < count; i++) {
    cells.push({
      x: mid.x + (hash2(sortie.id * 9, i * 4) - 0.5) * 2600,
      z: mid.z + (hash2(i * 6, sortie.id * 3) - 0.5) * 2600,
      r: sortie.weather === 'storm' ? 1500 : 1050,
      strength: sortie.weather === 'storm' ? 1 : 0.55,
      drift: 3 + i,
    });
  }
  return { cells, windKt: sortie.weather === 'storm' ? 26 : sortie.weather === 'squall' ? 17 : 10, windFrom: 120 + sortie.id * 9 };
}

// Clouds scattered over the whole map, deterministic.
export function buildClouds() {
  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: (hash2(i * 13.7, 4.2) - 0.5) * 34000,
      z: (hash2(8.1, i * 7.3) - 0.5) * 30000,
      y: 850 + hash2(i, i * 3) * 650,
      s: 260 + hash2(i * 5, i) * 520,
      tone: hash2(i * 2, 9),
    });
  }
  return clouds;
}
