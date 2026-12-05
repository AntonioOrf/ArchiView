import { nomeSeguito } from './elencoDocumenti';

type Voce = { stato?: 'invio' | 'inviata' };

export function paginePerSeparare<T extends Voce>(voci: T[], i: number): T[] | null {
  const x = voci[i];
  if (!x || x.stato) return null;
  if (!voci.slice(0, i).some(v => !v.stato)) return null;
  const dopo = voci.slice(i);
  if (dopo.some(v => v.stato === 'invio')) return null;
  return dopo.filter(v => !v.stato);
}

export const titoloSeguito = (titolo?: string): string | undefined => (titolo?.trim() ? nomeSeguito(titolo) : undefined);
