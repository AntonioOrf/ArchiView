import { test, expect } from './fixtures';
import { createLocalWorkspace, injectConflict } from './helpers';
import * as path from 'path';

test.use({ seedWorkspace: 'Merge' });

test.describe('Conflitti di merge (dati iniettati)', () => {
  test('rilevaConflitti individua un conflitto 3-way sul campo modificato da entrambi', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');

    const conflitti = await page.evaluate(() => {
      const w = window as any;
      const base = { id: '1', segnatura: 'Base', cartella: '' };
      const baseHash = w.getRecordHash(base);
      const local = { ...base, segnatura: 'Locale' };
      const external = { ...base, segnatura: 'Esterno' };
      return w.rilevaConflitti([local], [external], 0, { '1': baseHash });
    });

    expect(conflitti).toHaveLength(1);
    expect(conflitti[0].campiConflitto).toContain('segnatura');
  });

  test('rilevaConflitti non segnala nulla se le versioni sono identiche', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');

    const conflitti = await page.evaluate(() => {
      const w = window as any;
      const record = { id: '1', segnatura: 'Uguale', cartella: '' };
      const baseHash = w.getRecordHash(record);
      return w.rilevaConflitti([record], [record], 0, { '1': baseHash });
    });

    expect(conflitti).toHaveLength(0);
  });

  test('apriMergeConflictModal mostra la lista e il dettaglio del conflitto', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await injectConflict(page);

    await expect(page.locator('#conflict-list')).toContainText('Valore Locale');
    await expect(page.locator('#conflict-detail')).toContainText('Valore Locale');
    await expect(page.locator('#conflict-detail')).toContainText('Valore Cloud');
    await expect(page.locator('#btn-resolve-all')).toBeDisabled();
  });

  test('risolvere un singolo campo abilita via via il conteggio, e Applica risoluzione chiude il modal', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await injectConflict(page);

    await page.locator('button[data-resolve-scelta="local"]').first().click();
    await expect(page.locator('#btn-resolve-all')).toBeEnabled();

    await page.locator('#btn-resolve-all').click();
    await expect(page.locator('#merge-conflict-modal')).toBeHidden();

    const resolved = await page.evaluate(() => (window as any).__e2eResolved);
    expect(resolved).toHaveLength(1);
    expect(resolved[0].segnatura).toBe('Valore Locale');
  });

  test('scegliere la versione cloud produce la risoluzione con il valore esterno', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await injectConflict(page);

    await page.locator('button[data-resolve-scelta="external"]').first().click();
    await page.locator('#btn-resolve-all').click();

    const resolved = await page.evaluate(() => (window as any).__e2eResolved);
    expect(resolved[0].segnatura).toBe('Valore Cloud');
  });

  test('annullare la sincronizzazione chiude il modal e segnala l\'annullamento alla callback', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await injectConflict(page);

    await page.evaluate(() => (window as any).annullaSincronizzazioneConflitto());
    await expect(page.locator('#merge-conflict-modal')).toBeHidden();

    const resolved = await page.evaluate(() => (window as any).__e2eResolved);
    expect(resolved).toBeNull();
  });

  test('cliccare direttamente sulla SCHEDA (card intera, non solo il bottone) seleziona la scelta', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await injectConflict(page);

    const cardLocale = page.locator('button[data-resolve-scelta="local"] .conflitto-valore').first();
    await expect(cardLocale).toBeVisible();
    await cardLocale.click();

    await expect(page.locator('#btn-resolve-all')).toBeEnabled();

    const cardCloud = page.locator('button[data-resolve-scelta="external"] .conflitto-valore').first();
    await expect(cardCloud).toBeVisible();
    await cardCloud.click();

    await page.locator('#btn-resolve-all').click();
    await expect(page.locator('#merge-conflict-modal')).toBeHidden();

    const resolved = await page.evaluate(() => (window as any).__e2eResolved);
    expect(resolved[0].segnatura).toBe('Valore Cloud');
  });

  test('la scelta fatta si vede in ogni tema e si annuncia con aria-pressed', async ({ page, userDataDir }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await injectConflict(page);

    const btnLocale = page.locator('button[data-resolve-scelta="local"]').first();
    const btnCloud = page.locator('button[data-resolve-scelta="external"]').first();
    await expect(btnLocale).toHaveAttribute('aria-pressed', 'false');
    await expect(btnCloud).toHaveAttribute('aria-pressed', 'false');

    await btnLocale.click();
    await expect(btnLocale).toHaveAttribute('aria-pressed', 'true');
    await expect(btnCloud).toHaveAttribute('aria-pressed', 'false');

    for (const tema of ['light', 'dark', 'amber-light', 'blue-dark']) {
      await page.evaluate(async (t) => {
        (window as any).applicaTema(t);
        await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
      }, tema);
      const m = await page.evaluate(() => {
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
        const rgb = (c: string) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return Array.from(ctx.getImageData(0, 0, 1, 1).data); };
        const lum = (c: number[]) => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
        const scelto = document.querySelector('button[data-resolve-scelta="local"]')!;
        const altro = document.querySelector('button[data-resolve-scelta="external"]')!;
        const s = getComputedStyle(scelto), a = getComputedStyle(altro);
        const fondo = getComputedStyle(document.getElementById('conflict-detail')!).backgroundColor;
        const sotto = fondo === 'rgba(0, 0, 0, 0)' ? getComputedStyle(scelto.closest('.modal-window')!).backgroundColor : fondo;
        const composto = (c: string, base: string) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = base; ctx.fillRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return Array.from(ctx.getImageData(0, 0, 1, 1).data); };
        return {
          diversi: s.backgroundColor !== a.backgroundColor && s.borderTopColor !== a.borderTopColor,
          testo: ratio(rgb(s.color), composto(s.backgroundColor, sotto)),
          filetto: ratio(rgb(s.outlineColor), rgb(sotto)),
          spessore: parseFloat(s.outlineWidth) + parseFloat(s.borderTopWidth),
        };
      });
      expect(m.diversi, `${tema}: pulsante scelto identico all'altro`).toBe(true);
      expect(m.testo, `${tema}: testo del pulsante scelto`).toBeGreaterThanOrEqual(4.5);
      expect(m.filetto, `${tema}: filetto della scelta sul fondo`).toBeGreaterThanOrEqual(3);
      expect(m.spessore, `${tema}: filetto della scelta troppo sottile`).toBeGreaterThanOrEqual(2);
    }
  });

  test('accessibilità da tastiera: la scelta si fa col pulsante, senza controlli annidati, e il fuoco resta', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await injectConflict(page);

    const annidati = await page.evaluate(() => Array.from(
      document.querySelectorAll('#merge-conflict-modal [role="button"], #merge-conflict-modal [tabindex]'))
      .filter(el => el.querySelector('button, a[href], input, select, textarea, [tabindex]')).length);
    expect(annidati).toBe(0);

    await page.locator('button[data-resolve-scelta="local"]').first().focus();
    await page.keyboard.press('Enter');

    await expect(page.locator('#btn-resolve-all')).toBeEnabled();
    await expect.poll(() => page.evaluate(() =>
      (document.activeElement as HTMLElement)?.getAttribute('data-resolve-scelta'))).toBe('local');

    await page.locator('#btn-resolve-all').click();
    const resolved = await page.evaluate(() => (window as any).__e2eResolved);
    expect(resolved[0].segnatura).toBe('Valore Locale');
  });

  test('deletionConflictModal: i pulsanti Mantieni ed Elimina sono cliccabili ed abilitano la conferma', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');

    await page.evaluate(() => {
      const w = window as any;
      w.__e2eDeletionsResolved = undefined;
      const fakeDeletions = [
        { id: 'del-1', segnatura: 'Doc Da Eliminare 1' },
        { id: 'del-2', segnatura: 'Doc Da Eliminare 2' }
      ];
      w.apriDeletionConflictModal(fakeDeletions, (res: any) => {
        w.__e2eDeletionsResolved = res;
      });
    });

    await expect(page.locator('#deletion-conflict-modal')).toBeVisible();
    await expect(page.locator('#btn-resolve-deletions')).toBeDisabled();

    const btnMantieni = page.locator('button[data-deletion-id="del-1"][data-deletion-action="keep"]');
    const btnElimina = page.locator('button[data-deletion-id="del-2"][data-deletion-action="delete"]');

    await expect(btnMantieni).toBeVisible();
    await expect(btnElimina).toBeVisible();

    await btnMantieni.click();
    await expect(page.locator('#btn-resolve-deletions')).toBeDisabled();

    await btnElimina.click();
    await expect(page.locator('#btn-resolve-deletions')).toBeEnabled();

    await page.locator('#btn-resolve-deletions').click();
    await expect(page.locator('#deletion-conflict-modal')).toBeHidden();

    const res = await page.evaluate(() => (window as any).__e2eDeletionsResolved);
    expect(res).toEqual({ 'del-1': 'keep', 'del-2': 'delete' });
  });

  test('salvaguardia dati locali: allegati e trascrizioni locali sollevano conflitto e preservano i dati nel merge', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');

    await page.evaluate(() => {
      const w = window as any;
      const localCard = {
        id: 'test-safe-1',
        segnatura: 'Doc Protetto',
        trascrizione: '<p>Trascrizione preziosa</p>',
        allegati: [{ nome: 'foto.jpg', hash: 'abc' }],
        lastModified: 1000
      };
      w.appData.manoscritti = [localCard];
      w.appData.baseHashes = {};
      w.appData.baseObjects = {};

      const externalCard = {
        id: 'test-safe-1',
        segnatura: 'Doc Protetto',
        trascrizione: '',
        allegati: [],
        lastModified: 2000
      };

      w.sincronizzaEUnisciDati({
        manoscritti: [externalCard],
        cartelle: []
      });
    });

    await expect(page.locator('#merge-conflict-modal')).toBeVisible();

    const cardsLocale = page.locator('button[data-resolve-scelta="local"]');
    const count = await cardsLocale.count();
    for (let i = 0; i < count; i++) {
      await cardsLocale.nth(i).click();
    }

    await expect(page.locator('#btn-resolve-all')).toBeEnabled();
    await page.locator('#btn-resolve-all').click();
    await expect(page.locator('#merge-conflict-modal')).toBeHidden();

    const merged = await page.evaluate(() => {
      const w = window as any;
      return w.appData.manoscritti.find((m: any) => m.id === 'test-safe-1');
    });

    expect(merged.allegati).toHaveLength(1);
    expect(merged.trascrizione).toContain('Trascrizione preziosa');
  });

  for (const avvio of ['sincronizzaGoogleDrive', 'caricaSulCloud']) {
    for (const caso of ['conflitti', 'cancellazioni']) {
      test(`${avvio}: annullare il modale delle ${caso} non carica nulla su Drive`, async ({ page, userDataDir }) => {
        await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');

        await page.evaluate(({ avvio, caso }) => {
          const w = window as any;
          const locale = { id: 'ann-1', segnatura: 'Locale', cartella: '', lastModified: 1000 };
          const remoto = caso === 'conflitti'
            ? { manoscritti: [{ ...locale, segnatura: 'Remoto' }], cartelle: [] }
            : { manoscritti: [], cartelle: ['Remota'], deletedIds: ['ann-1'] };
          w.appData.manoscritti = [locale];
          w.appData.baseObjects = {};
          w.appData.baseHashes = {};
          w.hubConfig = null;
          w.hasFetchedBeforeDownload = true;
          w.__e2eSync = 0;
          w.getApiCloud = async () => ({
            pull: async () => ({ database: remoto, driveModifiedTime: 5000 }),
            sync: async () => { w.__e2eSync++; return 6000; },
            syncAttachments: async () => {}
          });
          w.__e2eFine = w[avvio](false);
        }, { avvio, caso });

        const modale = caso === 'conflitti' ? '#merge-conflict-modal' : '#deletion-conflict-modal';
        const annulla = caso === 'conflitti' ? 'annullaSincronizzazioneConflitto' : 'annullaSincronizzazioneDeletions';
        await expect(page.locator(modale)).toBeVisible();
        await page.locator(`${modale} button[data-on-click="${annulla}"]`).click();
        await expect(page.locator(modale)).toBeHidden();

        const esito = await page.evaluate(async () => {
          const w = window as any;
          await w.__e2eFine;
          return {
            sync: w.__e2eSync,
            segnatura: w.appData.manoscritti.find((m: any) => m.id === 'ann-1')?.segnatura,
            cartelle: w.appData.cartelle
          };
        });
        expect(esito.sync).toBe(0);
        expect(esito.segnatura).toBe('Locale');
        expect(esito.cartelle).not.toContain('Remota');
      });
    }
  }

  for (const avvio of ['sincronizzaGoogleDrive', 'caricaSulCloud']) {
    test(`${avvio}: senza conflitti fonde, carica una volta e prende l'ora del server`, async ({ page, userDataDir }) => {
      await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');

      const esito = await page.evaluate(async (avvio) => {
        const w = window as any;
        w.appData.manoscritti = [{ id: 'ok-1', segnatura: 'Locale', cartella: '', lastModified: 1000 }];
        w.appData.baseObjects = {};
        w.appData.baseHashes = {};
        w.hubConfig = null;
        let sync = 0, parent: any = null;
        w.getApiCloud = async () => ({
          pull: async () => ({ database: { manoscritti: [{ id: 'ok-2', segnatura: 'Collega', cartella: '', lastModified: 2000 }], cartelle: [] }, driveModifiedTime: 5000 }),
          sync: async (p: number) => { sync++; parent = p; return 6000; },
          syncAttachments: async () => {}
        });
        await w[avvio](true);
        return { sync, parent, ultimo: w.ultimoCaricamento, ids: w.appData.manoscritti.map((m: any) => m.id).sort() };
      }, avvio);

      expect(esito).toEqual({ sync: 1, parent: 5000, ultimo: 6000, ids: ['ok-1', 'ok-2'] });
    });
  }

  const simulaHub = (electronApp: any, database: any) => electronApp.evaluate(({ ipcMain }: any, database: any) => {
    const g = globalThis as any;
    const h: Record<string, (...a: any[]) => any> = {
      'hub-pull': () => ({ ok: true, data: { version: 4, database } }),
      'hub-push': (_e: any, _p: number, db: any) => { g.__e2eHubPushed = db; return { ok: true, data: { version: 5 } }; },
      'save-hub-config': () => true,
      'hub-sync-attachments': () => ({ ok: true })
    };
    for (const [c, fn] of Object.entries(h)) { ipcMain.removeHandler(c); ipcMain.handle(c, fn); }
  }, database);

  test('Hub: ricevere conserva schede vecchie e vocabolari dei colleghi, e l\'invio li rimanda', async ({ page, electronApp, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await simulaHub(electronApp, {
      manoscritti: [{ id: 'hub-2', segnatura: 'Collega', cartella: '', lastModified: 2000 }],
      cartelle: [],
      vocabolari: { 'voc-x': { id: 'voc-x', nome: 'Materiali', valori: ['pergamena'], modificato: 2000 } }
    });

    const esito = await page.evaluate(async () => {
      const w = window as any;
      w.appData.manoscritti = [{ id: 'hub-1', segnatura: 'Mia', cartella: '', lastModified: 1000 }];
      w.appData.baseObjects = {};
      w.appData.baseHashes = {};
      w.hubConfig = { version: 3, lastLoadedAt: 9000 };
      await w.riceviModificheHub(false);
      const dopo = { ids: w.appData.manoscritti.map((m: any) => m.id).sort(), voc: !!w.appData.vocabolari?.['voc-x'], version: w.hubConfig.version };
      await w.inviaModificheHub();
      return dopo;
    });
    const pushed: any = await electronApp.evaluate(() => (globalThis as any).__e2eHubPushed);

    expect(esito).toEqual({ ids: ['hub-1', 'hub-2'], voc: true, version: 4 });
    expect(pushed.manoscritti.map((m: any) => m.id).sort()).toEqual(['hub-1', 'hub-2']);
    expect(pushed.vocabolari['voc-x'].valori).toEqual(['pergamena']);
  });

  for (const ripristinata of [true, false]) {
    test(`Hub, ricezione silenziosa: ${ripristinata ? 'una scheda ripristinata dal collega entra da sola' : 'una scheda eliminata qui ferma e avvisa'}`, async ({ page, electronApp, userDataDir }) => {
      await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
      await simulaHub(electronApp, { manoscritti: [{ id: 'rip-1', segnatura: 'Tornata', cartella: '', lastModified: 2000 }], cartelle: [], deletedIds: [] });

      const esito = await page.evaluate(async (inBase) => {
        const w = window as any;
        w.appData.manoscritti = [];
        w.appData.deletedIds = ['rip-1'];
        w.appData.baseObjects = {};
        w.appData.baseHashes = {};
        w.appData.baseStruttura = { deletedIds: inBase ? ['rip-1'] : [] };
        w.hubConfig = { version: 3, lastLoadedAt: 9000 };
        const ok = await w.riceviModificheHub(true);
        return { ok, ids: w.appData.manoscritti.map((m: any) => m.id), tombstone: w.appData.deletedIds, version: w.hubConfig.version };
      }, ripristinata);

      expect(esito).toEqual(ripristinata
        ? { ok: true, ids: ['rip-1'], tombstone: [], version: 4 }
        : { ok: false, ids: [], tombstone: ['rip-1'], version: 3 });
    });
  }

  test('Hub: ripristinare una versione rifirma le schede e mette i tombstone', async ({ page, electronApp, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await electronApp.evaluate(({ ipcMain }: any) => {
      const g = globalThis as any;
      const h: Record<string, (...a: any[]) => any> = {
        'hub-pull': () => ({ ok: true, data: { version: 3, unchanged: true } }),
        'hub-version': () => ({ ok: true, data: { version: 2, database: {
          manoscritti: [{ id: 'v-1', segnatura: 'Vecchia', cartella: '', lastModified: 1000 }], cartelle: [] } } }),
        'hub-push': (_e: any, _p: number, db: any) => { g.__e2eHubPushed = db; return { ok: true, data: { version: 4 } }; },
        'save-hub-config': () => true
      };
      for (const [c, fn] of Object.entries(h)) { ipcMain.removeHandler(c); ipcMain.handle(c, fn); }
    });

    const ok = await page.evaluate(async () => {
      const w = window as any;
      w.appData.manoscritti = [
        { id: 'v-1', segnatura: 'Nuova', cartella: '', lastModified: 3000 },
        { id: 'v-2', segnatura: 'Creata dopo', cartella: '', lastModified: 3000 }
      ];
      w.hubConfig = { version: 3, lastLoadedAt: 0 };
      return w.ripristinaVersioneHub(2);
    });
    const pushed: any = await electronApp.evaluate(() => (globalThis as any).__e2eHubPushed);

    expect(ok).toBe(true);
    expect(pushed.manoscritti.map((m: any) => [m.id, m.segnatura])).toEqual([['v-1', 'Vecchia']]);
    expect(pushed.manoscritti[0].lastModified).toBeGreaterThan(3000);
    expect(pushed.deletedIds).toContain('v-2');
  });

  test('D7: la conferma delle eliminazioni locali durante il merge è un modale bloccante', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await page.evaluate(() => {
      const w = window as any;
      w.appData.manoscritti = [];
      w.appData.deletedIds = ['el-1'];
      (window as any).__esitoMerge = w.sincronizzaEUnisciDati({ manoscritti: [{ id: 'el-1', segnatura: 'X', cartella: '', lastModified: 1 }], cartelle: [] });
    });
    const dialogo = page.locator('.modal-overlay.z-modal-critical:not(.hidden-tab)').getByRole('dialog');
    await expect(dialogo).toBeVisible();
    await expect(page.locator('#bottom-confirm-banner')).toBeHidden();
    await dialogo.getByRole('button', { name: /Elimina|Delete/ }).click();
    expect(await page.evaluate(() => (window as any).__esitoMerge)).toBe(true);
    await expect(dialogo).toBeHidden();
  });

  test('D7: una seconda barra di conferma non lascia la prima senza risposta', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    const esiti = await page.evaluate(() => {
      const w = window as any;
      const esiti: string[] = [];
      w.mostraBottomConfirm('prima', () => esiti.push('prima: sì'), null, () => esiti.push('prima: annullata'));
      w.mostraBottomConfirm('seconda', () => esiti.push('seconda: sì'), null, () => esiti.push('seconda: annullata'));
      (document.getElementById('btn-bottom-confirm-yes') as HTMLButtonElement).click();
      return esiti;
    });
    expect(esiti).toEqual(['prima: annullata', 'seconda: sì']);
  });

  test('Hub: una scheda inviata e poi modificata non diventa un conflitto alla ricezione', async ({ page, electronApp, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await electronApp.evaluate(({ ipcMain }: any) => {
      const g = globalThis as any;
      g.__e2eHub = { version: 3, database: { manoscritti: [], cartelle: [] } };
      const h: Record<string, (...a: any[]) => any> = {
        'hub-pull': () => ({ ok: true, data: structuredClone(g.__e2eHub) }),
        'hub-push': (_e: any, p: number, db: any) => {
          if (p !== g.__e2eHub.version) return { ok: false, status: 409 };
          g.__e2eHub = { version: p + 1, database: structuredClone(db) };
          return { ok: true, data: { version: p + 1 } };
        },
        'save-hub-config': () => true,
        'hub-sync-attachments': () => ({ ok: true })
      };
      for (const [c, fn] of Object.entries(h)) { ipcMain.removeHandler(c); ipcMain.handle(c, fn); }
    });

    await page.evaluate(async () => {
      const w = window as any;
      w.appData.manoscritti = [{ id: 'mia', segnatura: 'Mia', cartella: '', lastModified: 1000 }];
      w.appData.baseObjects = {};
      w.appData.baseHashes = {};
      w.hubConfig = { version: 3, lastLoadedAt: 0 };
      await w.inviaModificheHub();
      w.appData.manoscritti[0] = { ...w.appData.manoscritti[0], titolo: 'Dopo l\'invio', lastModified: 2000 };
    });
    await electronApp.evaluate(() => {
      const g = globalThis as any;
      g.__e2eHub.database.manoscritti.push({ id: 'coll', segnatura: 'Collega', cartella: '', lastModified: 3000 });
      g.__e2eHub.version++;
    });
    await page.evaluate(() => { (window as any).__e2eFine = (window as any).riceviModificheHub(false); });
    await page.waitForTimeout(500);
    await expect(page.locator('#merge-conflict-modal')).toBeHidden();
    const esito = await page.evaluate(async () => {
      const w = window as any;
      await w.__e2eFine;
      return w.appData.manoscritti.map((m: any) => [m.id, m.titolo || '']).sort();
    });
    expect(esito).toEqual([['coll', ''], ['mia', 'Dopo l\'invio']]);
  });

  test('Drive: una scheda caricata e poi modificata non diventa un conflitto alla sync successiva', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await page.evaluate(async () => {
      const w = window as any;
      w.appData.manoscritti = [{ id: 'mia', segnatura: 'Mia', cartella: '', lastModified: 1000 }];
      w.appData.baseObjects = {};
      w.appData.baseHashes = {};
      w.hubConfig = null;
      w.hasFetchedBeforeDownload = true;
      w.__e2eDrive = { manoscritti: [], cartelle: [] };
      w.getApiCloud = async () => ({
        pull: async () => ({ database: structuredClone(w.__e2eDrive), driveModifiedTime: 5000 }),
        sync: async () => { w.__e2eDrive = { manoscritti: structuredClone(w.appData.manoscritti), cartelle: [] }; return 6000; },
        syncAttachments: async () => {}
      });
      await w.caricaSulCloud(true);
      w.appData.manoscritti[0] = { ...w.appData.manoscritti[0], titolo: 'Dopo il caricamento', lastModified: 7000 };
      w.__e2eDrive.manoscritti.push({ id: 'coll', segnatura: 'Collega', cartella: '', lastModified: 8000 });
      w.__e2eFine = w.sincronizzaGoogleDrive(true);
    });
    await page.waitForTimeout(500);
    await expect(page.locator('#merge-conflict-modal')).toBeHidden();
    const esito = await page.evaluate(async () => {
      const w = window as any;
      await w.__e2eFine;
      return w.appData.manoscritti.map((m: any) => [m.id, m.titolo || '']).sort();
    });
    expect(esito).toEqual([['coll', ''], ['mia', 'Dopo il caricamento']]);
  });

  test('Hub: annullare il modale dei conflitti non tocca la versione né i dati', async ({ page, electronApp, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await simulaHub(electronApp, { manoscritti: [{ id: 'hc-1', segnatura: 'Remoto', cartella: '', lastModified: 1000 }], cartelle: [] });

    await page.evaluate(() => {
      const w = window as any;
      w.appData.manoscritti = [{ id: 'hc-1', segnatura: 'Locale', cartella: '', lastModified: 1000 }];
      w.appData.baseObjects = {};
      w.appData.baseHashes = {};
      w.hubConfig = { version: 3, lastLoadedAt: 0 };
      w.__e2eFine = w.riceviModificheHub(false);
    });

    await expect(page.locator('#merge-conflict-modal')).toBeVisible();
    await page.locator('#merge-conflict-modal button[data-on-click="annullaSincronizzazioneConflitto"]').click();
    const esito = await page.evaluate(async () => {
      const w = window as any;
      await w.__e2eFine;
      return { version: w.hubConfig.version, segnatura: w.appData.manoscritti[0].segnatura };
    });
    expect(esito).toEqual({ version: 3, segnatura: 'Locale' });
  });

  test('caricamento fallito dopo la sync: alla sync successiva con remoto invariato le modifiche locali restano', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');

    const esito = await page.evaluate(async () => {
      const w = window as any;
      const remoto = { id: 'upl-1', segnatura: 'Originale', cartella: '', lastModified: 1000 };
      w.appData.manoscritti = [{ ...remoto, segnatura: 'Modifica locale', lastModified: 3000 }];
      w.appData.baseObjects = { 'upl-1': { ...remoto } };
      w.appData.baseHashes = { 'upl-1': w.getRecordHash(remoto) };

      await w.sincronizzaEUnisciDati({ manoscritti: [{ ...remoto }], cartelle: [] });
      const dopoPrima = w.appData.manoscritti.find((m: any) => m.id === 'upl-1').segnatura;
      const base = w.appData.baseObjects['upl-1'].segnatura;

      await w.sincronizzaEUnisciDati({ manoscritti: [{ ...remoto }], cartelle: [] });
      const dopoSeconda = w.appData.manoscritti.find((m: any) => m.id === 'upl-1').segnatura;
      return { dopoPrima, base, dopoSeconda };
    });

    await expect(page.locator('#merge-conflict-modal')).toBeHidden();
    expect(esito.dopoPrima).toBe('Modifica locale');
    expect(esito.base).toBe('Originale');
    expect(esito.dopoSeconda).toBe('Modifica locale');
  });

  test('D1: un campo aggiunto in locale a un modello sopravvive a ricezione e invio', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');

    const esito = await page.evaluate(async () => {
      const w = window as any;
      const tipo = (campi: string[]) => ({ id: 'atto', nome: 'Atto', campi });
      w.appData.manoscritti = [];
      w.appData.tipiDocumento = [tipo(['segnatura', 'data', 'notaio'])];
      w.appData.baseStruttura = { tipiDocumento: [tipo(['segnatura', 'data'])] };
      w.hubConfig = null;
      let caricato: any = null;
      w.getApiCloud = async () => ({
        pull: async () => ({ database: { manoscritti: [], cartelle: [], tipiDocumento: [tipo(['segnatura', 'data'])] }, driveModifiedTime: 5000 }),
        sync: async () => { caricato = JSON.parse(JSON.stringify(w.databasePerDisco(w.appData))); return 6000; },
        syncAttachments: async () => {}
      });
      await w.sincronizzaGoogleDrive(true);
      const base = await w.apiBrowser.leggiDatiBase();
      return {
        locale: w.appData.tipiDocumento.find((t: any) => t.id === 'atto').campi,
        caricato: caricato?.tipiDocumento.find((t: any) => t.id === 'atto').campi,
        baseSuDisco: base?.struttura?.tipiDocumento?.find((t: any) => t.id === 'atto')?.campi
      };
    });

    expect(esito.locale).toEqual(['segnatura', 'data', 'notaio']);
    expect(esito.caricato).toEqual(['segnatura', 'data', 'notaio']);
    expect(esito.baseSuDisco).toEqual(['segnatura', 'data', 'notaio']);
  });

  for (const scelta of ['local', 'external']) {
    test(`A2: scegliere «${scelta}» su allegati e campi propri tiene ciò che un lato solo ha aggiunto`, async ({ page, userDataDir }) => {
      await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');

      await page.evaluate(() => {
        const w = window as any;
        const carta = (nome: string, nota: string) => ({ nome, nota });
        const campo = (id: string, label: string) => ({ id, label, tipo: 'text' });
        const scheda = (allegati: any[], campiPropri: any[]) =>
          ({ id: 'a2', segnatura: 'A2', cartella: '', lastModified: 1000, allegati, campiPropri });
        const base = scheda([carta('p1.jpg', 'base')], [campo('c1', 'base')]);
        w.appData.manoscritti = [scheda([carta('p1.jpg', 'mia'), carta('p3.jpg', 'tre')], [campo('c1', 'mia'), campo('c3', 'tre')])];
        w.appData.baseObjects = { a2: base };
        w.appData.baseHashes = { a2: w.getRecordHash(base) };
        w.__e2eFine = w.sincronizzaEUnisciDati({
          manoscritti: [scheda([carta('p1.jpg', 'sua'), carta('p4.jpg', 'quattro')], [campo('c1', 'sua'), campo('c4', 'quattro')])],
          cartelle: []
        });
      });

      await expect(page.locator('#merge-conflict-modal')).toBeVisible();
      const altra = scelta === 'local' ? 'external' : 'local';
      for (const campo of ['allegati', 'campiPropri']) {
        const scelto = page.locator(`button[data-resolve-campo="${campo}"][data-resolve-scelta="${scelta}"]`);
        await scelto.click();
        await expect(scelto).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator(`button[data-resolve-campo="${campo}"][data-resolve-scelta="${altra}"]`)).toHaveAttribute('aria-pressed', 'false');
      }
      await page.locator('#btn-resolve-all').click();
      await expect(page.locator('#merge-conflict-modal')).toBeHidden();

      const esito = await page.evaluate(async () => {
        const w = window as any;
        await w.__e2eFine;
        const m = w.appData.manoscritti.find((x: any) => x.id === 'a2');
        return {
          carte: m.allegati.map((a: any) => [a.nome, a.nota]).sort(),
          campi: m.campiPropri.map((d: any) => [d.id, d.label]).sort()
        };
      });
      const p1 = scelta === 'local' ? 'mia' : 'sua';
      expect(esito.carte).toEqual([['p1.jpg', p1], ['p3.jpg', 'tre'], ['p4.jpg', 'quattro']]);
      expect(esito.campi).toEqual([['c1', p1], ['c3', 'tre'], ['c4', 'quattro']]);
    });
  }

  for (const [scelta, atteso] of [['local', 'T2'], ['external', 'T']]) {
    test(`MG2: trascrizione derivata da un lato solo, scegliendo «${scelta}» la carta contiene ${atteso}`, async ({ page, userDataDir }) => {
      await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');

      await page.evaluate(() => {
        const w = window as any;
        const scheda = (trascrizione: string, carta?: string) => {
          const a: any = { nome: 'p1.jpg', tipo: 'image' };
          if (carta) a.trascrizione = carta;
          return { id: 'mg2', segnatura: 'MG2', cartella: '', lastModified: 1000, allegati: [a], trascrizione };
        };
        const base = scheda('<p>T</p>');
        w.appData.manoscritti = [scheda('<p>T2</p>')];
        w.appData.baseObjects = { mg2: base };
        w.appData.baseHashes = { mg2: w.getRecordHash(base) };
        w.__e2eFine = w.sincronizzaEUnisciDati({ manoscritti: [scheda('<p>T</p>', '<p>T</p>')], cartelle: [] });
      });

      await page.locator(`button[data-resolve-campo="trascrizione"][data-resolve-scelta="${scelta}"]`).click();
      await page.locator('#btn-resolve-all').click();
      await expect(page.locator('#merge-conflict-modal')).toBeHidden();

      const esito = await page.evaluate(async () => {
        const w = window as any;
        await w.__e2eFine;
        const m = w.appData.manoscritti.find((x: any) => x.id === 'mg2');
        return { carta: m.allegati[0].trascrizione, scheda: m.trascrizione };
      });
      expect(esito).toEqual({ carta: `<p>${atteso}</p>`, scheda: `<p>${atteso}</p>` });
    });
  }

  test('F23 — nel modale dei conflitti un sì/no falso si legge «No» e uno zero «0», non «Vuoto»', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'Merge');
    await page.evaluate(() => {
      const base = { id: 'f23', segnatura: 'F23', cartella: '' };
      (window as any).apriMergeConflictModal([{
        id: 'f23', segnatura: 'F23',
        localCard: { ...base, sigillo: false, fogli: 0 },
        externalCard: { ...base, sigillo: true, fogli: 4 },
        campiConflitto: ['sigillo', 'fogli']
      }], () => {});
    });
    const dettaglio = page.locator('#conflict-detail');
    await expect(dettaglio).toBeVisible();
    await expect(dettaglio).toContainText('No');
    await expect(dettaglio).toContainText('Sì');
    await expect(dettaglio).toContainText('0');
    await expect(dettaglio).not.toContainText(/Vuoto|Empty/);
  });
});
