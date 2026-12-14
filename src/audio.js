// Tiny synthesized sound kit: no audio files, everything is oscillators and
// filtered noise shaped per event. Starts muted until the first gesture.
let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}
export function toggleMute() { muted = !muted; return muted; }
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, freq = 1200, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move: () => noise(0.12, 0.04, 500),
  swing: () => noise(0.16, 0.1, 1800),
  hit: () => { noise(0.14, 0.14, 700); tone(140, 0.16, 'square', 0.07, 70); },
  crit: () => { noise(0.2, 0.16, 2400); tone(880, 0.22, 'sawtooth', 0.06, 220); },
  miss: () => noise(0.18, 0.06, 2600),
  heal: () => { tone(523, 0.18, 'sine', 0.08); tone(784, 0.24, 'sine', 0.08, null, 0.09); },
  buff: () => tone(392, 0.2, 'triangle', 0.09, 587),
  fall: () => tone(220, 0.4, 'triangle', 0.1, 55),
  turn: () => tone(440, 0.1, 'triangle', 0.05),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.1, null, i * 0.13)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, null, i * 0.16)),
};

// A slow plucked loop under the battle; two detuned triangles on a pentatonic
// walk. Kept very quiet so the effects stay on top.
let musicTimer = null;
export function startMusic() {
  if (!ctx || musicTimer) return;
  const notes = [196, 220, 262, 294, 330, 392];
  let step = 0;
  musicTimer = setInterval(() => {
    if (muted) return;
    tone(notes[step % notes.length], 0.9, 'triangle', 0.028);
    if (step % 4 === 0) tone(notes[step % notes.length] / 2, 1.6, 'sine', 0.035);
    step++;
  }, 620);
}
