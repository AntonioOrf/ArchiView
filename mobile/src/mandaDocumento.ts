import { ocrAggiornato, type PaginaDoc } from './elencoDocumenti';
import type { Filtro } from './filtri';
import type { Parola } from './testo';

export type PaginaDaMandare = {
  uri: string;
  base?: string;
  filtro?: Filtro;
  testo?: string;
  corretto?: true;
  parole?: Parola[];
  etichetta?: string;
  nota?: string;
  doppia?: { lato: 'sx' | 'dx' };
};

export function paginaDaMandare(p: PaginaDoc, uscita: string, base: string, parole: Parola[] | null): PaginaDaMandare {
  const aggiornato = ocrAggiornato(p);
  const testo = p.ocr && (aggiornato || p.ocr.corretto) && p.ocr.testo.trim() ? p.ocr.testo : undefined;
  return {
    uri: uscita,
    ...(p.filtro ? { base, filtro: p.filtro } : {}),
    ...(testo !== undefined ? { testo } : {}),
    ...(testo !== undefined && p.ocr?.corretto ? { corretto: true as const } : {}),
    ...(aggiornato && parole?.length ? { parole } : {}),
    ...(p.etichetta ? { etichetta: p.etichetta } : {}),
    ...(p.nota ? { nota: p.nota } : {}),
    ...(p.doppia ? { doppia: p.doppia } : {})
  };
}
