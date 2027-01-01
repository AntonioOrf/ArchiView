const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const assert = require('assert');

const OUT = path.join(__dirname, '..', 'out', 'main');
function stub(id, exports) {
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'av-conflitto-'));
const ws = path.join(base, 'ws');
fs.mkdirSync(ws);
const NOSTRO = JSON.stringify({ manoscritti: [{ id: 'nostra' }] });
fs.writeFileSync(path.join(ws, 'database_manoscritti.json'), NOSTRO);

let revisioni = [];
let durante = null;
let dopo = null;
let leggibile = true;
let elencoRotto = false;
let pull = async () => ({ data: { files: [] } });
const aggiungi = (contenuto) => revisioni.push({ id: 'rev' + (revisioni.length + 1), md5Checksum: md5(contenuto), contenuto });
const testa = () => revisioni.at(-1);
const files = {
  list: async (r) => pull(r),
  get: async () => ({ data: { id: 'vault', ownedByMe: false } }),
  update: async ({ media }) => { aggiungi(String(media.body)); return { data: {} }; }
};
const revisions = {
  list: async () => {
    if (elencoRotto) throw new Error('403 revisioni');
    return { data: { revisions: revisioni.map(({ id, md5Checksum }) => ({ id, md5Checksum })) } };
  },
  get: async ({ revisionId }) => {
    if (!leggibile) throw Object.assign(new Error('cannot be downloaded'), { code: 403 });
    return { data: revisioni.find((r) => r.id === revisionId).contenuto };
  }
};
const salvate = [];
const state = { workspacePath: ws, mainWindow: null };
stub(require.resolve('electron'), { shell: {} });
stub(require.resolve(path.join(OUT, 'workspaceManager.js')), {
  state, initWorkspace: (p) => { state.workspacePath = p; }, getAllSettings: () => ({}), saveAllSettings: (s) => salvate.push(s),
  getActiveVaultFlags: () => ({ isSharedVault: true, sharedVaultId: 'vault' })
});
stub(require.resolve(path.join(OUT, 'ipc', 'drive', 'auth.js')), {
  driveState: { drive: { files, revisions } }, loadSavedTokens: () => true, authenticateDrive: async () => {}, classifyDriveFolderError: () => null
});
stub(require.resolve(path.join(OUT, 'ipc', 'drive', 'fileOps.js')), {
  getOrCreateFolder: async () => 'vault', withDriveRetry: (fn) => fn(),
  uploadFile: async (locale) => {
    if (durante) aggiungi(durante);
    aggiungi(fs.readFileSync(locale, 'utf8'));
    if (dopo) aggiungi(dopo);
    return 7000;
  }
});
const { syncToDrive } = require(path.join(OUT, 'ipc', 'drive', 'vaultOps.js'));
const { joinByFolderId } = require(path.join(OUT, 'ipc', 'drive', 'sharing.js'));

(async () => {
  console.log('Running driveConflitto tests...');
  const { warn, error } = console;
  console.warn = console.error = () => {};
  const prepara = () => {
    revisioni = []; durante = dopo = null; leggibile = true; elencoRotto = false;
    aggiungi('BASE');
    pull = async () => ({ data: { files: [{ id: 'db', modifiedTime: new Date(5000).toISOString(), headRevisionId: testa().id }] } });
  };
  try {
    prepara();
    assert.strictEqual(await syncToDrive(5000), 7000);
    assert.strictEqual(testa().contenuto, NOSTRO);
    console.log('✅ Test 1: nessuno in mezzo, l\'invio riesce.');

    prepara();
    durante = 'COLLEGA';
    await assert.rejects(syncToDrive(5000), /409_CONFLICT/);
    assert.strictEqual(testa().contenuto, 'COLLEGA', 'la versione del collega torna quella corrente');
    console.log('✅ Test 2: un collega ha salvato fra controllo e invio: la sua versione torna, poi si uniscono.');

    prepara();
    durante = 'COLLEGA';
    leggibile = false;
    await assert.rejects(syncToDrive(5000), /VERSIONE_SOVRASCRITTA/);
    console.log('✅ Test 3: versione del collega non rileggibile: lo si dice.');

    prepara();
    dopo = 'COLLEGA DOPO';
    assert.strictEqual(await syncToDrive(5000), 7000);
    assert.strictEqual(testa().contenuto, 'COLLEGA DOPO', 'chi arriva dopo di noi non si tocca');
    prepara();
    durante = NOSTRO;
    assert.strictEqual(await syncToDrive(5000), 7000, 'un nostro invio ripetuto non è un conflitto');
    prepara();
    elencoRotto = true;
    assert.strictEqual(await syncToDrive(5000), 7000, 'senza elenco delle revisioni l\'invio resta valido');
    console.log('✅ Test 4: nessun falso conflitto.');

    const unisciti = async (nome) => {
      salvate.length = 0;
      assert.strictEqual(await joinByFolderId('vault', nome, base, null), true);
      return salvate.find((s) => 'primoScaricamentoFallito' in s)?.primoScaricamentoFallito;
    };
    pull = async () => { throw new Error('rete assente'); };
    assert.match(await unisciti('Senza rete'), /rete assente/);
    pull = async () => ({ data: { files: [] } });
    assert.match(await unisciti('Senza database'), /DB_DRIVE_ASSENTE/);
    pull = async () => ({ data: { files: [{ id: 'db', modifiedTime: new Date(5000).toISOString() }] } });
    files.get = async ({ alt }) => ({ data: alt ? { manoscritti: [{ id: 'x' }] } : { ownedByMe: false } });
    assert.strictEqual(await unisciti('Buono'), undefined);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(base, 'Buono', 'database_manoscritti.json'), 'utf8')).manoscritti, [{ id: 'x' }]);
    console.log('✅ Test 5: se il primo scaricamento fallisce, l\'errore arriva all\'interfaccia.');
    console.log('Tutti i test driveConflitto passati con successo!');
  } finally {
    Object.assign(console, { warn, error });
    fs.rmSync(base, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
