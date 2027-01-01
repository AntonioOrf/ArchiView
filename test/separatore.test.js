const assert = require('assert');
const { caricaDalRenderer } = require('./aiuti/renderer');

const p = caricaDalRenderer({ 'logic/utils.js': ['proporzioneSeparatore'] }).proporzioneSeparatore;

console.log('Running separatore tests...');
assert.strictEqual(p(10), 25, 'sotto il limite: 25');
assert.strictEqual(p(90), 75, 'sopra il limite: 75');
assert.strictEqual(p(51.5), 50, 'vicino a metà si aggancia');
assert.strictEqual(p(52), 52, 'a 2 punti non si aggancia più: le frecce escono dall\'aggancio');
assert.strictEqual(p(34.5), 100 / 3, 'vicino a 1/3 si aggancia');
assert.strictEqual(p(65.5), 200 / 3, 'vicino a 2/3 si aggancia');
assert.strictEqual(p(40), 40, 'altrove resta dov\'è');
assert.strictEqual(p(100 / 3 + 1.99999, false), 100 / 3 + 1.99999, 'da tastiera nessun aggancio: dal terzo si esce');
assert.strictEqual(p(80, false), 75, 'da tastiera i limiti valgono');
assert.strictEqual(p('37.5%'.replace('%', '')), 37.5, 'accetta la stringa salvata');
assert.strictEqual(p(NaN), 50, 'valore illeggibile: metà');
assert.strictEqual(p(undefined), 50, 'nessun valore: metà');
console.log('✅ Tutti i test separatore passati con successo!');
