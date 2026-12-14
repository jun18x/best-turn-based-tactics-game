// audio.js — synthesised WebAudio cues: select, step, sword, bow, ember,
// heal, death and the phase horns. No assets, starts on first interaction.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, delay = 0, lowpass = 1200) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.08); },
  step()   { noise(0.05, 0.04, 0, 500); },
  move()   { tone(330, 0.1, 'triangle', 0.06, 440); },
  sword()  { noise(0.14, 0.14, 0, 3200); tone(180, 0.12, 'square', 0.05, 70); },
  bow()    { tone(900, 0.16, 'sawtooth', 0.05, 240); noise(0.08, 0.06, 0.05, 2400); },
  ember()  { noise(0.3, 0.13, 0, 900); tone(140, 0.3, 'sawtooth', 0.06, 55); },
  heal()   { tone(523, 0.18, 'sine', 0.09); tone(784, 0.24, 'sine', 0.09, null, 0.1); },
  miss()   { noise(0.12, 0.07, 0, 4000); },
  crit()   { tone(1200, 0.2, 'square', 0.07, 300); noise(0.2, 0.16, 0, 2600); },
  death()  { tone(220, 0.45, 'triangle', 0.12, 55); },
  level()  { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.09, null, i * 0.09)); },
  hornPlayer() { tone(392, 0.22, 'triangle', 0.11); tone(587, 0.3, 'triangle', 0.11, null, 0.14); },
  hornEnemy()  { tone(311, 0.22, 'sawtooth', 0.07); tone(233, 0.34, 'sawtooth', 0.07, null, 0.14); },
  victory() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, null, i * 0.13)); },
  defeat()  { [392, 370, 349, 311].forEach((f, i) => tone(f, 0.34, 'triangle', 0.1, null, i * 0.16)); },
};
