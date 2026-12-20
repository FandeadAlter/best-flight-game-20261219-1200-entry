// Banda Mail Run — game loop and screen state machine.
// Hangar (12 sorties, 8 refits, 12 achievements, flight log) -> briefing -> flight -> debrief.
import { SORTIES, SKIES } from './config.js';
import { buildScatter, buildClouds, buildRoute, buildWeather, clamp, wrapDeg } from './world.js';
import { newFlight, stepFlight, scoreSortie, chooseStorm, tryDrop, say } from './flight.js';
import { drawScene } from './render.js';
import { drawPanel, drawHud } from './panel.js';
import { drawHangar, drawBriefing, drawDebrief, drawPause } from './ui.js';
import { loadCareer, saveCareer, resetCareer, recordSortie, buyRefit } from './career.js';
import { Input } from './input.js';
import { initAudio, updateAudio, setMuted, isMuted, ringChime, warningBeep, clickSound, successFanfare, thumpSound } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = new Input(canvas);
const scatter = buildScatter();
const clouds = buildClouds();

let W = 1280, H = 480;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let career = loadCareer();
let screen = 'hangar'; // hangar | briefing | flying | debrief
let tab = 'sorties';
let selected = Math.min(career.unlocked, 12);
let flight = null;
let sky = SKIES.morning;
let cameraMode = 'chase';
let paused = false;
let buttons = [];
let debrief = null;
let endTimer = 0;
let lastRings = 0;
let beepTimer = 0;
let demoTime = 0;

function startSortie(sortieId) {
  const sortie = SORTIES.find((s) => s.id === sortieId);
  const route = buildRoute(sortie);
  const weather = buildWeather(sortie, route);
  flight = newFlight(sortie, route, weather, new Set(career.refits));
  sky = sortie.weather === 'storm' ? SKIES.storm : SKIES[sortie.sky];
  cameraMode = 'chase';
  paused = false;
  debrief = null;
  endTimer = 0;
  lastRings = 0;
  say(flight, `Thread the gold rings to ${sortie.to}`);
  statusEl.textContent = `Sortie ${sortie.id}: ${sortie.from} to ${sortie.to}, ${sortie.cargo}`;
}

// A scenic demo flight behind the hangar: slow orbit over Banda Neira toward the volcano.
function demoFlight() {
  if (!flight || screen === 'hangar') {
    const sortie = SORTIES[0];
    const route = buildRoute(sortie);
    flight = newFlight(sortie, route, buildWeather(sortie, route), new Set(career.refits));
    sky = SKIES.golden;
  }
  demoTime += 1 / 60;
  flight.time = demoTime;
  flight.x = -900; flight.z = -1500; flight.y = 430;
  flight.heading = wrapDeg(318 + Math.sin(demoTime * 0.05) * 16);
  flight.pitch = 1.5; flight.roll = Math.sin(demoTime * 0.4) * 7;
  flight.speedKt = 124; flight.throttle = 0.74;
  return flight;
}

function finishSortie() {
  const score = scoreSortie(flight);
  const earned = recordSortie(career, flight, score);
  debrief = { score, earned };
  screen = 'debrief';
  if (score.delivered) successFanfare();
}

function handleButtons() {
  for (const click of input.clicks) {
    const b = buttons.find((btn) => !btn.disabled &&
      click.x >= btn.x && click.x <= btn.x + btn.w && click.y >= btn.y && click.y <= btn.y + btn.h);
    if (!b) continue;
    initAudio(); clickSound();
    if (b.id.startsWith('tab:')) tab = b.id.slice(4);
    else if (b.id.startsWith('sortie:')) selected = Number(b.id.slice(7));
    else if (b.id.startsWith('refit:')) buyRefit(career, b.id.slice(6));
    else if (b.id === 'fly') { startSortie(selected); screen = 'briefing'; }
    else if (b.id === 'go') screen = 'flying';
    else if (b.id === 'next') {
      selected = flight.sortie.id < 12 && debrief.score.delivered ? flight.sortie.id + 1 : flight.sortie.id;
      startSortie(selected); screen = 'briefing';
    } else if (b.id === 'hangar') { screen = 'hangar'; flight = null; }
  }
}

function update(dt) {
  if (input.justPressed('KeyM')) { initAudio(); setMuted(!isMuted()); }
  if (screen === 'hangar') {
    handleButtons();
    if (input.justPressed('Enter')) { initAudio(); startSortie(selected); screen = 'briefing'; }
    if (input.justPressed('KeyR')) { career = resetCareer(); selected = 1; tab = 'sorties'; }
    updateAudio(null, false);
    return;
  }
  if (screen === 'briefing') {
    handleButtons();
    if (input.justPressed('Enter') || input.justPressed('Space')) { initAudio(); screen = 'flying'; }
    if (input.justPressed('Escape')) { screen = 'hangar'; flight = null; }
    return;
  }
  if (screen === 'debrief') {
    handleButtons();
    if (input.justPressed('Enter')) {
      selected = flight.sortie.id < 12 && debrief.score.delivered ? flight.sortie.id + 1 : flight.sortie.id;
      startSortie(selected); screen = 'briefing';
    }
    if (input.justPressed('Escape')) { screen = 'hangar'; flight = null; }
    updateAudio(null, false);
    return;
  }
  // Flying.
  if (input.justPressed('KeyP') || input.justPressed('Escape')) paused = !paused;
  if (paused) { updateAudio(flight, false); return; }
  if (input.justPressed('KeyC')) cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
  if (flight.awaitingStormChoice) {
    if (input.justPressed('Digit1')) { chooseStorm(flight, 'divert'); clickSound(); }
    if (input.justPressed('Digit2')) { chooseStorm(flight, 'push'); clickSound(); }
    for (const click of input.clicks) {
      const b = (flight.stormButtons || []).find((btn) =>
        click.x >= btn.x && click.x <= btn.x + btn.w && click.y >= btn.y && click.y <= btn.y + btn.h);
      if (b) { initAudio(); chooseStorm(flight, b.choice); clickSound(); }
    }
  }
  if (input.justPressed('Space')) { initAudio(); if (tryDrop(flight)) ringChime(); }
  const wasEnded = flight.landed || flight.crashed;
  stepFlight(flight, input.flightControls(W, H), dt);
  if (flight.ringsTaken > lastRings) { lastRings = flight.ringsTaken; ringChime(); }
  beepTimer -= dt;
  if ((flight.stall || flight.fuel <= 0) && beepTimer <= 0) { warningBeep(); beepTimer = 0.85; }
  if (!wasEnded && (flight.landed || flight.crashed)) {
    thumpSound(!flight.landed || flight.landed.sinkFpm > 360);
    endTimer = 1.7;
  }
  if (flight.landed || flight.crashed) {
    endTimer -= dt;
    if (endTimer <= 0 && screen === 'flying') finishSortie();
  }
  updateAudio(flight, true);
}

function draw() {
  buttons = [];
  if (screen === 'hangar') {
    const demo = demoFlight();
    drawScene(ctx, W, H, demo, sky, scatter, clouds, 'chase');
    buttons = drawHangar(ctx, W, H, career, tab, selected);
    return;
  }
  drawScene(ctx, W, H, flight, sky, scatter, clouds, cameraMode);
  if (screen === 'briefing') { buttons = drawBriefing(ctx, W, H, flight.sortie, career); return; }
  drawPanel(ctx, W, H, flight);
  drawHud(ctx, W, H, flight);
  if (paused) drawPause(ctx, W, H);
  if (screen === 'debrief' && debrief) {
    buttons = drawDebrief(ctx, W, H, flight, debrief.score, debrief.earned, career);
  }
}

// Deterministic screenshot staging (?shot=cover|storm|hangar|dusk): real game state, real renders.
function stageShot(name) {
  if (name === 'hangar') {
    career = {
      credits: 2850, unlocked: 6, completed: [1, 2, 3, 4, 5],
      refits: ['engine', 'gear', 'pod'],
      achievements: ['first', 'butter', 'rings', 'cold'],
      log: [
        { sortie: 5, route: 'Banda Neira → Pulau Rhun', cargo: 'Copra sacks, fully loaded', result: 'SMOOTH landing, 6/7 rings', pay: 1180, damage: 0, minutes: 4 },
        { sortie: 4, route: 'Hatta → Banda Neira', cargo: 'Medevac: a fisherman with a broken leg', result: 'BUTTER landing, 5/6 rings', pay: 1245, damage: 0, minutes: 3 },
        { sortie: 3, route: 'Pulau Ai → Hatta', cargo: 'Vaccine cold-box', result: 'SMOOTH landing, 7/7 rings', pay: 1310, damage: 0, minutes: 3 },
      ],
      cleanStreak: 3, totalRings: 31, bestLanding: 42, sortiesFlown: 5,
    };
    selected = 6;
    screen = 'hangar';
    return;
  }
  if (name === 'storm') {
    startSortie(10);
    const cell = flight.weather.cells[0];
    flight.x = cell.x - 3900; flight.z = cell.z - 2100; flight.y = 560;
    flight.heading = wrapDeg(Math.atan2(cell.x - flight.x, cell.z - flight.z) * 180 / Math.PI + 17);
    flight.speedKt = 132; flight.throttle = 0.8; flight.pitch = 1; flight.roll = -6;
    flight.ringsTaken = 3;
    flight.route.rings.slice(0, 3).forEach((r) => { r.taken = true; });
    flight.awaitingStormChoice = true;
    flight.messageT = 0;
    flight.stormPrompted = true;
    flight.time = 96;
    screen = 'flying';
    return;
  }
  if (name === 'dusk') {
    startSortie(11);
    const rw = flight.destRw;
    flight.x = rw.threshold.x - rw.dir.x * 1920 + rw.side.x * 130;
    flight.z = rw.threshold.z - rw.dir.z * 1920 + rw.side.z * 130;
    flight.y = rw.elev + 126;
    flight.heading = rw.heading;
    flight.speedKt = 84; flight.throttle = 0.42; flight.pitch = -2.5; flight.roll = 3;
    flight.flaps = 2; flight.gearDown = true; flight.vsFpm = -430;
    flight.ringsTaken = 8;
    flight.route.rings.slice(0, 8).forEach((r) => { r.taken = true; });
    say(flight, 'Final approach — gentle hands, precious cargo');
    flight.time = 210;
    screen = 'flying';
    return;
  }
  // cover: morning final approach, gate ring and the Run strip ahead, volcano country behind.
  startSortie(1);
  const rw = flight.destRw;
  flight.x = rw.threshold.x - rw.dir.x * 1780 + rw.side.x * 95;
  flight.z = rw.threshold.z - rw.dir.z * 1780 + rw.side.z * 95;
  flight.y = rw.elev + 112;
  flight.heading = rw.heading;
  flight.speedKt = 112; flight.throttle = 0.66; flight.pitch = -1.5; flight.roll = -7;
  flight.flaps = 1; flight.gearDown = true; flight.vsFpm = -260;
  flight.ringsTaken = 5;
  flight.route.rings.slice(0, 5).forEach((r) => { r.taken = true; });
  say(flight, 'Approach gate ahead — Pulau Run strip beyond');
  flight.time = 74;
  screen = 'flying';
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!shot) update(dt || 1 / 60);
  else if (flight) flight.time += dt * 0.25; // gentle prop/light animation in staged shots
  draw();
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
