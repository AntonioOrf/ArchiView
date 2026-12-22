import { test, expect } from './fixtures';
import { createLocalWorkspace } from './helpers';
import * as path from 'path';

test.use({ seedWorkspace: 'SyncBase' });

test.describe('Base del merge e ripristini', () => {
  test('O1: la trascrizione di una carta scritta dopo una sync sopravvive alla sync successiva', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');

    const testo = await page.evaluate(async () => {
      const w = window as any;
      const scheda = (trascrizione: string) => ({ id: 'b-1', segnatura: 'A', cartella: '', lastModified: 1000,
        allegati: [{ nome: 'b-1_c1.jpg', tipo: 'image', trascrizione }] });
      const remoto = () => scheda('del collega');
      w.appData.manoscritti = [scheda('vecchia')];
      w.appData.baseObjects = { 'b-1': scheda('vecchia') };
      w.appData.baseHashes = { 'b-1': w.getRecordHash(scheda('vecchia')) };

      await w.sincronizzaEUnisciDati({ manoscritti: [remoto()], cartelle: [] });
      const m = w.appData.manoscritti.find((x: any) => x.id === 'b-1');
      w.scriviTrascrizioneAllegato(m, 0, 'nuova', 0);

      await w.sincronizzaEUnisciDati({ manoscritti: [remoto()], cartelle: [] });
      return w.appData.manoscritti.find((x: any) => x.id === 'b-1').allegati[0].trascrizione;
    });

    expect(testo).toBe('nuova');
  });

  test('carte diverse della stessa scheda modificate dai due lati: fuse senza conflitto, trascrizione ricomposta', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');

    const esito = await page.evaluate(async () => {
      const w = window as any;
      const scheda = (t1: string, t2: string, stato2?: string) => {
        const m: any = { id: 'b-2', segnatura: 'B', cartella: '', lastModified: 1000,
          allegati: [{ nome: 'c1.jpg', tipo: 'image', trascrizione: t1 }, { nome: 'c2.jpg', tipo: 'image', trascrizione: t2 }] };
        if (stato2) m.allegati[1].stato = stato2;
        m.trascrizione = w.componiTrascrizioneRecord(m);
        return m;
      };
      w.appData.manoscritti = [scheda('<p>mia</p>', '<p>due</p>')];
      w.appData.baseObjects = { 'b-2': scheda('<p>uno</p>', '<p>due</p>') };
      w.appData.baseHashes = { 'b-2': w.getRecordHash(scheda('<p>uno</p>', '<p>due</p>')) };
      let modale = false;
      const apri = w.apriMergeConflictModal;
      w.apriMergeConflictModal = (...a: any[]) => { modale = true; return apri(...a); };
      await w.sincronizzaEUnisciDati({ manoscritti: [scheda('<p>uno</p>', '<p>sua</p>', 'rivista')], cartelle: [] });
      w.apriMergeConflictModal = apri;
      const m = w.appData.manoscritti.find((x: any) => x.id === 'b-2');
      return { modale, testi: m.allegati.map((a: any) => a.trascrizione), stato: m.allegati[1].stato, derivata: m.trascrizione };
    });

    expect(esito.modale).toBe(false);
    expect(esito.testi).toEqual(['<p>mia</p>', '<p>sua</p>']);
    expect(esito.stato).toBe('rivista');
    expect(esito.derivata).toContain('mia');
    expect(esito.derivata).toContain('sua');
  });

  test('O2: ripristinare una revisione Drive rifirma le schede, mette i tombstone e carica col parent', async ({ page, electronApp, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');
    await electronApp.evaluate(({ ipcMain }: any) => {
      ipcMain.removeHandler('drive-get-revision');
      ipcMain.handle('drive-get-revision', () => ({
        manoscritti: [{ id: 'r-1', segnatura: 'Vecchia', cartella: '', lastModified: 1000 }], cartelle: []
      }));
    });

    const esito = await page.evaluate(async () => {
      const w = window as any;
      const attuali = [
        { id: 'r-1', segnatura: 'Nuova', cartella: '', lastModified: 3000 },
        { id: 'r-2', segnatura: 'Creata dopo', cartella: '', lastModified: 3000 }
      ];
      w.appData.manoscritti = attuali.map(m => ({ ...m }));
      w.appData.baseObjects = Object.fromEntries(attuali.map(m => [m.id, { ...m }]));
      w.appData.baseHashes = Object.fromEntries(attuali.map(m => [m.id, w.getRecordHash(m)]));
      w.hubConfig = null;
      let caricato: any = null, parent: any = null;
      w.getApiCloud = async () => ({
        pull: async () => ({ database: { manoscritti: attuali.map(m => ({ ...m })), cartelle: [] }, driveModifiedTime: 5000 }),
        sync: async (p: number) => { parent = p; caricato = JSON.parse(JSON.stringify(w.databasePerDisco(w.appData))); return 6000; },
        syncAttachments: async () => {}
      });
      const ok = await w.ripristinaRevisioneCloud('file-1', 'rev-1');
      return { ok, parent, caricato, ultimo: w.ultimoCaricamento };
    });

    expect(esito.ok).toBe(true);
    expect(esito.parent).toBe(5000);
    expect(esito.ultimo).toBe(6000);
    expect(esito.caricato.manoscritti.map((m: any) => [m.id, m.segnatura])).toEqual([['r-1', 'Vecchia']]);
    expect(esito.caricato.manoscritti[0].lastModified).toBeGreaterThan(3000);
    expect(esito.caricato.deletedIds).toContain('r-2');
  });

  test('D20: se il salvataggio dopo il merge fallisce, sul cloud non si carica nulla', async ({ page, electronApp, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');
    await electronApp.evaluate(({ ipcMain }: any) => {
      ipcMain.removeHandler('salva-dati');
      ipcMain.handle('salva-dati', () => { throw new Error('disco pieno'); });
    });

    const sync = await page.evaluate(async () => {
      const w = window as any;
      const mia = { id: 'd-1', segnatura: 'Mia', cartella: '', lastModified: 1000 };
      w.appData.manoscritti = [{ ...mia }];
      w.appData.baseObjects = { 'd-1': { ...mia } };
      w.appData.baseHashes = { 'd-1': w.getRecordHash(mia) };
      w.hubConfig = null;
      let sync = 0;
      w.getApiCloud = async () => ({
        pull: async () => ({ database: { manoscritti: [
          { id: 'd-1', segnatura: 'Mia', cartella: '', lastModified: 1000 },
          { id: 'd-2', segnatura: 'Del collega', cartella: '', lastModified: 2000 }
        ], cartelle: [] }, driveModifiedTime: 5000 }),
        sync: async () => { sync++; return 6000; },
        syncAttachments: async () => {}
      });
      await w.sincronizzaGoogleDrive(true);
      return sync;
    });

    expect(sync).toBe(0);
  });

  test('MG5: se la base del merge non si scrive, sul cloud non si carica nulla', async ({ page, electronApp, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');
    await electronApp.evaluate(({ ipcMain }: any) => {
      ipcMain.removeHandler('salva-dati-base');
      ipcMain.handle('salva-dati-base', () => ({ success: false, error: 'disco pieno' }));
    });

    const sync = await page.evaluate(async () => {
      const w = window as any;
      w.appData.manoscritti = [];
      w.hubConfig = null;
      let sync = 0;
      w.getApiCloud = async () => ({
        pull: async () => ({ database: { manoscritti: [{ id: 'd-2', segnatura: 'Del collega', cartella: '', lastModified: 2000 }], cartelle: [] }, driveModifiedTime: 5000 }),
        sync: async () => { sync++; return 6000; },
        syncAttachments: async () => {}
      });
      await w.sincronizzaGoogleDrive(true);
      return sync;
    });

    expect(sync).toBe(0);
  });

  test('MG3: eliminazione locale confermata e invio fallito, alla sync dopo la scheda non ricompare', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');

    const esito = await page.evaluate(async () => {
      const w = window as any;
      const s = { id: 'g-1', segnatura: 'Tolta', cartella: '', lastModified: 1000 };
      w.appData.manoscritti = [];
      w.appData.deletedIds = ['g-1'];
      w.appData.baseObjects = { 'g-1': { ...s } };
      w.appData.baseHashes = { 'g-1': w.getRecordHash(s) };
      w.appData.baseStruttura = { deletedIds: [] };
      w.hubConfig = null;
      w.chiediConfermaBloccante = async () => true;
      let invii = 0;
      w.getApiCloud = async () => ({
        pull: async () => ({ database: { manoscritti: [{ ...s }], cartelle: [] }, driveModifiedTime: 5000 }),
        sync: async () => { invii++; throw new Error('rete assente'); },
        syncAttachments: async () => {}
      });
      await w.sincronizzaGoogleDrive(true);
      await w.sincronizzaGoogleDrive(true);
      return { invii, schede: w.appData.manoscritti.map((m: any) => m.id), tombstone: w.appData.deletedIds };
    });

    expect(esito).toEqual({ invii: 2, schede: [], tombstone: ['g-1'] });
  });

  test('MG3: eliminata dal collega, «Elimina» e invio fallito: alla sync dopo nessuna scheda e nessun modale', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');

    await page.evaluate(() => {
      const w = window as any;
      const s = { id: 'g-2', segnatura: 'Tolta dal collega', cartella: '', lastModified: 1000 };
      w.appData.manoscritti = [{ ...s }];
      w.appData.baseObjects = { 'g-2': { ...s } };
      w.appData.baseHashes = { 'g-2': w.getRecordHash(s) };
      w.hubConfig = null;
      w.getApiCloud = async () => ({
        pull: async () => ({ database: { manoscritti: [], cartelle: [], deletedIds: ['g-2'] }, driveModifiedTime: 5000 }),
        sync: async () => { throw new Error('rete assente'); },
        syncAttachments: async () => {}
      });
      w.__e2eFine = w.sincronizzaGoogleDrive(true);
    });
    await page.locator('#deletion-list button[data-deletion-action="delete"]').click();
    await page.locator('#btn-resolve-deletions').click();

    const esito = await page.evaluate(async () => {
      const w = window as any;
      await w.__e2eFine;
      let modali = 0;
      const apri = w.apriDeletionConflictModal;
      w.apriDeletionConflictModal = (lista: any[], fine: any) => { modali++; fine(null); };
      await w.sincronizzaGoogleDrive(true);
      w.apriDeletionConflictModal = apri;
      return { modali, schede: w.appData.manoscritti.length, tombstone: w.appData.deletedIds };
    });

    expect(esito).toEqual({ modali: 0, schede: 0, tombstone: ['g-2'] });
  });

  test('MG3: una scheda ripristinata dal collega torna senza domande', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');

    const esito = await page.evaluate(async () => {
      const w = window as any;
      w.appData.manoscritti = [];
      w.appData.deletedIds = ['g-3'];
      w.appData.baseObjects = {};
      w.appData.baseHashes = {};
      w.appData.baseStruttura = { deletedIds: ['g-3'] };
      let domande = 0;
      w.chiediConfermaBloccante = async () => { domande++; return true; };
      w.apriDeletionConflictModal = (_: any, fine: any) => { domande++; fine(null); };
      w.apriMergeConflictModal = (_: any, fine: any) => { domande++; fine(null); };
      await w.sincronizzaEUnisciDati({ manoscritti: [{ id: 'g-3', segnatura: 'Tornata', cartella: '', lastModified: 2000 }], cartelle: [] });
      return { domande, schede: w.appData.manoscritti.map((m: any) => m.id), tombstone: w.appData.deletedIds, base: w.appData.baseStruttura.deletedIds };
    });

    expect(esito).toEqual({ domande: 0, schede: ['g-3'], tombstone: [], base: [] });
  });

  test('MG6: una seconda fusione aspetta il modale della prima e non riporta indietro ciò che ha portato', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');

    await page.evaluate(() => {
      const w = window as any;
      const s = (id: string, segnatura: string) => ({ id, segnatura, cartella: '', lastModified: 1000 });
      const base = { 'q-1': s('q-1', 'Base'), 'q-2': s('q-2', 'Vecchia') };
      w.appData.manoscritti = [s('q-1', 'Mia'), s('q-2', 'Vecchia')];
      w.appData.baseObjects = base;
      w.appData.baseHashes = { 'q-1': w.getRecordHash(base['q-1']), 'q-2': w.getRecordHash(base['q-2']) };
      w.__e2ePrima = w.sincronizzaEUnisciDati({ manoscritti: [s('q-1', 'Sua'), s('q-2', 'Aggiornata')], cartelle: [] });
      w.__e2eSeconda = w.sincronizzaEUnisciDati({ manoscritti: [s('q-2', 'Vecchia'), s('q-3', 'Nuova')], cartelle: [] }, { aggiornaBase: false });
    });

    await expect(page.locator('#merge-conflict-modal')).toBeVisible();
    expect(await page.evaluate(() => (window as any).appData.manoscritti.map((m: any) => m.id))).toEqual(['q-1', 'q-2']);

    await page.locator('button[data-resolve-scelta="local"]').click();
    await page.locator('#btn-resolve-all').click();

    const esito = await page.evaluate(async () => {
      const w = window as any;
      const risolte = await Promise.all([w.__e2ePrima, w.__e2eSeconda]);
      return { risolte, schede: w.appData.manoscritti.map((m: any) => [m.id, m.segnatura]).sort() };
    });

    expect(esito).toEqual({ risolte: [true, true], schede: [['q-1', 'Mia'], ['q-2', 'Aggiornata'], ['q-3', 'Nuova']] });
  });

  test('D4: una scrittura esterna del DB non sposta la base, la modifica locale non inviata resta', async ({ page, userDataDir }) => {
    const ws = await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');
    const fs = await import('fs');
    await page.evaluate(async () => {
      const w = window as any;
      const orig = { id: 'e-1', segnatura: 'Originale', cartella: '', lastModified: 1000 };
      w.appData.manoscritti = [{ ...orig, segnatura: 'Mia', lastModified: 2000 }];
      w.appData.baseObjects = { 'e-1': { ...orig } };
      w.appData.baseHashes = { 'e-1': w.getRecordHash(orig) };
      await w.salvaTutto();
    });
    const file = path.join(ws, 'database_manoscritti.json');
    const db = JSON.parse(fs.readFileSync(file, 'utf8'));
    db.manoscritti.push({ id: 'e-2', segnatura: 'Da fuori', cartella: '', lastModified: 3000 });
    fs.writeFileSync(file, JSON.stringify(db));
    await expect.poll(() => page.evaluate(() => (window as any).appData.manoscritti.some((m: any) => m.id === 'e-2')), { timeout: 10_000 }).toBe(true);

    const segnatura = await page.evaluate(async () => {
      const w = window as any;
      w.hubConfig = null;
      w.getApiCloud = async () => ({
        pull: async () => ({ database: { manoscritti: [{ id: 'e-1', segnatura: 'Originale', cartella: '', lastModified: 1000 }], cartelle: [] }, driveModifiedTime: 5000 }),
        sync: async () => 6000,
        syncAttachments: async () => {}
      });
      await w.scaricaDalCloud(true);
      return w.appData.manoscritti.find((m: any) => m.id === 'e-1').segnatura;
    });
    expect(segnatura).toBe('Mia');
  });

  test('MG6: un DB sostituito da fuori con temporaneo e rename si fonde, anche la seconda volta', async ({ page, userDataDir }) => {
    const ws = await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');
    const fs = await import('fs');
    await page.evaluate(async () => {
      const w = window as any;
      w.appData.manoscritti = [{ id: 'n-0', segnatura: 'Mia', cartella: '', lastModified: 1000 }];
      await w.salvaTutto();
    });
    const file = path.join(ws, 'database_manoscritti.json');
    for (const id of ['n-1', 'n-2']) {
      const db = JSON.parse(fs.readFileSync(file, 'utf8'));
      db.manoscritti.push({ id, segnatura: 'Da fuori', cartella: '', lastModified: 3000 });
      fs.writeFileSync(file + '.esterno', JSON.stringify(db));
      fs.renameSync(file + '.esterno', file);
      await expect.poll(() => page.evaluate((x) => (window as any).appData.manoscritti.some((m: any) => m.id === x), id), { timeout: 10_000 }).toBe(true);
      await page.evaluate(() => (window as any).flushSalvataggio());
    }
  });

  test('D18: merge annullato prima della migrazione all\'Hub → nessun Hub creato', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');
    const creati = await page.evaluate(async () => {
      const w = window as any;
      let creati = 0;
      w.hubConfig = null;
      w.driveStatus = { ...(w.driveStatus || {}), isAuthenticated: true };
      w.getApiCloud = async () => ({ pull: async () => ({ database: { manoscritti: [], cartelle: [] }, driveModifiedTime: 5000 }) });
      w.sincronizzaEUnisciDati = async () => false;
      w.creaRepositoryHub = async () => { creati++; return true; };
      await w.migraVaultSuHub(true);
      return creati;
    });
    expect(creati).toBe(0);
  });

  test('pull Drive fallito prima della migrazione all\'Hub: si chiede conferma, senza conferma nessun Hub', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');
    const esito = await page.evaluate(async () => {
      const w = window as any;
      const risultati: any[] = [];
      for (const risposta of [false, true]) {
        let creati = 0, domande = 0;
        w.hubConfig = null;
        w.driveStatus = { ...(w.driveStatus || {}), isAuthenticated: true };
        w.getApiCloud = async () => ({ pull: async () => { throw new Error('rete assente'); } });
        w.chiediConfermaBloccante = async () => { domande++; return risposta; };
        w.creaRepositoryHub = async () => { creati++; return true; };
        await w.migraVaultSuHub(true);
        risultati.push({ creati, domande });
      }
      return risultati;
    });
    expect(esito).toEqual([{ creati: 0, domande: 1 }, { creati: 1, domande: 1 }]);
  });

  for (const caso of [
    { nome: 'una modifica salvata durante la sync allegati resta da inviare', modifica: true, fallisce: false, atteso: true },
    { nome: 'senza modifiche non resta nulla da inviare', modifica: false, fallisce: false, atteso: false },
    { nome: 'se il caricamento fallisce le modifiche restano da inviare', modifica: false, fallisce: true, atteso: true },
  ]) {
    test(`DR3: ${caso.nome}`, async ({ page, userDataDir }) => {
      await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');
      const pendenti = await page.evaluate(async ({ modifica, fallisce }) => {
        const w = window as any;
        w.hubConfig = null;
        w.driveStatus = { isAuthenticated: true, user: 'a@example.org' };
        w.appData.manoscritti = [{ id: 'q-1', segnatura: 'Prima', cartella: '', lastModified: 1000 }];
        w.impostaModifichePendenti(true);
        w.getApiCloud = async () => ({
          pull: async () => null,
          sync: async () => { if (fallisce) throw new Error('rete assente'); return 6000; },
          syncAttachments: async () => {
            if (!modifica) return;
            w.appData.manoscritti[0].segnatura = 'Dopo';
            await w.salvaTutto();
          }
        });
        await w.sincronizzaGoogleDrive(true);
        return w.statoCloud.pendenti;
      }, caso);
      expect(pendenti).toBe(caso.atteso);
    });
  }

  test('D17: il merge da solo non tocca ultimoCaricamento', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');
    const dopo = await page.evaluate(async () => {
      const w = window as any;
      w.ultimoCaricamento = 1234;
      await w.sincronizzaEUnisciDati({ manoscritti: [], cartelle: [] });
      return w.ultimoCaricamento;
    });
    expect(dopo).toBe(1234);
  });

  test('O2: una revisione illeggibile non tocca né il disco né il cloud', async ({ page, electronApp, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');
    await electronApp.evaluate(({ ipcMain }: any) => {
      ipcMain.removeHandler('drive-get-revision');
      ipcMain.handle('drive-get-revision', () => '<html>non JSON</html>');
    });

    const esito = await page.evaluate(async () => {
      const w = window as any;
      w.appData.manoscritti = [{ id: 'x-1', segnatura: 'Intatta', cartella: '', lastModified: 1000 }];
      w.hubConfig = null;
      let sync = 0;
      w.getApiCloud = async () => ({
        pull: async () => ({ database: { manoscritti: [{ id: 'x-1', segnatura: 'Intatta', cartella: '', lastModified: 1000 }], cartelle: [] }, driveModifiedTime: 5000 }),
        sync: async () => { sync++; return 6000; },
        syncAttachments: async () => {}
      });
      let errore = '';
      try { await w.ripristinaRevisioneCloud('file-1', 'rev-1'); } catch (e: any) { errore = e.message; }
      return { errore, sync, segnatura: w.appData.manoscritti[0].segnatura };
    });

    expect(esito.errore).not.toBe('');
    expect(esito.sync).toBe(0);
    expect(esito.segnatura).toBe('Intatta');
  });

  test('O3: incollare schede copiate conserva la base del merge', async ({ page, userDataDir }) => {
    await createLocalWorkspace(page, path.join(userDataDir, 'ws'), 'SyncBase');

    const esito = await page.evaluate(async () => {
      const w = window as any;
      const m = { id: 'p-1', segnatura: 'Da copiare', cartella: '', lastModified: 1000 };
      await w.Store.addManoscritto({ ...m });
      w.appData.baseObjects = { 'p-1': { ...m } };
      w.appData.baseHashes = { 'p-1': w.getRecordHash(m) };
      w.copiedRecordIds = ['p-1'];
      w.cutRecordIds = [];
      await w.incollaRecord('');
      return {
        schede: w.appData.manoscritti.length,
        base: !!(w.appData.baseObjects && w.appData.baseObjects['p-1']),
        hash: !!(w.appData.baseHashes && w.appData.baseHashes['p-1'])
      };
    });

    expect(esito).toEqual({ schede: 2, base: true, hash: true });
  });
});

