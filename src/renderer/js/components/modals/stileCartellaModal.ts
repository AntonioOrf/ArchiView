(function() {
    let cartellaScelta = '';

    const elemento = (id: string) => document.getElementById(id) as HTMLElement;
    const selectStile = () => document.getElementById('stile-cartella-select') as HTMLSelectElement;

    function contaImpatto(cartella: string, stile: string): { cambiano: number; totale: number } {
        const prova = { stiliCartelle: { ...(appData.stiliCartelle || {}) } };
        window.Model.impostaStileCartella(prova, cartella, stile);
        let cambiano = 0;
        let totale = 0;
        for (const m of appData.manoscritti) {
            if (!m.cartella || !window.cartellaNelSottoalbero(m.cartella, cartella)) continue;
            totale++;
            const tipo = appData.tipiDocumento.find(t => t.id === (m.tipoDocumento || 'manoscritto'));
            const cambia = window.Model.campiDellaScheda(m, tipo, CONFIG_CAMPI, appData).some(def => {
                if (def.tipo !== 'date' || !m[def.id]) return false;
                const ora = window.DataStorica.analizza(m[def.id], window.Model.stileData(appData, m, def.id));
                const poi = window.DataStorica.analizza(m[def.id], window.Model.stileData(prova, m, def.id));
                return ora.da !== poi.da || ora.a !== poi.a;
            });
            if (cambia) cambiano++;
        }
        return { cambiano, totale };
    }

    function aggiornaImpatto() {
        const { cambiano, totale } = contaImpatto(cartellaScelta, selectStile().value);
        const frase = cambiano === 0
            ? window.t('folder_style_impact_none', 'Nessuna scheda cambia data.')
            : cambiano === 1
                ? window.t('folder_style_impact_one', '1 scheda su {var1} cambia data nell\'ordine cronologico e nei filtri.')
                : window.t('folder_style_impact_many', '{var0} schede su {var1} cambiano data nell\'ordine cronologico e nei filtri.');
        elemento('stile-cartella-impatto').textContent = frase.replace('{var0}', String(cambiano)).replace('{var1}', String(totale));
    }

    async function applicaStile(cartella: string, stile: string) {
        window.Model.impostaStileCartella(appData, cartella, stile);
        await window.Store.commit();
        window.aggiornaLettureDate();
    }

    async function conferma() {
        const cartella = cartellaScelta;
        const nuovo = selectStile().value;
        const prima = (appData.stiliCartelle && appData.stiliCartelle[cartella]) || '';
        window.chiudiStileCartella();
        if (nuovo === prima) return;
        await applicaStile(cartella, nuovo);
        const annullamento = window.gestoreAnnullamento;
        if (annullamento) {
            annullamento.registraAzione(
                window.t('undo_folder_style', 'Stile di datazione di "{var0}"').replace('{var0}', cartella),
                () => applicaStile(cartella, prima),
                () => applicaStile(cartella, nuovo));
        }
        mostraMessaggio(window.t('msg_folder_style_set', 'Stile di datazione della cartella aggiornato.'), 'success',
            annullamento ? () => annullamento.annullaUltimaAzione() : undefined);
    }

    window.apriStileCartella = function(cartella) {
        cartellaScelta = cartella;
        const parti = cartella.split('/');
        const ereditato = window.Model.stileCartella(appData, parti.slice(0, -1).join('/'));
        const select = selectStile();
        select.replaceChildren(new Option(ereditato
            ? window.t('folder_style_inherit', 'Come la cartella superiore ({var0})').replace('{var0}', window.nomeStile(ereditato))
            : window.t('date_style_none', 'Stile non indicato'), ''));
        for (const [valore, nome] of window.opzioniStile()) select.add(new Option(nome, valore));
        select.value = (appData.stiliCartelle && appData.stiliCartelle[cartella]) || '';
        elemento('stile-cartella-percorso').textContent = parti.join(' / ');
        aggiornaImpatto();
        elemento('stile-cartella-modal').classList.remove('hidden-tab');
        select.focus();
    };

    window.chiudiStileCartella = function() {
        elemento('stile-cartella-modal').classList.add('hidden-tab');
    };

    document.addEventListener('DOMContentLoaded', () => {
        if (document.getElementById('stile-cartella-modal')) return;
        const html = `
    <div id="stile-cartella-modal" class="modal-overlay hidden-tab">
        <div class="modal-window max-w-lg">
            <div class="modal-header">
                <div class="min-w-0">
                    <h3 class="modal-title" data-i18n="modal_date_style">Stile di datazione</h3>
                    <p id="stile-cartella-percorso" class="data-stile-nota truncate" translate="no"></p>
                </div>
                <button type="button" id="stile-cartella-chiudi" class="btn btn-ghost btn-icon shrink-0" data-i18n-aria-label="btn_close" aria-label="Chiudi">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>
            <div class="modal-body">
                <label class="form-label" for="stile-cartella-select" data-i18n="folder_style_label">Le date di questa cartella seguono lo stile</label>
                <select id="stile-cartella-select" class="form-input w-full" aria-describedby="stile-cartella-nota"></select>
                <p id="stile-cartella-nota" class="modello-suggerimento mt-1.5" data-i18n="folder_style_note">Vale anche per le sottocartelle. Una scheda può sempre scegliere uno stile diverso.</p>
                <div class="stile-cartella-esito">
                    <p id="stile-cartella-impatto" aria-live="polite"></p>
                    <p class="data-stile-nota" data-i18n="folder_style_text_kept">Il testo delle date resta come l'hai scritto.</p>
                </div>
            </div>
            <div class="modal-footer modal-footer-bar">
                <button type="button" id="stile-cartella-annulla" class="btn btn-secondary"><span data-i18n="btn_cancel">Annulla</span></button>
                <button type="button" id="stile-cartella-applica" class="btn btn-primary"><span data-i18n="btn_apply">Applica</span></button>
            </div>
        </div>
    </div>
        `;
        document.body.insertAdjacentHTML('beforeend', html);
        selectStile().addEventListener('change', aggiornaImpatto);
        elemento('stile-cartella-chiudi').addEventListener('click', () => window.chiudiStileCartella());
        elemento('stile-cartella-annulla').addEventListener('click', () => window.chiudiStileCartella());
        elemento('stile-cartella-applica').addEventListener('click', conferma);
        if (window.applicaTraduzioniHtml) window.applicaTraduzioniHtml();
    });
})();
