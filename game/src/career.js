// Career persistence: credits, unlocked sorties, refits owned, achievements, flight log.
import { SORTIES, REFITS, ACHIEVEMENTS } from './config.js';

const KEY = 'banda-mail-run-career-v1';

export function freshCareer() {
  return {
    credits: 350, unlocked: 1, completed: [], refits: [], achievements: [],
    log: [], cleanStreak: 0, totalRings: 0, bestLanding: null, sortiesFlown: 0,
  };
}
export function loadCareer() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshCareer();
    return { ...freshCareer(), ...JSON.parse(raw) };
  } catch { return freshCareer(); }
}
export function saveCareer(c) {
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private mode: play on */ }
}
export function resetCareer() {
  const c = freshCareer();
  saveCareer(c);
  return c;
}

// Record a finished sortie: pay, unlocks, achievements unlocked this time, log entry.
export function recordSortie(career, flight, score) {
  const s = flight.sortie;
  const earned = [];
  const grant = (id) => {
    if (!career.achievements.includes(id)) { career.achievements.push(id); earned.push(id); }
  };
  career.sortiesFlown++;
  career.totalRings += flight.ringsTaken;
  if (score.delivered) {
    career.credits += score.total;
    if (!career.completed.includes(s.id)) career.completed.push(s.id);
    career.unlocked = Math.max(career.unlocked, Math.min(SORTIES.length, s.id + 1));
    grant('first');
    if (flight.landed.grade === 'BUTTER') grant('butter');
    if (flight.ringsTaken === flight.route.rings.length) grant('rings');
    if (flight.stormChoice === 'push') grant('pusher');
    if (flight.stormChoice === 'divert') grant('prudent');
    if (s.sky === 'dusk') grant('dusk');
    if (s.special === 'heavy') grant('heavy');
    if (s.special === 'coldchain' && flight.coldLeft > 60) grant('cold');
    if (s.special === 'drop' && flight.dropped) grant('lowpass');
    if (flight.damage <= 0.5) {
      career.cleanStreak++;
      if (career.cleanStreak >= 3) grant('clean3');
    } else career.cleanStreak = 0;
    if (career.credits >= 5000) grant('rich');
    if (career.completed.length >= SORTIES.length) grant('veteran');
    if (career.bestLanding === null || flight.landed.sinkFpm < career.bestLanding) {
      career.bestLanding = flight.landed.sinkFpm;
    }
  } else {
    career.cleanStreak = 0;
  }
  career.log.unshift({
    sortie: s.id, route: `${s.from} → ${s.to}`, cargo: s.cargo,
    result: score.delivered ? `${flight.landed.grade} landing, ${flight.ringsTaken}/${flight.route.rings.length} rings` : flight.crashed.reason,
    pay: score.total, damage: Math.round(flight.damage),
    minutes: Math.max(1, Math.round(flight.time / 60)),
  });
  career.log = career.log.slice(0, 24);
  saveCareer(career);
  return earned.map((id) => ACHIEVEMENTS.find((a) => a.id === id));
}

export function buyRefit(career, refitId) {
  const refit = REFITS.find((r) => r.id === refitId);
  if (!refit || career.refits.includes(refitId) || career.credits < refit.cost) return false;
  career.credits -= refit.cost;
  career.refits.push(refitId);
  saveCareer(career);
  return true;
}
