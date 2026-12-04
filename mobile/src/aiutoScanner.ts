import type { Impostazioni } from './coda';

export function nuovoIdAnonimo(): string {
  const gruppo = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${gruppo()}-${gruppo()}-${gruppo()}`;
}

export function conAiuto(imp: Impostazioni, v: boolean): Impostazioni {
  return { ...imp, aiutaScanner: v, idAnonimo: imp.idAnonimo ?? (v ? nuovoIdAnonimo() : undefined) };
}
