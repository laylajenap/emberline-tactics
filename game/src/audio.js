// Tiny WebAudio synth — no audio files, everything is oscillators.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch { /* audio is decoration; never break the game for it */ }
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => tone(330, 0.12, 'sine', 0.04, 440),
  hit: () => { tone(180, 0.16, 'square', 0.06, 70); tone(90, 0.2, 'sine', 0.09, 45); },
  crit: () => { tone(880, 0.1, 'square', 0.05, 1320); tone(160, 0.22, 'square', 0.07, 60, 0.05); },
  miss: () => tone(520, 0.14, 'sine', 0.04, 300),
  heal: () => { tone(523, 0.14, 'sine', 0.05); tone(784, 0.18, 'sine', 0.05, null, 0.1); },
  nova: () => { tone(120, 0.4, 'sawtooth', 0.08, 40); tone(60, 0.45, 'sine', 0.1, 30); },
  death: () => tone(300, 0.35, 'triangle', 0.07, 60),
  turn: () => { tone(440, 0.1, 'triangle', 0.05); tone(587, 0.14, 'triangle', 0.05, null, 0.09); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.07, null, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.26, 'triangle', 0.07, null, i * 0.16)),
};
