window.SCORCIATOIE = [
    { gruppo: 'shortcut_group_general', etichetta: 'Generali', voci: [
        { tasti: ['Ctrl', 'K'], chiave: 'shortcut_palette', testo: 'Apri i comandi' },
        { tasti: ['?'], chiave: 'shortcut_help', testo: 'Mostra questo elenco' },
        { tasti: ['Ctrl', 'F'], chiave: 'shortcut_search', testo: 'Vai alla ricerca' },
        { tasti: ['Ctrl', 'N'], chiave: 'shortcut_new', testo: 'Nuova scheda' },
        { tasti: ['Ctrl', 'S'], chiave: 'shortcut_save', testo: 'Salva la scheda o la trascrizione aperta' },
        { tasti: ['Ctrl', 'P'], chiave: 'shortcut_print', testo: 'Stampa o salva in PDF' },
        { tasti: ['Ctrl', 'Z'], chiave: 'shortcut_undo', testo: 'Annulla l\u2019ultima azione' },
        { tasti: ['Ctrl', 'Y'], chiave: 'shortcut_redo', testo: 'Ripeti l\u2019azione annullata (anche Ctrl+Maiusc+Z)' },
        { tasti: ['Esc'], chiave: 'shortcut_esc', testo: 'Chiudi la finestra in primo piano, svuota la ricerca o azzera la selezione' }
    ]},
    { gruppo: 'shortcut_group_selection', etichetta: 'Selezione', voci: [
        { tasti: ['Ctrl', 'clic'], chiave: 'shortcut_multi', testo: 'Aggiungi o togli una scheda dalla selezione' },
        { tasti: ['Maiusc', 'clic'], chiave: 'shortcut_range', testo: 'Seleziona l\u2019intervallo fino alla scheda cliccata' },
        { tasti: ['Ctrl', 'A'], chiave: 'shortcut_select_all', testo: 'Seleziona tutti i risultati, anche nelle pagine successive' },
        { tasti: ['Ctrl', 'D'], chiave: 'shortcut_deselect', testo: 'Azzera la selezione' },
        { tasti: ['clic destro'], chiave: 'shortcut_menu', testo: 'Menu delle azioni sulla scheda o sulla cartella' }
    ]},
    { gruppo: 'shortcut_group_bulk', etichetta: 'Schede selezionate', voci: [
        { tasti: ['F2'], chiave: 'shortcut_edit', testo: 'Modifica la scheda selezionata' },
        { tasti: ['Ctrl', 'C'], chiave: 'shortcut_copy', testo: 'Copia le schede selezionate' },
        { tasti: ['Ctrl', 'X'], chiave: 'shortcut_cut', testo: 'Taglia le schede selezionate' },
        { tasti: ['Ctrl', 'V'], chiave: 'shortcut_paste', testo: 'Incolla nell’archivio corrente' },
        { tasti: ['Ctrl', 'E'], chiave: 'shortcut_export_sel', testo: 'Esporta la selezione in ZIP' },
        { tasti: ['Ctrl', 'Maiusc', 'E'], chiave: 'shortcut_export_sel_csv', testo: 'Esporta la selezione in CSV' },
        { tasti: ['Canc'], chiave: 'shortcut_delete_sel', testo: 'Elimina le schede selezionate' },
        { tasti: ['Ctrl', 'Maiusc', 'M'], chiave: 'shortcut_bulk_move', testo: 'Sposta la selezione in un archivio' },
        { tasti: ['Ctrl', 'Maiusc', 'T'], chiave: 'shortcut_bulk_type', testo: 'Cambia il tipo di documento della selezione' },
        { tasti: ['Ctrl', 'Maiusc', 'L'], chiave: 'shortcut_bulk_tag', testo: 'Aggiungi o rimuovi tag sulla selezione' },
        { tasti: ['Ctrl', 'H'], chiave: 'shortcut_bulk_replace', testo: 'Trova e sostituisci in un campo della selezione' }
    ]},
    { gruppo: 'shortcut_group_transcription', etichetta: 'Trascrizione', voci: [
        { tasti: ['Alt', '\u2190'], chiave: 'shortcut_prev_att', testo: 'Allegato precedente' },
        { tasti: ['Alt', '\u2192'], chiave: 'shortcut_next_att', testo: 'Allegato successivo' },
        { tasti: ['Alt', 'F'], chiave: 'shortcut_fullscreen', testo: 'Allegato a schermo intero' },
        { tasti: ['Ctrl', 'Maiusc', 'S'], chiave: 'shortcut_tab_record', testo: 'Passa fra testo e scheda (nel modulo: documento accanto)' },
        { tasti: ['Alt', 'K'], chiave: 'shortcut_special_chars', testo: 'Caratteri speciali' }
    ]},
    { gruppo: 'shortcut_group_viewer', etichetta: 'Visualizzatore immagini', voci: [
        { tasti: ['+', '\u2212'], chiave: 'shortcut_zoom', testo: 'Ingrandisci o riduci' },
        { tasti: ['0'], chiave: 'shortcut_fit', testo: 'Adatta alla pagina' },
        { tasti: ['1'], chiave: 'shortcut_real', testo: 'Dimensione reale (1:1)' },
        { tasti: ['R'], chiave: 'shortcut_rotate', testo: 'Ruota di 90\u00b0 (con Maiusc: in senso opposto)' },
        { tasti: ['\u2190', '\u2192', '\u2191', '\u2193'], chiave: 'shortcut_pan', testo: 'Sposta l\u2019immagine' },
        { tasti: ['PagSu', 'PagGi\u00f9'], chiave: 'shortcut_page_att', testo: 'Allegato precedente o successivo' }
    ]}
];

window.filtraComandi = function(voci, query) {
    const q = window.normalizzaTesto(query || '').trim();
    if (!q) return (voci || []).slice();

    const tokens = q.split(/\s+/).filter(Boolean);
    const qEscapata = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const inizioParola = new RegExp('(^|[\\s:\\u00b7/-])' + qEscapata);
    const risultati = [];

    (voci || []).forEach((v, i) => {
        if (v.sempre) return;
        const label = window.normalizzaTesto(v.label || '');
        const extra = window.normalizzaTesto(
            [v.sottotitolo || '', v.gruppo || '', (v.chiavi || []).join(' ')].join(' ')
        );
        const tutto = label + ' ' + extra;

        for (const t of tokens) {
            if (!tutto.includes(t)) return;
        }

        let punteggio = 3;
        if (label.startsWith(q)) punteggio = 0;
        else if (inizioParola.test(label)) punteggio = 1;
        else if (label.includes(q)) punteggio = 2;

        risultati.push({ voce: v, punteggio, ordine: i });
    });

    risultati.sort((a, b) => (a.punteggio - b.punteggio) || (a.ordine - b.ordine));
    const trovate = risultati.map(r => r.voce);
    const scheda = (v) => String(v.id).startsWith('scheda-');
    let posto = trovate.findIndex(scheda);
    if (posto === 0 && (risultati[0].punteggio < 3 || !trovate.every(scheda))) posto = trovate.findIndex(v => !scheda(v));
    trovate.splice(posto < 0 ? trovate.length : posto, 0, ...(voci || []).filter(v => v.sempre));
    return trovate;
};

function _disponibile(nome) {
    return typeof window[nome] === 'function';
}

function comandiAzione() {
    const voci = [];
    const G = window.t('cp_group_actions', 'Azioni');
    const agg = (cond, v) => { if (cond) voci.push(Object.assign({ gruppo: G }, v)); };

    agg(_disponibile('switchTab'), {
        id: 'nuova-scheda', icon: 'plus', scorciatoia: 'Ctrl+N',
        label: window.t('btn_new_record', 'Nuova scheda'),
        chiavi: ['crea', 'inserisci', 'add'],
        esegui: () => switchTab('add')
    });
    agg(_disponibile('apriSidebarTab'), {
        id: 'cerca', icon: 'search', scorciatoia: 'Ctrl+F',
        label: window.t('cp_search', 'Cerca nell\u2019archivio'),
        chiavi: ['trova', 'find'],
        esegui: () => {
            if (_disponibile('switchTab')) switchTab('list');
            window.apriSidebarTab('search');
            const input = document.getElementById('search-input') as HTMLInputElement;
            if (input) { input.focus(); input.select(); }
        }
    });
    agg(_disponibile('cambiaVistaLista'), (window.vistaLista === 'tabella')
        ? { id: 'vista-griglia', icon: 'layout-grid', label: window.t('cp_view_grid', 'Passa alla vista a schede'), chiavi: ['vista', 'griglia'], esegui: () => window.cambiaVistaLista('griglia') }
        : { id: 'vista-tabella', icon: 'rows-3', label: window.t('cp_view_table', 'Passa alla vista a tabella'), chiavi: ['vista', 'tabella', 'colonne'], esegui: () => window.cambiaVistaLista('tabella') });
    agg(_disponibile('apriPannelloFiltri'), {
        id: 'filtri', icon: 'filter',
        label: window.t('tooltip_filters', 'Filtri avanzati e ricerche salvate'),
        chiavi: ['filtro', 'ricerche salvate'],
        esegui: () => window.apriPannelloFiltri(document.getElementById('btn-filtri'))
    });
    agg(_disponibile('azzeraFiltriRicerca'), {
        id: 'azzera-filtri', icon: 'filter-x',
        label: window.t('btn_clear_filters', 'Azzera tutti i filtri'),
        chiavi: ['reset', 'pulisci'],
        esegui: () => { window.azzeraFiltriRicerca(); if (_disponibile('renderMain')) renderMain(); }
    });
    agg(_disponibile('apriConcordanza'), {
        id: 'concordanza', icon: 'text-search',
        label: window.t('conc_title', 'Concordanza'),
        chiavi: ['parola', 'contesto', 'trascrizioni', 'ricorrenze'],
        esegui: () => window.apriConcordanza()
    });
    agg(_disponibile('apriFormule'), {
        id: 'formule', icon: 'list-end',
        label: window.t('formulas_title', 'Formule e abbreviazioni'),
        chiavi: ['sigla', 'abbreviazione', 'trascrizione'],
        esegui: () => window.apriFormule()
    });
    agg(_disponibile('apriGestioneLingueOcr'), {
        id: 'ocr-lingue', icon: 'languages',
        label: window.t('ocr_langs_title', 'Lingue del riconoscimento'),
        chiavi: ['ocr', 'lingua', 'tesseract', 'riconoscimento'],
        esegui: () => window.apriGestioneLingueOcr()
    });
    agg(_disponibile('apriMenuEtichettaAlbero'), {
        id: 'albero-etichetta', icon: 'text-cursor-input',
        label: window.t('tree_label_title', 'Etichetta secondaria delle schede'),
        chiavi: ['albero', 'sidebar', 'dichiarante', 'struttura', 'notaio'],
        esegui: () => {
            if (_disponibile('apriSidebarTab')) window.apriSidebarTab('folders');
            window.apriMenuEtichettaAlbero(document.getElementById('btn-albero-secondario'));
        }
    });
    agg(_disponibile('apriNewTypeModal'), {
        id: 'nuovo-modello', icon: 'file-plus-2',
        label: window.t('btn_new_model', 'Nuovo modello'),
        chiavi: ['tipo', 'documento'],
        esegui: () => apriNewTypeModal()
    });
    agg(_disponibile('apriManageTypesModal'), {
        id: 'gestisci-modelli', icon: 'layers',
        label: window.t('btn_manage_models', 'Gestisci Modelli'),
        chiavi: ['tipi', 'documento'],
        esegui: () => apriManageTypesModal()
    });
    agg(_disponibile('aggiungiCartella'), {
        id: 'nuovo-archivio', icon: 'folder-plus',
        label: window.t('btn_new_folder', 'Nuovo archivio'),
        chiavi: ['cartella'],
        esegui: () => aggiungiCartella()
    });
    agg(_disponibile('importaManoscritto'), {
        id: 'importa', icon: 'download',
        label: window.t('btn_import', 'Importa'),
        chiavi: ['zip'],
        esegui: () => window.importaManoscritto()
    });
    agg(_disponibile('apriImportCsv'), {
        id: 'importa-csv', icon: 'file-input',
        label: window.t('imp_title', 'Importa da CSV'),
        chiavi: ['csv', 'excel', 'foglio', 'tabella', 'importa', 'tsv'],
        esegui: () => window.apriImportCsv()
    });
    agg(_disponibile('esportaCartellaAttuale'), {
        id: 'esporta', icon: 'upload',
        label: window.t('btn_export_folder', 'Esporta Cartella'),
        chiavi: ['zip', 'backup', 'copia'],
        esegui: () => window.esportaCartellaAttuale()
    });
    agg(_disponibile('esportaCartellaCsv'), {
        id: 'esporta-csv', icon: 'table',
        label: window.t('btn_export_csv', 'Esporta Cartella in CSV'),
        chiavi: ['csv', 'excel', 'tabella', 'foglio'],
        esegui: () => window.esportaCartellaCsv('csv')
    });
    agg(_disponibile('esportaCartellaCsv'), {
        id: 'esporta-tsv', icon: 'table',
        label: window.t('btn_export_tsv', 'Esporta Cartella in TSV'),
        chiavi: ['tsv', 'tab', 'tabella'],
        esegui: () => window.esportaCartellaCsv('tsv')
    });
    agg(_disponibile('apriStampa'), {
        id: 'stampa', icon: 'printer', scorciatoia: 'Ctrl+P',
        label: window.t('print_title', 'Stampa e PDF'),
        chiavi: ['stampa', 'pdf', 'print', 'carta'],
        esegui: () => window.apriStampa()
    });
    agg(_disponibile('apriStampa'), {
        id: 'stampa-regesto', icon: 'list',
        label: window.t('print_cmd_regest', 'Stampa il regesto della cartella'),
        chiavi: ['regesto', 'inventario', 'elenco', 'stampa'],
        esegui: () => { window.impostazioniStampa.layout = 'regesto'; window.apriStampa('cartella'); }
    });
    agg(_disponibile('apriEsportaTesto'), {
        id: 'esporta-trascrizione', icon: 'file-output',
        label: window.t('tx_cmd_transcription', 'Esporta la trascrizione (HTML, Markdown, RTF)'),
        chiavi: ['trascrizione', 'testo', 'html', 'markdown', 'rtf', 'word', 'esporta'],
        esegui: () => window.apriEsportaTesto(null, 'html')
    });
    agg(_disponibile('apriEsportaTesto'), {
        id: 'esporta-citazione', icon: 'quote',
        label: window.t('tx_cmd_citation', 'Esporta la citazione (BibTeX, RIS)'),
        chiavi: ['citazione', 'bibtex', 'ris', 'zotero', 'bibliografia', 'endnote'],
        esegui: () => window.apriEsportaTesto(null, 'bibtex')
    });
    agg(_disponibile('stampaVistaCorrente'), {
        id: 'stampa-vista', icon: 'printer',
        label: window.t('print_current_view', 'Stampa la vista'),
        chiavi: ['stampa', 'vista', 'schermo'],
        esegui: () => window.stampaVistaCorrente()
    });
    agg(_disponibile('apriImpostazioni'), {
        id: 'impostazioni', icon: 'settings',
        label: window.t('modal_settings', 'Impostazioni'),
        chiavi: ['opzioni', 'preferenze', 'lingua'],
        esegui: () => window.apriImpostazioni()
    });
    for (const s of (window.SCHEDE_IMPOSTAZIONI || [])) {
        agg(_disponibile('apriImpostazioni'), {
            id: 'impostazioni-' + s.id, icon: s.icona,
            label: window.t('modal_settings', 'Impostazioni') + ': ' + window.t(s.chiave, s.testo),
            chiavi: ['impostazioni', 'preferenze'],
            esegui: () => window.apriImpostazioni(s.id)
        });
    }
    agg(_disponibile('apriShareModal'), {
        id: 'condivisione', icon: 'users',
        label: window.t('tooltip_sharing', 'Condivisione'),
        chiavi: ['collabora', 'invito'],
        esegui: () => window.apriShareModal()
    });
    agg(_disponibile('apriChangelogModal'), {
        id: 'novita', icon: 'sparkles',
        label: window.t('cp_changelog', 'Novit\u00e0 di questa versione'),
        chiavi: ['changelog', 'aggiornamenti'],
        esegui: () => window.apriChangelogModal()
    });
    agg(_disponibile('avviaTutorial'), {
        id: 'tutorial', icon: 'help-circle',
        label: window.t('tooltip_tutorial', 'Tutorial'),
        chiavi: ['guida', 'aiuto'],
        esegui: () => window.avviaTutorial()
    });
    agg(_disponibile('apriIssueModal'), {
        id: 'segnala', icon: 'alert-circle',
        label: window.t('btn_report_issue', 'Segnala un problema'),
        chiavi: ['bug', 'errore'],
        esegui: () => window.apriIssueModal()
    });
    agg(true, {
        id: 'scorciatoie', icon: 'keyboard', scorciatoia: '?',
        label: window.t('cp_shortcuts', 'Scorciatoie da tastiera'),
        chiavi: ['tasti', 'keyboard'],
        esegui: () => window.apriScorciatoie()
    });
    agg(_disponibile('apriGestioneTag'), {
        id: 'gestione-tag', icon: 'tags',
        label: window.t('tag_manager_title', 'Gestione tag'),
        chiavi: ['etichette', 'tag', 'rinomina', 'fondi', 'colore'],
        esegui: () => window.apriGestioneTag()
    });
    agg(_disponibile('apriVocabolari'), {
        id: 'vocabolari', icon: 'list-tree',
        label: window.t('vocab_title', 'Vocabolari controllati'),
        chiavi: ['vocabolario', 'valori', 'elenco', 'supporto', 'lingua'],
        esegui: () => window.apriVocabolari()
    });
    agg(_disponibile('apriAnagrafica'), {
        id: 'anagrafica', icon: 'users',
        label: window.t('auth_title', 'Persone e luoghi'),
        chiavi: ['persone', 'luoghi', 'authority', 'attori'],
        esegui: () => window.apriAnagrafica()
    });
    agg(_disponibile('apriGrafo'), {
        id: 'grafo', icon: 'git-fork',
        label: window.t('graph_title', 'Grafo dei collegamenti'),
        chiavi: ['grafo', 'rete', 'collegamenti', 'mappa'],
        esegui: () => window.apriGrafo()
    });
    agg(_disponibile('apriCestino'), {
        id: 'cestino', icon: 'trash-2',
        label: window.t('trash_title', 'Cestino'),
        chiavi: ['cestino', 'eliminate', 'recupera', 'ripristina', 'cancellate'],
        esegui: () => window.apriCestino()
    });
    agg(_disponibile('creaSnapshotOra'), {
        id: 'snapshot-crea', icon: 'hard-drive',
        label: window.t('snap_create_cmd', 'Crea uno snapshot dell\'archivio'),
        chiavi: ['snapshot', 'backup', 'copia', 'sicurezza', 'cronologia'],
        esegui: () => window.creaSnapshotOra()
    });
    agg(_disponibile('apriDuplicati'), {
        id: 'duplicati', icon: 'copy',
        label: window.t('dup_title', 'Segnature ripetute'),
        chiavi: ['duplicati', 'segnatura', 'ripetute'],
        esegui: () => window.apriDuplicati()
    });
    return voci;
}

function comandiNuovaScheda() {
    if (!_disponibile('nuovaSchedaDelTipo')) return [];
    const G = window.t('menu_new_record_type', 'Nuova scheda di tipo');
    const tipi = (typeof appData !== 'undefined' && appData.tipiDocumento) || [];
    return tipi.map(t => {
        const nome = window.t('model_' + t.id) !== 'model_' + t.id ? window.t('model_' + t.id) : t.nome;
        return {
            id: 'tipo-' + t.id, gruppo: G, icon: 'file-text',
            label: G + ': ' + nome,
            chiavi: ['nuova', 'crea'],
            esegui: () => window.nuovaSchedaDelTipo(t.id)
        };
    });
}

function comandiCartella() {
    if (!_disponibile('vaiACartella')) return [];
    const G = window.t('cp_group_folders', 'Vai alla cartella');
    const cartelle = (typeof appData !== 'undefined' && appData.cartelle) || [];
    return cartelle.slice().sort((a, b) => window.confrontaNaturale(a, b)).map(c => ({
        id: 'cartella-' + c, gruppo: G, icon: 'folder',
        label: c.split('/').pop(),
        sottotitolo: c,
        esegui: () => window.vaiACartella(c)
    }));
}

const MAX_SCHEDE_PALETTE = 20;
function comandiScheda(query) {
    if (!_disponibile('rivelaRecordNellaGriglia') || !_disponibile('objectMatchesTokens')) return [];
    const tokens = window.tokenizzaRicerca(query);
    if (tokens.length === 0) return [];

    const G = window.t('cp_group_records', 'Vai alla scheda');
    const voci = [];
    for (const m of ((typeof appData !== 'undefined' && appData.manoscritti) || [])) {
        if (!window.objectMatchesTokens(m, tokens)) continue;
        voci.push({
            id: 'scheda-' + m.id, gruppo: G, icon: 'file-text',
            label: m.segnatura || m.titolo || window.t('untitled_record', 'Senza titolo'),
            sottotitolo: [m.titolo, m.cartella].filter(Boolean).join(' \u00b7 '),
            esegui: () => window.rivelaRecordNellaGriglia(m.id)
        });
        if (voci.length >= MAX_SCHEDE_PALETTE) break;
    }
    return voci;
}

function comandiSelezione() {
    const voci = [];
    const G = window.t('cp_group_selection', 'Selezione');
    const n = (window.selectedRecords && window.selectedRecords.length) || 0;

    if (_disponibile('selezionaTuttiIRisultati')) {
        voci.push({
            id: 'seleziona-tutti', gruppo: G, icon: 'check-square', scorciatoia: 'Ctrl+A',
            label: window.t('menu_select_all', 'Seleziona tutti i risultati'),
            chiavi: ['selezione', 'tutto'],
            esegui: () => window.selezionaTuttiIRisultati()
        });
    }
    if (n === 0) return voci;

    const suffisso = ' (' + n + ')';
    const agg = (cond, v) => { if (cond) voci.push(Object.assign({ gruppo: G }, v)); };

    agg(_disponibile('azzeraSelezione'), {
        id: 'deseleziona', icon: 'x', scorciatoia: 'Ctrl+D',
        label: window.t('btn_clear_selection', 'Deseleziona') + suffisso,
        esegui: () => window.azzeraSelezione()
    });
    agg(_disponibile('apriAzioneMassa'), {
        id: 'massa-cartella', icon: 'folder-input', scorciatoia: 'Ctrl+Maiusc+M',
        label: window.t('bulk_move_title', 'Sposta in un archivio') + suffisso,
        chiavi: ['sposta', 'cartella'],
        esegui: () => window.apriAzioneMassa('cartella')
    });
    agg(_disponibile('apriAzioneMassa'), {
        id: 'massa-tipo', icon: 'shapes', scorciatoia: 'Ctrl+Maiusc+T',
        label: window.t('bulk_type_title', 'Cambia tipo di documento') + suffisso,
        chiavi: ['modello', 'tipo'],
        esegui: () => window.apriAzioneMassa('tipo')
    });
    agg(_disponibile('apriAzioneMassa'), {
        id: 'massa-tag', icon: 'tags', scorciatoia: 'Ctrl+Maiusc+L',
        label: window.t('bulk_tag_title', 'Aggiungi o rimuovi tag') + suffisso,
        chiavi: ['etichette', 'tag'],
        esegui: () => window.apriAzioneMassa('tag')
    });
    agg(_disponibile('apriStoriaRecord') && window.selectedRecords && window.selectedRecords.length === 1, {
        id: 'storia-record', icon: 'history',
        label: window.t('rec_history_title', 'Cronologia della scheda'),
        chiavi: ['cronologia', 'versioni', 'storia', 'scheda'],
        esegui: () => window.apriStoriaRecord(window.selectedRecords[0])
    });
    agg(_disponibile('apriAzioneMassa'), {
        id: 'massa-sostituisci', icon: 'replace', scorciatoia: 'Ctrl+H',
        label: window.t('bulk_replace_title', 'Trova e sostituisci') + suffisso,
        chiavi: ['sostituzione', 'replace'],
        esegui: () => window.apriAzioneMassa('sostituisci')
    });
    agg(_disponibile('ocrSelezionati'), {
        id: 'massa-ocr', icon: 'scan-text',
        label: window.t('ocr_bulk_title', 'OCR delle schede selezionate') + suffisso,
        chiavi: ['ocr', 'riconosci', 'testo', 'scansione'],
        esegui: () => window.ocrSelezionati()
    });
    agg(_disponibile('esportaSelezionati'), {
        id: 'massa-esporta', icon: 'upload', scorciatoia: 'Ctrl+E',
        label: window.t('tooltip_export', 'Esporta') + suffisso,
        chiavi: ['zip'],
        esegui: () => window.esportaSelezionati()
    });
    agg(_disponibile('esportaSelezionatiCsv'), {
        id: 'massa-esporta-csv', icon: 'table', scorciatoia: 'Ctrl+Maiusc+E',
        label: window.t('bulk_export_csv', 'Esporta selezione in CSV') + suffisso,
        chiavi: ['csv', 'excel', 'tabella'],
        esegui: () => window.esportaSelezionatiCsv('csv')
    });
    agg(_disponibile('esportaSelezionatiCsv'), {
        id: 'massa-esporta-tsv', icon: 'table',
        label: window.t('bulk_export_tsv', 'Esporta selezione in TSV') + suffisso,
        chiavi: ['tsv', 'tab', 'tabella'],
        esegui: () => window.esportaSelezionatiCsv('tsv')
    });
    agg(_disponibile('apriStampa'), {
        id: 'massa-stampa', icon: 'printer',
        label: window.t('print_cmd_selection', 'Stampa la selezione') + suffisso,
        chiavi: ['stampa', 'pdf', 'print'],
        esegui: () => window.apriStampa('selezione')
    });
    agg(_disponibile('apriEsportaTesto'), {
        id: 'massa-esporta-testo', icon: 'file-output',
        label: window.t('tx_cmd_selection', 'Esporta la trascrizione o la citazione') + suffisso,
        chiavi: ['trascrizione', 'citazione', 'bibtex', 'rtf', 'markdown', 'zotero'],
        esegui: () => window.apriEsportaTesto('selezione')
    });
    agg(_disponibile('eliminaSelezionati'), {
        id: 'massa-elimina', icon: 'trash-2', scorciatoia: 'Canc',
        label: window.t('tooltip_delete', 'Elimina') + suffisso,
        chiavi: ['cancella'],
        esegui: () => window.eliminaSelezionati()
    });
    return voci;
}

function comandiConcordanza(query) {
    const testo = String(query || '').trim();
    if (testo.length < 2 || !_disponibile('apriConcordanza')) return [];
    return [{
        id: 'concordanza-testo', sempre: true, gruppo: window.t('cp_group_actions', 'Azioni'), icon: 'text-search',
        label: window.t('conc_palette', 'Concordanza di «{var0}»').replace('{var0}', () => testo),
        sottotitolo: window.t('conc_palette_sub', 'in tutte le trascrizioni'),
        esegui: () => window.apriConcordanza(testo)
    }];
}

window.costruisciComandi = function(query) {
    return comandiAzione()
        .concat(comandiConcordanza(query))
        .concat(comandiSelezione())
        .concat(comandiScheda(query))
        .concat(comandiCartella())
        .concat(comandiNuovaScheda());
};

let _palette = null;
let _paletteOrigineFocus = null;
let _paletteVoci = [];
let _paletteIndice = 0;

function _paletteOnPointerDown(e) {
    const box = _palette && _palette.querySelector('.cp-box');
    if (box && !box.contains(e.target)) window.chiudiCommandPalette(true);
}

window.chiudiCommandPalette = function(ripristinaFuoco = false) {
    if (!_palette) return;
    document.removeEventListener('keydown', _paletteOnKeyDown, true);
    _palette.remove();
    _palette = null;
    _paletteVoci = [];
    const origine = _paletteOrigineFocus;
    _paletteOrigineFocus = null;
    if (ripristinaFuoco && origine && document.contains(origine) && typeof origine.focus === 'function') origine.focus();
};

function _paletteSposta(delta) {
    if (_paletteVoci.length === 0) return;
    _paletteIndice = (_paletteIndice + delta + _paletteVoci.length) % _paletteVoci.length;
    _paletteEvidenzia();
}

function _paletteEvidenzia() {
    const lista = _palette && _palette.querySelector('#cp-lista');
    if (!lista) return;
    const righe = Array.from(lista.querySelectorAll('.cp-voce')) as HTMLElement[];
    const input = _palette.querySelector('#cp-input');
    righe.forEach((el, i) => {
        const attiva = i === _paletteIndice;
        el.classList.toggle('cp-attiva', attiva);
        el.setAttribute('aria-selected', attiva ? 'true' : 'false');
        if (attiva) {
            el.scrollIntoView({ block: 'nearest' });
            if (input) input.setAttribute('aria-activedescendant', el.id);
        }
    });
}

function _paletteEsegui() {
    const voce = _paletteVoci[_paletteIndice];
    if (!voce) return;
    window.chiudiCommandPalette(false);
    try {
        voce.esegui();
    } catch (err) {
        console.error('Comando fallito:', voce.id, err);
        mostraMessaggio(window.t('cp_error', 'Comando non riuscito.'), 'error');
    }
}

function _paletteOnKeyDown(e) {
    if (!_palette) return;
    switch (e.key) {
        case 'Escape': e.preventDefault(); e.stopPropagation(); window.chiudiCommandPalette(true); break;
        case 'ArrowDown': e.preventDefault(); _paletteSposta(1); break;
        case 'ArrowUp': e.preventDefault(); _paletteSposta(-1); break;
        case 'Home': e.preventDefault(); _paletteIndice = 0; _paletteEvidenzia(); break;
        case 'End': e.preventDefault(); _paletteIndice = Math.max(0, _paletteVoci.length - 1); _paletteEvidenzia(); break;
        case 'Enter': e.preventDefault(); e.stopPropagation(); _paletteEsegui(); break;
        case 'Tab': e.preventDefault(); _paletteSposta(e.shiftKey ? -1 : 1); break;
    }
}

function _paletteRiempi(query) {
    const lista = _palette.querySelector('#cp-lista');
    const input = _palette.querySelector('#cp-input');
    lista.innerHTML = '';
    _paletteVoci = window.filtraComandi(window.costruisciComandi(query), query);
    _paletteIndice = 0;

    if (_paletteVoci.length === 0) {
        const vuoto = document.createElement('p');
        vuoto.id = 'cp-vuoto';
        vuoto.className = 'p-6 modello-suggerimento text-center';
        vuoto.textContent = window.t('cp_empty', 'Nessun comando corrisponde.');
        lista.appendChild(vuoto);
        if (input) input.removeAttribute('aria-activedescendant');
        return;
    }

    const frammento = document.createDocumentFragment();
    let gruppoCorrente = null;
    _paletteVoci.forEach((v, i) => {
        if (v.gruppo && v.gruppo !== gruppoCorrente) {
            gruppoCorrente = v.gruppo;
            const h = document.createElement('div');
            h.className = 'cp-gruppo';
            h.textContent = v.gruppo;
            frammento.appendChild(h);
        }
        const riga = document.createElement('div');
        riga.id = 'cp-voce-' + i;
        riga.className = 'cp-voce';
        riga.setAttribute('role', 'option');
        riga.setAttribute('aria-selected', 'false');
        riga.dataset.comandoId = v.id;

        const icona = document.createElement('i');
        icona.setAttribute('data-lucide', v.icon || 'chevron-right');
        icona.className = 'w-4 h-4 shrink-0 text-stone-400';
        riga.appendChild(icona);

        const testi = document.createElement('div');
        testi.className = 'min-w-0 flex-1';
        const titolo = document.createElement('div');
        titolo.className = 'truncate text-sm';
        titolo.textContent = v.label;
        testi.appendChild(titolo);
        if (v.sottotitolo) {
            const sub = document.createElement('div');
            sub.className = 'truncate modello-suggerimento';
            sub.textContent = v.sottotitolo;
            testi.appendChild(sub);
        }
        riga.appendChild(testi);

        if (v.scorciatoia) {
            const kbd = document.createElement('kbd');
            kbd.className = 'cp-kbd';
            kbd.textContent = v.scorciatoia;
            riga.appendChild(kbd);
        }

        riga.onmousedown = (e) => { e.preventDefault(); _paletteIndice = i; _paletteEsegui(); };
        riga.onmousemove = () => { if (_paletteIndice !== i) { _paletteIndice = i; _paletteEvidenzia(); } };
        frammento.appendChild(riga);
    });
    lista.appendChild(frammento);
    lucide.createIcons({ nodes: [lista] });
    _paletteEvidenzia();
}

window.apriCommandPalette = function() {
    if (_palette) { window.chiudiCommandPalette(true); return; }
    _paletteOrigineFocus = document.activeElement;

    const titolo = window.t('cp_title', 'Comandi');
    const overlay = document.createElement('div');
    overlay.id = 'command-palette';
    overlay.className = 'cp-overlay';
    overlay.innerHTML = `
        <div class="cp-box" role="dialog" aria-modal="true" aria-label="${escapeHTML(titolo)}">
            <div class="cp-riga-input">
                <i data-lucide="search" class="w-4 h-4 shrink-0 text-stone-400"></i>
                <input id="cp-input" type="text" role="combobox" aria-expanded="true"
                       aria-controls="cp-lista" aria-autocomplete="list" autocomplete="off"
                       class="cp-input" placeholder="${escapeHTML(window.t('cp_placeholder', 'Cerca un comando, una scheda o una cartella\u2026'))}">
            </div>
            <div id="cp-lista" role="listbox" aria-label="${escapeHTML(titolo)}" class="cp-lista"></div>
            <div class="cp-piede">
                <span><kbd class="cp-kbd">\u2191</kbd><kbd class="cp-kbd">\u2193</kbd> ${escapeHTML(window.t('cp_hint_move', 'scorri'))}</span>
                <span><kbd class="cp-kbd">\u21b5</kbd> ${escapeHTML(window.t('cp_hint_run', 'esegui'))}</span>
                <span><kbd class="cp-kbd">Esc</kbd> ${escapeHTML(window.t('cp_hint_close', 'chiudi'))}</span>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
    _palette = overlay;

    overlay.addEventListener('mousedown', _paletteOnPointerDown);

    const input = overlay.querySelector<HTMLInputElement>('#cp-input');
    input.addEventListener('input', () => _paletteRiempi(input.value));
    _paletteRiempi('');
    input.focus();

    document.addEventListener('keydown', _paletteOnKeyDown, true);
    lucide.createIcons({ nodes: [overlay] });
};

window.apriScorciatoie = function() {
    const modal = document.getElementById('shortcuts-modal');
    if (!modal) return;
    const corpo = modal.querySelector('#shortcuts-body');
    corpo.innerHTML = '';

    for (const sezione of window.SCORCIATOIE) {
        const blocco = document.createElement('section');
        blocco.className = 'scorciatoie-sezione';

        const titolo = document.createElement('h4');
        titolo.className = 'modello-sez mb-1';
        titolo.textContent = window.t(sezione.gruppo, sezione.etichetta);
        blocco.appendChild(titolo);

        const dl = document.createElement('dl');
        for (const s of sezione.voci) {
            const riga = document.createElement('div');
            riga.className = 'scorciatoie-riga';

            const dt = document.createElement('dt');
            dt.className = 'text-sm min-w-0';
            dt.textContent = window.t(s.chiave, s.testo);

            const dd = document.createElement('dd');
            dd.className = 'flex items-center gap-1 shrink-0';
            s.tasti.forEach((k, i) => {
                if (i > 0) {
                    const piu = document.createElement('span');
                    piu.className = 'modello-suggerimento';
                    piu.textContent = '+';
                    dd.appendChild(piu);
                }
                const kbd = document.createElement('kbd');
                kbd.className = 'cp-kbd';
                kbd.textContent = k;
                dd.appendChild(kbd);
            });

            riga.append(dt, dd);
            dl.appendChild(riga);
        }
        blocco.appendChild(dl);
        corpo.appendChild(blocco);
    }

    modal.classList.remove('hidden-tab');
    const chiudi = modal.querySelector<HTMLElement>('[data-modal-cancel]');
    if (chiudi) chiudi.focus();
};

window.chiudiScorciatoie = function() {
    const modal = document.getElementById('shortcuts-modal');
    if (modal) modal.classList.add('hidden-tab');
};

function _inCampoTestuale(el) {
    if (!el) return false;
    const tag = (el.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
}

document.addEventListener('keydown', (e) => {
    if (_palette) return;

    const modaleAperto = document.querySelector('.modal-overlay:not(.hidden-tab)');

    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        if (modaleAperto) return;
        e.preventDefault();
        e.stopPropagation();
        window.apriCommandPalette();
        return;
    }

    if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (modaleAperto || _inCampoTestuale(document.activeElement)) return;
        e.preventDefault();
        window.apriScorciatoie();
    }
}, true);

(function() {
    document.addEventListener('DOMContentLoaded', () => {
        if (document.getElementById('shortcuts-modal')) return;
        const html = `
    <div id="shortcuts-modal" class="modal-overlay hidden-tab">
        <div class="modal-window max-w-md max-h-[85vh]">
            <div class="modal-header shrink-0">
                <h3 class="modal-title" data-i18n="cp_shortcuts">Scorciatoie da tastiera</h3>
                <button type="button" data-on-click="chiudiScorciatoie" data-modal-cancel
                        class="btn btn-ghost btn-icon" data-i18n-aria-label="btn_close" aria-label="Chiudi">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>
            <div id="shortcuts-body" class="modal-body flex-1 overflow-y-auto custom-scroll"></div>
        </div>
    </div>
        `;
        document.body.insertAdjacentHTML('beforeend', html);
        window.applicaTraduzioniHtml();
    });
})();
