import { test, expect } from './fixtures';
import { createLocalWorkspace } from './helpers';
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
