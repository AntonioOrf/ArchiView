import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { state, getAllSettings, saveAllSettings, getActiveVaultFlags } from '../../workspaceManager';
import { driveState, loadSavedTokens, authenticateDrive, classifyDriveFolderError, ERR_VAULT_FORBIDDEN, ERR_VAULT_NOTFOUND, ERR_BACKUP_ALTRO_ACCOUNT } from './auth';
const { getOrCreateFolder, uploadFile, withDriveRetry } = require('./fileOps');
import { idDrive } from './pickerSecurity';
import { inCodaAllegati, leggiIndiceRemoto } from './attachments';

async function assertVaultFolderAccessible(vaultFolderId: string): Promise<void> {
  try {
    await driveState.drive.files.get({ fileId: vaultFolderId, fields: 'id', supportsAllDrives: true });
  } catch (err: any) {
    const kind = classifyDriveFolderError(err);
    let personale = false;
    try { personale = !getActiveVaultFlags().isSharedVault; } catch (e) { console.error("Errore lettura settings:", e); }
    if (kind && personale) throw new Error(ERR_BACKUP_ALTRO_ACCOUNT);
    if (kind === 'forbidden') throw new Error(ERR_VAULT_FORBIDDEN);
    if (kind === 'notfound') throw new Error(ERR_VAULT_NOTFOUND);
    throw err;
  }
}

function isCloudVault(s: any): boolean {
  return !!(s && (s.isSharedVault || s.isPersonalCloud));
}

async function listVaultsFromDrive(): Promise<any[]> {
  await authenticateDrive();
  const rootFolderId = await getOrCreateFolder('ArchiView');
  const q = `'${idDrive(rootFolderId)}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  const res = await driveState.drive.files.list({ q, spaces: 'drive', fields: 'files(id, name, modifiedTime)' });
  return res.data.files || [];
}

function cartellaVaultAttivo(): string | null {
  try {
    const s = getActiveVaultFlags();
    return (s.isSharedVault || s.isPersonalCloud) && s.sharedVaultId ? s.sharedVaultId : null;
  } catch (e) { console.error("Errore lettura settings:", e); return null; }
}

async function trovaDbDrive(cartella: string | null): Promise<any | null> {
  const cerca = (q: string) => withDriveRetry(() => driveState.drive.files.list({
    q, spaces: 'drive', orderBy: 'modifiedTime desc',
    fields: 'files(id, modifiedTime, parents, lastModifyingUser, headRevisionId)',
    includeItemsFromAllDrives: true, supportsAllDrives: true
  })).then((r: any) => (r.data.files || [])[0] || null);
  const nome = `name='database_manoscritti.json' and trashed=false`;
  const trovato = cartella ? await cerca(`${nome} and '${idDrive(cartella)}' in parents`) : null;
  if (trovato || state.workspacePath) return trovato;
  return (await cerca(nome)) || cerca(`${nome} and sharedWithMe=true`);
}

async function cartellaPerArchivioNuovo(): Promise<string> {
  const radice = await getOrCreateFolder('ArchiView');
  const cartella = await getOrCreateFolder(path.basename(state.workspacePath) + '_ArchiView', radice);
  if (await trovaDbDrive(cartella)) throw new Error("CARTELLA_OMONIMA: sul Drive c'è già una cartella col nome di questo archivio, e contiene un database: non è stato caricato nulla. Collega l'archivio esistente dal menu Cloud oppure rinomina questo archivio.");
  return cartella;
}

async function checkUpdatesFromDrive(vaultFolderId: string | null = null): Promise<number | null> {
  if (!loadSavedTokens()) return null;
  const cartella = vaultFolderId || (state.workspacePath ? cartellaVaultAttivo() : null);
  if (!cartella && state.workspacePath) return null;
  const file = await trovaDbDrive(cartella);
  return file ? new Date(file.modifiedTime).getTime() : null;
}

async function pullFromDrive(vaultFolderId: string | null = null): Promise<any | null> {
  if (!loadSavedTokens()) {
    throw new Error("Autenticazione Google Drive non effettuata. Apri il menu Cloud ed effettua l'accesso.");
  }
  const cartella = vaultFolderId || (state.workspacePath ? cartellaVaultAttivo() : null);
  if (!cartella && state.workspacePath) return null;
  if (cartella) await assertVaultFolderAccessible(cartella);

  const file = await trovaDbDrive(cartella);
  if (!file) return null;
  const driveModifiedTime = new Date(file.modifiedTime).getTime();
  const lastModifyingUser = file.lastModifyingUser || null;

  const driveRes = await withDriveRetry(() => driveState.drive.files.get({ fileId: file.id, alt: 'media', supportsAllDrives: true }));

  let parsedDb = driveRes.data;
  if (typeof parsedDb === 'string') {
    try { parsedDb = JSON.parse(parsedDb); } catch (e) { console.error("Errore parse JSON db da Drive:", e); }
  }
  const valido = Array.isArray(parsedDb) || (!!parsedDb && typeof parsedDb === 'object' && Array.isArray(parsedDb.manoscritti));
  if (!valido) throw new Error("DB_DRIVE_ILLEGGIBILE: il database su Google Drive è illeggibile o danneggiato. Sincronizzazione interrotta, sul Cloud non è stato caricato nulla.");

  return { database: parsedDb, driveModifiedTime, lastModifyingUser };
}

async function syncToDrive(parentModifiedTime: number | null = null): Promise<number> {
  if (!state.workspacePath) throw new Error("Nessun workspace aperto");
  if (!loadSavedTokens()) {
    throw new Error("Autenticazione Google Drive non effettuata. Apri il menu Cloud ed effettua l'accesso.");
  }

  let projectFolderId: string | null = null;
  let flags: any = {};
  try {
    flags = getActiveVaultFlags();
    if (isCloudVault(flags) && flags.sharedVaultId) projectFolderId = flags.sharedVaultId;
  } catch (e) { console.error("Errore lettura settings:", e); }

  if (!projectFolderId) {
    projectFolderId = await cartellaPerArchivioNuovo();
    try {
      const s = getActiveVaultFlags();
      s.sharedVaultId = projectFolderId;
      if (!s.isSharedVault) s.isPersonalCloud = true;
      saveAllSettings(s);
    } catch (e) { console.error("Errore salvataggio sharedVaultId:", e); }
  }

  const dbPath = path.join(state.workspacePath, 'database_manoscritti.json');
  if (!fs.existsSync(dbPath)) throw new Error("Database locale non trovato: sul Cloud non è stato caricato nulla.");

  const remoto = await trovaDbDrive(projectFolderId);
  if (remoto && (!parentModifiedTime || new Date(remoto.modifiedTime).getTime() > parentModifiedTime + 1000)) {
    throw new Error("409_CONFLICT: Un altro utente ha salvato modifiche più recenti sul Cloud. E' necessario prima ricevere gli aggiornamenti.");
  }

  const md5 = crypto.createHash('md5').update(await fs.promises.readFile(dbPath)).digest('hex');
  const newDbTime = await uploadFile(dbPath, 'database_manoscritti.json', projectFolderId);
  if (remoto && remoto.headRevisionId) await rimettiVersioneSovrascritta(remoto.id, remoto.headRevisionId, md5);
  return newDbTime || Date.now();
}

async function rimettiVersioneSovrascritta(fileId: string, revisionePrima: string, md5Nostro: string): Promise<void> {
  let revisioni: any[];
  try {
    const r = await withDriveRetry(() => driveState.drive.revisions.list({ fileId, fields: 'revisions(id, md5Checksum)', pageSize: 1000 }));
    revisioni = r.data.revisions || [];
  } catch (e: any) {
    console.warn("[drive] revisioni non leggibili, conflitto non verificato:", e?.message || e);
    return;
  }
  const prima = revisioni.findIndex(r => r.id === revisionePrima);
  const nostra = revisioni.map(r => r.md5Checksum).lastIndexOf(md5Nostro);
  if (prima < 0 || nostra < 0) return;
  const persa = revisioni.slice(prima + 1, nostra).filter(r => r.md5Checksum !== md5Nostro).pop();
  if (!persa) return;
  if (nostra === revisioni.length - 1) {
    try {
      const contenuto = await withDriveRetry(() => driveState.drive.revisions.get({ fileId, revisionId: persa.id, alt: 'media' }, { responseType: 'text' }));
      const body = typeof contenuto.data === 'string' ? contenuto.data : JSON.stringify(contenuto.data);
      await withDriveRetry(() => driveState.drive.files.update({ fileId, media: { mimeType: 'application/json', body }, supportsAllDrives: true }));
    } catch (e: any) {
      console.error("[drive] versione del collega non ripristinata:", e?.message || e);
      throw new Error("VERSIONE_SOVRASCRITTA: un collega ha salvato nello stesso momento e la sua versione è stata sostituita dalla tua. Chiedigli di inviare di nuovo.");
    }
  }
  throw new Error("409_CONFLICT: Un altro utente ha salvato modifiche nello stesso momento. E' necessario prima ricevere gli aggiornamenti.");
}

const AVVIO_MAIN = Date.now();

async function cleanOrphanedAttachments(): Promise<{ deletedLocal: number; deletedDrive: number }> {
  const ws = state.workspacePath;
  if (!ws) throw new Error("Nessun workspace aperto");
  return inCodaAllegati(ws, () => pulisciOrfani(ws));
}

function assertStessoArchivio(ws: string): void {
  if (state.workspacePath !== ws) throw new Error("Archivio cambiato: allegati orfani non puliti.");
}

async function pulisciOrfani(ws: string): Promise<{ deletedLocal: number; deletedDrive: number }> {
  assertStessoArchivio(ws);
  if (!loadSavedTokens()) throw new Error("Autenticazione Google Drive non effettuata.");

  let projectFolderId: string | null = null;
  try {
    const s = getActiveVaultFlags();
    if ((s.isSharedVault || s.isPersonalCloud) && s.sharedVaultId) projectFolderId = s.sharedVaultId;
  } catch (e) { console.error("Errore lettura settings:", e); }

  if (!projectFolderId) throw new Error("Archivio non collegato al Cloud: sincronizzalo almeno una volta prima di pulire gli allegati orfani.");

  const dbPath = path.join(ws, 'database_manoscritti.json');
  if (!fs.existsSync(dbPath)) return { deletedLocal: 0, deletedDrive: 0 };

  const db = JSON.parse(await fs.promises.readFile(dbPath, 'utf8'));
  const usedLocal = new Set<string>();
  const { elencaCestino } = require('../../trash');
  const cestinate = (await elencaCestino()).map((v: any) => v.record);
  assertStessoArchivio(ws);
  for (const m of [...(db.manoscritti || []), ...cestinate]) {
    for (const a of m.allegati || []) { if (a.nome) usedLocal.add(a.nome); }
  }

  let deletedLocal = 0;
  let deletedDrive = 0;

  const allegatiLocalDir = path.join(ws, 'allegati_manoscritti');
  if (fs.existsSync(allegatiLocalDir)) {
    const { shell } = require('electron');
    for (const file of await fs.promises.readdir(allegatiLocalDir)) {
      if (usedLocal.has(file) || file.endsWith('.part')) continue;
      const percorso = path.join(allegatiLocalDir, file);
      try {
        const st = await fs.promises.stat(percorso);
        if (!st.isFile() || Math.max(st.birthtimeMs, st.ctimeMs) >= AVVIO_MAIN) continue;
        await shell.trashItem(percorso);
        deletedLocal++;
      } catch (e) { console.error("Errore eliminazione locale:", e); }
    }
  }

  try {
    const remoto = await pullFromDrive(projectFolderId);
    if (!remoto || !Array.isArray(remoto.database?.manoscritti)) return { deletedLocal, deletedDrive };
    const usedAttachments = new Set<string>(usedLocal);
    for (const m of remoto.database.manoscritti) {
      for (const a of m.allegati || []) { if (a.nome) usedAttachments.add(a.nome); }
    }

    const remoteIndex = await leggiIndiceRemoto(projectFolderId);
    const orphanedFileNames = Object.keys(remoteIndex).filter(name => !usedAttachments.has(name));
    if (orphanedFileNames.length > 0) {
      const usedHashes = new Set<string>();
      for (const name of Object.keys(remoteIndex)) {
        if (usedAttachments.has(name)) {
          for (const h of remoteIndex[name]) usedHashes.add(h);
        }
      }
      for (const name of orphanedFileNames) delete remoteIndex[name];

      deletedDrive += await cestinaChunkInutili(projectFolderId, usedHashes);

      const cacheDir = path.join(ws, '.archiview-chunks');
      try {
        if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
        const localIndexPath = path.join(cacheDir, 'index.json');
        fs.writeFileSync(localIndexPath, JSON.stringify(remoteIndex, null, 2));
        await uploadFile(localIndexPath, 'index.json', projectFolderId, false);
      } finally {
        await fs.promises.rm(cacheDir, { recursive: true, force: true }).catch(() => {});
      }
    }
  } catch (e) { console.error("Errore durante pulizia Drive:", e); }

  return { deletedLocal, deletedDrive };
}

async function cestinaChunkInutili(projectFolderId: string, usedHashes: Set<string>): Promise<number> {
  const dataFolderRes = await withDriveRetry(() => driveState.drive.files.list({
    q: `name='data' and '${idDrive(projectFolderId)}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id)'
  }));
  if (!dataFolderRes.data.files || dataFolderRes.data.files.length === 0) return 0;

  const dataFolderId = dataFolderRes.data.files[0].id;
  const MAX_PAGES = 100;
  let cestinati = 0;
  let pageToken: string | undefined;
  let pages = 0;
  do {
    const chunksRes = await withDriveRetry(() => driveState.drive.files.list({
      q: `'${idDrive(dataFolderId)}' in parents and trashed=false`,
      fields: 'nextPageToken, files(id, name)',
      pageSize: 1000,
      pageToken
    }));
    for (const f of (chunksRes.data.files || [])) {
      if (usedHashes.has(f.name)) continue;
      try {
        await withDriveRetry(() => driveState.drive.files.update({ fileId: f.id, requestBody: { trashed: true } }));
        cestinati++;
      } catch (e) { console.error("Errore eliminazione chunk Drive:", e); }
    }
    pageToken = chunksRes.data.nextPageToken;
    pages++;
  } while (pageToken && pages < MAX_PAGES);
  return cestinati;
}

export { listVaultsFromDrive, checkUpdatesFromDrive, pullFromDrive, syncToDrive, cleanOrphanedAttachments, cartellaPerArchivioNuovo, trovaDbDrive };
