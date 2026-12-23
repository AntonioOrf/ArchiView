const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { testoDiCarta, parole } = require('../out/main/crossArchive/concordanza');
const { IndiceMemoria } = require('../out/main/crossArchive/indiceMemoria');
const { IndiceWorker } = require('../out/main/crossArchive/client');

const cartelle = [];
function archivio(manoscritti) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-conc-'));
  cartelle.push(dir);
  scrivi(dir, manoscritti);
  return dir;
}
function scrivi(dir, manoscritti) {
  fs.writeFileSync(path.join(dir, 'database_manoscritti.json'), JSON.stringify({ schemaVersion: 4, cartelle: [], tipiDocumento: [], manoscritti }));
}
const parola = (e) => e.righe.map(r => r.parola);

async function runTests() {
  console.log('Running concordanza tests...');

  assert.strictEqual(testoDiCarta('<p>t<b>esti</b>bus&nbsp;ad&amp;</p><p>hec</p>'), 'testibus ad& hec');
  assert.strictEqual(testoDiCarta('<p class="ocr-pagina"><strong>[p. 2]</strong></p>\n<p>item</p>'), 'item');
  const p = (t) => parole(t).map(x => t.slice(x.da, x.a));
  assert.deepStrictEqual(p('d(omi)no (et cetera) [...] be[nedictus], sic (!)'), ['d(omi)no', 'et', 'cetera', 'be[nedictus]', 'sic']);
  assert.deepStrictEqual(parole('D(omi)no Iuravit').map(x => x.norm), ['domino', 'iurauit']);

  const dir = archivio([
    { id: 'a', trascrizione: 'composta', allegati: [
      { nome: '1.jpg', tipo: 'image', trascrizione: '<p>Actum presentibus t(estibus) Lapo et testibus Cambio</p>' },
      { nome: '2.jpg', tipo: 'image' },
      { nome: '3.pdf', tipo: 'pdf', trascrizione: 'tutto', pagine: ['', '<p>coram testibus</p>'] }
    ] },
    { id: 'b', trascrizione: '<p>testes et testium</p>' },
    { id: 'c', trascrizione: '<p>contestibus</p>', allegati: [{ nome: 'x.jpg', tipo: 'image' }] }
  ]);
  const idx = new IndiceMemoria({});

  let e = await idx.concordanza(dir, { testo: 'Testibus' });
  assert.deepStrictEqual(parola(e), ['t(estibus)', 'testibus', 'testibus'], 'contestibus non conta: solo parole intere');
  assert.deepStrictEqual([e.totale, e.schede], [3, 1]);
  assert.deepStrictEqual(e.righe.map(r => [r.carta, r.pagina]), [[0, 0], [0, 0], [2, 2]]);
  assert.strictEqual(e.righe[0].prima, 'Actum presentibus');
  assert.strictEqual(e.righe[0].dopo, 'Lapo et testibus Cambio');

  e = await idx.concordanza(dir, { testo: 'test', inizio: true });
  assert.deepStrictEqual(parola(e), ['t(estibus)', 'testibus', 'testibus', 'testes', 'testium']);
  assert.strictEqual(e.schede, 2);
  assert.strictEqual((await idx.concordanza(dir, { testo: 'test' })).totale, 0);

  e = await idx.concordanza(dir, { testo: 'presentibus testibus' });
  assert.deepStrictEqual(parola(e), ['presentibus t(estibus)']);
  assert.deepStrictEqual(await idx.concordanza(dir, { testo: ' (!) ' }), { righe: [], totale: 0, schede: 0 });

  assert.strictEqual((await idx.concordanza(dir, { testo: 'contestibus' })).righe[0].carta, 0, 'trascrizione vecchia non ancora sulla carta');

  const ripetuta = archivio([{ id: 'r', trascrizione: '<p>etiam et cum et</p>' }]);
  assert.deepStrictEqual((await idx.concordanza(ripetuta, { testo: 'et' })).righe.map(r => r.salto), [1, 2], 'salto conta le occorrenze come testo, per ritrovarle nell\'editor');

  const lunga = archivio([{ id: 'l', trascrizione: ('verbum '.repeat(40) + 'meta ' + 'verbum '.repeat(40)) }]);
  const r = (await idx.concordanza(lunga, { testo: 'meta' })).righe[0];
  assert.ok(r.prima.length <= 80 && r.dopo.length <= 80);
  assert.ok(r.prima.startsWith('verbum') && r.dopo.endsWith('verbum'), 'il contesto non spezza le parole');

  scrivi(ripetuta, [{ id: 'r', trascrizione: '<p>et et et et</p>' }]);
  assert.strictEqual((await idx.concordanza(ripetuta, { testo: 'et' })).totale, 4, 'un salvataggio aggiorna il risultato');

  const molte = archivio(Array.from({ length: 5000 }, (_, i) => ({ id: 's' + i, trascrizione: '<p>' + 'item et die Ueneris v(er)bum '.repeat(50) + '</p>' })));
  const w = new IndiceWorker({ inattivitaMs: 0 });
  try {
    const prova = await w.concordanza(molte, { testo: 'nulla' });
    assert.strictEqual(prova.totale, 0);
    const t = Date.now();
    const tante = await w.concordanza(molte, { testo: 'et' });
    const ms = Date.now() - t;
    assert.strictEqual(tante.totale, 250000);
    assert.strictEqual(tante.righe.length, 2000);
    console.log(`  parola frequente su 5.000 schede: ${ms} ms`);
    assert.ok(ms < 3000 * (process.env.CI ? 3 : 1), `troppo lenta: ${ms} ms`);
  } finally {
    await w.chiudi();
  }
  console.log('Tutti i test concordanza passati con successo!');
}

runTests()
  .catch(e => { console.error(e); process.exitCode = 1; })
  .finally(() => { for (const d of cartelle) fs.rmSync(d, { recursive: true, force: true }); });
