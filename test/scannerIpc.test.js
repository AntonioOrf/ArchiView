const path = require('path');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

const OUT = path.join(__dirname, '..', 'out', 'main');
const stub = (id, exports) => { require.cache[id] = { id, filename: id, loaded: true, exports }; };
const stubOut = (rel, exports) => stub(require.resolve(path.join(OUT, rel)), exports);

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'av-scanner-ipc-'));
const archivioA = path.join(base, 'Alfa_ArchiView');
const archivioB = path.join(base, 'Beta_ArchiView');
fs.mkdirSync(archivioA);
fs.mkdirSync(archivioB);

const canali = {};
const state = { workspacePath: archivioA };
let versione = '1.0.0';
let duranteLogin = () => {};
stub(require.resolve('electron'), {
  app: { getPath: () => path.join(base, 'userData'), getVersion: () => versione },
  ipcMain: { handle: (canale, fn) => { canali[canale] = fn; } },
  nativeImage: {}
});
stubOut('workspaceManager.js', { state, getAllSettings: () => ({ recentWorkspaces: [] }) });

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const PAGINA = Buffer.from('pagina');
const MIME = 'application/vnd.google-apps.folder';
let cartelle = [];
let scaricate = 0;
let reteRotta = false;

function cartella(idDrive, nome, archivio, extra = {}) {
  const id = extra.id || nome;
  const manifest = JSON.stringify({
    formato: 'archiview-scanner/lotto', versione: 1, id, creatoIl: '2026-12-22T10:00:00+01:00', archivio,
    destinazione: { tipo: 'nessuna' },
    pagine: [{ file: 'p0001.png', sha256: sha(PAGINA), byte: PAGINA.length, modalita: 'documento' }]
  });
  const file = [{ id: idDrive + '-m', name: 'lotto.json', size: String(manifest.length), testo: manifest }];
  if (!extra.senzaPagina) file.push({ id: idDrive + '-p', name: 'p0001.png', size: String(PAGINA.length), testo: extra.pagina || PAGINA });
  return { id: idDrive, name: nome, file };
}
const tuttiIFile = () => cartelle.flatMap(c => c.file.map(f => ({ ...f, parents: [c.id] })));
const drive = {
  files: {
    list: async ({ q }) => {
      if (q.includes("name='lotto.json'")) return { data: { files: tuttiIFile().filter(f => f.name === 'lotto.json') } };
      if (q.includes(`mimeType='${MIME}'`)) return { data: { files: cartelle } };
      const padre = /'([^']+)' in parents/.exec(q)[1];
      return { data: { files: cartelle.find(c => c.id === padre).file } };
    },
    get: async ({ fileId }) => ({ data: Buffer.from(tuttiIFile().find(f => f.id === fileId).testo) }),
    update: async ({ fileId }) => { cartelle = cartelle.filter(c => c.id !== fileId); return {}; }
  }
};
stubOut('ipc/drive/auth.js', { driveState: { drive }, authenticateDrive: async () => { await duranteLogin(); }, loadSavedTokens: () => ({}) });
stubOut('ipc/drive/fileOps.js', {
  getOrCreateFolder: async () => 'lotti', withDriveRetry: (fn) => fn(), escapeDriveQuery: (s) => s,
  downloadFile: async (id, dest) => {
    scaricate++;
    if (reteRotta) throw new Error('ECONNRESET');
    fs.writeFileSync(dest, tuttiIFile().find(f => f.id === id).testo);
  }
});

require(path.join(OUT, 'ipc', 'scannerIpc.js')).setupScannerIpc();
const evento = { sender: { isDestroyed: () => true } };
const chiama = (canale, ...args) => canali[canale](evento, ...args);
const ricevi = (riprova) => chiama('scanner-ricevi-drive', riprova);
const qui = async () => (await chiama('scanner-controlla-drive')).qui.map(l => l.id);
const inArrivo = (archivio, id) => fs.existsSync(path.join(archivio, '.archiview', 'scanner', 'arrivo', id, 'lotto.json'));

(async () => {
  console.log('Running scannerIpc tests...');
  const avvisoVero = console.warn;
  console.warn = () => {};

  const lottoA = '20261222-100000-aaaa';
  const lottoB = '20261222-100000-bbbb';
  cartelle = [cartella('fa', lottoA, 'Alfa'), cartella('fb', lottoB, 'Beta')];
  duranteLogin = () => { state.workspacePath = archivioB; };
  let r = await ricevi();
  duranteLogin = () => {};
  assert.deepStrictEqual([r.ricevuti, r.altroArchivio], [[lottoA], [lottoB]], 'SC3: vale l\'archivio aperto all\'inizio');
  assert.ok(inArrivo(archivioA, lottoA));
  assert.ok(!inArrivo(archivioA, lottoB));

  state.workspacePath = archivioA;
  const parcheggiato = path.join(base, 'userData', 'scanner', 'parcheggio', '20261222-110000-park');
  fs.mkdirSync(parcheggiato, { recursive: true });
  const c = cartella('x', '20261222-110000-park', 'Alfa');
  for (const f of c.file) fs.writeFileSync(path.join(parcheggiato, f.name), f.testo);
  cartelle = [];
  const controllo = chiama('scanner-controlla-drive');
  state.workspacePath = archivioB;
  assert.strictEqual((await controllo).importati, 1);
  assert.ok(inArrivo(archivioA, '20261222-110000-park'), 'SC3: il parcheggio entra nell\'archivio che l\'ha chiesto');
  assert.ok(!inArrivo(archivioB, '20261222-110000-park'));

  state.workspacePath = archivioA;
  const rotto = '20261222-120000-rott';
  cartelle = [cartella('fr', rotto, 'Alfa', { pagina: Buffer.from('guasta') })];
  scaricate = 0;
  assert.deepStrictEqual(await qui(), [rotto]);
  r = await ricevi(false);
  assert.deepStrictEqual(r.falliti.map(f => f.codice), ['sha256_diverso']);
  assert.deepStrictEqual(await qui(), [], 'SC5: un lotto rifiutato non fa ripartire la ricezione');
  r = await ricevi(false);
  assert.deepStrictEqual([r.falliti, scaricate], [[], 1], 'SC5: e non si riscarica');

  const buono = '20261222-130000-buon';
  cartelle.push(cartella('fg', buono, 'Alfa'));
  r = await ricevi(false);
  assert.deepStrictEqual([r.ricevuti, scaricate], [[buono], 2]);
  assert.deepStrictEqual(await qui(), [], 'SC5: resta ricordato dopo altre ricezioni');

  r = await ricevi(true);
  assert.deepStrictEqual([r.falliti.length, scaricate], [1, 3], 'SC5: a mano si ritenta');
  versione = '1.0.1';
  assert.deepStrictEqual(await qui(), [rotto], 'SC5: dopo un aggiornamento si ritenta');
  await ricevi(false);
  assert.deepStrictEqual(await qui(), []);

  cartelle = [cartella('fr2', rotto, 'Alfa')];
  assert.deepStrictEqual(await qui(), [rotto], 'SC5: stesso nome ma cartella nuova');
  assert.deepStrictEqual((await ricevi(false)).ricevuti, [rotto]);

  const manca = '20261222-140000-manc';
  const copia = '20261222-150000-copi';
  const lento = '20261222-160000-lent';
  cartelle = [cartella('fm', manca, 'Alfa', { senzaPagina: true }), cartella('fc', 'Copia di ' + copia, 'Alfa', { id: copia })];
  r = await ricevi(false);
  assert.strictEqual(r.falliti.length, 2);
  assert.deepStrictEqual(await qui(), [], 'SC5: pagina assente e cartella dal nome sbagliato');
  const rifiutati = async () => (await chiama('scanner-controlla-drive')).nonRicevuti;
  assert.deepStrictEqual(await rifiutati(), [
    { id: manca, codice: 'pagina_non_scaricata' },
    { id: 'Copia di ' + copia, codice: 'id_non_valido' }
  ]);
  cartelle.push(cartella('fu', '20261222-170000-unno', 'Alfa'));
  const erroreVero = console.error;
  console.error = () => {};
  assert.strictEqual((await chiama('scanner-scarta-drive', '20261222-170000-unno')).error, 'lotto_sconosciuto', 'si scarta solo ciò che è stato rifiutato');
  assert.strictEqual((await chiama('scanner-scarta-drive', { id: manca })).success, false);
  console.error = erroreVero;
  assert.strictEqual(cartelle.length, 3);
  assert.deepStrictEqual(await chiama('scanner-scarta-drive', manca), { success: true });
  assert.deepStrictEqual(cartelle.map(x => x.id), ['fc', 'fu']);
  assert.deepStrictEqual((await rifiutati()).map(n => n.id), ['Copia di ' + copia]);
  const futura = cartella('fv', '20261222-180000-futu', 'Alfa');
  futura.file[0].testo = futura.file[0].testo.replace('"versione":1', '"versione":99');
  cartelle = [futura];
  await ricevi(false);
  assert.deepStrictEqual(await rifiutati(), [{ id: '20261222-180000-futu', codice: 'versione_futura' }]);
  cartelle = [];
  assert.deepStrictEqual(await rifiutati(), [], 'tolto a mano da Drive: non si elenca più');
  cartelle = [cartella('fl', lento, 'Alfa')];
  reteRotta = true;
  assert.strictEqual((await ricevi(false)).falliti.length, 1);
  reteRotta = false;
  assert.deepStrictEqual(await qui(), [lento], 'SC5: un errore di rete non è definitivo');
  assert.deepStrictEqual((await ricevi(false)).ricevuti, [lento]);

  console.warn = avvisoVero;
  console.log('✓ scannerIpc: archivio fissato all\'inizio, lotti rifiutati ricordati');
})().catch(e => { console.error(e); process.exit(1); });
