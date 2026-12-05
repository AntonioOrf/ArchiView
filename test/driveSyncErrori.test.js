const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const OUT = path.join(__dirname, '..', 'out', 'main');
const H = (c) => c.repeat(64);

function stub(rel, exports) {
  const id = require.resolve(path.join(OUT, rel));
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

function pulisciCache() {
  for (const k of Object.keys(require.cache)) if (k.startsWith(OUT)) delete require.cache[k];
}

function nuovoWorkspace(db, allegati) {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'av-driveerr-'));
  if (db !== null) fs.writeFileSync(path.join(ws, 'database_manoscritti.json'), JSON.stringify(db));
  const dir = path.join(ws, 'allegati_manoscritti');
  fs.mkdirSync(dir);
  for (const [nome, contenuto] of Object.entries(allegati || {})) fs.writeFileSync(path.join(dir, nome), contenuto);
  return ws;
}

function caricaVaultOps(ws, contenutoDb, caricati) {
  pulisciCache();
  stub('workspaceManager.js', { state: { workspacePath: ws }, getAllSettings: () => ({}), saveAllSettings: () => {},
    getActiveVaultFlags: () => ({ isSharedVault: true, sharedVaultId: 'vault' }) });
  const files = {
    list: async () => ({ data: { files: [{ id: 'db', modifiedTime: '2026-10-05T00:00:00Z' }] } }),
    get: async () => ({ data: contenutoDb })
  };
  stub('ipc/drive/auth.js', { driveState: { drive: { files } }, loadSavedTokens: () => true,
    authenticateDrive: async () => {}, classifyDriveFolderError: () => null });
  stub('ipc/drive/fileOps.js', { getOrCreateFolder: async () => 'vault', withDriveRetry: (fn) => fn(),
    uploadFile: async (...a) => { caricati.push(a); return 1; } });
  return require(path.join(OUT, 'ipc', 'drive', 'vaultOps.js'));
}

async function sincronizzaAllegati(ws, indici, caricati) {
  pulisciCache();
  let letture = 0;
  stub('workspaceManager.js', {
    state: { workspacePath: ws, attachmentsDirPath: path.join(ws, 'allegati_manoscritti') },
    getAllSettings: () => ({}), saveAllSettings: () => {}, finestraPrincipale: () => null,
    getActiveVaultFlags: () => ({ isSharedVault: true, sharedVaultId: 'vault' })
  });
  const files = {
    list: async ({ q }) => q.startsWith("name='index.json'") ? { data: { files: [{ id: 'idx' }] } } : { data: { files: [] } },
    get: async () => ({ data: JSON.stringify(indici[Math.min(letture++, indici.length - 1)]) })
  };
  stub('ipc/drive/auth.js', { driveState: { drive: { files } }, loadSavedTokens: () => true });
  stub('ipc/drive/fileOps.js', {
    getOrCreateFolder: async () => 'data', withDriveRetry: (fn) => fn(),
    asyncPool: async (n, items, fn) => { for (const i of items) await fn(i); },
    downloadFile: async () => {},
    uploadFile: async (percorso, nome) => {
      caricati.push({ nome, contenuto: nome === 'index.json' ? JSON.parse(fs.readFileSync(percorso, 'utf8')) : null });
    }
  });
  const { syncAttachmentsBidirectional } = require(path.join(OUT, 'ipc', 'drive', 'attachments.js'));
  return syncAttachmentsBidirectional();
}

(async () => {
  console.log('Running driveSyncErrori tests...');
  const origErr = console.error;
  const origWarn = console.warn;
  console.error = () => {};
  console.warn = () => {};
  try {
    const ws = nuovoWorkspace({ manoscritti: [] });
    for (const grezzo of ['{non è json', { altro: 1 }, { manoscritti: 'no' }, 'null']) {
      const v = caricaVaultOps(ws, grezzo, []);
      await assert.rejects(() => v.pullFromDrive(), /DB_DRIVE_ILLEGGIBILE/);
    }
    const ok = await caricaVaultOps(ws, JSON.stringify({ manoscritti: [] }), []).pullFromDrive();
    assert.deepStrictEqual(ok.database, { manoscritti: [] });
    const lista = await caricaVaultOps(ws, [], []).pullFromDrive();
    assert.deepStrictEqual(lista.database, []);
    console.log('✅ Test 1: DB remoto illeggibile → DB_DRIVE_ILLEGGIBILE, valido → ok.');

    const senzaDb = nuovoWorkspace(null);
    const caricati = [];
    await assert.rejects(() => caricaVaultOps(senzaDb, {}, caricati).syncToDrive(), /Database locale non trovato/);
    assert.strictEqual(caricati.length, 0);
    console.log('✅ Test 2: syncToDrive senza DB locale → errore, nulla caricato.');

    const ws3 = nuovoWorkspace({ manoscritti: [{ id: 'm', allegati: [{ nome: 'A.txt' }] }] }, { 'A.txt': 'contenuto A' });
    const up3 = [];
    const r3 = await sincronizzaAllegati(ws3,
      [{ 'A.txt': [H('1')], 'B.txt': [H('b')] }, { 'A.txt': [H('1')], 'B.txt': [H('d')] }], up3);
    const indice = up3.find(u => u.nome === 'index.json').contenuto;
    assert.deepStrictEqual(indice['B.txt'], [H('d')], 'la voce aggiornata dal collega resta');
    assert.notDeepStrictEqual(indice['A.txt'], [H('1')], 'la nostra voce è quella nuova');
    assert.deepStrictEqual(r3, { mancanti: [] });
    console.log('✅ Test 3: l\'indice finale mantiene le modifiche dei colleghi.');

    const ws4 = nuovoWorkspace({ manoscritti: [{ id: 'm', allegati: [{ nome: 'gone.txt' }] }] });
    const up4 = [];
    const r4 = await sincronizzaAllegati(ws4, [{ 'gone.txt': [H('e')] }], up4);
    assert.deepStrictEqual(r4, { mancanti: ['gone.txt'] });
    assert.ok(!up4.some(u => u.nome === 'index.json'));
    console.log('✅ Test 4: chunk assente su Drive → file in mancanti.');

    for (const w of [ws, senzaDb, ws3, ws4]) fs.rmSync(w, { recursive: true, force: true });
    console.log('Tutti i test driveSyncErrori passati con successo!');
  } finally {
    console.error = origErr;
    console.warn = origWarn;
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
