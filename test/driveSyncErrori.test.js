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

async function sincronizzaAllegati(ws, indici, caricati, opzioni = {}) {
  return preparaSync(ws, indici, caricati, opzioni).sync();
}

function preparaSync(ws, indici, caricati, { chunk = [], scaricati = [], allaLettura = () => {} } = {}) {
  pulisciCache();
  let letture = 0;
  const state = { workspacePath: ws, attachmentsDirPath: path.join(ws, 'allegati_manoscritti') };
  stub('workspaceManager.js', {
    state,
    getAllSettings: () => ({}), saveAllSettings: () => {}, finestraPrincipale: () => null,
    getActiveVaultFlags: () => ({ isSharedVault: true, sharedVaultId: 'vault' })
  });
  const files = {
    list: async ({ q }) => q.startsWith("name='index.json'") ? { data: { files: [{ id: 'idx' }] } } : { data: { files: chunk } },
    get: async () => { allaLettura(state); return { data: JSON.stringify(indici[Math.min(letture++, indici.length - 1)]) }; }
  };
  stub('ipc/drive/auth.js', { driveState: { drive: { files } }, loadSavedTokens: () => true });
  stub('ipc/drive/fileOps.js', {
    getOrCreateFolder: async () => 'data', withDriveRetry: (fn) => fn(),
    asyncPool: async (n, items, fn) => { for (const i of items) await fn(i); },
    downloadFile: async (id, dest) => { scaricati.push(id); fs.writeFileSync(dest, 'x'); },
    uploadFile: async (percorso, nome) => {
      caricati.push({ nome, contenuto: nome === 'index.json' ? JSON.parse(fs.readFileSync(percorso, 'utf8')) : null });
    }
  });
  const { syncAttachmentsBidirectional } = require(path.join(OUT, 'ipc', 'drive', 'attachments.js'));
  return { state, sync: syncAttachmentsBidirectional };
}

function caricaConCartella(ws, flags, dbRemoti) {
  pulisciCache();
  const idElectron = require.resolve('electron');
  require.cache[idElectron] = { id: idElectron, filename: idElectron, loaded: true, exports: { shell: {} } };
  const impostazioni = { ...flags };
  const salvati = [];
  const caricati = [];
  stub('workspaceManager.js', { state: { workspacePath: ws }, initWorkspace: () => {}, getAllSettings: () => ({}),
    saveAllSettings: (s) => { salvati.push({ ...s }); Object.assign(impostazioni, s); },
    getActiveVaultFlags: () => ({ ...impostazioni }) });
  const files = {
    list: async ({ q, orderBy }) => {
      if (!q.startsWith("name='database_manoscritti.json'")) throw new Error('query inattesa: ' + q);
      const verso = orderBy === 'modifiedTime desc' ? -1 : 1;
      return { data: { files: [...dbRemoti].sort((a, b) => verso * a.modifiedTime.localeCompare(b.modifiedTime)) } };
    }
  };
  stub('ipc/drive/auth.js', { driveState: { drive: { files } }, loadSavedTokens: () => true,
    authenticateDrive: async () => {}, classifyDriveFolderError: () => null });
  stub('ipc/drive/fileOps.js', { getOrCreateFolder: async (nome) => nome === 'ArchiView' ? 'radice' : 'omonima',
    withDriveRetry: (fn) => fn(), uploadFile: async (...a) => { caricati.push(a); return 1; } });
  stub('ipc/loopbackServer.js', { avviaServerLoopback: async () => {} });
  const carica = (nome) => require(path.join(OUT, 'ipc', 'drive', nome));
  return { ...carica('vaultOps.js'), ...carica('sharing.js'), salvati, caricati };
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

    const ws5 = nuovoWorkspace({ manoscritti: [] });
    const vecchio = { id: 'vecchio', modifiedTime: '2026-10-01T00:00:00.000Z' };
    const recente = { id: 'recente', modifiedTime: '2026-10-05T00:00:00.000Z' };
    const nonCollegato = { isPersonalCloud: true, sharedVaultId: null };
    for (const [nome, azione] of [['syncToDrive', (v) => v.syncToDrive()], ['generateInviteCode', (v) => v.generateInviteCode()]]) {
      const v = caricaConCartella(ws5, nonCollegato, [recente]);
      await assert.rejects(() => azione(v), /CARTELLA_OMONIMA/, nome);
      assert.strictEqual(v.caricati.length, 0, nome);
      assert.ok(v.salvati.every(s => !s.sharedVaultId), nome + ': sharedVaultId non va salvato');
    }
    console.log('✅ Test 5: cartella omonima con DB → CARTELLA_OMONIMA, nulla caricato né salvato.');

    const riuso = caricaConCartella(ws5, nonCollegato, []);
    await riuso.syncToDrive();
    assert.strictEqual(riuso.caricati.length, 1);
    assert.strictEqual(riuso.caricati[0][2], 'omonima');
    assert.strictEqual(riuso.salvati.at(-1).sharedVaultId, 'omonima');
    console.log('✅ Test 6: cartella omonima senza DB → riusata.');

    const collegato = { isSharedVault: true, sharedVaultId: 'vault' };
    for (const [dbRemoti, parent] of [[[vecchio, recente], Date.parse(vecchio.modifiedTime)], [[recente], null]]) {
      const v = caricaConCartella(ws5, collegato, dbRemoti);
      await assert.rejects(() => v.syncToDrive(parent), /409_CONFLICT/, 'parent ' + parent);
      assert.strictEqual(v.caricati.length, 0);
    }
    console.log('✅ Test 7: 409 sul DB più recente, e senza parent con un DB già presente.');

    const primo = caricaConCartella(ws5, collegato, []);
    await primo.syncToDrive();
    assert.strictEqual(primo.caricati.length, 1);
    console.log('✅ Test 8: collegato, senza parent e senza DB → caricato.');

    const ws9 = nuovoWorkspace({ manoscritti: [{ id: 'm', allegati: [{ nome: 'A.txt' }] }] }, { 'A.txt': 'contenuto A' });
    const st = fs.statSync(path.join(ws9, 'allegati_manoscritti', 'A.txt'));
    const mappa9 = path.join(ws9, '.archiview-chunkmap.json');
    fs.writeFileSync(mappa9, JSON.stringify({ 'drive:A.txt': { mtimeMs: st.mtimeMs, size: st.size, valore: [H('9')] } }));
    const up9 = [];
    await assert.rejects(() => sincronizzaAllegati(ws9, [{}], up9), /sincronizza/i);
    assert.ok(!up9.some(u => u.nome === 'index.json'), 'indice non pubblicato senza il chunk');
    assert.deepStrictEqual(await sincronizzaAllegati(ws9, [{}], up9), { mancanti: [] });
    assert.ok(up9.some(u => u.nome === 'index.json'), 'la sync successiva ricalcola e pubblica');
    console.log('✅ Test 9: chunk assente in upload → errore, nessun indice, poi si riprende.');

    const ws10 = nuovoWorkspace({ manoscritti: [{ id: 'm', allegati: [{ nome: 'perso.jpg' }, { nome: 'iiif.jpg', remoto: true }] }] });
    assert.deepStrictEqual(await sincronizzaAllegati(ws10, [{}], []), { mancanti: ['perso.jpg'] });
    console.log('✅ Test 10: allegato né su disco né nell\'indice → in mancanti, IIIF escluso.');

    const altro = nuovoWorkspace({ manoscritti: [] });
    const ws11 = nuovoWorkspace({ manoscritti: [{ id: 'm', allegati: [{ nome: 'A.txt' }] }] }, { 'A.txt': 'contenuto A' });
    await sincronizzaAllegati(ws11, [{}], [], { allaLettura: (s) => { s.workspacePath = altro; } });
    assert.ok(fs.existsSync(path.join(ws11, '.archiview-chunkmap.json')), 'mappa nell\'archivio di partenza');
    assert.ok(!fs.existsSync(path.join(altro, '.archiview-chunkmap.json')), 'nulla nell\'archivio aperto dopo');
    const spostata = preparaSync(ws11, [{}], []);
    const attesa = spostata.sync();
    spostata.state.workspacePath = altro;
    await assert.rejects(attesa, /Archivio cambiato/);
    console.log('✅ Test 11: la sync resta legata all\'archivio di partenza.');

    const ws12 = nuovoWorkspace({ manoscritti: [{ id: 'm', allegati: [{ nome: 'x.bin' }] }] });
    const scaricati = [];
    await sincronizzaAllegati(ws12, [{ 'x.bin': [H('f')] }], [],
      { chunk: [{ id: 'uno', name: H('f') }, { id: 'due', name: H('f') }], scaricati });
    assert.deepStrictEqual(scaricati, ['uno']);
    console.log('✅ Test 12: chunk omonimi su Drive scaricati una volta sola.');

    for (const w of [ws, senzaDb, ws3, ws4, ws5, ws9, ws10, ws11, ws12, altro]) fs.rmSync(w, { recursive: true, force: true });
    console.log('Tutti i test driveSyncErrori passati con successo!');
  } finally {
    console.error = origErr;
    console.warn = origWarn;
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
