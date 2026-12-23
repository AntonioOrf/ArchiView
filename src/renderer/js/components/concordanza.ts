(function() {
    const RE_PAROLA = /[\p{L}\p{M}\p{N}()[\]]+/gu;

    let righe: any[] = [];
    let esito: any = null;
    let sequenza = 0;
    let attesa: any = null;
    let scorrimento = 0;

    const T = (chiave, testo, ...valori) => valori.reduce((s, v, i) => s.replace('{var' + i + '}', () => String(v)), window.t(chiave, testo)) as string;
    const el = (id) => document.getElementById(id) as HTMLInputElement;

    function datiScheda(m) {
        const tipo = appData.tipiDocumento.find(t => t.id === (m.tipoDocumento || 'manoscritto'));
        const campo = window.Model.campiDellaScheda(m, tipo, window.CONFIG_CAMPI, appData)
            .find(d => d.tipo === 'date' && String(m[d.id] ?? '').trim());
        return {
            m,
            data: campo ? String(m[campo.id]) : '',
            chiaveData: campo ? window.DataStorica.chiaveOrdinamento(m[campo.id], window.Model.stileData(appData, m, campo.id)) : null
        };
    }

    function nomeCarta(m, r) {
        if (r.pagina) return T('conc_page', 'p. {var0}', r.pagina);
        const a = m.allegati && m.allegati[r.carta];
        if (!a) return '';
        return a.originalName || (a.tipo === 'pdf' ? 'PDF ' : window.t('attachment_image', 'Immagine') + ' ') + (r.carta + 1);
    }

    function prepara(lista) {
        const schede = new Map(appData.manoscritti.map(m => [String(m.id), m]));
        const cache = new Map();
        const out: any[] = [];
        for (const r of lista) {
            const m = schede.get(String(r.schedaId));
            if (!m) continue;
            if (!cache.has(m)) cache.set(m, datiScheda(m));
            out.push(Object.assign({
                r,
                dove: [m.segnatura, nomeCarta(m, r)].filter(Boolean).join(', '),
                dopo: window.normalizzaTesto((r.dopo.match(RE_PAROLA) || [''])[0]),
                prima: window.normalizzaTesto((r.prima.match(RE_PAROLA) || ['']).pop())
            }, cache.get(m)));
        }
        return out;
    }

    function confronta(ordine) {
        const perPosizione = (a, b) => window.confrontaNaturale(a.m.segnatura, b.m.segnatura) || a.r.carta - b.r.carta || a.r.pagina - b.r.pagina;
        return (a, b) => {
            let primo = 0;
            if (ordine === 'dopo' || ordine === 'prima') primo = window.confrontaNaturale(a[ordine], b[ordine]);
            else if (ordine === 'data') {
                if (a.chiaveData === null || b.chiaveData === null) primo = Number(a.chiaveData === null) - Number(b.chiaveData === null);
                else primo = a.chiaveData - b.chiaveData;
            }
            return primo || perPosizione(a, b);
        };
    }

    function cella(classe, testo) {
        const s = document.createElement('span');
        s.className = classe;
        s.textContent = testo;
        return s;
    }

    function disegna() {
        const frammento = document.createDocumentFragment();
        righe.sort(confronta(el('conc-ordine').value)).forEach((v, i) => {
            const riga = document.createElement('button');
            riga.type = 'button';
            riga.className = 'conc-riga';
            riga.dataset.indice = String(i);
            riga.title = window.t('conc_open', 'Apri la carta');
            const prima = cella('conc-testo conc-prima', '');
            const bdi = document.createElement('bdi');
            bdi.textContent = v.r.prima;
            prima.appendChild(bdi);
            const dove = cella('conc-dove', v.dove);
            riga.append(prima, cella('conc-trovata', v.r.parola), cella('conc-testo', v.r.dopo), dove, cella('conc-data', v.data));
            frammento.appendChild(riga);
        });
        el('conc-righe').replaceChildren(frammento);
    }

    function stato(centro, piede) {
        el('conc-stato').textContent = centro;
        el('conc-conteggio').textContent = piede;
    }

    function riassunto() {
        if (!esito) return stato(window.t('conc_empty', 'Scrivi una parola per cercarla in tutte le trascrizioni.'), '');
        if (!esito.ok) return stato(T('conc_error', 'Ricerca non riuscita: {var0}', esito.error || ''), '');
        if (!esito.totale) return stato(window.t('conc_none', 'Nessuna trascrizione contiene questa parola.'), '');
        if (esito.totale > esito.righe.length) return stato('', T('conc_limit', 'Mostrate le prime {var0} di {var1} occorrenze', esito.righe.length, esito.totale));
        const occorrenze = esito.totale === 1 ? window.t('conc_one_occ', '1 occorrenza') : T('conc_many_occ', '{var0} occorrenze', esito.totale);
        const schede = esito.schede === 1 ? window.t('conc_one_rec', '1 scheda') : T('conc_many_rec', '{var0} schede', esito.schede);
        stato('', T('conc_count', '{var0} in {var1}', occorrenze, schede));
    }

    async function cerca() {
        clearTimeout(attesa);
        const mia = ++sequenza;
        const testo = el('conc-parola').value.trim();
        let risposta: any = null;
        if (testo) {
            stato('', window.t('conc_searching', 'Ricerca in corso…'));
            try {
                await window.salvaTestoTrascrizioneOra();
                await window.flushSalvataggio();
                risposta = await window.apiBrowser.concordanza({ testo, inizio: el('conc-inizio').checked });
            } catch (e: any) {
                risposta = { ok: false, error: e.message || String(e) };
            }
            if (mia !== sequenza) return;
        }
        esito = risposta;
        righe = esito && esito.ok ? prepara(esito.righe) : [];
        disegna();
        riassunto();
    }

    function programma() {
        clearTimeout(attesa);
        sequenza++;
        el('conc-scorre').scrollTop = 0;
        attesa = setTimeout(cerca, 250);
    }

    async function apriRiga(e) {
        const riga = (e.target as Element).closest<HTMLElement>('.conc-riga');
        if (!riga) return;
        const r = righe[Number(riga.dataset.indice)].r;
        window.chiudiConcordanza();
        if (!(await window.apriTrascrizioneSuCarta(r.schedaId, r.carta, r.pagina || undefined, r.parola, r.salto))) window.apriConcordanza();
    }

    window.apriConcordanza = function(parola?: string) {
        const modale = el('concordanza-modal');
        if (!modale) return;
        if (parola !== undefined) {
            el('conc-parola').value = parola;
            scorrimento = 0;
        }
        el('conc-sottotitolo').textContent = T('conc_subtitle', '{var0}, tutte le trascrizioni', String(window.nomeArchivioCorrente()).replace(/_ArchiView$/, ''));
        modale.classList.remove('hidden-tab');
        el('conc-scorre').scrollTop = scorrimento;
        setTimeout(() => el('conc-parola').focus({ preventScroll: true }), 0);
        cerca();
    };

    window.chiudiConcordanza = function() {
        const modale = el('concordanza-modal');
        if (!modale || modale.classList.contains('hidden-tab')) return;
        scorrimento = el('conc-scorre').scrollTop;
        clearTimeout(attesa);
        sequenza++;
        modale.classList.add('hidden-tab');
    };

    document.addEventListener('DOMContentLoaded', () => {
        if (document.getElementById('concordanza-modal')) return;
        const html = `
    <div id="concordanza-modal" class="modal-overlay hidden-tab">
        <div class="modal-window conc-finestra" role="dialog" aria-modal="true" aria-labelledby="conc-titolo">
            <div class="conc-testa">
                <button type="button" data-on-click="chiudiConcordanza" data-modal-cancel class="btn btn-ghost btn-icon shrink-0" data-i18n-title="tooltip_back" data-i18n-aria-label="tooltip_back" title="Indietro" aria-label="Indietro">
                    <i data-lucide="arrow-left" class="w-5 h-5"></i>
                </button>
                <div class="min-w-0">
                    <h2 id="conc-titolo" class="modal-title" data-i18n="conc_title">Concordanza</h2>
                    <p id="conc-sottotitolo" class="modal-sottotitolo" translate="no"></p>
                </div>
            </div>
            <div class="conc-barra">
                <label><span data-i18n="conc_word">Parola</span> <input type="text" id="conc-parola" class="form-input" autocomplete="off" spellcheck="false" maxlength="200"></label>
                <label><input type="checkbox" id="conc-inizio"> <span data-i18n="conc_prefix">Tutte le parole che iniziano così</span></label>
                <label class="conc-ordina"><span data-i18n="conc_sort">Ordina per</span>
                    <select id="conc-ordine" class="form-input">
                        <option value="dopo" data-i18n="conc_sort_next">parola che segue</option>
                        <option value="prima" data-i18n="conc_sort_prev">parola che precede</option>
                        <option value="data" data-i18n="conc_sort_date">data</option>
                        <option value="segnatura" data-i18n="conc_sort_mark">segnatura</option>
                    </select>
                </label>
            </div>
            <div id="conc-scorre" class="conc-scorre custom-scroll">
                <div class="conc-tabella">
                    <div class="conc-riga conc-intestazione" aria-hidden="true">
                        <span class="conc-prima" data-i18n="conc_before">Prima</span>
                        <span class="conc-centro" data-i18n="conc_word">Parola</span>
                        <span data-i18n="conc_after">Dopo</span>
                        <span data-i18n="conc_mark_leaf">Segnatura e carta</span>
                        <span data-i18n="conc_date">Data</span>
                    </div>
                    <div id="conc-righe"></div>
                    <p id="conc-stato" class="conc-stato" aria-live="polite"></p>
                </div>
            </div>
            <div id="conc-conteggio" class="conc-piede" aria-live="polite"></div>
        </div>
    </div>
        `;
        document.body.insertAdjacentHTML('beforeend', html);
        el('conc-parola').addEventListener('input', programma);
        el('conc-inizio').addEventListener('change', () => { el('conc-scorre').scrollTop = 0; cerca(); });
        el('conc-ordine').addEventListener('change', () => { el('conc-scorre').scrollTop = 0; disegna(); });
        el('conc-righe').addEventListener('click', apriRiga);
        if (window.applicaTraduzioniHtml) window.applicaTraduzioniHtml();
        if (window.lucide) lucide.createIcons({ nodes: [document.getElementById('concordanza-modal')] });
    });
})();
