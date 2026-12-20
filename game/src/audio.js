// Procedural WebAudio: engine drone, wind, ring chime, warnings, landing thump. No files.
let ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    // Wind: looping filtered noise buffer.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(ctx.destination);
    noise.start();
  } catch { ctx = null; }
}

export function setMuted(m) {
  muted = m;
  if (ctx && muted) { engineGain.gain.value = 0; windGain.gain.value = 0; }
}
export const isMuted = () => muted;

// Called every frame while flying: engine pitch follows throttle, wind follows speed.
export function updateAudio(flight, flying) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  if (!flying) {
    engineGain.gain.setTargetAtTime(0, t, 0.2);
    windGain.gain.setTargetAtTime(0, t, 0.2);
    return;
  }
  engineOsc.frequency.setTargetAtTime(52 + flight.throttle * 74, t, 0.08);
  engineGain.gain.setTargetAtTime(0.028 + flight.throttle * 0.05, t, 0.1);
  windGain.gain.setTargetAtTime(Math.min(0.09, flight.speedKt / 1900) + flight.inStorm * 0.05, t, 0.15);
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type; osc.frequency.value = freq;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}
export const ringChime = () => { tone(880, 0.22); tone(1318, 0.3, 'sine', 0.1, 0.07); };
export const warningBeep = () => tone(1180, 0.14, 'square', 0.045);
export const clickSound = () => tone(620, 0.06, 'triangle', 0.08);
export const successFanfare = () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.11, i * 0.11)); };
export const thumpSound = (hard) => tone(hard ? 62 : 88, 0.32, 'sine', hard ? 0.3 : 0.16);
