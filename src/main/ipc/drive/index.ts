import { ipcMain } from 'electron';
import { initGoogle, loadSavedTokens, authenticateDrive, logoutDrive, checkDriveStatus } from './auth';
import { listVaultsFromDrive, checkUpdatesFromDrive, pullFromDrive, syncToDrive, cleanOrphanedAttachments } from './vaultOps';
import { syncAttachmentsBidirectional } from './attachments';
import { getDbFileId, listDriveRevisions, getDriveRevision } from './revisions';
import { esigiBaseApprovata } from '../basiArchivio';
import { joinByFolderId, openExternalPicker } from './sharing';

function setupDriveIpc() {
  ipcMain.handle('drive-auth', async (event: any, forceLocal: boolean) => {
    return await authenticateDrive(forceLocal, true);
  });
  ipcMain.handle('drive-logout', async () => {
    return await logoutDrive();
  });
  ipcMain.handle('drive-check-auth', async () => {
    return loadSavedTokens();
  });
  ipcMain.handle('drive-status', async () => {
    return await checkDriveStatus();
  });

  ipcMain.handle('drive-list-vaults', async () => {
    return await listVaultsFromDrive();
  });
  ipcMain.handle('drive-pull', async (event: any, vaultId: string) => {
    return await pullFromDrive(vaultId);
  });
  ipcMain.handle('drive-sync', async (event: any, parentModifiedTime: number) => {
    return await syncToDrive(parentModifiedTime);
  });
  ipcMain.handle('drive-check-updates', async (event: any, vaultId: string) => {
    return await checkUpdatesFromDrive(vaultId);
  });
  ipcMain.handle('drive-clean-orphans', async () => {
    return await cleanOrphanedAttachments();
  });

  ipcMain.handle('drive-sync-attachments', async () => {
    return await syncAttachmentsBidirectional();
  });

  ipcMain.handle('drive-get-db-file-id', async () => {
    initGoogle();
    return await getDbFileId();
  });
  ipcMain.handle('drive-list-revisions', async (event: any, fileId: string) => {
    initGoogle();
    return await listDriveRevisions(fileId);
  });
  ipcMain.handle('drive-get-revision', async (event: any, fileId: string, revisionId: string) => {
    initGoogle();
    return await getDriveRevision(fileId, revisionId);
  });

  ipcMain.handle('drive-join-folder-id', async (event: any, vaultId: string, vaultName: string, basePath: string, invito: any) => {
    try {
      esigiBaseApprovata(basePath);
      return await joinByFolderId(vaultId, vaultName, basePath, invito);
    } catch (e: any) {
      throw new Error("Errore connessione archivio: " + e.message);
    }
  });
  ipcMain.handle('drive-open-external-picker', async () => {
    return await openExternalPicker();
  });
}

export { setupDriveIpc };
