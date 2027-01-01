import { test, expect } from './fixtures';
import { createLocalWorkspace } from './helpers';
import * as path from 'path';

test.use({ seedWorkspace: 'Schede' });

test.describe('Schede (manoscritti)', () => {
  test('una modifica esterna subito dopo un salvataggio arriva lo stesso', async ({ page, userDataDir }) => {
    const { seedItems } = await import('./helpers');
    const fs = await import('fs');
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Schede');
    await seedItems(page, 1);
    const file = path.join(path.dirname(await page.evaluate(() => (window as any).apiBrowser.getAllegatoPath('x'))), '..', 'database_manoscritti.json');

    await page.evaluate(() => (window as any).salvaTutto());
    const db = JSON.parse(fs.readFileSync(file, 'utf8'));
    const copia = { ...db.manoscritti[0], id: 'esterno-1', segnatura: 'MS-ESTERNO', lastModified: Date.now() };
    db.manoscritti.push(copia);
    fs.writeFileSync(file, JSON.stringify(db));

    await expect.poll(() => page.evaluate(() => (window as any).appData.manoscritti.some((m: any) => m.id === 'esterno-1')),
      { timeout: 5_000 }).toBe(true);
  });
  test('RN10: doppio clic su Salva crea una sola scheda', async ({ page, electronApp, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Schede');
    await electronApp.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('get-settings');
      ipcMain.handle('get-settings', () => new Promise((r) => setTimeout(() => r({ username: 'Prova' }), 300)));
    });
    await page.locator('#btn-tab-add').click();
    await page.locator('#form-segnatura').fill('MS-DOPPIO');
    await page.locator('#btn-submit-form').dblclick();
    await expect(page.locator('#view-list')).toBeVisible();
    await expect(page.locator('#view-list')).toContainText('MS-DOPPIO');
    expect(await page.evaluate(() => (window as any).appData.manoscritti.map((m: any) => m.segnatura))).toEqual(['MS-DOPPIO']);

    await page.locator('#btn-tab-add').click();
    await expect(page.locator('#btn-submit-form')).toBeEnabled();
  });

  test('scheda eliminata da un collega mentre il modulo è aperto: Salva avvisa e non perde il testo', async ({ page, userDataDir }) => {
    const { seedItems } = await import('./helpers');
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Schede');
    await seedItems(page, 2);
    const id = await page.evaluate(() => String((window as any).appData.manoscritti[0].id));
    await page.evaluate((id) => (window as any).editItem(id), id);
    await page.locator('#form-segnatura').fill('MS-RISCRITTO');
    await page.evaluate((id) => (window as any).Store.eliminaSchede([id]), id);

    await page.locator('#btn-submit-form').click();
    await expect(page.locator('#toast-container')).toContainText('è stata eliminata');
    await expect(page.locator('#form-segnatura')).toBeVisible();
    await expect(page.locator('#form-segnatura')).toHaveValue('MS-RISCRITTO');

    await page.locator('#toast-container').getByRole('button', { name: 'Salva come nuova' }).click();
    await expect(page.locator('#view-list')).toContainText('MS-RISCRITTO');
    const salvate = await page.evaluate(() => (window as any).appData.manoscritti.filter((m: any) => m.segnatura === 'MS-RISCRITTO').map((m: any) => String(m.id)));
    expect(salvate).toHaveLength(1);
    expect(salvate[0]).not.toBe(id);
  });

  test('crea, cerca e modifica una scheda', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Schede');

    await page.locator('#btn-tab-add').click();
    await expect(page.locator('#view-add')).toBeVisible();
    await expect(page.locator('#manoscritto-form')).toBeVisible();

    await expect(page.locator('#form-cartella option')).not.toHaveCount(0);
    await expect(page.locator('#form-tipo-documento option')).not.toHaveCount(0);

    const segnatura = 'MS-E2E-001';
    await page.locator('#form-segnatura').fill(segnatura);
    await page.locator('#btn-submit-form').click();

    await expect(page.locator('#view-list')).toContainText(segnatura, { timeout: 10_000 });

    await page.locator('header button[data-tab="search"]').click();
    await expect(page.locator('#sidebar-search')).toBeVisible();
    await page.locator('#search-input').fill('MS-E2E');
    await expect(page.locator('#search-suggestions')).toContainText(segnatura, { timeout: 10_000 });

    await page.locator('main').getByText(segnatura, { exact: false }).first().scrollIntoViewIfNeeded();
    await page.locator('main button', { hasText: /Modifica|Edit/i }).first().click();
    await expect(page.locator('#view-add')).toBeVisible();
    const nuova = 'MS-E2E-001-BIS';
    await page.locator('#form-segnatura').fill(nuova);
    await page.locator('#btn-submit-form').click();
    await expect(page.locator('#view-list')).toContainText(nuova, { timeout: 10_000 });
  });

  for (const via of ['singola', 'selezione', 'cartella']) {
    test(`RN6: ripristino dal cestino e poi annulla non duplica la scheda (eliminazione ${via})`, async ({ page, userDataDir }) => {
      await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Schede');
      await page.evaluate(async () => {
        const w = window as any;
        w.appData.cartelle.push('Fondo');
        w.appData.manoscritti.push({ id: 'rn6', segnatura: 'RN6', cartella: 'Fondo', lastModified: 1 });
        await w.Store.commit();
      });
      const quante = () => page.evaluate(() => (window as any).appData.manoscritti.filter((m: any) => m.id === 'rn6').length);

      await page.evaluate((v) => {
        const w = window as any;
        if (v === 'singola') {
          w.deleteItem('rn6');
          return w.confermaEliminazione();
        }
        if (v === 'selezione') {
          w.selectedRecords = ['rn6'];
          w.eliminaSelezionati();
        } else {
          w.eliminaCartellaDaSidebar('Fondo');
        }
      }, via);
      if (via !== 'singola') await page.locator('#btn-bottom-confirm-yes').click();
      await expect.poll(quante).toBe(0);
      await expect.poll(() => page.evaluate(() => (window as any).gestoreAnnullamento.puoAnnullare())).toBe(true);

      await page.evaluate(() => (window as any).ripristinaDalCestino(['rn6']));
      expect(await quante()).toBe(1);
      await page.evaluate(() => (window as any).gestoreAnnullamento.annullaUltimaAzione());
      expect(await quante()).toBe(1);
    });
  }
});
