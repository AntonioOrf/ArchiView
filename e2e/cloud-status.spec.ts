import { test, expect } from './fixtures';
import { createLocalWorkspace } from './helpers';
import * as fs from 'fs';
import * as path from 'path';

test.use({ seedWorkspace: 'CloudState' });

async function impostaStato(page: any, patch: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  await page.evaluate(({ patch, extra }) => {
    Object.assign((window as any).statoCloud, patch);
    Object.assign(window as any, extra);
    (window as any).aggiornaCloudStatus();
  }, { patch, extra });
}

test.describe('Controllo cloud unico', () => {
  test.beforeEach(async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'CloudState');
  });

  for (const caso of [
    { nome: 'il valore del proprio archivio', valore: (ws: string) => ({ [ws]: 111, 'X:\\altro': 999 }), atteso: 111 },
    { nome: 'zero se la mappa ha solo altri archivi', valore: () => ({ 'X:\\altro': 999 }), atteso: 0 },
    { nome: 'il vecchio numero unico', valore: () => 777, atteso: 777 },
  ]) {
    test(`MG7: all'avvio ultimoCaricamento prende ${caso.nome}`, async ({ page, electronApp, userDataDir }) => {
      const { launchApp, closeApp } = await import('./fixtures');
      const ws = path.join(userDataDir, 'ws', 'CloudState');
      await page.evaluate((v) => (window as any).apiSettings.patch({ lastSyncTime: v }), caso.valore(ws));
      await closeApp(electronApp);
      const { app, page: page2 } = await launchApp(userDataDir);
      try {
        await page2.waitForFunction(() => (window as any).__appPronta === true, null, { timeout: 15_000 });
        expect(await page2.evaluate(() => (window as any).ultimoCaricamento)).toBe(caso.atteso);
      } finally {
        await closeApp(app);
      }
    });
  }

  test('MG7: con un Hub collegato ultimoCaricamento viene dalla sua config', async ({ page, electronApp, userDataDir }) => {
    const { launchApp, closeApp } = await import('./fixtures');
    await page.evaluate(() => (window as any).apiSettings.patch({ lastSyncTime: 777 }));
    fs.writeFileSync(path.join(userDataDir, 'ws', 'CloudState', '.archiview-hub.json'),
      JSON.stringify({ hubUrl: 'http://127.0.0.1:9', repoId: 'r1', version: 1, lastLoadedAt: 333, attachmentsMode: 'off' }));
    await closeApp(electronApp);
    const { app, page: page2 } = await launchApp(userDataDir);
    try {
      await page2.waitForFunction(() => (window as any).__appPronta === true, null, { timeout: 15_000 });
      expect(await page2.evaluate(() => (window as any).ultimoCaricamento)).toBe(333);
    } finally {
      await closeApp(app);
    }
  });

  test('primo scaricamento da Drive fallito: al riavvio si dice perché, una volta sola', async ({ page, electronApp, userDataDir }) => {
    const { launchApp, closeApp } = await import('./fixtures');
    await page.evaluate(() => (window as any).apiSettings.patch({ primoScaricamentoFallito: 'DB_DRIVE_ASSENTE' }));
    await closeApp(electronApp);
    const { app, page: page2 } = await launchApp(userDataDir);
    try {
      await expect(page2.locator('#toast-container')).toContainText('non c\'è ancora un database', { timeout: 15_000 });
      await expect(page2.locator('#toast-container').getByRole('button', { name: 'Ricevi ora' })).toBeVisible();
      expect(await page2.evaluate(async () => (await (window as any).apiSettings.get()).primoScaricamentoFallito ?? null)).toBeNull();
    } finally {
      await closeApp(app);
    }
  });

  test('MG7: registrare una sync tocca solo il valore di questo archivio', async ({ page, userDataDir }) => {
    const ws = path.join(userDataDir, 'ws', 'CloudState');
    const esito = await page.evaluate(async () => {
      const w = window as any;
      await w.apiSettings.patch({ lastSyncTime: 777 });
      await w.registraUltimoCaricamento(5);
      const daNumero = (await w.apiSettings.get()).lastSyncTime;
      await w.apiSettings.patch({ lastSyncTime: { 'X:\\altro': 999 } });
      await w.registraUltimoCaricamento(6);
      return { daNumero, mappa: (await w.apiSettings.get()).lastSyncTime, ora: w.ultimoCaricamento };
    });
    expect(esito).toEqual({ daNumero: { [ws]: 5 }, mappa: { 'X:\\altro': 999, [ws]: 6 }, ora: 6 });
  });

  test('vault cloud allineato: "Sincronizzato" e popover con le tre azioni + i due dettagli', async ({ page }) => {
    await impostaStato(page, { vaultCloud: true, autenticato: true, inEntrata: false, pendenti: false, errore: null });

    await expect(page.locator('#cloud-status-btn')).toHaveAttribute('data-stato', 'ok');
    await expect(page.locator('#cloud-status-label')).toHaveText('Sincronizzato');

    await page.locator('#cloud-status-btn').click();
    const voci = page.locator('#custom-context-menu [role="menuitem"]');
    await expect(voci).toHaveCount(5);
    for (const testo of ['Controlla aggiornamenti', 'Ricevi modifiche', 'Invia modifiche', 'Vedi modifiche', 'Storico versioni']) {
      await expect(page.locator('#custom-context-menu')).toContainText(testo);
    }
  });

  test('aggiornamenti in entrata: il numero finisce nell\'etichetta', async ({ page }) => {
    await impostaStato(
      page,
      { vaultCloud: true, autenticato: true, inEntrata: true },
      { incomingChanges: [{ id: 'a' }, { id: 'b' }], incomingStructuralChanges: [{ label: 'x' }] },
    );

    await expect(page.locator('#cloud-status-btn')).toHaveAttribute('data-stato', 'entrata');
    await expect(page.locator('#cloud-status-label')).toHaveText('3 in entrata');
  });

  test('F18 — il nome di una cartella eliminata da un collega si vede alla lettera, non come markup', async ({ page }) => {
    await page.evaluate(() => {
      const w = window as any;
      w.impostaModificheInEntrata(true);
      w.incomingChanges = [];
      w.incomingStructuralChanges = [{ icon: 'folder-minus', label: 'Cartella eliminata: <b>x</b> (da <a href="https://example.org">Rossi</a>)' }];
      w.renderSourceControl();
    });
    const lista = page.locator('#source-control-list');
    await expect(lista).toContainText('<b>x</b>');
    expect(await lista.locator('b, a').count()).toBe(0);
  });

  test('modifiche locali: lo stato dice quante ne restano da inviare', async ({ page }) => {
    await page.evaluate(() => {
      (window as any).ultimoCaricamento = 1000;
      // @ts-ignore
      appData.manoscritti.push({ id: 'p1', cartella: '', segnatura: 'P1', lastModified: 5000, allegati: [] });
      (window as any).statoCloud.vaultCloud = true;
      (window as any).statoCloud.autenticato = true;
      (window as any).impostaModifichePendenti(true);
    });

    await expect(page.locator('#cloud-status-btn')).toHaveAttribute('data-stato', 'pendenti');
    await expect(page.locator('#cloud-status-label')).toHaveText('1 da inviare');
  });

  test('DR7: con l\'orologio sfasato contano le schede cambiate rispetto alla base', async ({ page }) => {
    await page.evaluate(async () => {
      const w = window as any;
      const scheda = (id: string, segnatura: string, lastModified: number) => ({ id, segnatura, cartella: '', lastModified, allegati: [] });
      const base = [scheda('s-1', 'Uno', 100), scheda('s-2', 'Due', 100)];
      w.appData.baseObjects = Object.fromEntries(base.map(m => [m.id, m]));
      w.appData.baseHashes = Object.fromEntries(base.map(m => [m.id, w.getRecordHash(m)]));
      w.appData.manoscritti = [scheda('s-1', 'Uno', 5000), scheda('s-2', 'Due mia', 10)];
      w.ultimoCaricamento = 1000;
      w.hubConfig = null;
      w.driveStatus = { isAuthenticated: true, user: 'a@example.org' };
      w.getApiCloud = async () => ({
        checkUpdates: async () => 2000,
        pull: async () => ({ database: { schemaVersion: w.Model.SCHEMA_VERSION, cartelle: [], tipiDocumento: [],
          manoscritti: [scheda('s-1', 'Uno del collega', 10), scheda('s-2', 'Due', 5000)] } })
      });
      w.statoCloud.vaultCloud = true;
      w.statoCloud.autenticato = true;
      w.impostaModifichePendenti(true);
    });
    await expect(page.locator('#cloud-status-label')).toHaveText('1 da inviare');

    const entrata = await page.evaluate(async () => {
      const w = window as any;
      await w.controllaModificheInEntrata();
      return w.incomingChanges.map((m: any) => m.id);
    });
    expect(entrata).toEqual(['s-1']);
    await expect(page.locator('#source-control-count')).toHaveText('2');
  });

  test('B4: con una sincronizzazione in corso la pulizia degli allegati non parte', async ({ page, electronApp }) => {
    await electronApp.evaluate(({ ipcMain }: any) => {
      (globalThis as any).pulizie = 0;
      ipcMain.removeHandler('drive-clean-orphans');
      ipcMain.handle('drive-clean-orphans', () => { (globalThis as any).pulizie++; return { deletedLocal: 0, deletedDrive: 0 }; });
    });

    await page.evaluate(async () => {
      const w = window as any;
      w.mostraBottomConfirm = (_m: string, si: () => void) => si();
      w.toggleSyncProgress(true);
      await w.pulisciAllegatiOrfani();
      w.toggleSyncProgress(false);
      w.mostraBottomConfirm = (_m: string, si: () => void) => { w.toggleSyncProgress(true); si(); };
      await w.pulisciAllegatiOrfani();
      w.toggleSyncProgress(false);
    });
    expect(await electronApp.evaluate(() => (globalThis as any).pulizie)).toBe(0);

    const occupato = await page.evaluate(async () => {
      const w = window as any;
      w.mostraBottomConfirm = (_m: string, si: () => void) => si();
      const fine = w.pulisciAllegatiOrfani();
      await Promise.resolve();
      const durante = w.statoCloud.occupato;
      await fine;
      return { durante, dopo: w.statoCloud.occupato };
    });
    expect(occupato).toEqual({ durante: true, dopo: false });
    expect(await electronApp.evaluate(() => (globalThis as any).pulizie)).toBe(1);
  });

  test('errore di sync: stato rosso e messaggio dentro il popover', async ({ page }) => {
    await page.evaluate(() => {
      (window as any).statoCloud.vaultCloud = true;
      (window as any).statoCloud.autenticato = true;
      (window as any).impostaErroreCloud('quota superata');
    });

    await expect(page.locator('#cloud-status-btn')).toHaveAttribute('data-stato', 'errore');
    await page.locator('#cloud-status-btn').click();
    await expect(page.locator('#custom-context-menu')).toContainText('quota superata');

    await page.keyboard.press('Escape');
    await page.evaluate(() => (window as any).azzeraErroreCloud());
    await expect(page.locator('#cloud-status-btn')).toHaveAttribute('data-stato', 'ok');
  });

  test('durante la sincronizzazione le tre azioni sono disabilitate', async ({ page }) => {
    await impostaStato(page, { vaultCloud: true, autenticato: true });
    await page.evaluate(() => (window as any).toggleSyncProgress(true));

    await expect(page.locator('#cloud-status-btn')).toHaveAttribute('data-stato', 'occupato');
    await page.locator('#cloud-status-btn').click();
    const menu = page.locator('#custom-context-menu');
    for (const testo of ['Controlla aggiornamenti', 'Ricevi modifiche', 'Invia modifiche']) {
      await expect(menu.locator('[role="menuitem"]', { hasText: testo })).toBeDisabled();
    }
    await expect(menu.locator('[role="menuitem"]', { hasText: 'Storico versioni' })).toBeEnabled();
  });

  test('l’azione del momento è sempre visibile e cambia con lo stato', async ({ page }) => {
    const azione = page.locator('#cloud-primary-action');
    const etichetta = page.locator('#cloud-primary-action-label');

    await impostaStato(page, { vaultCloud: true, autenticato: true, inEntrata: false, pendenti: false, errore: null });
    await expect(azione).toBeVisible();
    await expect(etichetta).toHaveText('Controlla');

    await impostaStato(page, { inEntrata: true }, { incomingChanges: [{ id: 'a' }] });
    await expect(etichetta).toHaveText('Ricevi');

    await impostaStato(page, { inEntrata: false, pendenti: true });
    await expect(etichetta).toHaveText('Invia');

    await impostaStato(page, { errore: 'rete assente' });
    await expect(etichetta).toHaveText('Riprova');

    await impostaStato(page, { errore: null, occupato: true });
    await expect(azione).toBeHidden();
  });

  test('cartella omonima su Drive: il tipo di archivio torna locale e l\'errore è tradotto', async ({ page }) => {
    await page.evaluate(async () => {
      const w = window as any;
      w.hubConfig = null;
      w.driveStatus = { isAuthenticated: true, user: 'a@example.org' };
      w.getApiCloud = async () => ({
        pull: async () => null,
        sync: async () => { throw new Error('CARTELLA_OMONIMA: x'); },
        syncAttachments: async () => {}
      });
      await w.trasformaInPersonale();
    });

    expect(await page.evaluate(async () => (await (window as any).apiBrowser.getVaultConfig()).vaultType)).toBe('local');
    await expect(page.locator('#toast-container')).toContainText('c\'è già una cartella col nome di questo archivio');
  });

  test('pull senza DB: la sync non usa il parent di una sync precedente', async ({ page }) => {
    const parent = await page.evaluate(async () => {
      const w = window as any;
      w.hubConfig = null;
      const ricevuti: any[] = [];
      let remoto: any = { database: { manoscritti: [], cartelle: [] }, driveModifiedTime: 5000 };
      w.getApiCloud = async () => ({
        pull: async () => remoto,
        sync: async (p: number | null) => { ricevuti.push(p); return 6000; },
        syncAttachments: async () => {}
      });
      await w.sincronizzaGoogleDrive(true);
      remoto = null;
      await w.sincronizzaGoogleDrive(true);
      return ricevuti;
    });

    expect(parent).toEqual([5000, null]);
  });

  test('il bottone di stato dichiara di essere apribile', async ({ page }) => {
    await impostaStato(page, { vaultCloud: true, autenticato: true });
    const btn = page.locator('#cloud-status-btn');
    await expect(btn.locator('svg')).toHaveCount(2);
    await expect(btn).toHaveAttribute('aria-haspopup', 'menu');
    await expect(btn).toHaveAttribute('title', /clicca per le azioni/);
  });

  test('3.3 — a finestra stretta il controllo e il popover restano raggiungibili', async ({ page }) => {
    await impostaStato(page, { vaultCloud: true, autenticato: true, pendenti: true });
    await page.setViewportSize({ width: 700, height: 720 });

    await expect(page.locator('#cloud-status-btn')).toBeVisible();
    await page.locator('#cloud-status-btn').click();
    await expect(page.locator('#custom-context-menu')).toBeVisible();
    await expect(page.locator('#custom-context-menu')).toContainText('Invia modifiche');
  });
});
