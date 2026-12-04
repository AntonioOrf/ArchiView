import type { Angoli } from './bordi';
import type { Filtro } from '../filtri';

export type Modo = Exclude<Filtro, 'migliora'>;

export type PaginaScattata = { pagina: string; originale: string; angoli: Angoli | null; larghezza: number; altezza: number; filtro: Filtro | null; filtrata?: string };

export type DipLavora = {
  angoli(uri: string): Promise<Angoli | null>;
  libera(): void;
  raddrizza(uri: string, angoli: Angoli): Promise<{ uri: string; width: number; height: number }>;
  filtra(uri: string, filtro: Filtro): Promise<string>;
};

const intera = (uri: string, filtro: Filtro | null = null): PaginaScattata => ({ pagina: uri, originale: uri, angoli: null, larghezza: 0, altezza: 0, filtro });

async function conFiltro(d: Pick<DipLavora, 'filtra'>, p: PaginaScattata): Promise<PaginaScattata> {
  if (!p.filtro) return p;
  try { return { ...p, filtrata: await d.filtra(p.pagina, p.filtro) }; } catch (e) { console.warn('[scanner] filtro non applicato', e); return p; }
}

export async function lavoraFoto(d: DipLavora, uri: string, filtro: Filtro | null = null): Promise<PaginaScattata> {
  const angoli = await d.angoli(uri);
  if (!angoli) return conFiltro(d, intera(uri, filtro));
  d.libera();
  const r = await d.raddrizza(uri, angoli);
  return conFiltro(d, { pagina: r.uri, originale: uri, angoli, larghezza: r.width, altezza: r.height, filtro });
}

export function filiDi(p: PaginaScattata): string[] {
  return [...new Set([p.pagina, p.originale, ...(p.filtrata ? [p.filtrata] : [])])];
}

export async function ritagliaScattata(d: Pick<DipLavora, 'raddrizza' | 'filtra'>, cancella: (uri: string) => void, p: PaginaScattata, q: Angoli): Promise<PaginaScattata> {
  const r = await d.raddrizza(p.originale, q);
  const n = await conFiltro(d, { pagina: r.uri, originale: p.originale, angoli: q, larghezza: r.width, altezza: r.height, filtro: p.filtro });
  filiDi(p).filter(u => u !== p.originale).forEach(cancella);
  return n;
}

export function creaCoda(lavora: (uri: string, filtro: Filtro | null) => Promise<PaginaScattata>, cancella: (uri: string) => void, avanza?: () => void) {
  let catena: Promise<void> = Promise.resolve();
  let pendenti = 0;
  const esiti = new Map<string, PaginaScattata>();
  const scartati = new Set<string>();
  const butta = (p: PaginaScattata) => filiDi(p).forEach(cancella);
  return {
    esiti,
    get pendenti() { return pendenti; },
    aggiungi(uri: string, filtro: Filtro | null = null) {
      pendenti++;
      catena = catena.then(async () => {
        let p: PaginaScattata;
        try { p = await lavora(uri, filtro); } catch (e) { console.warn('[scanner] pagina non raddrizzata', e); p = intera(uri, filtro); }
        if (scartati.delete(uri)) butta(p);
        else esiti.set(uri, p);
        pendenti--;
        avanza?.();
      });
    },
    scarta(uri: string) {
      const p = esiti.get(uri);
      if (p) { esiti.delete(uri); butta(p); } else scartati.add(uri);
    },
    attendi: () => catena
  };
}
