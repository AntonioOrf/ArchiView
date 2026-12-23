(function() {
    const elemento = (id: string) => document.getElementById(id) as HTMLElement;
    const campo = (id: string) => document.getElementById(id) as HTMLInputElement;

    async function salva() {
        await window.Store.commit();
        disegna();
    }

    function bottone(classe: string, sigla: string, etichetta: string) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = classe;
        b.title = etichetta;
        b.setAttribute('aria-label', etichetta + ': ' + sigla);
        return b;
    }

    function riga(sigla: string, testo: string) {
        const el = document.createElement('div');
        el.className = 'tag-manager-row formule-riga';

        const nome = document.createElement('span');
        nome.className = 'formule-sigla';
        nome.textContent = sigla;

        const esteso = bottone('formule-testo', sigla, window.t('formulas_edit', 'Modifica il testo'));
        esteso.title = testo;
        esteso.textContent = testo;
        esteso.onclick = () => rinominaInLoco(el, '.formule-testo', testo, async (nuovo) => {
            if (nuovo && window.Model.salvaFormula(appData, sigla, nuovo)) await salva();
            else disegna();
        });

        const elimina = bottone('btn btn-danger-ghost btn-icon shrink-0', sigla, window.t('formulas_delete', 'Elimina la sigla'));
        elimina.innerHTML = '<i data-lucide="trash-2" class="w-4 h-4"></i>';
        elimina.onclick = async () => {
            if (!window.Model.eliminaFormula(appData, sigla)) return;
            await salva();
            campo('formule-sigla').focus();
            registraAnnullabile(
                window.t('formulas_undo', 'Eliminazione della sigla «{var0}»').replace('{var0}', () => sigla),
                window.t('formulas_deleted', 'Sigla «{var0}» eliminata.').replace('{var0}', () => sigla),
                async () => {
                    window.Model.salvaFormula(appData, sigla, testo);
                    await salva();
                });
        };

        el.append(nome, esteso, elimina);
        return el;
    }

    function disegna() {
        const lista = elemento('formule-lista');
        const formule = appData.formule || {};
        const sigle = Object.keys(formule).sort(window.confrontaNaturale);
        lista.replaceChildren(...sigle.map(s => riga(s, formule[s])));
        elemento('formule-testa').classList.toggle('hidden', !sigle.length);
        elemento('formule-vuoto').classList.toggle('hidden', !!sigle.length);
        if (window.lucide) lucide.createIcons({ nodes: [lista] });
    }

    async function aggiungi(e: Event) {
        e.preventDefault();
        const sigla = campo('formule-sigla').value.trim();
        const testo = campo('formule-esteso').value.trim();
        const errore = elemento('formule-errore');
        if (!sigla || !testo) {
            errore.textContent = window.t('formulas_err_empty', 'Scrivi la sigla e il testo esteso.');
            return;
        }
        if (Object.hasOwn(appData.formule || {}, sigla)) {
            errore.textContent = window.t('formulas_err_exists', 'La sigla «{var0}» esiste già.').replace('{var0}', () => sigla);
            return;
        }
        if (!window.Model.salvaFormula(appData, sigla, testo)) return;
        errore.textContent = '';
        (elemento('formule-nuova') as HTMLFormElement).reset();
        campo('formule-sigla').focus();
        await salva();
    }

    window.apriFormule = function() {
        (elemento('formule-nuova') as HTMLFormElement).reset();
        elemento('formule-errore').textContent = '';
        disegna();
        elemento('formule-modal').classList.remove('hidden-tab');
        setTimeout(() => campo('formule-sigla').focus(), 0);
    };

    window.chiudiFormule = function() {
        elemento('formule-modal').classList.add('hidden-tab');
    };

    document.addEventListener('DOMContentLoaded', () => {
        if (document.getElementById('formule-modal')) return;
        const html = `
    <div id="formule-modal" class="modal-overlay hidden-tab">
        <div class="modal-window max-w-2xl">
            <div class="modal-header">
                <div class="min-w-0">
                    <h3 class="modal-title" data-i18n="formulas_title">Formule e abbreviazioni</h3>
                    <p class="data-stile-nota" data-i18n="formulas_hint">Nella trascrizione scrivi la sigla e premi Tab. L'elenco vale per tutto l'archivio.</p>
                </div>
                <button type="button" id="formule-chiudi-x" class="btn btn-ghost btn-icon shrink-0" data-i18n-aria-label="btn_close" aria-label="Chiudi">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>
            <div class="modal-body">
                <div id="formule-testa" class="formule-testa">
                    <span data-i18n="formulas_short">Sigla</span>
                    <span data-i18n="formulas_full">Testo esteso</span>
                </div>
                <div id="formule-lista" class="tag-manager-list"></div>
                <p id="formule-vuoto" class="modello-suggerimento" data-i18n="formulas_empty">Nessuna sigla. Aggiungine una qui sotto: per esempio «ppt» per «presentibus testibus».</p>
                <form id="formule-nuova" class="formule-nuova" novalidate>
                    <div>
                        <label class="form-label" for="formule-sigla" data-i18n="formulas_new">Nuova sigla</label>
                        <input id="formule-sigla" type="text" class="form-input w-full formule-sigla" maxlength="40" autocomplete="off" spellcheck="false" aria-describedby="formule-errore">
                    </div>
                    <div>
                        <label class="form-label" for="formule-esteso" data-i18n="formulas_full">Testo esteso</label>
                        <input id="formule-esteso" type="text" class="form-input w-full" maxlength="2000" autocomplete="off" spellcheck="false" aria-describedby="formule-errore">
                    </div>
                    <button type="submit" class="btn btn-primary" data-i18n="formulas_add">Aggiungi</button>
                </form>
                <p id="formule-errore" class="campo-errore mt-1.5" aria-live="polite"></p>
            </div>
            <div class="modal-footer modal-footer-bar">
                <button type="button" id="formule-chiudi" class="btn btn-secondary" data-i18n="btn_close">Chiudi</button>
            </div>
        </div>
    </div>
        `;
        document.body.insertAdjacentHTML('beforeend', html);
        campo('formule-sigla').addEventListener('input', (e) => {
            const input = e.target as HTMLInputElement;
            if (/\s/.test(input.value)) input.value = input.value.replace(/\s+/g, '');
        });
        elemento('formule-nuova').addEventListener('submit', aggiungi);
        elemento('formule-chiudi').addEventListener('click', () => window.chiudiFormule());
        elemento('formule-chiudi-x').addEventListener('click', () => window.chiudiFormule());
        if (window.applicaTraduzioniHtml) window.applicaTraduzioniHtml();
    });
})();
