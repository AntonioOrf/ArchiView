import { useColorScheme } from 'react-native';
import { useSyncExternalStore } from 'react';
import { colori, type Colori } from './colori';

export type { Colori };

export type Tema = 'chiaro' | 'scuro' | 'bluScuro' | 'automatico';

let tema: Tema = 'chiaro';
const ascoltatori = new Set<() => void>();

export function setTema(t: Tema | undefined): void {
  const nuovo = t || 'chiaro';
  if (nuovo === tema) return;
  tema = nuovo;
  ascoltatori.forEach(a => a());
}

const iscrivi = (a: () => void) => { ascoltatori.add(a); return () => { ascoltatori.delete(a); }; };
const leggi = () => tema;

function risolvi(t: Tema, sistemaScuro: boolean): keyof typeof colori {
  return t === 'automatico' ? (sistemaScuro ? 'scuro' : 'chiaro') : t;
}

export function useColori(): Colori {
  const t = useSyncExternalStore(iscrivi, leggi);
  return colori[risolvi(t, useColorScheme() === 'dark')];
}

export function useScuro(): boolean {
  const t = useSyncExternalStore(iscrivi, leggi);
  return risolvi(t, useColorScheme() === 'dark') !== 'chiaro';
}

export const spazio = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const raggio = { sm: 8, md: 12, lg: 16, tondo: 9999 } as const;

export const TOCCO = 48;

export { tipo } from './tipo';
