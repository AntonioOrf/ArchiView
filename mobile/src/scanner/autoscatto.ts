import type { Angoli } from './bordi';

export const P_PAGINA = 0.5;
export const FERMO = 0.015;
export const ATTESA_MS = 700;
export const RIARMO = 0.05;
export const RIARMO_MS = 250;

export type Autoscatto = { rif: Angoli | null; da: number; scattato: Angoli | null; cambiato: number };

export const INIZIO: Autoscatto = { rif: null, da: 0, scattato: null, cambiato: 0 };

export function scarto(a: Angoli, b: Angoli): number {
  'worklet';
  let m = 0;
  for (let i = 0; i < 8; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
  return m;
}

export function dopoScatto(angoli: Angoli | null): Autoscatto {
  'worklet';
  return { rif: null, da: 0, scattato: angoli, cambiato: 0 };
}

export function passo(s: Autoscatto, angoli: Angoli | null, p: number, t: number): { stato: Autoscatto; scatta: boolean; avanzamento: number } {
  'worklet';
  const pagina = angoli !== null && p >= P_PAGINA;
  if (s.scattato) {
    const diversa = !pagina || scarto(s.scattato, angoli as Angoli) > RIARMO;
    if (!diversa) return { stato: { rif: null, da: 0, scattato: s.scattato, cambiato: 0 }, scatta: false, avanzamento: 0 };
    const da = s.cambiato > 0 ? s.cambiato : t;
    if (t - da < RIARMO_MS) return { stato: { rif: null, da: 0, scattato: s.scattato, cambiato: da }, scatta: false, avanzamento: 0 };
  }
  if (!pagina) return { stato: INIZIO, scatta: false, avanzamento: 0 };
  const q = angoli as Angoli;
  if (!s.rif || scarto(s.rif, q) > FERMO) return { stato: { rif: q, da: t, scattato: null, cambiato: 0 }, scatta: false, avanzamento: 0 };
  const avanzamento = Math.min(1, (t - s.da) / ATTESA_MS);
  if (avanzamento < 1) return { stato: { rif: s.rif, da: s.da, scattato: null, cambiato: 0 }, scatta: false, avanzamento };
  return { stato: dopoScatto(q), scatta: true, avanzamento: 1 };
}
