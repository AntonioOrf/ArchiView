import { test, expect } from './fixtures';
import { createLocalWorkspace, createItemWithAttachment } from './helpers';
import * as path from 'path';
import type { Page } from '@playwright/test';

const FIXTURE_PNG = path.join(__dirname, 'fixtures', 'sample.png');

test.use({ seedWorkspace: 'Concordanza' });

async function semina(page: Page, userDataDir: string) {
  await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Concordanza');
  const id = await createItemWithAttachment(page, 'Not. 1042', FIXTURE_PNG);
  const id2 = await createItemWithAttachment(page, 'Not. 1043', FIXTURE_PNG);
  await page.evaluate(async ([id, id2]) => {
    // @ts-ignore
    const data = appData;
    const a = data.manoscritti.find((m: any) => m.id === id);
    const b = data.manoscritti.find((m: any) => m.id === id2);
    const prima = a.allegati[0];
    prima.originalName = 'c. 12r';
    prima.trascrizione = '<p>nichil ad rem</p>';
    a.allegati.push(Object.assign({}, b.allegati[0], {
      originalName: 'c. 12v',
      trascrizione: '<p>presentibus testibus Zanobi et Bartolo</p><p>coram t(estibus) Angelo</p><p>item testibus Cambio</p><p>testimonium &lt;img src=x onerror=window.__iniettato=1&gt; fine</p>',
    }));
    a.tipoDocumento = 'atti';
    a.dataCronica = '8 luglio 1345';
    b.tipoDocumento = 'atti';
    b.dataCronica = '2 aprile 1341';
    b.allegati[0].originalName = 'c. 3v';
    b.allegati[0].trascrizione = '<p>rogavit testibus Mino</p>';
    await (window as any).Store.commit();
  }, [id, id2]);
  return { id, id2 };
}

const righe = (page: Page) => page.locator('#conc-righe .conc-riga');
const dopo = (page: Page) => page.locator('#conc-righe .conc-riga > span:nth-child(3)').evaluateAll(els => els.map(e => e.textContent!.split(' ')[0]));
const parole = (page: Page) => page.locator('#conc-righe .conc-trovata').allTextContents();

async function daTavolozza(page: Page, testo: string) {
  await page.keyboard.press('Control+k');
  await page.locator('#cp-input').fill(testo);
  await expect(page.locator('#cp-lista .cp-voce').first()).toContainText(`«${testo}»`);
  await page.keyboard.press('Enter');
  await expect(page.locator('#concordanza-modal')).toBeVisible();
}

const selezione = (page: Page) => page.evaluate(() => {
  const editor = document.getElementById('trascrizione-editor')!;
  const sel = window.getSelection()!;
  if (!sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const prima = document.createRange();
  prima.selectNodeContents(editor);
  prima.setEnd(range.startContainer, range.startOffset);
  return { testo: sel.toString(), da: prima.toString().length, atteso: editor.textContent!.lastIndexOf('testibus') };
});

test.describe('Concordanza', () => {
  test('dalla tavolozza: righe, parola intera o inizio, ordine, riapertura ed Esc', async ({ page, userDataDir }) => {
    await semina(page, userDataDir);
    await daTavolozza(page, 'testibus');

    await expect(page.locator('#conc-parola')).toBeFocused();
    await expect(page.locator('#conc-parola')).toHaveValue('testibus');
    await expect(righe(page)).toHaveCount(4);
    expect(await parole(page)).toContain('t(estibus)');
    await expect(page.locator('#conc-conteggio')).toHaveText('4 occorrenze in 2 schede');
    await expect(page.locator('#conc-sottotitolo')).toHaveText('Concordanza, tutte le trascrizioni');
    expect(await dopo(page)).toEqual(['Angelo', 'Cambio', 'Mino', 'Zanobi']);
    await expect(righe(page).first().locator('.conc-dove')).toHaveText('Not. 1042, c. 12v');

    await page.locator('#conc-ordine').focus();
    await page.locator('#conc-ordine').selectOption('data');
    await expect(righe(page).first().locator('.conc-data')).toHaveText('2 aprile 1341');
    expect((await dopo(page))[0]).toBe('Mino');
    await expect(page.locator('#conc-ordine')).toBeFocused();

    await page.locator('#conc-parola').fill('test');
    await expect(page.locator('#conc-stato')).toHaveText('Nessuna trascrizione contiene questa parola.');
    await expect(righe(page)).toHaveCount(0);

    await page.locator('#conc-inizio').check();
    await expect(righe(page)).toHaveCount(5);
    await expect(page.locator('#conc-inizio')).toBeFocused();
    await expect(page.locator('#conc-righe')).toContainText('<img src=x onerror=window.__iniettato=1>');
    await expect(page.locator('#concordanza-modal img')).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__iniettato)).toBeUndefined();

    await page.keyboard.press('Escape');
    await expect(page.locator('#concordanza-modal')).toBeHidden();

    await page.keyboard.press('Control+k');
    await page.locator('#cp-input').fill('ricorrenze');
    await page.locator('#cp-lista [data-comando-id="concordanza"]').click();
    await expect(page.locator('#conc-parola')).toHaveValue('test');
    await expect(page.locator('#conc-inizio')).toBeChecked();
    await expect(page.locator('#conc-ordine')).toHaveValue('data');
    await expect(righe(page)).toHaveCount(5);

    await page.locator('#conc-parola').fill('');
    await expect(page.locator('#conc-stato')).toContainText('Scrivi una parola');
    await expect(righe(page)).toHaveCount(0);
  });

  test('il testo appena digitato nell’editor si trova subito', async ({ page, userDataDir }) => {
    const { id } = await semina(page, userDataDir);
    await page.evaluate((rid) => (window as any).apriTrascrizione(rid), id);
    await expect(page.locator('#trasc-carta-nome')).toHaveText('c. 12r');
    await page.locator('#trascrizione-editor').click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' laudemium');

    await daTavolozza(page, 'laudemium');
    await expect(righe(page)).toHaveCount(1);
    await expect(page.locator('#conc-righe .conc-trovata')).toHaveText('laudemium');
  });

  test('il clic sulla seconda occorrenza letterale apre la carta e seleziona proprio quella', async ({ page, userDataDir }) => {
    const { id } = await semina(page, userDataDir);

    await page.evaluate((rid) => (window as any).apriTrascrizione(rid), id);
    await expect(page.locator('#trasc-carta-nome')).toHaveText('c. 12r');
    await page.locator('#btn-back-to-list-trasc').click();
    await expect(page.locator('#view-trascrizione')).toBeHidden();

    await daTavolozza(page, 'testibus');
    await righe(page).filter({ has: page.locator('span:nth-child(3)', { hasText: /^Cambio/ }) }).click();

    await expect(page.locator('#concordanza-modal')).toBeHidden();
    await expect(page.locator('#view-trascrizione')).toBeVisible();
    await expect(page.locator('#trasc-carta-nome')).toHaveText('c. 12v');
    await expect.poll(async () => (await selezione(page))?.testo).toBe('testibus');
    const s = (await selezione(page))!;
    expect(s.da).toBe(s.atteso);
  });
});
