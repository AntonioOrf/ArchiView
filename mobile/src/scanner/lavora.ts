import type { Angoli } from './bordi';
import type { Filtro } from '../filtri';

export type Modo = Exclude<Filtro, 'migliora'>;

export type Scatto = { auto: boolean; ms: number };

export type PaginaScattata = { pagina: string; originale: string; angoli: Angoli | null; larghezza: number; altezza: number; filtro: Filtro | null; filtrata?: string; previsti: Angoli | null; luce: number | null; originaleL: number; originaleA: number; scatto?: Scatto };

export type MisureFoto = { angoli: Angoli | null; luce: number; larghezza: number; altezza: number };

export type DipLavora = {
  angoli(uri: string): Promise<MisureFoto>;
  libera(): void;
  raddrizza(uri: string, angoli: Angoli): Promise<{ uri: string; width: number; height: number }>;
  filtra(uri: string, filtro: Filtro): Promise<string>;
};

const intera = (uri: string, filtro: Filtro | null = null, m?: MisureFoto): PaginaScattata => ({ pagina: uri, originale: uri, angoli: null, larghezza: 0, altezza: 0, filtro, previsti: null, luce: m?.luce ?? null, originaleL: m?.larghezza ?? 0, originaleA: m?.altezza ?? 0 });

async function conFiltro(d: Pick<DipLavora, 'filtra'>, p: PaginaScattata): Promise<PaginaScattata> {
  if (!p.filtro) return p;
  try { return { ...p, filtrata: await d.filtra(p.pagina, p.filtro) }; } catch (e) { console.warn('[scanner] filtro non applicato', e); return p; }
}

export async function lavoraFoto(d: DipLavora, uri: string, filtro: Filtro | null = null): Promise<PaginaScattata> {
  const m = await d.angoli(uri);
  const angoli = m.angoli;
  if (!angoli) return conFiltro(d, intera(uri, filtro, m));
  d.libera();
  const r = await d.raddrizza(uri, angoli);
  return conFiltro(d, { pagina: r.uri, originale: uri, angoli, larghezza: r.width, altezza: r.height, filtro, previsti: angoli, luce: m.luce, originaleL: m.larghezza, originaleA: m.altezza });
}

export function filiDi(p: PaginaScattata): string[] {
  return [...new Set([p.pagina, p.originale, ...(p.filtrata ? [p.filtrata] : [])])];
}

export function conOriginale(p: PaginaScattata): { originale?: string; angoli?: Angoli; filtro?: Filtro | null } {
  if (p.originale === (p.filtrata ?? p.pagina)) return {};
  return { originale: p.originale, angoli: p.angoli ?? undefined, filtro: p.filtrata ? p.filtro : null };
}

export async function ritagliaScattata(d: Pick<DipLavora, 'raddrizza' | 'filtra'>, cancella: (uri: string) => void, p: PaginaScattata, q: Angoli): Promise<PaginaScattata> {
  const r = await d.raddrizza(p.originale, q);
  const { filtrata: _f, ...base } = p;
  const n = await conFiltro(d, { ...base, pagina: r.uri, angoli: q, larghezza: r.width, altezza: r.height });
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
