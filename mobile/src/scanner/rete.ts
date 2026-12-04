import type { Angoli } from './bordi';

export function ordina(q: Angoli): Angoli {
  'worklet';
  const cx = (q[0] + q[2] + q[4] + q[6]) / 4, cy = (q[1] + q[3] + q[5] + q[7]) / 4;
  const idx = [0, 1, 2, 3].sort((a, b) => Math.atan2(q[2 * a + 1] - cy, q[2 * a] - cx) - Math.atan2(q[2 * b + 1] - cy, q[2 * b] - cx));
  let inizio = 0;
  for (let k = 1; k < 4; k++) if (q[2 * idx[k]] + q[2 * idx[k] + 1] < q[2 * idx[inizio]] + q[2 * idx[inizio] + 1]) inizio = k;
  const r: number[] = [];
  for (let k = 0; k < 4; k++) {
    const i = idx[(inizio + k) % 4];
    r.push(q[2 * i], q[2 * i + 1]);
  }
  return r;
}

export function leggiUscita(coords: Float32Array, logit: number): { angoli: Angoli; p: number } {
  'worklet';
  return { angoli: ordina(Array.from(coords)), p: 1 / (1 + Math.exp(-logit)) };
}

export function media(prec: Angoli | null, nuovo: Angoli): Angoli {
  'worklet';
  if (!prec) return nuovo;
  let m = 0;
  for (let i = 0; i < 8; i++) m = Math.max(m, Math.abs(prec[i] - nuovo[i]));
  if (m > 0.1) return nuovo;
  const a = Math.min(1, Math.max(0.15, m / 0.04));
  return nuovo.map((v, i) => a * v + (1 - a) * prec[i]);
}

export function versoBuffer(x: number, y: number, orientamento: string): { x: number; y: number } {
  'worklet';
  if (orientamento === 'right') return { x: y, y: 1 - x };
  if (orientamento === 'down') return { x: 1 - x, y: 1 - y };
  if (orientamento === 'left') return { x: 1 - y, y: x };
  return { x, y };
}
