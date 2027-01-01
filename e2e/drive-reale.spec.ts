import { test, expect, launchApp, closeApp, seedWorkspaceOnDisk } from './fixtures';
import { createLocalWorkspace } from './helpers';
import type { ElectronApplication, Page } from '@playwright/test';
import { execFile } from 'child_process';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

const TOKEN = process.env.ARCHIVIEW_DRIVE_REFRESH_TOKEN || '';
const TOKEN_COLLEGA = process.env.ARCHIVIEW_DRIVE_REFRESH_TOKEN_2 || '';
const CARTELLA_CONDIVISA = process.env.ARCHIVIEW_DRIVE_CARTELLA_CONDIVISA || '';
const PREFISSO = 'CI-Drive-';
const VECCHIA_MS = 60 * 60 * 1000;
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test.skip(!TOKEN, 'serve ARCHIVIEW_DRIVE_REFRESH_TOKEN (account Google di prova)');

async function collegaDrive(electronApp: ElectronApplication, token = TOKEN) {
  await electronApp.evaluate(({ app }, token) => {
    const { createRequire } = (process as any).mainModule.require('module');
    const auth = createRequire(app.getAppPath() + '/out/main/main.js')('./ipc/drive/auth');
    auth.writeTokenFile(auth.getGlobalTokenPath(), {
      refresh_token: token,
      scope: 'https://www.googleapis.com/auth/drive.file',
      token_type: 'Bearer',
    });
  }, token);
}

async function pulisciDrive(electronApp: ElectronApplication, nome: string, lotto: string) {
  return electronApp.evaluate(async ({ app }, { prefisso, nome, lotto, primaDi }) => {
    const { createRequire } = (process as any).mainModule.require('module');
    const auth = createRequire(app.getAppPath() + '/out/main/main.js')('./ipc/drive/auth');
    if (!auth.loadSavedTokens()) return [];
    const r = await auth.driveState.drive.files.list({
      q: `(name contains '${prefisso}' or name='${lotto}') and 'me' in owners and trashed=false`,
      fields: 'files(id, name, createdTime)',
    });
    const tolte: string[] = [];
    for (const f of r.data.files || []) {
      const mia = f.name.startsWith(nome) || f.name === lotto;
      if (!mia && (!f.name.startsWith(prefisso) || Date.parse(f.createdTime) > primaDi)) continue;
      await auth.driveState.drive.files.delete({ fileId: f.id });
      tolte.push(f.name);
    }
    return tolte;
  }, { prefisso: PREFISSO, nome, lotto, primaDi: Date.now() - VECCHIA_MS });
}

async function aggiungiScheda(page: Page, segnatura: string, allegati: string[] = []) {
  await page.evaluate(async ([segnatura, allegati]) => {
    const w = window as any;
    w.appData.manoscritti.push({
      id: crypto.randomUUID(), segnatura, cartella: '', tipoDocumento: 'manoscritto',
      tags: '', allegati: (allegati as string[]).map(nome => ({ nome, originalName: nome })), trascrizione: '', lastModified: Date.now(),
    });
    await w.Store.commit();
    await w.flushSalvataggio();
  }, [segnatura, allegati] as const);
}

const drive = (page: Page, metodo: string, ...args: unknown[]) =>
  page.evaluate(([metodo, args]) => (window as any).apiDrive[metodo as string](...(args as unknown[])), [metodo, args] as const);
const erroreDrive = (page: Page, metodo: string, ...args: unknown[]) =>
  page.evaluate(([metodo, args]) => (window as any).apiDrive[metodo as string](...(args as unknown[])).then(() => '', (e: any) => String(e?.message || e)), [metodo, args] as const);
const segnature = (page: Page): Promise<string[]> => page.evaluate(() => (window as any).appData.manoscritti.map((m: any) => m.segnatura).sort());
const suDrive = async (page: Page, cartella: string) =>
  (await drive(page, 'pull', cartella) as any).database.manoscritti.map((m: any) => m.segnatura).sort();

async function sincronizza(page: Page, come: 'caricaSulCloud' | 'scaricaDalCloud') {
  await page.evaluate((f) => (window as any)[f](true), come);
  expect(await page.evaluate(() => (window as any).statoCloud.errore || null), come).toBeNull();
}

async function condividi(page: Page): Promise<string> {
  await page.evaluate(() => (window as any).apiBrowser.setVaultType({ vaultType: 'shared', driveAutofetch: false }));
  await sincronizza(page, 'caricaSulCloud');
  const cfg = await page.evaluate(() => (window as any).apiBrowser.getVaultConfig());
  expect(cfg.sync.sharedVaultId).toBeTruthy();
  return cfg.sync.sharedVaultId;
}

type Pc = { app: ElectronApplication; page: Page; dir: string };

const pronta = (page: Page) => page.waitForFunction(() => (window as any).__appPronta === true, null, { timeout: 30_000 });

test.describe('Google Drive reale', () => {
  test.describe.configure({ timeout: 180_000 });

  let nome = '';
  let lotto = '';
  let altri: Pc[] = [];

  async function altroPc(archivio: string, token = TOKEN): Promise<Pc> {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'archiview-e2e-drive-'));
    seedWorkspaceOnDisk(dir, archivio);
    const { app, page } = await launchApp(dir);
    const pc = { app, page, dir };
    altri.push(pc);
    await pronta(page);
    await collegaDrive(app, token);
    expect(await drive(page, 'checkAuth')).toBe(true);
    return pc;
  }

  async function unisciti(pc: Pc, cartella: string) {
    const base = path.join(pc.dir, 'uniti');
    fs.mkdirSync(base);
    const ricaricata = pc.page.waitForEvent('domcontentloaded');
    await pc.page.evaluate(([id, base]) => {
      (window as any).apiDrive.joinByFolderId(id, 'Unito', base, { driveAutofetch: false }).catch(() => {});
    }, [cartella, base]);
    await ricaricata;
    await pronta(pc.page);
    return path.join(base, 'Unito');
  }

  test.beforeEach(async ({ page, electronApp, userDataDir }, info) => {
    nome = `${PREFISSO}${Date.now()}-${info.workerIndex}`;
    lotto = `${new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)}-${crypto.randomBytes(2).toString('hex')}`;
    altri = [];
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), nome);
    await collegaDrive(electronApp);
    expect(await drive(page, 'checkAuth')).toBe(true);
  });

  test.afterEach(async ({ electronApp }) => {
    for (const pc of altri) {
      await closeApp(pc.app);
      try { fs.rmSync(pc.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
    }
    try {
      await pulisciDrive(electronApp, nome, lotto);
    } catch (e) {
      console.warn(`[drive-reale] pulizia di ${nome} non riuscita, la toglie il giro successivo:`, e);
    }
  });

  test('invio, elenco archivi, ricezione, ora di modifica e storico versioni', async ({ page }) => {
    await aggiungiScheda(page, 'DRIVE-1');
    const t1 = await drive(page, 'sync', null) as number;
    expect(t1).toBeGreaterThan(0);

    const archivi = await drive(page, 'listVaults') as any[];
    const cartella = archivi.find((a) => a.name === `${nome}_ArchiView`);
    expect(cartella, 'cartella dell\'archivio su Drive').toBeTruthy();

    const ricevuto = await drive(page, 'pull', cartella.id) as any;
    expect(ricevuto.database.manoscritti.map((m: any) => m.segnatura)).toContain('DRIVE-1');
    expect(ricevuto.driveModifiedTime).toBeGreaterThan(0);

    expect(await drive(page, 'checkUpdates', cartella.id)).toBe(ricevuto.driveModifiedTime);

    await aggiungiScheda(page, 'DRIVE-2');
    await drive(page, 'sync', ricevuto.driveModifiedTime);
    const dopo = await drive(page, 'pull', cartella.id) as any;
    expect(dopo.database.manoscritti.map((m: any) => m.segnatura).sort()).toEqual(['DRIVE-1', 'DRIVE-2']);

    const fileId = await drive(page, 'getDbFileId');
    expect(fileId).toBeTruthy();
    await expect.poll(async () => ((await drive(page, 'listRevisions', fileId)) as any[]).length, { timeout: 30_000 })
      .toBeGreaterThanOrEqual(2);
  });

  test('un invio basato su una versione più vecchia di quella su Drive viene rifiutato con 409', async ({ page }) => {
    await aggiungiScheda(page, 'BASE');
    const t1 = await drive(page, 'sync', null) as number;

    await aggiungiScheda(page, 'IN RITARDO');
    expect(await erroreDrive(page, 'sync', t1 - 60_000)).toContain('409_CONFLICT');
  });

  test('condivisione: il codice d\'invito porta alla cartella, un altro PC si unisce e le schede vanno nei due sensi', async ({ page }) => {
    await aggiungiScheda(page, 'COND-A');
    const cartella = await condividi(page);
    const codice = await drive(page, 'generateInvite') as string;
    const b = await altroPc('Altro');
    expect(await drive(b.page, 'decodeInvite', codice)).toEqual({ vaultId: cartella, vaultName: `${nome}_ArchiView` });

    const permessi = await drive(page, 'listPermissions') as any[];
    expect(permessi.map(p => p.role)).toEqual(['owner']);
    const stato = await drive(page, 'status') as any;
    expect(stato).toMatchObject({ isAuthenticated: true, user: permessi[0].emailAddress });

    await unisciti(b, cartella);
    expect(await segnature(b.page)).toEqual(['COND-A']);
    await aggiungiScheda(b.page, 'COND-B');
    await sincronizza(b.page, 'caricaSulCloud');
    await sincronizza(page, 'scaricaDalCloud');
    expect(await segnature(page)).toEqual(['COND-A', 'COND-B']);
  });

  test('allegati: caricati a blocchi, identici sull\'altro PC, orfani tolti senza toccare gli altri', async ({ page, userDataDir }) => {
    const grande = crypto.randomBytes(6 * 1024 * 1024);
    const piccolo = crypto.randomBytes(2048);
    const locali = path.join(userDataDir, 'ws', nome, 'allegati_manoscritti');
    fs.mkdirSync(locali, { recursive: true });
    fs.writeFileSync(path.join(locali, 'grande.bin'), grande);
    fs.writeFileSync(path.join(locali, 'piccolo.bin'), piccolo);
    await aggiungiScheda(page, 'ALL-GRANDE', ['grande.bin']);
    await aggiungiScheda(page, 'ALL-PICCOLO', ['piccolo.bin']);
    const cartella = await condividi(page);

    const b = await altroPc('Altro');
    const dirB = path.join(await unisciti(b, cartella), 'allegati_manoscritti');
    await sincronizza(b.page, 'scaricaDalCloud');
    expect(fs.readFileSync(path.join(dirB, 'grande.bin')).equals(grande), 'grande identico').toBe(true);
    expect(fs.readFileSync(path.join(dirB, 'piccolo.bin')).equals(piccolo), 'piccolo identico').toBe(true);

    await page.evaluate(async () => {
      const w = window as any;
      const m = w.appData.manoscritti.find((x: any) => x.segnatura === 'ALL-GRANDE');
      Object.assign(m, { allegati: [], lastModified: Date.now() });
      await w.Store.commit();
      await w.flushSalvataggio();
    });
    await sincronizza(page, 'caricaSulCloud');
    expect(await drive(page, 'pulisciAllegatiOrfani')).toEqual({ deletedLocal: 0, deletedDrive: 2 });

    fs.rmSync(path.join(dirB, 'piccolo.bin'));
    await sincronizza(b.page, 'scaricaDalCloud');
    expect(fs.readFileSync(path.join(dirB, 'piccolo.bin')).equals(piccolo), 'piccolo di nuovo scaricato').toBe(true);
  });

  test('due invii nello stesso istante: la versione dell\'altro torna su Drive e le schede si uniscono', async ({ page }) => {
    await aggiungiScheda(page, 'BASE');
    const cartella = await condividi(page);
    const b = await altroPc('Altro');
    await unisciti(b, cartella);
    await aggiungiScheda(page, 'INSIEME-A');
    await aggiungiScheda(b.page, 'INSIEME-B');

    await b.app.evaluate(({ app }) => {
      const { createRequire } = (process as any).mainModule.require('module');
      const files = createRequire(app.getAppPath() + '/out/main/main.js')('./ipc/drive/auth').driveState.drive.files;
      const g = globalThis as any;
      const vero = files.update.bind(files);
      const via = new Promise<void>(r => { g.__via = r; });
      files.update = async (...a: any[]) => {
        files.update = vero;
        g.__fermo = true;
        await via;
        return vero(...a);
      };
    });
    await b.page.evaluate(() => { (window as any).__invio = (window as any).caricaSulCloud(false); });
    await expect.poll(() => b.app.evaluate(() => !!(globalThis as any).__fermo), { timeout: 60_000 }).toBe(true);
    await sincronizza(page, 'caricaSulCloud');
    expect(await suDrive(page, cartella)).toEqual(['BASE', 'INSIEME-A']);

    await b.app.evaluate(() => (globalThis as any).__via());
    await expect(b.page.locator('#toast-container', { hasText: 'Unione automatica' })).toBeVisible({ timeout: 60_000 });
    await b.page.evaluate(() => (window as any).__invio);
    expect(await suDrive(page, cartella)).toEqual(['BASE', 'INSIEME-A', 'INSIEME-B']);
    await sincronizza(page, 'scaricaDalCloud');
    for (const p of [page, b.page]) expect(await segnature(p)).toEqual(['BASE', 'INSIEME-A', 'INSIEME-B']);
  });

  test('storico: una versione precedente si ripristina e l\'altro PC la riceve', async ({ page }) => {
    await aggiungiScheda(page, 'STORICO-1');
    const cartella = await condividi(page);
    await aggiungiScheda(page, 'STORICO-2');
    await sincronizza(page, 'caricaSulCloud');

    const ripristinata = await page.evaluate(async () => {
      const w = window as any;
      const { fileId, revisions } = await w.elencaRevisioniCloud();
      return { quante: revisions.length, ok: await w.ripristinaRevisioneCloud(fileId, revisions[revisions.length - 1].id) };
    });
    expect(ripristinata).toEqual({ quante: 2, ok: true });
    expect(await segnature(page)).toEqual(['STORICO-1']);
    const b = await altroPc('Altro');
    await unisciti(b, cartella);
    expect(await segnature(b.page)).toEqual(['STORICO-1']);
  });

  test('cartella omonima, database danneggiato e cartella eliminata: errore chiaro, niente sovrascritto', async ({ page, electronApp }) => {
    await aggiungiScheda(page, 'PRIMA');
    const cartella = await condividi(page);

    const b = await altroPc(nome);
    await aggiungiScheda(b.page, 'OMONIMA');
    expect(await erroreDrive(b.page, 'sync', null)).toContain('CARTELLA_OMONIMA');
    expect(await suDrive(page, cartella)).toEqual(['PRIMA']);

    const suFile = (operazione: 'rovina' | 'leggi' | 'elimina', id: string) => electronApp.evaluate(async ({ app }, { operazione, id }) => {
      const { createRequire } = (process as any).mainModule.require('module');
      const { files } = createRequire(app.getAppPath() + '/out/main/main.js')('./ipc/drive/auth').driveState.drive;
      if (operazione === 'rovina') await files.update({ fileId: id, media: { mimeType: 'application/json', body: '{"manoscritti": [' } });
      if (operazione === 'elimina') await files.delete({ fileId: id });
      if (operazione === 'leggi') return (await files.get({ fileId: id, alt: 'media' }, { responseType: 'text' })).data;
    }, { operazione, id });
    const db = await drive(page, 'getDbFileId') as string;
    await suFile('rovina', db);
    expect(await erroreDrive(page, 'pull', cartella)).toContain('DB_DRIVE_ILLEGGIBILE');
    await page.evaluate(() => (window as any).caricaSulCloud(true));
    expect(await page.evaluate(() => (window as any).statoCloud.errore)).toContain('danneggiato');
    expect(await suFile('leggi', db)).toBe('{"manoscritti": [');

    await suFile('elimina', cartella);
    await expect.poll(() => erroreDrive(page, 'pull', cartella), { timeout: 30_000 }).toContain('non esiste o è stato eliminato');
    expect(await segnature(page)).toEqual(['PRIMA']);
  });

  test('telefono: legge le schede, invia un lotto una volta sola, il desktop lo riceve e i documenti si copiano', async ({ page, electronApp }) => {
    await aggiungiScheda(page, 'TEL-1');
    await condividi(page);
    const token = await electronApp.evaluate(async ({ app }) => {
      const { createRequire } = (process as any).mainModule.require('module');
      const auth = createRequire(app.getAppPath() + '/out/main/main.js')('./ipc/drive/auth');
      return (await auth.driveState.oauth2Client.getAccessToken()).token as string;
    });
    const telefono = async (azione: string) => {
      const { stdout } = await promisify(execFile)(process.execPath, [path.join(__dirname, 'telefono-drive.mjs')], {
        timeout: 90_000,
        env: { ...process.env, TOKEN_TELEFONO: token, LAVORO_TELEFONO: JSON.stringify({
          azione, archivio: nome, copia: `${nome} documento`,
          lotto: { formato: 'archiview-scanner/lotto', versione: 1, id: lotto, creatoIl: new Date().toISOString(), archivio: nome, titolo: 'Dal telefono', destinazione: { tipo: 'nessuna' } },
          pagine: ['1r', '1v'].map((etichetta, i) => ({ file: `p000${i + 1}.png`, etichetta, base64: PNG })),
        }) },
      });
      return JSON.parse(stdout.slice(stdout.lastIndexOf('ESITO ') + 6));
    };

    expect(await telefono('invia')).toEqual({ visto: true, schede: ['TEL-1'], inViaggio: true });
    const scanner = (metodo: string) => page.evaluate((m) => (window as any).apiScanner[m](), metodo) as Promise<any>;
    await expect.poll(async () => (await scanner('controllaDrive')).qui, { timeout: 30_000 })
      .toEqual([{ id: lotto, pagine: 2, destinazione: { tipo: 'nessuna' } }]);
    expect(await scanner('riceviDaDrive')).toMatchObject({ success: true, ricevuti: [lotto], nonRimossi: [] });
    const arrivati = (await scanner('elenca')).lotti;
    expect(arrivati.map((l: any) => [l.id, l.titolo, l.pagine.map((p: any) => p.etichetta)])).toEqual([[lotto, 'Dal telefono', ['1r', '1v']]]);
    expect(await telefono('stato')).toEqual({ inViaggio: false });

    expect(await telefono('copia')).toEqual({ prima: { 'a.txt': 'uno', 'b.txt': 'due' }, dopo: { 'a.txt': 'uno cambiato' }, eliminata: null });
  });

  test('due account: invito per e-mail, elenco dei membri e rimozione; senza Picker il collega non vede la cartella', async ({ page }) => {
    test.skip(!TOKEN_COLLEGA, 'serve ARCHIVIEW_DRIVE_REFRESH_TOKEN_2 (secondo account Google di prova)');
    await aggiungiScheda(page, 'PRIVATA');
    const cartella = await condividi(page);
    const b = await altroPc('Altro', TOKEN_COLLEGA);
    const { user } = await drive(b.page, 'status') as any;
    expect(user).toContain('@');
    const membri = async () => (await drive(page, 'listPermissions') as any[]).map(p => [p.emailAddress, p.role]);
    expect((await membri()).map(m => m[1])).toEqual(['owner']);

    await drive(page, 'shareVault', user);
    expect(await membri()).toContainEqual([user, 'writer']);
    expect(await erroreDrive(b.page, 'pull', cartella)).toMatch(/non è sul Drive|non esiste|non è autorizzato/);

    const id = (await drive(page, 'listPermissions') as any[]).find(p => p.emailAddress === user).id;
    await drive(page, 'removePermission', id);
    await expect.poll(async () => (await membri()).map(m => m[1]), { timeout: 30_000 }).toEqual(['owner']);
  });

  test('due account sulla cartella già scelta nel Picker: schede e allegati nei due sensi', async ({ page, userDataDir }) => {
    test.skip(!TOKEN_COLLEGA || !CARTELLA_CONDIVISA, 'servono ARCHIVIEW_DRIVE_REFRESH_TOKEN_2 e ARCHIVIEW_DRIVE_CARTELLA_CONDIVISA');
    const [daA, daB] = [crypto.randomBytes(2048), crypto.randomBytes(2048)];
    const dirA = path.join(userDataDir, 'ws', nome, 'allegati_manoscritti');
    fs.mkdirSync(dirA, { recursive: true });
    fs.writeFileSync(path.join(dirA, `${nome}-a.bin`), daA);
    await aggiungiScheda(page, `${nome}-A`, [`${nome}-a.bin`]);
    await page.evaluate((id) => (window as any).apiBrowser.setVaultType({ vaultType: 'shared', sharedVaultId: id, driveAutofetch: false }), CARTELLA_CONDIVISA);
    await sincronizza(page, 'caricaSulCloud');

    const b = await altroPc('Altro', TOKEN_COLLEGA);
    const dirB = path.join(await unisciti(b, CARTELLA_CONDIVISA), 'allegati_manoscritti');
    expect(await segnature(b.page)).toContain(`${nome}-A`);
    expect((await b.page.evaluate(() => (window as any).apiBrowser.getVaultConfig())).vaultType).toBe('shared');
    await sincronizza(b.page, 'scaricaDalCloud');
    expect(fs.readFileSync(path.join(dirB, `${nome}-a.bin`)).equals(daA), 'allegato di A').toBe(true);

    fs.writeFileSync(path.join(dirB, `${nome}-b.bin`), daB);
    await aggiungiScheda(b.page, `${nome}-B`, [`${nome}-b.bin`]);
    await sincronizza(b.page, 'caricaSulCloud');
    await sincronizza(page, 'scaricaDalCloud');
    expect(await segnature(page)).toEqual(expect.arrayContaining([`${nome}-A`, `${nome}-B`]));
    expect(fs.readFileSync(path.join(dirA, `${nome}-b.bin`)).equals(daB), 'allegato di B').toBe(true);
  });
});
