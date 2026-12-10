// Synthesizes music + SFX on one 120 BPM grid (A minor). Writes work/audio.wav
import fs from 'node:fs';
const SR = 44100, DUR = 21, N = SR * DUR;
const L = new Float32Array(N), R = new Float32Array(N);
const BEAT = 0.5, BAR = 2;
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;

function add(t0, len, fn, gain = 1, pan = 0) {
  const s0 = Math.floor(t0 * SR), n = Math.floor(len * SR);
  const gl = gain * Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2, gr = gain * Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2;
  for (let i = 0; i < n; i++) { const k = s0 + i; if (k < 0 || k >= N) continue; const v = fn(i / SR); L[k] += v * gl; R[k] += v * gr; }
}
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));

// chords per bar: Am F C G (midi)
const CH = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const ROOT = [45, 41, 36, 43];
const chordAt = t => Math.floor(t / BAR) % 4;
const END = 17.5; // outro hit

// --- kick
function kick(t0, g = 1) { add(t0, 0.45, t => { const f = 45 + 75 * Math.exp(-t * 28); return Math.sin(2 * Math.PI * (45 * t + 75 * (1 - Math.exp(-t * 28)) / 28)) * env(t, 0.002, 0.16) * 0.9 + (t < 0.004 ? rnd() * 0.15 : 0); }, g); }
// --- hat: filtered noise
function hat(t0, g = 0.06, pan = 0.25) { let lp = 0, prev = 0; add(t0, 0.08, t => { const x = rnd(); const hp = x - prev; prev = x; lp += (hp - lp) * 0.6; return lp * env(t, 0.001, 0.018); }, g, pan); }
// --- bass
function bass(t0, m, len, g = 0.32) { const f = hz(m); add(t0, len, t => { const p = 2 * Math.PI * f * t; return (Math.sin(p) + 0.25 * Math.sin(2 * p) + 0.08 * Math.sin(3 * p)) * Math.min(1, t / 0.01) * Math.exp(-t * 2.2) * Math.min(1, (len - t) / 0.03); }, g); }
// --- pluck (soft, harmonic decay)
function pluck(t0, m, g = 0.12, pan = 0, dec = 0.35) { const f = hz(m); add(t0, dec * 4, t => { const p = 2 * Math.PI * f * t; return (Math.sin(p) + 0.4 * Math.sin(2 * p) * Math.exp(-t * 8) + 0.2 * Math.sin(3 * p) * Math.exp(-t * 14)) * env(t, 0.003, dec); }, g, pan); }
// --- pad
function pad(t0, notes, len, g = 0.05) { add(t0, len, t => { let v = 0; for (const m of notes) { const f = hz(m); for (const dt of [-0.12, 0.12]) { const ff = f * Math.pow(2, dt / 12); v += Math.sin(2 * Math.PI * ff * t) * 0.6 + Math.sin(4 * Math.PI * ff * t) * 0.15; } } return v * Math.min(1, t / 0.4) * Math.min(1, (len - t) / 0.4); }, g); }

// ===== MUSIC =====
// hook: half-time kick, pad, bass on beats
for (let b = 0; b * BEAT < END; b++) {
  const t = b * BEAT;
  if (t < 3) { if (b % 2 === 0) kick(t, 0.8); }
  else kick(t, b % 2 === 0 ? 0.9 : 0.7);
  if (t >= 3) hat(t + 0.25, 0.05, b % 2 ? 0.3 : -0.3);
}
for (let bar = 0; bar * BAR < END; bar++) {
  const t = bar * BAR, c = bar % 4, len = Math.min(BAR, END - t);
  pad(t, CH[c].map(m => m + 12), len + 0.05, 0.022);
  for (let b = 0; b < 4 && t + b * BEAT < END; b++) bass(t + b * BEAT, ROOT[c], 0.45, b === 0 ? 0.3 : 0.22);
  // arp on 8ths from 3s on
  if (t >= 2) for (let e = 0; e < 8; e++) { const te = t + e * 0.25; if (te < 3 || te >= END) continue; const n = CH[c][[0, 1, 2, 1, 0, 2, 1, 2][e]] + 24; pluck(te, n, e % 2 ? 0.035 : 0.05, e % 2 ? 0.35 : -0.35, 0.18); }
}
// outro: final Am(add9) hit and ring out
kick(END, 1.0);
pad(END, [57, 60, 64, 71, 69 + 12], DUR - END, 0.03);
bass(END, 33, 3.4, 0.38);
for (const [i, m] of [69, 72, 76, 81].entries()) pluck(END + i * 0.125, m + 12, 0.07, i % 2 ? 0.3 : -0.3, 0.7);
pluck(19.5, 81, 0.04, 0, 0.9);

// ===== SFX (tuned to A minor, sitting under the mix) =====
// hook ticks on each line
[[0, 81], [0.5, 84], [1.0, 88]].forEach(([t, m]) => pluck(t, m, 0.09, 0, 0.12));
// cut whooshes (end on the cut)
function whoosh(tEnd, len = 0.5, g = 0.05) { let lp = 0; add(tEnd - len, len + 0.1, t => { const p = Math.min(1, t / len); lp += (rnd() - lp) * (0.02 + 0.25 * p); return lp * p * p * (t > len ? Math.exp(-(t - len) * 40) : 1); }, g); }
[3, 8, 13].forEach(t => whoosh(t));
// click on Fund button + lock thump when funded
pluck(5.0, 93, 0.05, 0.2, 0.03);
add(5.25, 0.5, t => Math.sin(2 * Math.PI * (55 * t + 40 * (1 - Math.exp(-t * 30)) / 30)) * env(t, 0.002, 0.12), 0.45);
pluck(5.25, 76, 0.07, 0.2, 0.25); pluck(5.25, 81, 0.06, 0.2, 0.3);
// toggle tick, payout chime
pluck(9.0, 88, 0.05, 0.25, 0.05);
pluck(11.0, 88, 0.1, 0.2, 0.5); pluck(11.25, 93, 0.1, 0.2, 0.7);
// reaction pops, follow, message
function pop(t0, m, g = 0.08) { add(t0, 0.12, t => Math.sin(2 * Math.PI * hz(m) * t * (1 + 0.6 * Math.exp(-t * 60))) * env(t, 0.001, 0.03), g, 0.25); }
pop(14.0, 81); pop(14.25, 84); pop(14.5, 88); pop(15.0, 76, 0.07); pop(15.5, 81, 0.08);
// swell into outro
{ let lp = 0; add(16.0, 1.5, t => { const p = t / 1.5; lp += (rnd() - lp) * (0.01 + 0.2 * p); return (lp * 0.6 + Math.sin(2 * Math.PI * (hz(57) * t + 300 * p * t)) * 0.08) * p * p; }, 0.08); }
whoosh(17.5, 0.6, 0.04);

// ===== master: fade tail, soft clip =====
for (let i = 0; i < N; i++) {
  const t = i / SR, f = t > 20 ? Math.max(0, (21 - t)) : 1, fi = Math.min(1, t / 0.005);
  L[i] = Math.tanh(L[i] * 1.1 * f * fi); R[i] = Math.tanh(R[i] * 1.1 * f * fi);
}
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4); }
fs.writeFileSync(new URL('./audio.wav', import.meta.url), buf);
let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
console.log('wrote audio.wav, peak', pk.toFixed(3));
