const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const OUT = path.join(__dirname, '..', 'out', 'main');
const radice = fs.mkdtempSync(path.join(os.tmpdir(), 'av-recenti-'));
const cartella = (nome) => {
  const dir = path.join(radice, nome);
  fs.mkdirSync(dir);
  return dir;
};
const primo = cartella('primo');
const spento = cartella('nas-spento');
const ultimo = cartella('ultimo');
const impostazioni = { recentWorkspaces: [primo, spento, ultimo] };

const handlers = {};
const sincronizzazioni = [];
const finto = (file, exports) => { require.cache[file] = { id: file, filename: file, loaded: true, exports }; };
finto(require.resolve('electron'), { ipcMain: { handle: (c, fn) => { handlers[c] = fn; } }, app: { getPath: () => radice } });
finto(require.resolve(path.join(OUT, 'workspaceManager.js')), { state: {}, getAllSettings: () => impostazioni });
finto(require.resolve(path.join(OUT, 'perfConfig.js')), { leggiPerfConfig: () => ({}) });
finto(require.resolve(path.join(OUT, 'crossArchive', 'client.js')), {
  IndiceWorker: class {
    async sincronizza(rif) { sincronizzazioni.push(rif); return []; }
    async cerca() { return { risultati: [] }; }
  }
});

const accesso = fs.promises.access;
let appeso = true;
let accessi = 0;
fs.promises.access = (p, ...resto) => {
  accessi++;
  return appeso && p === spento ? new Promise(() => {}) : accesso(p, ...resto);
};

const letture = [];
for (const nome of ['existsSync', 'readFileSync', 'statSync', 'writeFileSync', 'openSync']) {
  const originale = fs[nome];
  fs[nome] = (p, ...resto) => {
    if (String(p).startsWith(spento)) letture.push(nome + ' ' + p);
    return originale(p, ...resto);
  };
}

(async () => {
  console.log('Running archiviRecenti tests...');
  const vivo = setInterval(() => {}, 1000);
  try {
    const { setupCrossArchiveIpc } = require(path.join(OUT, 'ipc', 'crossArchiveIpc.js'));
    setupCrossArchiveIpc();

    const inizio = Date.now();
    const esito = await handlers['cross-archive-archivi']();
    assert.deepStrictEqual(letture, [], 'nessuna lettura sincrona su una cartella non raggiungibile');
    assert.ok(Date.now() - inizio < 3500, 'attesa limitata');
    assert.strictEqual(accessi, 3, 'un solo accesso per cartella');
    assert.strictEqual(esito.ok, true);
    assert.deepStrictEqual(esito.archivi.map(a => [a.nome, a.tipo, a.raggiungibile]),
      [['primo', 'local', true], ['nas-spento', 'local', false], ['ultimo', 'local', true]]);
    assert.match(esito.archivi[0].id, /^[0-9a-f-]{36}$/);
    assert.match(esito.archivi[1].id, /^percorso:[0-9a-f]{16}$/);

    const evento = { sender: { id: 1 } };
    const prima = handlers['cross-archive-search'](evento, { testo: 'a' });
    const seconda = handlers['cross-archive-search'](evento, { testo: 'ab' });
    assert.deepStrictEqual(await prima, { ok: false, annullata: true });
    assert.strictEqual((await seconda).ok, true);
    assert.strictEqual(sincronizzazioni.length, 1, 'la ricerca superata non sincronizza');
    assert.deepStrictEqual(letture, []);

    const { cartellaRaggiungibile } = require(path.join(OUT, 'vaultConfig.js'));
    assert.strictEqual(await cartellaRaggiungibile(primo), true);
    assert.strictEqual(await cartellaRaggiungibile(path.join(radice, 'manca')), false);
    assert.strictEqual(await cartellaRaggiungibile(undefined), false);

    appeso = false;
    fs.writeFileSync(path.join(spento, '.archiview-hub.json'), JSON.stringify({ hubUrl: 'https://hub.example', repoId: 'r' }));
    const tornato = (await handlers['cross-archive-archivi']()).archivi[1];
    assert.deepStrictEqual([tornato.tipo, tornato.raggiungibile], ['shared', true]);
    assert.match(tornato.id, /^[0-9a-f-]{36}$/);
    appeso = true;
    const dinuovo = (await handlers['cross-archive-archivi']()).archivi[1];
    assert.deepStrictEqual([dinuovo.id, dinuovo.tipo, dinuovo.raggiungibile], [tornato.id, 'shared', false], 'id e tipo dalla cache');
    console.log('archiviRecenti tests passed.');
  } finally {
    clearInterval(vivo);
    fs.rmSync(radice, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
