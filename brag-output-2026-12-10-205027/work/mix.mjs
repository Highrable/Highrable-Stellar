// Mixes Kokoro narration (vo/vo_N.wav, float32 mono 24k) over audio.wav (music, 16-bit stereo 44.1k), ducking the music.
import fs from 'node:fs';
const SR = 44100;
const music = fs.readFileSync(new URL('./audio.wav', import.meta.url));
const N = (music.length - 44) / 4;
const L = new Float32Array(N), R = new Float32Array(N);
for (let i = 0; i < N; i++) { L[i] = music.readInt16LE(44 + i * 4) / 32768; R[i] = music.readInt16LE(46 + i * 4) / 32768; }
// [file index, start time s] — each line starts just after its scene's cut
const CUES = [[0, 0.35], [1, 4.85], [2, 10.85], [3, 17.35], [4, 23.85], [5, 30.35], [6, 36.85], [7, 43.35], [8, 49.85], [9, 56.6]];
const V = new Float32Array(N), active = new Uint8Array(N);
for (const [k, t0] of CUES) {
  const b = fs.readFileSync(new URL(`./vo/vo_${k}.wav`, import.meta.url));
  const sr = b.readUInt32LE(24), n = (b.length - 44) / 4, x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = b.readFloatLE(44 + i * 4);
  let s = 0; while (s < n && Math.abs(x[s]) < 0.01) s++;          // trim leading silence
  let e = n - 1; while (e > s && Math.abs(x[e]) < 0.01) e--;      // and trailing
  const len = Math.floor((e - s) / sr * SR);
  for (let j = 0; j < len; j++) {
    const p = s + j * sr / SR, i0 = Math.floor(p), f = p - i0;
    const v = x[i0] * (1 - f) + (x[i0 + 1] ?? 0) * f;
    const k2 = Math.floor(t0 * SR) + j; if (k2 < N) { V[k2] += v; active[k2] = 1; }
  }
  console.log(`line ${k}: ${t0.toFixed(2)}s → ${(t0 + len / SR).toFixed(2)}s`);
}
// duck envelope: music to 0.4 under voice, 120ms attack, 300ms release
let g = 1; const att = 1 - Math.exp(-1 / (0.12 * SR)), rel = 1 - Math.exp(-1 / (0.3 * SR));
let hold = 0;
for (let i = 0; i < N; i++) {
  if (active[i]) hold = Math.floor(0.15 * SR); else if (hold > 0) hold--;
  const target = (active[i] || hold > 0) ? 0.4 : 1;
  g += (target - g) * (target < g ? att : rel);
  const v = V[i] * 1.6;
  L[i] = Math.tanh(L[i] * g + v); R[i] = Math.tanh(R[i] * g + v);
}
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4); }
fs.writeFileSync(new URL('./mix.wav', import.meta.url), buf);
console.log('wrote mix.wav');
