// Banda Mail Run — static data: the archipelago, the 12-sortie career, refits, achievements.
// All names and geography are the game's own stylised take on the Banda Sea island world.

export const GAME_TITLE = 'BANDA MAIL RUN';
export const GAME_SUBTITLE = 'Inter-island air courier of the Banda Sea';

// World units are metres. x = east, z = north, y = up. Heading 0 = north, clockwise.
export const ISLANDS = [
  { name: 'Banda Neira', x: 0, z: 0, r: 1500, h: 170, runway: { heading: 40, length: 900 }, town: '#e8b04b', palms: 90 },
  { name: 'Gunung Api', x: -2900, z: 2100, r: 1250, h: 640, volcano: true, town: '#c96f4a', palms: 26 },
  { name: 'Pulau Run', x: 4300, z: 2700, r: 950, h: 150, runway: { heading: 115, length: 720 }, town: '#7fb069', palms: 70 },
  { name: 'Pulau Ai', x: 6700, z: -900, r: 820, h: 118, runway: { heading: 75, length: 640 }, town: '#e07a5f', palms: 64 },
  { name: 'Pulau Rhun', x: -5400, z: -3600, r: 900, h: 165, runway: { heading: 160, length: 680 }, town: '#81b29a', palms: 66 },
  { name: 'Masohi, Seram', x: 1800, z: 9800, r: 3900, h: 430, runway: { heading: 95, length: 1100 }, town: '#f2cc8f', palms: 130 },
  { name: 'Ambon', x: -9800, z: 6800, r: 2700, h: 310, runway: { heading: 60, length: 1050 }, town: '#e8b04b', palms: 120 },
  { name: 'Ternate', x: -12800, z: -6200, r: 1900, h: 560, volcano: true, runway: { heading: 130, length: 950 }, town: '#d1495b', palms: 80 },
  { name: 'Kei Kecil', x: 11800, z: -5600, r: 2300, h: 215, runway: { heading: 20, length: 1000 }, town: '#7fb069', palms: 110 },
  { name: 'Aru', x: 15200, z: 3800, r: 2600, h: 130, runway: { heading: 85, length: 980 }, town: '#81b29a', palms: 115 },
  { name: 'Hatta', x: 2600, z: -4300, r: 760, h: 125, runway: { heading: 190, length: 600 }, town: '#f2cc8f', palms: 58 },
  { name: 'Syarif', x: -1800, z: 5600, r: 700, h: 65, palms: 44 },
];

export const islandByName = (name) => ISLANDS.find((i) => i.name === name);

// sky: palette key. weather: clear | breeze | squall | storm. special drives extra rules:
// coldchain = cargo warms on a timer, fragile = damage fails the bonus, heavy = sluggish climb,
// medevac = landing must be gentle, drop = low pass over the lighthouse instead of a landing finish,
// night = dusk lamps. rings = golden mail rings threaded en route.
export const SORTIES = [
  { id: 1, from: 'Banda Neira', to: 'Pulau Run', cargo: 'Nutmeg mail & school books', rings: 5, weather: 'clear', sky: 'morning', pay: 420, brief: 'A gentle first hop. Thread the gold mail rings, then put her down on the Run strip.' },
  { id: 2, from: 'Pulau Run', to: 'Pulau Ai', cargo: 'Dried fish & kerosene tins', rings: 5, weather: 'breeze', sky: 'noon', pay: 460, brief: 'Trade-wind chop over the strait. Mind the crosswind on final.' },
  { id: 3, from: 'Pulau Ai', to: 'Hatta', cargo: 'Vaccine cold-box', rings: 6, weather: 'clear', sky: 'noon', pay: 650, special: 'coldchain', brief: 'The cold-box warms every second. Fast and smooth wins the bonus.' },
  { id: 4, from: 'Hatta', to: 'Banda Neira', cargo: 'Medevac: a fisherman with a broken leg', rings: 5, weather: 'breeze', sky: 'golden', pay: 700, special: 'medevac', brief: 'Your passenger feels every bump. Land like you are carrying eggs.' },
  { id: 5, from: 'Banda Neira', to: 'Pulau Rhun', cargo: 'Copra sacks, fully loaded', rings: 6, weather: 'clear', sky: 'morning', pay: 720, special: 'heavy', brief: 'Heavy today: she climbs like a tired buffalo. Plan your altitude early.' },
  { id: 6, from: 'Pulau Rhun', to: 'Ambon', cargo: 'Exam papers for the regency office', rings: 7, weather: 'squall', sky: 'noon', pay: 950, brief: 'Squall line on the route. When it hits, choose: divert, or push through for the bonus.' },
  { id: 7, from: 'Ambon', to: 'Masohi, Seram', cargo: 'Glass ampoules, fragile', rings: 7, weather: 'breeze', sky: 'golden', pay: 980, special: 'fragile', brief: 'Fragile glass in the pod. Any damage above a scratch voids the bonus.' },
  { id: 8, from: 'Masohi, Seram', to: 'Banda Neira', cargo: 'Lighthouse lamp oil (airdrop)', rings: 6, weather: 'clear', sky: 'dusk', pay: 1050, special: 'drop', brief: 'No strip at the light: make a low pass through the drop ring, then land at Neira.' },
  { id: 9, from: 'Banda Neira', to: 'Ternate', cargo: 'Clove seedlings in bamboo tubes', rings: 8, weather: 'squall', sky: 'morning', pay: 1400, brief: 'Long leg west, volcano at the far end. Watch fuel and the squalls.' },
  { id: 10, from: 'Ternate', to: 'Pulau Rhun', cargo: 'Vaccine cold-box, second run', rings: 8, weather: 'storm', sky: 'noon', pay: 1650, special: 'coldchain', brief: 'A real storm cell sits on the route. The divert-or-push call is yours, captain.' },
  { id: 11, from: 'Pulau Rhun', to: 'Kei Kecil', cargo: 'Medevac: mother and newborn', rings: 8, weather: 'breeze', sky: 'dusk', pay: 1800, special: 'medevac', brief: 'Dusk arrival, precious cargo. Gentle hands, lit strip, no heroics.' },
  { id: 12, from: 'Kei Kecil', to: 'Aru', cargo: 'The Governor\'s mail & a wedding cake', rings: 9, weather: 'storm', sky: 'golden', pay: 2400, special: 'fragile', brief: 'The big one: storm, distance, and a wedding cake that must arrive un-squashed.' },
];

export const REFITS = [
  { id: 'engine', name: 'Turbocharged engine', cost: 900, desc: '+18 kt cruise, stronger climb' },
  { id: 'tanks', name: 'Long-range tanks', cost: 700, desc: '+45% fuel capacity' },
  { id: 'gear', name: 'Bush gear & tundra tyres', cost: 650, desc: 'Hard landings hurt half as much' },
  { id: 'radar', name: 'Storm radar', cost: 800, desc: 'Storm cells on the HUD, gentler buffet' },
  { id: 'prop', name: 'Three-blade prop', cost: 600, desc: 'Quicker acceleration, better climb' },
  { id: 'pod', name: 'Belly cargo pod', cost: 750, desc: '+25% pay on every sortie' },
  { id: 'avionics', name: 'Glass avionics', cost: 850, desc: 'Mail rings catch from 40% further' },
  { id: 'hull', name: 'Reinforced hull & floats', cost: 700, desc: 'Ditching and scrapes do far less damage' },
];

export const ACHIEVEMENTS = [
  { id: 'first', name: 'First Delivery', desc: 'Complete your first sortie' },
  { id: 'butter', name: 'Butter Landing', desc: 'Touch down under 60 ft/min sink' },
  { id: 'rings', name: 'Ring Threader', desc: 'Thread every ring on one sortie' },
  { id: 'pusher', name: 'Storm Pusher', desc: 'Push through a storm and deliver' },
  { id: 'prudent', name: 'Prudent Captain', desc: 'Divert around a storm and deliver' },
  { id: 'dusk', name: 'Dusk Runner', desc: 'Complete a dusk sortie' },
  { id: 'heavy', name: 'Heavy Lifter', desc: 'Deliver the fully-loaded copra run' },
  { id: 'cold', name: 'Cold Chain Kept', desc: 'Deliver a cold-box with time to spare' },
  { id: 'clean3', name: 'Clean Hands', desc: 'Three sorties in a row with no damage' },
  { id: 'rich', name: 'Island Tycoon', desc: 'Hold 5,000 credits at once' },
  { id: 'veteran', name: 'Banda Veteran', desc: 'Complete all 12 sorties' },
  { id: 'lowpass', name: 'Lighthouse Friend', desc: 'Make the lighthouse airdrop' },
];

export const SKIES = {
  morning: { top: '#2e6fb7', mid: '#7db8dd', horizon: '#f6d9a8', sun: '#fff3c4', sunAz: 75, sunEl: 0.42, sea: '#14607a', seaFar: '#2b84a0', fog: 'rgba(246,217,168,', ambient: 1.0 },
  noon: { top: '#1d6fd1', mid: '#5fb2e8', horizon: '#cfeef5', sun: '#ffffff', sunAz: 170, sunEl: 0.85, sea: '#0f6f8f', seaFar: '#35a3bd', fog: 'rgba(207,238,245,', ambient: 1.08 },
  golden: { top: '#3a5a9c', mid: '#e08e5a', horizon: '#ffd9a0', sun: '#ffe9b0', sunAz: 268, sunEl: 0.20, sea: '#175d78', seaFar: '#c97e52', fog: 'rgba(255,201,140,', ambient: 0.94 },
  dusk: { top: '#1c2a55', mid: '#6a4a7a', horizon: '#f0915c', sun: '#ffb37a', sunAz: 282, sunEl: 0.07, sea: '#123c55', seaFar: '#7a5570', fog: 'rgba(240,145,92,', ambient: 0.78 },
  storm: { top: '#2c3e50', mid: '#54687a', horizon: '#9db3ba', sun: '#d8e2e2', sunAz: 150, sunEl: 0.5, sea: '#14424f', seaFar: '#3d6b74', fog: 'rgba(157,179,186,', ambient: 0.82 },
};

export const PLANE = {
  stallKt: 46, maxKt: 168, cruiseKt: 128, climbFpm: 950,
  fuelLitres: 210, burnPerHour: 68, ringRadius: 95,
};
