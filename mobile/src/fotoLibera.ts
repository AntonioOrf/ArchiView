import { aggiungiPagine, eliminaDocumento, nuovoDocumento, rimuoviPagina } from './documenti';
import type { Documento } from './elencoDocumenti';
import { aggiungiPagina, eliminaLotto, salvaBozza, type Bozza } from './lotti';

export type Raccolta<T> = {
  aggiungi: (uri: string) => Promise<void>;
  fine: (conserva: boolean) => Promise<T | null>;
};

function raccolta<T>(salva: (x: T | null, uri: string) => Promise<T | null>, scarta: (x: T) => void, chiudi: (x: T) => T): Raccolta<T> {
  let raccolto: T | null = null;
  let chiusa = false;
  let ultimo: Promise<void> = Promise.resolve();
  return {
    async aggiungi(uri) {
      if (chiusa) throw new Error('raccolta_chiusa');
      const questo = ultimo.then(async () => { raccolto = await salva(raccolto, uri); });
      ultimo = questo.catch(() => {});
      return questo;
    },
    async fine(conserva) {
      chiusa = true;
      await ultimo;
      if (!raccolto) return null;
      if (conserva) return chiudi(raccolto);
      scarta(raccolto);
      return null;
    }
  };
}

export const raccoltaLotto = (crea: () => Bozza): Raccolta<Bozza> => raccolta<Bozza>(
  async (b, uri) => {
    const lotto = b ?? crea();
    try {
      return await aggiungiPagina(lotto, uri, 'grezza', { sposta: true });
    } catch (e) {
      if (!b) eliminaLotto(lotto);
      throw e;
    }
  },
  eliminaLotto,
  b => salvaBozza({ ...b, stato: 'in_coda' })
);

export const raccoltaDocumento = (d: Documento | undefined, nome: () => string, cartella: string): Raccolta<Documento> => raccolta<Documento>(
  (x, uri) => {
    const dove = x ?? d;
    return dove ? aggiungiPagine(dove, [uri], true) : nuovoDocumento(nome(), cartella, [uri], true);
  },
  x => {
    if (d) x.pagine.slice(d.pagine.length).reduce((y, p) => rimuoviPagina(y, p.file), x);
    else eliminaDocumento(x);
  },
  x => x
);
