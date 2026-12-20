// Flight model and sortie rules: physics, fuel, damage, weather, landing grading.
import { PLANE, islandByName } from './config.js';
import { clamp, lerp, wrapDeg, angDiff, terrainHeight, runwayOf, runwayLocal, onRunway } from './world.js';

const DEG = Math.PI / 180;
const KT_TO_MS = 0.514444;
const M_TO_FT = 3.28084;

export function newFlight(sortie, route, weather, refits) {
  const from = islandByName(sortie.from);
  const rwFrom = runwayOf(sortie.from);
  // Start airborne on the departure heading, already trimmed, rings ahead.
  const heading = wrapDeg(Math.atan2(route.rings[0].x - from.x, route.rings[0].z - from.z) / DEG);
  const fuelCap = PLANE.fuelLitres * (refits.has('tanks') ? 1.45 : 1);
  const startX = from.x + Math.sin(heading * DEG) * 500;
  const startZ = from.z + Math.cos(heading * DEG) * 500;
  return {
    sortie, route, weather, refits,
    x: startX,
    z: startZ,
    y: Math.max(340, terrainHeight(startX, startZ) + 300), heading, pitch: 0, roll: 0,
    speedKt: 118, throttle: 0.72, flaps: 0, gearDown: true,
    vsFpm: 0, fuel: fuelCap, fuelCap, damage: 0,
    time: 0, ringsTaken: 0, ringStreak: 0, bestStreak: 0,
    coldLeft: sortie.special === 'coldchain' ? 240 : Infinity,
    stormChoice: null, stormPrompted: false, inStorm: 0,
    dropped: false, landed: null, crashed: null, warnings: [],
    startRw: rwFrom, destRw: runwayOf(sortie.to),
    shake: 0, stall: false, message: '', messageT: 0,
  };
}

export function say(f, text) { f.message = text; f.messageT = 4.2; }

// One physics step. input: {pitch -1..1, roll -1..1, throttleDelta, flapToggle, gearToggle}
export function stepFlight(f, input, dt) {
  if (f.landed || f.crashed) return;
  f.time += dt;
  f.messageT = Math.max(0, f.messageT - dt);
  const heavy = f.sortie.special === 'heavy';
  const maxKt = PLANE.maxKt + (f.refits.has('engine') ? 18 : 0) - (heavy ? 12 : 0);
  const stallKt = PLANE.stallKt + (heavy ? 7 : 0) - f.flaps * 6;

  // Controls: pitch/roll ease toward stick, throttle is a lever.
  const pitchTarget = input.pitch * 17;
  const rollTarget = input.roll * 52;
  f.pitch = lerp(f.pitch, pitchTarget, clamp(dt * 2.6, 0, 1));
  f.roll = lerp(f.roll, rollTarget, clamp(dt * 3.2, 0, 1));
  f.throttle = clamp(f.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (input.flapToggle) { f.flaps = (f.flaps + 1) % 3; say(f, `Flaps ${['UP', 'TAKEOFF', 'FULL'][f.flaps]}`); }
  if (input.gearToggle) { f.gearDown = !f.gearDown; say(f, f.gearDown ? 'Gear DOWN' : 'Gear UP'); }

  // Speed: thrust vs drag vs gravity along the flight path.
  const thrust = f.throttle * (f.refits.has('engine') ? 1.16 : 1) * (f.refits.has('prop') ? 1.07 : 1);
  const targetKt = clamp(28 + thrust * (maxKt - 28) - f.flaps * 13 - (f.gearDown ? 6 : 0), 0, maxKt + 26);
  const accel = (targetKt - f.speedKt) * 0.16 - Math.sin(f.pitch * DEG) * 26;
  f.speedKt = clamp(f.speedKt + accel * dt, 18, maxKt + 34);

  // Stall: nose drops, controls go mushy, warning sounds.
  f.stall = f.speedKt < stallKt && f.y > terrainHeight(f.x, f.z) + 12;
  if (f.stall) f.pitch = lerp(f.pitch, -13, dt * 1.8);

  // Turn from bank; climb from pitch and speed.
  const turnRate = Math.tan(f.roll * DEG) * 9.81 / Math.max(f.speedKt * KT_TO_MS, 16) / DEG;
  f.heading = wrapDeg(f.heading + clamp(turnRate, -26, 26) * dt);
  const climbMs = Math.sin(f.pitch * DEG) * f.speedKt * KT_TO_MS * (heavy ? 0.78 : 1) * (f.refits.has('prop') ? 1.1 : 1);
  f.vsFpm = climbMs * M_TO_FT * 60;

  // Wind drift + storm buffet.
  const windMs = f.weather.windKt * KT_TO_MS;
  const windTo = (f.weather.windFrom + 180) * DEG;
  let vx = Math.sin(f.heading * DEG) * f.speedKt * KT_TO_MS + Math.sin(windTo) * windMs * 0.55;
  let vz = Math.cos(f.heading * DEG) * f.speedKt * KT_TO_MS + Math.cos(windTo) * windMs * 0.55;
  f.inStorm = 0;
  for (const cell of f.weather.cells) {
    cell.x += cell.drift * dt * 0.6;
    const d = Math.hypot(f.x - cell.x, f.z - cell.z);
    if (d < cell.r) {
      const k = (1 - d / cell.r) * cell.strength * (f.refits.has('radar') ? 0.55 : 1);
      f.inStorm = Math.max(f.inStorm, k);
      const t = f.time * 2.7;
      f.roll += Math.sin(t * 3.1) * k * 26 * dt;
      f.pitch += Math.sin(t * 4.3 + 1) * k * 13 * dt;
      f.shake = Math.max(f.shake, k);
      if (k > 0.62 && f.damage < 100) f.damage = Math.min(100, f.damage + dt * 1.5 * (f.refits.has('hull') ? 0.4 : 1));
    }
  }
  f.shake = Math.max(0, f.shake - dt * 1.4);
  f.x += vx * dt;
  f.z += vz * dt;
  f.y += climbMs * dt;
  f.y = Math.min(f.y, 2400);

  // Fuel burn follows throttle; an empty tank means a glide and a forced landing.
  f.fuel = Math.max(0, f.fuel - PLANE.burnPerHour / 3600 * (0.25 + f.throttle * 1.15) * dt * 20);
  if (f.fuel <= 0) { f.throttle = 0; }
  if (f.coldLeft !== Infinity) f.coldLeft -= dt;

  checkRings(f);
  checkStormPrompt(f);
  checkGround(f, dt);
}

function checkRings(f) {
  const catchR = PLANE.ringRadius * (f.refits.has('avionics') ? 1.4 : 1);
  for (const ring of f.route.rings) {
    if (ring.taken) continue;
    const d = Math.hypot(f.x - ring.x, f.y - ring.y, f.z - ring.z);
    if (d < catchR) {
      ring.taken = true;
      f.ringsTaken++;
      f.ringStreak++;
      f.bestStreak = Math.max(f.bestStreak, f.ringStreak);
      say(f, ring.gate ? 'Approach gate — strip ahead, gear down, flaps full' : `Mail ring ${f.ringsTaken}/${f.route.rings.length} threaded`);
      f.ringFlash = 0.6;
    } else if (ring === nextRing(f) && passedPlane(f, ring)) {
      // Flew past the next ring without threading it: streak breaks, ring stays for a turn-back.
      if (f.ringStreak > 0) { f.ringStreak = 0; say(f, 'Ring missed — turn back or press on'); }
      ring.missed = true;
    }
  }
}
function passedPlane(f, ring) {
  const dx = f.x - ring.x, dz = f.z - ring.z;
  const h = ring.heading * DEG;
  return dx * Math.sin(h) + dz * Math.cos(h) > 260;
}
export function nextRing(f) { return f.route.rings.find((r) => !r.taken) || null; }

// The divert-or-push decision: offered once, when a strong cell blocks the route ahead.
function checkStormPrompt(f) {
  if (f.stormPrompted || f.stormChoice) return;
  const strong = f.weather.cells.some((c) => c.strength > 0.8);
  if (!strong) return;
  const ring = nextRing(f);
  if (!ring) return;
  const cell = f.weather.cells[0];
  const distToCell = Math.hypot(f.x - cell.x, f.z - cell.z);
  if (distToCell < cell.r + 2400 && distToCell > cell.r * 0.7) {
    f.stormPrompted = true;
    f.awaitingStormChoice = true;
  }
}
export function chooseStorm(f, choice) {
  f.stormChoice = choice;
  f.awaitingStormChoice = false;
  if (choice === 'divert') {
    // Route bends around the cell: remaining rings shift sideways, storm strength halves.
    for (const ring of f.route.rings) if (!ring.taken && !ring.gate) { ring.x += 1900; ring.z += 900; }
    for (const cell of f.weather.cells) cell.strength *= 0.45;
    say(f, 'Diverting around the cell — safer, smaller bonus');
  } else {
    say(f, 'Pushing through — hold her steady, bonus on the line');
  }
}

function checkGround(f, dt) {
  const ground = terrainHeight(f.x, f.z);
  const agl = f.y - Math.max(ground, 0);
  const dest = f.destRw;
  const overDest = onRunway(dest, f.x, f.z, 30);
  const alignedEarly = Math.abs(angDiff(f.heading, dest.heading)) < 26 || Math.abs(angDiff(f.heading, dest.heading + 180)) < 26;
  // Ground-effect settle: low over the strip, aligned and slow, she sinks onto the wheels.
  if (overDest && alignedEarly && f.gearDown && f.speedKt < 108 && f.y < dest.elev + 34 && f.vsFpm < 100) {
    f.y -= dt * 4.2;
  }
  // Touchdown snap: settled over the strip, aligned, gear down, descending gently.
  if (overDest && alignedEarly && f.gearDown && f.speedKt < 108 && f.y <= dest.elev + 12 && f.vsFpm < 40) {
    landAtDestination(f, Math.max(0, -f.vsFpm));
    return;
  }
  if (f.y <= Math.max(ground, 0) + 3) {
    const sinkFpm = -f.vsFpm;
    const aligned = Math.abs(angDiff(f.heading, dest.heading)) < 26 || Math.abs(angDiff(f.heading, dest.heading + 180)) < 26;
    if (overDest && aligned && f.gearDown && f.speedKt < 108) {
      landAtDestination(f, sinkFpm);
    } else if (overDest && !f.gearDown) {
      crash(f, 'Belly landing on the strip — gear was up.');
    } else if (ground <= 0.5) {
      // Ditching: survivable if slow and gentle, hull refit helps a lot.
      if (f.speedKt < 78 && sinkFpm < 520) {
        f.damage = Math.min(100, f.damage + (f.refits.has('hull') ? 18 : 46));
        crash(f, 'Ditched in the Banda Sea. The mail is wet, the pilot is fine.');
      } else crash(f, 'Hit the sea too fast.');
    } else if (overDest && f.speedKt >= 108) {
      crash(f, 'Touched down far too fast and ran off the strip.');
    } else if (overDest && !aligned) {
      crash(f, 'Crossed the strip sideways — line up with the centreline.');
    } else if (RUNWAY_ANY(f)) {
      crash(f, 'Down on the wrong strip — the mail never arrived.');
    } else {
      f.damage = Math.min(100, f.damage + 55);
      crash(f, 'Flew into the island. The jungle keeps the mail.');
    }
    return;
  }
  // Terrain scrape warning band.
  if (agl < 17 && f.speedKt > 60 && !overDest && distanceToDestKm(f) > 0.9) {
    f.damage = Math.min(100, f.damage + dt * 4 * (f.refits.has('hull') ? 0.4 : 1));
    if (f.damage >= 100) crash(f, 'Scraped the ridge once too often.');
  }
}
function RUNWAY_ANY(f) {
  return [f.startRw, f.destRw].some((rw) => onRunway(rw, f.x, f.z, 10));
}

function landAtDestination(f, sinkFpm) {
  let grade, dmg;
  if (sinkFpm < 60) { grade = 'BUTTER'; dmg = 0; }
  else if (sinkFpm < 180) { grade = 'SMOOTH'; dmg = 0; }
  else if (sinkFpm < 360) { grade = 'FIRM'; dmg = 6; }
  else if (sinkFpm < 620) { grade = 'HARD'; dmg = 20; }
  else { grade = 'CRUNCH'; dmg = 42; }
  if (f.refits.has('gear')) dmg = Math.round(dmg / 2);
  f.damage = Math.min(100, f.damage + dmg);
  f.landed = { grade, sinkFpm: Math.round(sinkFpm), at: f.time };
  f.y = f.destRw.elev + 3;
}

function crash(f, reason) {
  f.crashed = { reason, at: f.time };
  f.damage = Math.max(f.damage, 60);
}

// The lighthouse airdrop: a low pass through the drop ring zone near the destination approach.
export function tryDrop(f) {
  if (f.sortie.special !== 'drop' || f.dropped) return false;
  const rw = f.destRw;
  const lx = rw.threshold.x - rw.dir.x * 900 - rw.side.x * 700;
  const lz = rw.threshold.z - rw.dir.z * 900 - rw.side.z * 700;
  const d = Math.hypot(f.x - lx, f.z - lz);
  if (d < 420 && f.y < 260) {
    f.dropped = true;
    say(f, 'Lamp oil away — the light will burn tonight');
    return true;
  }
  say(f, 'Too far from the lighthouse to drop');
  return false;
}
export function dropPoint(f) {
  const rw = f.destRw;
  return {
    x: rw.threshold.x - rw.dir.x * 900 - rw.side.x * 700,
    z: rw.threshold.z - rw.dir.z * 900 - rw.side.z * 700,
    y: 90,
  };
}

// Score a finished sortie into pay, bonuses and a debrief line list.
export function scoreSortie(f) {
  const s = f.sortie;
  const lines = [];
  let total = 0;
  if (!f.landed) {
    return { total: 0, lines: [['Delivery failed', 0]], delivered: false };
  }
  const base = Math.round(s.pay * (f.refits.has('pod') ? 1.25 : 1));
  lines.push([`Delivery to ${s.to}`, base]); total += base;
  const ringBonus = f.ringsTaken * 45;
  lines.push([`Mail rings ${f.ringsTaken}/${f.route.rings.length}`, ringBonus]); total += ringBonus;
  if (f.ringsTaken === f.route.rings.length) { lines.push(['Every ring threaded', 220]); total += 220; }
  const gradeBonus = { BUTTER: 260, SMOOTH: 150, FIRM: 60, HARD: 0, CRUNCH: -120 }[f.landed.grade];
  lines.push([`${f.landed.grade} landing (${f.landed.sinkFpm} ft/min)`, gradeBonus]); total += gradeBonus;
  if (s.special === 'coldchain') {
    const b = f.coldLeft > 60 ? 320 : f.coldLeft > 0 ? 140 : -160;
    lines.push([f.coldLeft > 0 ? `Cold chain kept (${Math.ceil(f.coldLeft)}s spare)` : 'Cold-box warmed up', b]); total += b;
  }
  if (s.special === 'fragile') {
    const b = f.damage <= 2 ? 300 : f.damage <= 12 ? 90 : -140;
    lines.push([f.damage <= 2 ? 'Fragile cargo intact' : `Cargo shaken (damage ${Math.round(f.damage)}%)`, b]); total += b;
  }
  if (s.special === 'medevac') {
    const b = f.landed.sinkFpm < 180 ? 340 : f.landed.sinkFpm < 360 ? 80 : -200;
    lines.push([f.landed.sinkFpm < 180 ? 'Patient never woke' : 'Patient felt that one', b]); total += b;
  }
  if (s.special === 'drop') {
    const b = f.dropped ? 360 : -100;
    lines.push([f.dropped ? 'Lighthouse drop made' : 'Lighthouse drop missed', b]); total += b;
  }
  if (f.stormChoice === 'push') { lines.push(['Pushed through the storm', 380]); total += 380; }
  if (f.stormChoice === 'divert') { lines.push(['Prudent divert', 120]); total += 120; }
  if (f.damage > 0) {
    const repair = -Math.round(f.damage * 6);
    lines.push([`Repairs (damage ${Math.round(f.damage)}%)`, repair]); total += repair;
  }
  return { total: Math.max(0, total), lines, delivered: true };
}

export const altitudeFt = (f) => Math.round(f.y * M_TO_FT);
export const aglFt = (f) => Math.round((f.y - Math.max(terrainHeight(f.x, f.z), 0)) * M_TO_FT);
export function distanceToDestKm(f) {
  return Math.hypot(f.x - f.destRw.cx, f.z - f.destRw.cz) / 1000;
}
export function bearingTo(f, x, z) {
  return wrapDeg(Math.atan2(x - f.x, z - f.z) / DEG);
}
export { runwayLocal };
