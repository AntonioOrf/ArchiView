import { INTERI, type Angoli } from './scanner/bordi';
import type { Bozza, StatPagina } from './lotti';
import type { PaginaScattata } from './scanner/lavora';

export type PaginaStat = {
  previsti: Angoli | null;
  corretti: Angoli;
  proporzioni: number;
  luce: number;
  margine: number;
  doppia: boolean;
  auto: boolean | null;
  autoMs: number | null;
  sfocata: boolean;
  rifatta: boolean;
};

const limita = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const arrotonda = (n: number) => Math.round(n * 10000) / 10000;
const angoliValidi = (q: unknown): q is Angoli => Array.isArray(q) && q.length === 8 && q.every(n => typeof n === 'number' && Number.isFinite(n));
const punti = (q: Angoli) => q.map(n => arrotonda(limita(n, 0, 1)));

export function statDa(p: PaginaScattata, rifatta = false): StatPagina {
  return { previsti: p.previsti, luce: p.luce, l: p.originaleL, a: p.originaleA, auto: p.scatto?.auto ?? null, ms: p.scatto?.ms ?? null, ...(rifatta ? { rifatta: true } : {}) };
}

export function recordDelLotto(b: Bozza): PaginaStat[] {
  const out: PaginaStat[] = [];
  for (const pg of b.pagine) {
    const s = b.stat?.[pg.file];
    if (!s || typeof s.luce !== 'number' || !Number.isFinite(s.luce)) continue;
    const scelti = b.angoli?.[pg.file] ?? s.previsti;
    const q = angoliValidi(scelti) ? scelti : INTERI;
    const w = s.l > 0 ? s.l : 1;
    const h = s.a > 0 ? s.a : 1;
    const d = (i: number, j: number) => Math.hypot((q[2 * i] - q[2 * j]) * w, (q[2 * i + 1] - q[2 * j + 1]) * h);
    const orizzontale = (d(0, 1) + d(3, 2)) / 2;
    const verticale = (d(0, 3) + d(1, 2)) / 2;
    const proporzioni = limita(verticale / orizzontale || 0.01, 0.01, 10);
    let margine = 1;
    for (let i = 0; i < 4; i++) margine = Math.min(margine, q[2 * i], 1 - q[2 * i], q[2 * i + 1], 1 - q[2 * i + 1]);
    out.push({
      previsti: angoliValidi(s.previsti) ? punti(s.previsti) : null,
      corretti: punti(q),
      proporzioni: arrotonda(proporzioni),
      luce: arrotonda(limita(s.luce, 0, 1)),
      margine: arrotonda(limita(margine, 0, 1)),
      doppia: !!pg.doppia,
      auto: typeof s.auto === 'boolean' ? s.auto : null,
      autoMs: typeof s.ms === 'number' && Number.isFinite(s.ms) ? limita(Math.round(s.ms), 0, 600000) : null,
      sfocata: !!b.sfocate?.includes(pg.file),
      rifatta: !!s.rifatta
    });
  }
  return out;
}

export function etichetta(s: string): string {
  return s.replace(/[^\w .,()+\-]/g, '_').slice(0, 64) || '?';
}
