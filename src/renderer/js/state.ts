let appData = window.Model ? window.Model.databaseVuoto()
    : { cartelle: [], manoscritti: [], tipiDocumento: [], schemaVersion: 1 };
Object.defineProperty(window, 'appData', {
    get: () => appData,
    set: (v) => { appData = v; },
    configurable: true
});
window.cartellaAttuale = '';

window.leggiDatiArchivio = async function() {
    const testo = await window.apiBrowser.leggiDati();
    if (typeof testo !== 'string') return testo ?? null;
    try {
        return JSON.parse(testo);
    } catch (err) {
        console.error('[Dati] database_manoscritti.json non è JSON valido:', err);
        return null;
    }
};

window.strutturaPerBase = function(db) {
    return structuredClone({
        tipiDocumento: db.tipiDocumento || [], vocabolari: db.vocabolari || {},
        tagsAnagrafica: db.tagsAnagrafica || {}, authority: db.authority || {},
        deletedIds: db.deletedIds || [], deletedCartelle: db.deletedCartelle || [], deletedTipi: db.deletedTipi || [],
        stiliCartelle: db.stiliCartelle || {}, formule: db.formule || {}
    });
};

window.salvaBase = async function() {
    const res = await window.apiBrowser.salvaDatiBase({ v: 2, schede: appData.baseObjects || {}, struttura: appData.baseStruttura }, window.percorsoWorkspace);
    if (res && res.success === false) throw new Error(res.error || "Salvataggio della base fallito");
};

async function initData() {
    if (window.apiBrowser) {
        const datiSalvati = await window.leggiDatiArchivio();
        const baseGrezza = await window.apiBrowser.leggiDatiBase();
        const v2 = !!baseGrezza && baseGrezza.v === 2 && !!baseGrezza.schede;
        const datiBaseSalvati = v2 ? baseGrezza.schede : baseGrezza;
        if (datiSalvati) {
            let grezzo = datiSalvati;
            if (datiBaseSalvati && Array.isArray(grezzo)) {
                grezzo = { cartelle: [], manoscritti: grezzo, tipiDocumento: [] };
            }
            if (datiBaseSalvati && grezzo && typeof grezzo === 'object' && !Array.isArray(grezzo)) {
                grezzo.baseObjects = datiBaseSalvati;
            }
            const esito = window.Model.migraDatabase(grezzo);
            appData = esito.db;
            if (!datiBaseSalvati && appData.baseObjects && Object.keys(appData.baseObjects).length) {
                try {
                    await window.salvaBase();
                } catch (err) {
                    console.error('[Dati] Spostamento della base del merge non riuscito:', err);
                }
            }
            if (esito.futuro) {
                console.warn('[Schema] Il database dichiara la versione', appData.schemaVersion,
                    '> di quella supportata (' + window.Model.SCHEMA_VERSION + '): aperto senza migrazioni.');
                window.schemaDalFuturo = true;
            } else if (esito.applicate.length) {
                console.info('[Schema] Migrazioni applicate:', esito.applicate.join(' | '));
                try {
                    await salvaTutto({ pendenti: false });
                } catch (err) {
                    console.error('[Schema] Salvataggio dopo la migrazione non riuscito:', err);
                }
            }
        } else if (datiBaseSalvati) {
            appData.baseObjects = datiBaseSalvati;
        }
        if (v2 && baseGrezza.struttura && typeof baseGrezza.struttura === 'object') appData.baseStruttura = baseGrezza.struttura;
    }
    if (!appData.cartelle) {
        appData.cartelle = [];
    }

    if (!appData.tipiDocumento) {
        appData.tipiDocumento = [];
    }
    
    if (!appData.manoscritti) {
        appData.manoscritti = [];
    }
    
    if (!window.schemaDalFuturo) window.Model.applicaModelliPredefiniti(appData);

    let preferenzeSpostate = false;
    for (const [azione, saltata] of Object.entries(appData.skipConfirmations || {})) {
        if (saltata) window.prefLocale('confermaSaltata:' + azione, '1');
    }
    if (appData.trascrizioneEditorWidth && !window.prefLocale('larghezzaTrascrizione:testo')) {
        window.prefLocale('larghezzaTrascrizione:testo', appData.trascrizioneEditorWidth);
    }
    for (const k of ['skipConfirmations', 'trascrizioneEditorWidth']) {
        if (k in appData) { delete appData[k]; preferenzeSpostate = true; }
    }
    if (preferenzeSpostate && window.apiBrowser && !window.schemaDalFuturo) {
        try { await salvaTutto({ pendenti: false }); } catch (err) { console.error('[Dati] Preferenze non tolte dal DB:', err); }
    }

    const hub = window.apiBrowser ? await window.apiBrowser.loadHubConfig() : null;
    if (hub) {
        window.ultimoCaricamento = hub.lastLoadedAt || 0;
    } else {
        const ora = window.apiSettings ? (await window.apiSettings.get()).lastSyncTime : 0;
        window.ultimoCaricamento = (ora && typeof ora === 'object' ? ora[window.percorsoWorkspace || ''] : ora) || 0;
    }

    if (!appData.baseObjects) appData.baseObjects = {};
    
    appData.baseHashes = {};
    if (appData.baseObjects && typeof window.getRecordHash === 'function') {
        for (const [id, m] of Object.entries(appData.baseObjects)) {
            appData.baseHashes[id] = window.getRecordHash(m);
        }
    }
}

window.registraUltimoCaricamento = async function(ora) {
    window.ultimoCaricamento = ora;
    if (!window.apiSettings) return;
    const { lastSyncTime } = await window.apiSettings.get();
    const perArchivio = lastSyncTime && typeof lastSyncTime === 'object' ? lastSyncTime : {};
    await window.apiSettings.patch({ lastSyncTime: { ...perArchivio, [window.percorsoWorkspace || '']: ora } });
};

window.impostaModifichePendenti = function(stato) {
    if (window.statoCloud) window.statoCloud.pendenti = !!stato;
    if (typeof window.aggiornaCloudStatus === 'function') window.aggiornaCloudStatus();
};

window.gestoreAnnullamento = {
    stack: [],
    stackRipetizione: [],

    registraAzione(descrizione, ripristinaFn, rifaiFn) {
        this.stack.push({ descrizione, ripristinaFn, rifaiFn });
        if (this.stack.length > 50) {
            this.stack.shift();
        }
        this.stackRipetizione = [];
    },

    puoAnnullare() { return this.stack.length > 0; },
    puoRipetere() { return this.stackRipetizione.length > 0; },

    async annullaUltimaAzione() {
        if (this.stack.length === 0) {
            if (typeof mostraMessaggio === 'function') mostraMessaggio(window.t("msg_nessuna_azione_da_annulla", "Nessuna azione da annullare."), "info");
            return;
        }

        const azione = this.stack.pop();
        try {
            await azione.ripristinaFn();
            if (azione.rifaiFn) {
                this.stackRipetizione.push(azione);
                if (this.stackRipetizione.length > 50) this.stackRipetizione.shift();
            } else {
                this.stackRipetizione = [];
            }
            if (typeof mostraMessaggio === 'function') {
                const testo = window.t("msg_annullato_var", "Annullato: {var0}").replace("{var0}", String(azione.descrizione));
                if (azione.rifaiFn) mostraMessaggio(testo, "success", null, { label: window.t('btn_redo', 'Ripeti'), onClick: () => window.gestoreAnnullamento.ripetiUltimaAzione() });
                else mostraMessaggio(testo, "success");
            }
        } catch (err) {
            console.error("Errore durante l'annullamento:", err);
            if (typeof mostraMessaggio === 'function') mostraMessaggio(window.t("msg_errore_durante_l_annullam", "Errore durante l'annullamento dell'azione."), "error");
        }
    },

    async ripetiUltimaAzione() {
        if (this.stackRipetizione.length === 0) {
            if (typeof mostraMessaggio === 'function') mostraMessaggio(window.t("msg_nothing_to_redo", "Nessuna azione da ripetere."), "info");
            return;
        }

        const azione = this.stackRipetizione.pop();
        try {
            await azione.rifaiFn();
            this.stack.push(azione);
            if (this.stack.length > 50) this.stack.shift();
            if (typeof mostraMessaggio === 'function') {
                mostraMessaggio(window.t("msg_ripetuto_var", "Ripetuto: {var0}").replace("{var0}", String(azione.descrizione)), "success",
                    () => window.gestoreAnnullamento.annullaUltimaAzione());
            }
        } catch (err) {
            console.error("Errore durante la ripetizione:", err);
            if (typeof mostraMessaggio === 'function') mostraMessaggio(window.t("msg_errore_ripetizione", "Errore durante la ripetizione dell'azione."), "error");
        }
    }
};

const SAVE_DEBOUNCE_MS = 400;
let saveTimer: any = null;
let saveDirty = false;
let saveChain = Promise.resolve();

window.databasePerDisco = function(db) {
    const { baseObjects, baseHashes, baseStruttura, ...resto } = db;
    return resto;
};

window.registraBaseInviata = async function(inviate, strutturaInviata) {
    appData.baseObjects = {};
    appData.baseHashes = {};
    for (const m of inviate || []) {
        appData.baseObjects[m.id] = m;
        appData.baseHashes[m.id] = window.getRecordHash(m);
    }
    appData.baseStruttura = strutturaInviata;
    try {
        if (window.apiBrowser) await window.salvaBase();
    } catch (err) {
        console.error("Errore nel salvataggio della base dopo l'invio:", err);
        if (typeof mostraMessaggio === 'function') {
            mostraMessaggio(window.t('msg_base_non_salvata', 'Modifiche inviate, ma il riferimento per il prossimo confronto non è stato salvato su questo PC: alla prossima sincronizzazione potresti rivedere conflitti già risolti.'), 'warning');
        }
    }
};

async function eseguiSalvataggio(pendenti = true, dopoCommit = false) {
    if (!dopoCommit && typeof window.invalidaCacheRicerca === 'function') window.invalidaCacheRicerca();
    if (!window.apiBrowser) return;

    const motivo = window.Model.motivoNonValido(appData);
    if (motivo) throw new Error("Stato in memoria non valido: " + motivo + ". Salvataggio annullato.");

    const payload = JSON.stringify(window.databasePerDisco(appData));
    const res = await window.apiBrowser.salvaDati(payload, window.percorsoWorkspace);
    if (res && res.success === false) throw new Error(res.error || "Salvataggio fallito");
    window.ultimoSalvataggio = Date.now();
    if (typeof window.aggiornaBarraStato === 'function') window.aggiornaBarraStato();

    if (pendenti && window.driveStatus && window.driveStatus.isAuthenticated) {
        if (typeof window.impostaModifichePendenti === 'function') {
            window.impostaModifichePendenti(true);
        }
    }
}

function salvaTutto({ pendenti = true, dopoCommit = false } = {}) {
    const segnala = pendenti || saveDirty || !!saveTimer;
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    saveDirty = false;
    const esegui = () => eseguiSalvataggio(segnala, dopoCommit);
    const p = saveChain.then(esegui, esegui);
    saveChain = p.catch(() => {});
    return p;
}
window.salvaTutto = salvaTutto;

window.salvaTuttoDifferito = function(delay = SAVE_DEBOUNCE_MS) {
    saveDirty = true;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        saveTimer = null;
        salvaTutto({ dopoCommit: true }).catch(err => {
            console.error("Errore nel salvataggio differito:", err);
            if (typeof mostraMessaggio === 'function') {
                mostraMessaggio(window.t("msg_errore_salvataggio", "Errore nel salvataggio dei dati: ") + (err.message || err), "error");
            }
        });
    }, delay);
};

window.flushSalvataggio = function() {
    if (saveTimer || saveDirty) return salvaTutto();
    return saveChain;
};
window.ripristinaDatabase = async function(dbSnapshot) {
    if (!dbSnapshot || typeof dbSnapshot !== 'object') throw new Error('Snapshot non valido');
    const esito = window.Model.migraDatabase(dbSnapshot);
    if (esito.futuro && !window.schemaDalFuturo) throw new Error(testoSchemaFuturo());
    const nuovo = esito.db;
    if (!window.Model.databaseValido(nuovo)) throw new Error(window.Model.motivoNonValido(nuovo) || 'Snapshot non valido');

    const settings = window.apiSettings ? await window.apiSettings.get() : {};
    const username = settings.username || 'Anonimo';
    const adesso = Date.now();

    const attualiPerId = new Map((appData.manoscritti || []).map(m => [String(m.id), m]));
    const ripristinatiPerId = new Map((nuovo.manoscritti || []).map(m => [String(m.id), m]));

    for (const m of nuovo.manoscritti) {
        const attuale = attualiPerId.get(String(m.id));
        const cambiato = !attuale || (typeof window.getRecordHash === 'function'
            ? window.getRecordHash(attuale) !== window.getRecordHash(m)
            : JSON.stringify(attuale) !== JSON.stringify(m));
        if (cambiato) {
            m.lastModified = adesso;
            m.modificatoDa = username;
        }
    }

    const tombstone = new Set((appData.deletedIds || []).map(String));
    for (const id of attualiPerId.keys()) if (!ripristinatiPerId.has(id)) tombstone.add(id);
    for (const id of ripristinatiPerId.keys()) tombstone.delete(id);

    const { baseObjects, baseHashes, baseStruttura } = appData;

    appData = nuovo;
    appData.deletedIds = Array.from(tombstone);
    appData.baseObjects = baseObjects;
    appData.baseHashes = baseHashes;
    appData.baseStruttura = baseStruttura;

    if (typeof window.normalizzaCartelle === 'function') window.normalizzaCartelle();
    await salvaTutto();
    if (typeof window.invalidaCacheRicerca === 'function') window.invalidaCacheRicerca();
    if (typeof renderSidebar === 'function') renderSidebar();
    if (typeof renderMain === 'function') renderMain();
    return { schede: appData.manoscritti.length, eliminate: tombstone.size };
};

const testoSchemaFuturo = () => window.t('msg_schema_futuro', 'Questi dati vengono da una versione più recente di ArchiView: non è stato cambiato nulla. Aggiorna ArchiView e riprova.');

let codaFusioni: Promise<any> = Promise.resolve();

window.sincronizzaEUnisciDati = async function(nuovoDati, { aggiornaBase = true } = {}) {
    if (!nuovoDati) return;
    const { db, futuro } = window.Model.migraDatabase(nuovoDati);
    if (futuro && aggiornaBase) {
        mostraMessaggio(testoSchemaFuturo(), 'warning');
        return false;
    }
    nuovoDati = db;
    const base = { baseObjects: appData.baseObjects, baseHashes: appData.baseHashes, baseStruttura: appData.baseStruttura };
    const fusione = codaFusioni.then(() => fondiInMemoria(nuovoDati, aggiornaBase, base));
    codaFusioni = fusione.catch(() => {});
    return fusione;
};

async function fondiInMemoria(nuovoDati, aggiornaBase, base) {
    const progresso = (attivo) => {
        if (typeof window.toggleSyncProgress === 'function') window.toggleSyncProgress(attivo, attivo ? 'sync_in_progress' : undefined);
    };

    let conflitti: any[] = [];
    if (typeof window.rilevaConflitti === 'function') {
        conflitti = window.rilevaConflitti(appData.manoscritti, nuovoDati.manoscritti, window.ultimoCaricamento || 0,
            base.baseHashes || {}, base.baseObjects || {});
    }

    let risolte: any = [];
    if (conflitti && conflitti.length > 0) {
        progresso(false);
        if (typeof window.apriMergeConflictModal === 'function') {
            risolte = await new Promise(r => window.apriMergeConflictModal(conflitti, r));
            if (!risolte) return false;
        }
    }

    const esito = window.Model.fondiDatabase({ ...appData, ...base }, nuovoDati, risolte);
    for (const m of esito.daRicomporre) window.ricomponiTrascrizioneFusa(m);

    const manoscritti = esito.schede;
    const tenute = new Set();
    const tieni = (card) => {
        manoscritti.push(card);
        tenute.add(card.id);
    };

    if (esito.eliminateInLocale.length > 0 && typeof window.chiediConfermaBloccante === 'function') {
        progresso(false);
        const count = esito.eliminateInLocale.length;
        const msg = count > 1
            ? window.t("confirm_delete_multiple_cloud", "Hai eliminato {var0} record dal tuo archivio. Sei sicuro di volerli cancellare definitivamente anche dal cloud condiviso?").replace("{var0}", String(count))
            : window.t("confirm_delete_single_cloud", "Hai eliminato un record dal tuo archivio. Sei sicuro di volerlo cancellare definitivamente anche dal cloud condiviso?");
        const conferma = await window.chiediConfermaBloccante(msg, window.t('btn_delete_from_cloud', 'Elimina anche dal cloud'));
        if (!conferma) esito.eliminateInLocale.forEach(tieni);
        progresso(true);
    }

    if (esito.eliminateDalRemoto.length > 0 && typeof window.apriDeletionConflictModal === 'function') {
        progresso(false);
        const scelte: any = await new Promise(r => window.apriDeletionConflictModal(esito.eliminateDalRemoto, r));
        if (!scelte) return false;
        esito.eliminateDalRemoto.forEach(card => {
            if (scelte[card.id] === 'keep') {
                card.lastModified = Date.now();
                tieni(card);
            }
        });
    }

    appData.cartelle = esito.cartelle;
    appData.deletedCartelle = esito.deletedCartelle;
    for (const k of ['tagsAnagrafica', 'vocabolari', 'authority', 'stiliCartelle', 'formule']) {
        if (Object.keys(esito[k]).length || appData[k]) appData[k] = esito[k];
    }
    appData.tipiDocumento = esito.tipiDocumento;
    appData.deletedTipi = esito.deletedTipi;
    appData.deletedIds = esito.deletedIds.filter(id => !tenute.has(id));
    appData.manoscritti = manoscritti;

    if (aggiornaBase) {
        appData.baseHashes = {};
        appData.baseObjects = {};
        if (typeof window.getRecordHash === 'function') {
            (nuovoDati.manoscritti || []).forEach(m => {
                appData.baseHashes[m.id] = window.getRecordHash(m);
                appData.baseObjects![m.id] = structuredClone(m);
            });
        }
        appData.baseStruttura = window.strutturaPerBase(nuovoDati);
    }
    if (esito.tipiInConflitto.length && typeof mostraMessaggio === 'function') {
        mostraMessaggio(window.t('msg_tipi_in_conflitto', 'Modelli cambiati anche da un collega, tenuta la tua versione: ') + esito.tipiInConflitto.join(', '), 'warning');
    }
    let salvato = true;
    if (window.apiBrowser) {
        try {
            await salvaTutto({ pendenti: false });
            if (aggiornaBase) await window.salvaBase();
        } catch (err) {
            salvato = false;
            console.error("Errore nel salvataggio dopo la sincronizzazione:", err);
            if (typeof mostraMessaggio === 'function') {
                mostraMessaggio(window.t("msg_errore_salvataggio", "Errore nel salvataggio dei dati: ") + (err.message || err), "error");
            }
        }
    }

    if (typeof normalizzaCartelle === 'function') normalizzaCartelle();
    if (typeof renderSidebar === 'function') renderSidebar();
    if (typeof renderMain === 'function') renderMain();

    const vTrasc = document.getElementById('view-trascrizione');
    const isTrascrizioneOpen = vTrasc && !vTrasc.classList.contains('hidden-tab');

    const idInTrascrizione = (document.getElementById('trascrizione-id') as HTMLInputElement | null)?.value;
    if (isTrascrizioneOpen && idInTrascrizione && !window.trascrizioneNonSalvata) {
        const checkEsiste = appData.manoscritti.some(x => String(x.id) === String(idInTrascrizione));
        if (checkEsiste) {
            if (window.trascrizioneModificata?.()) window.riallineaCartaTrascrizione?.();
            else if (typeof apriTrascrizione === 'function') apriTrascrizione(idInTrascrizione);
        } else {
            mostraMessaggio(window.t("msg_il_documento_corrente_sta", "Il documento corrente è stato eliminato da un altro utente."), "warning");
            switchTab('list');
        }
    } else if (isTrascrizioneOpen && window.trascrizioneNonSalvata) {
        window.riallineaCartaTrascrizione?.();
    }
    return salvato;
}
