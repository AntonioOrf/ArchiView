import { ipcMain } from 'electron';
import * as fs from 'fs';
const fsp = require('fs').promises;
import * as path from 'path';
import * as crypto from 'crypto';
import { state } from '../workspaceManager';
import { forseCreaSnapshotAutomatico } from '../snapshots';
import { scriviAtomico } from '../scritturaAtomica';

let watcher: import('fs').FSWatcher | null = null;
let watcherDebounceTimer: NodeJS.Timeout | undefined;
let riaggancioTimer: NodeJS.Timeout | undefined;
const RIAGGANCIO_MS = 2000;

const MAX_NOTI = 4;
const contenutiNoti: string[] = [];
const firmeNote: string[] = [];

function ricorda(lista: string[], valore: string) {
  if (lista.includes(valore)) return;
  lista.push(valore);
  if (lista.length > MAX_NOTI) lista.shift();
}

function hashContenuto(contenuto: string | Buffer): string {
  return crypto.createHash('sha256').update(contenuto).digest('hex');
}

function firma(st): string {
  return `${st.size}:${st.mtimeMs}`;
}

async function verificaCambiamentoEsterno(percorso: string) {
  try {
    if (percorso !== state.dataFilePath) return;
    const st = await fsp.stat(percorso);
    if (firmeNote.includes(firma(st))) return;
    const hash = hashContenuto(await fsp.readFile(percorso));
    if (contenutiNoti.includes(hash)) return;
    if (state.mainWindow && !state.mainWindow.isDestroyed()) {
      state.mainWindow.webContents.send('database-modificato-esterno');
    }
  } catch (error) {
    if (error && error.code !== 'ENOENT') console.error("Errore verifica modifica esterna del database:", error);
  }
}

function chiudiWatcher() {
  clearTimeout(riaggancioTimer);
  if (!watcher) return;
  try {
    watcher.close();
  } catch (e) {}
  watcher = null;
}

function riagganciaQuandoTorna(percorso: string) {
  clearTimeout(riaggancioTimer);
  riaggancioTimer = setTimeout(async () => {
    const presente = await fsp.access(percorso).then(() => true, () => false);
    if (percorso !== state.dataFilePath || watcher) return;
    if (!presente) { riagganciaQuandoTorna(percorso); return; }
    startWatcher();
    void verificaCambiamentoEsterno(percorso);
  }, RIAGGANCIO_MS);
}

function startWatcher() {
  chiudiWatcher();
  if (!state.dataFilePath) return;

  const percorso = state.dataFilePath;
  if (!fs.existsSync(percorso)) { riagganciaQuandoTorna(percorso); return; }

  let sostituito = false;
  try {
    const attuale = fs.watch(percorso, (event) => {
      if (event === 'rename') sostituito = true;
      clearTimeout(watcherDebounceTimer);
      watcherDebounceTimer = setTimeout(() => {
        if (sostituito && watcher === attuale) startWatcher();
        void verificaCambiamentoEsterno(percorso);
      }, 150);
    });
    attuale.on('error', (error) => {
      if (watcher !== attuale) return;
      console.error("Errore del watcher del database, riaggancio in corso:", error);
      chiudiWatcher();
      riagganciaQuandoTorna(percorso);
    });
    watcher = attuale;
  } catch (error) {
    console.error("Errore fs.watch database:", error);
  }
}

function isValidSerializedDatabase(json) {
  if (typeof json !== 'string' || json.length < 2) return false;
  if (json.charCodeAt(0) !== 123 || json.charCodeAt(json.length - 1) !== 125) return false;
  return /"manoscritti"\s*:\s*\[/.test(json) && /"cartelle"\s*:\s*\[/.test(json);
}

function verificaArchivioAperto(percorsoArchivio) {
  if (percorsoArchivio !== state.workspacePath) {
    throw new Error("L'archivio aperto è cambiato: salvataggio di quello precedente rifiutato.");
  }
}

function setupDatabaseIpc() {
  ipcMain.handle('leggi-dati', async () => {
    try {
      if (state.dataFilePath && fs.existsSync(state.dataFilePath)) {
        startWatcher();
        const data = await fsp.readFile(state.dataFilePath, 'utf8');
        ricorda(contenutiNoti, hashContenuto(data));
        return data;
      }
    } catch (error) { 
      console.error(error); 
    }
    return null;
  });

  ipcMain.handle('salva-dati', async (event, dati, percorsoArchivio) => {
    try {
      if (!state.dataFilePath) throw new Error("Percorso file dati non impostato");
      verificaArchivioAperto(percorsoArchivio);

      if (!isValidSerializedDatabase(dati)) {
        throw new Error("Dati JSON corrotti. Salvataggio interrotto per prevenire la corruzione del database.");
      }
      const payload = dati;

      const percorso = state.dataFilePath;
      ricorda(contenutiNoti, hashContenuto(payload));

      await scriviAtomico(percorso, payload);
      try { ricorda(firmeNote, firma(await fsp.stat(percorso))); } catch (_) {}

      startWatcher();

      void forseCreaSnapshotAutomatico(payload);

      return { success: true };
    } catch (error) {
      console.error("Errore salvataggio database:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('leggi-dati-base', async () => {
    try {
      if (state.workspacePath) {
        const basePath = path.join(state.workspacePath, '.archiview-base.json');
        if (fs.existsSync(basePath)) {
          const data = await fsp.readFile(basePath, 'utf8');
          return JSON.parse(data);
        }
      }
    } catch (error) { 
      console.error("Errore lettura dati base:", error); 
    }
    return null;
  });

  ipcMain.handle('salva-dati-base', async (event, dati, percorsoArchivio) => {
    try {
      if (!state.workspacePath) throw new Error("Workspace non impostato");
      verificaArchivioAperto(percorsoArchivio);
      const basePath = path.join(state.workspacePath, '.archiview-base.json');
      await scriviAtomico(basePath, JSON.stringify(dati));
      return { success: true };
    } catch (error) {
      console.error("Errore salvataggio dati base:", error);
      return { success: false, error: error.message }; 
    }
  });
}

export { setupDatabaseIpc };
