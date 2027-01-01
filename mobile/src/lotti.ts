import { Directory, File, Paths } from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import { ImageManipulator } from 'expo-image-manipulator';
import { prossimaEtichetta } from './etichette';
import Nativo from '../modules/nativo';
import { dividiImmagine, filtrata, raddrizzata, ruotata, sfocata } from './immagini';
import type { Filtro } from './filtri';
import { inviatiScaduti, type DopoInvio } from './pagine';
import type { Angoli } from './scanner/bordi';
import { ScannerLotto, type Destinazione, type Lotto, type Modalita, type Pagina } from './contratto';
import { leggiJson, rimpiazzaFile, scriviJson } from './fileJson';
import { t } from './lingua';
import { recognizeText } from '@infinitered/react-native-mlkit-text-recognition';
import { daRisultato, type Parola } from './testo';
import { ocrLottoAggiornato, paginaManifest, type OcrLotto } from './paginaManifest';

const ALFABETO = '0123456789abcdefghijklmnopqrstuvwxyz';

export type StatoLotto = 'aperto' | 'in_coda' | 'inviato';

export type StatPagina = { previsti: Angoli | null; luce: number | null; l: number; a: number; auto: boolean | null; ms: number | null; rifatta?: boolean };

export type Bozza = {
  id: string;
  creatoIl: string;
  stato: StatoLotto;
  inviatoIl?: string;
  archivio?: string;
  archivioNuovo?: boolean;
  titolo?: string;
  nota?: string;
  destinazione: Destinazione;
  pagine: Pagina[];
  sfocate?: string[];
  modificate?: string[];
  angoli?: Record<string, Angoli>;
  filtri?: Record<string, Filtro>;
  ocr?: Record<string, OcrLotto>;
  stat?: Record<string, StatPagina>;
};

const nomeParole = (file: string) => file.replace(/\.[a-z]+$/i, '.ocr.json');

function fileParole(b: Bozza, file: string): File {
  if (!ScannerLotto.nomeFileValido(file)) throw new Error('file_non_valido');
  return new File(cartellaLotto(b.id), nomeParole(file));
}

const nonVuoto = (chiave: string, m: object) => (Object.keys(m).length ? { [chiave]: m } : {});

function conStat(b: Bozza, file: string, s: StatPagina | null | undefined): Bozza {
  const { [file]: _v, ...resto } = b.stat ?? {};
  const stat = s ? { ...resto, [file]: s } : resto;
  const { stat: _s, ...senza } = b;
  return Object.keys(stat).length ? { ...senza, stat } : senza;
}

const fileOriginale = (b: Bozza, file: string) => new File(cartellaLotto(b.id), `originale-${file}`);

export function originaleDi(b: Bozza, file: string): { uri: string; angoli?: Angoli } | null {
  if (!ScannerLotto.nomeFileValido(file)) return null;
  const f = fileOriginale(b, file);
  return f.exists ? { uri: f.uri, angoli: b.angoli?.[file] } : null;
}

function senzaOriginale(b: Bozza, file: string, tieniOcr = false): Bozza {
  const f = fileOriginale(b, file);
  if (f.exists) f.delete();
  const p = fileParole(b, file);
  if (!tieniOcr && p.exists) p.delete();
  if (!b.angoli?.[file] && !b.filtri?.[file] && (tieniOcr || !b.ocr?.[file])) return b;
  const { [file]: _a, ...angoli } = b.angoli ?? {};
  const { [file]: _f, ...filtri } = b.filtri ?? {};
  const { [file]: _o, ...ocr } = b.ocr ?? {};
  const { angoli: _va, filtri: _vf, ocr: _vo, ...senza } = b;
  return { ...senza, ...nonVuoto('angoli', angoli), ...nonVuoto('filtri', filtri), ...nonVuoto('ocr', tieniOcr ? { ...b.ocr } : ocr) };
}

function radice(): Directory {
  const d = new Directory(Paths.document, 'lotti');
  d.create({ intermediates: true, idempotent: true });
  return d;
}

export function cartellaLotto(id: string): Directory {
  if (!ScannerLotto.idValido(id)) throw new Error('id_non_valido');
  return new Directory(radice(), id);
}

function isoLocale(d: Date): string {
  const due = (n: number) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const segno = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}T${due(d.getHours())}:${due(d.getMinutes())}:${due(d.getSeconds())}` +
    `${segno}${due(Math.floor(a / 60))}:${due(a % 60)}`;
}

function suffissoCasuale(): string {
  return Array.from(Crypto.getRandomBytes(4), b => ALFABETO[b % ALFABETO.length]).join('');
}

export function salvaBozza(b: Bozza): Bozza {
  scriviJson(new File(cartellaLotto(b.id), 'bozza.json'), b, 2);
  return b;
}

export function nuovoLotto(destinazione: Destinazione = { tipo: 'nessuna' }, extra?: Pick<Bozza, 'archivio' | 'archivioNuovo' | 'titolo' | 'nota'>): Bozza {
  const ora = new Date();
  const b: Bozza = { id: ScannerLotto.nuovoId(ora, suffissoCasuale()), creatoIl: isoLocale(ora), stato: 'aperto', ...extra, destinazione, pagine: [] };
  cartellaLotto(b.id).create({ intermediates: true });
  return salvaBozza(b);
}

/** ponytail: se l'app muore fra la rinomina e la scrittura, il lotto finisce fra quelli da
 * recuperare: le foto restano, titolo, destinazione ed etichette no.
 */
export function rinominaLotto(b: Bozza): Bozza {
  const id = ScannerLotto.nuovoId(new Date(), suffissoCasuale());
  const cartella = cartellaLotto(b.id);
  cartella.rename(id);
  try {
    return salvaBozza({ ...b, id });
  } catch (e) {
    cartella.rename(b.id);
    throw e;
  }
}

export function chiudiAperti(): void {
  for (const b of elencaLotti()) {
    if (b.stato !== 'aperto') continue;
    if (b.pagine.length) salvaBozza({ ...b, stato: 'in_coda' });
    else eliminaLotto(b);
  }
}

export function leggiLotti(): { lotti: Bozza[]; rotti: string[] } {
  const out: Bozza[] = [];
  const rotti: string[] = [];
  for (const voce of radice().list()) {
    if (!(voce instanceof Directory) || !ScannerLotto.idValido(voce.name)) continue;
    try {
      const b = leggiJson(new File(voce, 'bozza.json')) as Bozza;
      if (!b || b.id !== voce.name || !Array.isArray(b.pagine)) throw new Error('bozza_incoerente');
      out.push({ ...b, stato: b.stato || 'aperto' });
    } catch (e) {
      console.warn('[lotti] bozza illeggibile', voce.name, e);
      rotti.push(voce.name);
    }
  }
  return { lotti: out.sort((a, b) => a.id.localeCompare(b.id)), rotti };
}

export const elencaLotti = () => leggiLotti().lotti;

export async function recuperaLotto(id: string, archivio?: string): Promise<Bozza | null> {
  const d = cartellaLotto(id);
  const foto = d.list()
    .filter((f): f is File => f instanceof File && /^p\d{4}\.(jpe?g|png)$/.test(f.name) && ScannerLotto.nomeFileValido(f.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!foto.length) { d.delete(); return null; }
  const pagine: Pagina[] = [];
  for (const f of foto) pagine.push({ file: f.name, ...(await impronta(f)), modalita: 'documento' });
  return salvaBozza({
    id, creatoIl: isoLocale(new Date()), stato: 'in_coda', titolo: t('Scansioni recuperate'),
    ...(archivio ? { archivio } : {}), destinazione: { tipo: 'nessuna' }, pagine
  });
}

const impronta = (f: File) => Nativo.impronta(f.uri);

function prossimoNome(b: Bozza): string {
  const max = b.pagine.reduce((m, p) => Math.max(m, Number(p.file.slice(1, 5))), 0);
  return ScannerLotto.nomePagina(max + 1);
}

export async function aggiungiPagina(b: Bozza, uriSorgente: string, modalita: Modalita, extra?: { larghezza?: number; altezza?: number; etichetta?: string; nota?: string; doppia?: Pagina['doppia']; sposta?: boolean; originale?: string; angoli?: Angoli; filtro?: Filtro | null; stat?: StatPagina }): Promise<Bozza> {
  const nome = prossimoNome(b);
  const dest = new File(cartellaLotto(b.id), nome);
  if (dest.exists) dest.delete();
  const spostati: [string, string][] = [];
  const muovi = (da: string, a: File) => { new File(da).moveSync(a); spostati.push([a.uri, da]); };
  try {
    if (extra?.sposta) muovi(uriSorgente, dest);
    else await new File(uriSorgente).copy(dest);
    if (extra?.originale) {
      const o = fileOriginale(b, nome);
      if (o.exists) o.delete();
      muovi(extra.originale, o);
    }
    const pagina: Pagina = { file: nome, ...(await impronta(dest)), modalita };
    if (extra?.larghezza) pagina.larghezza = Math.round(extra.larghezza);
    if (extra?.altezza) pagina.altezza = Math.round(extra.altezza);
    if (extra?.etichetta?.trim()) pagina.etichetta = extra.etichetta.trim();
    if (extra?.nota?.trim()) pagina.nota = extra.nota.trim();
    if (extra?.doppia) pagina.doppia = extra.doppia;
    const angoli = extra?.originale && extra.angoli ? { ...b.angoli, [nome]: extra.angoli } : b.angoli;
    const filtri = extra?.originale && extra.filtro ? { ...b.filtri, [nome]: extra.filtro } : b.filtri;
    const nb = { ...b, ...(angoli ? { angoli } : {}), ...(filtri ? { filtri } : {}), pagine: [...b.pagine, pagina] };
    return salvaBozza(extra?.stat ? conStat(nb, nome, extra.stat) : nb);
  } catch (e) {
    for (const [ora, prima] of spostati) {
      try { new File(ora).moveSync(new File(prima)); } catch (e2) { console.warn('[lotti] file non rimesso al suo posto', prima, e2); }
    }
    throw e;
  }
}

export async function riordinaLotti(ordine: { b: Bozza; pg: Pagina }[]): Promise<{ resta: Bozza; tolti: Bozza[] }> {
  const lotti = [...new Map(ordine.map(x => [x.b.id, x.b])).values()];
  if (!lotti.length) throw new Error('nessun_lotto');
  const resta = lotti.find(b => b.stato === 'aperto') ?? lotti[0];
  const tolti = lotti.filter(b => b.id !== resta.id);
  let max = resta.pagine.reduce((m, p) => Math.max(m, Number(p.file.slice(1, 5))), 0);
  const pagine: Pagina[] = [];
  const m = mappeDi(resta);
  for (const { b, pg } of ordine) {
    if (b.id === resta.id) { pagine.push(pg); continue; }
    pagine.push(await copiaPagina(b, pg, resta, ScannerLotto.nomePagina(++max), m));
  }
  const finale = salvaBozza(conMappe(resta, pagine, m));
  for (const b of tolti) {
    try { eliminaLotto(b); } catch (e) { console.warn('[lotti] lotto unito non eliminato', b.id, e); }
  }
  return { resta: finale, tolti };
}

type Mappe = { angoli: Record<string, Angoli>; filtri: Record<string, Filtro>; ocr: Record<string, OcrLotto>; stat: Record<string, StatPagina>; sfocate: string[] };

const mappeDi = (b: Bozza): Mappe => ({ angoli: { ...b.angoli }, filtri: { ...b.filtri }, ocr: { ...b.ocr }, stat: { ...b.stat }, sfocate: [...(b.sfocate ?? [])] });

function conMappe(b: Bozza, pagine: Pagina[], m: Mappe): Bozza {
  const { angoli: _a, filtri: _f, ocr: _o, stat: _s, ...resto } = b;
  return conSfocate({ ...resto, pagine, ...nonVuoto('angoli', m.angoli), ...nonVuoto('filtri', m.filtri), ...nonVuoto('ocr', m.ocr), ...nonVuoto('stat', m.stat) }, m.sfocate);
}

async function copiaPagina(b: Bozza, pg: Pagina, dest: Bozza, nome: string, m: Mappe): Promise<Pagina> {
  const d = new File(cartellaLotto(dest.id), nome);
  if (d.exists) d.delete();
  await fileDellaPagina(b, pg.file).copy(d);
  for (const [da, a] of [[`originale-${pg.file}`, `originale-${nome}`], [nomeParole(pg.file), nomeParole(nome)]]) {
    const f = new File(cartellaLotto(b.id), da);
    if (!f.exists) continue;
    const t = new File(cartellaLotto(dest.id), a);
    if (t.exists) t.delete();
    await f.copy(t);
  }
  if (b.sfocate?.includes(pg.file)) m.sfocate.push(nome);
  if (b.angoli?.[pg.file] && originaleDi(b, pg.file)) m.angoli[nome] = b.angoli[pg.file];
  if (b.filtri?.[pg.file]) m.filtri[nome] = b.filtri[pg.file];
  if (b.ocr?.[pg.file]) m.ocr[nome] = b.ocr[pg.file];
  if (b.stat?.[pg.file]) m.stat[nome] = b.stat[pg.file];
  return { ...pg, file: nome };
}

export async function spostaPagine(voci: { b: Bozza; pg: Pagina }[], dest: Bozza): Promise<{ dest: Bozza; resti: Bozza[] }> {
  let max = dest.pagine.reduce((x, p) => Math.max(x, Number(p.file.slice(1, 5))), 0);
  const m = mappeDi(dest);
  const pagine = [...dest.pagine];
  for (const { b, pg } of voci) pagine.push(await copiaPagina(b, pg, dest, ScannerLotto.nomePagina(++max), m));
  const nuovo = salvaBozza({ ...conMappe(dest, pagine, m), stato: 'in_coda' });
  const resti = new Map<string, Bozza>();
  for (const { b, pg } of voci) resti.set(b.id, rimuoviPagina(resti.get(b.id) ?? b, pg.file));
  return { dest: nuovo, resti: [...resti.values()] };
}

export function etichettaPagina(b: Bozza, file: string, etichetta: string): Bozza {
  return testoPagina(b, file, 'etichetta', etichetta);
}

export function notaPagina(b: Bozza, file: string, nota: string): Bozza {
  return testoPagina(b, file, 'nota', nota);
}

function testoPagina(b: Bozza, file: string, chiave: 'etichetta' | 'nota', valore: string): Bozza {
  const pagine = b.pagine.map(p => {
    if (p.file !== file) return p;
    const { [chiave]: _vecchio, ...resto } = p;
    return valore.trim() ? { ...resto, [chiave]: valore } : resto;
  });
  return salvaBozza({ ...b, pagine });
}

export function rimuoviPagina(b: Bozza, file: string): Bozza {
  const f = fileDellaPagina(b, file);
  if (f.exists) f.delete();
  return salvaBozza(conSfocate({ ...conStat(senzaOriginale(b, file), file, null), pagine: b.pagine.filter(p => p.file !== file) }, b.sfocate ?? []));
}

function conSfocate(b: Bozza, sfocate: string[]): Bozza {
  const { sfocate: _vecchie, ...resto } = b;
  const restano = [...new Set(sfocate)].filter(f => b.pagine.some(p => p.file === f));
  return restano.length ? { ...resto, sfocate: restano } : resto;
}

export async function controllaSfocate(b: Bozza, file: string[]): Promise<Bozza | null> {
  const sfocate: string[] = [];
  for (const f of file) {
    try {
      if (await sfocata(fileDellaPagina(b, f).uri)) sfocate.push(f);
    } catch (e) {
      console.warn('[lotti] nitidezza non misurata', b.id, f, e);
    }
  }
  const json = new File(cartellaLotto(b.id), 'bozza.json');
  if (!json.exists) return null;
  const ora = leggiJson(json) as Bozza;
  return salvaBozza(conSfocate(ora, [...(ora.sfocate ?? []).filter(f => !file.includes(f)), ...sfocate]));
}

export async function dividiPagina(b: Bozza, file: string, frazione: number): Promise<Bozza> {
  const i = b.pagine.findIndex(p => p.file === file);
  if (i < 0) throw new Error('pagina_assente');
  const pg = b.pagine[i];
  if (pg.doppia) throw new Error('pagina_gia_divisa');
  const sorgente = fileDellaPagina(b, file);
  const { sx, dx } = await dividiImmagine(sorgente.uri, frazione);

  let nb = await aggiungiPagina(b, sx.uri, pg.modalita, { larghezza: sx.width, altezza: sx.height, etichetta: pg.etichetta, nota: pg.nota, stat: b.stat?.[file] });
  nb = await aggiungiPagina(nb, dx.uri, pg.modalita, { larghezza: dx.width, altezza: dx.height, etichetta: prossimaEtichetta(pg.etichetta), nota: pg.nota });
  const [psx, pdx] = nb.pagine.slice(-2);
  const pagine = [...b.pagine.slice(0, i), { ...psx, doppia: { lato: 'sx' as const } }, { ...pdx, doppia: { lato: 'dx' as const } }, ...b.pagine.slice(i + 1)];
  const filtro = b.filtri?.[file];
  const base = conStat(senzaOriginale(nb, file), file, null);
  // ponytail: se la pagina ha filtro ma nessun originale, le metà sono già filtrate: il filtro è solo informazione per il manifest.
  const filtri = filtro ? { ...base.filtri, [psx.file]: filtro, [pdx.file]: filtro } : base.filtri;
  const finale = salvaBozza(conSfocate({ ...base, ...(filtri ? { filtri } : {}), pagine }, b.sfocate ?? []));
  for (const uri of [sorgente.uri, sx.uri, dx.uri]) {
    try { new File(uri).delete(); } catch (e) { console.warn('[lotti] file temporaneo non eliminato', uri, e); }
  }
  return finale;
}

export async function sostituisciPagina(b: Bozza, file: string, uriNuova: string, dim?: { larghezza: number; altezza: number }, tieniOriginale = false, stat?: StatPagina | null, nuovo?: { originale?: string; angoli?: Angoli; filtro?: Filtro | null }): Promise<Bozza> {
  const vecchia = b.pagine.find(p => p.file === file);
  if (!vecchia) throw new Error('pagina_assente');
  await rimpiazzaFile(fileDellaPagina(b, file), uriNuova);
  if (!tieniOriginale) b = senzaOriginale(b, file);
  if (nuovo?.originale) {
    try {
      new File(nuovo.originale).moveSync(fileOriginale(b, file));
      if (nuovo.angoli) b = { ...b, angoli: { ...b.angoli, [file]: nuovo.angoli } };
      if (nuovo.filtro) b = { ...b, filtri: { ...b.filtri, [file]: nuovo.filtro } };
    } catch (e) {
      console.warn('[lotti] originale della pagina nuova non tenuto', file, e);
    }
  }
  const { larghezza: _l, altezza: _a, ...resto } = vecchia;
  const pagina: Pagina = { ...resto, ...(await impronta(fileDellaPagina(b, file))) };
  if (dim) { pagina.larghezza = Math.round(dim.larghezza); pagina.altezza = Math.round(dim.altezza); }
  const nb = { ...b, pagine: b.pagine.map(p => (p.file === file ? pagina : p)) };
  return salvaBozza(stat === undefined ? nb : conStat(nb, file, stat));
}

const dimensioni = async (uri: string) => {
  const ctx = ImageManipulator.manipulate(uri);
  try {
    const i = await ctx.renderAsync();
    try { return { width: i.width, height: i.height }; } finally { i.release(); }
  } finally {
    ctx.release();
  }
};

async function applicaFiltro(b: Bozza, file: string, filtro: Filtro | null): Promise<Bozza> {
  let orig = originaleDi(b, file);
  if (!orig) {
    const o = fileOriginale(b, file);
    await fileDellaPagina(b, file).copy(o);
    orig = { uri: o.uri };
  }
  const temp = !!orig.angoli;
  const src = orig.angoli ? await raddrizzata(orig.uri, orig.angoli) : { uri: orig.uri, ...(await dimensioni(orig.uri)) };
  let uri = src.uri;
  if (filtro || !temp) {
    const dest = new File(Paths.cache, `filtrata-${Date.now()}.jpg`);
    if (filtro) await filtrata(src.uri, filtro, dest.uri);
    else await new File(src.uri).copy(dest);
    if (temp) new File(src.uri).delete();
    uri = dest.uri;
  }
  const nb = await sostituisciPagina(b, file, uri, { larghezza: src.width, altezza: src.height }, true);
  const { [file]: _v, ...resto } = nb.filtri ?? {};
  const { filtri: _x, ...senza } = nb;
  return salvaBozza({ ...senza, ...nonVuoto('filtri', filtro ? { ...resto, [file]: filtro } : resto) });
}

export async function impostaFiltroPagina(b: Bozza, file: string, filtro: Filtro | null): Promise<Bozza> {
  if (!b.pagine.some(p => p.file === file)) throw new Error('pagina_assente');
  if ((b.filtri?.[file] ?? null) === filtro) return b;
  if (!filtro && !originaleDi(b, file)) {
    const { [file]: _v, ...filtri } = b.filtri ?? {};
    const { filtri: _x, ...senza } = b;
    return salvaBozza({ ...senza, ...nonVuoto('filtri', filtri) });
  }
  return applicaFiltro(b, file, filtro);
}

export async function ruotaPagina(b: Bozza, file: string): Promise<Bozza> {
  const filtro = b.filtri?.[file];
  const orig = filtro ? originaleDi(b, file) : null;
  if (filtro && orig) {
    const base = orig.angoli ? await raddrizzata(orig.uri, orig.angoli) : { uri: orig.uri };
    const r = await ruotata(base.uri);
    if (orig.angoli) new File(base.uri).delete();
    await rimpiazzaFile(fileOriginale(b, file), r.uri);
    const { [file]: _a, ...angoli } = b.angoli ?? {};
    const { angoli: _va, ...senza } = b;
    return applicaFiltro({ ...senza, ...nonVuoto('angoli', angoli) }, file, filtro);
  }
  const img = await ruotata(fileDellaPagina(b, file).uri);
  return sostituisciPagina(b, file, img.uri, { larghezza: img.width, altezza: img.height });
}

export async function riconosciPagina(b: Bozza, file: string): Promise<Bozza> {
  const pg = b.pagine.find(p => p.file === file);
  if (!pg) throw new Error('pagina_assente');
  const o = b.ocr?.[file];
  if (o?.sha === pg.sha256 && fileParole(b, file).exists) return b;
  const { testo, parole } = daRisultato(await recognizeText(fileDellaPagina(b, file).uri));
  fileParole(b, file).write(JSON.stringify({ sha: pg.sha256, parole }));
  const ocr: OcrLotto = o?.corretto ? { ...o, sha: pg.sha256 } : { sha: pg.sha256, testo };
  return salvaBozza({ ...b, ocr: { ...b.ocr, [file]: ocr } });
}

export function importaOcrPagina(b: Bozza, file: string, testo: string, corretto: boolean, parole?: Parola[]): Bozza {
  const pg = b.pagine.find(p => p.file === file);
  if (!pg) throw new Error('pagina_assente');
  if (parole?.length) fileParole(b, file).write(JSON.stringify({ sha: pg.sha256, parole }));
  const ocr: OcrLotto = { sha: pg.sha256, testo, ...(corretto ? { corretto: true as const } : {}) };
  return salvaBozza({ ...b, ocr: { ...b.ocr, [file]: ocr } });
}

export function correggiTestoPagina(b: Bozza, file: string, testo: string): Bozza {
  const pg = b.pagine.find(p => p.file === file);
  if (!pg) throw new Error('pagina_assente');
  return salvaBozza({ ...b, ocr: { ...b.ocr, [file]: { sha: b.ocr?.[file]?.sha ?? pg.sha256, testo, corretto: true } } });
}

export function testoOcrPagina(b: Bozza, pg: Pagina): string | null {
  const o = b.ocr?.[pg.file];
  return o && ocrLottoAggiornato(o, pg.sha256) ? o.testo : null;
}

export function paroleOcrPagina(b: Bozza, pg: Pagina): Parola[] | null {
  try {
    const f = fileParole(b, pg.file);
    if (!f.exists) return null;
    const o = JSON.parse(f.textSync()) as { sha: string; parole: Parola[] };
    return o.sha === pg.sha256 && Array.isArray(o.parole) ? o.parole : null;
  } catch (e) {
    console.warn('[lotti] parole OCR illeggibili', pg.file, e);
    return null;
  }
}

export async function ritagliaPagina(b: Bozza, file: string, q: Angoli): Promise<Bozza> {
  const orig = originaleDi(b, file);
  let img = await raddrizzata(orig ? orig.uri : fileDellaPagina(b, file).uri, q);
  const filtro = orig ? b.filtri?.[file] : undefined;
  if (filtro) {
    const dest = new File(Paths.cache, `filtrata-${Date.now()}.jpg`);
    await filtrata(img.uri, filtro, dest.uri);
    const prima = new File(img.uri);
    if (prima.exists) prima.delete();
    img = { ...img, uri: dest.uri };
  }
  const nb = await sostituisciPagina(b, file, img.uri, { larghezza: img.width, altezza: img.height }, !!orig);
  return orig ? salvaBozza({ ...nb, angoli: { ...nb.angoli, [file]: q } }) : nb;
}

export function uriAnteprima(b: Bozza, p: Pagina): string {
  return `${fileDellaPagina(b, p.file).uri}?v=${p.sha256.slice(0, 12)}`;
}

export function fileDellaPagina(b: Bozza, nome: string): File {
  if (!ScannerLotto.nomeFileValido(nome)) throw new Error('file_non_valido');
  return new File(cartellaLotto(b.id), nome);
}

export function manifest(b: Bozza, dispositivo?: string): Lotto {
  const l: Lotto = {
    formato: ScannerLotto.FORMATO,
    versione: ScannerLotto.VERSIONE,
    id: b.id,
    creatoIl: b.creatoIl,
    destinazione: b.destinazione,
    pagine: b.pagine.map(pg => paginaManifest(pg, ScannerLotto.LIMITI.testo, b.filtri?.[pg.file], b.ocr?.[pg.file]))
  };
  if (b.archivio) {
    l.archivio = b.archivio;
    if (b.archivioNuovo) l.archivioNuovo = true;
  }
  if (dispositivo) l.dispositivo = dispositivo;
  if (b.titolo?.trim()) l.titolo = b.titolo;
  if (b.nota?.trim()) l.nota = b.nota;
  return l;
}

export function eliminaLotto(b: Bozza): void {
  const d = cartellaLotto(b.id);
  if (d.exists) d.delete();
}

export function segnaInviato(b: Bozza, regola: DopoInvio): void {
  if (regola.modo === 'subito') { eliminaLotto(b); return; }
  let nb = b;
  for (const p of b.pagine) nb = senzaOriginale(nb, p.file, true);
  salvaBozza({ ...nb, stato: 'inviato', inviatoIl: isoLocale(new Date()) });
}

export function pulisciInviati(regola: DopoInvio, ora = new Date()): void {
  const lotti = elencaLotti();
  for (const id of inviatiScaduti(lotti, regola, ora)) {
    try { eliminaLotto(lotti.find(l => l.id === id)!); } catch (e) { console.warn('[lotti] inviato non eliminato', id, e); }
  }
}
