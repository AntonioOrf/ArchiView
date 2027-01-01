const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const google = require('@googleapis/drive');

const OUT = path.join(__dirname, '..', 'out', 'main');
const driveState = { drive: null };
const stub = (rel, exports) => {
  const id = require.resolve(path.join(OUT, rel));
  require.cache[id] = { id, filename: id, loaded: true, exports };
};
stub('ipc/drive/auth.js', { driveState, loadSavedTokens: () => true });
stub('workspaceManager.js', { state: {} });
const { getDriveRevision } = require(path.join(OUT, 'ipc', 'drive', 'revisions.js'));
const { withDriveRetry, uploadFileReturningId, downloadFile } = require(path.join(OUT, 'ipc', 'drive', 'fileOps.js'));

(async () => {
  const richieste = [];
  let risposte = [];
  const server = http.createServer((req, res) => {
    const pezzi = [];
    req.on('data', (c) => pezzi.push(c));
    req.on('end', () => {
      richieste.push({ metodo: req.method, url: req.url, corpo: Buffer.concat(pezzi), auth: req.headers.authorization });
      const { stato, corpo, tipo = 'application/json', intestazioni = {} } = risposte.shift();
      res.writeHead(stato, { 'Content-Type': tipo, ...intestazioni });
      res.end(corpo);
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const rootUrl = `http://127.0.0.1:${server.address().port}/`;
  const oauth = new google.auth.OAuth2('id', 'segreto', 'http://127.0.0.1');
  oauth.setCredentials({ access_token: 'finto', expiry_date: Date.now() + 3_600_000 });
  driveState.drive = google.drive({ version: 'v3', auth: oauth, rootUrl, retry: false });
  const errore = (motivo) => JSON.stringify({ error: { code: 403, message: motivo, errors: [{ reason: motivo }] } });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-driveclient-'));

  try {
    risposte = [{ stato: 404, corpo: errore('notFound') }];
    await assert.rejects(driveState.drive.files.get({ fileId: 'x' }), (e) => {
      assert.strictEqual(e.response.status, 404);
      assert.strictEqual(e.response.data.error.errors[0].reason, 'notFound');
      return true;
    });
    console.log('✅ Test 1: un errore HTTP porta stato e motivo dove il codice li legge.');

    risposte = [{ stato: 403, corpo: errore('userRateLimitExceeded'), intestazioni: { 'Retry-After': '1' } }, { stato: 200, corpo: '{"id":"x"}' }];
    richieste.length = 0;
    const inizio = Date.now();
    const r = await withDriveRetry(() => driveState.drive.files.get({ fileId: 'x' }), 3, 1);
    assert.strictEqual(r.data.id, 'x');
    assert.strictEqual(richieste.length, 2);
    assert.strictEqual(richieste[0].auth, 'Bearer finto');
    assert.ok(Date.now() - inizio >= 950, 'si aspetta quanto chiede Drive');
    console.log('✅ Test 2: il limite di frequenza si riprova dopo l\'attesa chiesta da Drive.');

    risposte = ['application/json', 'application/octet-stream'].map((tipo) => ({ stato: 200, corpo: '{"manoscritti":[]}', tipo }));
    for (const tipo of ['json', 'binario']) {
      assert.deepStrictEqual(await getDriveRevision('x', 'r'), { manoscritti: [] }, 'revisione ' + tipo);
    }

    const file = path.join(dir, 'a.bin');
    fs.writeFileSync(file, 'contenuto da caricare');
    risposte = [{ stato: 200, corpo: '{"id":"nuovo"}' }];
    richieste.length = 0;
    assert.strictEqual(await uploadFileReturningId(file, 'a.bin', 'cartella'), 'nuovo');
    assert.ok(richieste[0].corpo.includes('contenuto da caricare') && richieste[0].corpo.includes('"cartella"'));
    console.log('✅ Test 3: caricamento a flusso con nome e cartella.');

    const giu = path.join(dir, 'giu.bin');
    risposte = [{ stato: 200, corpo: 'contenuto scaricato', tipo: 'application/octet-stream' }];
    await downloadFile('x', giu);
    assert.strictEqual(fs.readFileSync(giu, 'utf8'), 'contenuto scaricato');
    console.log('✅ Test 4: scaricamento su disco.');
  } finally {
    await new Promise((r) => { server.close(r); server.closeAllConnections(); });
  }

  await assert.rejects(driveState.drive.files.get({ fileId: 'x' }), (e) => {
    assert.ok(/ECONNREFUSED|ECONNRESET/.test(`${e.code} ${e.message} ${e.cause && e.cause.code}`), 'senza rete il codice si riconosce: ' + e.message);
    return true;
  });
  console.log('✅ Test 5: rete assente riconoscibile.');
  fs.rmSync(dir, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
