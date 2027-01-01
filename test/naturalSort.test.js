const assert = require('assert');
const { caricaDalRenderer } = require('./aiuti/renderer');

function runTests() {
  console.log('Running naturalSort tests...');
  const { confrontaNaturale } = caricaDalRenderer({ 'logic/utils.js': ['normalizzaTesto', 'confrontaNaturale'] });

  const ordina = (arr) => arr.slice().sort(confrontaNaturale);

  assert.ok(confrontaNaturale('MS 2', 'MS 10') < 0, '"MS 2" deve precedere "MS 10"');
  assert.deepStrictEqual(
    ordina(['MS 10', 'MS 2', 'MS 1', 'MS 21', 'MS 3']),
    ['MS 1', 'MS 2', 'MS 3', 'MS 10', 'MS 21']
  );
  console.log('✅ Test 1: i numeri nelle segnature si ordinano per valore, non per cifra.');

  assert.deepStrictEqual(
    ordina(['Reg. 3/12', 'Reg. 3/2', 'Reg. 10/1', 'Reg. 3/10']),
    ['Reg. 3/2', 'Reg. 3/10', 'Reg. 3/12', 'Reg. 10/1']
  );
  console.log('✅ Test 2: segmenti multipli confrontati segmento per segmento.');

  assert.strictEqual(confrontaNaturale('Perùgia', 'perugia'), 0);
  assert.strictEqual(confrontaNaturale('NOTAIO', 'notaio'), 0);
  console.log('✅ Test 3: confronto insensibile ad accenti e maiuscole.');

  assert.ok(confrontaNaturale('', 'MS 1') > 0);
  assert.ok(confrontaNaturale('   ', 'MS 1') > 0);
  assert.ok(confrontaNaturale('MS 1', '') < 0);
  assert.strictEqual(confrontaNaturale('', ''), 0);
  assert.deepStrictEqual(ordina(['MS 2', '', 'MS 1', null]), ['MS 1', 'MS 2', '', null]);
  console.log('✅ Test 4: valori vuoti/nulli in coda.');

  assert.strictEqual(confrontaNaturale(null, null), 0);
  assert.strictEqual(confrontaNaturale(undefined, undefined), 0);
  assert.ok(confrontaNaturale(2, 10) < 0, 'anche i numeri veri si confrontano per valore');
  assert.ok(confrontaNaturale(1340, 'MS 1') !== undefined);
  console.log('✅ Test 5: null/undefined/numeri gestiti senza eccezioni.');

  const campioni = ['MS 1', 'MS 10', 'Perùgia', '', 'Reg. 3/2', 'notaio', null];
  for (const a of campioni) {
    for (const b of campioni) {
      const ab = confrontaNaturale(a, b);
      const ba = confrontaNaturale(b, a);
      assert.ok(Math.sign(ab) === -Math.sign(ba), `Antisimmetria violata su "${a}" / "${b}"`);
    }
  }
  console.log('✅ Test 6: comparatore antisimmetrico su tutte le coppie.');

  console.log('Tutti i test naturalSort passati con successo!\n');
}

runTests();
