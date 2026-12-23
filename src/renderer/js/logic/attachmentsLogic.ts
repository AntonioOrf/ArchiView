let _taRecordCorrente: any = null;
let _taIndiceCorrente = 0;
let _taNomeCorrente = '';
let _taAvvisata = '';
let _taMostrata = { id: '', indice: 0, nome: '' };
let _taPaginaCorrente = 0;
let _taGenerazioneCarta = 0;

let _taFoto: any = null;
let _taCaricato = { testo: '', html: '' };

const _TA_PAUSA_TESTO = 3000;
const _TA_ATTESA_MASSIMA_TESTO = 30000;
let _taTimerTesto: any = null;
let _taSalvataggioTesto: any = null;
let _taPrimoNonSalvato = 0;
let _taBattute = 0;
let _taSessioneModificata = false;
let _taErroreSegnalato = false;

function _taSegnaSessione(modificata) {
    _taSessioneModificata = modificata;
    const pulsante = document.getElementById('btn-annulla-trasc') as HTMLButtonElement;
    if (pulsante) pulsante.disabled = !modificata;
}

function _taStatoTesto(testo) {
    window.statoSalvataggioTesto = testo;
    window.aggiornaStatoTesto?.();
}

function _taFotografaCarte(m) {
    _taFoto = m ? { id: String(m.id), trascrizione: m.trascrizione, scritte: [] } : null;
    _taSegnaSessione(false);
}

function _taRipristinaFoto() {
    if (!_taFoto) return false;
    const m = appData.manoscritti.find(x => String(x.id) === _taFoto.id);
    if (!m) return false;
    if (!_taFoto.scritte.length) return true;
    const allegati = Array.isArray(m.allegati) ? m.allegati : [];
    for (const s of _taFoto.scritte.slice().reverse()) {
        const indice = s.nome ? allegati.findIndex(a => a && a.nome === s.nome) : 0;
        if (indice < 0 || window.leggiTrascrizioneAllegato(m, indice, s.pagina) !== s.scritto) continue;
        window.scriviTrascrizioneAllegato(m, indice, s.prima, s.pagina);
        const o: any = allegati[indice] || m;
        if (s.assente && !o.trascrizione) {
            delete o.trascrizione;
            delete o.pagine;
        }
    }
    if (window.Model.trascrizioneDerivata(m)) window.ricomponiTrascrizioneFusa(m);
    else if (allegati.length) {
        if (_taFoto.trascrizione === undefined) delete m.trascrizione;
        else m.trascrizione = _taFoto.trascrizione;
    }
    return true;
}

function _taIndiceDi(m, nome, indice) {
    const allegati = (m && Array.isArray(m.allegati)) ? m.allegati : [];
    if (!nome || allegati[indice]?.nome === nome) return indice;
    return allegati.findIndex(a => a && a.nome === nome);
}

function _taIndiceEditor(m) {
    return _taIndiceDi(m, _taNomeCorrente, _taIndiceCorrente);
}

Object.defineProperty(window, 'currentAllegatoIndex', {
    configurable: true,
    get: () => {
        const m = appData.manoscritti.find(x => String(x.id) === _taMostrata.id);
        return m ? _taIndiceDi(m, _taMostrata.nome, _taMostrata.indice) : _taMostrata.indice;
    },
    set: (v) => {
        const id = (document.getElementById('trascrizione-id') as HTMLInputElement).value;
        const m = appData.manoscritti.find(x => String(x.id) === id);
        _taMostrata = { id, indice: v, nome: m?.allegati?.[v]?.nome || '' };
    }
});

function _taSalvaEditorInMemoria() {
    if (_taRecordCorrente === null) return true;
    const editor = document.getElementById('trascrizione-editor') as HTMLInputElement;
    if (!editor) return true;
    const m = appData.manoscritti.find(x => String(x.id) === String(_taRecordCorrente));
    if (!m) return true;
    const indice = _taIndiceEditor(m);
    if (indice < 0) return false;
    _taIndiceCorrente = indice;
    const carta = m.allegati?.[indice];
    const nome = carta?.nome || '';
    const pagina = _taPaginaCorrente;
    const assente = (carta || m).trascrizione === undefined;
    const prima = window.leggiTrascrizioneAllegato(m, indice, pagina);
    window.scriviTrascrizioneAllegato(m, indice, editor.innerHTML, pagina);
    if (_taFoto && _taFoto.id === String(m.id)) {
        const scritto = window.leggiTrascrizioneAllegato(m, indice, pagina);
        const k = _taFoto.scritte.findIndex(s => s.nome === nome && s.pagina === pagina);
        if (k >= 0 && _taFoto.scritte[k].scritto === prima) _taFoto.scritte[k].scritto = scritto;
        else {
            if (k >= 0) _taFoto.scritte.splice(k, 1);
            _taFoto.scritte.push({ nome, pagina, prima, scritto, assente });
        }
    }
    return true;
}

function _taAvvisaCartaSparita() {
    mostraMessaggio(window.t('trasc_sheet_gone', "La carta che stavi trascrivendo non è più nella scheda: il testo nell'editor non è stato salvato. Copialo se ti serve."), 'warning');
}

window.programmaSalvataggioTesto = function() {
    _taBattute++;
    _taSegnaSessione(true);
    const ora = Date.now();
    if (!_taPrimoNonSalvato) _taPrimoNonSalvato = ora;
    clearTimeout(_taTimerTesto);
    _taTimerTesto = setTimeout(() => window.salvaTestoTrascrizioneOra(), Math.max(0, Math.min(_TA_PAUSA_TESTO, _taPrimoNonSalvato + _TA_ATTESA_MASSIMA_TESTO - ora)));
};

window.trascrizioneModificata = () => _taSessioneModificata;

function _taErroreSalvataggio(err, sempre = false) {
    console.error('Salvataggio della trascrizione non riuscito:', err);
    window.trascrizioneNonSalvata = true;
    _taStatoTesto(window.t('trasc_text_not_saved', 'Non salvata: riprova'));
    if (sempre || !_taErroreSegnalato) mostraMessaggio(window.t('msg_errore_salvataggio', 'Errore nel salvataggio dei dati: ') + (err.message || err), 'error');
    _taErroreSegnalato = true;
    clearTimeout(_taTimerTesto);
    _taTimerTesto = setTimeout(() => window.salvaTestoTrascrizioneOra(), _TA_ATTESA_MASSIMA_TESTO);
}

function _taTestoSalvato() {
    _taErroreSegnalato = false;
    const ora = new Date().toLocaleTimeString(window.localeAttuale(), { hour: '2-digit', minute: '2-digit' });
    _taStatoTesto(window.t('trasc_record_saved', 'Salvata alle {var0}').replace('{var0}', ora));
}

async function _taScriviSuDisco(esplicito) {
    let fotoPrecedente: any = null;
    let modificataPrima = false;
    try {
        const username = (await window.apiSettings.get()).username || 'Anonimo';
        const m = appData.manoscritti.find(x => String(x.id) === String(_taRecordCorrente));
        if (!m || !_taSalvaEditorInMemoria()) {
            if (esplicito && !window.trascrizioneNonSalvata) window.riallineaCartaTrascrizione();
            else if (esplicito || _taAvvisata !== _taNomeCorrente) {
                _taAvvisaCartaSparita();
                _taAvvisata = _taNomeCorrente;
            }
            return false;
        }
        const editor = document.getElementById('trascrizione-editor') as HTMLElement;
        _taCaricato = { testo: window.leggiTrascrizioneAllegato(m, _taIndiceCorrente, _taPaginaCorrente), html: editor.innerHTML };
        m.trascrizione = window.componiTrascrizioneRecord(m);
        m.lastModified = Date.now();
        m.modificatoDa = username;
        if (esplicito) {
            fotoPrecedente = _taFoto;
            modificataPrima = _taSessioneModificata;
            _taFotografaCarte(m);
        }
        window.trascrizioneNonSalvata = false;
        _taPrimoNonSalvato = 0;
        _taStatoTesto(window.t('trasc_record_saving', 'Salvataggio…'));
        await salvaTutto();
        _taTestoSalvato();
        return true;
    } catch (err) {
        if (fotoPrecedente) {
            _taFoto = fotoPrecedente;
            _taSegnaSessione(modificataPrima);
        }
        _taErroreSalvataggio(err, esplicito);
        return false;
    }
}

window.salvaTestoTrascrizioneOra = async function(esplicito = false) {
    clearTimeout(_taTimerTesto);
    while (_taSalvataggioTesto) await _taSalvataggioTesto;
    if (_taRecordCorrente === null || (!esplicito && !window.trascrizioneNonSalvata)) {
        _taPrimoNonSalvato = 0;
        return true;
    }
    _taSalvataggioTesto = _taScriviSuDisco(esplicito);
    try { return await _taSalvataggioTesto; } finally { _taSalvataggioTesto = null; }
};

async function _taTestoAlSicuro() {
    while (window.trascrizioneNonSalvata) {
        if (!(await window.salvaTestoTrascrizioneOra())) return false;
    }
    return true;
}

window.salvaTestoPrimaDiUscire = async function() {
    return (await _taTestoAlSicuro()) || window.chiediUscitaTrascrizione();
};

window.annullaModificheTrascrizione = function() {
    window.mostraBottomConfirm(window.t('trasc_undo_confirm', "Annullare le modifiche di questa sessione? Il testo torna com'era all'apertura o all'ultimo Ctrl+S."), async () => {
        try {
            clearTimeout(_taTimerTesto);
            while (_taSalvataggioTesto) await _taSalvataggioTesto;
            const username = (await window.apiSettings.get()).username || 'Anonimo';
            _taSalvaEditorInMemoria();
            if (!_taRipristinaFoto()) return;
            const m = appData.manoscritti.find(x => String(x.id) === _taFoto.id)!;
            m.lastModified = Date.now();
            m.modificatoDa = username;
            window.trascrizioneNonSalvata = false;
            _taPrimoNonSalvato = 0;
            if (!window.ricaricaEditorTrascrizione(m)) window.riallineaCartaTrascrizione();
            _taFotografaCarte(m);
            document.getElementById('trascrizione-editor')?.focus();
            await salvaTutto();
            _taTestoSalvato();
        } catch (err) {
            _taErroreSalvataggio(err, true);
        }
    });
};

window.riallineaCartaTrascrizione = function() {
    if (_taRecordCorrente === null) return;
    const m = appData.manoscritti.find(x => String(x.id) === String(_taRecordCorrente));
    if (!m) return;
    window.migraTrascrizioneSuAllegati(m);
    const indice = _taIndiceEditor(m);
    if (indice >= 0) {
        _taIndiceCorrente = indice;
        _taNomeCorrente = m.allegati?.[indice]?.nome || '';
        const editor = document.getElementById('trascrizione-editor');
        if (editor?.getAttribute('contenteditable') !== 'false') {
            window.currentAllegatoIndex = indice;
            if (editor?.innerHTML === _taCaricato.html && window.leggiTrascrizioneAllegato(m, indice, _taPaginaCorrente) !== _taCaricato.testo) {
                _taCaricaEditor(m, indice, _taPaginaCorrente);
            }
        }
        _taAggiornaNavigazione(m, window.currentAllegatoIndex);
        _taAggiornaBarraCarte(m, window.currentAllegatoIndex);
        _taAggiornaEtichetta(m, indice);
    } else if (window.trascrizioneNonSalvata) {
        if (_taAvvisata !== _taNomeCorrente) _taAvvisaCartaSparita();
        _taAvvisata = _taNomeCorrente;
    } else {
        const prima = m.allegati?.[0];
        window.cambiaAllegatoTrascrizione(prima?.nome || '', prima?.tipo || '', 0);
    }
};

let _taFuocoPrimaDelBlocco = false;
function _taBloccaEditor(bloccato) {
    const editor = document.getElementById('trascrizione-editor') as HTMLInputElement;
    if (!editor) return;
    if (bloccato && editor.getAttribute('contenteditable') !== 'false') {
        _taFuocoPrimaDelBlocco = document.activeElement === editor;
    }
    editor.setAttribute('contenteditable', bloccato ? 'false' : 'true');
    if (bloccato) editor.setAttribute('aria-busy', 'true');
    else editor.removeAttribute('aria-busy');
}

function _taChiaveCarta(id) {
    return `ultimaCarta:${window.percorsoWorkspace}:${id}`;
}

function _taCartaRicordata(m) {
    try {
        const [nome, pagina] = JSON.parse(window.prefLocale(_taChiaveCarta(m.id)));
        const indice = m.allegati.findIndex(a => a && a.nome === nome);
        if (indice >= 0) return { indice, pagina };
    } catch {}
    return { indice: 0, pagina: 0 };
}

function _taCaricaEditor(m, indice, pagina = 0) {
    const editor = document.getElementById('trascrizione-editor') as HTMLInputElement;
    if (!editor || !m) return;
    const testo = window.leggiTrascrizioneAllegato(m, indice, pagina);
    const bloccato = editor.getAttribute('contenteditable') === 'false';
    const avevaFuoco = bloccato ? _taFuocoPrimaDelBlocco : document.activeElement === editor;
    editor.innerHTML = window.sanitizeHTML(testo || '<p><br></p>');
    _taCaricato = { testo, html: editor.innerHTML };
    _taRecordCorrente = m.id;
    _taIndiceCorrente = indice;
    _taNomeCorrente = m.allegati?.[indice]?.nome || '';
    _taAvvisata = '';
    _taPaginaCorrente = pagina;
    _taBloccaEditor(false);
    _taFuocoPrimaDelBlocco = false;
    if (avevaFuoco) editor.focus();
    if (_taNomeCorrente && (pagina > 0 || m.allegati[indice].tipo !== 'pdf')) {
        window.prefLocale(_taChiaveCarta(m.id), JSON.stringify([_taNomeCorrente, pagina]));
    }
    _taAggiornaEtichetta(m, indice);
    window.aggiornaStatoTesto?.();
}

function _taAggiornaEtichetta(m, indice) {
    const barra = document.getElementById('trascrizione-carta');
    if (!barra) return;
    const allegati = (m && Array.isArray(m.allegati)) ? m.allegati : [];
    const totPagine = _taPaginaCorrente > 0 ? window.PdfViewer.numeroPagine() : 0;
    if (allegati.length < 2 && totPagine < 2) {
        barra.classList.add('hidden-tab');
        return;
    }
    const a = allegati[indice];
    const nome = (a && (a.originalName || a.nome)) || String(indice + 1);
    let testo = allegati.length < 2 ? nome : window.t('trasc_current_sheet', 'Carta {var0} di {var1} — {var2}')
        .replace('{var0}', String(indice + 1))
        .replace('{var1}', String(allegati.length))
        .replace('{var2}', nome);
    if (totPagine > 1) {
        testo += ', ' + window.t('trasc_page_of', 'p. {var0} di {var1}')
            .replace('{var0}', String(_taPaginaCorrente))
            .replace('{var1}', String(totPagine));
    }
    barra.textContent = testo;
    barra.classList.remove('hidden-tab');
}

window.ricaricaEditorTrascrizione = function(m, indice) {
    if (!m || String(_taRecordCorrente) !== String(m.id)) return false;
    const scelto = typeof indice === 'number' ? indice : _taIndiceEditor(m);
    if (scelto < 0) return false;
    _taCaricaEditor(m, scelto, _taPaginaCorrente);
    return true;
};

window.salvaEditorTrascrizioneInMemoria = _taSalvaEditorInMemoria;
window.indiceCartaCorrente = function() {
    const m = appData.manoscritti.find(x => String(x.id) === String(_taRecordCorrente));
    return m ? _taIndiceEditor(m) : _taIndiceCorrente;
};

const _TA_CHIAVE_TAB = 'trascrizioneTab';
const _TA_PAUSA_SALVATAGGIO = 800;
let _taTimerScheda: any = null;
let _taSalvataggioScheda: any = null;
let _taSporco = false;
let _taSenzaProgramma = false;

Object.defineProperty(window, 'isFormDirty', {
    configurable: true,
    get: () => _taSporco,
    set: (v) => {
        _taSporco = !!v;
        if (_taSporco && !_taSenzaProgramma && window.moduloInTrascrizione()) _taProgrammaSalvataggio();
    }
});

window.moduloInTrascrizione = function() {
    const form = document.getElementById('manoscritto-form');
    return !!form && form.parentElement?.id === 'trasc-pannello-scheda';
};

function _taStatoScheda(testo, classe?) {
    const el = document.getElementById('trasc-scheda-stato');
    if (!el) return;
    el.textContent = testo;
    el.className = 'text-xs truncate' + (classe ? ' ' + classe : '');
}

function _taProgrammaSalvataggio() {
    clearTimeout(_taTimerScheda);
    _taStatoScheda('');
    _taTimerScheda = setTimeout(() => window.salvaSchedaTrascrizioneOra(), _TA_PAUSA_SALVATAGGIO);
}

window.salvaSchedaTrascrizioneOra = async function() {
    clearTimeout(_taTimerScheda);
    _taTimerScheda = null;
    while (_taSalvataggioScheda) await _taSalvataggioScheda;
    if (!window.isFormDirty || !window.moduloInTrascrizione()) return !window.isFormDirty;
    _taSalvataggioScheda = (async () => {
        const battute = _taBattute;
        window.isFormDirty = false;
        _taStatoScheda(window.t('trasc_record_saving', 'Salvataggio…'));
        try {
            const esito = await salvaSchedaDalForm(true);
            if (esito.ok) {
                const scheda = appData.manoscritti.find(x => String(x.id) === String(_taRecordCorrente));
                if (battute === _taBattute && (!scheda || _taIndiceEditor(scheda) >= 0)) window.trascrizioneNonSalvata = false;
                window.riallineaCartaTrascrizione();
                const ora = new Date().toLocaleTimeString(window.localeAttuale(), { hour: '2-digit', minute: '2-digit' });
                _taStatoScheda(window.t('trasc_record_saved', 'Salvata alle {var0}').replace('{var0}', ora), 'testo-successo');
                window.renderBarraCarte((document.getElementById('trascrizione-id') as HTMLInputElement).value);
                return true;
            }
            _taStatoScheda(esito.messaggio, 'testo-pericolo');
        } catch (err) {
            console.error('Salvataggio automatico della scheda non riuscito:', err);
            _taStatoScheda(window.t('trasc_record_save_error', 'Scheda non salvata: riprova.'), 'testo-pericolo');
        }
        _taSenzaProgramma = true;
        window.isFormDirty = true;
        _taSenzaProgramma = false;
        return false;
    })();
    try { return await _taSalvataggioScheda; } finally { _taSalvataggioScheda = null; }
};

function _taMostraPannello(scheda) {
    (document.getElementById('trasc-pannello-testo') as HTMLInputElement).classList.toggle('hidden-tab', scheda);
    (document.getElementById('trasc-pannello-scheda') as HTMLInputElement).classList.toggle('hidden-tab', !scheda);
    (document.getElementById('tab-trasc-testo') as HTMLInputElement).setAttribute('aria-selected', String(!scheda));
    (document.getElementById('tab-trasc-scheda') as HTMLInputElement).setAttribute('aria-selected', String(scheda));
    _taApplicaLarghezza();
}

function _taChiaveLarghezza() {
    return 'larghezzaTrascrizione:' + (window.moduloInTrascrizione() ? 'scheda' : 'testo');
}

window.ricordaLarghezzaTrascrizione = function(p) {
    window.prefLocale(_taChiaveLarghezza(), p);
};

function _taApplicaLarghezza() {
    const editorPanel = document.getElementById('trascrizione-editor-panel');
    if (!editorPanel || (document.getElementById('trascrizione-allegato-panel') as HTMLInputElement).classList.contains('hidden-tab')) return;
    const salvata = window.prefLocale(_taChiaveLarghezza());
    const p = window.proporzioneSeparatore(parseFloat(salvata) || 50, false);
    editorPanel.style.width = `${p}%`;
    document.getElementById('trascrizione-resizer')?.setAttribute('aria-valuenow', String(Math.round(100 - p)));
}

function _taRiponiModulo() {
    clearTimeout(_taTimerScheda);
    _taTimerScheda = null;
    const form = document.getElementById('manoscritto-form');
    if (form && window.moduloInTrascrizione()) {
        (document.getElementById('view-add') as HTMLInputElement).appendChild(form);
        resetForm();
    }
    _taStatoScheda('');
    _taMostraPannello(false);
}

window.riponiModuloSePulito = function() {
    if (window.isFormDirty || _taSalvataggioScheda) return false;
    _taRiponiModulo();
    return true;
};

window.lasciaSchedaTrascrizione = async function() {
    if (!window.moduloInTrascrizione()) return true;
    if (await window.salvaSchedaTrascrizioneOra()) {
        _taRiponiModulo();
        return true;
    }
    return new Promise((risolvi) => {
        window.mostraBottomConfirm(window.t('unsaved_prompt', 'Ci sono modifiche non salvate alla scheda. Sei sicuro di voler uscire perdendo le modifiche?'), () => {
            _taRiponiModulo();
            risolvi(true);
        }, null, () => risolvi(false));
    });
};

window.mostraSchedaTrascrizione = async function(tab) {
    const scheda = tab === 'scheda';
    if (!window.finestraSatellite) window.prefLocale(_TA_CHIAVE_TAB, scheda ? 'scheda' : 'testo');
    const staccata = !!(window.schedaStaccata && window.schedaStaccata());
    (document.getElementById('trasc-scheda-staccata') as HTMLInputElement).classList.toggle('hidden-tab', !staccata);
    if (staccata) {
        _taMostraPannello(scheda);
        if (scheda) window.apiFinestre.messaggio('mostra');
        return;
    }
    if (scheda && !window.finestraSatellite && window.prefLocale('finestraStaccata:scheda') === '1' && window.staccaScheda) {
        await window.staccaScheda();
        return;
    }
    if (scheda === window.moduloInTrascrizione()) {
        _taMostraPannello(scheda);
        return;
    }
    if (!scheda) {
        if (await window.lasciaSchedaTrascrizione()) (document.getElementById('tab-trasc-testo') as HTMLInputElement).focus();
        return;
    }
    _taSalvaEditorInMemoria();
    aggiornaSelectCartelle();
    aggiornaSelectTipiDocumento();
    if (typeof window.aggiornaSelettoriRelazione === 'function') window.aggiornaSelettoriRelazione();
    (document.getElementById('trasc-pannello-scheda') as HTMLInputElement).appendChild((document.getElementById('manoscritto-form') as HTMLInputElement));
    window.caricaSchedaNelForm((document.getElementById('trascrizione-id') as HTMLInputElement).value);
    _taMostraPannello(true);
    if (window.lucide) lucide.createIcons();
};

window.caricaSchedaStaccata = async function(id) {
    if (window.moduloInTrascrizione()) window.riponiModuloSePulito();
    (document.getElementById('trascrizione-id') as HTMLInputElement).value = id;
    await window.mostraSchedaTrascrizione('scheda');
};

window.alternaSchedaTrascrizione = function() {
    window.mostraSchedaTrascrizione(window.moduloInTrascrizione() ? 'testo' : 'scheda');
};

window.chiediUscitaTrascrizione = function() {
    window.rispostaUscita?.(false);
    return new Promise((risolvi) => {
        window.rispostaUscita = risolvi;
        (document.getElementById('unsaved-modal') as HTMLInputElement).classList.remove('hidden-tab');
    });
};

window.lasciaTrascrizione = async function() {
    if (!(await window.lasciaSchedaTrascrizione())) return false;
    return window.salvaTestoPrimaDiUscire();
};

async function apriTrascrizione(id) {
    if (!appData.manoscritti.some(x => String(x.id) === String(id))) return false;
    if (!(await window.lasciaTrascrizione())) return false;
    const m = appData.manoscritti.find(x => String(x.id) === String(id));
    if (!m) return false;

    (document.getElementById('trascrizione-id') as HTMLInputElement).value = m.id;
    window.currentAllegatoIndex = 0;
    (document.getElementById('trascrizione-subtitle') as HTMLInputElement).textContent = `${m.segnatura} ${m.titolo ? '- ' + m.titolo : ''}`;

    window.migraTrascrizioneSuAllegati(m);
    _taFotografaCarte(m);
    _taStatoTesto('');

    const ripresa = _taCartaRicordata(m);
    window.currentAllegatoIndex = ripresa.indice;
    _taGenerazioneCarta++;
    _taRecordCorrente = m.id;
    _taIndiceCorrente = ripresa.indice;
    _taPaginaCorrente = 0;
    _taCaricaEditor(m, ripresa.indice);
    window.trascrizioneNonSalvata = false;
    _taPrimoNonSalvato = 0;
    
    const panelAllegato = document.getElementById('trascrizione-allegato-panel') as HTMLInputElement;
    const editorPanel = document.getElementById('trascrizione-editor-panel');
    const btnOcr = document.getElementById('btn-ocr-trasc');
    const btnConfronta = document.getElementById('btn-confronta-carte');
    
    const imgPreview = document.getElementById('trasc-img-preview') as HTMLImageElement;
    const noAllegato = document.getElementById('trasc-no-allegato') as HTMLInputElement;

    window.nascondiAnteprimaImmagine();
    _taNascondiBarraPdf();
    noAllegato.classList.add('hidden');
    imgPreview.src = '';

    (document.getElementById('trasc-carte-bar') as HTMLInputElement).classList.add('hidden-tab');
    
    const allegatiM = normalizzaAllegati(m);
    
    if (allegatiM.length > 0 && window.apiBrowser) {
        panelAllegato.classList.remove('hidden-tab');
        window.impostaVistaTrascrizione('affiancate');
        _taApplicaLarghezza();
        if (btnOcr) btnOcr.classList.remove('hidden-tab');
        if (btnConfronta) btnConfronta.classList.remove('hidden-tab');

        window.renderBarraCarte(m.id);
        
        const carta = m.allegati?.[ripresa.indice];
        if (window.cambiaAllegatoTrascrizione && carta) {
            window.cambiaAllegatoTrascrizione(carta.nome, carta.tipo, ripresa.indice, ripresa.pagina);
        }
    } else {
        panelAllegato.classList.add('hidden-tab');
        if (editorPanel) editorPanel.style.width = '100%';
        window.impostaVistaTrascrizione('senza-fonte');
        if (btnOcr) btnOcr.classList.add('hidden-tab');
        if (btnConfronta) btnConfronta.classList.add('hidden-tab');
    }

    switchTab('trascrizione');
    if (window.schedaStaccata && window.schedaStaccata()) window.apiFinestre.messaggio('carica', window.datiFinestraStaccata(m.id));
    if (window.prefLocale(_TA_CHIAVE_TAB) === 'scheda') await window.mostraSchedaTrascrizione('scheda');
    else _taMostraPannello(false);
    if (window.lucide) lucide.createIcons();
    return true;
}

window.apriTrascrizioneSuCarta = async function(id, carta, pagina, parola, salto = 0) {
    if (!(await apriTrascrizione(id))) return false;
    const m = appData.manoscritti.find(x => String(x.id) === String(id));
    const a = m && m.allegati ? m.allegati[carta] : null;
    if (a) await window.cambiaAllegatoTrascrizione(a.nome, a.tipo, carta, pagina);
    const editor = document.getElementById('trascrizione-editor') as HTMLInputElement;
    if (!editor || !parola) return true;
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    const nodi: any[] = [];
    let testo = '';
    while (walker.nextNode()) {
        if (walker.currentNode.parentElement?.closest('.ocr-pagina')) continue;
        nodi.push({ nodo: walker.currentNode, da: testo.length });
        testo += (walker.currentNode as Text).data;
    }
    let i = testo.indexOf(parola);
    if (i === -1) return true;
    for (let n = 0, k = i; n < salto && k !== -1; n++) {
        k = testo.indexOf(parola, k + 1);
        if (n === salto - 1 && k !== -1) i = k;
    }
    const punto = (k) => {
        const n = nodi.filter(x => x.da <= k).pop();
        return [n.nodo, k - n.da];
    };
    const range = document.createRange();
    range.setStart(...(punto(i) as [Node, number]));
    range.setEnd(...(punto(i + parola.length) as [Node, number]));
    editor.focus();
    const sel = window.getSelection();
    if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
    }
    (range.startContainer.parentElement || editor).scrollIntoView({ block: 'center', behavior: window.comportamentoScroll() });
    return true;
};

function _taAggiornaBarraCarte(m, index) {
    const barra = document.getElementById('trasc-carte-bar');
    if (!barra) return;
    const allegati = (m && Array.isArray(m.allegati)) ? m.allegati : [];
    if (allegati.length === 0) {
        barra.classList.add('hidden-tab');
        _taAggiornaNotaCarta(null);
        return;
    }
    for (const id of ['btn-carta-prec', 'trasc-carta-numero', 'trasc-carte-totale', 'btn-carta-succ']) {
        document.getElementById(id)?.classList.toggle('hidden-tab', allegati.length === 1);
    }
    const i = Math.min(Math.max(0, index || 0), allegati.length - 1);
    const a = allegati[i];
    const campo = document.getElementById('trasc-carta-numero') as HTMLInputElement;
    campo.value = String(i + 1);
    campo.max = String(allegati.length);
    (document.getElementById('trasc-carte-totale') as HTMLInputElement).textContent = '/ ' + allegati.length;
    (document.getElementById('btn-carta-prec') as HTMLButtonElement).disabled = i === 0;
    (document.getElementById('btn-carta-succ') as HTMLButtonElement).disabled = i === allegati.length - 1;
    const nome = document.getElementById('trasc-carta-nome') as HTMLInputElement;
    nome.textContent = a.originalName || (a.tipo === 'pdf' ? 'PDF ' : window.t('attachment_image', 'Immagine') + ' ') + (i + 1);
    nome.title = nome.textContent;
    const stato = document.getElementById('trasc-carta-stato') as HTMLSelectElement;
    stato.replaceChildren(...[''].concat(window.STATI_CARTA).map(s => new Option(s ? window.t('stato_carta_' + s, s) : window.t('sheet_status_none', 'Nessuno stato'), s)));
    stato.value = a.stato || '';
    _taAggiornaNotaCarta(a);
    barra.classList.remove('hidden-tab');
}

let _taNotaNascosta = '';

function _taElementiNota() {
    const box = document.getElementById('trasc-carta-nota-box');
    const testo = document.getElementById('trasc-carta-nota-testo');
    const campo = document.getElementById('trasc-carta-nota') as HTMLTextAreaElement | null;
    if (!box || !testo || !campo) return null;
    if (!campo.dataset.agganciato) {
        campo.dataset.agganciato = '1';
        campo.addEventListener('blur', () => { if (campo.value.trim() === (box.dataset.testo || '')) _taChiudiModificaNota(); });
        campo.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            campo.value = box.dataset.testo || '';
            _taChiudiModificaNota();
        });
    }
    return { box, testo, campo };
}

function _taChiudiModificaNota() {
    const el = _taElementiNota();
    if (!el) return;
    el.campo.classList.add('hidden-tab');
    el.testo.classList.toggle('hidden-tab', !el.box.dataset.testo);
    el.box.classList.toggle('hidden-tab', !el.box.dataset.testo || _taNotaNascosta === el.box.dataset.nome);
}

function _taAggiornaNotaCarta(a) {
    const el = _taElementiNota();
    if (!el) return;
    const nome = a ? String(a.nome) : '';
    const inModifica = !el.campo.classList.contains('hidden-tab');
    if (inModifica && el.box.dataset.nome && el.box.dataset.nome !== nome && el.campo.value.trim() !== (el.box.dataset.testo || '')) {
        window.impostaNotaCarta(el.campo.value);
    }
    if (el.box.dataset.nome !== nome) _taNotaNascosta = '';
    const nota = a && typeof a.nota === 'string' ? a.nota : '';
    el.box.dataset.nome = nome;
    el.box.dataset.testo = nota;
    el.testo.textContent = nota;
    el.campo.value = nota;
    _taChiudiModificaNota();
    const btn = document.getElementById('btn-nota-carta');
    if (btn) {
        btn.setAttribute('aria-pressed', nota ? 'true' : 'false');
        btn.classList.toggle('carta-nota-attiva', !!nota);
    }
}

window.renderBarraCarte = function(id) {
    const m = appData.manoscritti.find(x => x.id === id);
    if (m) _taAggiornaBarraCarte(m, window.currentAllegatoIndex || 0);
};

function _taVaiACarta(n) {
    const id = (document.getElementById('trascrizione-id') as HTMLInputElement).value;
    const m = appData.manoscritti.find(x => x.id === id);
    const allegati = (m && m.allegati) || [];
    const i = Math.floor(Number(n)) - 1;
    if (!Number.isFinite(i) || i < 0 || i >= allegati.length) {
        _taAggiornaBarraCarte(m, window.currentAllegatoIndex || 0);
        return;
    }
    if (i === (window.currentAllegatoIndex || 0)) return;
    window.cambiaAllegatoTrascrizione(allegati[i].nome, allegati[i].tipo, i);
}

window.cambiaCartaRelativa = function(dir) { _taVaiACarta((window.currentAllegatoIndex || 0) + 1 + dir); };

window.vaiACartaDaCampo = function() {
    _taVaiACarta((document.getElementById('trasc-carta-numero') as HTMLInputElement).value);
};

window.rinominaCartaCorrente = function() {
    const id = (document.getElementById('trascrizione-id') as HTMLInputElement).value;
    const m = appData.manoscritti.find(x => x.id === id);
    const i = window.currentAllegatoIndex || 0;
    const al = m && m.allegati ? m.allegati[i] : null;
    if (!m || !al) return;
    const nomeCarta = al.nome;
    window.apriRenameModal(al.originalName || '', async (nuovoNome) => {
        const viva = appData.manoscritti.find(x => x.id === id);
        const indice = (viva?.allegati || []).findIndex(a => a && a.nome === nomeCarta);
        if (!viva || indice < 0) return;
        viva.allegati![indice].originalName = nuovoNome;
        viva.lastModified = Date.now();
        await salvaTutto();
        if (typeof renderMain === 'function') renderMain();
        _taAggiornaBarraCarte(viva, indice);
        _taAggiornaEtichetta(viva, indice);
    });
};

window.modificaNotaCarta = function() {
    const el = _taElementiNota();
    if (!el) return;
    el.campo.value = el.box.dataset.testo || '';
    el.testo.classList.add('hidden-tab');
    el.campo.classList.remove('hidden-tab');
    el.box.classList.remove('hidden-tab');
    el.campo.focus();
};

window.nascondiNotaCarta = function() {
    const el = _taElementiNota();
    if (!el) return;
    _taNotaNascosta = el.box.dataset.nome || '';
    el.campo.value = el.box.dataset.testo || '';
    _taChiudiModificaNota();
};

window.mostraNotaCarta = function() {
    const el = _taElementiNota();
    if (!el) return;
    if (!el.box.dataset.testo) { window.modificaNotaCarta(); return; }
    const visibile = !el.box.classList.contains('hidden-tab');
    _taNotaNascosta = visibile ? el.box.dataset.nome || '' : '';
    _taChiudiModificaNota();
};

window.impostaNotaCarta = async function(valore) {
    const el = _taElementiNota();
    const nome = el ? el.box.dataset.nome : '';
    const id = (document.getElementById('trascrizione-id') as HTMLInputElement).value;
    const m = appData.manoscritti.find(x => x.id === id);
    const al = m && Array.isArray(m.allegati) ? m.allegati.find(x => x && x.nome === nome) : null;
    if (!m || !al) return;
    const nota = String(valore || '').trim();
    if (nota === (al.nota || '')) return;
    if (nota) al.nota = nota;
    else delete al.nota;
    m.lastModified = Date.now();
    if (el && el.box.dataset.nome === nome) _taAggiornaNotaCarta(al);
    try {
        await salvaTutto();
    } catch (e) {
        console.error('Nota della carta non salvata:', e);
        mostraMessaggio(window.t('msg_errore_salvataggio', 'Errore nel salvataggio dei dati: ') + (e.message || e), 'error');
    }
    if (typeof renderMain === 'function') renderMain();
};

window.impostaStatoCarta = async function(valore) {
    const id = (document.getElementById('trascrizione-id') as HTMLInputElement).value;
    const m = appData.manoscritti.find(x => x.id === id);
    const al = m && m.allegati ? m.allegati[window.currentAllegatoIndex || 0] : null;
    if (!m || !al) return;
    if (window.STATI_CARTA.includes(valore)) al.stato = valore;
    else delete al.stato;
    m.lastModified = Date.now();
    try {
        await salvaTutto();
    } catch (e) {
        console.error('Stato della carta non salvato:', e);
        mostraMessaggio(window.t('msg_errore_salvataggio', 'Errore nel salvataggio dei dati: ') + (e.message || e), 'error');
    }
    if (typeof renderMain === 'function') renderMain();
};

function _taAggiornaNavigazione(m, index) {
    const btnPrev = document.getElementById('btn-prev-allegato');
    const btnNext = document.getElementById('btn-next-allegato');
    if (!btnPrev || !btnNext || !m) return;
    const n = (m.allegati || []).length;
    const totPagine = _taPaginaCorrente > 0 ? window.PdfViewer.numeroPagine() : 0;
    if (n > 1 || totPagine > 1) {
        btnPrev.classList.remove('hidden');
        btnNext.classList.remove('hidden');
        btnPrev.style.display = (index > 0 || _taPaginaCorrente > 1) ? 'block' : 'none';
        btnNext.style.display = (index < n - 1 || (totPagine > 0 && _taPaginaCorrente < totPagine)) ? 'block' : 'none';
    } else {
        btnPrev.classList.add('hidden');
        btnNext.classList.add('hidden');
    }
}

window.cambiaAllegatoTrascrizione = async function(nome, tipo, index, pagina?) {
    if (!_taSalvaEditorInMemoria() && window.trascrizioneNonSalvata) {
        window.mostraBottomConfirm(window.t('trasc_sheet_gone_confirm', "La carta che stavi trascrivendo non è più nella scheda e il testo nell'editor non è stato salvato. Passando a un'altra carta va perso: per tenerlo, annulla e copialo. Passare comunque?"), () => {
            _taRecordCorrente = null;
            window.cambiaAllegatoTrascrizione(nome, tipo, index, pagina);
        });
        return;
    }
    if (window.trascrizioneNonSalvata) window.salvaTestoTrascrizioneOra();
    const generazione = ++_taGenerazioneCarta;
    const superata = () => generazione !== _taGenerazioneCarta;

    window.currentAllegatoIndex = index;
    const id = (document.getElementById('trascrizione-id') as HTMLInputElement).value;
    let m = appData.manoscritti.find(x => x.id === id);
    const nomeCarta = m?.allegati?.[index]?.nome;
    const cartaSparita = () => {
        const viva = appData.manoscritti.find(x => x.id === id);
        if (!viva) return false;
        const i = nomeCarta ? (viva.allegati || []).findIndex(a => a && a.nome === nomeCarta) : index;
        if (i < 0) return true;
        m = viva;
        index = i;
        return false;
    };
    const vaiAllaPrima = () => {
        const prima = appData.manoscritti.find(x => x.id === id)?.allegati?.[0];
        return window.cambiaAllegatoTrascrizione(prima?.nome || '', prima?.tipo || '', 0);
    };
    const isPdf = tipo === 'pdf';
    if (m) {
        if (isPdf) _taBloccaEditor(true);
        else _taCaricaEditor(m, index);
        _taAggiornaNavigazione(m, index);

        _taAggiornaBarraCarte(m, index);
    }

    const imgPreview = document.getElementById('trasc-img-preview') as HTMLImageElement;
    const noAllegato = document.getElementById('trasc-no-allegato') as HTMLInputElement;

    window.nascondiAnteprimaImmagine();
    _taNascondiBarraPdf();
    noAllegato.classList.add('hidden');
    imgPreview.src = '';

    const agganciaSenzaPagine = () => { if (m && isPdf) _taCaricaEditor(m, index, 0); };

    if (!nome) {
        agganciaSenzaPagine();
        noAllegato.classList.remove('hidden');
        return;
    }

    let expectedHash: any = null;
    if (m && m.allegati && m.allegati[index]) {
        expectedHash = m.allegati[index].hash;
    }

    if (expectedHash && window.apiBrowser && window.apiBrowser.verificaHashAllegato) {
        const result = await window.apiBrowser.verificaHashAllegato(nome, expectedHash);
        if (superata()) return;
        if (cartaSparita()) return vaiAllaPrima();
        if (result.status === 'missing' || result.status === 'corrupted') agganciaSenzaPagine();
        if (result.status === 'missing') {
            const hubBtn = window.hubConfig ? `
                <button id="btn-scarica-allegato-hub" class="btn btn-primary mt-4 text-xs">
                    <i data-lucide="cloud-download" class="w-3.5 h-3.5"></i>
                    ${window.t("attachment_download_hub_btn", "Scarica dall'Hub")}
                </button>` : '';
            noAllegato.innerHTML = window.sanitizeHTML(`
                <div class="text-stone-400 mb-3"><i data-lucide="file-warning" class="w-12 h-12 mx-auto text-amber-500"></i></div>
                <h3 class="text-lg font-medium text-stone-300">${window.t("attachment_not_local_title", "Attachment not found locally")}</h3>
                <p class="text-sm text-stone-400 mt-2 max-w-md mx-auto">
                    ${window.t("attachment_not_local_desc1", "This archive is shared. The attachment file is not yet present on your PC.")}
                    <br>${window.t("attachment_not_local_desc2", "Use Cloud Explorer to sync attachments.")}
                </p>
                <div class="mt-4 p-3 bg-stone-900 border border-stone-800 rounded-sm text-xs font-mono text-stone-300 select-all break-all max-w-md mx-auto">
                    ${window.t("attachment_file_label", "File to insert:")} ${escapeHTML(String(nome || ''))}
                </div>
                <p class="text-xs text-stone-500 mt-3">
                    ${window.t("attachment_copy_hint", "Copy the file to your attachments folder:")}<br>
                    <span class="font-mono text-[11px] break-all select-all text-amber-600">${escapeHTML(String(result.path || ''))}</span>
                </p>
                ${hubBtn}
            `);
            noAllegato.classList.remove('hidden');
            if (window.lucide) lucide.createIcons();

            const btnHub = document.getElementById('btn-scarica-allegato-hub') as HTMLButtonElement;
            if (btnHub) {
                btnHub.onclick = async () => {
                    btnHub.disabled = true;
                    btnHub.innerHTML = `<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> ${window.t("attachment_downloading", "Download in corso…")}`;
                    if (window.lucide) lucide.createIcons({ nodes: [btnHub] });
                    try {
                        const r = await window.sincronizzaAllegatiHub(false);
                        if (!r) {
                            const check = await window.apiBrowser.verificaHashAllegato(nome, expectedHash);
                            if (check.status === 'missing') {
                                mostraMessaggio(window.t("msg_hub_attachment_not_uploaded",
                                    "Impossibile scaricare: la sincronizzazione allegati Hub non è attiva per questo archivio."), "warning");
                            }
                        }
                    } catch (e) {
                        console.error("Errore download allegato Hub:", e);
                        mostraMessaggio(e.message || "Errore durante il download dall'Hub.", "error");
                    } finally {
                        window.cambiaAllegatoTrascrizione(nome, tipo, index);
                    }
                };
            }
            return;
        } else if (result.status === 'corrupted') {
            mostraMessaggio(window.t("msg_attenzione_l_allegato_pot", "Attenzione: l'allegato potrebbe essere corrotto o modificato (Hash non corrispondente)."), "error");
            noAllegato.innerHTML = window.sanitizeHTML(`<div class="text-stone-400 mb-2"><i data-lucide="shield-alert" class="w-12 h-12 mx-auto text-red-500"></i></div><h3 class="text-lg font-medium text-stone-300">${window.t("attachment_unsafe_title", "Unsafe file")}</h3><p class="text-sm text-stone-500 mt-1">${window.t("attachment_unsafe_desc", "The file hash does not match the one saved in the cloud.")}</p>`);
            noAllegato.classList.remove('hidden');
            if (window.lucide) lucide.createIcons();
            return;
        } else {
            noAllegato.innerHTML = window.sanitizeHTML('<div class="text-stone-400 mb-2"><i data-lucide="image-off" class="w-12 h-12 mx-auto"></i></div><h3 class="text-lg font-medium text-stone-300" data-i18n="no_attachment">Nessun allegato disponibile per questa scheda.</h3>');
        }
    }

    const allegato: Partial<AVAllegato> = (m && m.allegati && m.allegati[index]) || { nome, tipo };

    if (isPdf) {
        const r = await window.PdfViewer.apri(nome);
        if (superata()) return;
        if (cartaSparita()) return vaiAllaPrima();
        if (!r.ok || !m) {
            agganciaSenzaPagine();
            _taMostraErrorePdf();
            return;
        }
        const n = pagina === -1 ? r.pagine : Math.min(Math.max(1, Number(pagina) || 1), r.pagine);
        _taCaricaEditor(m, index, n);
        _taAggiornaNavigazione(m, index);
        await _taMostraPaginaPdf(m, index, n);
    } else {
        const altName = allegato.originalName || window.t('attachment_image', 'Immagine');
        imgPreview.alt = altName;
        window.mostraAnteprimaImmagine();
        const viewer = (document.getElementById('trasc-img-viewport') as any)?._imageViewer;
        if (viewer && m) viewer.impostaRegioni(window.Model.annotazioni(allegato), (lista) => _taSalvaRegioni(id, allegato.nome, lista));

        imgPreview.onerror = () => {
            imgPreview.onerror = null;
            if (!allegato.remoto) return;
            window.nascondiAnteprimaImmagine();
            noAllegato.innerHTML = window.sanitizeHTML(
                '<div class="text-stone-400 mb-2"><i data-lucide="cloud-off" class="w-12 h-12 mx-auto text-amber-500"></i></div>' +
                `<h3 class="text-lg font-medium text-stone-300">${escapeHTML(window.t('iiif_img_failed_title', 'Carta non raggiungibile'))}</h3>` +
                `<p class="text-sm text-stone-500 mt-1 max-w-md mx-auto">${escapeHTML(window.t('iiif_img_failed_desc', 'Il server della biblioteca non ha restituito questa carta. Riprova, oppure scaricala nell\'archivio per averla anche senza rete.'))}</p>`
            );
            noAllegato.classList.remove('hidden');
            if (window.lucide) lucide.createIcons({ nodes: [noAllegato] });
        };

        imgPreview.src = window.srcAllegato(allegato, { cacheBuster: true, lato: 2000 });
    }

    window.aggiornaBarraIiif(m, index);
};

function _taNascondiBarraPdf() {
    const barra = document.getElementById('trasc-pdf-bar');
    if (barra) barra.classList.add('hidden-tab');
    _taChiudiRisultatiPdf();
}

function _taMostraErrorePdf() {
    const noAllegato = document.getElementById('trasc-no-allegato') as HTMLInputElement;
    if (!noAllegato) return;
    window.nascondiAnteprimaImmagine();
    _taNascondiBarraPdf();
    noAllegato.innerHTML = window.sanitizeHTML(
        '<div class="text-stone-400 mb-2"><i data-lucide="file-x" class="w-12 h-12 mx-auto text-amber-500"></i></div>' +
        `<h3 class="text-lg font-medium text-stone-300">${escapeHTML(window.t('pdf_open_failed_title', 'PDF non leggibile'))}</h3>` +
        `<p class="text-sm text-stone-500 mt-1 max-w-md mx-auto">${escapeHTML(window.t('pdf_open_failed_desc', 'Il file non si apre: potrebbe essere danneggiato o protetto da password. La trascrizione resta modificabile.'))}</p>`
    );
    noAllegato.classList.remove('hidden');
    if (window.lucide) lucide.createIcons({ nodes: [noAllegato] });
}

async function _taMostraPaginaPdf(m, index, n) {
    const barra = document.getElementById('trasc-pdf-bar');
    const campo = document.getElementById('trasc-pdf-pagina') as HTMLInputElement;
    const totale = window.PdfViewer.numeroPagine();
    if (barra) barra.classList.remove('hidden-tab');
    if (campo) {
        campo.value = String(n);
        campo.max = String(totale);
    }
    const etTotale = document.getElementById('trasc-pdf-totale');
    if (etTotale) etTotale.textContent = '/ ' + totale;
    const prec = document.getElementById('btn-pdf-pagina-prec') as HTMLButtonElement;
    const succ = document.getElementById('btn-pdf-pagina-succ') as HTMLButtonElement;
    if (prec) prec.disabled = n <= 1;
    if (succ) succ.disabled = n >= totale;

    const img = document.getElementById('trasc-img-preview') as HTMLImageElement;
    const viewport = document.getElementById('trasc-img-viewport');
    const a = m && m.allegati ? m.allegati[index] : null;
    img.onerror = null;
    img.alt = ((a && (a.originalName || a.nome)) || 'PDF') + ', ' +
        window.t('trasc_page_of', 'p. {var0} di {var1}').replace('{var0}', String(n)).replace('{var1}', String(totale));
    window.mostraAnteprimaImmagine();
    try {
        const mostrata = await window.PdfViewer.mostraPagina(n, img, viewport);
        if (mostrata && window.pdfZoomIniziale === 'larghezza' && (viewport as any)._imageViewer) {
            await img.decode().catch(() => {});
            (viewport as any)._imageViewer.adatta('larghezza');
        }
    } catch (e) {
        console.error('[PDF] Resa della pagina fallita:', e);
        _taMostraErrorePdf();
    }
}

window.cambiaPaginaPdf = async function(pagina) {
    const id = (document.getElementById('trascrizione-id') as HTMLInputElement).value;
    const m = appData.manoscritti.find(x => x.id === id);
    const index = _taIndiceEditor(m);
    const a = m && m.allegati ? m.allegati[index] : null;
    const totale = window.PdfViewer.numeroPagine();
    if (!a || a.tipo !== 'pdf' || !totale || _taPaginaCorrente < 1) return;
    const n = Math.min(Math.max(1, Math.floor(Number(pagina)) || 1), totale);
    if (n === _taPaginaCorrente) return;
    _taGenerazioneCarta++;
    _taSalvaEditorInMemoria();
    if (window.trascrizioneNonSalvata) window.salvaTestoTrascrizioneOra();
    _taCaricaEditor(m, index, n);
    _taAggiornaNavigazione(m, index);
    await _taMostraPaginaPdf(m, index, n);
};

window.cambiaPaginaPdfRelativa = function(dir) {
    if (_taPaginaCorrente > 0) window.cambiaPaginaPdf(_taPaginaCorrente + dir);
};

window.vaiAPaginaPdfDaCampo = function() {
    const campo = document.getElementById('trasc-pdf-pagina') as HTMLInputElement;
    if (!campo) return;
    const n = Number(campo.value);
    if (!Number.isFinite(n) || n < 1) { campo.value = String(_taPaginaCorrente || 1); return; }
    window.cambiaPaginaPdf(n);
};

let _taTimerRicercaPdf: any = null;

function _taChiudiRisultatiPdf() {
    const lista = document.getElementById('trasc-pdf-risultati');
    if (lista) { lista.classList.add('hidden-tab'); lista.innerHTML = ''; }
    const campo = document.getElementById('trasc-pdf-cerca');
    if (campo) campo.setAttribute('aria-expanded', 'false');
}

function _taStatoPdf(testo) {
    const stato = document.getElementById('trasc-pdf-stato');
    if (stato) stato.textContent = testo || '';
}

function _taCercaNelleTrascrizioni(m, index, q) {
    const a = m && m.allegati ? m.allegati[index] : null;
    if (!a) return [];
    window.migraTrascrizionePdfSuPagine(a);
    const pagine = Array.isArray(a.pagine) ? a.pagine : [];
    const out: any[] = [];
    const contenitore = document.createElement('template');
    for (let k = 0; k < pagine.length; k++) {
        if (!window.trascrizioneHaTesto(pagine[k])) continue;
        contenitore.innerHTML = window.sanitizeHTML(pagine[k]);
        const testo = contenitore.content.textContent || '';
        const i = window.normalizzaTesto(testo).indexOf(q);
        if (i !== -1) out.push({ pagina: k + 1, estratto: window.estrattoAttorno(testo, window.posizioneOriginale(testo, i), window.posizioneOriginale(testo, i + q.length) - window.posizioneOriginale(testo, i)) });
    }
    return out;
}

async function _taEseguiRicercaPdf(query) {
    const id = (document.getElementById('trascrizione-id') as HTMLInputElement).value;
    const m = appData.manoscritti.find(x => x.id === id);
    const lista = document.getElementById('trasc-pdf-risultati');
    const campo = document.getElementById('trasc-pdf-cerca');
    const q = window.normalizzaTesto(query).trim();
    if (!m || !lista || !q || _taPaginaCorrente < 1) { _taChiudiRisultatiPdf(); _taStatoPdf(''); return; }

    _taSalvaEditorInMemoria();
    const index = _taIndiceEditor(m);
    const daTrascrizione = _taCercaNelleTrascrizioni(m, index, q);

    const risultatiPdf = await window.PdfViewer.cerca(query, (n, tot) => {
        _taStatoPdf(window.t('pdf_searching', 'Ricerca… {var0}/{var1}').replace('{var0}', String(n)).replace('{var1}', String(tot)));
    });
    if (risultatiPdf === null) return;

    const voci = [
        ...daTrascrizione.map(r => ({ ...r, fonte: 'trascrizione' })),
        ...risultatiPdf.map(r => ({ ...r, fonte: 'pdf' }))
    ].sort((x, y) => x.pagina - y.pagina || (x.fonte === 'trascrizione' ? -1 : 1));

    lista.innerHTML = '';
    const pagineTrovate = new Set(voci.map(v => v.pagina)).size;
    _taStatoPdf(pagineTrovate
        ? window.t('pdf_results', 'Trovato in {var0} pagine').replace('{var0}', String(pagineTrovate))
        : window.t('pdf_no_results', 'Nessun risultato'));
    if (!voci.length) { _taChiudiRisultatiPdf(); return; }

    const fonti = {
        trascrizione: window.t('pdf_source_transcription', 'Trascrizione'),
        pdf: window.t('pdf_source_pdf', 'Testo del PDF')
    };
    for (const v of voci) {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'w-full text-left px-2 py-1.5 border-b border-stone-100 text-xs';
        const testa = document.createElement('span');
        testa.className = 'font-semibold';
        testa.textContent = 'p. ' + v.pagina;
        const fonte = document.createElement('span');
        fonte.className = 'ml-2 text-stone-500';
        fonte.textContent = fonti[v.fonte];
        const estratto = document.createElement('span');
        estratto.className = 'block text-stone-600 truncate';
        estratto.textContent = v.estratto;
        btn.append(testa, fonte, estratto);
        btn.addEventListener('mousedown', (e) => e.preventDefault());
        btn.addEventListener('click', () => {
            _taChiudiRisultatiPdf();
            window.cambiaPaginaPdf(v.pagina);
        });
        li.appendChild(btn);
        lista.appendChild(li);
    }
    lista.classList.remove('hidden-tab');
    if (campo) campo.setAttribute('aria-expanded', 'true');
}

function _taAgganciaBarraPdf() {
    const campo = document.getElementById('trasc-pdf-cerca') as HTMLInputElement;
    if (!campo || campo.dataset.agganciato) return;
    campo.dataset.agganciato = '1';
    campo.addEventListener('input', () => {
        clearTimeout(_taTimerRicercaPdf);
        _taTimerRicercaPdf = setTimeout(() => _taEseguiRicercaPdf(campo.value), 250);
    });
    campo.addEventListener('keydown', (e) => {
        const lista = document.getElementById('trasc-pdf-risultati');
        if (e.key === 'Escape') {
            if (lista && !lista.classList.contains('hidden-tab')) {
                e.preventDefault();
                e.stopPropagation();
                _taChiudiRisultatiPdf();
            }
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const primo = lista && lista.querySelector('button');
            if (primo) (primo as HTMLButtonElement).click();
        } else if (e.key === 'ArrowDown') {
            const primo = lista && lista.querySelector('button');
            if (primo) { e.preventDefault(); (primo as HTMLButtonElement).focus(); }
        }
    });
    const lista = document.getElementById('trasc-pdf-risultati');
    if (lista) {
        lista.addEventListener('keydown', (e) => {
            const voci = Array.from(lista.querySelectorAll('button'));
            const i = voci.indexOf(document.activeElement as HTMLButtonElement);
            if (e.key === 'ArrowDown' && i < voci.length - 1) { e.preventDefault(); voci[i + 1].focus(); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? voci[i - 1] : campo).focus(); }
            else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); _taChiudiRisultatiPdf(); campo.focus(); }
        });
    }
    const viewport = document.getElementById('trasc-img-viewport');
    if (viewport) {
        viewport.addEventListener('keydown', (e) => {
            if (e.key !== 'PageDown' && e.key !== 'PageUp') return;
            e.preventDefault();
            window.cambiaAllegatoRelativo(e.key === 'PageDown' ? 1 : -1);
        });
    }
}
document.addEventListener('DOMContentLoaded', () => setTimeout(_taAgganciaBarraPdf, 0));

window.aggiornaBarraIiif = function(m, index) {
    const barra = document.getElementById('trasc-iiif-bar');
    if (!barra) return;

    const al = (m && m.allegati && m.allegati[index]) || null;
    if (!al || !al.remoto) { barra.classList.add('hidden-tab'); return; }

    const attribuzione = (m && m.iiifAttribuzione) || '';
    (document.getElementById('trasc-iiif-attribuzione') as HTMLInputElement).textContent =
        attribuzione || window.t('iiif_remote_page', 'Carta remota (IIIF)');
    barra.classList.remove('hidden-tab');

    const restanti = (m.allegati || []).filter(a => a && a.remoto).length;
    const btnTutte = document.getElementById('btn-iiif-scarica-tutte') as HTMLInputElement;
    btnTutte.classList.toggle('hidden', restanti < 2);
    (document.getElementById('btn-iiif-scarica-carta') as HTMLInputElement).onclick = () => window.materializzaCarteIiif(m.id, [index]);
    btnTutte.onclick = () => window.materializzaCarteIiif(m.id, null);

    if (window.lucide) lucide.createIcons({ nodes: [barra] });
};

let _taProgressoIiifAgganciato = false;
function _taAscoltaProgressoIiif() {
    if (_taProgressoIiifAgganciato || !window.apiIiif || !window.apiIiif.onProgress) return;
    _taProgressoIiifAgganciato = true;
    window.apiIiif.onProgress((d) => {
        if (!d) return;
        window.updateSyncProgress(d.percent || 0, d.message || '');
    });
}

window.materializzaCarteIiif = async function(idScheda, indici) {
    const prima = appData.manoscritti.find(x => String(x.id) === String(idScheda));
    if (!prima || !window.apiIiif) return;

    const daScaricare = (indici === null || indici === undefined)
        ? (prima.allegati || []).filter(a => a && a.remoto)
        : indici.map(i => (prima.allegati || [])[i]).filter(a => a && a.remoto);
    if (!daScaricare.length) return;

    const lato = Number.isFinite(Number(prima.iiifLato)) ? Number(prima.iiifLato) : 2000;
    const richieste = daScaricare.map(a => ({
        nome: a.nome,
        urls: window.IiifManifest.candidatiAllegato(a, { lato })
    }));

    _taAscoltaProgressoIiif();
    window.toggleSyncProgress(true, 'iiif_downloading');
    try {
        const esito = await window.apiIiif.materializza(richieste);
        if (!esito || !esito.ok) {
            mostraMessaggio(window.t('iiif_err_download', 'Scaricamento delle carte non riuscito.'), 'error');
            return;
        }

        const m = appData.manoscritti.find(x => String(x.id) === String(idScheda));
        if (!m) return;
        const allegati = m.allegati || [];
        let fatte = 0;
        for (const r of esito.risultati || []) {
            if (!r.ok) continue;
            const al = allegati.find(a => a && a.nome === r.nome);
            if (!al) continue;
            al.hash = r.hash;
            delete al.remoto;
            delete al.iiif;
            fatte++;
        }

        if (fatte) {
            m.lastModified = Date.now();
            await salvaTutto();
            if (typeof renderMain === 'function') renderMain();
            window.renderBarraCarte(m.id);
            const i = window.currentAllegatoIndex || 0;
            if (allegati[i]) window.cambiaAllegatoTrascrizione(allegati[i].nome, allegati[i].tipo, i);
        }

        const falliti = (esito.risultati || []).filter(r => !r.ok).length;
        if (falliti) {
            const occupati = (esito.risultati || []).some(r => r.codice === 'nome_occupato')
                ? ' ' + window.t('iiif_err_name_taken', 'Nell\'archivio c\'è già un file diverso con lo stesso nome: non è stato sovrascritto.')
                : '';
            mostraMessaggio(window.t('iiif_msg_partial', 'Alcune carte non sono state scaricate.') + ` (${falliti})` + occupati, 'error');
        } else {
            mostraMessaggio(window.t('iiif_msg_downloaded', 'Carte scaricate nell\'archivio.') + ` (${fatte})`, 'success');
        }
    } catch (e) {
        console.error('[IIIF] Materializzazione fallita:', e);
        mostraMessaggio(e.message || window.t('iiif_err_download', 'Scaricamento delle carte non riuscito.'), 'error');
    } finally {
        window.toggleSyncProgress(false);
    }
};

window.nascondiAnteprimaImmagine = function() {
    const viewport = document.getElementById('trasc-img-viewport') as HTMLElement & { _imageViewer?: any };
    if (!viewport) return;
    viewport.classList.add('hidden-tab');
    if (viewport._imageViewer) {
        viewport._imageViewer.reimposta();
        viewport._imageViewer.impostaRegioni(null);
    }
};

async function _taSalvaRegioni(id, nome, lista) {
    const m = appData.manoscritti.find(x => String(x.id) === String(id));
    const al = m && Array.isArray(m.allegati) ? m.allegati.find(a => a && a.nome === nome) : null;
    if (!m || !al) return;
    if (lista.length) al.annotazioni = lista;
    else delete al.annotazioni;
    m.lastModified = Date.now();
    try {
        await salvaTutto();
    } catch (e) {
        console.error('Regioni della carta non salvate:', e);
        mostraMessaggio(window.t('msg_errore_salvataggio', 'Errore nel salvataggio dei dati: ') + (e.message || e), 'error');
    }
}

window.apriRegioneSuCarta = async function(id, carta, regione) {
    if (!(await window.apriTrascrizioneSuCarta(id, carta))) return;
    const viewer = (document.getElementById('trasc-img-viewport') as any)?._imageViewer;
    if (viewer) viewer.scegliRegione(regione, true);
};

window.mostraAnteprimaImmagine = function() {
    const viewport = document.getElementById('trasc-img-viewport') as HTMLElement & { _imageViewer?: any };
    const img = document.getElementById('trasc-img-preview');
    if (!viewport || !img) return;
    viewport.classList.remove('hidden-tab');
    if (window.attivaVisualizzatoreImmagini) {
        const viewer = window.attivaVisualizzatoreImmagini(viewport, img);
        if (viewer) viewer.reimposta();
    }
};

window.cambiaAllegatoRelativo = function(dir) {
    const id = (document.getElementById('trascrizione-id') as HTMLInputElement).value;
    const m = appData.manoscritti.find(x => x.id === id);
    if (!m) return;
    
    let allegatiRender = m.allegati || [];
    const corrente = allegatiRender[window.currentAllegatoIndex || 0];
    if (corrente && corrente.tipo === 'pdf' && _taPaginaCorrente > 0) {
        const n = _taPaginaCorrente + dir;
        if (n >= 1 && n <= window.PdfViewer.numeroPagine()) {
            window.cambiaPaginaPdf(n);
            return;
        }
    }
    let newIndex = (window.currentAllegatoIndex || 0) + dir;
    if (newIndex >= 0 && newIndex < allegatiRender.length) {
        const al = allegatiRender[newIndex];
        window.cambiaAllegatoTrascrizione(al.nome, al.tipo, newIndex, dir < 0 && al.tipo === 'pdf' ? -1 : undefined);
    }
};

window.impostaVistaTrascrizione = function(vista) {
    const container = document.getElementById('trascrizione-container');
    if (!container) return;
    container.dataset.vista = vista;
    document.querySelectorAll('#trasc-vista button[data-vista]').forEach((b) => {
        b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.vista === vista));
    });
};

window.toggleFullscreenAllegato = function() {
    const container = document.getElementById('trascrizione-container');
    if (container && container.dataset.vista !== 'senza-fonte') window.impostaVistaTrascrizione(container.dataset.vista === 'fonte' ? 'affiancate' : 'fonte');
};

window.rispostaUscita = null;

window.chiudiUnsavedModal = function() {
    (document.getElementById('unsaved-modal') as HTMLInputElement).classList.add('hidden-tab');
    const rispondi = window.rispostaUscita;
    window.rispostaUscita = null;
    if (rispondi) rispondi(false);
}

window.confermaUscitaTrascrizione = async function() {
    const rispondi = window.rispostaUscita;
    window.rispostaUscita = null;
    chiudiUnsavedModal();
    clearTimeout(_taTimerTesto);
    window.trascrizioneNonSalvata = false;
    _taPrimoNonSalvato = 0;
    _taFoto = null;
    if (rispondi) rispondi(true);
    else switchTab('list');

    _taGenerazioneCarta++;
    _taNascondiBarraPdf();
    window.PdfViewer.chiudi();
    
    switchTab('list');
}

async function chiudiTrascrizione() {
    if (!(await _taTestoAlSicuro())) {
        (document.getElementById('unsaved-modal') as HTMLInputElement).classList.remove('hidden-tab');
        return;
    }
    window.confermaUscitaTrascrizione();
}

async function salvaTrascrizione() {
    if (window.moduloInTrascrizione()) await window.salvaSchedaTrascrizioneOra();
    if (!(await window.salvaTestoTrascrizioneOra(true))) return;
    mostraMessaggio(window.t("msg_transcription_saved"), "success");
    document.getElementById('trascrizione-editor')?.focus();
}

async function caricaAllegatoTrascrizione(e) {
    const file = e.target.files[0];
    if (!file || !window.apiBrowser) return;
    
    const id = (document.getElementById('trascrizione-id') as HTMLInputElement).value;
    if (!appData.manoscritti.some(x => x.id === id)) return;

    try {
        const settings = await window.apiSettings.get();
        const username = settings.username || 'Anonimo';
        
        const filePath = window.apiBrowser.getPathForFile ? window.apiBrowser.getPathForFile(file) : file.path;
        const risultato = await window.apiBrowser.salvaAllegato(filePath, id);
        const m = appData.manoscritti.find(x => x.id === id);
        if (risultato && !m) {
            mostraMessaggio(window.t("msg_il_documento_corrente_sta", "Il documento corrente è stato eliminato da un altro utente."), "warning");
        } else if (risultato && m) {
            const battute = _taBattute;
            const inMemoria = _taSalvaEditorInMemoria();
            if (!m.allegati) m.allegati = [];
            if (m.allegato && m.allegati.length === 0) {
                m.allegati.push({ nome: m.allegato, tipo: m.allegatoTipo || '', originalName: 'Allegato' });
            }
            m.allegati.push({
                nome: risultato.fileName,
                tipo: risultato.ext === '.pdf' ? 'pdf' : 'immagine',
                originalName: file.name,
                hash: risultato.hash
            });
            m.allegato = risultato.fileName;
            m.allegatoTipo = risultato.ext === '.pdf' ? 'pdf' : 'immagine';
            m.lastModified = Date.now();
            m.modificatoDa = username;

            await salvaTutto();
            if (inMemoria && battute === _taBattute) window.trascrizioneNonSalvata = false;

            await apriTrascrizione(id);
        }
    } catch (error) {
        console.error("Errore caricamento da trascrizione:", error);
        mostraMessaggio(window.t("msg_attachment_error"), "error");
    }
    
    e.target.value = '';
}


