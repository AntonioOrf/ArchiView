import { test, expect } from './fixtures';
import { createLocalWorkspace, getAppData } from './helpers';
import * as path from 'path';

test.use({ seedWorkspace: 'Date' });

async function seed(page, righe: any[]) {
  await page.evaluate(async (righe) => {
    // @ts-ignore
    const data = appData;
    for (const r of righe) {
      data.manoscritti.push(Object.assign({
        id: crypto.randomUUID(),
        cartella: '',
        tipoDocumento: 'imbreviature',
        tags: '',
        allegati: [],
        trascrizione: '',
        lastModified: Date.UTC(2026, 0, 2),
        creatoDa: 'Anonimo',
        modificatoDa: 'Anonimo',
      }, r));
    }
    await (window as any).Store.commit();
  }, righe);
}

async function segnature(page): Promise<string[]> {
  return page.evaluate(() =>
    (window as any).getManoscrittiFiltrati().map((m: any) => m.segnatura));
}

test.describe('Data storica fuzzy', () => {

  test('3.2.1 — l\'ordinamento per data cronica è cronologico, non alfabetico', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Date');
    await seed(page, [
      { segnatura: 'A', dataCronica: '12 maggio 1340' },
      { segnatura: 'B', dataCronica: '3 aprile 1290' },
      { segnatura: 'C', dataCronica: 'sec. XIV' },
      { segnatura: 'D', dataCronica: 'c. 1400' },
      { segnatura: 'E', dataCronica: 'pergamena' },
      { segnatura: 'F', dataCronica: '' }
    ]);

    await page.evaluate(() => (window as any).impostaOrdinamento('dataCronica', 'asc'));
    expect(await segnature(page)).toEqual(['B', 'C', 'A', 'D', 'E', 'F']);

    await page.evaluate(() => (window as any).impostaOrdinamento('dataCronica', 'desc'));
    const desc = await segnature(page);
    expect(desc.slice(0, 4)).toEqual(['D', 'A', 'C', 'B']);
    expect(desc.slice(4).sort()).toEqual(['E', 'F']);
  });

  test('3.2.2 — il filtro per periodo seleziona per secolo, sovrapposizioni comprese', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Date');
    await seed(page, [
      { segnatura: 'TRE-1', dataCronica: '12 maggio 1340' },
      { segnatura: 'TRE-2', dataCronica: 'sec. XIV ex.' },
      { segnatura: 'CAVALLO', dataCronica: '1290-1310' },
      { segnatura: 'DUE-1', dataCronica: '1250' },
      { segnatura: 'QUATTRO-1', dataCronica: 'c. 1450' },
      { segnatura: 'IGNOTA', dataCronica: 'pergamena' }
    ]);

    await page.evaluate(() => (window as any).applicaFiltriAvanzati({ daAnno: '1301', aAnno: '1400' }));
    const dentro = (await segnature(page)).sort();
    expect(dentro).toEqual(['CAVALLO', 'TRE-1', 'TRE-2']);
    expect(dentro).not.toContain('IGNOTA');

    await page.evaluate(() => (window as any).applicaFiltriAvanzati({ daAnno: '', aAnno: '' }));
    expect((await segnature(page)).length).toBe(6);
  });

  test('3.2.3 — la scorciatoia per secolo compila gli anni e i chip lo dicono', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Date');
    await seed(page, [{ segnatura: 'X-1', dataCronica: '1340' }]);

    await page.evaluate(() => (window as any).apriPannelloFiltri());
    await expect(page.locator('#filtro-secolo')).toBeVisible();
    await page.locator('#filtro-secolo').selectOption('14');

    await expect(page.locator('#filtro-da-anno')).toHaveValue('1301');
    await expect(page.locator('#filtro-a-anno')).toHaveValue('1400');
    const f = await page.evaluate(() => (window as any).filtriAvanzati);
    expect(f.daAnno).toBe('1301');
    expect(f.aAnno).toBe('1400');
    expect(f.daData).toBe('');
    expect(f.aData).toBe('');
  });

  test('3.2.4 — il campo dice come ha letto la datazione, e quando non l\'ha letta', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Date');

    await page.evaluate(() => (window as any).switchTab('add'));
    await page.locator('#form-tipo-documento').selectOption('imbreviature');
    await page.evaluate(() => (window as any).renderDynamicFields());

    const riscontro = page.locator('#dyn-dataCronica-riscontro');
    await page.locator('#dyn-dataCronica').fill('c. 1340');
    await expect(riscontro).toContainText('1340');
    await expect(riscontro).toContainText('circa');

    await page.locator('#dyn-dataCronica').fill('sec. XIV in.');
    await expect(riscontro).toContainText('1301');
    await expect(riscontro).toContainText('1325');

    await page.locator('#dyn-dataCronica').fill('pergamena');
    await expect(riscontro).toContainText('non interpretata');
    await expect(riscontro).toHaveClass(/non-letta/);

    await page.locator('#dyn-dataCronica').fill('c. 1340');
    await expect(page.locator('#dyn-dataCronica')).toHaveValue('c. 1340');
  });

  test('3.2.5 — la datazione resta una stringa: nel record non entra nulla di derivato', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Date');

    await page.evaluate(() => (window as any).switchTab('add'));
    await page.locator('#form-tipo-documento').selectOption('imbreviature');
    await page.evaluate(() => (window as any).renderDynamicFields());
    await page.locator('#form-segnatura').fill('RAW-1');
    await page.locator('#dyn-dataCronica').fill('sec. XIV in.');
    await page.evaluate(() => (document.getElementById('manoscritto-form') as HTMLFormElement)
      .dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })));

    await expect.poll(async () => (await getAppData(page)).manoscritti.length, { timeout: 10_000 }).toBe(1);
    const m = (await getAppData(page)).manoscritti[0];
    expect(m.dataCronica).toBe('sec. XIV in.');
    const derivate = Object.keys(m).filter(k => k !== 'dataCronica' && /datacronica/i.test(k));
    expect(derivate).toEqual([]);
    expect(JSON.stringify(m)).not.toContain('13010101');
  });
});

async function nuovaScheda(page, dir: string, segnatura: string) {
  await createLocalWorkspace(page, path.join(dir, 'ws'), 'Date');
  await page.locator('#btn-tab-add').click();
  await page.locator('#form-tipo-documento').selectOption('imbreviature');
  await page.locator('#form-segnatura').fill(segnatura);
}

async function salva(page) {
  await page.locator('#btn-submit-form').click();
  await expect(page.locator('#view-list')).toBeVisible();
}

async function riapri(page, segnatura: string) {
  await page.evaluate((s) => {
    // @ts-ignore
    const m = appData.manoscritti.find(x => x.segnatura === s);
    return (window as any).editItem(m.id);
  }, segnatura);
  await expect(page.locator('#form-segnatura')).toHaveValue(segnatura);
}

async function scheda(page, segnatura: string) {
  return (await getAppData(page)).manoscritti.find((m: any) => m.segnatura === segnatura);
}

test.describe('Stili di datazione', () => {

  test('la data latina si legge per esteso', async ({ page, userDataDir }) => {
    await nuovaScheda(page, userDataDir, 'LAT-1');
    await page.locator('#dyn-dataCronica').fill('III kalendas maii 1290');
    await expect(page.locator('#dyn-dataCronica-riscontro')).toContainText('29 aprile 1290');
    await page.locator('#dyn-dataCronica').fill('1290, III ind., die XV exeunte maio');
    await expect(page.locator('#dyn-dataCronica-riscontro')).toContainText('17 maggio 1290');
    await expect(page.locator('#dyn-dataCronica-indizione')).toHaveText('Indizione III: torna con la romana.');
  });

  test('una regione con due stili propone quello che sposta la data', async ({ page, userDataDir }) => {
    await nuovaScheda(page, userDataDir, 'SI-1');
    await page.locator('#dyn-dataTopica').fill('Sicilia');
    await page.locator('#dyn-dataCronica').fill('5 febbraio 1300');
    const riquadro = page.locator('#dyn-dataCronica-suggerimento');
    await expect(riquadro).toContainText('In Sicilia l\'anno cominciava il 25 marzo');
    await expect(riquadro).toContainText('5 febbraio 1301');
    await page.locator('#dyn-dataCronica').fill('26 dicembre 1300');
    await expect(riquadro).toContainText('In Sicilia l\'anno cominciava il 25 dicembre dell\'anno prima');
    await expect(riquadro).toContainText('26 dicembre 1299');
  });

  test('la città suggerisce lo stile e la scelta resta salvata', async ({ page, userDataDir }) => {
    await nuovaScheda(page, userDataDir, 'FI-1');
    await page.locator('#dyn-dataTopica').fill('Firenze');
    await page.locator('#dyn-dataCronica').fill('5 febbraio 1290, indizione IV');
    const riquadro = page.locator('#dyn-dataCronica-suggerimento');
    await expect(riquadro).toContainText('Cappelli 1930, p. 13');
    await expect(riquadro).toContainText('L\'indizione IV lo conferma: il 5 febbraio 1290 sarebbe la III.');
    await expect(page.locator('#dyn-dataCronica-indizione')).toHaveText('');

    await riquadro.getByRole('button', { name: 'Usa lo stile fiorentino' }).click();
    await expect(page.locator('#dyn-dataCronica-stile')).toHaveValue('fiorentino');
    await expect(page.locator('#dyn-dataCronica-stile')).toBeFocused();
    await expect(page.locator('#dyn-dataCronica-riscontro')).toContainText('5 febbraio 1291');
    await expect(riquadro).toBeHidden();
    await salva(page);

    await riapri(page, 'FI-1');
    await expect(page.locator('#dyn-dataCronica-stile')).toHaveValue('fiorentino');
    const m = await scheda(page, 'FI-1');
    expect(m.stiliData).toEqual({ dataCronica: 'fiorentino' });
    expect(m.dataCronica).toBe('5 febbraio 1290, indizione IV');
  });

  test('lasciare la data com\'è non fa tornare il riquadro', async ({ page, userDataDir }) => {
    await nuovaScheda(page, userDataDir, 'FI-2');
    await page.locator('#dyn-dataTopica').fill('Firenze');
    await page.locator('#dyn-dataCronica').fill('5 febbraio 1290');
    await page.getByRole('button', { name: 'Lascia la data com\'è' }).click();
    await expect(page.locator('#dyn-dataCronica-suggerimento')).toBeHidden();
    await salva(page);
    await riapri(page, 'FI-2');
    await expect(page.locator('#dyn-dataCronica-stile')).toHaveValue('moderno');
    await expect(page.locator('#dyn-dataCronica-suggerimento')).toBeHidden();
  });

  test('lo stile della cartella cambia ordine, barra e modulo, e si annulla', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Date');
    await page.evaluate(() => {
      // @ts-ignore
      appData.cartelle.push('Imbreviature');
      (window as any).cartelleEspanse.add('');
    });
    await seed(page, [
      { segnatura: 'GEN', cartella: 'Imbreviature', dataCronica: '5 febbraio 1290' },
      { segnatura: 'DIC', cartella: 'Imbreviature', dataCronica: '30 dicembre 1290' }
    ]);
    const riga = page.locator('#folder-list .sidebar-row', { hasText: 'Imbreviature' });
    await riga.click();
    await page.evaluate(() => (window as any).impostaOrdinamento('dataCronica', 'asc'));
    expect(await segnature(page)).toEqual(['GEN', 'DIC']);

    await riga.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Stile di datazione…' }).click();
    await expect(page.locator('#stile-cartella-impatto')).toHaveText('Nessuna scheda cambia data.');
    await page.locator('#stile-cartella-select').selectOption('fiorentino');
    await expect(page.locator('#stile-cartella-impatto')).toContainText('1 scheda su 2 cambia data');
    await page.locator('#stile-cartella-applica').click();
    await expect(page.locator('#stile-cartella-modal')).toBeHidden();

    await expect(riga.locator('.sidebar-stile')).toHaveText('fiorentino');
    await expect.poll(() => segnature(page)).toEqual(['DIC', 'GEN']);

    await riapri(page, 'GEN');
    await expect(page.locator('#dyn-dataCronica-stile')).toHaveValue('fiorentino');
    await expect(page.locator('#dyn-dataCronica-ereditato')).toHaveText('dalla cartella');
    await expect(page.locator('#dyn-dataCronica-stile option[value=""]')).toHaveCount(0);

    await page.evaluate(() => (window as any).gestoreAnnullamento.annullaUltimaAzione());
    await expect(riga.locator('.sidebar-stile')).toHaveCount(0);
    await expect(page.locator('#dyn-dataCronica-ereditato')).toHaveText('');
    await expect(page.locator('#dyn-dataCronica-stile')).toHaveValue('');
    await expect.poll(() => segnature(page)).toEqual(['GEN', 'DIC']);
  });

  test('un\'indizione che non torna avvisa', async ({ page, userDataDir }) => {
    await nuovaScheda(page, userDataDir, 'IND-1');
    await page.locator('#dyn-dataCronica').fill('12 maggio 1340, indizione X');
    const riga = page.locator('#dyn-dataCronica-indizione');
    await expect(riga).toContainText('ci si aspetta VIII (VII in altri usi)');
    await expect(riga).toHaveClass(/non-letta/);
  });

  test('salvare senza toccare la data non crea stiliData', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Date');
    await seed(page, [{ segnatura: 'Z-1', dataCronica: '5 febbraio 1290' }]);
    await riapri(page, 'Z-1');
    await page.locator('#form-segnatura').fill('Z-2');
    await salva(page);
    const m = await scheda(page, 'Z-2');
    expect(Object.keys(m)).not.toContain('stiliData');
  });

  test('cambiare modello nel modulo non perde lo stile', async ({ page, userDataDir }) => {
    await nuovaScheda(page, userDataDir, 'MOD-1');
    await page.locator('#dyn-dataCronica').fill('5 febbraio 1290');
    await page.locator('#dyn-dataCronica-stile').selectOption('pisano');
    await page.locator('#form-tipo-documento').selectOption('atti');
    await expect(page.locator('#dyn-dataCronica-stile')).toHaveValue('pisano');
    await salva(page);
    expect((await scheda(page, 'MOD-1')).stiliData).toEqual({ dataCronica: 'pisano' });
  });

  test('passare a un modello senza quella data conserva data e stile', async ({ page, userDataDir }) => {
    await nuovaScheda(page, userDataDir, 'MOD-2');
    await page.locator('#dyn-dataCronica').fill('5 febbraio 1290');
    await page.locator('#dyn-dataCronica-stile').selectOption('pisano');
    await salva(page);
    await page.evaluate(() => {
      // @ts-ignore
      appData.tipiDocumento.push({ id: 'senza_data', nome: 'Senza data', campi: ['Notaio'] });
      return (window as any).Store.commit();
    });
    await riapri(page, 'MOD-2');
    await page.locator('#form-tipo-documento').selectOption('senza_data');
    await expect(page.locator('#dyn-dataCronica')).toHaveCount(0);
    await salva(page);
    const m = await scheda(page, 'MOD-2');
    expect(m.dataCronica).toBe('5 febbraio 1290');
    expect(m.stiliData).toEqual({ dataCronica: 'pisano' });
  });

  test('in tabella un anno solo mostra i due anni che copre', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Date');
    await seed(page, [{ segnatura: 'ANNO', dataCronica: '1290', stiliData: { dataCronica: 'pisano' } }]);
    await page.locator('#btn-vista-tabella').click();
    await expect(page.locator('#manoscritti-table .cella-nota-data')).toHaveText('1289–1290 · pisano');
  });
});
