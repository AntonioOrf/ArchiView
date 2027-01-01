const _xFORMATI = [
    { id: 'html', gruppo: 'trascrizione', chiave: 'tx_fmt_html', label: 'HTML', desc: 'Pagina autonoma, apribile in qualsiasi browser e allegabile a un messaggio.' },
    { id: 'md', gruppo: 'trascrizione', chiave: 'tx_fmt_md', label: 'Markdown', desc: 'Testo semplice con la formattazione conservata: per Obsidian, Pandoc, GitHub.' },
    { id: 'rtf', gruppo: 'trascrizione', chiave: 'tx_fmt_rtf', label: 'RTF', desc: 'Si apre in Word e LibreOffice mantenendo corsivi, grassetti e note.' },
    { id: 'bibtex', gruppo: 'citazione', chiave: 'tx_fmt_bibtex', label: 'BibTeX', desc: 'Voce @misc per LaTeX, Zotero e JabRef.' },
    { id: 'ris', gruppo: 'citazione', chiave: 'tx_fmt_ris', label: 'RIS', desc: 'Formato di scambio di Zotero, EndNote e Mendeley.' }
];

function _xTipoFormato(id) {
    const f = _xFORMATI.find(x => x.id === id);
    return f ? f.gruppo : 'trascrizione';
}

const _xDEFAULT = { formato: 'html', intestazione: true };

window.impostazioniExportTesto = Object.assign({}, _xDEFAULT);

window.ripristinaImpostazioniExportTesto = function(salvate) {
    if (!salvate || typeof salvate !== 'object') return;
    const o = window.impostazioniExportTesto;
    if (_xFORMATI.some(f => f.id === salvate.formato)) o.formato = salvate.formato;
    if (typeof salvate.intestazione === 'boolean') o.intestazione = salvate.intestazione;
};

function _xSalvaImpostazioni() {
    window.salvaStatoPosizione();
}

function _xAmbiti() {
    return window.ambitiSelezione();
    const ids = window.getManoscrittiFiltrati().map(m => m.id);
    return [{ id: 'risultati', label: window.t('print_scope_results', 'Risultati correnti'), ids }];
}

function _xIdsAmbito(id) {
    const voce = _xAmbiti().find(a => a.id === id);
    return voce ? voce.ids : [];
}

function _xConTrascrizione(ids) {
    const indice = new Map<string, any>((appData.manoscritti || []).map(m => [String(m.id), m]));
    let n = 0;
    for (const id of ids) {
        const m = indice.get(String(id));
        if (!m) continue;
        const allegati = Array.isArray(m.allegati) ? m.allegati : [];
        const carte = allegati.some(a => a && window.trascrizioneHaTesto(a.trascrizione));
        if (carte || window.trascrizioneHaTesto(m.trascrizione)) n++;
    }
    return n;
}

function _xRiga(etichetta, controllo) {
    const wrap = document.createElement('label');
    wrap.className = 'flex flex-col gap-1';
    const span = document.createElement('span');
    span.className = 'form-label mb-0';
    span.textContent = etichetta;
    wrap.append(span, controllo);
    return wrap;
}

function _xBloccoFormati(scelto) {
    const box = document.createElement('div');
    box.className = 'flex flex-col gap-3';
    for (const gruppo of ['trascrizione', 'citazione']) {
        const titoloGruppo = document.createElement('span');
        titoloGruppo.className = 'form-label mb-0';
        titoloGruppo.textContent = gruppo === 'trascrizione'
            ? window.t('tx_group_text', 'Il testo della trascrizione')
            : window.t('tx_group_citation', 'La citazione bibliografica');
        box.appendChild(titoloGruppo);

        const griglia = document.createElement('div');
        griglia.className = 'flex flex-col';
        for (const f of _xFORMATI.filter(x => x.gruppo === gruppo)) {
            const wrap = document.createElement('label');
            wrap.className = 'scelta-riga';
            const radio = document.createElement('input');
            radio.type = 'radio';
            radio.name = 'tx-format';
            radio.value = f.id;
            radio.id = 'tx-format-' + f.id;
            radio.checked = f.id === scelto;
            radio.addEventListener('change', () => {
                window.impostazioniExportTesto.formato = f.id;
                _xRiempi();
            });
            const testo = document.createElement('span');
            const titolo = document.createElement('span');
            titolo.className = 'scelta-riga-titolo';
            titolo.textContent = f.label;
            const desc = document.createElement('span');
            desc.className = 'scelta-riga-nota';
            desc.textContent = window.t(f.chiave + '_desc', f.desc);
            testo.append(titolo, desc);
            wrap.append(radio, testo);
            griglia.appendChild(wrap);
        }
        box.appendChild(griglia);
    }
    return box;
}

function _xRiempi() {
    const corpo = document.getElementById('tx-body');
    if (!corpo) return;
    const o = window.impostazioniExportTesto;
    corpo.innerHTML = '';

    const ambiti = _xAmbiti();
    if (!ambiti.some(a => a.id === window.__txAmbito)) window.__txAmbito = ambiti[0].id;
    const selAmbito = creaSelect('tx-scope',
        ambiti.map(a => ({ value: a.id, label: `${a.label} (${a.ids.length})` })),
        window.__txAmbito);
    selAmbito.addEventListener('change', () => { window.__txAmbito = selAmbito.value; _xAggiornaConteggio(); });
    corpo.appendChild(_xRiga(window.t('tx_scope', 'Cosa esportare'), selAmbito));

    corpo.appendChild(_xRiga(window.t('tx_format', 'Formato'), _xBloccoFormati(o.formato)));

    if (_xTipoFormato(o.formato) === 'trascrizione') {
        const wrap = document.createElement('label');
        wrap.className = 'flex items-center gap-2 text-sm cursor-pointer';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.id = 'tx-opt-header';
        input.checked = o.intestazione;

        input.addEventListener('change', () => { o.intestazione = input.checked; });
        const span = document.createElement('span');
        span.textContent = window.t('tx_opt_header', 'Intestazione con segnatura, date e archivio');
        wrap.append(input, span);
        corpo.appendChild(wrap);
    }

    const nota = document.createElement('p');
    nota.id = 'tx-count';
    nota.className = 'modello-suggerimento';
    corpo.appendChild(nota);
    _xAggiornaConteggio();
}

function _xAggiornaConteggio() {
    const nota = document.getElementById('tx-count');
    if (!nota) return;
    const ids = _xIdsAmbito(window.__txAmbito);
    const bottone = document.getElementById('tx-export') as HTMLButtonElement;
    if (bottone) bottone.disabled = ids.length === 0;
    if (_xTipoFormato(window.impostazioniExportTesto.formato) === 'citazione') {
        nota.textContent = window.t('tx_count_citations', '{var0} citazioni da esportare.').replace('{var0}', String(ids.length));
        return;
    }
    const conTesto = _xConTrascrizione(ids);
    nota.textContent = window.t('tx_count', '{var0} schede, di cui {var1} con trascrizione.')
        .replace('{var0}', String(ids.length)).replace('{var1}', String(conTesto));
}

window.apriEsportaTesto = function(ambito, formato) {
    const modal = document.getElementById('export-text-modal');
    if (!modal) return;
    if (ambito) window.__txAmbito = ambito;
    if (formato && _xFORMATI.some(f => f.id === formato)) window.impostazioniExportTesto.formato = formato;
    _xRiempi();
    modal.classList.remove('hidden-tab');
    const primo = document.getElementById('tx-scope');
    if (primo) primo.focus();
};

window.chiudiEsportaTesto = function() {
    const modal = document.getElementById('export-text-modal');
    if (!modal) return;
    modal.classList.add('hidden-tab');
    _xSalvaImpostazioni();
};

function _xOpzioniIpc() {
    const o = window.impostazioniExportTesto;
    const stampa = window.impostazioniStampa || {};
    return {
        formato: o.formato,
        intestazione: o.intestazione,
        fondo: stampa.fondo || '',
        intestazioneDocumento: { fondo: stampa.fondo || '', autore: stampa.autore || '', data: stampa.data || '' },
        etichette: window.etichetteColonneExport(),
        nomiTipi: window.nomiTipiExport(),
        apri: true,
        titolo: window.t('dialog_export_text', 'Esporta'),
        testi: {
            tx_doc_title: window.t('tx_doc_title', 'Trascrizioni'),
            tx_field_folder: window.t('th_folder', 'Archivio'),
            tx_field_type: window.t('col_type', 'Tipo documento'),
            tx_field_tags: window.t('th_tags', 'Tag'),
            tx_field_attachments: window.t('th_attachments', 'Allegati'),
            tx_untitled: window.t('print_untitled', 'Senza segnatura'),
            tx_empty: window.t('tx_empty', 'Nessuna trascrizione.'),
            tx_ocr_notice: window.t('tx_ocr_notice', 'Bozza generata da OCR: testo non riletto, i tratti incerti sono segnalati.'),
            tx_author: window.t('print_cover_author', 'Schedatura a cura di'),
            tx_date: window.t('print_cover_date', 'Data'),
            cit_type: window.t('cit_type', 'Manoscritto'),
            cit_shelfmark: window.t('th_signature', 'Segnatura'),
            cit_chronic_date: window.t('field_dataCronica', 'Data cronica'),
            cit_untitled: window.t('cit_untitled', 'Senza titolo')
        }
    };
}

window.esportaTesto = async function() {
    const ids = _xIdsAmbito(window.__txAmbito);
    if (!ids.length) {
        mostraMessaggio(window.t('tx_none', 'Non c\'è nessuna scheda da esportare.'), 'warning');
        return;
    }
    const bottone = document.getElementById('tx-export') as HTMLButtonElement;
    if (bottone) bottone.disabled = true;
    try {
        if (window.trascrizioneNonSalvata && !(await window.salvaTestoTrascrizioneOra())) {
            throw new Error(window.t('unsaved_trasc_title', 'La trascrizione non è stata salvata'));
        }
        await window.flushSalvataggio();
        const opzioni = _xOpzioniIpc();
        const citazione = _xTipoFormato(opzioni.formato) === 'citazione';
        const res = citazione
            ? await window.apiBrowser.exportCitations(ids, opzioni)
            : await window.apiBrowser.exportTranscript(ids, opzioni);
        if (res && res.success) {
            _xSalvaImpostazioni();
            window.chiudiEsportaTesto();
            mostraMessaggio(window.t('tx_done', 'Esportate {var0} schede.').replace('{var0}', String(res.count)), 'success');
        } else if (res && !res.canceled) {
            mostraMessaggio(window.t('tx_failed', 'Esportazione non riuscita: ') + (res.error || ''), 'error');
        }
        return res;
    } catch (errore) {
        console.error('[Export testo] Esecuzione fallita:', errore);
        mostraMessaggio(window.t('tx_failed', 'Esportazione non riuscita: ') + errore.message, 'error');
        return { success: false, error: errore.message };
    } finally {
        if (bottone) bottone.disabled = false;
        _xAggiornaConteggio();
    }
};

(function() {
    document.addEventListener('DOMContentLoaded', () => {
        if (document.getElementById('export-text-modal')) return;
        const html = `
    <div id="export-text-modal" class="modal-overlay hidden-tab">
        <div class="modal-window max-w-xl max-h-[90vh]" role="dialog" aria-modal="true" aria-labelledby="tx-titolo">
            <div class="modal-header">
                <h3 class="modal-title" id="tx-titolo" data-i18n="tx_title">Esporta testo e citazioni</h3>
                <button type="button" data-on-click="chiudiEsportaTesto" class="btn btn-ghost btn-icon shrink-0" data-i18n-aria-label="btn_close" aria-label="Chiudi">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>
            <div id="tx-body" class="modal-body flex flex-col gap-4 custom-scroll"></div>
            <div class="modal-footer modal-footer-bar">
                <button type="button" data-on-click="chiudiEsportaTesto" data-modal-cancel class="btn btn-ghost">
                    <span data-i18n="btn_close">Chiudi</span>
                </button>
                <button type="button" id="tx-export" data-on-click="esportaTesto" class="btn btn-primary">
                    <span data-i18n="tx_export">Esporta</span>
                </button>
            </div>
        </div>
    </div>
        `;
        document.body.insertAdjacentHTML('beforeend', html);
        window.applicaTraduzioniHtml();
        lucide.createIcons({ nodes: [document.getElementById('export-text-modal')] });
    });
})();
