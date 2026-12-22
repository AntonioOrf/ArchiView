const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');
const { EventEmitter } = require('events');

const OUT = path.join(__dirname, '..', 'out', 'main');

function stub(id, exports) {
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

const canali = {};
const inviati = [];
const archivioA = fs.mkdtempSync(path.join(os.tmpdir(), 'av-dbipc-a-'));
const archivioB = fs.mkdtempSync(path.join(os.tmpdir(), 'av-dbipc-b-'));
const fileDi = (archivio) => path.join(archivio, 'database_manoscritti.json');
const state = {
  workspacePath: archivioA,
  dataFilePath: fileDi(archivioA),
  mainWindow: { isDestroyed: () => false, webContents: { send: (canale) => inviati.push(canale) } }
};
const apri = (archivio) => { state.workspacePath = archivio; state.dataFilePath = fileDi(archivio); };

stub(require.resolve('electron'), { ipcMain: { handle: (canale, fn) => { canali[canale] = fn; } } });
stub(require.resolve(path.join(OUT, 'workspaceManager.js')), { state });
stub(require.resolve(path.join(OUT, 'snapshots.js')), { forseCreaSnapshotAutomatico: async () => {} });

const watchVero = fs.watch;
const osservatori = [];
fs.watch = (percorso, ascolta) => {
  const w = new EventEmitter();
  w.percorso = percorso;
  w.ascolta = ascolta;
  w.chiuso = false;
  w.close = () => { w.chiuso = true; };
  osservatori.push(w);
  return w;
};

const { setupDatabaseIpc } = require(path.join(OUT, 'ipc', 'databaseIpc.js'));
setupDatabaseIpc();

const chiama = (canale, ...args) => canali[canale]({}, ...args);
const db = (segnatura) => JSON.stringify({ cartelle: [], manoscritti: [{ id: 'm1', segnatura }] });
const attendi = (ms) => new Promise(r => setTimeout(r, ms));
const ultimo = () => osservatori[osservatori.length - 1];

(async () => {
  console.log('Running databaseIpc tests...');

  fs.writeFileSync(fileDi(archivioB), db('di B'));
  assert.deepStrictEqual(await chiama('salva-dati', db('di A'), archivioA), { success: true });
  assert.deepStrictEqual(await chiama('salva-dati-base', { v: 2 }, archivioA), { success: true });
  apri(archivioB);
  const erroreVero = console.error;
  console.error = () => {};
  try {
    assert.strictEqual((await chiama('salva-dati', db('di A, tardi'), archivioA)).success, false);
    assert.strictEqual((await chiama('salva-dati', db('senza archivio'))).success, false);
    assert.strictEqual((await chiama('salva-dati-base', { v: 2 }, archivioA)).success, false);
  } finally {
    console.error = erroreVero;
  }
  assert.strictEqual(fs.readFileSync(fileDi(archivioB), 'utf8'), db('di B'), 'il DB di B resta intatto');
  assert.strictEqual(fs.existsSync(path.join(archivioB, '.archiview-base.json')), false);
  console.log('✅ Test 1: cambiato archivio, i salvataggi di quello vecchio sono rifiutati.');

  apri(archivioA);
  await chiama('leggi-dati');
  await attendi(250);
  inviati.length = 0;
  let w = ultimo();
  const tmp = fileDi(archivioA) + '.esterno';
  fs.writeFileSync(tmp, db('scritto fuori'));
  fs.renameSync(tmp, fileDi(archivioA));
  w.ascolta('rename');
  await attendi(300);
  assert.deepStrictEqual(inviati, ['database-modificato-esterno']);
  assert.strictEqual(w.chiuso, true);
  assert.notStrictEqual(ultimo(), w, 'il watcher è riagganciato al file nuovo');
  console.log('✅ Test 2: una sostituzione con rename si vede e il watcher si riaggancia.');

  await chiama('leggi-dati');
  await chiama('salva-dati', db('scritto da noi'), archivioA);
  inviati.length = 0;
  ultimo().ascolta('rename');
  await attendi(300);
  assert.deepStrictEqual(inviati, []);
  console.log('✅ Test 3: il rename di un salvataggio proprio non è un cambiamento esterno.');

  w = ultimo();
  fs.renameSync(fileDi(archivioA), tmp);
  console.error = () => {};
  try { w.emit('error', Object.assign(new Error('EPERM'), { code: 'EPERM' })); } finally { console.error = erroreVero; }
  assert.strictEqual(w.chiuso, true);
  await attendi(2300);
  assert.strictEqual(ultimo(), w, 'finché il file manca non si riaggancia');
  fs.writeFileSync(fileDi(archivioA), db('tornato, cambiato'));
  await attendi(2300);
  assert.notStrictEqual(ultimo(), w);
  assert.deepStrictEqual(inviati, ['database-modificato-esterno']);
  console.log('✅ Test 4: un errore del watcher non fa cadere il main, e al ritorno del file ci si riaggancia.');
  console.log('Tutti i test databaseIpc passati con successo!');
})().catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => {
    fs.watch = watchVero;
    for (const d of [archivioA, archivioB]) fs.rmSync(d, { recursive: true, force: true });
  });
