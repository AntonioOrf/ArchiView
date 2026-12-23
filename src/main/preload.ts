const { contextBridge, ipcRenderer, webUtils } = require('electron');

const percorsiDaFile = new Set<string>();

const apiBrowser = {
    leggiDati: () => ipcRenderer.invoke('leggi-dati'),
    salvaDati: (dati, percorsoArchivio) => ipcRenderer.invoke('salva-dati', dati, percorsoArchivio),
    leggiDatiBase: () => ipcRenderer.invoke('leggi-dati-base'),
    salvaDatiBase: (dati, percorsoArchivio) => ipcRenderer.invoke('salva-dati-base', dati, percorsoArchivio),
    onDatabaseModificatoEsterno: (callback) => ipcRenderer.on('database-modificato-esterno', () => callback()),
    onInviteUrl: (callback) => ipcRenderer.on('handle-invite-url', (event, url) => callback(url)),
    prendiUrlInvito: () => ipcRenderer.invoke('prendi-url-invito'),
    
    salvaAllegato: (filePath, documentoId) => ipcRenderer.invoke('salva-allegato', filePath, documentoId, percorsiDaFile.has(filePath)),
    onAllegatoScaricato: (callback) => ipcRenderer.on('allegato-scaricato', (event, fileName) => callback(fileName)),
    verificaHashAllegato: (fileName, expectedHash) => ipcRenderer.invoke('verifica-hash-allegato', fileName, expectedHash),
    mostraCartellaAllegato: (fileName) => ipcRenderer.invoke('mostra-cartella-allegato', fileName),
    getAllegatoPath: (fileName) => ipcRenderer.invoke('get-allegato-path', fileName),
    pdfAllegatoInfo: (fileName) => ipcRenderer.invoke('pdf-allegato-info', fileName),
    pdfAllegatoIntervallo: (fileName, inizio, fine) => ipcRenderer.invoke('pdf-allegato-intervallo', fileName, inizio, fine),
    getPathForFile: (file) => {
        const percorso = webUtils.getPathForFile(file);
        percorsiDaFile.add(percorso);
        return percorso;
    },
    
    onRequestClose: (callback) => ipcRenderer.on('request-close', () => callback()),
    confirmClose: () => ipcRenderer.send('confirm-close'),

    getPerfMode: () => ipcRenderer.invoke('get-perf-mode'),
    setPerfMode: (lowPerf) => ipcRenderer.invoke('set-perf-mode', lowPerf),

    getWorkspacePath: () => ipcRenderer.invoke('get-workspace-path'),
    getVaultConfig: () => ipcRenderer.invoke('get-vault-config'),
    setVaultType: (payload) => ipcRenderer.invoke('set-vault-type', payload),
    saveHubConfig: (config) => ipcRenderer.invoke('save-hub-config', config),
    loadHubConfig: () => ipcRenderer.invoke('load-hub-config'),
    disconnectHub: () => ipcRenderer.invoke('disconnect-hub'),
    syncHubAttachments: () => ipcRenderer.invoke('hub-sync-attachments'),
    hubCreateRepo: (name, database) => ipcRenderer.invoke('hub-create-repo', name, database),
    hubPull: (ifVersionNot) => ipcRenderer.invoke('hub-pull', ifVersionNot),
    hubPush: (parentVersion, database) => ipcRenderer.invoke('hub-push', parentVersion, database),
    hubVersions: () => ipcRenderer.invoke('hub-versions'),
    hubVersion: (n) => ipcRenderer.invoke('hub-version', n),
    hubRole: () => ipcRenderer.invoke('hub-role'),
    hubInvite: (label, nomeArchivio) => ipcRenderer.invoke('hub-invite', label, nomeArchivio),
    hubMembers: () => ipcRenderer.invoke('hub-members'),
    hubRevokeMember: (memberId) => ipcRenderer.invoke('hub-revoke-member', memberId),
    hubJoin: (code, basePath) => ipcRenderer.invoke('hub-join', code, basePath),
    hubRealtimeAuth: (socketId, channel) => ipcRenderer.invoke('hub-realtime-auth', socketId, channel),
    getRecentWorkspaces: () => ipcRenderer.invoke('get-recent-workspaces'),
    loadTutorialWorkspace: () => ipcRenderer.invoke('load-tutorial-workspace'),
    openRecentWorkspace: (folderPath) => ipcRenderer.invoke('open-recent-workspace', folderPath),
    ricollegaArchivioRecente: (vecchioPercorso, titolo) => ipcRenderer.invoke('ricollega-archivio-recente', vecchioPercorso, titolo),
    changeWorkspace: (title?) => ipcRenderer.invoke('change-workspace', title),
    getDocumentsPath: () => ipcRenderer.invoke('get-documents-path'),
    apriCartellaWorkspace: () => ipcRenderer.invoke('apri-cartella-workspace'),
    selectBaseDirectory: (title) => ipcRenderer.invoke('select-base-directory', title),
    createWorkspaceInPath: (basePath, name, config) => ipcRenderer.invoke('create-workspace-in-path', basePath, name, config),
    cloneWorkspaceHub: (basePath, folderName, hubConfig, database) => ipcRenderer.invoke('clone-workspace-hub', basePath, folderName, hubConfig, database),
    exportWorkspaceZip: (title) => ipcRenderer.invoke('export-workspace-zip', title),
    exportZip: (ids, title?) => ipcRenderer.invoke('export-zip', ids, title),
    exportCsv: (ids, opzioni) => ipcRenderer.invoke('export-csv', ids, opzioni),
    importZip: (title) => ipcRenderer.invoke('import-zip', title),
    onImportZipAvanzamento: (callback) => {
        const h = (event, dati) => callback(dati);
        ipcRenderer.on('import-zip-avanzamento', h);
        return () => ipcRenderer.removeListener('import-zip-avanzamento', h);
    },
    crossArchiveArchivi: () => ipcRenderer.invoke('cross-archive-archivi'),
    crossArchiveSearch: (richiesta) => ipcRenderer.invoke('cross-archive-search', richiesta),
    concordanza: (richiesta) => ipcRenderer.invoke('concordanza-cerca', richiesta),
    crossArchiveGet: (archivioId, schedaId) => ipcRenderer.invoke('cross-archive-get', archivioId, schedaId),
    crossArchiveAllegato: (archivioId, schedaId, posizione) => ipcRenderer.invoke('cross-archive-allegato', archivioId, schedaId, posizione),
    crossArchiveCopiaAllegati: (archivioId, schedaId, posizioni, prefisso) => ipcRenderer.invoke('cross-archive-copia-allegati', archivioId, schedaId, posizioni, prefisso),
    onCrossArchiveCopiaProgresso: (callback) => {
        const h = (event, dati) => callback(dati);
        ipcRenderer.on('cross-archive-copia-progresso', h);
        return () => ipcRenderer.removeListener('cross-archive-copia-progresso', h);
    },
    importCsvLeggi: (titolo) => ipcRenderer.invoke('import-csv-leggi', titolo),
    printPdf: (ids, opzioni) => ipcRenderer.invoke('print-pdf', ids, opzioni),
    printDirect: (ids, opzioni) => ipcRenderer.invoke('print-direct', ids, opzioni),
    exportTranscript: (ids, opzioni) => ipcRenderer.invoke('export-transcript', ids, opzioni),
    exportCitations: (ids, opzioni) => ipcRenderer.invoke('export-citations', ids, opzioni),
    duplicaAllegati: (voci) => ipcRenderer.invoke('duplica-allegati', voci),
    deleteVaultLocal: (path) => ipcRenderer.invoke('delete-vault-local', path),
    
    checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
    apriLinkEsterno: (url) => ipcRenderer.invoke('apri-link-esterno', url),
    getVersion: () => ipcRenderer.invoke('get-version'),
    inviaSegnalazione: (payload) => ipcRenderer.invoke('invia-segnalazione', payload),
    onExportProgress: (callback) => ipcRenderer.on('export-progress', (event, progress) => callback(progress)),
    
    downloadUpdate: () => ipcRenderer.invoke('download-update'),
    installUpdate: () => ipcRenderer.invoke('install-update'),
    onUpdateProgress: (callback) => ipcRenderer.on('update-progress', (event, progressObj) => callback(progressObj)),
    onUpdateDownloaded: (callback) => ipcRenderer.on('update-downloaded', () => callback()),
    onUpdateError: (callback) => ipcRenderer.on('update-error', (event, payload) => callback(payload))
};
contextBridge.exposeInMainWorld('apiBrowser', apiBrowser);

const apiOcr = {
    lingue: () => ipcRenderer.invoke('ocr-lingue'),
    installaLingua: (codice) => ipcRenderer.invoke('ocr-installa-lingua', codice),
    rimuoviLingua: (codice) => ipcRenderer.invoke('ocr-rimuovi-lingua', codice),
    esegui: (opzioni) => ipcRenderer.invoke('ocr-esegui', opzioni),
    annulla: () => ipcRenderer.invoke('ocr-annulla'),
    stato: () => ipcRenderer.invoke('ocr-stato'),
    pdfInizia: (nomeSuggerito, titolo) => ipcRenderer.invoke('ocr-pdf-inizia', nomeSuggerito, titolo),
    pdfConcludi: (scarta) => ipcRenderer.invoke('ocr-pdf-concludi', scarta),
    onProgress: (callback) => ipcRenderer.on('ocr-progress', (event, dati) => callback(dati))
};
contextBridge.exposeInMainWorld('apiOcr', apiOcr);

const apiSicurezza = {
    cestinoElenca: () => ipcRenderer.invoke('cestino-elenca'),
    cestinoAggiungi: (records, da) => ipcRenderer.invoke('cestino-aggiungi', records, da),
    cestinoPrendi: (ids) => ipcRenderer.invoke('cestino-prendi', ids),
    cestinoElimina: (ids) => ipcRenderer.invoke('cestino-elimina', ids),
    cestinoSvuota: () => ipcRenderer.invoke('cestino-svuota'),
    snapshotElenca: () => ipcRenderer.invoke('snapshot-elenca'),
    snapshotCrea: (motivo) => ipcRenderer.invoke('snapshot-crea', motivo),
    snapshotCarica: (nome) => ipcRenderer.invoke('snapshot-carica', nome),
    snapshotElimina: (nome) => ipcRenderer.invoke('snapshot-elimina', nome),
    storiaRecord: (id) => ipcRenderer.invoke('snapshot-storia-record', id)
};
contextBridge.exposeInMainWorld('apiSicurezza', apiSicurezza);

const apiIiif = {
    leggiManifest: (url) => ipcRenderer.invoke('iiif-leggi-manifest', url),
    materializza: (richieste) => ipcRenderer.invoke('iiif-materializza', richieste),
    annulla: () => ipcRenderer.invoke('iiif-annulla'),
    stato: () => ipcRenderer.invoke('iiif-stato'),
    onProgress: (callback) => ipcRenderer.on('iiif-progress', (event, dati) => callback(dati))
};
contextBridge.exposeInMainWorld('apiIiif', apiIiif);

const apiAuthority = {
    cerca: (nome, lingua) => ipcRenderer.invoke('authority-cerca', nome, lingua),
    dettagli: (id) => ipcRenderer.invoke('authority-dettagli', id)
};
contextBridge.exposeInMainWorld('apiAuthority', apiAuthority);

const apiScanner = {
    riceviDaDrive: (riprova) => ipcRenderer.invoke('scanner-ricevi-drive', riprova === true),
    elenca: () => ipcRenderer.invoke('scanner-elenca'),
    miniatura: (id, file) => ipcRenderer.invoke('scanner-miniatura', id, file),
    assegna: (id, schedaId, opzioni) => ipcRenderer.invoke('scanner-assegna', id, schedaId, opzioni),
    togli: (id) => ipcRenderer.invoke('scanner-togli', id),
    pubblicaSchede: (schede, cartelle) => ipcRenderer.invoke('scanner-pubblica-schede', schede, cartelle),
    controllaDrive: () => ipcRenderer.invoke('scanner-controlla-drive'),
    scartaDaDrive: (id) => ipcRenderer.invoke('scanner-scarta-drive', id),
    importaParcheggio: (nome) => ipcRenderer.invoke('scanner-parcheggio-importa', nome),
    avviaWifi: () => ipcRenderer.invoke('scanner-wifi-avvia'),
    fermaWifi: () => ipcRenderer.invoke('scanner-wifi-ferma'),
    onLottoWifi: (callback) => ipcRenderer.on('scanner-wifi-lotto', (event, id, parcheggiato) => callback(id, parcheggiato === true)),
    onProgress: (callback) => ipcRenderer.on('scanner-progress', (event, dati) => callback(dati))
};
contextBridge.exposeInMainWorld('apiScanner', apiScanner);

const apiFinestre = {
    stacca: (tipo, dati, posizione) => ipcRenderer.invoke('finestra-stacca', tipo, dati, posizione),
    messaggio: (tipo, dati?) => ipcRenderer.invoke('finestra-messaggio', tipo, dati),
    onChiusa: (callback) => ipcRenderer.on('finestra-chiusa', (event, tipo) => callback(tipo)),
    onPosizione: (callback) => ipcRenderer.on('finestra-posizione', (event, tipo, posizione) => callback(tipo, posizione)),
    onZona: (callback) => ipcRenderer.on('finestra-zona', (event, attiva) => callback(attiva)),
    onRichiesta: (callback) => ipcRenderer.on('finestra-richiesta', (event, id, metodo, args) => callback(id, metodo, args)),
    onSvuota: (callback) => ipcRenderer.on('finestra-svuota', (event, id) => callback(id)),
    rispondi: (id, esito) => ipcRenderer.send('finestra-risposta', id, esito),
    dati: () => ipcRenderer.invoke('finestra-dati'),
    richiesta: (metodo, args) => ipcRenderer.invoke('finestra-richiesta', metodo, args),
    riaggancia: () => ipcRenderer.invoke('finestra-riaggancia'),
    onCarica: (callback) => ipcRenderer.on('finestra-carica', (event, dati) => callback(dati)),
    onChiudiRichiesta: (callback) => ipcRenderer.on('finestra-chiudi-richiesta', () => callback())
};
contextBridge.exposeInMainWorld('apiFinestre', apiFinestre);

const apiSettings = {
    get: () => ipcRenderer.invoke('get-settings'),
    patch: (parziale) => ipcRenderer.invoke('patch-settings', parziale),
    onCambiate: (callback) => ipcRenderer.on('impostazioni-cambiate', (event, chiavi) => callback(chiavi)),
    percorsoAllegati: () => ipcRenderer.invoke('percorso-allegati-effettivo'),
    scegliCartellaAllegati: (titolo) => ipcRenderer.invoke('scegli-cartella-allegati', titolo),
    ripristinaCartellaAllegati: () => ipcRenderer.invoke('ripristina-cartella-allegati'),
    rimuoviArchivioRecente: (percorso) => ipcRenderer.invoke('rimuovi-archivio-recente', percorso)
};
contextBridge.exposeInMainWorld('apiSettings', apiSettings);

const apiDrive = {
    auth: (forceLocal?) => ipcRenderer.invoke('drive-auth', forceLocal),
    logout: () => ipcRenderer.invoke('drive-logout'),
    status: () => ipcRenderer.invoke('drive-status'),
    checkAuth: () => ipcRenderer.invoke('drive-check-auth'),
    onStatusUpdated: (callback) => ipcRenderer.on('drive-status-updated', (event, data) => callback(data)),
    listVaults: () => ipcRenderer.invoke('drive-list-vaults'),
    pull: (vaultId) => ipcRenderer.invoke('drive-pull', vaultId),
    sync: (parentTime) => ipcRenderer.invoke('drive-sync', parentTime),
    syncAttachments: () => ipcRenderer.invoke('drive-sync-attachments'),
    checkUpdates: () => ipcRenderer.invoke('drive-check-updates'),
    generateInvite: () => ipcRenderer.invoke('drive-generate-invite'),
    joinInvite: (code, basePath, name) => ipcRenderer.invoke('drive-join-invite', code, basePath, name),
    decodeInvite: (code) => ipcRenderer.invoke('drive-decode-invite', code),
    onSyncProgress: (callback) => ipcRenderer.on('sync-progress', (event, data) => callback(data)),
    pulisciAllegatiOrfani: () => ipcRenderer.invoke('drive-clean-orphans'),
    shareVault: (email) => ipcRenderer.invoke('drive-share-vault', email),
    listPermissions: () => ipcRenderer.invoke('drive-list-permissions'),
    removePermission: (permissionId) => ipcRenderer.invoke('drive-remove-permission', permissionId),
    joinByFolderId: (folderId, vaultName, basePath, invito) => ipcRenderer.invoke('drive-join-folder-id', folderId, vaultName, basePath, invito),
    getDbFileId: () => ipcRenderer.invoke('drive-get-db-file-id'),
    listRevisions: (fileId) => ipcRenderer.invoke('drive-list-revisions', fileId),
    getRevision: (fileId, revisionId) => ipcRenderer.invoke('drive-get-revision', fileId, revisionId),
    openExternalPicker: () => ipcRenderer.invoke('drive-open-external-picker')
};
contextBridge.exposeInMainWorld('apiDrive', apiDrive);

export type ApiPreload = { apiBrowser: typeof apiBrowser; apiOcr: typeof apiOcr; apiSicurezza: typeof apiSicurezza; apiIiif: typeof apiIiif; apiAuthority: typeof apiAuthority; apiScanner: typeof apiScanner; apiFinestre: typeof apiFinestre; apiSettings: typeof apiSettings; apiDrive: typeof apiDrive };
