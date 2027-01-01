async function autoreCorrente() {
    try { return (await window.apiSettings.get()).username || 'Anonimo'; } catch (e) { return 'Anonimo'; }
}

async function spostaManoscritto(idManoscritto, nuovoPathCartella) {
    const m = appData.manoscritti.find(x => String(x.id) === String(idManoscritto));
    if (m && m.cartella !== nuovoPathCartella) {
        await window.Store.updateManoscritto(m.id, { cartella: nuovoPathCartella, lastModified: Date.now(), modificatoDa: await autoreCorrente() });
    }
}


function primoErroreCampi(definizioni, valori) {
    const frasi = {
        obbligatorio: window.t('err_field_required', 'Il campo "{var0}" è obbligatorio.'),
        numero: window.t('err_field_number', 'Il campo "{var0}" deve contenere un numero.'),
        url: window.t('err_field_url', 'Il campo "{var0}" deve essere un indirizzo web (https://…).'),
        opzione: window.t('err_field_option', 'Il valore del campo "{var0}" non è fra quelli previsti.')
    };
    for (const def of definizioni) {
        const codice = window.Model.validaValore(def, valori[def.id]);
        if (!codice) continue;
        if (codice === 'opzione') continue;
        const etichetta = typeof window.etichettaCampo === 'function' ? window.etichettaCampo(def.id) : def.id;
        return { campo: def.id, codice, messaggio: (frasi[codice] || codice).replace('{var0}', etichetta) };
    }
    return null;
}

function avvisaDuplicati(definizioni, valori, idCorrente, segnatura) {
    const doppie = window.Model.duplicatiCampo(appData.manoscritti, 'segnatura', segnatura, idCorrente);
    if (doppie.length) {
        mostraMessaggio(
            window.t('warn_signature_duplicate', 'Attenzione: la segnatura "{var0}" è già usata da un\'altra scheda ({var1} in tutto).')
                .replace('{var0}', String(segnatura))
                .replace('{var1}', String(doppie.length + 1)),
            'warning');
        return;
    }
    for (const def of definizioni) {
        if (!def.unico) continue;
        const duplicati = window.Model.duplicatiCampo(appData.manoscritti, def.id, valori[def.id], idCorrente);
        if (!duplicati.length) continue;
        const etichetta = typeof window.etichettaCampo === 'function' ? window.etichettaCampo(def.id) : def.id;
        const altra = appData.manoscritti.find(m => String(m.id) === String(duplicati[0]));
        mostraMessaggio(
            window.t('warn_field_duplicate', 'Attenzione: "{var0}" ha lo stesso valore di un altra scheda ({var1}).')
                .replace('{var0}', etichetta)
                .replace('{var1}', (altra && altra.segnatura) || String(duplicati.length)),
            'warning');
        return;
    }
}

let _salvataggioModuloInCorso = false;

async function handleFormSubmit(e) {
    e.preventDefault();
    if (window.moduloInTrascrizione && window.moduloInTrascrizione()) {
        window.salvaSchedaTrascrizioneOra();
        return;
    }
    if (_salvataggioModuloInCorso) return;
    _salvataggioModuloInCorso = true;
    const pulsante = document.getElementById('btn-submit-form') as HTMLButtonElement;
    pulsante.disabled = true;
    try {
        const esito = await salvaSchedaDalForm(false);
        if (!esito.ok) return;
        window.isFormDirty = false;
        resetForm();
        switchTab('list');
    } finally {
        _salvataggioModuloInCorso = false;
        pulsante.disabled = false;
    }
}

function leggiModulo(definizioni, valori) {
    const tipoId = (document.getElementById('form-tipo-documento') as HTMLInputElement).value;
    const tipo = appData.tipiDocumento.find(t => t.id === tipoId) || appData.tipiDocumento[0];
    const modulo: Record<string, any> = {
        ...valori,
        cartella: (document.getElementById('form-cartella') as HTMLInputElement).value,
        tipoDocumento: tipoId,
        segnatura: (document.getElementById('form-segnatura') as HTMLInputElement).value,
        tags: window.Model.unisciTag((document.getElementById('form-tags') as HTMLInputElement).value)
    };

    let relazioniScheda: any[] = [];
    try {
        relazioniScheda = window.Model.relazioni({ relazioni: JSON.parse(document.getElementById('form-relazioni')?.value || '[]') });
    } catch (err) {
        console.error('Campo relazioni illeggibile, la scheda si salva senza collegamenti:', err);
    }
    window.Model.scriviRelazioni(modulo, relazioniScheda);
    window.Model.scriviCampiPropri(modulo, window.campiPropriForm(), tipo);
    window.Model.scriviOrdineCampi(modulo, window.ordineCampiForm(), window.ordineNaturaleCampiForm());
    if (typeof window.rimandiEsterniForm === 'function') window.Model.scriviRimandiEsterni(modulo, window.rimandiEsterniForm());
    if (typeof window.stiliDelForm === 'function') modulo.stiliData = window.stiliDelForm();
    for (const k of ['relazioni', 'campiPropri', 'ordineCampi', 'rimandiEsterni', 'stiliData']) {
        if (!Object.prototype.hasOwnProperty.call(modulo, k)) modulo[k] = undefined;
    }
    return modulo;
}

const CHIAVI_MAI_CONTESE = ['id', 'lastModified', 'modificatoDa', 'creatoDa', 'allegati', 'allegato', 'allegatoTipo', 'note', 'campiPropri'];

window.campiContesi = function(prima, patch, viva) {
    return Object.keys(patch).filter(k => !CHIAVI_MAI_CONTESE.includes(k)
        && !window.Model.ugualiJson(viva[k], prima[k])
        && !window.Model.ugualiJson(patch[k], viva[k]));
};

window.avvisaCampiContesi = function(chiavi) {
    if (!chiavi.length) return;
    const strutturali = {
        cartella: 'label_folder',
        tipoDocumento: 'label_doc_type',
        tags: 'label_tags',
        relazioni: 'label_links',
        campiPropri: 'label_own_fields',
        ordineCampi: 'reorder_title',
        rimandiEsterni: 'cross_links_title',
        stiliData: 'modal_date_style'
    };
    const etichette = chiavi.map(k => strutturali[k] ? window.t(strutturali[k]) : window.etichettaCampo(k));
    mostraMessaggio(
        window.t('warn_campi_contesi', 'Cambiati anche altrove mentre la scheda era aperta: {var0}. È rimasto il valore del modulo.')
            .replace('{var0}', etichette.join(', ')),
        'warning');
};

async function caricaFileInAttesa(files, documentoId) {
    const UPLOAD_CONCURRENCY = 3;
    const results: any[] = new Array(files.length).fill(null);

    const uploadOne = async (i: number) => {
        const file = files[i];
        try {
            const filePath = window.apiBrowser.getPathForFile ? window.apiBrowser.getPathForFile(file) : file.path;
            const risultato = await window.apiBrowser.salvaAllegato(filePath, documentoId);
            if (risultato) {
                results[i] = {
                    nome: risultato.fileName,
                    tipo: risultato.ext === '.pdf' ? 'pdf' : 'immagine',
                    originalName: file.name,
                    hash: risultato.hash
                };
            }
        } catch (error) {
            console.error("Errore durante il salvataggio dell'allegato:", error);
            mostraMessaggio(window.t("msg_file_save_error"), "error");
        }
    };

    const queue = Array.from({ length: files.length }, (_, i) => i);
    const workers = Array.from({ length: Math.min(UPLOAD_CONCURRENCY, files.length) }, async () => {
        while (queue.length) await uploadOne(queue.shift()!);
    });
    await Promise.all(workers);
    return results.filter(Boolean);
}

async function salvaSchedaDalForm(automatico) {
    const settings = await window.apiSettings.get();
    const username = settings.username || 'Anonimo';

    const idCorrente = (document.getElementById('form-id') as HTMLInputElement).value;
    const documentoId = idCorrente || window.Model.nuovoId();

    let allegatiCorrenti = JSON.parse((document.getElementById('form-allegati') as HTMLInputElement).value || '[]');
    const caricati = (window.pendingFilesToUpload || []).length > 0;

    const tipoId = (document.getElementById('form-tipo-documento') as HTMLInputElement).value;
    if (window.salvaUltimoTipoDocumento) window.salvaUltimoTipoDocumento(tipoId);

    const definizioni = window.campiDefinitiDelForm();
    const dynamicData: Record<string, any> = window.leggiCampiDinamici(definizioni);

    if (window.pulisciErroriCampi) window.pulisciErroriCampi();
    const errore = primoErroreCampi(definizioni, dynamicData);
    if (errore) {
        if (!automatico) mostraMessaggio(errore.messaggio, 'error');
        const el = window.segnalaErroreCampo
            ? window.segnalaErroreCampo(errore.campo, errore.messaggio)
            : document.getElementById(window.idControlloCampo(errore.campo));
        if (el && !automatico) el.focus();
        return { ok: false, messaggio: errore.messaggio };
    }

    const eliminata = () => {
        const messaggio = window.t('err_record_deleted_meanwhile', 'Questa scheda è stata eliminata, forse da un collega: le modifiche non sono salvate.');
        if (!automatico) {
            mostraMessaggio(messaggio, 'error', null, {
                label: window.t('btn_save_as_new_record', 'Salva come nuova'),
                onClick: () => {
                    const campoId = document.getElementById('form-id') as HTMLInputElement;
                    if (campoId.value !== idCorrente) return;
                    campoId.value = '';
                    (document.getElementById('manoscritto-form') as HTMLFormElement).requestSubmit();
                }
            });
        }
        return { ok: false, messaggio };
    };
    const trovaVecchia = () => appData.manoscritti.find(x => String(x.id) === String(idCorrente));
    if (idCorrente && !trovaVecchia()) return eliminata();

    if (caricati && window.apiBrowser) allegatiCorrenti.push(...await caricaFileInAttesa(window.pendingFilesToUpload, documentoId));

    const mVecchio = idCorrente ? trovaVecchia() : null;
    if (idCorrente && !mVecchio) return eliminata();

    let notaContesa = false;
    if (mVecchio && typeof window.noteBaseForm === 'string' && Object.prototype.hasOwnProperty.call(dynamicData, 'note')) {
        const base = window.noteBaseForm;
        const viva = String(mVecchio.note || '');
        notaContesa = viva !== base && dynamicData.note !== base && dynamicData.note !== viva && !viva.startsWith(base);
        dynamicData.note = window.Model.fondiNote(window.noteBaseForm, dynamicData.note, mVecchio.note);
        const campoNote = document.getElementById(window.idControlloCampo('note')) as HTMLInputElement | null;
        if (campoNote) campoNote.value = dynamicData.note;
    }

    if (mVecchio && Array.isArray(window.allegatiBaseForm)) {
        const vivi = mVecchio.allegati || (mVecchio.allegato ? [{ nome: mVecchio.allegato, tipo: mVecchio.allegatoTipo }] : []);
        allegatiCorrenti = window.Model.fondiAllegati(window.allegatiBaseForm, allegatiCorrenti, vivi).allegati;
    }

    let nomeAllegato = allegatiCorrenti.length > 0 ? allegatiCorrenti[0].nome : '';
    let tipoAllegato = allegatiCorrenti.length > 0 ? allegatiCorrenti[0].tipo : '';

    const creatoDa = mVecchio && mVecchio.creatoDa ? mVecchio.creatoDa : username;
    const primaDellaModifica = mVecchio ? JSON.parse(JSON.stringify(mVecchio)) : null;

    const modulo = leggiModulo(definizioni, dynamicData);
    if (typeof window.registraTagUsati === 'function') window.registraTagUsati(modulo.tags);

    const newData = window.Model.creaScheda({
        ...modulo,
        id: documentoId,
        allegato: nomeAllegato,
        allegatoTipo: tipoAllegato,
        allegati: allegatiCorrenti,
        lastModified: Date.now(),
        creatoDa: creatoDa,
        modificatoDa: username
    });

    const base = mVecchio ? window.moduloBaseForm : null;
    let contesi: string[] = [];
    if (base) {
        for (const k of Object.keys(modulo)) {
            if (k !== 'note' && k !== 'campiPropri' && Object.prototype.hasOwnProperty.call(base, k)
                && window.Model.ugualiJson(modulo[k], base[k])) delete newData[k];
        }
        const propri = window.Model.fondiCampiPropri(base.campiPropri, modulo.campiPropri, mVecchio!.campiPropri, 'locale');
        newData.campiPropri = propri.definizioni.length ? propri.definizioni : undefined;
        contesi = window.campiContesi(window.schedaBaseForm || mVecchio, newData, mVecchio);
        if (propri.conflitto) contesi.push('campiPropri');
        if (notaContesa) contesi.push('note');
    }

    const vecchiPropri = mVecchio ? window.Model.campiPropri(base || mVecchio).map(d => d.id) : [];
    const restano = new Set(definizioni.map(d => d.id));
    for (const id of vecchiPropri) {
        if (!restano.has(id)) newData[id] = undefined;
    }

    if (idCorrente) {
        await window.Store.updateManoscritto(idCorrente, newData);
    } else {
        await window.Store.addManoscritto(newData);
    }
    const salvato = appData.manoscritti.find(x => String(x.id) === String(documentoId));
    if (salvato && window.ricomponiTrascrizioneFusa) window.ricomponiTrascrizioneFusa(salvato);
    window.cartellaAttuale = salvato ? salvato.cartella || '' : modulo.cartella;
    await window.Store.commit();

    if (idCorrente && primaDellaModifica && window.gestoreAnnullamento) {
        const dopo = JSON.parse(JSON.stringify(appData.manoscritti.find(x => String(x.id) === String(idCorrente)) || newData));
        const applica = async (da, a) => {
            riportaScheda(da, a);
            await window.Store.commit();
        };
        const etichetta = (salvato || modulo).segnatura || (salvato || modulo).titolo || window.t('record_untitled', 'scheda senza titolo');
        window.gestoreAnnullamento.registraAzione(
            window.t('undo_edit_record', 'Modifica di "{var0}"').replace('{var0}', String(etichetta)),
            () => applica(dopo, primaDellaModifica),
            () => applica(primaDellaModifica, dopo)
        );
    }

    // ponytail: nel salvataggio automatico l'avviso salterebbe a ogni pausa di scrittura; si
    // perde finché la scheda resta nel tab. Da rivedere se serve: avvisare una volta per valore.
    if (!automatico) avvisaDuplicati(definizioni, dynamicData, documentoId, modulo.segnatura);
    window.avvisaCampiContesi(contesi);

    if (idCorrente && salvato) window.noteBaseForm = salvato.note || '';

    if (mVecchio && salvato) {
        window.moduloBaseForm = modulo;
        if (window.schedaBaseForm) {
            for (const k of Object.keys(newData)) window.schedaBaseForm[k] = structuredClone(salvato[k]);
        }
    }

    if (automatico && salvato) {
        const allegatiSalvati = JSON.parse(JSON.stringify(salvato.allegati || []));
        window.allegatiBaseForm = allegatiSalvati;
        (document.getElementById('form-allegati') as HTMLInputElement).value = JSON.stringify(allegatiSalvati);
        if (caricati) {
            window.pendingFilesToUpload = [];
            (document.getElementById('form-allegato') as HTMLInputElement).value = '';
            document.getElementById('form-allegati-new-preview')?.classList.add('hidden');
            if (window.renderPendingFiles) window.renderPendingFiles();
            if (window.renderAllegatiForm) window.renderAllegatiForm(allegatiSalvati);
        }
    }
    return { ok: true };
}


async function editItem(id) {
    if ((window.moduloInTrascrizione && window.moduloInTrascrizione()) || window.trascrizioneNonSalvata) {
        if (!(await window.lasciaTrascrizione())) return;
    }
    if (window.isFormDirty && !(document.getElementById('view-add') as HTMLElement).classList.contains('hidden-tab')) {
        window.mostraBottomConfirm(window.t('unsaved_prompt', 'Ci sono modifiche non salvate alla scheda. Sei sicuro di voler uscire perdendo le modifiche?'), () => {
            window.isFormDirty = false;
            editItem(id);
        });
        return;
    }
    switchTab('add');
    window.caricaSchedaNelForm(id);
    window.aggiornaDocumentoScheda();
    (document.getElementById('form-title') as HTMLInputElement).textContent = window.t("title_edit_record", "Edit Record");
    (document.getElementById('btn-cancel-edit') as HTMLInputElement).classList.remove('hidden');
}

window.caricaSchedaNelForm = function(id) {
    const m = appData.manoscritti.find(x => String(x.id) === String(id));
    if (!m) return;
    (document.getElementById('form-id') as HTMLInputElement).value = m.id;
    (document.getElementById('form-cartella') as HTMLInputElement).value = m.cartella || '';
    (document.getElementById('form-tipo-documento') as HTMLInputElement).value = m.tipoDocumento || 'manoscritto';

    const tipoScheda = (appData.tipiDocumento || []).find(t => t.id === m.tipoDocumento) || null;
    if (window.scriviCampiPropriForm) window.scriviCampiPropriForm(window.Model.campiPropriConValore(m, tipoScheda, 'note', window.CONFIG_CAMPI));
    if (window.scriviOrdineCampiForm) window.scriviOrdineCampiForm(window.Model.ordineCampi(m));
    if (window.riordinoCampiAttivo && window.chiudiRiordinoCampi) window.chiudiRiordinoCampi(true);
    if (window.azzeraMemoriaCompilazione) window.azzeraMemoriaCompilazione();
    if (window.caricaStiliForm) window.caricaStiliForm(m.stiliData);
    renderDynamicFields();
    
    (document.getElementById('form-segnatura') as HTMLInputElement).value = m.segnatura || '';
    window.aggiornaTitoloScheda();
    (document.getElementById('form-tags') as HTMLInputElement).value = m.tags || '';
    window.aggiornaChipTagForm();
    if (typeof window.caricaRelazioniForm === 'function') window.caricaRelazioniForm(m);
    if (typeof window.caricaRimandiEsterniForm === 'function') window.caricaRimandiEsterniForm(m);
    
    let allegatiList: any[] = [];
    if (m.allegati) {
        allegatiList = [...m.allegati];
    } else if (m.allegato) {
        allegatiList.push({ nome: m.allegato, tipo: m.allegatoTipo });
    }
    (document.getElementById('form-allegati') as HTMLInputElement).value = JSON.stringify(allegatiList);
    window.allegatiBaseForm = JSON.parse(JSON.stringify(allegatiList));
    window.noteBaseForm = m.note || '';
    if(window.renderAllegatiForm) window.renderAllegatiForm(allegatiList);

    const definizioni = window.campiDefinitiDelForm();
    window.popolaCampiDinamici(definizioni, m);
    window.schedaBaseForm = structuredClone(m);
    window.moduloBaseForm = { ...leggiModulo(definizioni, window.leggiCampiDinamici(definizioni)), campiPropri: window.Model.campiPropri(m) };
    window.isFormDirty = false;
};


function deleteItem(id) {
    (document.getElementById('delete-item-id') as HTMLInputElement).value = id;
    const segnatura = appData.manoscritti.find(x => x.id === id)?.segnatura;
    document.getElementById('delete-modal-titolo')!.textContent = segnatura
        ? window.t('delete_item_title', 'Eliminare {var0}?').replace('{var0}', segnatura)
        : window.t('delete_item_prompt', 'Eliminare questa scheda?');
    (document.getElementById('delete-modal') as HTMLInputElement).classList.remove('hidden-tab');
}

function chiudiDeleteModal() {
    (document.getElementById('delete-modal') as HTMLInputElement).classList.add('hidden-tab');
}

async function confermaEliminazione() {
    const id = (document.getElementById('delete-item-id') as HTMLInputElement).value;
    const manoscritto = appData.manoscritti.find(x => x.id === id);
    if (!manoscritto) {
        chiudiDeleteModal();
        return;
    }
    
    const recordSalvato = JSON.parse(JSON.stringify(manoscritto));

    if (typeof window.cestinaRecord === 'function') {
        await window.cestinaRecord([recordSalvato], window.origineCestino(1));
    }

    let rimandi = await window.Store.eliminaSchede([id]);
    chiudiDeleteModal();

    const ripristinaFn = async () => {
        window.Store.togliTombstone([recordSalvato.id]);
        window.Store.rimettiRimandi(rimandi);
        window.Store.rimettiSchede([recordSalvato]);
        await window.Store.commit();
    };
    
    const rifaiFn = async () => {
        const vivo = appData.manoscritti.find(x => String(x.id) === String(recordSalvato.id));
        if (!vivo) return;
        if (typeof window.cestinaRecord === 'function') await window.cestinaRecord([vivo], window.origineCestino(1));
        rimandi = await window.Store.eliminaSchede([recordSalvato.id]);
    };

    if (window.gestoreAnnullamento) {
        window.gestoreAnnullamento.registraAzione(window.t('undo_delete_record', "Eliminazione di \"{var0}\"").replace('{var0}', recordSalvato.segnatura || recordSalvato.titolo || window.t('senza_titolo', "Senza Titolo")), ripristinaFn, rifaiFn);
        mostraMessaggio(window.t("msg_record_deleted"), "success", () => window.gestoreAnnullamento.annullaUltimaAzione());
    } else {
        mostraMessaggio(window.t("msg_record_deleted"), "success");
    }
}


function cancelEdit() { switchTab('list'); }

