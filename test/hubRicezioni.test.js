const assert = require('assert');
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'out', 'renderer', 'js', 'logic', 'hubLogic.js');
const attendi = (ms) => new Promise((r) => setTimeout(r, ms));

function carica(risposte) {
  const stato = { attive: 0, maxAttive: 0, chiamate: 0, salvate: [], fuse: [] };
  const window = {
    t: (_k, ripiego) => ripiego,
    impostaModificheInEntrata: () => {}, renderSourceControl: () => {}, azzeraErroreCloud: () => {}, impostaErroreCloud: () => {},
    sincronizzaEUnisciDati: async (db) => { stato.fuse.push(db.n); return true; },
    apiBrowser: {
      hubPull: async () => {
        const [ms, risposta] = risposte[stato.chiamate++];
        stato.maxAttive = Math.max(stato.maxAttive, ++stato.attive);
        await attendi(ms);
        stato.attive--;
        return risposta;
      },
      saveHubConfig: async (c) => { stato.salvate.push(c.version); }
    }
  };
  // eslint-disable-next-line no-new-func
  new Function('window', 'document', 'appData', 'mostraMessaggio', 'console', fs.readFileSync(FILE, 'utf8'))(
    window, { addEventListener: () => {} }, { manoscritti: [] }, () => {}, { ...console, error: () => {} });
  window.hubConfig = { version: 3, attachmentsMode: 'off' };
  return { window, stato };
}

const versione = (n) => ({ ok: true, data: { version: n, database: { n, manoscritti: [] } } });

(async () => {
  console.log('Running hubRicezioni tests...');

  {
    const { window, stato } = carica([[40, versione(4)], [0, versione(5)]]);
    assert.deepStrictEqual(await Promise.all([window.riceviModificheHub(), window.riceviModificheHub()]), [true, true]);
    assert.strictEqual(window.hubConfig.version, 5, 'la versione non torna indietro');
    assert.deepStrictEqual(stato.salvate, [4, 5]);
    assert.deepStrictEqual(stato.fuse, [4, 5]);
    assert.strictEqual(stato.maxAttive, 1, 'una sola ricezione alla volta');
    console.log('✅ Test 1: due ricezioni sovrapposte vanno in fila.');
  }

  {
    const { window, stato } = carica([[10, { ok: false, status: 0, error: 'rete' }], [0, versione(4)]]);
    assert.deepStrictEqual(await Promise.all([window.riceviModificheHub(), window.riceviModificheHub()]), [false, true]);
    assert.strictEqual(stato.maxAttive, 1);
    assert.strictEqual(window.hubConfig.version, 4);
    console.log('✅ Test 2: una ricezione fallita non blocca la successiva.');
  }

  console.log('Tutti i test hubRicezioni passati con successo!');
})().catch((e) => { console.error(e); process.exit(1); });
