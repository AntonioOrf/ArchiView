import * as path from 'path';
import * as fs from 'fs';
import { state, getAllSettings, saveAllSettings, getActiveVaultFlags } from '../../workspaceManager';
import { driveState, loadSavedTokens, authenticateDrive, classifyDriveFolderError, ERR_VAULT_FORBIDDEN, ERR_VAULT_NOTFOUND, ERR_BACKUP_ALTRO_ACCOUNT } from './auth';
const { getOrCreateFolder, uploadFile, withDriveRetry } = require('./fileOps');
import { idDrive } from './pickerSecurity';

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
    fields: 'files(id, modifiedTime, parents, lastModifyingUser)',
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

  const newDbTime = await uploadFile(dbPath, 'database_manoscritti.json', projectFolderId);
  return newDbTime || Date.now();
}

const AVVIO_MAIN = Date.now();

async function cleanOrphanedAttachments(): Promise<{ deletedLocal: number; deletedDrive: number }> {
  if (!state.workspacePath) throw new Error("Nessun workspace aperto");
  if (!loadSavedTokens()) throw new Error("Autenticazione Google Drive non effettuata.");

  let projectFolderId: string | null = null;
  try {
    const s = getActiveVaultFlags();
    if ((s.isSharedVault || s.isPersonalCloud) && s.sharedVaultId) projectFolderId = s.sharedVaultId;
  } catch (e) { console.error("Errore lettura settings:", e); }

  if (!projectFolderId) throw new Error("Archivio non collegato al Cloud: sincronizzalo almeno una volta prima di pulire gli allegati orfani.");

  const dbPath = path.join(state.workspacePath, 'database_manoscritti.json');
  if (!fs.existsSync(dbPath)) return { deletedLocal: 0, deletedDrive: 0 };

  const db = JSON.parse(await fs.promises.readFile(dbPath, 'utf8'));
  const usedLocal = new Set<string>();
  const { elencaCestino } = require('../../trash');
  const cestinate = (await elencaCestino()).map((v: any) => v.record);
  for (const m of [...(db.manoscritti || []), ...cestinate]) {
    for (const a of m.allegati || []) { if (a.nome) usedLocal.add(a.nome); }
  }

  let deletedLocal = 0;
  let deletedDrive = 0;

  const allegatiLocalDir = path.join(state.workspacePath, 'allegati_manoscritti');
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

    const indexRes = await driveState.drive.files.list({
      q: `name='index.json' and '${idDrive(projectFolderId)}' in parents and trashed=false`,
      fields: 'files(id)'
    });
    if (indexRes.data.files && indexRes.data.files.length > 0) {
      const indexFileId = indexRes.data.files[0].id;
      const indexContent = await driveState.drive.files.get({ fileId: indexFileId, alt: 'media' });
      let remoteIndex: any = typeof indexContent.data === 'string' ? JSON.parse(indexContent.data) : indexContent.data;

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

        const cacheDir = path.join(state.workspacePath, '.archiview-chunks');
        if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
        const localIndexPath = path.join(cacheDir, 'index.json');
        fs.writeFileSync(localIndexPath, JSON.stringify(remoteIndex, null, 2));
        await uploadFile(localIndexPath, 'index.json', projectFolderId, false);
        try { fs.rmSync(cacheDir, { recursive: true, force: true }); } catch (e) {}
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
