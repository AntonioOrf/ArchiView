const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const OUT = path.join(__dirname, '..', 'out', 'main');
const H_MIO = 'a'.repeat(64);
const H_COLLEGA = 'b'.repeat(64);
const H_ORFANO = 'c'.repeat(64);

function stub(rel, exports) {
  const id = require.resolve(path.join(OUT, rel));
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

function preparaWorkspace() {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'av-orfani-'));
  fs.writeFileSync(path.join(ws, 'database_manoscritti.json'),
    JSON.stringify({ manoscritti: [{ id: 'm1', allegati: [{ nome: 'mio.jpg' }] }] }));
  const allegati = path.join(ws, 'allegati_manoscritti');
  fs.mkdirSync(allegati);
  for (const f of ['mio.jpg', 'cestinato.jpg', 'vecchio.jpg']) fs.writeFileSync(path.join(allegati, f), f);
  fs.mkdirSync(path.join(ws, '.archiview'));
  fs.writeFileSync(path.join(ws, '.archiview', 'cestino.json'), JSON.stringify([
    { deletedAt: Date.now(), record: { id: 'm9', allegati: [{ nome: 'cestinato.jpg' }] }, cartella: '', da: '' }
  ]));
  return ws;
}

function driveFinto(remoto, indice = JSON.stringify({ 'mio.jpg': [H_MIO], 'collega.jpg': [H_COLLEGA], 'vecchio.jpg': [H_ORFANO] })) {
  const cestinati = [];
  const files = {
    list: async ({ q }) => {
      if (q.startsWith("name='index.json'")) return { data: { files: indice ? [{ id: 'idx' }] : [] } };
      if (q.startsWith("name='data'")) return { data: { files: [{ id: 'data' }] } };
      if (q.startsWith("name='database_manoscritti.json'")) return { data: { files: [{ id: 'db', modifiedTime: new Date().toISOString() }] } };
      if (q.startsWith("'data' in parents")) return { data: { files: [H_MIO, H_COLLEGA, H_ORFANO].map(h => ({ id: 'f-' + h, name: h })) } };
      throw new Error('query inattesa: ' + q);
    },
    get: async ({ fileId }) => {
      if (fileId === 'idx') return { data: indice };
      if (fileId === 'db') { if (typeof remoto === 'function') return remoto(); return { data: remoto }; }
      return { data: { id: fileId } };
    },
    update: async ({ fileId }) => { cestinati.push(fileId.slice(2)); return {}; }
  };
  return { drive: { files }, cestinati };
}

const nelCestinoDiSistema = [];
const idElectron = require.resolve('electron');
require.cache[idElectron] = { id: idElectron, filename: idElectron, loaded: true, exports: {
  shell: { trashItem: async (p) => { nelCestinoDiSistema.push(path.basename(p)); fs.rmSync(p); } } } };

async function pulisci(remoto, dopoAvvio = (ws) => {}) {
  for (const k of Object.keys(require.cache)) if (k.startsWith(OUT)) delete require.cache[k];
  const ws = preparaWorkspace();
  fs.writeFileSync(path.join(ws, 'allegati_manoscritti', 'grande.pdf.ab12cd34.part'), 'x');
  const finto = driveFinto(remoto);
  stub('workspaceManager.js', {
    state: { workspacePath: ws },
    getAllSettings: () => ({}), saveAllSettings: () => {},
    getActiveVaultFlags: () => ({ isSharedVault: true, sharedVaultId: 'vault' })
  });
  stub('ipc/drive/auth.js', {
    driveState: finto.drive ? { drive: finto.drive } : null,
    loadSavedTokens: () => true, authenticateDrive: async () => {},
    classifyDriveFolderError: () => null
  });
  stub('ipc/drive/fileOps.js', {
    getOrCreateFolder: async () => 'vault', withDriveRetry: (fn) => fn(),
    uploadFile: async () => Date.now()
  });
  const { cleanOrphanedAttachments } = require(path.join(OUT, 'ipc', 'drive', 'vaultOps.js'));
  await new Promise(r => setTimeout(r, 20));
  dopoAvvio(ws);
  const esito = await cleanOrphanedAttachments();
  const locali = fs.readdirSync(path.join(ws, 'allegati_manoscritti')).sort();
  fs.rmSync(ws, { recursive: true, force: true });
  return { esito, cestinati: finto.cestinati.sort(), locali };
}

async function puliziaNonCollegata() {
  for (const k of Object.keys(require.cache)) if (k.startsWith(OUT)) delete require.cache[k];
  const ws = preparaWorkspace();
  let cartelleChieste = 0;
  stub('workspaceManager.js', {
    state: { workspacePath: ws },
    getAllSettings: () => ({}), saveAllSettings: () => {},
    getActiveVaultFlags: () => ({ isPersonalCloud: true, sharedVaultId: null })
  });
  stub('ipc/drive/auth.js', { driveState: { drive: driveFinto({ manoscritti: [] }).drive }, loadSavedTokens: () => true,
    authenticateDrive: async () => {}, classifyDriveFolderError: () => null });
  stub('ipc/drive/fileOps.js', { getOrCreateFolder: async () => { cartelleChieste++; return 'vault'; },
    withDriveRetry: (fn) => fn(), uploadFile: async () => Date.now() });
  const { cleanOrphanedAttachments } = require(path.join(OUT, 'ipc', 'drive', 'vaultOps.js'));
  await new Promise(r => setTimeout(r, 20));
  nelCestinoDiSistema.length = 0;
  let errore = '';
  try { await cleanOrphanedAttachments(); } catch (e) { errore = e.message; }
  const locali = fs.readdirSync(path.join(ws, 'allegati_manoscritti')).sort();
  fs.rmSync(ws, { recursive: true, force: true });
  return { errore, locali, cartelleChieste };
}

async function syncAllegatiParte(impostazioni) {
  for (const k of Object.keys(require.cache)) if (k.startsWith(OUT)) delete require.cache[k];
  const ws = preparaWorkspace();
  let partita = false;
  stub('workspaceManager.js', {
    state: { workspacePath: ws, attachmentsDirPath: path.join(ws, 'allegati_manoscritti') },
    getAllSettings: () => impostazioni, saveAllSettings: () => {}, finestraPrincipale: () => null,
    getActiveVaultFlags: () => ({ isSharedVault: true, sharedVaultId: 'vault' })
  });
  stub('ipc/drive/auth.js', { driveState: {}, loadSavedTokens: () => true });
  stub('ipc/drive/fileOps.js', { getOrCreateFolder: async () => { partita = true; throw new Error('fermo qui'); } });
  const { syncAttachmentsBidirectional } = require(path.join(OUT, 'ipc', 'drive', 'attachments.js'));
  try { await syncAttachmentsBidirectional(); } catch (e) {}
  fs.rmSync(ws, { recursive: true, force: true });
  return partita;
}

const pausa = () => new Promise(r => setTimeout(r, 50));

function preparaConcorrenza({ indice, cestino } = {}) {
  for (const k of Object.keys(require.cache)) if (k.startsWith(OUT)) delete require.cache[k];
  const ws = preparaWorkspace();
  const finto = driveFinto({ manoscritti: [{ id: 'm2', allegati: [{ nome: 'collega.jpg' }, { nome: 'rotta.jpg' }] }] }, indice);
  const state = { workspacePath: ws, attachmentsDirPath: path.join(ws, 'allegati_manoscritti') };
  const caricati = [];
  let libera;
  const fermo = new Promise(r => { libera = r; });
  stub('workspaceManager.js', {
    state, getAllSettings: () => ({}), saveAllSettings: () => {}, finestraPrincipale: () => null,
    getActiveVaultFlags: () => ({ isSharedVault: true, sharedVaultId: 'vault' })
  });
  stub('ipc/drive/auth.js', { driveState: { drive: finto.drive }, loadSavedTokens: () => true,
    authenticateDrive: async () => {}, classifyDriveFolderError: () => null });
  stub('ipc/drive/fileOps.js', {
    getOrCreateFolder: async () => { await fermo; throw new Error('fermo qui'); },
    withDriveRetry: (fn) => fn(), uploadFile: async (...a) => { caricati.push(a[1]); return 1; }
  });
  if (cestino) stub('trash.js', { elencaCestino: async () => cestino(state) });
  const carica = (nome) => require(path.join(OUT, 'ipc', 'drive', nome));
  return { ws, state, finto, caricati, libera, ...carica('vaultOps.js'), ...carica('attachments.js') };
}

async function concorrenza() {
  nelCestinoDiSistema.length = 0;
  const a = preparaConcorrenza();
  await pausa();
  const cache = path.join(a.ws, '.archiview-chunks');
  const sync = a.syncAttachmentsBidirectional().catch(e => e.message);
  const pulizia = a.cleanOrphanedAttachments();
  await pausa();
  assert.deepStrictEqual(a.finto.cestinati, [], 'la pulizia aspetta la sync');
  assert.deepStrictEqual(nelCestinoDiSistema, []);
  assert.ok(fs.existsSync(cache), 'la cache della sync non va cancellata sotto');
  a.libera();
  assert.strictEqual(await sync, 'fermo qui', 'un errore della sync non blocca la pulizia');
  await pulizia;
  assert.deepStrictEqual(a.finto.cestinati, [H_ORFANO]);
  assert.ok(!fs.existsSync(cache));
  fs.rmSync(a.ws, { recursive: true, force: true });

  nelCestinoDiSistema.length = 0;
  const b = preparaConcorrenza();
  await pausa();
  const altro = preparaWorkspace();
  const syncB = b.syncAttachmentsBidirectional().catch(() => {});
  const puliziaB = assert.rejects(b.cleanOrphanedAttachments(), /Archivio cambiato/);
  await pausa();
  b.state.workspacePath = altro;
  b.libera();
  await syncB;
  await puliziaB;
  assert.deepStrictEqual(b.finto.cestinati, []);
  assert.deepStrictEqual(nelCestinoDiSistema, []);

  const c = preparaConcorrenza({ cestino: (state) => { state.workspacePath = altro; return []; } });
  await pausa();
  await assert.rejects(c.cleanOrphanedAttachments(), /Archivio cambiato/);
  assert.deepStrictEqual(c.finto.cestinati, []);
  assert.deepStrictEqual(nelCestinoDiSistema, []);
  for (const w of [b.ws, c.ws, altro]) fs.rmSync(w, { recursive: true, force: true });
}

async function indiceOstile() {
  const d = preparaConcorrenza({ indice: `{"mio.jpg":["${H_MIO}"],"collega.jpg":["${H_COLLEGA}"],"vecchio.jpg":["${H_ORFANO}"],"__proto__":["${H_ORFANO}"],"rotta.jpg":7}` });
  await pausa();
  await d.cleanOrphanedAttachments();
  assert.deepStrictEqual(d.finto.cestinati, [H_ORFANO]);
  assert.deepStrictEqual(d.caricati, ['index.json']);
  fs.rmSync(d.ws, { recursive: true, force: true });

  const e = preparaConcorrenza({ indice: null });
  await pausa();
  await e.cleanOrphanedAttachments();
  assert.deepStrictEqual(e.finto.cestinati, [], 'senza index.json non si cestina nulla');
  assert.deepStrictEqual(e.caricati, [], 'né si crea un indice');
  fs.rmSync(e.ws, { recursive: true, force: true });
}

(async () => {
  console.log('Running orfaniDrive tests...');
  const origErr = console.error;
  console.error = () => {};
  try {
    const remoto = { manoscritti: [{ id: 'm2', allegati: [{ nome: 'collega.jpg' }] }] };
    const r1 = await pulisci(remoto);
    assert.deepStrictEqual(r1.cestinati, [H_ORFANO], 'solo il chunk non usato né in locale né sul remoto va cestinato');
    console.log('✅ Test 1: gli allegati del DB remoto non vengono cestinati.');

    const r2 = await pulisci(() => { throw new Error('rete giù'); });
    assert.deepStrictEqual(r2.cestinati, [], 'DB remoto illeggibile: nessuna cestinazione');
    const r3 = await pulisci('{non è json');
    assert.deepStrictEqual(r3.cestinati, [], 'DB remoto corrotto: nessuna cestinazione');
    console.log('✅ Test 2: DB remoto illeggibile o corrotto → nessuna pulizia su Drive.');

    assert.deepStrictEqual(r1.locali, ['cestinato.jpg', 'grande.pdf.ab12cd34.part', 'mio.jpg'], 'gli allegati delle schede nel cestino non sono orfani');
    console.log('✅ Test 3: la pulizia locale conserva gli allegati del cestino.');

    nelCestinoDiSistema.length = 0;
    const r5 = await pulisci(remoto, (ws) => fs.writeFileSync(path.join(ws, 'allegati_manoscritti', 'appena_allegato.jpg'), 'n'));
    assert.deepStrictEqual(nelCestinoDiSistema, ['vecchio.jpg'], 'gli orfani locali vanno nel cestino di sistema');
    assert.ok(r5.locali.includes('appena_allegato.jpg'), 'un file creato dopo l\'avvio non è ancora un orfano');
    assert.strictEqual(r5.esito.deletedLocal, 1);
    console.log('✅ Test 5: orfani locali recuperabili, file nuovi e .part saltati.');

    const r6 = await puliziaNonCollegata();
    assert.match(r6.errore, /Archivio non collegato al Cloud/);
    assert.deepStrictEqual(nelCestinoDiSistema, []);
    assert.deepStrictEqual(r6.locali, ['cestinato.jpg', 'mio.jpg', 'vecchio.jpg']);
    assert.strictEqual(r6.cartelleChieste, 0, 'nessuna ricerca della cartella per nome');
    console.log('✅ Test 6: archivio non collegato → pulizia rifiutata, nulla toccato.');

    assert.strictEqual(await syncAllegatiParte({}), true, 'impostazione assente → la sync parte');
    assert.strictEqual(await syncAllegatiParte({ syncAttachments: false }), false, 'spenta → non parte');
    console.log('✅ Test 4: allegati Drive sincronizzati di default.');

    await concorrenza();
    console.log('✅ Test 7: la pulizia si accoda alla sync e resta sull\'archivio di partenza.');

    await indiceOstile();
    console.log('✅ Test 8: indice con voci ostili o assente.');
  } finally {
    console.error = origErr;
  }
  console.log('Tutti i test orfaniDrive passati con successo!');
})().catch((e) => { console.error(e); process.exit(1); });
