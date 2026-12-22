const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const OUT = path.join(__dirname, '..', 'out', 'main');
const radice = fs.mkdtempSync(path.join(os.tmpdir(), 'av-basi-'));
const documenti = path.join(radice, 'Documenti');
const scelta = path.join(radice, 'Scelta');
const altra = path.join(radice, 'Altra');
for (const d of [documenti, scelta, altra]) fs.mkdirSync(d);
delete process.env.ARCHIVIEW_E2E_USER_DATA;

function stub(id, exports) {
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

const canali = {};
const aperti = [];
let impostazioni = {};
let dialogo = { canceled: true, filePaths: [] };
stub(require.resolve('electron'), {
  ipcMain: { handle: (nome, fn) => { canali[nome] = fn; } },
  dialog: { showOpenDialog: async () => dialogo },
  app: { getPath: () => documenti }
});
stub(require.resolve(path.join(OUT, 'workspaceManager.js')), {
  state: { workspacePath: '', mainWindow: null },
  initWorkspace: (p) => aperti.push(p),
  getAllSettings: () => impostazioni,
  saveAllSettings: (n) => { impostazioni = { ...impostazioni, ...n }; }
});

(async () => {
  console.log('Running basiArchivio tests...');
  const origErr = console.error;
  console.error = () => {};
  try {
    require(path.join(OUT, 'ipc', 'workspaceIpc.js')).setupWorkspaceIpc();
    const crea = (base, nome) => canali['create-workspace-in-path'](null, base, nome, null);
    const clona = (base, nome) => canali['clone-workspace-hub'](null, base, nome, null, {});

    for (const base of [scelta, '\\\\host\\condivisa', '//host/condivisa', 'relativa', '', null, 42, path.join(documenti, 'sotto')]) {
      assert.strictEqual(await crea(base, 'A'), false, `create-workspace-in-path accetta ${base}`);
      assert.strictEqual(await clona(base, 'A'), false, `clone-workspace-hub accetta ${base}`);
    }
    assert.deepStrictEqual(aperti, []);
    assert.deepStrictEqual(fs.readdirSync(scelta), []);

    assert.strictEqual(await crea(documenti, 'Nei documenti'), true, 'la cartella Documenti è sempre ammessa');

    assert.strictEqual(await canali['select-base-directory'](null, 't'), null);
    assert.strictEqual(impostazioni.lastVaultBasePath, undefined, 'dialogo annullato: niente da ricordare');

    dialogo = { canceled: false, filePaths: [scelta] };
    assert.strictEqual(await canali['select-base-directory'](null, 't'), scelta);
    assert.strictEqual(impostazioni.lastVaultBasePath, scelta, 'la ricorda il main');
    assert.strictEqual(await crea(scelta, 'Uno'), true);
    assert.strictEqual(await clona(scelta, 'Due'), true);

    dialogo = { canceled: false, filePaths: [altra] };
    await canali['select-base-directory'](null, 't');
    assert.strictEqual(await crea(scelta, 'Tre'), true, 'una scelta precedente vale per tutta la sessione');

    delete require.cache[require.resolve(path.join(OUT, 'ipc', 'basiArchivio.js'))];
    const { baseApprovata } = require(path.join(OUT, 'ipc', 'basiArchivio.js'));
    assert.strictEqual(baseApprovata(altra), true, 'dopo un riavvio vale l\'ultima scelta');
    assert.strictEqual(baseApprovata(scelta), false);
    console.log('✅ MN2: un archivio nasce solo in una posizione scelta dal dialogo o nei Documenti.');
  } finally {
    console.error = origErr;
    fs.rmSync(radice, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
