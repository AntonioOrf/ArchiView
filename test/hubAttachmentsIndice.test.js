const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const assert = require('assert');

const OUT = path.join(__dirname, '..', 'out', 'main');

function stub(rel, exports) {
  const id = require.resolve(path.join(OUT, rel));
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

const chiave = crypto.randomBytes(32);
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const cifra = (chiaro) => {
  const nonce = crypto.createHmac('sha256', chiave).update(sha(chiaro)).digest().subarray(0, 12);
  const c = crypto.createCipheriv('aes-256-gcm', chiave, nonce);
  return Buffer.concat([nonce, c.update(chiaro), c.final(), c.getAuthTag()]);
};

(async () => {
  console.log('Running hubAttachmentsIndice tests...');
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'av-hubatt-'));
  const attDir = path.join(ws, 'allegati_manoscritti');
  fs.mkdirSync(attDir);
  const contenuto = Buffer.from('contenuto allegato');
  const fileA = path.join(attDir, 'a.jpg');
  fs.writeFileSync(fileA, contenuto);
  const dbPath = path.join(ws, 'database_manoscritti.json');
  const scriviDb = (allegati) => fs.writeFileSync(dbPath, JSON.stringify({ manoscritti: [{ id: 'm1', lastModified: Date.now(), allegati }] }));
  scriviDb([{ nome: 'a.jpg' }]);

  const blob = cifra(contenuto);
  const hashes = [sha(blob)];

  const chiamate = [];
  const caricati = [];
  let caricaPermesso = false;
  let remoto = {
    selfMemberId: 'io',
    chunks: hashes.map(h => ({ hash: h, url: 'https://x/' + h, uploaderMemberId: 'io' })),
    files: [{ fileName: 'a.jpg', hashes, lastModified: 1000, deleted: true }]
  };
  let rispostaPost = {};
  const configBuona = { hubUrl: 'https://hub.example', repoId: 'r1', repoKey: 'k', encKey: chiave.toString('base64url') };
  let config = configBuona;
  stub('workspaceManager.js', {
    state: { workspacePath: ws, dataFilePath: dbPath, attachmentsDirPath: attDir },
    finestraPrincipale: () => null,
    loadHubConfig: () => config
  });
  stub('ipc/drive/auth.js', { loadSavedTokens: () => true });
  stub('ipc/drive/fileOps.js', {
    getOrCreateFolder: async () => 'cartella',
    uploadFileReturningId: async (_p, nome) => {
      if (!caricaPermesso) throw new Error('nessun upload atteso');
      caricati.push(nome);
      return 'mio-' + nome.slice(0, 4);
    },
    makeFilePublic: async () => {},
    asyncPool: (_n, arr, fn) => Promise.all(arr.map(fn))
  });
  stub('ipc/cloudCredentials.js', { GOOGLE_API_KEY: 'CHIAVE-API' });
  const hubClient = require(path.join(OUT, 'ipc', 'hubClient.js'));
  stub('ipc/hubClient.js', {
    ...hubClient,
    chiamataHub: async (_cfg, method, suffisso, opzioni = {}) => {
      chiamate.push({ method, suffisso, body: opzioni.body });
      if (method === 'GET') return { ok: true, status: 200, data: remoto };
      return { ok: true, status: 200, data: rispostaPost };
    }
  });

  const { syncHubAttachments } = require(path.join(OUT, 'ipc', 'hubAttachments.js'));
  const zitta = { log: console.log, error: console.error, warn: console.warn };
  const sincronizza = async () => {
    chiamate.length = 0;
    console.log = console.error = console.warn = () => {};
    try { return await syncHubAttachments(); } finally { Object.assign(console, zitta); }
  };
  const esito = await sincronizza();

  assert.deepStrictEqual(esito.errors, []);
  const post = chiamate.find(c => c.method === 'POST' && c.suffisso === '/attachments/index');
  assert.ok(post, 'l\'indice va ripubblicato');
  const voce = post.body.files.find(f => f.fileName === 'a.jpg');
  assert.ok(voce && !voce.deleted, 'la voce ripubblicata non è più deleted');
  assert.deepStrictEqual(voce.hashes, hashes);
  console.log('✅ Test 1: un allegato ripristinato torna nell\'indice condiviso, via chiamataHub.');

  caricaPermesso = true;
  remoto = {
    selfMemberId: 'io',
    chunks: hashes.map(h => ({ hash: h, url: 'https://x/' + h, uploaderMemberId: 'andato', uploaderRevocato: true })),
    files: [{ fileName: 'a.jpg', hashes, lastModified: Date.now() + 60000, deleted: false }]
  };
  assert.deepStrictEqual((await sincronizza()).errors, []);
  assert.deepStrictEqual(caricati, hashes, 'i chunk di un membro revocato si ricaricano sul proprio Drive');
  const ripresi = chiamate.find(c => c.method === 'POST').body.chunks;
  assert.deepStrictEqual(ripresi.map(c => c.driveFileId), hashes.map(h => 'mio-' + h.slice(0, 4)));
  assert.ok(ripresi.every(c => c.url.startsWith('https://drive.google.com/')), 'il Worker vuole comunque un url');
  assert.ok(!JSON.stringify(ripresi).includes('CHIAVE-API'), 'la chiave API non finisce nell\'indice');
  console.log('✅ Test 2: i chunk di un membro revocato tornano in carico a chi ha il file, senza chiave API nell\'indice.');

  caricaPermesso = false;
  const nostro = (fileHashes = hashes) => ({
    selfMemberId: 'io',
    chunks: hashes.map(h => ({ hash: h, url: 'https://x/' + h, uploaderMemberId: 'io' })),
    files: [{ fileName: 'a.jpg', hashes: fileHashes, lastModified: 1000, deleted: false }]
  });
  remoto = nostro(['f'.repeat(64)]);
  rispostaPost = { ok: true, ignorati: ['a.jpg'] };
  const { errors } = await sincronizza();
  assert.ok(errors.length === 1 && errors[0].includes('a.jpg'), 'la modifica rifiutata dall\'Hub si segnala');
  console.log('✅ Test 3: la modifica a un allegato altrui non passa in silenzio.');

  rispostaPost = {};
  remoto = nostro();
  remoto.chunks.push({ hash: 'e'.repeat(64), url: 'https://x/e', uploaderMemberId: 'io', eliminato: true });
  scriviDb([]);
  await sincronizza();
  assert.strictEqual(chiamate.find(c => c.method === 'POST')?.body.files[0].deleted, true, 'allegato tolto: voce eliminata');
  assert.deepStrictEqual(chiamate.filter(c => c.method === 'DELETE').map(c => c.suffisso), hashes.map(h => '/attachments/chunks/' + h));
  remoto = nostro();
  fs.rmSync(dbPath);
  await sincronizza();
  assert.deepStrictEqual(chiamate.map(c => c.method), ['GET'], 'database assente: niente si elimina dall\'indice');
  scriviDb([{ nome: 'a.jpg' }]);
  console.log('✅ Test 4: si elimina ciò che manca dal database, mai quando manca il database.');

  caricaPermesso = true;
  caricati.length = 0;
  remoto = { selfMemberId: 'io', chunks: [], files: [] };
  for (const encKey of [null, 'corta']) {
    config = { ...configBuona, encKey };
    const r = await sincronizza();
    assert.strictEqual(r.errors.length, 1);
    assert.match(r.errors[0], /condividerlo di nuovo/);
    assert.strictEqual(r.skippedUpload, false, 'non è un problema di accesso a Google');
    assert.deepStrictEqual(chiamate.map(c => c.method), ['GET']);
  }
  assert.deepStrictEqual(caricati, [], 'nessun allegato in chiaro su Drive');
  console.log('✅ Test 5: senza una chiave valida gli allegati non partono, e lo si dice.');

  const fetchVero = global.fetch;
  const richiesti = [];
  global.fetch = async (url) => { richiesti.push(String(url)); return new Response(blob); };
  try {
    fs.rmSync(fileA);
    remoto = nostro();
    remoto.chunks[0].driveFileId = 'id-drive_1';
    config = { ...configBuona, encKey: null, dbCifrato: true };
    const senza = await sincronizza();
    assert.strictEqual(senza.decryptFailed, 1);
    assert.strictEqual(fs.existsSync(fileA), false, 'un chunk cifrato non diventa un allegato');

    richiesti.length = 0;
    config = configBuona;
    assert.strictEqual((await sincronizza()).downloaded, 1);
    assert.deepStrictEqual(fs.readFileSync(fileA), contenuto);
    assert.deepStrictEqual(richiesti, ['https://www.googleapis.com/drive/v3/files/id-drive_1?alt=media&key=CHIAVE-API']);

    fs.rmSync(fileA);
    richiesti.length = 0;
    remoto.chunks[0] = { ...remoto.chunks[0], driveFileId: '../x?y=', url: 'https://drive.google.com/uc?export=download&id=vecchio' };
    assert.strictEqual((await sincronizza()).downloaded, 1);
    assert.deepStrictEqual(richiesti, ['https://drive.google.com/uc?export=download&id=vecchio'], 'un id non valido non entra in un URL');
  } finally {
    global.fetch = fetchVero;
  }
  console.log('✅ Test 6: l\'indirizzo del chunk lo costruisce il client; senza chiave non si salva il cifrato.');

  fs.rmSync(ws, { recursive: true, force: true });
  console.log('Tutti i test hubAttachmentsIndice passati con successo!');
})().catch((e) => { console.error(e); process.exit(1); });
