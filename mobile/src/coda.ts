import { File, Paths } from 'expo-file-system';
import { NetworkStateType, type NetworkState } from 'expo-network';
import { elencaArchivi, inviaLotto, lottiSuDrive, scaricaConfig, type Avanzamento } from './drive';
import { arrivati, daControllare, NESSUN_INVIO, recenti, registra, type Invii } from './invii';
import { ScannerLotto, type ConfigScanner } from './contratto';
import { elencaLotti, fileDellaPagina, manifest, segnaInviato, type Bozza } from './lotti';
import { DOPO_INVIO_PREDEFINITO, type DopoInvio } from './pagine';
import { leggiJson, scriviJson } from './fileJson';
import { recordDelLotto } from './statistiche';
import { accoda } from './statisticheInvio';
import type { Lingua } from './lingua';
import type { Tema } from './theme';
import type { Modo } from './scanner/lavora';

export type Impostazioni = { dopoInvio: DopoInvio; archivio?: { nome: string; nuovo: boolean }; aperte?: Record<string, string[]>; account?: string; documenti?: boolean; copiaDocumenti?: boolean; viste?: Record<string, string[]>; lingua?: Lingua; tema?: Tema; modoScatto?: Modo; aiutaScanner?: boolean; idAnonimo?: string; via?: 'drive' | 'wifi' };

const IMPOSTAZIONI_PREDEFINITE: Impostazioni = { dopoInvio: DOPO_INVIO_PREDEFINITO };

function fileImpostazioni(): File {
  return new File(Paths.document, 'impostazioni.json');
}

export function leggiImpostazioni(): Impostazioni {
  try {
    const salvate = leggiJson(fileImpostazioni());
    if (!salvate) return IMPOSTAZIONI_PREDEFINITE;
    const i: Impostazioni = { ...IMPOSTAZIONI_PREDEFINITE, ...(salvate as Partial<Impostazioni>) };
    if (i.archivio) i.archivio = { ...i.archivio, nome: ScannerLotto.nomeArchivio(i.archivio.nome) };
    return i;
  } catch (e) {
    console.warn('[coda] impostazioni illeggibili, uso le predefinite', e);
    return IMPOSTAZIONI_PREDEFINITE;
  }
}

export function salvaImpostazioni(i: Impostazioni): void {
  scriviJson(fileImpostazioni(), i);
}

const fileBenvenuto = () => new File(Paths.document, 'benvenuto.json');

export function benvenutoFatto(): boolean {
  try { return fileBenvenuto().exists; } catch (e) { console.warn('[coda] benvenuto illeggibile', e); return true; }
}

export function segnaBenvenuto(): void {
  scriviJson(fileBenvenuto(), { data: new Date().toISOString() });
}

function fileElenco(): File {
  return new File(Paths.document, 'schede.json');
}

export function elencoLocale(archivio?: string): ConfigScanner | null {
  try {
    const f = fileElenco();
    if (!archivio || !f.exists) return null;
    const esito = ScannerLotto.validaConfig(JSON.parse(f.textSync()));
    return esito.ok && ScannerLotto.nomeArchivio(esito.config.archivio) === ScannerLotto.nomeArchivio(archivio) ? esito.config : null;
  } catch (e) {
    console.warn('[coda] elenco schede locale illeggibile', e);
    return null;
  }
}

export async function aggiornaElenco(archivio: string, conDatabase = true): Promise<ConfigScanner | null> {
  const config = await scaricaConfig(archivio, conDatabase);
  const locale = elencoLocale(archivio);
  if (!config || (locale && Date.parse(locale.aggiornatoIl) > Date.parse(config.aggiornatoIl))) return locale;
  if (leggiImpostazioni().archivio?.nome === ScannerLotto.nomeArchivio(archivio)) fileElenco().write(JSON.stringify(config));
  return config;
}

function fileArchivi(): File {
  return new File(Paths.document, 'archivi.json');
}

export function archiviLocali(): string[] {
  try {
    const f = fileArchivi();
    const nomi = f.exists ? JSON.parse(f.textSync()) : [];
    return Array.isArray(nomi) ? nomi.filter(n => typeof n === 'string') : [];
  } catch (e) {
    console.warn('[coda] elenco archivi locale illeggibile', e);
    return [];
  }
}

export async function aggiornaArchivi(): Promise<string[]> {
  const nomi = await elencaArchivi();
  fileArchivi().write(JSON.stringify(nomi));
  return nomi;
}

export type SchedaNuova = { archivio: string; id: string; segnatura: string; nota?: string; cartella?: string; partita?: true };

function fileSchedeNuove(): File {
  return new File(Paths.document, 'schede-nuove.json');
}

export function schedeNuove(): SchedaNuova[] {
  try {
    const v = leggiJson(fileSchedeNuove());
    return Array.isArray(v) ? v : [];
  } catch (e) {
    console.warn('[coda] schede nuove illeggibili', e);
    return [];
  }
}

export function salvaSchedeNuove(s: SchedaNuova[]): void {
  scriviJson(fileSchedeNuove(), s);
}

function segnaPartita(id: string): void {
  try {
    const tutte = schedeNuove();
    if (tutte.some(s => s.id === id && !s.partita)) salvaSchedeNuove(tutte.map(s => (s.id === id ? { ...s, partita: true as const } : s)));
  } catch (e) {
    console.warn('[coda] scheda nuova non segnata come partita', id, e);
  }
}

const fileInvii = () => new File(Paths.document, 'invii.json');

export function leggiInvii(): Invii {
  try {
    const v = leggiJson(fileInvii()) as Invii | null;
    return v && Array.isArray(v.lotti) ? recenti({ lotti: v.lotti, archivi: Array.isArray(v.archivi) ? v.archivi : [] }, new Date()) : NESSUN_INVIO;
  } catch (e) {
    console.warn('[coda] invii illeggibili', e);
    return NESSUN_INVIO;
  }
}

function tracciaInvio(b: Bozza, account: string | undefined, arrivato: boolean, parcheggiato: boolean): void {
  try {
    const { id, archivio, destinazione, titolo, nota } = b;
    scriviJson(fileInvii(), registra(leggiInvii(), { id, archivio, account, destinazione, titolo, nota, pagine: b.pagine.length, ...(parcheggiato ? { parcheggiato: true as const } : {}) }, new Date(), arrivato));
  } catch (e) {
    console.warn('[coda] invio non tracciato', b.id, e);
  }
}

export async function controllaArrivi(account: string): Promise<Invii> {
  const s = leggiInvii();
  if (!daControllare(s, account)) return s;
  const dopo = arrivati(s, await lottiSuDrive(), account, new Date());
  scriviJson(fileInvii(), dopo);
  return dopo;
}

export function reteAdatta(rete: NetworkState, soloWifi: boolean): boolean {
  if (!rete.isConnected || rete.isInternetReachable === false) return false;
  if (!soloWifi) return true;
  return rete.type === NetworkStateType.WIFI || rete.type === NetworkStateType.ETHERNET;
}

export type EventoCoda =
  | { tipo: 'lotto'; id: string; avanzamento: Avanzamento }
  | { tipo: 'inviato'; id: string }
  | { tipo: 'errore'; id: string; messaggio: string };

let inCorso = false;
let corrente: string | null = null;

export const lottoInInvio = () => corrente;

export async function svuotaCoda(dispositivo: string, evento: (e: EventoCoda) => void, invia: (...x: Parameters<typeof inviaLotto>) => Promise<void | { parcheggiato?: boolean }> = inviaLotto): Promise<boolean> {
  if (inCorso) return false;
  inCorso = true;
  try {
    const tentati = new Set<string>();
    for (;;) {
      const b = elencaLotti().find(l => l.stato === 'in_coda' && !tentati.has(l.id));
      if (!b) break;
      tentati.add(b.id);
      corrente = b.id;
      try {
        const esito = await invia(manifest(b, dispositivo), nome => fileDellaPagina(b, nome), a => evento({ tipo: 'lotto', id: b.id, avanzamento: a }));
        const imp = leggiImpostazioni();
        segnaInviato(b, imp.dopoInvio);
        tracciaInvio(b, imp.account, invia !== inviaLotto, !!esito?.parcheggiato);
        if (imp.aiutaScanner && imp.idAnonimo) {
          try { accoda(recordDelLotto(b)); } catch (e) { console.warn('[coda] statistiche non accodate', b.id, e); }
        }
        if (b.destinazione.tipo === 'nuova' && b.destinazione.schedaId) segnaPartita(b.destinazione.schedaId);
        evento({ tipo: 'inviato', id: b.id });
      } catch (e: any) {
        console.error('[coda] invio fallito', b.id, e);
        evento({ tipo: 'errore', id: b.id, messaggio: e?.message || String(e) });
        if (/network|rete|fetch|wifi_401/i.test(String(e?.message))) break;
      } finally {
        corrente = null;
      }
    }
    return true;
  } finally {
    inCorso = false;
  }
}
