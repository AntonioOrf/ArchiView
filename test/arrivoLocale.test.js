const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const arrivo = require('../out/main/scanner/arrivoLocale');
const { riceviLotti } = require('../out/main/scanner/arrivoLotti');

console.log('Running arrivoLocale tests...');

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

function png() {
  const blocco = (tipo, dati) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(dati.length);
    const td = Buffer.concat([Buffer.from(tipo), dati]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    blocco('IHDR', ihdr), blocco('IDAT', zlib.deflateSync(Buffer.from([0, 200, 100, 50]))), blocco('IEND', Buffer.alloc(0))
  ]);
}

function preparaArrivo(id, etichette, testi, note) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'av-locale-'));
  const c = { arrivo: path.join(base, 'arrivo'), assegnati: path.join(base, 'assegnati') };
  const allegati = path.join(base, 'allegati');
  fs.mkdirSync(allegati);
  const dir = path.join(c.arrivo, id);
  fs.mkdirSync(dir, { recursive: true });
  const b = png();
  const pagine = etichette.map((et, i) => {
    const file = `p000${i + 1}.png`;
    fs.writeFileSync(path.join(dir, file), b);
    const pg = { file, sha256: sha(b), byte: b.length, modalita: 'documento' };
    if (et) pg.etichetta = et;
    if (testi && testi[i]) pg.testo = testi[i];
    if (note && note[i]) pg.nota = note[i];
    return pg;
  });
  fs.writeFileSync(path.join(dir, 'lotto.json'), JSON.stringify({
    formato: 'archiview-scanner/lotto', versione: 1, id, creatoIl: '2026-10-09T10:00:00+02:00',
    titolo: 'Reg. 12', nota: 'cc. 1-2', destinazione: { tipo: 'nessuna' }, pagine
  }));
  return { base, c, allegati };
}

(async () => {
  const id = '20261009-100000-abcd';

  {
    const { c } = preparaArrivo(id, ['1r', '']);
    fs.mkdirSync(path.join(c.arrivo, 'estranea'));
    const lotti = await arrivo.elencaArrivo(c);
    assert.deepStrictEqual(lotti.map(l => l.id), [id]);
    assert.strictEqual(lotti[0].titolo, 'Reg. 12');
    assert.deepStrictEqual(await arrivo.elencaArrivo({ arrivo: path.join(c.arrivo, 'manca'), assegnati: c.assegnati }), []);
  }

  {
    const { c, allegati } = preparaArrivo(id, ['1r', '1v'], null, ['macchia', '']);
    const voci = await arrivo.copiaInAllegati(c, id, 'sch-n', allegati);
    assert.strictEqual(voci[0].nota, 'macchia');
    assert.ok(!('nota' in voci[1]));
  }

  {
    const { c, allegati } = preparaArrivo(id, ['1r', '']);
    const voci = await arrivo.copiaInAllegati(c, id, 'sch-1', allegati);
    assert.deepStrictEqual(voci.map(v => [v.nome, v.originalName, v.tipo]), [
      [`sch-1_${id}_p0001.png`, '1r', 'immagine'],
      [`sch-1_${id}_p0002.png`, 'p0002.png', 'immagine']
    ]);
    assert.strictEqual(voci[0].hash, sha(png()));
    assert.ok(fs.existsSync(path.join(allegati, voci[1].nome)));
    const ancora = await arrivo.copiaInAllegati(c, id, 'sch-1', allegati);
    assert.deepStrictEqual(ancora, voci);
    assert.ok(voci.every(v => !('nota' in v)));
    fs.writeFileSync(path.join(allegati, voci[1].nome), 'altro');
    await assert.rejects(arrivo.copiaInAllegati(c, id, 'sch-1', allegati), e => e.code === 'EEXIST');
    assert.strictEqual(fs.readFileSync(path.join(allegati, voci[0].nome)).length, png().length);
    assert.strictEqual(fs.readFileSync(path.join(allegati, voci[1].nome), 'utf8'), 'altro');
    const v2 = await arrivo.copiaInAllegati(c, id, '..\\..\\x', allegati);
    assert.ok(v2.every(v => !v.nome.includes('\\') && !v.nome.includes('/')));
  }

  {
    const { c, allegati } = preparaArrivo(id, ['', '']);
    fs.rmSync(path.join(c.arrivo, id, 'p0002.png'));
    await assert.rejects(arrivo.copiaInAllegati(c, id, 'sch-2', allegati));
    assert.deepStrictEqual(fs.readdirSync(allegati), []);
  }

  {
    const { c, allegati } = preparaArrivo(id, ['']);
    await assert.rejects(arrivo.copiaInAllegati(c, '..', 'x', allegati), /id_non_valido/);
    assert.throws(() => arrivo.percorsoPagina(c, id, '../lotto.json'), /file_non_valido/);
    await assert.rejects(arrivo.togliDaArrivo(c, '../../x'), /id_non_valido/);
    await assert.rejects(arrivo.copiaInAllegati(c, id, '', allegati), /scheda_non_valida/);
  }

  {
    const { c, allegati } = preparaArrivo(id, ['1r', '1v', '2r']);
    const v = await arrivo.unisciInPdf(c, id, 'sch-3', allegati);
    assert.strictEqual(v.tipo, 'pdf');
    assert.strictEqual(v.originalName, 'Reg. 12');
    const byte = fs.readFileSync(path.join(allegati, v.nome));
    assert.strictEqual(v.hash, sha(byte));
    const { PDFDocument } = require('pdf-lib');
    assert.strictEqual((await PDFDocument.load(byte)).getPageCount(), 3);
    assert.deepStrictEqual(await arrivo.unisciInPdf(c, id, 'sch-3', allegati), v);
  }

  {
    const { c, allegati } = preparaArrivo(id, ['1r', '1v'], ['Incipit <b>\nliber\n\nexplicit', '']);
    const voci = await arrivo.copiaInAllegati(c, id, 'sch-4', allegati);
    assert.strictEqual(voci[0].trascrizione, '<p>Incipit &lt;b&gt;<br>liber</p>\n<p>explicit</p>');
    assert.ok(!('trascrizione' in voci[1]));
    const pdf = await arrivo.unisciInPdf(c, id, 'sch-4', allegati);
    assert.strictEqual(pdf.trascrizione, voci[0].trascrizione);
  }

  {
    const { c, allegati } = preparaArrivo(id, ['', '', ''], ['', 'due', 'tre']);
    const pdf = await arrivo.unisciInPdf(c, id, 'sch-5', allegati);
    assert.strictEqual(pdf.trascrizione, '<p class="ocr-pagina"><strong>[p. 2]</strong></p>\n<p>due</p>\n<p class="ocr-pagina"><strong>[p. 3]</strong></p>\n<p>tre</p>');
  }

  {
    const { c, allegati } = preparaArrivo(id, ['1r', '1v', '2r']);
    const { PDFDocument } = require('pdf-lib');
    const v = await arrivo.unisciInPdf(c, id, 'sch-6', allegati);
    const dest = path.join(allegati, v.nome);
    assert.deepStrictEqual(fs.readdirSync(allegati), [v.nome]);
    const verificaRiscritto = async () => {
      const voce = await arrivo.unisciInPdf(c, id, 'sch-6', allegati);
      const byte = fs.readFileSync(dest);
      assert.strictEqual((await PDFDocument.load(byte, { throwOnInvalidObject: true })).getPageCount(), 3);
      assert.strictEqual(voce.hash, sha(byte));
      assert.deepStrictEqual(fs.readdirSync(allegati), [v.nome]);
    };

    const intero = fs.readFileSync(dest);
    fs.writeFileSync(dest, intero.subarray(0, Math.floor(intero.length / 2)));
    await verificaRiscritto();

    const corto = await PDFDocument.create();
    corto.addPage([1, 1]);
    fs.writeFileSync(dest, await corto.save());
    await verificaRiscritto();

    const prima = fs.readFileSync(dest);
    const ieri = new Date(Date.now() - 86400000);
    fs.utimesSync(dest, ieri, ieri);
    const mtime = fs.statSync(dest).mtimeMs;
    await arrivo.unisciInPdf(c, id, 'sch-6', allegati);
    assert.strictEqual(fs.statSync(dest).mtimeMs, mtime);
    assert.ok(fs.readFileSync(dest).equals(prima));
  }

  {
    const { c, allegati } = preparaArrivo(id, ['', '']);
    fs.rmSync(path.join(c.arrivo, id, 'p0002.png'));
    await assert.rejects(arrivo.unisciInPdf(c, id, 'sch-7', allegati));
    assert.deepStrictEqual(fs.readdirSync(allegati), []);
  }

  {
    const { c } = preparaArrivo(id, ['']);
    await arrivo.togliDaArrivo(c, id);
    assert.ok(!fs.existsSync(path.join(c.arrivo, id)));
    assert.ok(fs.existsSync(path.join(c.assegnati, id)));
    const chiamate = { scaricate: 0, rimossi: [] };
    const esito = await riceviLotti({
      sorgente: {
        async elenca() { return [{ id, completo: true }]; },
        async leggiManifest() { throw new Error('non deve leggere'); },
        async scaricaPagina() { chiamate.scaricate++; },
        async rimuovi(x) { chiamate.rimossi.push(x); }
      },
      cartellaArrivo: c.arrivo,
      cartellaTemp: path.join(c.arrivo, '..', 'tmp'),
      cartellaAssegnati: c.assegnati
    });
    assert.deepStrictEqual(esito.giaPresenti, [id]);
    assert.strictEqual(chiamate.scaricate, 0);
    assert.deepStrictEqual(chiamate.rimossi, [id]);
  }

  {
    const { c } = preparaArrivo(id, ['1r']);
    const dir = path.join(c.arrivo, id);
    assert.deepStrictEqual((await arrivo.elencaArrivo({ arrivo: c.arrivo, assegnati: '' })).map(l => l.id), [id]);
    const fsp = require('fs/promises');
    const rmVero = fsp.rm;
    const avvisoVero = console.warn;
    fsp.rm = async () => { throw Object.assign(new Error('occupato'), { code: 'EBUSY' }); };
    console.warn = () => {};
    try {
      await arrivo.togliDaArrivo(c, id);
      assert.ok(fs.existsSync(dir));
      assert.deepStrictEqual(await arrivo.elencaArrivo(c), []);
    } finally {
      fsp.rm = rmVero;
      console.warn = avvisoVero;
    }
    assert.deepStrictEqual(await arrivo.elencaArrivo(c), []);
    assert.ok(!fs.existsSync(dir));
  }

  console.log('✓ arrivoLocale: elenco, copia, PDF, registro');
})().catch(e => { console.error(e); process.exit(1); });
