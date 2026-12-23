window.avviaTutorial = async function () {
    if (window.dInstance) {
        try { window.dInstance.destroy(); } catch (_) {}
        window.dInstance = null;
    }

    const rawDriver = window.driver;
    if (!rawDriver) {
        console.error("Driver.js non caricato!");
        return;
    }
    const driverObj = rawDriver?.js?.driver ?? rawDriver?.driver ?? rawDriver;
    if (typeof driverObj !== 'function') {
        console.error("Driver.js: costruttore non trovato nel namespace:", rawDriver);
        return;
    }

    let isTutorialWorkspace = false;
    if (window.apiBrowser && window.apiBrowser.getWorkspacePath) {
        const wp = await window.apiBrowser.getWorkspacePath();
        if (wp && wp.endsWith('Tutorial_Archive')) {
            isTutorialWorkspace = true;
        }
    }
    const isCloud = !!(window.statoCloud && window.statoCloud.vaultCloud);

    if (typeof appData !== 'undefined' && (!isTutorialWorkspace || !appData.manoscritti?.length)) {
        if (!appData.manoscritti) appData.manoscritti = [];
        const isEmptyOrFake = appData.manoscritti.length === 0 ||
            (appData.manoscritti.length === 1 && appData.manoscritti[0].id === 'test-doc-tutorial');

        if (isEmptyOrFake) {
            if (window.mostraBottomConfirm && window.apiBrowser && window.apiBrowser.loadTutorialWorkspace) {
                window.mostraBottomConfirm(
                    window.t('tutorial_offri_archivio', "L'archivio è vuoto. Vuoi caricare l'Archivio Tutorial preimpostato (con file PDF e schede d'esempio) per seguire al meglio la guida?"),
                    async () => {
                        if (!(await window.preparaCambioArchivio())) return;
                        localStorage.setItem('startTutorialOnBoot', 'true');
                        try {
                            const res = await window.apiBrowser.loadTutorialWorkspace();
                            if (!res.success) {
                                console.error("Errore caricamento Tutorial:", res.error);
                                localStorage.removeItem('startTutorialOnBoot');
                                if (window.mostraMessaggio) window.mostraMessaggio(window.t('tutorial_err_caricamento', "Errore nel caricamento del Tutorial: ") + res.error, 'error');
                            }
                        } catch (e) {
                            console.error("Eccezione caricamento Tutorial:", e);
                            localStorage.removeItem('startTutorialOnBoot');
                            if (window.mostraMessaggio) window.mostraMessaggio(window.t('tutorial_err_imprevisto', "Errore imprevisto nel caricamento del Tutorial."), 'error');
                        }
                    }
                );
                return;
            } else {
                if (!appData.cartelle) appData.cartelle = [];
                if (!appData.cartelle.includes('Tutorial')) {
                    appData.cartelle.push('Tutorial');
                }
                appData.manoscritti.push({
                    id: 'test-doc-tutorial',
                    cartella: 'Tutorial',
                    tipoDocumento: 'manoscritto',
                    titolo: 'Esempio di Scheda',
                    segnatura: 'Documento di Esempio',
                    tags: 'tutorial, esempio',
                    note: 'Questo è un documento generato automaticamente per farti esplorare le funzionalità di ArchiView.',
                    allegati: [],
                    trascrizione: '<p>Benvenuto nell\'editor di trascrizione! Qui puoi annotare i tuoi documenti in modo strutturato.</p>'
                });
                try {
                    await window.Store.commit();
                } catch (e) {
                    console.error("Errore salvataggio dati tutorial:", e);
                }
            }
        }
    }

    const SCHEDA_RESA = '#manoscritti-table-wrap:not(.hidden) .card-scheda td:first-child, #manoscritti-grid:not(.hidden) .card-scheda';

    function apriCartella(cartella: string) {
        if (window.cartellaAttuale === cartella) return;
        window.cartellaAttuale = cartella;
        if (!window.cartelleEspanse) window.cartelleEspanse = new Set();
        let percorso = cartella;
        while (percorso) {
            window.cartelleEspanse.add(percorso);
            percorso = percorso.substring(0, percorso.lastIndexOf('/'));
        }
    }

    function ridisegna() {
        if (window.renderSidebar) window.renderSidebar();
        if (window.renderMain) window.renderMain();
    }

    function seleziona(record) {
        window.selectedRecords = [record.id];
        window.lastSelectedId = record.id;
        ridisegna();
    }

    let tornaInTabella = false;
    const modificaVisibile = () => !!document.querySelector('.tutorial-modifica-btn')?.getClientRects().length;

    function mostraUnaScheda() {
        if (modificaVisibile()) return;
        if (!document.querySelector(SCHEDA_RESA)) {
            const primo = appData.manoscritti[0];
            if (!primo) return;
            window.azzeraFiltriRicerca();
            apriCartella(primo.cartella || '');
            ridisegna();
        }
        const id = document.querySelector(SCHEDA_RESA)?.closest('.card-scheda')?.id;
        const record = appData.manoscritti.find(m => 'card-' + m.id === id);
        if (record) seleziona(record);
        if (window.vistaLista === 'tabella' && !modificaVisibile()) {
            tornaInTabella = true;
            window.cambiaVistaLista('griglia');
        }
    }

    const conUnaScheda = () => {
        mostraUnaScheda();
        window.dInstance?.moveNext();
    };

    if (typeof appData !== 'undefined' && appData.manoscritti && appData.manoscritti.length > 0) {
        const testRecord = appData.manoscritti.find(m => m.id === 'TUTORIAL_1' || m.id === 'test-doc-tutorial');
        if (testRecord && testRecord.cartella) {
            apriCartella(testRecord.cartella);
            seleziona(testRecord);
        }
    }

    let stepAC = null;

    function chiudi() {
        stepAC?.abort();
        stepAC = null;
        window.dInstance?.destroy();
    }

    function attachOnce(el, delay = 150) {
        stepAC?.abort();
        stepAC = new AbortController();
        if (el) el.addEventListener('click', () => setTimeout(() => window.dInstance?.moveNext(), delay), { once: true, signal: stepAC.signal });
    }

    function attachModalButtons(selector, clickAttrs, delay = 300) {
        stepAC?.abort();
        stepAC = new AbortController();
        const advance = () => setTimeout(() => window.dInstance?.moveNext(), delay);
        document.querySelectorAll(selector).forEach(btn => {
            if (clickAttrs.includes(btn.getAttribute('data-on-click'))) {
                btn.addEventListener('click', advance, { once: true, signal: stepAC.signal });
            }
        });
    }

    const steps: any[] = [
        {
            element: 'body',
            popover: {
                title: window.t('tut_welcome_title', 'Benvenuto in ArchiView'),
                description: window.t('tut_welcome_desc', 'Una visita veloce ai comandi principali. Premi "Avanti" per cominciare.'),
                side: "over",
                align: 'start'
            }
        },
        {
            element: 'header',
            popover: {
                title: window.t('tut_toolbar_title', 'Barra degli strumenti'),
                description: window.t('tut_toolbar_desc', 'A sinistra i pannelli di navigazione (cartelle, ricerca e tag; negli archivi cloud anche modifiche e storico), al centro la ricerca rapida, a destra le scansioni dal telefono, la condivisione, la guida e le impostazioni. Lo stato del cloud è nella barra in basso. Le azioni sui documenti sono nella barra sopra l\'elenco.'),
                side: "bottom",
                align: 'start'
            }
        },
        {
            element: 'button[data-on-click="apriNewTypeModal"]',
            popover: {
                title: window.t('tut_models_title', 'Modelli di documento'),
                description: window.t('tut_models_desc', 'Da qui crei o modifichi i modelli di documento. Un modello stabilisce quali campi (per esempio Data, Autore, Note) compaiono nella scheda.'),
                side: "bottom",
                align: 'start',
                showButtons: ['close']
            },
            onHighlighted: (el) => attachOnce(el, 300)
        },
        {
            element: '#new-type-modal .modal-window',
            popover: {
                title: window.t('tut_new_model_title', 'Nuovo modello'),
                description: window.t('tut_new_model_desc', 'Qui scegli un modello predefinito o ne costruisci uno con i tuoi campi. Chiudi la finestra (X o Annulla) per proseguire.'),
                side: "left",
                align: 'start',
                showButtons: []
            },
            onHighlighted: () => attachModalButtons('#new-type-modal button', ['chiudiNewTypeModal', 'confermaCreaTipo']),
            onPrevClick: () => {
                if (window.chiudiNewTypeModal) window.chiudiNewTypeModal();
                setTimeout(() => window.dInstance?.movePrevious(), 150);
            }
        },
        {
            element: '[data-tab="search"]',
            popover: {
                title: window.t('tut_search_title', 'Ricerca'),
                description: window.t('tut_search_desc', 'Clicca sulla lente per aprire la ricerca.'),
                side: "bottom",
                align: 'start',
                showButtons: ['close']
            },
            onHighlighted: (el) => attachOnce(el)
        },
        {
            element: '#sidebar-search',
            popover: {
                title: window.t('tut_search_engine_title', 'Cercare nell\'archivio'),
                description: window.t('tut_search_engine_desc', 'La ricerca guarda nei metadati, nei titoli e nelle trascrizioni, e aggiorna i risultati mentre scrivi.'),
                side: "right",
                align: 'start'
            }
        },
        {
            element: '[data-tab="tags"]',
            popover: {
                title: window.t('tut_tags_title', 'Tag'),
                description: window.t('tut_tags_desc', 'Clicca sull\'icona a segnalibro per aprire i tag.'),
                side: "bottom",
                align: 'start',
                showButtons: ['close']
            },
            onHighlighted: (el) => attachOnce(el)
        },
        {
            element: '#sidebar-tags',
            popover: {
                title: window.t('tut_tags_filter_title', 'Filtrare per tag'),
                description: window.t('tut_tags_filter_desc', 'Qui trovi tutte le etichette usate nell\'archivio. Un clic su un tag filtra l\'elenco.'),
                side: "right",
                align: 'start'
            }
        }
    ];

    if (isCloud) {
        steps.push({
            element: '#cloud-status-btn',
            popover: {
                title: window.t('tut_cloud_sync_title', 'Stato della sincronizzazione'),
                description: window.t('tut_cloud_sync_desc', 'Qui vedi in una riga lo stato dell\'archivio remoto: sincronizzato, aggiornamenti in entrata o modifiche locali da inviare. Il clic apre «Controlla aggiornamenti», «Ricevi modifiche», «Invia modifiche» e «Vedi modifiche».'),
                side: "bottom",
                align: 'start'
            }
        });
        steps.push({
            element: '#btn-tab-source-control',
            popover: {
                title: window.t('tut_source_control_title', 'Controllo modifiche'),
                description: window.t('tut_source_control_desc', 'Clicca sull\'icona del Controllo modifiche per vedere che cosa non hai ancora inviato.'),
                side: "bottom",
                align: 'start',
                showButtons: ['close']
            },
            onHighlighted: (el) => attachOnce(el)
        });
        steps.push({
            element: '#sidebar-source-control',
            popover: {
                title: window.t('tut_source_status_title', 'Modifiche da inviare'),
                description: window.t('tut_source_status_desc', 'Qui compaiono le modifiche fatte su questo computer. Prima di sincronizzare puoi rivederle e annullare quelle che non vuoi tenere.'),
                side: "right",
                align: 'start'
            }
        });
        steps.push({
            element: '#btn-tab-history',
            popover: {
                title: window.t('tut_history_title', 'Storico delle versioni'),
                description: window.t('tut_history_desc', 'Clicca qui per vedere le versioni dell\'archivio salvate sul cloud.'),
                side: "bottom",
                align: 'start',
                showButtons: ['close']
            },
            onHighlighted: (el) => attachOnce(el)
        });
        steps.push({
            element: '#sidebar-history',
            popover: {
                title: window.t('tut_history_panel_title', 'Storico'),
                description: window.t('tut_history_panel_desc', 'Da qui sfogli le versioni precedenti dell\'archivio, le apri in sola lettura e puoi ripristinare l\'archivio a una di esse.'),
                side: "right",
                align: 'start'
            }
        });
    } else {
        steps.push({
            element: '#sidebar-cloud-btn',
            popover: {
                title: window.t('tut_cloud_integration_title', 'Condivisione e cloud'),
                description: window.t('tut_cloud_integration_desc', 'Questo archivio è solo locale. Clicca sull\'icona Condivisione in alto a destra per vedere come condividerlo o farne il backup.'),
                side: "bottom",
                align: 'start',
                showButtons: ['close']
            },
            onHighlighted: (el) => {
                stepAC?.abort();
                stepAC = new AbortController();
                const segnale = stepAC.signal;
                el?.addEventListener('click', () => {
                    const inizio = Date.now();
                    const timer = setInterval(() => {
                        const modale = document.getElementById('share-modal');
                        if ((modale && !modale.classList.contains('hidden-tab')) || Date.now() - inizio > 3000) {
                            clearInterval(timer);
                            window.dInstance?.moveNext();
                        }
                    }, 50);
                    segnale.addEventListener('abort', () => clearInterval(timer));
                }, { once: true, signal: segnale });
            }
        });
        steps.push({
            element: '#share-modal .modal-window',
            popover: {
                title: window.t('tut_cloud_panel_title', 'Condividere l\'archivio'),
                description: window.t('tut_share_local_desc', 'Da qui l\'archivio locale diventa condiviso, per lavorare in gruppo, oppure ne attivi il backup su Google Drive. Chiudi la finestra per proseguire.'),
                side: 'left',
                align: 'start',
                showButtons: []
            },
            onHighlighted: () => {
                stepAC?.abort();
                stepAC = new AbortController();
                const modale = document.getElementById('share-modal');
                if (!modale) return;
                if (modale.classList.contains('hidden-tab') && window.apriShareModal) window.apriShareModal();
                const oss = new MutationObserver(() => {
                    if (!modale.classList.contains('hidden-tab')) return;
                    oss.disconnect();
                    setTimeout(() => window.dInstance?.moveNext(), 300);
                });
                oss.observe(modale, { attributes: true, attributeFilter: ['class'] });
                stepAC.signal.addEventListener('abort', () => oss.disconnect());
            },
            onPrevClick: () => {
                if (window.chiudiShareModal) window.chiudiShareModal();
                setTimeout(() => window.dInstance?.movePrevious(), 150);
            }
        });
    }

    steps.push({
        element: 'button[data-on-click="toggleVaultSwitcher"]',
        popover: {
            title: window.t('tut_vaults_title', 'Archivi'),
            description: window.t('tut_vaults_desc', 'Puoi tenere quanti archivi vuoi, separati fra loro. Da questo pulsante passi da uno all\'altro, ne crei di nuovi in locale, ne colleghi uno remoto o entri in un archivio condiviso.'),
            side: "right",
            align: 'start'
        }
    });

    steps.push({
        element: '#btn-scansioni',
        popover: {
            title: window.t('tut_scan_title', 'Dal telefono'),
            description: window.t('tut_scan_desc', 'Qui arrivano le pagine fotografate con ArchiScanner, l\'app per Android, via Wi-Fi o Google Drive. Da questo pannello le assegni a una scheda.'),
            side: "bottom",
            align: 'end'
        }
    });

    steps.push({
        element: '[data-tab="folders"]',
        popover: {
            title: window.t('tut_nav_return_title', 'Torna alle cartelle'),
            description: window.t('tut_nav_return_desc', 'Clicca sull\'icona a forma di cartella per tornare all\'elenco delle schede.'),
            side: "bottom",
            align: 'start',
            showButtons: ['close']
        },
        onHighlightStarted: () => {
            if (window.chiudiCloudModal) window.chiudiCloudModal();
        },
        onHighlighted: (el) => {
            stepAC?.abort();
            stepAC = new AbortController();
            if (el) el.addEventListener('click', () => {
                const vList = document.getElementById('view-list');
                if (vList && vList.classList.contains('hidden-tab') && window.switchTab) {
                    window.switchTab('list');
                }
                setTimeout(() => window.dInstance?.moveNext(), 150);
            }, { once: true, signal: stepAC.signal });
        }
    });

    steps.push({
        element: '#btn-vista-tabella',
        popover: {
            title: window.t('tut_sort_title', 'Ordinamento e tabella'),
            description: window.t('tut_sort_desc', 'L\'elenco si ordina per segnatura, per un campo del tipo di documento, per data di modifica o per numero di allegati. Questo comando alterna la griglia di schede alla tabella: lì ogni intestazione di colonna ordina, e le colonne visibili si scelgono per tipo di documento.'),
            side: "bottom",
            align: 'end'
        }
    });

    steps.push({
        element: '#btn-filtri',
        popover: {
            title: window.t('tut_filters_title', 'Filtri e ricerche salvate'),
            description: window.t('tut_filters_desc', 'Oltre alla ricerca testuale puoi restringere l\'elenco per tipo di documento, sottocartelle, data di modifica, presenza di allegati o di trascrizione. La ricerca accetta anche campo:valore (per esempio notaio:rossi). Una combinazione di filtri si salva con un nome e si richiama in seguito.'),
            side: "bottom",
            align: 'end'
        }
    });

    steps.push({
        element: '#context-overflow-slot button',
        popover: {
            title: window.t('tut_palette_title', 'Comandi rapidi'),
            description: window.t('tut_palette_desc', 'Ctrl+K apre l\'elenco dei comandi: da un unico campo raggiungi una scheda, una cartella, una nuova scheda di un tipo preciso o qualunque altra azione, compresa la Concordanza, che elenca ogni occorrenza di una parola nelle trascrizioni con il suo contesto. Il tasto ? mostra tutte le scorciatoie. Entrambi sono anche in questo menu.'),
            side: "bottom",
            align: 'end',
            onNextClick: conUnaScheda
        }
    });

    steps.push({
        element: SCHEDA_RESA,
        popover: {
            title: window.t('tut_bulk_title', 'Azioni su più schede'),
            description: window.t('tut_bulk_desc', 'Ctrl+clic e Maiusc+clic selezionano più schede; Ctrl+A prende tutti i risultati del filtro, anche delle pagine successive. Il menu del tasto destro applica l\'azione a tutta la selezione: spostare in una cartella, cambiare tipo di documento, aggiungere o togliere tag, sostituire testo in un campo. Prima di confermare vedi quante schede cambiano, e puoi annullare.'),
            side: 'bottom',
            align: 'start',
            onNextClick: conUnaScheda
        }
    });

    steps.push({
        element: '.tutorial-modifica-btn',
        popover: {
            title: window.t('tut_card_edit_title', 'Aprire una scheda'),
            description: window.t('tut_card_edit_desc', 'Il pulsante "Modifica" della scheda selezionata apre i suoi metadati.'),
            side: "bottom",
            align: 'start',
            showButtons: ['close']
        },
        onHighlighted: (el) => attachOnce(el)
    });

    steps.push({
        element: '#view-add',
        popover: {
            title: window.t('tut_editor_title', 'Modulo della scheda'),
            description: window.t('tut_editor_desc', 'Qui compili i campi della scheda e gestisci i suoi allegati. Le date si scrivono come nel documento, anche in forma latina: sotto il campo leggi la data che ArchiView ha capito e scegli lo stile di datazione. I comandi di salvataggio restano sempre visibili. La freccia in alto a sinistra riporta all\'archivio.'),
            side: "left",
            align: 'start',
            showButtons: ['close']
        },
        onHighlighted: () => {
            setTimeout(() => {
                const main = document.querySelector('main');
                if (main) main.scrollTo({ top: 0, behavior: window.comportamentoScroll() });
            }, 50);
            stepAC?.abort();
            stepAC = new AbortController();
            const backBtn = document.getElementById('btn-back-to-list');
            if (backBtn) backBtn.addEventListener('click', () => setTimeout(conUnaScheda, 150), { once: true, signal: stepAC.signal });
        },
        onPrevClick: () => {
            const vList = document.getElementById('view-list');
            if (vList && vList.classList.contains('hidden-tab') && window.switchTab) {
                window.switchTab('list');
            }
            setTimeout(() => window.dInstance?.movePrevious(), 150);
        }
    });

    steps.push({
        element: '.tutorial-trascrivi-btn',
        popover: {
            title: window.t('tut_transcribe_title', 'Trascrizione'),
            description: window.t('tut_transcribe_desc', 'Ora clicca su "Trascrivi" per aprire l\'ambiente di trascrizione.'),
            side: "bottom",
            align: 'start',
            showButtons: ['close']
        },
        onHighlighted: (el) => attachOnce(el, 200),
        onPrevClick: () => {
            if (window.switchTab) window.switchTab('add');
            setTimeout(() => window.dInstance?.movePrevious(), 150);
        }
    });

    steps.push({
        element: '#trascrizione-allegato-panel:not(.hidden-tab)',
        popover: {
            title: window.t('tut_viewer_title', 'Il visore delle immagini'),
            description: window.t('tut_viewer_desc', 'Nel visore puoi ingrandire (rotella o tasti + e −), spostare l\'immagine, ruotarla di 90° (tasto R) e adattarla alla pagina o alla larghezza. Luminosità, contrasto e negativo aiutano con le scritture difficili. Alt+← e Alt+→ passano da un allegato all\'altro della scheda.'),
            side: "right",
            align: 'start'
        },
        onPrevClick: () => {
            const vList = document.getElementById('view-list');
            if (vList && vList.classList.contains('hidden-tab') && window.switchTab) {
                window.switchTab('list');
            }
            setTimeout(() => window.dInstance?.movePrevious(), 150);
        }
    });

    steps.push({
        element: '#view-trascrizione',
        popover: {
            title: window.t('tut_transcribe_env_title', 'Ambiente di trascrizione'),
            description: window.t('tut_transcribe_env_desc', '«Fonte», «Affiancate» e «Testo» scelgono che cosa vedere. Il testo si salva da solo dopo una breve pausa e a ogni cambio di carta; «Annulla modifiche» lo riporta a com\'era all\'apertura o all\'ultimo Ctrl+S. Con «Formule e abbreviazioni» scrivi una tua sigla, premi Tab e compare il testo esteso. La freccia in alto a sinistra riporta all\'archivio.'),
            side: "over",
            align: 'start',
            showButtons: ['close']
        },
        onHighlighted: () => {
            stepAC?.abort();
            stepAC = new AbortController();
            const backBtn = document.getElementById('btn-back-to-list-trasc');
            if (backBtn) backBtn.addEventListener('click', () => setTimeout(() => window.dInstance?.moveNext(), 150), { once: true, signal: stepAC.signal });
        },
        onPrevClick: () => {
            setTimeout(() => window.dInstance?.movePrevious(), 150);
        }
    });

    steps.push({
        element: '#sidebar',
        popover: {
            title: window.t('tut_context_menu_title', 'Il tasto destro'),
            description: window.t('tut_context_menu_desc', 'Il tasto destro su schede, cartelle e archivi apre un menu con esportazione, duplicazione, eliminazione e le altre azioni.'),
            side: "right",
            align: 'start'
        },
        onHighlightStarted: () => {
            return new Promise<void>((resolve) => {
                if (window.switchTab) {
                    window.switchTab('list');
                    setTimeout(resolve, 100);
                } else {
                    resolve();
                }
            });
        }
    });

    steps.push({
        element: 'body',
        popover: {
            title: window.t('tut_done_title', 'Fatto'),
            description: window.t('tut_done_desc', 'Puoi rifare questa visita quando vuoi dall\'icona (?).'),
            side: "over",
            align: 'start'
        }
    });

    window.dInstance = driverObj({
        showProgress: true,
        allowClose: false,
        onCloseClick: chiudi,
        showButtons: ['next', 'close'],
        progressText: window.t('tut_progress', '{{current}} di {{total}}'),
        onPopoverRender: (popover) => {
            if (popover.closeButton) {
                popover.closeButton.style.display = 'block';
            }
        },
        onDestroyStarted: chiudi,
        onDestroyed: () => { if (tornaInTabella) window.cambiaVistaLista('tabella'); },
        steps: steps,
        nextBtnText: window.t('tut_btn_next', 'Avanti'),
        prevBtnText: window.t('tut_btn_prev', 'Indietro'),
        doneBtnText: window.t('tut_btn_done', 'Fine')
    });

    window.dInstance.drive();

    if (window.apiSettings) {
        try {
            const settings = await window.apiSettings.get();
            if (!settings.tutorialCompleted) {
                await window.apiSettings.patch({ tutorialCompleted: true });
            }
        } catch (e) {
            console.error("Errore persistenza tutorialCompleted:", e);
        }
    }
};
