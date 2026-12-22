const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');
const { EventEmitter } = require('events');

const OUT = path.join(__dirname, '..', 'out', 'main');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'av-login-'));
const stato = { workspacePath: '' };
const flags = { isPersonalCloud: true, sharedVaultId: null };

const aperti = [];
const server = [];
const revocati = [];
const notifiche = [];
let prossimoToken = {};
let attesaScambio = null;

function stub(id, exports) {
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

class ClientFinto extends EventEmitter {
  constructor() { super(); this.credentials = {}; }
  setCredentials(c) { this.credentials = c; }
  async generateCodeVerifierAsync() { return { codeVerifier: 'v', codeChallenge: 'c' }; }
  generateAuthUrl(p) { return 'https://google.test/?state=' + p.state; }
  async getToken() {
    const tokens = { ...prossimoToken };
    if (attesaScambio) await attesaScambio;
    this.emit('tokens', tokens);
    return { tokens };
  }
  async revokeToken(t) {
    revocati.push(t);
    if (t === 'giaRevocato') throw new Error('invalid_token');
  }
}
let rifiutaToken = false;
const google = {
  auth: { OAuth2: ClientFinto },
  drive: ({ auth }) => ({
    files: { list: async () => {
      if (rifiutaToken) throw Object.assign(new Error('invalid_grant'), { code: 401 });
      return { data: { files: [] } };
    } },
    about: { get: async () => ({ data: { user: { emailAddress: auth.credentials.access_token + '@test' } } }) }
  })
};

stub(require.resolve('electron'), {
  app: { getPath: () => userData },
  shell: { openExternal: (u) => { aperti.push(u); } },
  safeStorage: { isEncryptionAvailable: () => false }
});
stub(require.resolve('@googleapis/drive'), google);
stub(require.resolve(path.join(OUT, 'workspaceManager.js')), {
  state: stato, getActiveVaultFlags: () => flags, getAllSettings: () => ({}),
  finestraPrincipale: () => ({ webContents: { send: (canale) => notifiche.push(canale) } })
});
stub(require.resolve(path.join(OUT, 'logAuth.js')), { scriviLogAuth: async () => {}, rimuoviLogVecchi: async () => {} });
stub(path.join(OUT, 'ipc', 'cloudCredentials.js'), { GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'segreto' });
const vero = require(path.join(OUT, 'ipc', 'loopbackServer.js'));
stub(require.resolve(path.join(OUT, 'ipc', 'loopbackServer.js')), {
  ...vero,
  avviaServerLoopback: async (_porta, gestore) => {
    const s = { gestore, chiuso: false, close() { this.chiuso = true; } };
    server.push(s);
    return s;
  }
});
const store = require(path.join(OUT, 'cloudTokenStore.js'));
const auth = require(path.join(OUT, 'ipc', 'drive', 'auth.js'));

const attendi = (ms = 20) => new Promise(r => setTimeout(r, ms));
const esitoDi = (p) => Promise.race([
  p.then(() => 'ok', (e) => e.message),
  attendi(300).then(() => 'appeso')
]);
const leggi = (p) => fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;

function apri(nome) {
  stato.workspacePath = path.join(userData, 'archivi', nome);
  fs.mkdirSync(stato.workspacePath, { recursive: true });
  return store.tokenPathFor('google', store.activeVaultKey());
}

async function rispondi(indice = server.length - 1) {
  const url = new URL(aperti[aperti.length - 1]);
  await server[indice].gestore(
    { url: '/oauth2callback?code=x&state=' + url.searchParams.get('state') },
    { writeHead() { this.headersSent = true; }, end() {} }
  );
}

(async () => {
  const origErr = console.error;
  const origWarn = console.warn;
  console.warn = () => {};
  console.error = () => {};
  try {
    console.log('Running loginDrive tests...');

    const slotA = apri('A');
    prossimoToken = { access_token: 'a1', refresh_token: 'rA' };
    const primo = auth.authenticateDrive();
    const secondo = auth.authenticateDrive();
    await attendi();
    assert.strictEqual(aperti.length, 1, 'un solo browser per due richieste insieme');
    await rispondi();
    assert.strictEqual(await esitoDi(primo), 'ok');
    assert.strictEqual(await esitoDi(secondo), 'ok');
    assert.strictEqual(leggi(slotA).refresh_token, 'rA');
    assert.strictEqual(leggi(slotA).email, 'a1@test');
    console.log('✅ Test 1: due richieste insieme aspettano lo stesso login.');

    const vecchio = auth.authenticateDrive(true);
    const esitoVecchio = esitoDi(vecchio);
    await attendi();
    const nuovo = auth.authenticateDrive(true);
    assert.match(await esitoVecchio, /ACCESSO_ANNULLATO/, 'il login sostituito non resta appeso');
    await attendi();
    prossimoToken = { access_token: 'a2', refresh_token: 'rA2' };
    await rispondi();
    assert.strictEqual(await esitoDi(nuovo), 'ok');
    assert.strictEqual(leggi(slotA).refresh_token, 'rA2');
    assert.ok(server.every(s => s.chiuso), 'nessun server lasciato aperto');
    console.log('✅ Test 2: un nuovo login forzato annulla quello in attesa.');

    rifiutaToken = true;
    const inAttesa = auth.authenticateDrive();
    await attendi();
    const quanti = aperti.length;
    const interno = auth.authenticateDrive();
    await attendi();
    assert.strictEqual(aperti.length, quanti, 'una richiesta interna non riapre la scheda');
    const daClic = auth.authenticateDrive(false, true);
    await attendi();
    assert.strictEqual(aperti.length, quanti + 1, 'un clic dell\'utente riapre la scheda');
    assert.strictEqual(aperti[quanti], aperti[quanti - 1], 'stesso login, stesso indirizzo');
    rifiutaToken = false;
    await rispondi();
    assert.deepStrictEqual([await esitoDi(inAttesa), await esitoDi(interno), await esitoDi(daClic)], ['ok', 'ok', 'ok']);
    console.log('✅ Test 3: scheda chiusa per sbaglio, il clic la riapre sullo stesso login.');

    let sblocca;
    attesaScambio = new Promise(r => { sblocca = r; });
    const durante = esitoDi(auth.authenticateDrive(true));
    await attendi();
    const risposta = rispondi();
    await attendi();
    await auth.logoutDrive();
    assert.match(await durante, /ACCESSO_ANNULLATO/, 'il logout chiude il login in attesa');
    sblocca();
    attesaScambio = null;
    await risposta;
    assert.strictEqual(leggi(slotA), null, 'uno scambio finito dopo il logout non riscrive il token');
    console.log('✅ Test 4: il logout annulla il login, anche a scambio iniziato.');

    const slotB = apri('B');
    fs.writeFileSync(slotB, JSON.stringify({ access_token: 'b1', refresh_token: 'rB' }));
    apri('A');
    const loginA = auth.authenticateDrive(true);
    await attendi();
    apri('B');
    assert.strictEqual(auth.loadSavedTokens(), true);
    notifiche.length = 0;
    prossimoToken = { access_token: 'a3', refresh_token: 'rA3' };
    await rispondi();
    assert.strictEqual(await esitoDi(loginA), 'ok');
    assert.strictEqual(leggi(slotA)?.refresh_token, 'rA3', 'il token va all\'archivio che ha chiesto il login');
    assert.strictEqual(leggi(slotB).refresh_token, 'rB', 'l\'archivio aperto dopo tiene il suo');
    assert.strictEqual(auth.driveState.oauth2Client.credentials.refresh_token, 'rB');
    assert.deepStrictEqual(notifiche, []);
    console.log('✅ Test 5: cambiando archivio durante il login, il token resta a chi l\'ha chiesto.');

    apri('A');
    auth.loadSavedTokens();
    const clientA = auth.driveState.oauth2Client;
    apri('B');
    auth.loadSavedTokens();
    clientA.emit('tokens', { access_token: 'a4' });
    assert.strictEqual(leggi(slotB).access_token, 'b1', 'il rinnovo di A non finisce in B');
    assert.strictEqual(leggi(slotA).access_token, 'a4');
    assert.strictEqual(leggi(slotA).refresh_token, 'rA3');
    console.log('✅ Test 6: un rinnovo che arriva dopo il cambio di archivio va nello slot giusto.');

    fs.writeFileSync(slotB, JSON.stringify({ refresh_token: 'giaRevocato' }));
    fs.writeFileSync(store.tokenPathFor('google', 'global'), JSON.stringify({ refresh_token: 'rGlobale' }));
    flags.sharedVaultId = 'cartella';
    fs.writeFileSync(store.tokenPathFor('google', 'cartella'), JSON.stringify({ refresh_token: 'rGlobale' }));
    revocati.length = 0;
    await auth.logoutDrive();
    assert.deepStrictEqual(revocati.sort(), ['giaRevocato', 'rGlobale'], 'ogni token distinto, una volta, anche se uno fallisce');
    assert.strictEqual(leggi(slotB), null);
    assert.strictEqual(leggi(store.tokenPathFor('google', 'global')), null);
    console.log('✅ Test 7: il logout revoca ogni token distinto.');

    console.log('Tutti i test loginDrive passati con successo!');
  } catch (e) {
    origErr(e);
    process.exitCode = 1;
  } finally {
    console.error = origErr;
    console.warn = origWarn;
    fs.rmSync(userData, { recursive: true, force: true });
  }
})();
