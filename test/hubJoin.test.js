const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const assert = require('assert');

const OUT = path.join(__dirname, '..', 'out', 'main');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'av-hubjoin-'));

function stub(id, exports) {
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

const canali = {};
const cloni = [];
let clonaRiesce = true;
let config = null;
let url = '';
stub(require.resolve('electron'), { ipcMain: { handle: (nome, fn) => { canali[nome] = fn; } } });
stub(require.resolve(path.join(OUT, 'workspaceManager.js')), {
  loadHubConfig: () => config, loadHubConfigPubblica: () => ({}), saveHubConfig: (c) => { config = c; return true; }
});
stub(require.resolve(path.join(OUT, 'ipc', 'workspaceIpc.js')), {
  clonaWorkspace: (...a) => { cloni.push(a); return clonaRiesce; }
});
const nonScelta = path.join(base, 'non-scelta');
fs.mkdirSync(nonScelta);
stub(require.resolve(path.join(OUT, 'ipc', 'basiArchivio.js')), { baseApprovata: (p) => p !== nonScelta });
stub(require.resolve(path.join(OUT, 'ipc', 'hubAttachments.js')), { syncHubAttachments: async () => ({}) });
stub(require.resolve(path.join(OUT, 'ipc', 'cloudCredentials.js')), {
  get HUB_URL() { return url; }, HUB_CREATE_SECRET: 'segreto-crea', PUSHER_KEY: '', PUSHER_CLUSTER: ''
});

const { codificaInvito, generaEncKey } = require(path.join(OUT, 'ipc', 'hubClient.js'));

(async () => {
  console.log('Running hubJoin tests...');
  const visti = [];
  let risposte = {};
  const server = http.createServer((req, res) => {
    visti.push({ m: `${req.method} ${req.url}`, chiave: (req.headers.authorization || '').replace('Bearer ', ''), segreto: req.headers['x-create-secret'] });
    const [stato, corpo, intestazioni] = risposte[`${req.method} ${req.url}`] || [404, { error: 'Not found' }];
    res.writeHead(stato, { 'Content-Type': 'application/json', ...intestazioni });
    res.end(JSON.stringify(corpo));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;
  const origErr = console.error;
  console.error = () => {};
  try {
    require(path.join(OUT, 'ipc', 'hubIpc.js')).setupHubIpc();
    const invito = codificaInvito({ hubUrl: url, repoId: 'r1', memberKey: 'codice', encKey: generaEncKey(), pusherKey: '', pusherCluster: '', name: 'Fondo' });
    const unisciti = (cartella = base) => canali['hub-join'](null, invito, cartella);
    const RISCATTO = 'POST /api/repos/r1/members/redeem', PULL = 'GET /api/repos/r1/pull';
    const db = { nomeArchivio: 'Fondo', manoscritti: [{ id: 'a' }] };

    const file = path.join(base, 'file.txt');
    fs.writeFileSync(file, '');
    for (const cartella of [path.join(base, 'manca'), file, '', null, nonScelta]) {
      assert.strictEqual((await unisciti(cartella)).ok, false);
    }
    assert.deepStrictEqual(visti, [], 'cartella non valida: l\'invito non si consuma');

    risposte = { [RISCATTO]: [200, { memberKey: 'definitiva' }], [PULL]: [200, { version: 3, database: db }] };
    assert.strictEqual((await unisciti()).ok, true);
    assert.deepStrictEqual(visti.map((v) => [v.m, v.chiave]), [[RISCATTO, 'codice'], [PULL, 'definitiva']]);
    assert.strictEqual(cloni[0][2].repoKey, 'definitiva', 'nell\'archivio va la chiave nuova');
    console.log('✅ Test 1: prima la cartella, poi il riscatto, poi il pull con la chiave nuova.');

    risposte[RISCATTO] = [200, { giaDefinitiva: true }];
    assert.strictEqual((await unisciti()).ok, true);
    assert.strictEqual(cloni[1][2].repoKey, 'codice');
    console.log('✅ Test 2: invito creato prima del deploy, la sua chiave resta valida.');

    risposte[RISCATTO] = [200, { memberKey: 'definitiva' }];
    clonaRiesce = false;
    assert.match((await unisciti()).error, /nuovo invito/);
    clonaRiesce = true;
    risposte[PULL] = [500, { error: 'guasto' }];
    assert.match((await unisciti()).error, /nuovo invito/);
    risposte[PULL] = [200, { version: 3, database: {} }];
    const prima = cloni.length;
    assert.strictEqual((await unisciti()).ok, false);
    assert.strictEqual(cloni.length, prima, 'un database vuoto non diventa un archivio');
    console.log('✅ Test 3: dopo il riscatto ogni errore dice di chiedere un nuovo invito.');

    risposte[RISCATTO] = [403, { error: 'Invito scaduto: chiedi al proprietario un nuovo invito.' }];
    assert.match((await unisciti()).error, /scaduto/);
    risposte[RISCATTO] = [401, { error: 'x' }];
    assert.match((await unisciti()).error, /già usato/);
    console.log('✅ Test 4: invito scaduto o già usato.');

    config = { hubUrl: url, repoId: 'r1', repoKey: 'k', encKey: null };
    risposte = { 'GET /api/repos/r1/versions/2': [200, { version: 2, database: {} }], 'GET /api/repos/r1/pull': [200, { version: 0, database: {} }] };
    assert.strictEqual((await canali['hub-version'](null, 2)).ok, false, 'versione > 0 vuota rifiutata');
    assert.strictEqual((await canali['hub-pull'](null)).ok, true, 'la versione 0 è vuota per davvero');
    console.log('✅ Test 5: un database vuoto per una versione > 0 è rifiutato.');

    visti.length = 0;
    risposte = { 'POST /api/repos': [307, {}, { Location: '/altrove' }] };
    assert.strictEqual((await canali['hub-create-repo'](null, 'x', db)).ok, false);
    assert.strictEqual(visti[0].segreto, 'segreto-crea');
    assert.ok(!visti.some((v) => v.m.endsWith('/altrove')), 'redirect seguito col segreto di creazione');
    console.log('✅ Test 6: la creazione non segue i redirect.');

    visti.length = 0;
    risposte = { 'POST /api/repos/r1/push': [200, { version: 4 }] };
    const invia = () => canali['hub-push'](null, 3, db);
    for (const encKey of [null, '', 'corta']) {
      config = { hubUrl: url, repoId: 'r1', repoKey: 'k', encKey, role: 'owner' };
      const r = await invia();
      assert.strictEqual(r.ok, false);
      assert.match(r.error, /condividerlo di nuovo/);
    }
    config = { hubUrl: url, repoId: 'r1', repoKey: 'k', encKey: null, role: 'member', dbCifrato: true };
    assert.match((await invia()).error, /Chiedi al proprietario un nuovo invito/);
    assert.deepStrictEqual(visti, [], 'senza chiave non parte nessuna richiesta');
    config = { hubUrl: url, repoId: 'r1', repoKey: 'k', encKey: generaEncKey() };
    assert.strictEqual((await invia()).ok, true);
    assert.strictEqual(config.dbCifrato, true);
    console.log('✅ Test 7: senza una chiave valida il database non parte.');
    console.log('Tutti i test hubJoin passati con successo!');
  } finally {
    console.error = origErr;
    server.close();
    server.closeAllConnections();
    fs.rmSync(base, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
