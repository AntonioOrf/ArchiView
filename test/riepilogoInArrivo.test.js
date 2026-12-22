const assert = require('assert');
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'out', 'renderer', 'js', 'logic', 'diffMergeLogic.js');
const window = { t: (_k, ripiego) => ripiego };
// eslint-disable-next-line no-new-func
new Function('window', fs.readFileSync(FILE, 'utf8'))(window);
const riepilogo = window.riepilogoInArrivo;
assert.strictEqual(typeof riepilogo, 'function', 'riepilogoInArrivo non caricata');

console.log('Running riepilogoInArrivo tests...');

const etichette = (voci) => voci.map(v => v.label);

{
  const db = { cartelle: ['A'], tipiDocumento: [{ id: 't1', nome: 'X' }], deletedCartelle: [], deletedIds: [], manoscritti: [] };
  assert.deepStrictEqual(riepilogo(db, JSON.parse(JSON.stringify(db)), 'Maria'), []);
  console.log('✅ Test 1: database uguali, nessuna voce.');
}

{
  const locale = { cartelle: ['A'], tipiDocumento: [{ id: 't1', nome: 'X' }] };
  const remoto = { cartelle: ['A', 'B', 'C'], tipiDocumento: [{ id: 't1', nome: 'X' }, { id: 't2', nome: 'Y' }] };
  assert.deepStrictEqual(etichette(riepilogo(locale, remoto, 'Maria')), ['+ 2 cartelle', '1 modello']);
  console.log('✅ Test 2: cartelle e modelli contati.');
}

{
  const locale = { manoscritti: [{ id: 'r1', segnatura: 'Busta 3', modificatoDa: 'Luca' }], deletedIds: [], deletedCartelle: [] };
  const remoto = { deletedIds: ['r1', 'r9'], deletedCartelle: ['Notarile/Imbreviature'] };
  assert.deepStrictEqual(etichette(riepilogo(locale, remoto, 'Maria')), [
    'Cartella eliminata: Imbreviature (da Maria)',
    'Eliminata: Busta 3 (da Luca)',
    'Eliminata: Scheda sconosciuta (da Maria)'
  ]);
  console.log('✅ Test 3: eliminazioni di cartelle e schede, con autore.');
}

{
  const ids = Array.from({ length: 13 }, (_, i) => 'x' + i);
  const voci = riepilogo({ manoscritti: [] }, { deletedIds: ids }, 'Maria');
  assert.strictEqual(voci.length, 11);
  assert.strictEqual(voci[10].label, '… e altre 3 eliminazioni');
  console.log('✅ Test 4: elenco troncato a dieci.');
}

{
  const voci = riepilogo({}, { deletedCartelle: ['Z'] });
  assert.strictEqual(voci[0].label, 'Cartella eliminata: Z (da Collaboratore)');
  console.log('✅ Test 5: autore assente.');
}

{
  const locale = { deletedIds: [], deletedCartelle: [], baseStruttura: { deletedIds: ['r1'], deletedCartelle: ['Z'] } };
  assert.deepStrictEqual(riepilogo(locale, { deletedIds: ['r1'], deletedCartelle: ['Z'] }, 'Maria'), []);
  console.log('✅ Test 6: un ripristino locale non si legge come eliminazione in arrivo.');
}

{
  window.Model = require('../out/shared/model.js');
  const scheda = (id, segnatura, lastModified = 1) => ({ id, segnatura, lastModified });
  const base = { a: window.getRecordHash(scheda('a', 'A')), b: window.getRecordHash(scheda('b', 'B')) };
  const ids = (l) => l.map(m => m.id);
  const schede = [scheda('a', 'A', 9999), scheda('b', 'B2', 0), scheda('c', 'C')];
  assert.deepStrictEqual(ids(window.schedeCambiate(schede, base)), ['b', 'c']);
  assert.deepStrictEqual(ids(window.schedeCambiate(schede, base, [scheda('b', 'B2', 5)])), ['c']);
  assert.deepStrictEqual(ids(window.schedeCambiate(schede, undefined)), ['a', 'b', 'c']);
  console.log('✅ Test 7: schede cambiate rispetto alla base, senza orologi.');
}

console.log('Tutti i test riepilogoInArrivo passati con successo!');
