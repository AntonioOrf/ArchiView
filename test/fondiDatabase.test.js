const assert = require('assert');

const Model = require('../out/shared/model');

console.log('Running fondiDatabase tests...');

const scheda = (id, extra = {}) => ({ id, segnatura: id, lastModified: 1, ...extra });
const ids = (lista) => lista.map(m => m.id).sort();

{
  const locale = { cartelle: ['A'], manoscritti: [scheda('r1')], deletedIds: [] };
  const esterno = { cartelle: ['B'], manoscritti: [scheda('r2')], deletedIds: [] };
  const copiaL = JSON.stringify(locale);
  const copiaE = JSON.stringify(esterno);
  Model.fondiDatabase(locale, esterno);
  assert.strictEqual(JSON.stringify(locale), copiaL);
  assert.strictEqual(JSON.stringify(esterno), copiaE);
  console.log('✅ Test 1: locale ed esterno restano intatti.');
}

{
  const esito = Model.fondiDatabase(
    { cartelle: ['A', 'B'], deletedCartelle: [] },
    { cartelle: ['B', 'C', 'D'], deletedCartelle: ['A'] });
  assert.deepStrictEqual(esito.cartelle, ['B', 'C', 'D']);
  assert.deepStrictEqual(esito.deletedCartelle, ['A']);
  console.log('✅ Test 2: cartelle fuse, eliminazioni rispettate.');
}

{
  const esito = Model.fondiDatabase(
    { tipiDocumento: [{ id: 't1', nome: 'vecchio', campi: ['a', 'notaio'] }, { id: 't2', nome: 'solo locale', campi: [] }] },
    { tipiDocumento: [{ id: 't1', nome: 'nuovo', campi: ['a', 'b'] }] });
  assert.deepStrictEqual(esito.tipiDocumento.map(t => t.nome).sort(), ['nuovo', 'solo locale']);
  assert.deepStrictEqual(esito.tipiDocumento.find(t => t.id === 't1').campi, ['a', 'notaio', 'b']);
  console.log('✅ Test 3: modelli senza base fusi senza perdere campi.');
}

{
  const tipo = (campi, extra = {}) => ({ id: 't1', nome: 'Atto', campi, ...extra });
  const fondi = (b, l, e, extraL = {}, extraE = {}) => Model.fondiDatabase(
    { tipiDocumento: l, baseStruttura: { tipiDocumento: b }, ...extraL }, { tipiDocumento: e, ...extraE });

  let esito = fondi([tipo(['a', 'b'])], [tipo(['a', 'b', 'notaio'])], [tipo(['a', 'b'])]);
  assert.deepStrictEqual(esito.tipiDocumento[0].campi, ['a', 'b', 'notaio']);
  esito = fondi([tipo(['a', 'b', 'c'])], [tipo(['a', 'b', 'c', 'd'])], [tipo(['a', 'c'])]);
  assert.deepStrictEqual(esito.tipiDocumento[0].campi, ['a', 'c', 'd']);
  esito = fondi([tipo(['a', 'b'])], [tipo(['a'])], [tipo(['a', 'b', 'x'])]);
  assert.deepStrictEqual(esito.tipiDocumento[0].campi, ['a', 'x']);
  esito = fondi([tipo(['a', 'b'])], [tipo(['a', 'b'], { campiDef: { a: { tipo: 'date' } } })],
    [tipo(['a', 'b'], { campiDef: { b: { tipo: 'number' } } })]);
  assert.deepStrictEqual(esito.tipiDocumento[0].campiDef, { a: { tipo: 'date' }, b: { tipo: 'number' } });
  esito = fondi([tipo(['a'])], [tipo(['a'])], [tipo(['a'], { nome: 'Atto notarile' })]);
  assert.strictEqual(esito.tipiDocumento[0].nome, 'Atto notarile');
  assert.deepStrictEqual(esito.tipiInConflitto, []);
  esito = fondi([tipo(['a'])], [tipo(['a'], { nome: 'L' })], [tipo(['a'], { nome: 'E' })]);
  assert.strictEqual(esito.tipiDocumento[0].nome, 'L');
  assert.deepStrictEqual(esito.tipiInConflitto, ['L']);
  console.log('✅ Test 3b: modelli a tre vie, campi aggiunti e tolti dai due lati.');
}

{
  const t2 = { id: 't2', nome: 'Lettera', campi: ['a'] };
  let esito = Model.fondiDatabase({ tipiDocumento: [], deletedTipi: ['t2'] }, { tipiDocumento: [t2] });
  assert.deepStrictEqual(esito.tipiDocumento, []);
  assert.deepStrictEqual(esito.deletedTipi, ['t2']);
  esito = Model.fondiDatabase({ tipiDocumento: [t2] }, { tipiDocumento: [], deletedTipi: ['t2'] });
  assert.deepStrictEqual(esito.tipiDocumento, []);
  esito = Model.fondiDatabase({ tipiDocumento: [t2], baseStruttura: { tipiDocumento: [t2] } }, { tipiDocumento: [] });
  assert.deepStrictEqual(esito.tipiDocumento, []);
  esito = Model.fondiDatabase({ tipiDocumento: [t2], baseStruttura: { tipiDocumento: [] } }, { tipiDocumento: [] });
  assert.deepStrictEqual(esito.tipiDocumento.map(t => t.id), ['t2']);
  console.log('✅ Test 3c: modelli eliminati, con e senza tombstone.');
}

{
  const base = scheda('r1', { titolo: 'T', note: 'N' });
  const esito = Model.fondiDatabase(
    { manoscritti: [{ ...base, titolo: 'T locale', lastModified: 2 }], baseObjects: { r1: base }, baseHashes: {} },
    { manoscritti: [{ ...base, note: 'N remota', lastModified: 3 }] });
  assert.strictEqual(esito.schede.length, 1);
  assert.strictEqual(esito.schede[0].titolo, 'T locale');
  assert.strictEqual(esito.schede[0].note, 'N remota');
  console.log('✅ Test 4: fusione per campo con la base.');
}

{
  const voc = (valori, extra = {}) => ({ materia: { id: 'materia', nome: 'Materia', valori, modificato: 1, ...extra } });
  const fondi = (bS, l, e) => Model.fondiDatabase({ ...l, baseStruttura: bS }, e);

  let esito = fondi({ vocabolari: voc(['a', 'b']) }, { vocabolari: voc(['a']) }, { vocabolari: voc(['a', 'b', 'c']) });
  assert.deepStrictEqual(esito.vocabolari.materia.valori, ['a', 'c']);
  esito = Model.fondiDatabase({ vocabolari: voc(['a']) }, { vocabolari: voc(['a', 'b']) });
  assert.deepStrictEqual(esito.vocabolari.materia.valori, ['a', 'b']);
  esito = fondi({ vocabolari: voc(['a']) }, { vocabolari: {} }, { vocabolari: voc(['a']) });
  assert.deepStrictEqual(esito.vocabolari, {});
  esito = fondi({ vocabolari: voc(['a']) }, { vocabolari: {} }, { vocabolari: voc(['a', 'z'], { modificato: 2 }) });
  assert.deepStrictEqual(esito.vocabolari.materia.valori, ['a', 'z']);

  const tag = { notarile: { nome: 'notarile', modificato: 1 } };
  esito = fondi({ tagsAnagrafica: tag }, { tagsAnagrafica: {} }, { tagsAnagrafica: tag });
  assert.deepStrictEqual(esito.tagsAnagrafica, {});
  const aut = { 'persona:bartolo': { nome: 'Bartolo', modificato: 1 } };
  esito = fondi({ authority: aut }, { authority: aut }, { authority: {} });
  assert.deepStrictEqual(esito.authority, {});
  esito = fondi({ tagsAnagrafica: {} }, { tagsAnagrafica: {} }, { tagsAnagrafica: tag });
  assert.deepStrictEqual(Object.keys(esito.tagsAnagrafica), ['notarile']);
  console.log('✅ Test 3d: vocabolari, tag e authority a tre vie.');
}

{
  const base = scheda('r1', { titolo: 'base' });
  const baseHashes = { r1: Model.improntaRecord(base) };
  let esito = Model.fondiDatabase({ manoscritti: [base], baseHashes }, { manoscritti: [{ ...base, titolo: 'remoto' }] });
  assert.strictEqual(esito.schede[0].titolo, 'remoto');
  esito = Model.fondiDatabase({ manoscritti: [{ ...base, titolo: 'locale' }], baseHashes }, { manoscritti: [base] });
  assert.strictEqual(esito.schede[0].titolo, 'locale');
  esito = Model.fondiDatabase({ manoscritti: [{ ...base, titolo: 'locale' }], baseHashes }, { manoscritti: [{ ...base, titolo: 'remoto' }] });
  assert.strictEqual(esito.schede[0].titolo, 'locale');
  console.log('✅ Test 5: tre vie sull\'impronta.');
}

{
  let esito = Model.fondiDatabase(
    { manoscritti: [scheda('r1', { titolo: 'L', lastModified: 5 })] },
    { manoscritti: [scheda('r1', { titolo: 'E', lastModified: 9 })] });
  assert.strictEqual(esito.schede[0].titolo, 'E');
  esito = Model.fondiDatabase(
    { manoscritti: [scheda('r1', { titolo: 'L', lastModified: 9 })] },
    { manoscritti: [scheda('r1', { titolo: 'E', lastModified: 9 })] });
  assert.strictEqual(esito.schede[0].titolo, 'L');
  console.log('✅ Test 6: timestamp senza base.');
}

{
  const esito = Model.fondiDatabase(
    { manoscritti: [scheda('loc-tolta-dal-remoto'), scheda('comune')], deletedIds: ['remota-tolta-in-locale'] },
    { manoscritti: [scheda('remota-tolta-in-locale'), scheda('comune')], deletedIds: ['loc-tolta-dal-remoto'] });
  assert.deepStrictEqual(ids(esito.schede), ['comune']);
  assert.deepStrictEqual(ids(esito.eliminateDalRemoto), ['loc-tolta-dal-remoto']);
  assert.deepStrictEqual(ids(esito.eliminateInLocale), ['remota-tolta-in-locale']);
  console.log('✅ Test 7: eliminazioni da confermare separate.');
}

{
  const scelta = scheda('r1', { titolo: 'scelta' });
  const esito = Model.fondiDatabase(
    { manoscritti: [scheda('r1', { titolo: 'L' })] },
    { manoscritti: [scheda('r1', { titolo: 'E' })] },
    [scelta]);
  assert.strictEqual(esito.schede[0], scelta);
  console.log('✅ Test 8: le risolte vincono.');
}

{
  const base = scheda('r1', { allegati: [{ nome: 'a.jpg', trascrizione: '<p>x</p>' }] });
  const conCartaNuova = { ...base, allegati: [...base.allegati, { nome: 'b.jpg', trascrizione: '<p>y</p>' }] };
  let esito = Model.fondiDatabase({ manoscritti: [base], baseObjects: { r1: base } }, { manoscritti: [conCartaNuova] });
  assert.strictEqual(esito.daRicomporre.length, 1);
  esito = Model.fondiDatabase({ manoscritti: [base], baseObjects: { r1: base } }, { manoscritti: [base] });
  assert.strictEqual(esito.daRicomporre.length, 0);
  console.log('✅ Test 9: ricomposizione solo quando le carte cambiano.');
}

{
  const a = { id: 'x', titolo: 'T', note: 'N', lastModified: 1, modificatoDa: 'A' };
  const b = { note: 'N', titolo: 'T', id: 'x', lastModified: 9, creatoDa: 'B' };
  assert.strictEqual(Model.improntaRecord(a), Model.improntaRecord(b));
  assert.notStrictEqual(Model.improntaRecord(a), Model.improntaRecord({ ...a, titolo: 'U' }));
  assert.strictEqual(Model.improntaRecord(null), null);
  console.log('✅ Test 10: impronta stabile.');
}

{
  const carta = (nome, nota) => ({ nome, nota });
  const base = [carta('p1', 'base')];
  const locale = [carta('p1', 'mia'), carta('p3', 'tre')];
  const esterno = [carta('p1', 'sua'), carta('p4', 'quattro')];
  assert.deepStrictEqual(Model.fondiAllegati(base, locale, esterno, 'locale').allegati,
    [carta('p1', 'mia'), carta('p3', 'tre'), carta('p4', 'quattro')]);
  assert.deepStrictEqual(Model.fondiAllegati(base, locale, esterno, 'esterno').allegati,
    [carta('p1', 'sua'), carta('p3', 'tre'), carta('p4', 'quattro')]);
  const oggi = Model.fondiAllegati(base, locale, esterno);
  assert.deepStrictEqual(oggi.allegati, [carta('p1', 'mia'), carta('p3', 'tre'), carta('p4', 'quattro')]);
  assert.strictEqual(oggi.conflitto, true);

  const conStato = [{ nome: 'p1', stato: 'bozza' }];
  const toltoDaEsterno = Model.fondiAllegati(conStato, [{ nome: 'p1', stato: 'rivista' }], [{ nome: 'p1' }], 'esterno');
  assert.deepStrictEqual(toltoDaEsterno.allegati, [{ nome: 'p1' }]);
  console.log('✅ Test 11: la scelta sugli allegati tiene le carte aggiunte da un lato solo.');
}

{
  const base = [{ nome: 'p1', nota: 'base' }, { nome: 'p2' }];
  const tolta = [{ nome: 'p2' }];
  const cambiata = [{ nome: 'p1', nota: 'nuova' }, { nome: 'p2' }];
  const nomi = (l, e, scelta) => Model.fondiAllegati(base, l, e, scelta).allegati.map(a => a.nome).sort();
  assert.deepStrictEqual(nomi(tolta, cambiata), ['p2']);
  assert.deepStrictEqual(nomi(tolta, cambiata, 'locale'), ['p2']);
  assert.deepStrictEqual(nomi(tolta, cambiata, 'esterno'), ['p1', 'p2']);
  assert.deepStrictEqual(nomi(cambiata, tolta), ['p1', 'p2']);
  assert.deepStrictEqual(nomi(cambiata, tolta, 'locale'), ['p1', 'p2']);
  assert.deepStrictEqual(nomi(cambiata, tolta, 'esterno'), ['p2']);
  console.log('✅ Test 11b: carta tolta da un lato e modificata dall\'altro.');
}

{
  const nota = (id, testo) => ({ id, xywh: [0, 0, 0.5, 0.5], testo });
  const carta = (...annotazioni) => [{ nome: 'p1', annotazioni }];
  const base = carta(nota('n1', 'base'));
  const locale = carta(nota('n1', 'mia'), nota('n2', 'due'));
  const esterno = carta(nota('n1', 'sua'), nota('n3', 'tre'));
  const testi = (scelta) => Model.fondiAllegati(base, locale, esterno, scelta).allegati[0].annotazioni.map(a => a.testo);
  assert.deepStrictEqual(testi('locale'), ['mia', 'due', 'tre']);
  assert.deepStrictEqual(testi('esterno'), ['sua', 'due', 'tre']);
  assert.deepStrictEqual(testi(), ['mia', 'due', 'tre']);
  console.log('✅ Test 11c: la scelta vale anche sulle annotazioni.');
}

{
  const campo = (id, label) => ({ id, label, tipo: 'text' });
  const base = [campo('c1', 'base')];
  const locale = [campo('c1', 'mia'), campo('c3', 'tre')];
  const esterno = [campo('c1', 'sua'), campo('c4', 'quattro')];
  const etichette = (scelta) => Model.fondiCampiPropri(base, locale, esterno, scelta).definizioni.map(d => d.label);
  assert.deepStrictEqual(etichette('locale'), ['mia', 'tre', 'quattro']);
  assert.deepStrictEqual(etichette('esterno'), ['sua', 'tre', 'quattro']);
  assert.deepStrictEqual(etichette(), ['mia', 'tre', 'quattro']);
  console.log('✅ Test 11d: la scelta sui campi propri tiene quelli aggiunti da un lato solo.');
}

{
  const tolta = (extra = {}) => ({ manoscritti: [], deletedIds: ['r1'], ...extra });
  const viva = (extra = {}) => ({ manoscritti: [scheda('r1')], deletedIds: [], ...extra });
  const baseStruttura = { deletedIds: ['r1'] };
  for (const [locale, esterno] of [[tolta({ baseStruttura }), viva()], [viva({ baseStruttura }), tolta()]]) {
    const esito = Model.fondiDatabase(locale, esterno);
    assert.deepStrictEqual(ids(esito.schede), ['r1']);
    assert.deepStrictEqual(esito.eliminateInLocale, []);
    assert.deepStrictEqual(esito.eliminateDalRemoto, []);
    assert.deepStrictEqual(esito.deletedIds, []);
  }
  console.log('✅ Test 12: il ripristino si propaga nei due versi.');
}

{
  const remoto = { manoscritti: [scheda('r1')], deletedIds: [] };
  let esito = Model.fondiDatabase({ manoscritti: [], deletedIds: ['r1'], baseStruttura: { deletedIds: [] } }, remoto);
  assert.deepStrictEqual(ids(esito.eliminateInLocale), ['r1']);
  assert.deepStrictEqual(esito.deletedIds, ['r1']);
  esito = Model.fondiDatabase({ manoscritti: [], deletedIds: ['r1'], baseStruttura: { deletedIds: ['r1'] }, baseObjects: { r1: scheda('r1') } }, remoto);
  assert.deepStrictEqual(ids(esito.eliminateInLocale), ['r1']);
  esito = Model.fondiDatabase({ manoscritti: [scheda('r1')], baseStruttura: { deletedIds: ['r1'] }, baseObjects: { r1: scheda('r1') } }, { manoscritti: [], deletedIds: ['r1'] });
  assert.deepStrictEqual(ids(esito.eliminateDalRemoto), ['r1']);
  assert.deepStrictEqual(esito.deletedIds, ['r1']);
  esito = Model.fondiDatabase({ manoscritti: [], deletedIds: ['r1'], baseStruttura: { tipiDocumento: [] } }, remoto);
  assert.deepStrictEqual(ids(esito.eliminateInLocale), ['r1']);
  console.log('✅ Test 13: le eliminazioni vere si chiedono ancora.');
}

{
  const t2 = { id: 't2', nome: 'Lettera', campi: ['a'] };
  const tolti = { cartelle: [], deletedCartelle: ['A'], tipiDocumento: [], deletedTipi: ['t2'] };
  const vivi = { cartelle: ['A'], deletedCartelle: [], tipiDocumento: [t2], deletedTipi: [] };
  const baseStruttura = { deletedCartelle: ['A'], deletedTipi: ['t2'], tipiDocumento: [] };
  for (const [l, e] of [[tolti, vivi], [vivi, tolti]]) {
    const esito = Model.fondiDatabase({ ...l, baseStruttura }, e);
    assert.deepStrictEqual(esito.cartelle, ['A']);
    assert.deepStrictEqual(esito.deletedCartelle, []);
    assert.deepStrictEqual(esito.tipiDocumento.map(t => t.id), ['t2']);
    assert.deepStrictEqual(esito.deletedTipi, []);
  }
  console.log('✅ Test 14: cartelle e modelli ripristinati nei due versi.');
}

{
  const base = [{ id: 'c1', label: 'base', tipo: 'text' }];
  const cambiata = [{ id: 'c1', label: 'mia', tipo: 'text' }];
  const etichette = (l, e, scelta) => Model.fondiCampiPropri(base, l, e, scelta).definizioni.map(d => d.label);
  for (const [l, e] of [[cambiata, []], [[], cambiata]]) {
    assert.strictEqual(Model.fondiCampiPropri(base, l, e).conflitto, true, 'campo modificato e tolto: conflitto');
    assert.deepStrictEqual(etichette(l, e, 'locale'), l.map(d => d.label));
    assert.deepStrictEqual(etichette(l, e, 'esterno'), e.map(d => d.label));
  }
  for (const [l, e] of [[base, []], [[], base]]) {
    assert.strictEqual(Model.fondiCampiPropri(base, l, e).conflitto, false);
    assert.deepStrictEqual(etichette(l, e), []);
  }
  console.log('✅ Test 15: campo proprio modificato da un lato e tolto dall\'altro.');
}

{
  const carta = (...annotazioni) => [{ nome: 'p1', annotazioni }];
  const nota = (testo) => ({ id: 'n1', xywh: [0.1, 0.1, 0.2, 0.2], testo });
  const base = carta(nota('base'));
  const testi = (l, e, scelta) => (Model.fondiAllegati(base, l, e, scelta).allegati[0].annotazioni || []).map(a => a.testo);
  for (const [l, e, mia, sua] of [[carta(nota('mia')), carta(), ['mia'], []], [carta(), carta(nota('mia')), [], ['mia']]]) {
    assert.strictEqual(Model.fondiAllegati(base, l, e).conflitto, true, 'annotazione modificata e tolta: conflitto');
    assert.deepStrictEqual(testi(l, e, 'locale'), mia);
    assert.deepStrictEqual(testi(l, e, 'esterno'), sua);
  }
  for (const [l, e] of [[base, carta()], [carta(), base]]) {
    assert.strictEqual(Model.fondiAllegati(base, l, e).conflitto, false);
    assert.deepStrictEqual(testi(l, e), []);
  }
  console.log('✅ Test 16: annotazione modificata da un lato e tolta dall\'altro.');
}

{
  const tipo = (campi) => [{ id: 't1', nome: 'Atto', campi }];
  const campi = (b, l, e) => Model.fondiDatabase(
    { tipiDocumento: tipo(l), baseStruttura: { tipiDocumento: tipo(b) } }, { tipiDocumento: tipo(e) }).tipiDocumento[0].campi;
  const abc = ['a', 'b', 'c'];
  assert.deepStrictEqual(campi(abc, abc, ['c', 'a', 'b']), ['c', 'a', 'b'], 'ordine cambiato solo dall\'esterno');
  assert.deepStrictEqual(campi(abc, ['b', 'a', 'c'], abc), ['b', 'a', 'c']);
  assert.deepStrictEqual(campi(abc, ['b', 'a', 'c'], ['c', 'a', 'b']), ['b', 'a', 'c']);
  assert.deepStrictEqual(campi(['a', 'b'], ['a', 'x', 'b'], ['a', 'b']), ['a', 'x', 'b']);
  assert.deepStrictEqual(campi(['a', 'b'], ['a', 'b', 'x'], ['b', 'a']), ['b', 'a', 'x'], 'riordino esterno con campo aggiunto in locale');
  assert.deepStrictEqual(campi(['a', 'b'], ['a', 'b'], ['a', 'y', 'b']), ['a', 'y', 'b'], 'campo inserito in mezzo dall\'esterno');
  console.log('✅ Test 17: ordine dei campi a tre vie.');
}

{
  const stili = (b, l, e, extra = {}) => Model.fondiDatabase(
    { stiliCartelle: l, baseStruttura: { stiliCartelle: b }, ...extra }, { stiliCartelle: e }).stiliCartelle;
  const p = { A: 'pisano' }, v = { A: 'veneto' }, f = { A: 'fiorentino' };
  assert.deepStrictEqual(stili(p, p, v), v, 'cambia solo il remoto');
  assert.deepStrictEqual(stili(p, v, p), v, 'cambia solo il locale');
  assert.deepStrictEqual(stili(p, p, {}), {}, 'rimosso dal remoto');
  assert.deepStrictEqual(stili(p, {}, p), {}, 'rimosso in locale');
  assert.deepStrictEqual(stili(p, {}, v), {}, 'rimosso in locale e cambiato in remoto');
  assert.deepStrictEqual(stili(p, v, {}), v, 'cambiato in locale e rimosso in remoto');
  assert.deepStrictEqual(stili(p, v, f), v, 'conflitto: vince il locale');
  assert.deepStrictEqual(stili(p, p, undefined), p, 'esterno senza la chiave');
  assert.deepStrictEqual(stili(undefined, undefined, p), p, 'locale senza la chiave');
  assert.deepStrictEqual(stili(undefined, { A: 'pisano', B: 'veneto' }, { A: 'fiorentino', C: 'nativita' }),
    { A: 'pisano', B: 'veneto', C: 'nativita' }, 'base senza la chiave: unione');
  assert.deepStrictEqual(stili(p, p, p, { deletedCartelle: ['A'] }), {}, 'cartella eliminata');
  assert.deepStrictEqual(Model.fondiDatabase({}, {}).stiliCartelle, {});
  const l = { stiliCartelle: { A: 'pisano' }, deletedCartelle: ['A'] };
  Model.fondiDatabase(l, {});
  assert.deepStrictEqual(l.stiliCartelle, { A: 'pisano' }, 'l\'ingresso resta intatto');
  console.log('✅ Test 18: stili di datazione delle cartelle a tre vie.');
}

console.log('Tutti i test fondiDatabase passati con successo!');

{
  const fondi = (b, l, e) => Model.fondiDatabase({ formule: l, baseStruttura: { formule: b } }, { formule: e }).formule;
  assert.deepStrictEqual(fondi({}, { a: '1' }, { b: '2' }), { a: '1', b: '2' }, 'aggiunta dai due lati');
  assert.deepStrictEqual(fondi({ a: '1' }, {}, { a: '1' }), {}, 'tolta in locale');
  assert.deepStrictEqual(fondi({ a: '1' }, { a: '1' }, {}), {}, 'tolta in remoto');
  assert.deepStrictEqual(fondi({ a: '1' }, { a: '1' }, { a: '2' }), { a: '2' }, 'cambiata in remoto');
  assert.deepStrictEqual(fondi({ a: '1' }, { a: '2' }, { a: '1' }), { a: '2' }, 'cambiata in locale');
  assert.deepStrictEqual(fondi({}, {}, { constructor: 'c' }), { constructor: 'c' });
  assert.deepStrictEqual(fondi({ a: '1' }, { a: '1' }, undefined), { a: '1' }, 'esterno senza la chiave');
  console.log('✅ Formule a tre vie.');
}
