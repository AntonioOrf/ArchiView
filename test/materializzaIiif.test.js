const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const crypto = require('crypto');

const OUT = path.join(__dirname, '..', 'out', 'main');

function stub(file, exports) {
  const id = require.resolve(path.join(OUT, file));
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-iiif-'));
let scaricato = Buffer.from('carta dal server');
stub('workspaceManager.js', { state: { attachmentsDirPath: dir } });
stub('iiif/imageCache.js', {
  MAX_IMMAGINE: 1024,
  urlAmmesso: () => true,
  leggiDallaCache: async () => ({ dati: scaricato, mime: 'image/jpeg' })
});

const { materializza } = require(path.join(OUT, 'iiif', 'materialize.js'));
const una = async () => (await materializza([{ nome: 'c1.jpg', url: 'https://example.org/c1.jpg' }])).risultati[0];

(async () => {
  const destinazione = path.join(dir, 'c1.jpg');
  fs.writeFileSync(destinazione, 'allegato gia presente');

  const occupato = await una();
  assert.strictEqual(occupato.ok, false, 'un allegato diverso non si sovrascrive');
  assert.strictEqual(occupato.codice, 'nome_occupato');
  assert.strictEqual(fs.readFileSync(destinazione, 'utf8'), 'allegato gia presente');
  assert.deepStrictEqual(fs.readdirSync(dir), ['c1.jpg'], 'nessun temporaneo residuo');

  fs.writeFileSync(destinazione, scaricato);
  const stesso = await una();
  assert.strictEqual(stesso.ok, true);
  assert.strictEqual(stesso.hash, crypto.createHash('sha256').update(scaricato).digest('hex'));
  assert.strictEqual(stesso.dimensione, scaricato.length);

  fs.rmSync(destinazione);
  const nuovo = await una();
  assert.strictEqual(nuovo.ok, true);
  assert.ok(fs.readFileSync(destinazione).equals(scaricato));
  assert.deepStrictEqual(fs.readdirSync(dir), ['c1.jpg']);

  console.log('materializzaIiif.test.js OK');
})()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => fs.rmSync(dir, { recursive: true, force: true }));
