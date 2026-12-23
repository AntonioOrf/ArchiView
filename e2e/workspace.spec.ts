import type { Page } from '@playwright/test';
import { test, expect, launchApp, closeApp, seedWorkspaceOnDisk } from './fixtures';
import { createLocalWorkspace, fallisciSalvataggio, ripristinaSalvataggio } from './helpers';
import * as fs from 'fs';
import * as path from 'path';

test.describe('Gestione workspace', () => {
  test('crea un archivio locale e lo carica', async ({ page, userDataDir }) => {
    const basePath = path.join(userDataDir, 'ws');
    const wsPath = await createLocalWorkspace(page, basePath, 'Manoscritti');

    expect(fs.existsSync(wsPath)).toBe(true);

    await expect(page.locator('#current-vault-name')).toHaveText('Manoscritti', { timeout: 10_000 });
  });

  test('aprire un archivio tiene gli ultimi 20 recenti', async ({ userDataDir }) => {
    const vecchi = Array.from({ length: 25 }, (_, i) => path.join(userDataDir, 'vecchio-' + i));
    fs.writeFileSync(path.join(userDataDir, 'settings.json'), JSON.stringify({ recentWorkspaces: vecchi }));
    const { app, page } = await launchApp(userDataDir);
    try {
      const ws = await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Venti');
      const recenti = JSON.parse(fs.readFileSync(path.join(userDataDir, 'settings.json'), 'utf8')).recentWorkspaces;
      expect(recenti).toHaveLength(20);
      expect(path.resolve(recenti[0])).toBe(path.resolve(ws));
      expect(recenti.slice(1)).toEqual(vecchi.slice(0, 19));
    } finally {
      await closeApp(app);
    }
  });

  test('il workspace persiste dopo il riavvio', async ({ page, electronApp, userDataDir }) => {
    const basePath = path.join(userDataDir, 'ws');
    await createLocalWorkspace(page, basePath, 'Persistente');
    await expect(page.locator('#current-vault-name')).toHaveText('Persistente');

    await closeApp(electronApp);
    const { app: app2, page: page2 } = await launchApp(userDataDir);

    await expect(page2.locator('#btn-tab-add')).toBeVisible({ timeout: 15_000 });
    await expect(page2.locator('#current-vault-name')).toHaveText('Persistente', { timeout: 10_000 });
    await closeApp(app2);
  });
});

test.describe('Uscire dall\'archivio aperto non perde le modifiche', () => {
  const scheda = (segnatura: string) => ({ id: 'm1', segnatura, cartella: '', tipoDocumento: 'altro', lastModified: 1000 });
  const fileDi = (ws: string) => path.join(ws, 'database_manoscritti.json');
  const segnaturaSuDisco = (ws: string) => JSON.parse(fs.readFileSync(fileDi(ws), 'utf8')).manoscritti[0].segnatura;

  async function dueArchivi(userDataDir: string) {
    const primo = seedWorkspaceOnDisk(userDataDir, 'Primo');
    const secondo = seedWorkspaceOnDisk(userDataDir, 'Secondo');
    fs.writeFileSync(fileDi(primo), JSON.stringify({ cartelle: [], manoscritti: [scheda('PRIMO')], tipiDocumento: [] }));
    fs.writeFileSync(fileDi(secondo), JSON.stringify({ cartelle: [], manoscritti: [scheda('SECONDO')], tipiDocumento: [] }));
    const settings = path.join(userDataDir, 'settings.json');
    fs.writeFileSync(settings, JSON.stringify({
      ...JSON.parse(fs.readFileSync(settings, 'utf8')), workspacePath: primo, recentWorkspaces: [primo, secondo]
    }));
    const { app, page } = await launchApp(userDataDir);
    await page.waitForFunction(() => (window as any).__appPronta === true, null, { timeout: 15_000 });
    await expect(page.locator('#current-vault-name')).toHaveText('Primo');
    return { primo, secondo, app, page };
  }

  const voceSecondo = (page: Page) => page.locator('#vault-switcher-list .archivio-voce', { hasText: 'Secondo' });

  test('MG4: cambiare archivio subito dopo una modifica la salva in quello giusto', async ({ userDataDir }) => {
    const { primo, secondo, app, page } = await dueArchivi(userDataDir);
    try {
      await page.locator('#btn-cambia-archivio').click();
      await expect(voceSecondo(page)).toBeVisible();
      await page.evaluate(() => (window as any).Store.updateManoscritto('m1', { segnatura: 'PRIMO, modificata' }));
      await voceSecondo(page).click();
      await expect(page.locator('#current-vault-name')).toHaveText('Secondo', { timeout: 10_000 });
      expect(segnaturaSuDisco(primo)).toBe('PRIMO, modificata');
      expect(segnaturaSuDisco(secondo)).toBe('SECONDO');
    } finally {
      await closeApp(app);
    }
  });

  test('MG4: con la trascrizione non salvata il cambio di archivio chiede prima', async ({ userDataDir }) => {
    const { app, page } = await dueArchivi(userDataDir);
    try {
      await page.evaluate(() => (window as any).apriTrascrizione('m1'));
      await fallisciSalvataggio(app);
      await page.locator('#trascrizione-editor').click();
      await page.keyboard.type('testo non salvato');
      await page.evaluate(() => (window as any).cambiaCartellaLavoro());
      await page.locator('#welcome-recenti-lista .archivio-recente', { hasText: 'Secondo' }).click();
      const avviso = page.locator('#unsaved-modal');
      await expect(avviso).toBeVisible();
      await avviso.getByRole('button', { name: /Continua a scrivere|Keep writing|Continue/ }).click();
      await expect(avviso).toBeHidden();
      await expect(page.locator('#current-vault-name')).toHaveText('Primo');
      await expect(page.locator('#trascrizione-editor')).toContainText('testo non salvato');

      await page.evaluate(() => (window as any).cambiaCartellaLavoro());
      await page.locator('#welcome-recenti-lista .archivio-recente', { hasText: 'Secondo' }).click();
      await expect(avviso).toBeVisible();
      await ripristinaSalvataggio(app);
      await avviso.getByRole('button', { name: /Esci senza salvare|without saving/ }).click();
      await expect(page.locator('#current-vault-name')).toHaveText('Secondo', { timeout: 10_000 });
    } finally {
      await closeApp(app);
    }
  });

  test('RN4: chiudere subito dopo una modifica nella tab Scheda la salva', async ({ userDataDir }) => {
    const { primo, app, page } = await dueArchivi(userDataDir);
    try {
      await page.evaluate(() => (window as any).apriTrascrizione('m1'));
      await page.locator('#tab-trasc-scheda').click();
      const segnatura = page.locator('#trasc-pannello-scheda #form-segnatura');
      await expect(segnatura).toHaveValue('PRIMO');
      await segnatura.fill('PRIMO, prima di chiudere');
      const chiusa = page.waitForEvent('close');
      await page.evaluate(() => { void (window as any).gestisciChiusura(); });
      await chiusa;
      expect(segnaturaSuDisco(primo)).toBe('PRIMO, prima di chiudere');
    } finally {
      await closeApp(app);
    }
  });
});
