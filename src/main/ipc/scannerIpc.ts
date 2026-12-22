import * as path from 'path';
import { app, ipcMain, nativeImage } from 'electron';
import { state, getAllSettings } from '../workspaceManager';
import { authenticateDrive, loadSavedTokens } from './drive/auth';
import { riceviLotti, sorgenteCartella, MAX_BYTE_MANIFEST } from '../scanner/arrivoLotti';
import { leggiNonRicevuti, riceviSenzaRifiutati, scartaNonRicevuto } from '../scanner/nonRicevuti';
import { creaSorgenteDrive, cestinaCartelle, pubblicaConfig, manifestSuDrive } from '../scanner/driveArrivo';
const ScannerLotto = require('../../shared/scannerLotto');
import * as arrivo from '../scanner/arrivoLocale';
import { avviaServerWifi, indirizziLan, urlAbbinamento } from '../scanner/wifiArrivo';
import { readSerialized, writeSerialized } from '../cloudTokenStore';
const QRCode = require('qrcode');

const LATO_MINIATURA = 240;

let inCorso: Promise<any> | null = null;

let wifi: { server: any; sender: any } | null = null;
const finestreConAscolto = new WeakSet<object>();

async function fermaWifi(): Promise<void> {
  const w = wifi;
  wifi = null;
  if (!w) return;
  try {
    await w.server.ferma();
  } catch (e: any) {
    console.warn('[scanner] arresto del server Wi-Fi:', e && e.message);
  }
}

function nomeArchivio(): string {
  if (!state.workspacePath) throw new Error('nessun_archivio_aperto');
  return ScannerLotto.nomeArchivio(path.basename(state.workspacePath)).slice(0, 200);
}

function cartelleScanner(): { arrivo: string; temp: string; assegnati: string; nonRicevuti: string } {
  if (!state.workspacePath) throw new Error('nessun_archivio_aperto');
  const base = path.join(state.workspacePath, '.archiview', 'scanner');
  return { arrivo: path.join(base, 'arrivo'), temp: path.join(base, 'tmp'), assegnati: path.join(base, 'assegnati'), nonRicevuti: path.join(base, 'non-ricevuti.json') };
}

function cartelleParcheggio(): { cartella: string; temp: string } {
  const base = path.join(app.getPath('userData'), 'scanner');
  return { cartella: path.join(base, 'parcheggio'), temp: path.join(base, 'tmp-parcheggio') };
}

let catenaParcheggio: Promise<any> = Promise.resolve();

const fileAbbinamento = () => path.join(app.getPath('userData'), 'scanner', 'wifi.json');

function abbinamentoSalvato(): { token?: string; porta?: number } {
  try {
    const v = JSON.parse(readSerialized(fileAbbinamento()) || '{}');
    return { token: typeof v.token === 'string' ? v.token : undefined, porta: typeof v.porta === 'number' ? v.porta : undefined };
  } catch (e: any) {
    console.warn('[scanner] abbinamento Wi-Fi illeggibile, ne creo uno nuovo:', e && e.message);
    return {};
  }
}

function importaParcheggio(daArchivio: string): Promise<string[]> {
  const c = cartelleScanner();
  const lavoro = catenaParcheggio.catch(() => {}).then(async () => {
    const esito = await riceviLotti({
      sorgente: sorgenteCartella(cartelleParcheggio().cartella),
      cartellaArrivo: c.arrivo,
      cartellaTemp: path.join(path.dirname(c.arrivo), 'tmp-parcheggio'),
      cartellaAssegnati: c.assegnati,
      archivio: daArchivio
    });
    if (esito.falliti.length) console.warn('[scanner] lotti parcheggiati non importati:', JSON.stringify(esito.falliti));
    return esito.ricevuti;
  });
  catenaParcheggio = lavoro;
  return lavoro;
}

async function altriParcheggiati(archivio: string, percorsoDi: (nome: string) => string | null) {
  const altri = new Map<string, { nome: string; pagine: number; nuovo: boolean; percorso: string | null; suPc: true }>();
  for (const l of await arrivo.elencaArrivo({ arrivo: cartelleParcheggio().cartella, assegnati: '' })) {
    if (l.archivio === undefined) continue;
    const suo = ScannerLotto.nomeArchivio(l.archivio);
    if (suo === archivio) continue;
    const a = altri.get(suo) || { nome: suo, pagine: 0, nuovo: false, percorso: percorsoDi(suo), suPc: true as const };
    a.pagine += l.pagine.length;
    a.nuovo = a.nuovo || (!!l.archivioNuovo && !a.percorso);
    altri.set(suo, a);
  }
  return [...altri.values()].sort((a, b) => a.nome.localeCompare(b.nome));
}

function gestisci(canale: string, fn: (...args: any[]) => Promise<any>) {
  ipcMain.handle(canale, async (_event: any, ...args: any[]) => {
    try {
      return { success: true, ...(await fn(...args)) };
    } catch (error: any) {
      console.error(`[scanner] ${canale} fallito:`, error && error.message);
      return { success: false, error: (error && (error.code === 'EEXIST' ? 'file_esistente' : error.message)) || String(error) };
    }
  });
}

function setupScannerIpc() {
  ipcMain.handle('scanner-ricevi-drive', async (event: any, riprova: unknown) => {
    if (inCorso) return { success: false, error: 'ricezione_in_corso' };
    inCorso = (async () => {
      try {
        const c = cartelleScanner();
        const archivio = nomeArchivio();
        await authenticateDrive();
        const sorgente = await creaSorgenteDrive();
        const esito = await riceviSenzaRifiutati({
          sorgente,
          cartellaArrivo: c.arrivo,
          cartellaTemp: c.temp,
          cartellaAssegnati: c.assegnati,
          archivio,
          avanzamento: (e: any) => {
            if (!event.sender.isDestroyed()) event.sender.send('scanner-progress', e);
          }
        }, c.nonRicevuti, app.getVersion(), riprova === true);
        if (esito.falliti.length) console.warn('[scanner] lotti non ricevuti:', JSON.stringify(esito.falliti));
        return { success: true, ...esito };
      } catch (error: any) {
        console.error('[scanner] ricezione da Drive fallita:', error && error.message);
        return { success: false, error: (error && error.message) || String(error) };
      }
    })();
    try { return await inCorso; } finally { inCorso = null; }
  });

  gestisci('scanner-elenca', async () => ({ lotti: await arrivo.elencaArrivo(cartelleScanner()) }));

  gestisci('scanner-miniatura', async (id: unknown, file: unknown) => {
    const p = arrivo.percorsoPagina(cartelleScanner(), id, file);
    if (typeof nativeImage.createThumbnailFromPath !== 'function') return { dataUrl: null };
    const img = await nativeImage.createThumbnailFromPath(p, { width: LATO_MINIATURA, height: LATO_MINIATURA });
    return { dataUrl: img.isEmpty() ? null : img.toDataURL() };
  });

  gestisci('scanner-assegna', async (id: unknown, schedaId: unknown, opzioni: any) => {
    if (!state.attachmentsDirPath) throw new Error('cartella_allegati_assente');
    const c = cartelleScanner();
    const allegati = opzioni && opzioni.pdf === true
      ? [await arrivo.unisciInPdf(c, id, schedaId, state.attachmentsDirPath)]
      : await arrivo.copiaInAllegati(c, id, schedaId, state.attachmentsDirPath);
    return { allegati };
  });

  gestisci('scanner-pubblica-schede', async (schede: unknown, cartelle: unknown) => {
    const archivio = nomeArchivio();
    const esito = ScannerLotto.validaConfig({
      formato: ScannerLotto.FORMATO_CONFIG,
      versione: ScannerLotto.VERSIONE,
      archivio,
      aggiornatoIl: new Date().toISOString(),
      schede: Array.isArray(schede) ? schede.map((s: any) => (s && typeof s === 'object' && ScannerLotto.daVedere(s.tags) ? { ...s, daVedere: true } : s)) : schede,
      cartelle
    });
    if (!esito.ok) throw new Error('elenco_non_valido');
    await authenticateDrive();
    await pubblicaConfig(archivio + '.json', JSON.stringify(esito.config));
    return { schede: esito.config.schede.length };
  });

  gestisci('scanner-controlla-drive', async () => {
    const archivio = nomeArchivio();
    const fileNonRicevuti = cartelleScanner().nonRicevuti;
    const recenti: string[] = (getAllSettings().recentWorkspaces || []).map(String);
    const percorsoDi = (nome: string) => recenti.find((p) => ScannerLotto.nomeArchivio(path.basename(p)) === nome) || null;
    const importati = (await importaParcheggio(archivio)).length;
    const suPc = await altriParcheggiati(archivio, percorsoDi);
    if (!loadSavedTokens()) return { collegato: false, qui: [], altri: suPc, nonRicevuti: [], importati };
    const qui: { id: string; pagine: number; destinazione: unknown }[] = [];
    const altri = new Map<string, { nome: string; pagine: number; nuovo: boolean; percorso: string | null }>();
    const manifest = await manifestSuDrive(MAX_BYTE_MANIFEST);
    const suDrive = new Set(manifest.flatMap(m => m.cartelle));
    const rifiutati = (await leggiNonRicevuti(fileNonRicevuti, app.getVersion())).filter(n => n.cartelle.some(c => suDrive.has(c)));
    const rifiutate = new Set(rifiutati.flatMap(n => n.cartelle));
    for (const { testo, cartelle } of manifest) {
      let esito: any;
      try { esito = ScannerLotto.valida(JSON.parse(testo)); } catch { continue; }
      if (!esito.ok || esito.lotto.archivio === undefined) continue;
      const l = esito.lotto;
      const suo = ScannerLotto.nomeArchivio(l.archivio);
      if (suo === archivio) {
        if (!cartelle.some(c => rifiutate.has(c))) qui.push({ id: l.id, pagine: l.pagine.length, destinazione: l.destinazione });
        continue;
      }
      const a = altri.get(suo) || { nome: suo, pagine: 0, nuovo: false, percorso: percorsoDi(suo) };
      a.pagine += l.pagine.length;
      a.nuovo = a.nuovo || (!!l.archivioNuovo && !a.percorso);
      altri.set(suo, a);
    }
    return { collegato: true, qui, altri: [...suPc, ...[...altri.values()].sort((a, b) => a.nome.localeCompare(b.nome))], nonRicevuti: rifiutati.map(({ id, codice }) => ({ id, codice })), importati };
  });

  gestisci('scanner-scarta-drive', async (id: unknown) => {
    if (inCorso) throw new Error('ricezione_in_corso');
    const { nonRicevuti } = cartelleScanner();
    const lavoro = authenticateDrive().then(() => scartaNonRicevuto(nonRicevuti, app.getVersion(), id, cestinaCartelle));
    inCorso = lavoro;
    try { await lavoro; } finally { inCorso = null; }
    return {};
  });

  gestisci('scanner-parcheggio-importa', async (nome: unknown) => {
    if (typeof nome !== 'string' || !nome || nome.length > 200) throw new Error('archivio_non_valido');
    return { importati: (await importaParcheggio(nome)).length };
  });

  ipcMain.handle('scanner-wifi-avvia', async (event: any) => {
    try {
      await fermaWifi();
      const c = cartelleScanner();
      const base = path.dirname(c.arrivo);
      const salvato = abbinamentoSalvato();
      const server = await avviaServerWifi({
        token: salvato.token,
        porta: salvato.porta,
        cartellaArrivo: c.arrivo,
        cartellaTemp: path.join(base, 'tmp-wifi'),
        cartellaAssegnati: c.assegnati,
        cartellaStaging: path.join(base, 'staging-wifi'),
        archivio: nomeArchivio(),
        parcheggio: cartelleParcheggio(),
        onLotto: (id: string, parcheggiato: boolean) => { if (!event.sender.isDestroyed()) event.sender.send('scanner-wifi-lotto', id, parcheggiato); }
      });
      wifi = { server, sender: event.sender };
      if (server.token !== salvato.token || server.porta !== salvato.porta) {
        try {
          writeSerialized(fileAbbinamento(), JSON.stringify({ token: server.token, porta: server.porta }));
        } catch (e: any) {
          console.warn('[scanner] abbinamento Wi-Fi non salvato:', e && e.message);
        }
      }
      if (!finestreConAscolto.has(event.sender)) {
        finestreConAscolto.add(event.sender);
        event.sender.once('destroyed', () => { fermaWifi(); });
        event.sender.on('did-start-loading', () => { fermaWifi(); });
      }
      const indirizzi = indirizziLan();
      if (!indirizzi.length) { await fermaWifi(); throw new Error('nessuna_rete_locale'); }
      const url = urlAbbinamento(indirizzi[0], server.porta, server.token);
      const qr = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 1, width: 280 });
      return { success: true, qr, indirizzi, porta: server.porta };
    } catch (error: any) {
      console.error('[scanner] Wi-Fi non avviato:', error && error.message);
      return { success: false, error: (error && error.message) || String(error) };
    }
  });

  gestisci('scanner-wifi-ferma', async () => { await fermaWifi(); return {}; });

  gestisci('scanner-togli', async (id: unknown) => {
    await arrivo.togliDaArrivo(cartelleScanner(), id);
    return {};
  });
}

export { setupScannerIpc, fermaWifi };
