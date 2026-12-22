import * as fsp from 'fs/promises';
import { riceviLotti, type EsitoArrivo, type OpzioniArrivo, type SorgenteLotti } from './arrivoLotti';
import { scriviAtomico } from '../scritturaAtomica';

export type NonRicevuto = { id: string; codice: string; cartelle: string[]; versione: string };
export type SorgenteConCartelle = SorgenteLotti & { cartelleDi(id: string): string[] };

const CODICI_DEFINITIVI = new Set([
  'id_non_valido', 'id_diverso', 'manifest_troppo_grande', 'manifest_non_json', 'manifest_non_valido', 'byte_diversi', 'sha256_diverso'
]);

function definitivo(f: EsitoArrivo['falliti'][number]): boolean {
  return CODICI_DEFINITIVI.has(f.codice) || f.dettaglio === 'manifest_troppo_grande' ||
    !!(f.dettaglio && f.dettaglio.errore === 'pagina_assente');
}

function codiceDi(f: EsitoArrivo['falliti'][number]): string {
  return Array.isArray(f.dettaglio) && f.dettaglio.some((e: any) => e && e.codice === 'versione_futura') ? 'versione_futura' : f.codice;
}

async function leggiNonRicevuti(file: string, versione: string): Promise<NonRicevuto[]> {
  try {
    const voci = JSON.parse(await fsp.readFile(file, 'utf8'));
    return Array.isArray(voci) ? voci.filter((v: any) => v && v.versione === versione && Array.isArray(v.cartelle)) : [];
  } catch (e: any) {
    if (!e || e.code !== 'ENOENT') console.warn('[scanner] elenco dei lotti non ricevuti illeggibile:', e && e.message);
    return [];
  }
}

async function riceviSenzaRifiutati(o: OpzioniArrivo & { sorgente: SorgenteConCartelle }, file: string, versione: string, riprova: boolean): Promise<EsitoArrivo> {
  const noti = riprova ? [] : await leggiNonRicevuti(file, versione);
  const saltati: NonRicevuto[] = [];
  const esito = await riceviLotti({
    ...o,
    sorgente: {
      ...o.sorgente,
      async elenca() {
        return (await o.sorgente.elenca()).filter(v => {
          const noto = noti.find(n => n.id === v.id && o.sorgente.cartelleDi(v.id).every(c => n.cartelle.includes(c)));
          if (noto) saltati.push(noto);
          return !noto;
        });
      }
    }
  });
  const nuovi = esito.falliti.filter(definitivo).map(f => ({ id: f.id, codice: codiceDi(f), cartelle: o.sorgente.cartelleDi(f.id), versione }));
  try {
    await scriviAtomico(file, JSON.stringify([...saltati, ...nuovi]));
  } catch (e: any) {
    console.warn('[scanner] elenco dei lotti non ricevuti non salvato:', e && e.message);
  }
  return esito;
}

async function scartaNonRicevuto(file: string, versione: string, id: unknown, cestina: (cartelle: string[]) => Promise<void>): Promise<void> {
  const voci = await leggiNonRicevuti(file, versione);
  const voce = voci.find(v => v.id === id);
  if (!voce) throw new Error('lotto_sconosciuto');
  await cestina(voce.cartelle);
  await scriviAtomico(file, JSON.stringify(voci.filter(v => v !== voce)));
}

export { leggiNonRicevuti, scartaNonRicevuto, riceviSenzaRifiutati };
