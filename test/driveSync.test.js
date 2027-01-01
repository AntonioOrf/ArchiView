const assert = require('assert');
const path = require('path');

const OUT = path.join(__dirname, '..', 'out', 'main');
const auth = require.resolve(path.join(OUT, 'ipc', 'drive', 'auth.js'));
require.cache[auth] = { id: auth, filename: auth, loaded: true, exports: {} };
const { asyncPool } = require(path.join(OUT, 'ipc', 'drive', 'fileOps.js'));

(async () => {
  let attivi = 0;
  let massimo = 0;
  const esiti = await asyncPool(5, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], async (n) => {
    massimo = Math.max(massimo, ++attivi);
    await new Promise((r) => setTimeout(r, 20));
    attivi--;
    return n * 2;
  });
  assert.strictEqual(massimo, 5, 'cinque operazioni insieme, mai di più');
  assert.deepStrictEqual(esiti, [2, 4, 6, 8, 10, 12, 14, 16, 18, 20], 'gli esiti seguono l\'ordine di partenza');
  console.log('✅ driveSync: asyncPool rispetta il limite.');
})().catch((e) => { console.error(e); process.exit(1); });
