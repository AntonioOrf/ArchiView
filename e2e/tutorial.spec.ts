import { type Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { createLocalWorkspace } from './helpers';
import * as fs from 'fs';
import * as path from 'path';

test.use({ seedWorkspace: 'Tour', vistaIniziale: 'tabella' });

type Passo = { i: number; sel: string; finto: boolean; rett: { x: number; y: number; w: number; h: number } };
type Vista = 'tabella' | 'griglia';
type Ganci = Record<string, (passo: Passo) => Promise<void>>;

const VISORE = '#trascrizione-allegato-panel:not(.hidden-tab)';
const avviaDaTestata = 'header button[data-args-click*="avviaTutorial"]';

function scheda(segnatura: string, extra: Record<string, unknown> = {}) {
  return { cartella: '', tipoDocumento: 'manoscritto', segnatura, tags: 'a', allegati: [], trascrizione: '', ...extra };
}

async function prepara(page: Page, userDataDir: string, schede: any[], vista: Vista = 'tabella', larghezza = 1280) {
  await page.setViewportSize({ width: larghezza, height: 800 });
  await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Tour');
  await page.locator('#tutorial-banner button', { hasText: 'No, grazie' }).click();
  await expect(page.locator('#tutorial-banner')).toBeHidden();
  await page.evaluate(async (schede) => {
    const w = window as any;
    // @ts-ignore
    const data = appData;
    for (const s of schede) {
      data.manoscritti.push({ id: crypto.randomUUID(), lastModified: Date.now(), creatoDa: 'A', modificatoDa: 'A', ...s });
      const pezzi = String(s.cartella || '').split('/').filter(Boolean);
      pezzi.forEach((_: string, n: number) => {
        const p = pezzi.slice(0, n + 1).join('/');
        if (!data.cartelle.includes(p)) data.cartelle.push(p);
      });
    }
    await w.Store.commit();
    w.renderSidebar();
    w.renderMain();
  }, schede);
  if (await page.evaluate(() => (window as any).vistaLista) !== vista) await page.locator('#btn-vista-tabella').click();
  await expect.poll(() => page.evaluate(() => (window as any).vistaLista)).toBe(vista);
  if (schede.some((s) => !s.cartella)) {
    await expect(page.locator(vista === 'tabella' ? '#manoscritti-table-wrap' : '#manoscritti-grid')).toBeVisible();
  }
}

async function attendiPasso(page: Page, prima: number, dove: string) {
  try {
    await page.waitForFunction((prima) => {
      const d = (window as any).dInstance;
      if (!d) return false;
      if (!d.isActive()) return prima >= 0;
      return d.getActiveIndex() !== prima && !d.getState('__transitionCallback');
    }, prima, { timeout: 8_000 });
  } catch {
    throw new Error(`la visita è ferma ${dove}`);
  }
}

function passoCorrente(page: Page): Promise<Passo | null> {
  return page.evaluate(() => {
    const d = (window as any).dInstance;
    if (!d || !d.isActive()) return null;
    const i = d.getActiveIndex();
    const el = d.getActiveElement();
    const r = el.getBoundingClientRect();
    return { i, sel: d.getConfig('steps')[i].element, finto: el.id === 'driver-dummy-element', rett: { x: r.x, y: r.y, w: r.width, h: r.height } };
  });
}

async function avanza(page: Page, passo: Passo) {
  const avanti = page.locator('.driver-popover-next-btn');
  let bersaglio = page.locator('.driver-active-element');
  if (passo.sel.startsWith('#new-type-modal')) bersaglio = page.locator('#new-type-modal [data-on-click="chiudiNewTypeModal"]').first();
  else if (passo.sel.startsWith('#share-modal')) bersaglio = page.locator('#share-modal [data-on-click="chiudiShareModal"]').first();
  else if (await avanti.isVisible()) bersaglio = avanti;
  else if (passo.sel === '#view-add') bersaglio = page.locator('#btn-back-to-list');
  else if (passo.sel === '#view-trascrizione') bersaglio = page.locator('#btn-back-to-list-trasc');
  else if (passo.finto) throw new Error(`la visita è ferma al passo ${passo.i} (${passo.sel}): né bersaglio né «Avanti»`);
  try {
    await bersaglio.click({ timeout: 5_000 });
  } catch (e) {
    throw new Error(`la visita è ferma al passo ${passo.i} (${passo.sel}): clic impossibile\n${(e as Error).message}`);
  }
}

async function percorri(page: Page, ganci: Ganci = {}, finoA?: string): Promise<Passo[]> {
  await attendiPasso(page, -1, 'prima del primo passo');
  const visti: Passo[] = [];
  for (;;) {
    const passo = await passoCorrente(page);
    if (!passo) return visti;
    visti.push(passo);
    if (passo.sel === finoA) return visti;
    await ganci[passo.sel]?.(passo);
    await avanza(page, passo);
    await attendiPasso(page, passo.i, `al passo ${passo.i} (${passo.sel})`);
    if (visti.length > 40) throw new Error('la visita non finisce');
  }
}

async function avvia(page: Page) {
  await page.locator(avviaDaTestata).click();
}

async function attesaChiusa(page: Page) {
  await expect(page.locator('.driver-popover')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/driver-active/);
}

async function visitaCompleta(page: Page, ganci: Ganci = {}) {
  const passi = await percorri(page, ganci);
  expect(passi.at(-1)?.sel).toBe('body');
  expect(passi.length).toBe(await page.evaluate(() => (window as any).dInstance.getConfig('steps').length));
  await attesaChiusa(page);
  return passi;
}

const senzaBersaglio = (passi: Passo[]) => passi.filter((p) => p.finto).map((p) => p.sel);

const inSottocartella = () => [
  scheda('MS 1', { cartella: 'Fondo/Serie' }),
  scheda('MS 2', { cartella: 'Fondo/Serie' }),
];

test.describe('Tutorial guidato', () => {
  test('archivio vuoto: il (?) carica l\'esempio e la visita arriva a «Fine»', async ({ page, userDataDir }) => {
    test.slow();
    await prepara(page, userDataDir, []);
    await avvia(page);
    const ricaricata = page.waitForEvent('load');
    await page.locator('#btn-bottom-confirm-yes').click();
    await ricaricata;

    const passi = await visitaCompleta(page, {
      '#view-trascrizione': async () => {
        await expect(page.locator('#trascrizione-editor')).toContainText('d(omi)no');
      },
    });
    expect(senzaBersaglio(passi)).toEqual([]);
    expect(passi.map((p) => p.sel)).toContain('#btn-scansioni');
  });

  for (const larghezza of [1280, 1024, 700]) {
    test(`tabella a ${larghezza} px, schede solo in sottocartella, aperta la radice`, async ({ page, userDataDir }) => {
      test.slow();
      await prepara(page, userDataDir, inSottocartella(), 'tabella', larghezza);
      await avvia(page);
      const passi = await visitaCompleta(page);
      expect(senzaBersaglio(passi)).toEqual([VISORE]);
      expect(await page.evaluate(() => (window as any).vistaLista)).toBe('tabella');
      await expect(page.locator('#manoscritti-table-wrap')).toBeVisible();
    });
  }

  test('ricerca senza risultati e selezione tolta con Ctrl+clic non fermano la visita', async ({ page, userDataDir }) => {
    test.slow();
    await prepara(page, userDataDir, [scheda('MS 1'), scheda('MS 2')]);
    await avvia(page);
    const passi = await visitaCompleta(page, {
      '#sidebar-search': async () => {
        await page.locator('#search-input').fill('zzzz-nessun-risultato');
        await expect(page.locator('#empty-state')).toBeVisible();
      },
      '#manoscritti-table-wrap:not(.hidden) .card-scheda td:first-child, #manoscritti-grid:not(.hidden) .card-scheda': async () => {
        await page.locator('.driver-active-element').click({ modifiers: ['Control'] });
        await expect.poll(() => page.evaluate(() => (window as any).selectedRecords.length)).toBe(0);
      },
    });
    expect(senzaBersaglio(passi)).toEqual([VISORE]);
  });

  test('archivio cloud: passi del cloud con i loro pannelli, niente condivisione locale', async ({ page, userDataDir }) => {
    test.slow();
    await prepara(page, userDataDir, [scheda('MS 1')]);
    await page.evaluate(() => {
      const w = window as any;
      w.statoCloud.vaultCloud = true;
      for (const id of ['btn-tab-source-control', 'btn-tab-history']) document.getElementById(id)!.classList.remove('hidden-tab', 'hidden');
      w.aggiornaCloudStatus();
    });
    await avvia(page);
    const passi = await visitaCompleta(page, {
      '#sidebar-source-control': async () => { await expect(page.locator('#sidebar-source-control')).toBeVisible(); },
      '#sidebar-history': async () => { await expect(page.locator('#sidebar-history')).toBeVisible(); },
    });
    const selettori = passi.map((p) => p.sel);
    expect(selettori).toEqual(expect.arrayContaining(['#cloud-status-btn', '#sidebar-source-control', '#sidebar-history']));
    expect(selettori).not.toContain('#sidebar-cloud-btn');
    expect(selettori).not.toContain('#share-modal .modal-window');
    expect(senzaBersaglio(passi)).toEqual([VISORE]);
  });

  test('la X chiude a metà visita e la visita riparte', async ({ page, userDataDir }) => {
    test.slow();
    await prepara(page, userDataDir, [scheda('MS 1')]);
    await avvia(page);
    await percorri(page, {}, '[data-tab="search"]');
    await page.locator('.driver-popover-close-btn').click();
    await attesaChiusa(page);

    await avvia(page);
    await visitaCompleta(page);
  });

  test('tabella che scorre: il passo delle schede resta dentro la tabella', async ({ page, userDataDir }) => {
    const lungo = 'parola '.repeat(30);
    await prepara(page, userDataDir, [scheda('MS 1', { titolo: lungo, autore: lungo, note: lungo, tags: 'primo, secondo, terzo' })]);
    await avvia(page);
    const sel = '#manoscritti-table-wrap:not(.hidden) .card-scheda td:first-child, #manoscritti-grid:not(.hidden) .card-scheda';
    const passi = await percorri(page, {}, sel);
    const passo = passi.at(-1)!;
    expect(passo.sel).toBe(sel);
    expect(passo.finto).toBe(false);

    const wrap = await page.locator('#manoscritti-table-wrap').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, w: r.width, scorre: el.scrollWidth > el.clientWidth };
    });
    expect(wrap.scorre).toBe(true);
    expect(passo.rett.x).toBeGreaterThanOrEqual(wrap.x - 1);
    expect(passo.rett.x + passo.rett.w).toBeLessThanOrEqual(wrap.x + wrap.w + 1);
  });

  for (const [bottone, parte] of [['Sì, avvia', true], ['No, grazie', false]] as const) {
    test(`invito iniziale: «${bottone}»`, async ({ page, userDataDir }) => {
      await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Tour');
      await page.evaluate(async (s) => {
        // @ts-ignore
        appData.manoscritti.push({ id: crypto.randomUUID(), ...s });
        await (window as any).Store.commit();
      }, scheda('MS 1'));
      const completato = () => page.evaluate(async () => (await (window as any).apiSettings.get()).tutorialCompleted === true);
      expect(await completato()).toBe(false);

      await page.locator('#tutorial-banner button', { hasText: bottone }).click();
      await expect(page.locator('#tutorial-banner')).toBeHidden();
      if (parte) await expect(page.locator('.driver-popover')).toBeVisible();
      else await expect(page.locator('.driver-popover')).toHaveCount(0);
      await expect.poll(completato).toBe(true);
    });
  }

  test('ogni chiave tut_ è tradotta e usata', async () => {
    const leggi = (f: string) => fs.readFileSync(path.join(__dirname, '..', 'src/renderer/js', f), 'utf8');
    const usate = [...new Set([...leggi('components/tutorial.ts').matchAll(/['"](tut_[a-z_]+)['"]/g)].map((m) => m[1]))].sort();
    expect(usate.length).toBeGreaterThan(40);
    const i18n = leggi('logic/i18n.ts').split(/\r?\n/);
    for (const nome of ['customEn', 'customIt']) {
      const da = i18n.findIndex((r) => r.startsWith(`const ${nome} = {`));
      const a = da + i18n.slice(da).indexOf('};');
      const chiavi = i18n.slice(da, a).map((r) => /^\s*"(tut_[a-z_]+)":/.exec(r)?.[1]).filter(Boolean).sort();
      expect(chiavi, nome).toEqual(usate);
    }
  });

  for (const [lingua, separatore] of [['it', 'di'], ['en', 'of']]) {
    test(`contatore dei passi in ${lingua}`, async ({ page, userDataDir }) => {
      await prepara(page, userDataDir, [scheda('MS 1')]);
      await page.evaluate((l) => { (window as any).linguaAttuale = l; }, lingua);
      await avvia(page);
      await expect(page.locator('.driver-popover-progress-text')).toHaveText(new RegExp(`^1 ${separatore} \\d+$`));
    });
  }
});

test.describe('Tutorial guidato in griglia', () => {
  test.use({ vistaIniziale: 'griglia' });

  test('schede solo in sottocartella, aperta la radice', async ({ page, userDataDir }) => {
    test.slow();
    await prepara(page, userDataDir, inSottocartella(), 'griglia');
    await avvia(page);
    const passi = await visitaCompleta(page);
    expect(senzaBersaglio(passi)).toEqual([VISORE]);
  });
});
