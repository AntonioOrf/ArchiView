import { test, expect, launchApp, closeApp } from './fixtures';
import { createLocalWorkspace, createItemWithAttachment, createFolder, getAppData, dismissOverlays } from './helpers';
import * as path from 'path';
import * as fs from 'fs';

const FIXTURE_PNG = path.join(__dirname, 'fixtures', 'sample.png');

function sulDisco(ws: string): any {
  try {
    return JSON.parse(fs.readFileSync(path.join(ws, 'database_manoscritti.json'), 'utf8'));
  } catch {
    return {};
  }
}

test.describe('Formule e avanzamento', () => {
  test.use({ seedWorkspace: 'Formule' });

  test('formula aggiunta dalla finestra, sciolta con Tab, annullabile e ancora lì al riavvio', async ({ page, electronApp, userDataDir }) => {
    const ws = await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Formule');
    const id = await createItemWithAttachment(page, 'MS-FORMULE', FIXTURE_PNG);
    const trascrizione = () => sulDisco(ws).manoscritti?.find((m: any) => m.id === id)?.allegati?.[0]?.trascrizione || '';
    await page.evaluate((recId) => (window as any).apriTrascrizione(recId), id);
    const editor = page.locator('#trascrizione-editor');
    const aiuto = page.locator('#trasc-formula');
    await expect(editor).toBeVisible();

    await page.locator('#btn-formule').click();
    await expect(page.locator('#formule-modal')).toBeVisible();
    await expect(page.locator('#formule-sigla')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#formule-errore')).toHaveText('Scrivi la sigla e il testo esteso.');
    await page.keyboard.type('p pt');
    await expect(page.locator('#formule-sigla')).toHaveValue('ppt');
    await page.locator('#formule-esteso').fill('presentibus testibus');
    await page.keyboard.press('Enter');
    await expect(page.locator('#formule-lista .formule-riga')).toHaveCount(1);

    await page.locator('#formule-sigla').fill('ppt');
    await page.locator('#formule-esteso').fill('altro');
    await page.locator('#formule-nuova button[type="submit"]').click();
    await expect(page.locator('#formule-errore')).toHaveText('La sigla «ppt» esiste già.');

    await page.locator('#formule-lista .formule-testo').click();
    await page.locator('#formule-lista input').fill('presentibus testibus rogatis');
    await page.keyboard.press('Enter');
    await expect(page.locator('#formule-lista .formule-testo')).toHaveText('presentibus testibus rogatis');
    await page.locator('#formule-chiudi').click();
    await expect(page.locator('#formule-modal')).toBeHidden();

    await editor.click();
    await page.keyboard.type('Actum, ppt');
    await expect(aiuto.locator('kbd')).toHaveText('Tab');
    await expect(aiuto.locator('.trasc-formula-testo')).toHaveText('presentibus testibus rogatis');
    await expect.poll(trascrizione).toContain('ppt');
    await page.keyboard.press('Tab');
    await expect(editor).toHaveText('Actum, presentibus testibus rogatis');
    await expect(editor).toBeFocused();
    await expect(aiuto).toBeHidden();
    await expect.poll(trascrizione).toContain('presentibus testibus rogatis');
    await expect(page.locator('#btn-annulla-trasc')).toBeEnabled();
    await page.keyboard.press('Control+z');
    await expect(editor).toHaveText('Actum, ppt');

    await page.keyboard.type(' et');
    await page.keyboard.press('Tab');
    await expect(editor).not.toBeFocused();
    await expect(editor).toHaveText('Actum, ppt et');

    await expect.poll(() => sulDisco(ws).formule?.ppt).toBe('presentibus testibus rogatis');

    await closeApp(electronApp);
    const riavvio = await launchApp(userDataDir);
    try {
      await riavvio.page.waitForFunction(() => (window as any).__appPronta === true, null, { timeout: 15_000 });
      await dismissOverlays(riavvio.page, { attendiChangelog: false });
      expect((await getAppData(riavvio.page)).formule).toEqual({ ppt: 'presentibus testibus rogatis' });
      await riavvio.page.evaluate(() => (window as any).apriFormule());
      await expect(riavvio.page.locator('#formule-lista .formule-sigla')).toHaveText('ppt');
      await riavvio.page.locator('#formule-lista .btn-danger-ghost').click();
      await expect(riavvio.page.locator('#formule-lista .formule-riga')).toHaveCount(0);
      await expect(riavvio.page.locator('#formule-vuoto')).toBeVisible();
    } finally {
      await closeApp(riavvio.app);
    }
  });

  test('barra di stato: numeri della cartella, il clic filtra e il secondo toglie il filtro', async ({ page, electronApp, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Formule');
    await createFolder(page, 'Atti');
    await page.evaluate(async () => {
      // @ts-ignore
      const data = appData;
      const scheda = (segnatura: string, stati: string[]) => ({
        id: crypto.randomUUID(), cartella: 'Atti', tipoDocumento: 'manoscritto', segnatura, lastModified: Date.now(),
        allegati: stati.map((stato, i) => ({ nome: `${segnatura}-${i}.png`, tipo: 'image', ...(stato ? { stato } : {}) })),
      });
      data.manoscritti.push(scheda('Fatta', ['trascritta', 'rivista']), scheda('Intonsa', ['']), scheda('Incerta', ['dubbio']));
      await (window as any).Store.commit();
      (window as any).vaiACartella('Atti');
    });

    const trascritte = page.locator('#stato-trascritte');
    const dubbi = page.locator('#stato-dubbi');
    const lista = page.locator('#view-list');
    await expect(trascritte).toHaveText('Trascritte 2 carte su 4');
    await expect(dubbi).toHaveText('1 con dubbi');

    await trascritte.click();
    await expect(trascritte).toHaveAttribute('aria-pressed', 'true');
    await expect(lista).toContainText('Intonsa');
    await expect(lista).not.toContainText('Fatta');
    await expect(lista).not.toContainText('Incerta');
    await expect(trascritte).toHaveText('Trascritte 2 carte su 4');

    await trascritte.click();
    await expect(trascritte).toHaveAttribute('aria-pressed', 'false');
    await expect(lista).toContainText('Fatta');

    await dubbi.click();
    await expect(lista).toContainText('Incerta');
    await expect(lista).not.toContainText('Intonsa');
    await dubbi.click();
    await expect(lista).toContainText('Intonsa');

    await electronApp.evaluate(({ BrowserWindow }) => {
      const b = BrowserWindow.getAllWindows()[0]; b.unmaximize(); b.setSize(640, 700);
    });
    await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThan(760);
    expect(await page.locator('#barra-stato').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);

    await page.locator('#search-input').evaluate((el: HTMLInputElement) => {
      el.value = 'Intonsa';
      (window as any).renderMain();
    });
    await expect(trascritte).toBeHidden();
  });
});
