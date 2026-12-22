import * as path from 'path';
import { app } from 'electron';
import { getAllSettings, saveAllSettings } from '../workspaceManager';

const approvate = new Set<string>();

function chiave(p: string): string {
  const r = path.resolve(p);
  return process.platform === 'win32' ? r.toLowerCase() : r;
}

function approvaBase(p: string): void {
  approvate.add(chiave(p));
  try {
    saveAllSettings({ lastVaultBasePath: p });
  } catch (e) {
    console.warn('Ultima posizione scelta non salvata:', e);
  }
}

function dentroProfiloE2e(k: string): boolean {
  const profilo = process.env.ARCHIVIEW_E2E_USER_DATA;
  return !!profilo && (k + path.sep).startsWith(chiave(profilo) + path.sep);
}

function baseApprovata(p: unknown): p is string {
  if (typeof p !== 'string' || !path.isAbsolute(p)) return false;
  const k = chiave(p);
  if (approvate.has(k) || dentroProfiloE2e(k) || k === chiave(app.getPath('documents'))) return true;
  const ultima = getAllSettings().lastVaultBasePath;
  return typeof ultima === 'string' && !!ultima && k === chiave(ultima);
}

function esigiBaseApprovata(p: unknown): void {
  if (baseApprovata(p)) return;
  console.error('[SECURITY] posizione non scelta dal dialogo:', p);
  throw new Error('Scegli la posizione dell\'archivio con il pulsante «Sfoglia».');
}

export { approvaBase, baseApprovata, esigiBaseApprovata };
