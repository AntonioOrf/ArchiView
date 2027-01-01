import * as path from 'path';
import * as fs from 'fs';
import { state, finestraPrincipale, getAllSettings, getActiveVaultFlags } from '../../workspaceManager';
import { splitFileIntoChunks, assembleFileFromChunks, filtraIndiceChunk, safeChunkPath, hashFile, leggiMappaChunk, scriviMappaChunk, conMappaChunk } from '../../chunkingLogic';
import { driveState, loadSavedTokens } from './auth';
const { getOrCreateFolder, uploadFile, downloadFile, asyncPool, withDriveRetry } = require('./fileOps');
import { safeAttachmentPath, safeAttachmentPathOrNull } from '../pathSafety';
import { idDrive } from './pickerSecurity';

function indiceSicuro(grezzo: unknown): Record<string, string[]> {
  const { indice, scartate } = filtraIndiceChunk(grezzo);
  if (scartate.length) console.warn(`[drive-att] index.json: ${scartate.length} voci con hash non validi ignorate`);
  return indice;
}

async function leggiIndiceRemoto(projectFolderId: string): Promise<Record<string, string[]>> {
  const indexRes = await withDriveRetry(() => driveState.drive.files.list({
    q: `name='index.json' and '${idDrive(projectFolderId)}' in parents and trashed=false`,
    fields: 'files(id)',
    orderBy: 'modifiedTime desc'
  }));
  const files = indexRes.data.files;
  if (!files || files.length === 0) return Object.create(null);
  const contenuto = await withDriveRetry(() => driveState.drive.files.get({ fileId: files[0].id, alt: 'media' }));
  return indiceSicuro(typeof contenuto.data === 'string' ? JSON.parse(contenuto.data) : contenuto.data);
}

const codaAllegati = new Map<string, Promise<unknown>>();

function inCodaAllegati<T>(ws: string, lavoro: () => Promise<T>): Promise<T> {
  const esito = (codaAllegati.get(ws) || Promise.resolve()).catch(() => {}).then(lavoro);
  codaAllegati.set(ws, esito);
  return esito;
}

const syncInCorso = new Map<string, Promise<{ mancanti: string[] }>>();

function syncAttachmentsBidirectional(): Promise<{ mancanti: string[] }> {
  const ws = state.workspacePath;
  if (!ws) return Promise.reject(new Error("Nessun workspace aperto"));
  let corrente = syncInCorso.get(ws);
  if (!corrente) {
    corrente = inCodaAllegati(ws, () => eseguiSyncAllegati(ws)).finally(() => { syncInCorso.delete(ws); });
    syncInCorso.set(ws, corrente);
  }
  return corrente;
}

async function eseguiSyncAllegati(ws: string): Promise<{ mancanti: string[] }> {
  const mancanti: string[] = [];
  if (state.workspacePath !== ws) throw new Error("Archivio cambiato: allegati non sincronizzati.");
  if (!loadSavedTokens()) throw new Error("Autenticazione Google Drive non effettuata.");

  let projectFolderId: string | null = null;
  try {
    const s = { ...getAllSettings(), ...getActiveVaultFlags() };
    if ((s.isSharedVault || s.isPersonalCloud) && s.sharedVaultId) projectFolderId = s.sharedVaultId;
    if (s.syncAttachments === false) return { mancanti };
  } catch (e) { console.error("Errore lettura settings:", e); }

  if (!projectFolderId) return { mancanti };

  const dbPath = path.join(ws, 'database_manoscritti.json');
  const allegatiLocalDir = state.attachmentsDirPath;
  const cacheDir = path.join(ws, '.archiview-chunks');

  if (!fs.existsSync(allegatiLocalDir)) fs.mkdirSync(allegatiLocalDir, { recursive: true });
  if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

  try {
  const usedAttachments = new Set<string>();
  const conFile = new Set<string>();
  try {
    const testo = await fs.promises.readFile(dbPath, 'utf8').catch((e: any) => { if (e?.code === 'ENOENT') return null; throw e; });
    if (testo !== null) {
      const db = JSON.parse(testo);
      if (db.manoscritti) {
        for (const m of db.manoscritti) {
          if (m.allegati) { for (const a of m.allegati) { if (a.nome) { usedAttachments.add(a.nome); if (!a.remoto) conFile.add(a.nome); } } }
        }
      }
    }
  } catch (e) {
    console.error("Errore lettura db per filtro upload allegati:", e);
    throw new Error("Database locale illeggibile: allegati non sincronizzati.");
  }

  const dataFolderId = await getOrCreateFolder('data', projectFolderId);

  const remoteIndex = await leggiIndiceRemoto(projectFolderId);

  const filesToUpload = (await fs.promises.readdir(allegatiLocalDir)).filter((f: string) => usedAttachments.has(f));
  const allRequiredHashes = new Set<string>();
  const nostreVoci = new Set<string>();
  const mappa = leggiMappaChunk(ws);
  const daMappa = new Map<string, string[]>();

  for (const file of filesToUpload) {
    const filePath = path.join(allegatiLocalDir, file);
    if ((await fs.promises.stat(filePath)).isFile()) {
      const { valore: hashes, ricalcolato } = await conMappaChunk(mappa, 'drive:' + file, filePath,
        () => splitFileIntoChunks(filePath, cacheDir));
      if (!ricalcolato) daMappa.set(filePath, hashes);
      const currentHashes = remoteIndex[file];
      if (!currentHashes || JSON.stringify(currentHashes) !== JSON.stringify(hashes)) {
        remoteIndex[file] = hashes;
        nostreVoci.add(file);
      }
      hashes.forEach((h: string) => allRequiredHashes.add(h));
    }
  }

  const chunksToDownload = new Set<string>();
  const filesToReassemble: any[] = [];
  for (const fileName of usedAttachments) {
    const localPath = safeAttachmentPathOrNull(allegatiLocalDir, fileName);
    if (!localPath) { console.warn(`[drive-att] download saltato, nome non sicuro: ${fileName}`); continue; }
    if (fs.existsSync(localPath)) continue;
    const hashes = remoteIndex[fileName];
    if (!hashes) {
      if (conFile.has(fileName)) mancanti.push(fileName);
      continue;
    }
    filesToReassemble.push({ fileName, hashes });
    hashes.forEach((h: string) => {
      if (!fs.existsSync(path.join(cacheDir, h))) chunksToDownload.add(h);
    });
  }

  const existingDriveChunks = new Set<string>();
  const chunkIdsToDownload: any[] = [];

  if (chunksToDownload.size > 0 || allRequiredHashes.size > 0) {
    let pageToken: string | undefined = undefined;
    do {
      const resAll = await driveState.drive.files.list({
        q: `'${idDrive(dataFolderId)}' in parents and trashed=false`,
        pageSize: 1000,
        fields: 'nextPageToken, files(id, name)',
        pageToken
      });
      if (resAll.data.files) {
        resAll.data.files.forEach((f: any) => {
          if (chunksToDownload.has(f.name) && !existingDriveChunks.has(f.name)) chunkIdsToDownload.push(f);
          existingDriveChunks.add(f.name);
        });
      }
      pageToken = resAll.data.nextPageToken;
    } while (pageToken);
  }

  const win = finestraPrincipale();

  let iDown = 0;
  const totalDown = chunkIdsToDownload.length;
  await asyncPool(5, chunkIdsToDownload, async (f: any) => {
    iDown++;
    if (win && (iDown % 5 === 0 || iDown === totalDown)) {
      win.webContents.send('sync-progress', { percent: (iDown / totalDown) * 100, message: `Scaricamento blocco allegati ${iDown} di ${totalDown}` });
    }
    const dest = safeChunkPath(cacheDir, f.name);
    await downloadFile(f.id, dest);
    if (await hashFile(dest) !== f.name) {
      console.warn(`[drive-att] chunk ${f.name.slice(0, 8)} scartato: contenuto non corrispondente all'hash`);
      await fs.promises.unlink(dest).catch(() => {});
    }
  });

  for (const item of filesToReassemble) {
    try {
      await assembleFileFromChunks(item.hashes, cacheDir, safeAttachmentPath(allegatiLocalDir, item.fileName));
      if (win) win.webContents.send('allegato-scaricato', item.fileName);
    } catch (e: any) {
      console.warn(`[drive-att] ricomposizione saltata per ${item.fileName}: ${e.message}`);
      mancanti.push(item.fileName);
    }
  }

  const chunksToUpload = Array.from(allRequiredHashes).filter((h: string) => !existingDriveChunks.has(h));
  const daCaricare = new Set(chunksToUpload);
  for (const [filePath, hashes] of daMappa) {
    if (!hashes.some(h => daCaricare.has(h) && !fs.existsSync(path.join(cacheDir, h)))) continue;
    const nuovi = await splitFileIntoChunks(filePath, cacheDir);
    if (JSON.stringify(nuovi) !== JSON.stringify(hashes)) {
      delete mappa['drive:' + path.basename(filePath)];
      await scriviMappaChunk(ws, mappa);
      throw new Error(`L'allegato ${path.basename(filePath)} è cambiato: sincronizza di nuovo.`);
    }
  }
  let iUp = 0;
  const totalUp = chunksToUpload.length;
  await asyncPool(5, chunksToUpload, async (hash: string) => {
    iUp++;
    const filePath = path.join(cacheDir, hash);
    if (!fs.existsSync(filePath)) throw new Error("Blocco di un allegato non disponibile: sincronizza di nuovo.");
    if (win && (iUp % 5 === 0 || iUp === totalUp)) {
      win.webContents.send('sync-progress', { percent: (iUp / totalUp) * 100, message: `Caricamento blocco allegati ${iUp} di ${totalUp}` });
    }
    await uploadFile(filePath, hash, dataFolderId, true);
  });

  if (nostreVoci.size > 0) {
    const indiceFinale = await leggiIndiceRemoto(projectFolderId);
    for (const nome of nostreVoci) indiceFinale[nome] = remoteIndex[nome];
    const localIndexPath = path.join(cacheDir, 'index.json');
    fs.writeFileSync(localIndexPath, JSON.stringify(indiceFinale, null, 2));
    await uploadFile(localIndexPath, 'index.json', projectFolderId, false);
  }
  await scriviMappaChunk(ws, mappa);
  return { mancanti };

  } finally {
    await fs.promises.rm(cacheDir, { recursive: true, force: true });
  }
}

export { syncAttachmentsBidirectional, inCodaAllegati, leggiIndiceRemoto };
