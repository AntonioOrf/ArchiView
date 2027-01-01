import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, Linking, PermissionsAndroid, Platform } from 'react-native';
import { attesa as avvisoInCorso, Avvisi, avviso, notizia } from './src/ui/Avviso';
import { useIncomingShare } from 'expo-sharing';
import { nuovoDocumento } from './src/documenti';
import type { Filtro } from './src/filtri';
import { nomeAutomatico, nomeSeguito, spostata } from './src/elencoDocumenti';
import { StatusBar } from 'expo-status-bar';
import { BarraStato } from './src/ui/BarraStato';
import { setTema } from './src/theme';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useNetworkState, NetworkStateType } from 'expo-network';
import * as Crypto from 'expo-crypto';
import { CloudUpload, FilePlus, LogIn, Plus, ScanLine, SlidersHorizontal } from 'lucide-react-native';
import { accedi, esci, utenteSilenzioso, type Utente } from './src/accesso';
import { conAiuto } from './src/aiutoScanner';
import { prontoAScansionare } from './src/consenso';
import { azzeraCartelle, type Avanzamento } from './src/drive';
import { Dividi } from './src/Dividi';
import { messaggioErrore } from './src/errori';
import { fileDellaPagina, importaOcrPagina, spostaPagine, aggiungiPagina, chiudiAperti, controllaSfocate, correggiTestoPagina, dividiPagina, elencaLotti, impostaFiltroPagina, paroleOcrPagina, riconosciPagina, testoOcrPagina, eliminaLotto, leggiLotti, recuperaLotto, etichettaPagina, notaPagina, nuovoLotto, originaleDi, pulisciInviati, rimuoviPagina, riordinaLotti, ritagliaPagina, ruotaPagina, salvaBozza, sostituisciPagina, uriAnteprima, type Bozza, type StatPagina } from './src/lotti';
import { statDa } from './src/statistiche';
import { pulisciMiniature } from './src/miniature';
import { inviaStatistiche, svuota as svuotaStatistiche } from './src/statisticheInvio';
import { aggiornaArchivi, aggiornaElenco, archiviCreati, archiviLocali, benvenutoFatto, controllaArrivi, elencoLocale, leggiImpostazioni, leggiInvii, lottoInInvio, primaDellInvio, reteAdatta, salvaImpostazioni, salvaSchedeNuove, schedeNuove, segnaArchivioCreato, segnaBenvenuto, soloSulTelefono, svuotaCacheAccount, svuotaCoda, type EventoCoda, type Impostazioni as ImpostazioniApp } from './src/coda';
import { alternaCartella, chiaveDestinazione, destinazioneDi, percorsoLeggibile, portatoreNota, type SchedaScelta } from './src/scelta';
import { prossimaEtichetta } from './src/etichette';
import { Abbina } from './src/Abbina';
import { cercaAggiornamento, installaAggiornamento, noteVersione } from './src/aggiornaApp';
import type { Nuova } from './src/aggiornamento';
import { deveRiaccedere, deveRipartire } from './src/ripartenza';
import { abbinamentoPerso, inviaLottoWifi, type Abbinamento } from './src/wifi';
import { ScannerLotto, type Modalita, type Pagina } from './src/contratto';
import Nativo from './modules/nativo';
import { File, Paths } from 'expo-file-system';
import type { PaginaDaMandare } from './src/mandaDocumento';
import * as Clipboard from 'expo-clipboard';
import { testoDiPiuPagine } from './src/testo';
import { TestoPagina } from './src/schermate/TestoPagina';
import { raccoltaLotto, type Raccolta } from './src/fotoLibera';
import { Fotocamera } from './src/schermate/Fotocamera';
import { Archivio, type RigaInvio, type SchedaInAttesa } from './src/schermate/Archivio';
import { Benvenuto } from './src/schermate/Benvenuto';
import { Impostazioni } from './src/schermate/Impostazioni';
import { Invio } from './src/schermate/Invio';
import { sezioniInvio } from './src/sezioniInvio';
import { Scanner } from './src/schermate/Scanner';
import type { PaginaScattata } from './src/scanner/lavora';
import { avvisaNonSalvate, cancellaScattate } from './src/scanner/cancella';
import { conOriginale } from './src/scanner/lavora';
import { precaricaModelliBordi } from './src/scanner/useModelloBordi';
import type { Angoli } from './src/scanner/bordi';
import { Nuovo } from './src/schermate/Nuovo';
import { Ritaglia } from './src/schermate/Ritaglia';
import { ScegliCartella } from './src/schermate/ScegliCartella';
import { Scheda, type Percorso } from './src/schermate/Scheda';
import { Visore, type PaginaVisore } from './src/schermate/Visore';
import { TendinaArchivi } from './src/schermate/TendinaArchivi';
import { Attesa } from './src/ui/Attesa';
import { BarraFondo } from './src/ui/BarraFondo';
import { MenuPiu } from './src/ui/MenuPiu';
import { Pulsante } from './src/ui/Pulsante';
import { Schermo } from './src/ui/Schermo';
import { SezioneDocumenti } from './src/SezioneDocumenti';
import { copiaDocumenti, ripristinaDocumenti, statoCopia } from './src/copiaDocumenti';
import { impostaLingua, t } from './src/lingua';
import { daControllare, fatteGiro, inizioGiro, passoGiro } from './src/invii';
import { annullato, cartellaSalvata, condividi, salva, scegliCartella, type DaEsportare } from './src/esporta';
import { Condividi } from './src/schermate/Condividi';
import { paginePerSeparare, titoloSeguito } from './src/separa';
import { modificateDopo } from './src/pagine';

const DISPOSITIVO = Platform.OS === 'android' ? `${Platform.constants.Manufacturer} ${Platform.constants.Model}` : Platform.OS;

function sceltaDelLotto(b: Pick<Bozza, 'id' | 'titolo' | 'nota' | 'destinazione'>): SchedaScelta {
  const d = b.destinazione;
  if (d.tipo === 'nessuna') return { tipo: 'smistare' };
  if (d.tipo === 'esistente') return { tipo: 'esistente', id: d.schedaId, segnatura: b.titolo || d.schedaId };
  return { tipo: 'nuova', id: d.schedaId || b.id, segnatura: d.campi.segnatura || b.titolo || '', nota: b.nota, cartella: d.cartella };
}

type ExtraPagina = (i: number) => { larghezza?: number; altezza?: number; etichetta?: string; nota?: string; doppia?: Pagina['doppia']; originale?: string; angoli?: Angoli; filtro?: Filtro | null; stat?: StatPagina };

const ORDINE_RIGA = ['caricamento', 'telefono', 'drive', 'arrivato'];

const staPartendo = (id: string) => lottoInInvio() === id;

const pagineDaInviare = () => elencaLotti().filter(l => l.stato === 'in_coda').reduce((n, l) => n + l.pagine.length, 0);

const titoloDi = (s: SchedaScelta) => (s.tipo === 'smistare' ? t('Da smistare') : s.segnatura || s.id);

const chiaveScelta = (s: SchedaScelta) => (s.tipo === 'smistare' ? '' : s.id);

export default function App() {
  // ponytail: si perde l'abbinamento Wi-Fi (va rifatto col QR); è raro.
  const [giro, setGiro] = useState(0);  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><Principale key={giro} riapriImpostazioni={giro > 0} onLingua={() => setGiro(g => g + 1)} /><Avvisi key={`avvisi${giro}`} /></SafeAreaProvider></GestureHandlerRootView>;
}

function Principale({ riapriImpostazioni, onLingua }: { riapriImpostazioni: boolean; onLingua: () => void }) {
  const [utente, setUtente] = useState<Utente | null>(null);
  const [nuova, setNuova] = useState<Nuova | null>(null);  const [lotti, setLotti] = useState<Bozza[]>([]);
  const [rotti, setRotti] = useState<string[]>([]);
  const [impostazioni, setImpostazioni] = useState<ImpostazioniApp>(() => {
    const i = leggiImpostazioni();
    impostaLingua(i.lingua);
    setTema(i.tema);
    return i;
  });
  const archivio = impostazioni.archivio;
  const [archivi, setArchivi] = useState(archiviLocali);
  const [tendina, setTendina] = useState(false);
  const [elenco, setElenco] = useState(() => elencoLocale(archivio?.nome));
  const [nuove, setNuove] = useState(schedeNuove);
  const [scheda, setScheda] = useState<SchedaScelta | null>(null);
  const [scannerScheda, setScannerScheda] = useState<{ s: SchedaScelta; precedenti: Pagina[]; appenaCreata: boolean } | null>(null);
  const [rifaiScanner, setRifaiScanner] = useState<{ b: Bozza; p: Pagina; n: number } | null>(null);
  const [vista, setVista] = useState<'archivio' | 'impostazioni' | 'invio'>(riapriImpostazioni ? 'impostazioni' : 'archivio');
  const [benvenuto, setBenvenuto] = useState(() => !benvenutoFatto());
  const documenti = !!impostazioni.documenti;
  const [foglioNuovo, setFoglioNuovo] = useState(false);
  const [menuPiu, setMenuPiu] = useState(false);
  const [sceltaCartella, setSceltaCartella] = useState(false);
  const [occupato, setOccupato] = useState<string | null>(null);
  const [invio, setInvio] = useState<{ id: string; da: string } & Avanzamento | null>(null);
  const [invii, setInvii] = useState(leggiInvii);
  const [errori, setErrori] = useState<Record<string, string>>({});
  const [auto, setAuto] = useState(false);
  const [cartaIniziale, setCartaIniziale] = useState('1r');
  const [titoloSmistare, setTitoloSmistare] = useState('');
  const [notaSmistare, setNotaSmistare] = useState('');
  const [daDividere, setDaDividere] = useState<{ lotto: string; file: string } | null>(null);
  const [daRitagliare, setDaRitagliare] = useState<{ lotto: string; file: string } | null>(null);
  const [visore, setVisore] = useState<number | null>(null);
  const [testo, setTesto] = useState<number | null>(null);
  const [foglio, setFoglio] = useState(false);
  const [fotoLibera, setFotoLibera] = useState<{ s: SchedaScelta; raccolta: Raccolta<Bozza> } | null>(null);
  const [abbinando, setAbbinando] = useState(false);
  const [abbinamento, setAbbinamento] = useState<{ a: Abbinamento; archivio: string } | null>(null);
  const rete = useNetworkState();

  const cambiaImpostazioni = (i: ImpostazioniApp) => { salvaImpostazioni(i); impostaLingua(i.lingua); setTema(i.tema); setImpostazioni(i); };

  const via = impostazioni.via ?? (abbinamento ? 'wifi' : 'drive');
  const wifi = reteAdatta(rete, true);
  const [elencoChiesto, setElencoChiesto] = useState<string>();
  const uscite = useRef(0);
  const ricaricaArchivi = async () => {
    const prima = uscite.current;
    try {
      const { tutti } = await aggiornaArchivi();
      if (prima === uscite.current) setArchivi(tutti);
      else svuotaCacheAccount();
      return true;
    } catch (e) {
      console.warn('[app] archivi non aggiornati', e);
      return false;
    }
  };
  const onAggiornaArchivi = utente && rete.isConnected ? ricaricaArchivi : undefined;
  useEffect(() => {
    if (!utente || !rete.isConnected) return;
    (async () => { await ricaricaArchivi(); })();
  }, [utente, rete.isConnected]);
  const caricaElenco = !!utente && !!rete.isConnected && elencoChiesto !== archivio?.nome;
  useEffect(() => {
    if (!utente || !rete.isConnected || !archivio) return;
    const nome = archivio.nome;
    let attuale = true;
    const prima = uscite.current;
    aggiornaElenco(nome, wifi)
      .then(e => {
        if (prima !== uscite.current) svuotaCacheAccount();
        if (!attuale) return;
        setElenco(e);
        const i = leggiImpostazioni();
        const proprie = i.cartelleNuove?.[nome];
        if (!e || !proprie?.length) return;
        const note = new Set([...e.cartelle, ...e.schede.map(s => s.cartella)]);
        const restano = proprie.filter(c => !note.has(c));
        if (restano.length !== proprie.length) cambiaImpostazioni({ ...i, cartelleNuove: { ...i.cartelleNuove, [nome]: restano } });
      })
      .catch(e => console.warn('[app] elenco schede non aggiornato', e))
      .finally(() => { if (attuale) setElencoChiesto(nome); });
    return () => { attuale = false; };
  }, [utente, rete.isConnected, wifi, archivio?.nome]);

  const ricarica = useCallback(() => {
    try {
      const l = leggiLotti();
      setLotti(l.lotti);
      setRotti(l.rotti);
    } catch (e: any) {
      avviso(t('Errore'), t('Lettura delle scansioni: {motivo}', { motivo: e?.message || String(e) }));
    }
  }, []);
  const aggiorna = (b: Bozza) => setLotti(ls => (ls.some(l => l.id === b.id) ? ls.map(l => (l.id === b.id ? b : l)) : [...ls, b]));
  const scarta = (b: Bozza) => { eliminaLotto(b); setLotti(ls => ls.filter(l => l.id !== b.id)); };

  const esegui = (etichetta: string, fn: () => Promise<void> | void) => primaDellInvio(eseguiOra(etichetta, fn));
  async function eseguiOra(etichetta: string, fn: () => Promise<void> | void) {
    setOccupato(etichetta);
    try {
      await fn();
    } catch (e: any) {
      if (annullato(e)) return;
      console.error('[app]', etichetta, e);
      avviso(t('Errore'), `${etichetta}: ${e?.message || String(e)}`);
    } finally {
      setOccupato(null);
    }
  }

  const installaNuova = (n: Nuova) => esegui(t('Aggiornamento'), async () => {
    const a = avvisoInCorso(`ArchiScanner ${n.versione}`, p => p === null ? t('Scarico l\'aggiornamento…') : t('Scarico l\'aggiornamento… {p}%', { p }));
    try {
      await installaAggiornamento(n, a.percento);
    } catch (e: any) {
      avviso(t('Aggiornamento non riuscito'), e?.message || String(e), [
        { text: t('Chiudi'), style: 'cancel' },
        { text: t('Scarica dal browser'), onPress: () => { Linking.openURL(noteVersione(n.versione)).catch(err => console.warn('[aggiornamento] browser non aperto', err)); } },
        { text: t('Riprova'), onPress: () => installaNuova(n) }
      ]);
    } finally {
      a.chiudi();
    }
  });

  const entra = useCallback((u: Utente) => {
    setUtente(u);
    const i = leggiImpostazioni();
    if (i.account !== u.email && !(i.account && pagineDaInviare())) cambiaImpostazioni({ ...i, account: u.email });
  }, []);
  const accediInSilenzio = useCallback(async () => {
    const prima = uscite.current;
    const u = await utenteSilenzioso();
    if (u && prima === uscite.current) entra(u);
  }, [entra]);

  useEffect(() => {
    void accediInSilenzio();
    precaricaModelliBordi();
    try { chiudiAperti(); } catch (e) { console.warn('[app] lotti aperti non chiusi', e); }
    try { pulisciInviati(leggiImpostazioni().dopoInvio); } catch (e) { console.warn('[app] pulizia delle inviate non riuscita', e); }
    try { pulisciMiniature(); } catch (e) { console.warn('[app] pulizia delle miniature non riuscita', e); }
    queueMicrotask(ricarica);
    cercaAggiornamento().then(n => {
      if (!n) return;
      setNuova(n);
      avviso(`ArchiScanner ${n.versione}`, t('È uscita una versione nuova dell\'app. Le pagine in attesa restano dove sono.'), [
        { text: t('Più tardi'), style: 'cancel' },
        { text: t('Aggiorna'), onPress: () => installaNuova(n) }
      ]);
    });
  }, [ricarica, accediInSilenzio]);

  const osservaInvio = useRef<((e: EventoCoda) => void) | null>(null);
  const giroSeguito = useRef(false);
  const evento = useCallback((e: EventoCoda) => {
    osservaInvio.current?.(e);
    if (e.tipo === 'rinominato') {
      const rinomina = <T extends { lotto: string }>(x: T | null) => (x?.lotto === e.da ? { ...x, lotto: e.a } : x);
      ricarica();
      setErrori(({ [e.da]: _, ...resto }) => resto);
      setInvio(p => (p?.id === e.da ? { ...p, id: e.a } : p));
      setDaDividere(rinomina);
      setDaRitagliare(rinomina);
      setRifaiScanner(r => (r?.b.id === e.da ? { ...r, b: { ...r.b, id: e.a } } : r));
      return;
    }
    if (e.tipo === 'lotto') { setInvio(p => ({ id: e.id, ...e.avanzamento, da: p?.id === e.id ? p.da : new Date().toISOString() })); return; }
    setInvio(null);
    if (e.tipo === 'inviato') {
      setInvii(leggiInvii());
      setErrori(({ [e.id]: _, ...resto }) => resto);
      ricarica();
      setNuove(schedeNuove());
    } else {
      setErrori(er => ({ ...er, [e.id]: messaggioErrore(e.messaggio) }));
    }
  }, [ricarica]);

  const driveOk = !!utente && impostazioni.account === utente.email;
  const chiediAccount = (vecchio: string, nuovo: string, n: number) => avviso(
    t('Account cambiato'),
    n === 1 ? t('1 pagina scansionata con {vecchio}: inviarla a {nuovo}?', { vecchio, nuovo }) : t('{n} pagine scansionate con {vecchio}: inviarle a {nuovo}?', { n, vecchio, nuovo }),
    [
      { text: t('Mantieni in attesa'), style: 'cancel' },
      { text: t('Invia'), onPress: () => { cambiaImpostazioni({ ...leggiImpostazioni(), account: nuovo }); inviaSeConfermato(n); } }
    ]
  );
  const inviaSeConfermato = (n: number) => {
    if (rete.type !== NetworkStateType.CELLULAR) return giro();
    avviso(t('Dati mobili'), n === 1 ? t('Inviare 1 pagina coi dati mobili?') : t('Inviare {n} pagine coi dati mobili?', { n }), [
      { text: t('Annulla'), style: 'cancel' },
      { text: t('Invia'), onPress: () => giro() }
    ]);
  };
  useEffect(() => {
    if (!utente || impostazioni.account === utente.email) return;
    const n = pagineDaInviare();
    if (impostazioni.account && n) chiediAccount(impostazioni.account, utente.email, n);
  }, [utente?.email]);

  const email = utente?.email;
  const attendePc = driveOk && !!rete.isConnected && !!email && daControllare(invii, email);
  useEffect(() => {
    if (!attendePc || !email) return;
    let attuale = true;
    const prima = uscite.current;
    const controlla = () => controllaArrivi(email).then(i => { if (prima !== uscite.current) svuotaCacheAccount(); if (attuale) setInvii(i); }).catch(e => console.warn('[app] arrivi sul computer non controllati', e));
    controlla();
    // ponytail: controllo ogni minuto solo con l'app aperta; se costa troppo in batteria, allungare l'intervallo.
    const timer = setInterval(controlla, 60_000);
    return () => { attuale = false; clearInterval(timer); };
  }, [attendePc, email]);

  const inviaWifi = useCallback(async () => {
    if (!abbinamento || !reteAdatta(rete, true)) return;
    const invia = inviaLottoWifi(abbinamento.a);
    let perso = false;
    let irraggiungibile = false;
    await svuotaCoda(DISPOSITIVO, evento, async (...x: Parameters<typeof invia>) => {
      try { return await invia(...x); } catch (e) {
        if (abbinamentoPerso(e)) perso = true;
        else if (/^wifi_rete\b/.test(String((e as Error)?.message))) irraggiungibile = true;
        throw e;
      }
    });
    ricarica();
    if (perso) {
      setAbbinamento(null);
      avviso(t('Computer scollegato'), t('Il computer non riconosce più questo telefono: apri «Dal telefono» sul PC e inquadra di nuovo il QR.'));
    } else if (irraggiungibile) {
      avviso(t('Computer non raggiungibile'), t('Controlla che ArchiView sia aperto sul PC con un archivio e che telefono e PC siano sulla stessa rete Wi-Fi. Le pagine restano sul telefono.'));
    }
  }, [abbinamento, rete, evento, ricarica]);

  const condivise = useIncomingShare();
  const [arrivi, setArrivi] = useState(0);
  useEffect(() => {
    const uris = condivise.resolvedSharedPayloads
      .filter(x => x.contentUri && (x.contentMimeType ?? x.mimeType ?? '').startsWith('image/'))
      .map(x => x.contentUri!);
    if (!uris.length) return;
    condivise.clearSharedPayloads();
    esegui(t('Immagini condivise'), async () => {
      const d = await nuovoDocumento(nomeAutomatico(new Date()), '', uris);
      if (!d) return;
      cambiaImpostazioni({ ...leggiImpostazioni(), documenti: true });
      setArrivi(n => n + 1);
      notizia(d.pagine.length === 1 ? t('Un\'immagine in «{nome}»', { nome: d.nome }) : t('{n} immagini in «{nome}»', { n: d.pagine.length, nome: d.nome }), true);
    });
  }, [condivise.resolvedSharedPayloads]);

  const seguiGiro = async () => {
    let g = inizioGiro(elencaLotti().filter(l => l.stato === 'in_coda').map(l => ({ id: l.id, pagine: l.pagine.length })));
    if (!g.totali || giroSeguito.current) return () => {};
    giroSeguito.current = true;
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      try {
        const p = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
        if (!await PermissionsAndroid.check(p)) await PermissionsAndroid.request(p);
      } catch (e) { console.warn('[app] permesso delle notifiche non chiesto', e); }
    }
    const testo = () => t('Invio in corso · {fatte} di {totali}', { fatte: fatteGiro(g), totali: g.totali });
    const popup = avvisoInCorso(t('Invio in corso'), testo, [{ text: t('Continua in sottofondo'), style: 'cancel' }]);
    const nativo = (fn: () => void) => { try { fn(); } catch (e) { console.warn('[app] notifica dell’invio', e); } };
    nativo(() => Nativo.avviaInvio(t('Invio in corso'), testo(), t('Invii'), t('Esito degli invii')));
    osservaInvio.current = e => {
      g = passoGiro(g, e);
      popup.percento((100 * fatteGiro(g)) / g.totali);
      nativo(() => Nativo.aggiornaInvio(t('Invio in corso'), testo(), fatteGiro(g), g.totali));
    };
    return () => {
      osservaInvio.current = null;
      giroSeguito.current = false;
      popup.chiudi();
      const inviate = g.inviate === 1 ? t('1 pagina inviata') : t('{n} pagine inviate', { n: g.inviate });
      if (g.errore) {
        const motivo = messaggioErrore(g.errore);
        nativo(() => Nativo.fermaInvio(t('Invio fallito'), g.inviate ? `${inviate} · ${motivo}` : motivo, false));
        notizia(t('Invio fallito: {motivo}', { motivo }), true);
      } else if (g.inviati) {
        nativo(() => Nativo.fermaInvio(t('Invio completato'), inviate, true));
        notizia(`${t('Invio completato')} · ${inviate}`);
      } else {
        nativo(() => Nativo.fermaInvio(null, null, true));
      }
    };
  };

  const copiaInCorso = useRef(false);
  const giro = useCallback(async () => {
    const fine = await seguiGiro();
    try {
      if (via === 'wifi') { await inviaWifi(); return; }
      if (!utente || leggiImpostazioni().account !== utente.email || !reteAdatta(rete, false)) return;
      await svuotaCoda(DISPOSITIVO, evento);
      ricarica();
    } finally {
      fine();
    }
  }, [via, inviaWifi, utente, rete, evento, ricarica]);

  const inCoda = lotti.filter(l => l.stato === 'in_coda');
  const pagineInCoda = inCoda.reduce((n, l) => n + l.pagine.length, 0);
  const eraInLinea = useRef(reteAdatta(rete, false));
  useEffect(() => {
    const inLinea = reteAdatta(rete, false);
    const riparti = deveRipartire({ eraInLinea: eraInLinea.current, inLinea, suWifi: reteAdatta(rete, true), pagine: pagineInCoda, inCorso: !!invio, via, driveOk, abbinato: !!abbinamento });
    const riaccedi = deveRiaccedere({ eraInLinea: eraInLinea.current, inLinea, conUtente: !!utente, uscito: uscite.current > 0 });
    eraInLinea.current = inLinea;
    if (riparti) giro();
    if (riaccedi) void accediInSilenzio();
  }, [rete]);

  const copia = useCallback(async () => {
    if (!email || !driveOk || !impostazioni.copiaDocumenti || !wifi || copiaInCorso.current) return;
    copiaInCorso.current = true;
    try { await copiaDocumenti(email); }
    catch (e) { console.warn('[app] copia dei Documenti non riuscita, riprovo più tardi', e); }
    finally { copiaInCorso.current = false; }
  }, [email, driveOk, impostazioni.copiaDocumenti, wifi]);

  const statisticheInCorso = useRef(false);
  const statistiche = useCallback(async () => {
    if (!wifi || !impostazioni.aiutaScanner || statisticheInCorso.current) return;
    statisticheInCorso.current = true;
    try { await inviaStatistiche(impostazioni); }
    finally { statisticheInCorso.current = false; }
  }, [wifi, impostazioni]);

  useEffect(() => { copia(); }, [copia]);
  useEffect(() => { void statistiche(); }, [statistiche]);
  useEffect(() => {
    const s = AppState.addEventListener('change', st => { if (st === 'active') { ricarica(); copia(); void statistiche(); } });
    return () => s.remove();
  }, [copia, ricarica, statistiche]);
  useEffect(() => {
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      if (benvenuto) return false;
      if (documenti && vista === 'archivio') return false;
      if (fotoLibera) return false;
      if (daDividere) { setDaDividere(null); return true; }
      if (daRitagliare) { setDaRitagliare(null); return true; }
      if (abbinando) { setAbbinando(false); return true; }
      if (vista === 'invio') { setVista('archivio'); return true; }
      if (visore !== null) { setVisore(null); return true; }
      if (sceltaCartella) { setSceltaCartella(false); return true; }
      if (scheda) { setScheda(null); return true; }
      if (vista !== 'archivio') { setVista('archivio'); return true; }
      return false;
    });
    return () => s.remove();
  }, [benvenuto, documenti, fotoLibera, daDividere, daRitagliare, abbinando, visore, sceltaCartella, scheda, vista]);

  const delArchivio = lotti.filter(l => !l.archivio || l.archivio === archivio?.nome);
  const tracce = invii.lotti.filter(l => !l.archivio || l.archivio === archivio?.nome).sort((a, b) => b.partitoIl.localeCompare(a.partitoIl));
  const primoInvio = !!archivio && !invii.archivi.includes(archivio.nome) && (!!invio || tracce.some(l => !l.arrivatoIl));
  const righeInvio: RigaInvio[] = [
    ...delArchivio.filter(l => l.stato !== 'inviato').map(l => ({
      chiave: l.id, scelta: sceltaDelLotto(l), pagine: l.pagine.length,
      ...(invio?.id === l.id ? { stato: 'caricamento' as const, fatte: invio.fatte, totali: invio.totali } : { stato: 'telefono' as const })
    })),
    ...tracce.map(l => ({ chiave: l.id, scelta: sceltaDelLotto(l), pagine: l.pagine, stato: l.arrivatoIl ? 'arrivato' as const : 'drive' as const, partitoIl: l.partitoIl, arrivatoIl: l.arrivatoIl, ...(l.parcheggiato ? { parcheggiato: l.archivio || '' } : {}) }))
  ].sort((a, b) => ORDINE_RIGA.indexOf(a.stato) - ORDINE_RIGA.indexOf(b.stato));

  const scegliArchivio = (nome: string, creato: boolean) => {
    if (creato) {
      nome = ScannerLotto.nomeArchivio(nome);
      try { segnaArchivioCreato(nome); } catch (e) { console.warn('[app] archivio creato non registrato', nome, e); }
      setArchivi(archiviLocali());
    }
    const nuovo = creato || archiviCreati().includes(nome);
    cambiaImpostazioni({ ...impostazioni, archivio: { nome, nuovo }, documenti: false });
    if (creato && utente && rete.isConnected) ricaricaArchivi();
    setElenco(elencoLocale(nome));
    setTendina(false);
    setScheda(null);
  };
  const apriDocumenti = () => { cambiaImpostazioni({ ...impostazioni, documenti: true }); setTendina(false); setScheda(null); };

  const registraScheda = (segnatura: string, nota: string, cartella: string): SchedaScelta | null => {
    if (!archivio) return null;
    const s = { archivio: archivio.nome, id: Crypto.randomUUID(), segnatura, nota: nota || undefined, cartella: cartella || undefined };
    const tutte = [...schedeNuove(), s];
    salvaSchedeNuove(tutte);
    setNuove(tutte);
    return { tipo: 'nuova', id: s.id, segnatura, nota: s.nota, cartella: s.cartella };
  };

  const nuovaScheda = (segnatura: string, nota: string, cartella: string): SchedaScelta | null => {
    const scelta = registraScheda(segnatura, nota, cartella);
    if (!scelta) return null;
    setSceltaCartella(false);
    setScheda(scelta);
    return scelta;
  };

  const aperte = (archivio && impostazioni.aperte?.[archivio.nome]) || [];
  const alterna = (percorso: string) => {
    if (!archivio) return;
    cambiaImpostazioni({ ...impostazioni, aperte: { ...impostazioni.aperte, [archivio.nome]: alternaCartella(aperte, percorso) } });
  };
  const cartellaCorrente = aperte[aperte.length - 1] || '';
  const cartelleNuove = (archivio && impostazioni.cartelleNuove?.[archivio.nome]) || [];
  const nuovaCartella = (percorso: string) => {
    if (!archivio || cartelleNuove.includes(percorso)) return;
    cambiaImpostazioni({ ...impostazioni, cartelleNuove: { ...impostazioni.cartelleNuove, [archivio.nome]: [...cartelleNuove, percorso] } });
  };
  const cartelleArchivio = [...cartelleNuove, ...(elenco?.cartelle || []), ...(elenco?.schede || []).map(s => s.cartella), ...nuove.filter(n => n.archivio === archivio?.nome).map(n => n.cartella || '')];

  const apriScheda = (s: SchedaScelta) => {
    if (s.tipo === 'smistare') {
      const ultimo = [...delArchivio].reverse().find(l => l.stato === 'in_coda' && l.destinazione.tipo === 'nessuna');
      setTitoloSmistare(ultimo?.titolo || '');
      setNotaSmistare(ultimo?.nota || '');
    }
    setSceltaCartella(false);
    setScheda(s);
  };

  /** ponytail: riscrive i manifest a ogni tasto; sono pochi e piccoli. Se pesa: salvare all'uscita dal campo.
   */
  const smistareInAttesa = (titolo: string, nota: string) => {
    for (const l of delArchivio) {
      if (l.stato !== 'in_coda' || l.destinazione.tipo !== 'nessuna' || staPartendo(l.id)) continue;
      try {
        aggiorna(salvaBozza({ ...l, titolo: titolo.trim() || undefined, nota: nota.trim() || undefined }));
      } catch (e) {
        console.warn('[app] titolo delle pagine in attesa non salvato', l.id, e);
      }
    }
  };

  const lottiNonInviati = (id: string) => elencaLotti().filter(l => l.destinazione.tipo === 'nuova' && l.destinazione.schedaId === id && l.stato !== 'inviato');

  const aggiornaSchedaNuova = (s: Extract<SchedaScelta, { tipo: 'nuova' }>, m: { segnatura?: string; cartella?: string; nota?: string }) => esegui(t('Scheda'), () => {
    const segnatura = m.segnatura ?? s.segnatura;
    const cartella = m.cartella !== undefined ? m.cartella || undefined : s.cartella;
    const nota = m.nota !== undefined ? m.nota.trim() || undefined : schedeNuove().find(n => n.id === s.id)?.nota;
    const tutte = schedeNuove().map(n => (n.id === s.id ? { ...n, segnatura, cartella, nota } : n));
    salvaSchedeNuove(tutte);
    setNuove(tutte);
    const inViaggio = lottoInInvio() ?? undefined;
    const nonInviati = lottiNonInviati(s.id);
    const note = portatoreNota(nonInviati, inViaggio, nota);
    for (const l of nonInviati) {
      const d = l.destinazione;
      if (d.tipo !== 'nuova' || l.id === inViaggio) continue;
      const { cartella: _vecchia, ...resto } = d;
      const destinazione = { ...resto, ...(cartella ? { cartella } : {}), campi: { ...d.campi, segnatura } };
      const { nota: _n, ...senzaNota } = l;
      const notaLotto = note.get(l.id);
      aggiorna(salvaBozza({ ...senzaNota, titolo: segnatura, destinazione, ...(notaLotto ? { nota: notaLotto } : {}) }));
    }
    setScheda({ ...s, segnatura, cartella, nota });
  });

  const togliSchedaNuova = (id: string) => {
    for (const l of lotti) if (l.destinazione.tipo === 'nuova' && l.destinazione.schedaId === id && l.stato !== 'inviato' && !staPartendo(l.id)) eliminaLotto(l);
    const tutte = schedeNuove().filter(n => n.id !== id);
    salvaSchedeNuove(tutte);
    setNuove(tutte);
    setScheda(null);
    ricarica();
  };
  const eliminaSchedaNuova = (s: Extract<SchedaScelta, { tipo: 'nuova' }>, pagine: number) => avviso(
    t('Eliminare «{nome}»?', { nome: s.segnatura }),
    pagine === 1 ? t('La pagina non inviata si perde.') : pagine ? t('Le {n} pagine non inviate si perdono.', { n: pagine }) : t('La scheda non è ancora sul computer: sparisce dal telefono.'),
    [
      { text: t('Annulla'), style: 'cancel' },
      { text: t('Elimina'), style: 'destructive', onPress: () => esegui(t('Eliminazione'), () => togliSchedaNuova(s.id)) }
    ]
  );

  function etichettaNuova(precedenti: Pagina[]): string | undefined {
    if (!auto) return undefined;
    const ultima = [...precedenti].reverse().find(p => p.etichetta && p.modalita !== 'grezza');
    return ultima ? prossimaEtichetta(ultima.etichetta) : cartaIniziale.trim() || undefined;
  }

  const scansiona = (s: SchedaScelta, precedenti: Pagina[], appenaCreata = false) => esegui(t('Scansione'), async () => {
    if (!archivio) return;
    if (!await prontoAScansionare()) {
      if (appenaCreata && s.tipo === 'nuova') togliSchedaNuova(s.id);
      return;
    }
    setScannerScheda({ s, precedenti, appenaCreata });
  });

  const lottoPer = (s: SchedaScelta, archivio: { nome: string; nuovo: boolean }) => {
    const notaNuova = s.tipo === 'nuova'
      ? portatoreNota([...lottiNonInviati(s.id), { id: '' }], lottoInInvio() ?? undefined, schedeNuove().find(n => n.id === s.id)?.nota).get('')
      : undefined;
    return nuovoLotto(destinazioneDi(s), {
      archivio: archivio.nome,
      archivioNuovo: archivio.nuovo || undefined,
      titolo: (s.tipo === 'smistare' ? titoloSmistare.trim() : s.segnatura) || undefined,
      nota: s.tipo === 'nuova' ? notaNuova : s.tipo === 'smistare' ? notaSmistare.trim() || undefined : undefined
    });
  };

  const salvaPagine = async (s: SchedaScelta, uris: string[], precedenti: Pagina[], extra?: ExtraPagina) => {
    if (!archivio) return;
    const b = lottoPer(s, archivio);
    if (s.tipo === 'smistare') { setTitoloSmistare(''); setNotaSmistare(''); }
    dopoSalvate(s, await riempiLotto(b, uris, 'documento', x => etichettaNuova([...precedenti, ...x.pagine]), true, extra));
  };

  const dopoSalvate = (s: SchedaScelta, b: Bozza) => {
    if (!archivio) return;
    misuraSfocate(b, b.pagine.map(p => p.file));
    if (b.pagine.length && s.tipo === 'esistente' && elenco?.schede.some(x => x.id === s.id && x.daVedere)) {
      const ora = leggiImpostazioni();
      const gia = ora.viste?.[archivio.nome] || [];
      if (!gia.includes(s.id)) cambiaImpostazioni({ ...ora, viste: { ...ora.viste, [archivio.nome]: [...gia, s.id] } });
    }
  };

  const fineScannerProprio = (s: SchedaScelta, precedenti: Pagina[], pagine: PaginaScattata[]) => {
    setScannerScheda(null);
    if (!pagine.length) return;
    esegui(t('Scansione'), async () => {
      try {
        await salvaPagine(s, pagine.map(p => p.filtrata ?? p.pagina), precedenti, i => {
          const p = pagine[i];
          return { larghezza: p.larghezza, altezza: p.altezza, stat: statDa(p), ...conOriginale(p) };
        });
        cancellaScattate(pagine);
      } catch (e) {
        const rimaste = pagine.filter(p => new File(p.filtrata ?? p.pagina).exists);
        cancellaScattate(pagine.filter(p => !rimaste.includes(p)));
        if (!rimaste.length) throw e;
        ricarica();
        avvisaNonSalvate(rimaste.length, e, () => fineScannerProprio(s, giaSalvate(s, precedenti), rimaste), () => cancellaScattate(rimaste));
      }
    });
  };

  const giaSalvate = (s: SchedaScelta, precedenti: Pagina[]) => {
    const salvate = elencaLotti().filter(l => (!l.archivio || l.archivio === archivio?.nome) && chiaveDestinazione(l.destinazione) === chiaveScelta(s)).flatMap(l => l.pagine);
    return salvate.length ? salvate : precedenti;
  };

  const apriFotoLibera = (s: SchedaScelta) => esegui(t('Foto libera'), async () => {
    if (archivio && await prontoAScansionare()) setFotoLibera({ s, raccolta: raccoltaLotto(() => lottoPer(s, archivio)) });
  });

  const fineFotoLibera = ({ s, raccolta }: { s: SchedaScelta; raccolta: Raccolta<Bozza> }, conserva: boolean) => {
    setFotoLibera(null);
    esegui(t('Foto libera'), async () => {
      const b = await raccolta.fine(conserva);
      if (!b) return ricarica();
      if (s.tipo === 'smistare') { setTitoloSmistare(''); setNotaSmistare(''); }
      aggiorna(b);
      dopoSalvate(s, b);
    });
  };

  const mandaDaDocumento = async (titolo: string, pagine: PaginaDaMandare[]) => {
    if (!archivio) return;
    const originali: (string | undefined)[] = [];
    try {
      for (const p of pagine) {
        if (!p.filtro || !p.base) { originali.push(undefined); continue; }
        const o = new File(Paths.cache, `originale-${Crypto.randomUUID()}.jpg`);
        await new File(p.base).copy(o);
        originali.push(o.uri);
      }
      let b = await riempiLotto(nuovoLotto({ tipo: 'nessuna' }, { archivio: archivio.nome, archivioNuovo: archivio.nuovo || undefined, titolo }), pagine.map(p => p.uri), 'documento', undefined, false, i => ({
        etichetta: pagine[i].etichetta, nota: pagine[i].nota, doppia: pagine[i].doppia,
        ...(originali[i] ? { originale: originali[i], filtro: pagine[i].filtro } : {})
      }));
      for (const [i, p] of pagine.entries()) {
        if (p.testo !== undefined && b.pagine[i]) b = importaOcrPagina(b, b.pagine[i].file, p.testo, !!p.corretto, p.parole);
      }
      if (b.pagine.length) aggiorna(salvaBozza({ ...b, stato: 'in_coda' }));
    } finally {
      for (const u of originali) { try { if (u && new File(u).exists) new File(u).delete(); } catch (e) { console.warn('[app] copia temporanea non eliminata', u, e); } }
    }
  };

  const riempiLotto = async (b: Bozza, uris: string[], modalita: Modalita, etichetta?: (b: Bozza) => string | undefined, sposta = false, extra?: ExtraPagina) => {
    const inizio = Date.now();
    try {
      for (const [i, uri] of uris.entries()) b = await aggiungiPagina(b, uri, modalita, { etichetta: etichetta?.(b), sposta, ...extra?.(i) });
    } finally {
      if (b.pagine.length) aggiorna(salvaBozza({ ...b, stato: 'in_coda' }));
      else scarta(b);
    }
    if (__DEV__) console.log(`[scansione] ${uris.length} pagine salvate in ${Date.now() - inizio} ms`);
    return b;
  };

  const misuraSfocate = (b: Bozza, file: string[]) => {
    controllaSfocate(b, file)
      .then(nb => { if (nb) aggiorna(nb); })
      .catch(e => console.warn('[app] nitidezza non misurata', b.id, e));
  };

  const bloccato = (id: string) => {
    if (!staPartendo(id)) return false;
    avviso(t('Invio in corso'), t('Queste pagine stanno partendo: aspetta la fine dell\'invio.'));
    return true;
  };

  const modifica = (b: Bozza, fn: () => Bozza | Promise<Bozza>) => {
    if (bloccato(b.id)) return;
    return esegui(t('Modifica'), async () => {
      const nb = await fn();
      if (nb.pagine.length) aggiorna(conModificate(b, nb)); else scarta(nb);
    });
  };
  const conModificate = (prima: Bozza, dopo: Bozza) => {
    if (prima.stato !== 'inviato') return dopo;
    const { modificate: _m, ...senza } = dopo;
    const modificate = modificateDopo(prima, dopo);
    return salvaBozza(modificate.length ? { ...senza, modificate } : senza);
  };

  const elimina = (b: Bozza, p: Pagina, ultima: boolean) => avviso(
    b.stato === 'inviato' ? t('Rimuovere dal telefono?') : t('Eliminare la pagina?'),
    b.stato === 'inviato' ? t('Il computer ha già questa pagina.') : t('Non è ancora stata inviata: la perdi.'),
    [
      { text: t('Annulla'), style: 'cancel' },
      { text: b.stato === 'inviato' ? t('Rimuovi') : t('Elimina'), style: 'destructive', onPress: () => { if (ultima) setVisore(null); modifica(b, () => rimuoviPagina(b, p.file)); } }
    ]
  );

  const rifai = (b: Bozza, p: Pagina) => {
    if (bloccato(b.id)) return;
    return esegui(t('Scansione'), async () => {
      if (!await prontoAScansionare()) return;
      setRifaiScanner({ b, p, n: b.pagine.findIndex(x => x.file === p.file) + 1 });
    });
  };

  const fineRifai = (b: Bozza, p: Pagina, pagine: PaginaScattata[]) => {
    setRifaiScanner(null);
    const x = pagine[0];
    if (!x) return;
    if (bloccato(b.id)) return cancellaScattate([x]);
    modifica(b, async () => {
      try {
        const nb = await sostituisciPagina(b, p.file, x.filtrata ?? x.pagina, undefined, false, statDa(x, true), conOriginale(x));
        setTimeout(() => misuraSfocate(nb, [p.file]), 0);
        return nb;
      } finally {
        cancellaScattate([x]);
      }
    });
  };

  const recupera = () => esegui(t('Recupero'), async () => {
    for (const id of rotti) await recuperaLotto(id, archivio?.nome);
    ricarica();
  });

  const togliInviati = (inviati: Bozza[]) => avviso(t('Rimuovere le pagine inviate?'), t('Il computer le ha già: spariscono solo dal telefono.'), [
    { text: t('Annulla'), style: 'cancel' },
    { text: t('Rimuovi tutte'), style: 'destructive', onPress: () => esegui(t('Pulizia'), () => { inviati.forEach(eliminaLotto); ricarica(); }) }
  ]);

  const motivo = !rete.isConnected ? t('offline') : via === 'wifi' ? undefined : !utente ? t('accedi per inviare') : undefined;
  const attesa = (mostraInvio: boolean) => <Attesa invio={mostraInvio ? invio : null} errori={inCoda.filter(l => errori[l.id]).map(l => `${l.titolo || t('Da smistare')}: ${errori[l.id]}`)} />;
  const quantePagine = (n: number) => (n === 1 ? t('1 pagina in attesa') : t('{n} pagine in attesa', { n }));

  const vaiInvio = {
    etichetta: invio ? `${invio.fatte}/${invio.totali}` : t('Invio'),
    descrizione: invio ? t('Invio in corso, {fatte} di {totali}', invio) : `${t('Invio')}, ${quantePagine(pagineInCoda)}`,
    icona: CloudUpload,
    conta: pagineInCoda,
    onPress: () => setVista('invio')
  };

  const inviaOra = () => {
    if (invio) return;
    if (!pagineInCoda) return avviso(t('Niente da inviare'), t('Tutte le pagine sono già partite.'));
    if (via === 'wifi' && !abbinamento) return setAbbinando(true);
    if (motivo) return avviso(quantePagine(pagineInCoda), t('Non posso inviarle ora: {motivo}.', { motivo }));
    if (via === 'wifi' && abbinamento) {
      if (!reteAdatta(rete, true)) return avviso(t('Wi-Fi al PC'), t('Collega il telefono alla stessa rete Wi-Fi del PC.'));
      return giro();
    }
    if (utente && !driveOk && impostazioni.account) return chiediAccount(impostazioni.account, utente.email, pagineInCoda);
    inviaSeConfermato(pagineInCoda);
  };
  const [rimandate, setRimandate] = useState(0);
  useEffect(() => {
    if (rimandate) queueMicrotask(inviaOra);
  }, [rimandate]);
  const scegliVia = (v: 'drive' | 'wifi') => {
    cambiaImpostazioni({ ...impostazioni, via: v });
    if (v === 'wifi' && !abbinamento) setAbbinando(true);
  };

  const vaiImpostazioni = { etichetta: t('Impostazioni'), icona: SlidersHorizontal, onPress: () => { setScheda(null); setVista('impostazioni'); } };
  const accedere = () => esegui(t('Accesso'), async () => { const u = await accedi(); if (u) entra(u); else setUtente(null); });

  const esciDavvero = () => esegui(t('Uscita'), async () => {
    if (lottoInInvio()) return avviso(t('Invio in corso'), t('Queste pagine stanno partendo: aspetta la fine dell\'invio.'));
    await esci();
    uscite.current++;
    azzeraCartelle();
    svuotaCacheAccount();
    setUtente(null);
    setElenco(null);
    setElencoChiesto(undefined);
    setArchivi(archiviLocali());
    setNuove(schedeNuove());
    setInvii(leggiInvii());
    setErrori({});
    setScheda(null);
  });
  const onEsci = () => {
    if (lottoInInvio() || !soloSulTelefono()) return esciDavvero();
    avviso(t('Uscire dall\'account?'), t('Le schede e gli archivi creati sul telefono e non ancora arrivati al PC si perdono dall\'elenco. Le pagine in attesa restano.'), [
      { text: t('Annulla'), style: 'cancel' },
      { text: t('Esci'), style: 'destructive', onPress: esciDavvero }
    ]);
  };

  if (benvenuto) {
    return (
      <Schermo>
        <Benvenuto
          dopoInvio={impostazioni.dopoInvio}
          email={utente?.email}
          onAccedi={accedere}
          aiutaScanner={!!impostazioni.aiutaScanner}
          onFine={(dopoInvio, aiuta) => {
            try {
              cambiaImpostazioni(conAiuto({ ...impostazioni, dopoInvio }, aiuta));
              segnaBenvenuto();
            } catch (e: any) {
              avviso(t('Errore'), t('Scelte del benvenuto non salvate: {motivo}', { motivo: e?.message || String(e) }));
            }
            setBenvenuto(false);
          }}
        />
        <BarraStato />
      </Schermo>
    );
  }

  if (abbinando) {
    return <Schermo><Abbina onAnnulla={() => setAbbinando(false)} onAbbinato={(a, nome) => { setAbbinamento({ a, archivio: nome }); setAbbinando(false); }} /></Schermo>;
  }

  if (daDividere) {
    const b = lotti.find(l => l.id === daDividere.lotto);
    if (b) {
      return (
        <Schermo>
          <Dividi
            uri={uriAnteprima(b, b.pagine.find(p => p.file === daDividere.file) ?? b.pagine[0])}
            onAnnulla={() => setDaDividere(null)}
            onDividi={async frazione => {
              await modifica(b, () => dividiPagina(b, daDividere.file, frazione));
              setDaDividere(null);
            }}
          />
        </Schermo>
      );
    }
  }

  if (daRitagliare) {
    const b = lotti.find(l => l.id === daRitagliare.lotto);
    const pg = b?.pagine.find(p => p.file === daRitagliare.file);
    if (b && pg) {
      const orig = originaleDi(b, pg.file);
      return (
        <Schermo>
          <Ritaglia
            titolo={pg.etichetta ? t('Ritaglia {etichetta}', { etichetta: pg.etichetta }) : t('Ritaglia la pagina')}
            uri={orig ? orig.uri : uriAnteprima(b, pg)}
            iniziali={orig?.angoli}
            onAnnulla={() => setDaRitagliare(null)}
            onRitaglia={async r => {
              await modifica(b, () => ritagliaPagina(b, pg.file, r));
              setDaRitagliare(null);
            }}
          />
          <BarraStato />
        </Schermo>
      );
    }
  }

  if (scannerScheda) {
    const chiudi = () => {
      setScannerScheda(null);
      if (scannerScheda.appenaCreata && scannerScheda.s.tipo === 'nuova') togliSchedaNuova(scannerScheda.s.id);
    };
    return (
      <Schermo>
        <Scanner
          titolo={titoloDi(scannerScheda.s)}
          modo={impostazioni.modoScatto}
          onModo={modoScatto => cambiaImpostazioni({ ...leggiImpostazioni(), modoScatto })}
          onFine={pagine => {
            if (!pagine.length) { chiudi(); return; }
            fineScannerProprio(scannerScheda.s, scannerScheda.precedenti, pagine);
          }}
          onChiudi={chiudi}
        />
        <StatusBar style="light" />
      </Schermo>
    );
  }

  if (rifaiScanner) {
    return (
      <Schermo>
        <Scanner
          titolo={rifaiScanner.b.titolo || t('Da smistare')}
          singola={{ pagina: rifaiScanner.n, vecchia: uriAnteprima(rifaiScanner.b, rifaiScanner.p) }}
          modo={impostazioni.modoScatto}
          onModo={modoScatto => cambiaImpostazioni({ ...leggiImpostazioni(), modoScatto })}
          onFine={pagine => fineRifai(lotti.find(l => l.id === rifaiScanner.b.id) ?? rifaiScanner.b, rifaiScanner.p, pagine)}
          onChiudi={() => setRifaiScanner(null)}
        />
        <StatusBar style="light" />
      </Schermo>
    );
  }

  if (fotoLibera) {
    return (
      <Schermo>
        <Fotocamera titolo={titoloDi(fotoLibera.s)} onScatto={fotoLibera.raccolta.aggiungi} onFine={conserva => fineFotoLibera(fotoLibera, conserva)} />
        <StatusBar style="light" />
      </Schermo>
    );
  }

  if (vista === 'impostazioni' && !scheda) {
    return (
      <Schermo>
        <Impostazioni
          email={utente?.email}
          onAccedi={accedere}
          onEsci={onEsci}
          dopoInvio={impostazioni.dopoInvio}
          onDopoInvio={d => {
            cambiaImpostazioni({ ...impostazioni, dopoInvio: d });
            try { pulisciInviati(d); } catch (e) { console.warn('[app] pulizia delle inviate non riuscita', e); }
            ricarica();
          }}
          copiaDocumenti={!!impostazioni.copiaDocumenti}
          ultimaCopia={statoCopia(utente?.email).ultima}
          onCopiaDocumenti={v => cambiaImpostazioni({ ...impostazioni, copiaDocumenti: v })}
          aiutaScanner={!!impostazioni.aiutaScanner}
          idAnonimo={impostazioni.idAnonimo}
          onAiutaScanner={v => { if (!v) svuotaStatistiche(); cambiaImpostazioni(conAiuto(impostazioni, v)); }}
          onRipristina={() => esegui(t('Ripristino dei Documenti'), async () => {
            const n = await ripristinaDocumenti();
            avviso(t('Ripristino'), n === 1 ? t('Un documento ripristinato da Drive.') : n ? t('{n} documenti ripristinati da Drive.', { n }) : t('Su Drive non c\'è nessun documento che manchi qui.'));
          })}
          tema={impostazioni.tema || 'chiaro'}
          onTema={tema => cambiaImpostazioni({ ...impostazioni, tema })}
          lingua={impostazioni.lingua || 'auto'}
          onLingua={l => { cambiaImpostazioni({ ...impostazioni, lingua: l === 'auto' ? undefined : l }); onLingua(); }}
          onIndietro={() => setVista('archivio')}
          nuova={nuova}
          onAggiorna={installaNuova}
        />
        <BarraStato />
      </Schermo>
    );
  }

  if (vista === 'invio') {
    return (
      <Schermo>
        <Invio
          sezioni={sezioniInvio(righeInvio, new Date())}
          via={via}
          onVia={scegliVia}
          inLinea={reteAdatta(rete, false)}
          driveCollegato={!!utente}
          onCollegaDrive={accedere}
          dopoInvio={impostazioni.dopoInvio}
          archivio={archivio?.nome ?? ''}
          archivioNuovo={!!archivio?.nuovo}
          archivioPc={via === 'wifi' && abbinamento ? abbinamento.archivio : undefined}
          invio={invio}
          pagineInCoda={pagineInCoda}
          abbinamento={abbinamento ? { archivio: abbinamento.archivio, host: abbinamento.a.host } : null}
          onRiabbina={() => setAbbinando(true)}
          attesa={attesa(false)}
          onInvia={inviaOra}
          onIndietro={() => setVista('archivio')}
        />
        <BarraStato />
      </Schermo>
    );
  }

  if (documenti) {
    return (
      <>
        <SezioneDocumenti key={arrivi} invio={vaiInvio} impostazioni={vaiImpostazioni} onCambiaArchivio={() => setTendina(true)}
          modo={impostazioni.modoScatto} onModo={modoScatto => cambiaImpostazioni({ ...leggiImpostazioni(), modoScatto })}
          archivio={archivio ? { nome: archivio.nome, onManda: mandaDaDocumento } : undefined} />
        {tendina && <TendinaArchivi archivi={archivi} onAggiorna={onAggiornaArchivi} attuale={archivio} inDocumenti onScegli={scegliArchivio} onDocumenti={() => setTendina(false)} onChiudi={() => setTendina(false)} />}
      </>
    );
  }

  if (!archivio) {
    return (
      <Schermo>
        <TendinaArchivi
          archivi={archivi}
          onAggiorna={onAggiornaArchivi}
          onScegli={scegliArchivio}
          onDocumenti={apriDocumenti}
          testa={utente ? null : <Pulsante variante="primario" icona={LogIn} titolo={t('Accedi con Google')} onPress={accedere} style={{ marginHorizontal: 16 }} />}
        />
        <BarraStato />
      </Schermo>
    );
  }

  if (scheda) {
    const k = chiaveScelta(scheda);
    const suoi = delArchivio.filter(l => chiaveDestinazione(l.destinazione) === k);
    const precedenti = suoi.flatMap(l => l.pagine);
    const daInviare = suoi.filter(l => l.stato !== 'inviato');
    const inViaggioIds = new Set(tracce.filter(l => !l.arrivatoIl).map(l => l.id));
    const inviati = suoi.filter(l => l.stato === 'inviato');
    inviati.sort((a, b) => Number(inViaggioIds.has(b.id)) - Number(inViaggioIds.has(a.id)));
    const titoloScheda = titoloDi(scheda);
    const mioInvio = !!invio && suoi.some(l => l.id === invio.id);
    const sueTracce = tracce.filter(l => chiaveDestinazione(l.destinazione) === k);
    const traccia = sueTracce.find(l => !l.arrivatoIl) ?? sueTracce[0];
    const percorso: Percorso | undefined = mioInvio && invio ? { stato: 'caricamento', partitoIl: invio.da, fatte: invio.fatte, totali: invio.totali }
      : traccia && { stato: traccia.arrivatoIl ? 'arrivato' : 'drive', partitoIl: traccia.partitoIl, arrivatoIl: traccia.arrivatoIl };
    const cartellaCambiabile = scheda.tipo === 'nuova' && !inviati.length && !suoi.some(l => staPartendo(l.id))
      && !nuove.find(n => n.id === scheda.id)?.partita && !elenco?.schede.some(s => s.id === scheda.id);

    if (sceltaCartella && scheda.tipo === 'nuova' && cartellaCambiabile) {
      return (
        <Schermo>
          <ScegliCartella titolo={t('Cartella di «{nome}»', { nome: titoloScheda })} sotto={archivio.nome} cartelle={cartelleArchivio} attuale={scheda.cartella || ''}
            onScegli={v => { setSceltaCartella(false); aggiornaSchedaNuova(scheda, { cartella: v }); }} onIndietro={() => setSceltaCartella(false)} onNuova={nuovaCartella} />
          <BarraStato />
        </Schermo>
      );
    }

    const sorgenti = [
      ...daInviare.flatMap(b => b.pagine.map(pg => ({ b, pg, stato: staPartendo(b.id) ? 'invio' as const : undefined }))),
      ...inviati.flatMap(b => b.pagine.map(pg => ({ b, pg, stato: 'inviata' as const })))
    ];
    const pagineVisore: PaginaVisore[] = sorgenti.map(({ b, pg, stato }) => ({
      chiave: b.id + pg.file + pg.sha256, uri: uriAnteprima(b, pg), etichetta: pg.etichetta, nota: pg.nota, doppia: !!pg.doppia, stato, inviatoIl: b.inviatoIl, filtro: b.filtri?.[pg.file],
      sfocata: !!b.sfocate?.includes(pg.file), modificata: !!b.modificate?.includes(pg.file)
    }));
    const rimanda = (voci: { b: Bozza; pg: Pagina }[]) => {
      const scelte = voci.filter(x => x.b.stato === 'inviato');
      if (!scelte.length) return;
      if (scelte.some(x => inViaggioIds.has(x.b.id))) return avviso(t('In viaggio'), t('Queste pagine stanno ancora arrivando sul PC.'));
      if (scelte.some(x => bloccato(x.b.id))) return;
      esegui(t('Rimando'), async () => {
        const perLotto = new Map<string, { b: Bozza; pg: Pagina }[]>();
        for (const x of scelte) perLotto.set(x.b.id, [...(perLotto.get(x.b.id) ?? []), x]);
        for (const gruppo of perLotto.values()) {
          const b = gruppo[0].b;
          const dest = nuovoLotto(b.destinazione, { archivio: b.archivio, archivioNuovo: b.archivioNuovo, titolo: b.titolo });
          try {
            const { dest: d, resti } = await spostaPagine(gruppo, dest);
            aggiorna(d);
            for (const r of resti) { if (r.pagine.length) aggiorna(conModificate(b, r)); else scarta(r); }
          } catch (e) {
            eliminaLotto(dest);
            throw e;
          }
        }
        setVisore(null);
        notizia(scelte.length === 1 ? t('1 pagina in coda per il PC') : t('{n} pagine in coda per il PC', { n: scelte.length }));
        setRimandate(n => n + 1);
      });
    };
    const eliminaPagine = (indici: number[]) => {
      const scelte = indici.map(i => sorgenti[i]).filter(Boolean);
      if (!scelte.length) return;
      const uno = scelte.length === 1;
      const nonInviate = scelte.some(x => x.b.stato !== 'inviato');
      avviso(uno ? t('Eliminare la pagina?') : t('Eliminare {n} pagine?', { n: scelte.length }),
        nonInviate
          ? (uno ? t('Non è ancora stata inviata: la perdi.') : t('Quelle non ancora inviate le perdi.'))
          : (uno ? t('Il computer ha già questa pagina.') : t('Il computer le ha già: spariscono solo dal telefono.')), [
          { text: t('Annulla'), style: 'cancel' },
          {
            text: t('Elimina'), style: 'destructive', onPress: () => esegui(t('Eliminazione'), () => {
              const perLotto = new Map<string, string[]>();
              for (const x of scelte) perLotto.set(x.b.id, [...(perLotto.get(x.b.id) ?? []), x.pg.file]);
              for (const [id, file] of perLotto) {
                let b = lotti.find(l => l.id === id);
                if (!b || bloccato(id)) continue;
                for (const f of file) b = rimuoviPagina(b, f);
                if (b.pagine.length) aggiorna(b); else scarta(b);
              }
            })
          }
        ]);
    };
    const riordinaPagine = (da: number, a: number, insieme: number[]) => {
      const voci = daInviare.flatMap(b => b.pagine.map(pg => ({ b, pg })));
      const nuove = spostata(voci, da, a, insieme);
      if (nuove === voci) return;
      esegui(t('Riordino'), async () => {
        for (const b of daInviare) if (b.stato === 'in_coda') salvaBozza({ ...b, stato: 'aperto' });
        try {
          if (daInviare.some(b => staPartendo(b.id))) throw new Error(t('Invio in corso: riprova tra poco.'));
          const { resta, tolti } = await riordinaLotti(nuove);
          setLotti(ls => ls.filter(l => !tolti.some(x => x.id === l.id)).map(l => (l.id === resta.id ? resta : l)));
        } catch (e) {
          for (const b of daInviare) { try { salvaBozza(b); } catch (e2) { console.warn('[app] stato del lotto non ripristinato', b.id, e2); } }
          throw e;
        }
      });
    };
    const esportabili = async (ricercabile: boolean): Promise<DaEsportare> => {
      const correnti = new Map<string, Bozza>();
      const pagine: DaEsportare['pagine'] = [];
      for (const x of sorgenti) {
        let b = correnti.get(x.b.id) ?? x.b;
        if (ricercabile && !staPartendo(x.b.id)) {
          b = await riconosciPagina(b, x.pg.file);
          correnti.set(b.id, b);
          aggiorna(b);
        }
        pagine.push({ uri: fileDellaPagina(b, x.pg.file).uri, parole: paroleOcrPagina(b, x.pg) });
      }
      return { nome: titoloScheda, pagine };
    };
    const separa = (i: number) => {
      const voci = paginePerSeparare(sorgenti, i);
      if (!voci) return;
      const smistare = scheda.tipo === 'smistare';
      const titolo = smistare ? titoloSeguito(sorgenti[i].b.titolo || titoloSmistare) : nomeSeguito(titoloScheda);
      const nome = titolo ?? t('Da smistare');
      avviso(smistare ? t('Separare le pagine?') : t('Separare la scheda?'),
        smistare ? t('Le pagine da {da} a {a} diventano un altro gruppo da smistare.', { da: i + 1, a: i + voci.length })
          : t('Le pagine ancora sul telefono da {da} in poi diventano «{nome}», nella stessa cartella.', { da: i + 1, nome }), [
          { text: t('Annulla'), style: 'cancel' },
          {
            text: t('Separa'), onPress: () => esegui(t('Separazione'), async () => {
              if (voci.some(v => bloccato(v.b.id))) return;
              const cartella = scheda.tipo === 'nuova' ? scheda.cartella : scheda.tipo === 'esistente' ? elenco?.schede.find(s => s.id === scheda.id)?.cartella : undefined;
              const nota = scheda.tipo === 'nuova' ? scheda.nota : undefined;
              const scelta = smistare ? scheda : registraScheda(nome, nota ?? '', cartella ?? '');
              if (!scelta) return;
              const dest = nuovoLotto(destinazioneDi(scelta), {
                archivio: archivio.nome, archivioNuovo: archivio.nuovo || undefined, titolo: titolo || undefined,
                nota: smistare ? sorgenti[i].b.nota || notaSmistare.trim() || undefined : nota || undefined
              });
              try {
                const { dest: d, resti } = await spostaPagine(voci, dest);
                aggiorna(d);
                for (const r of resti) { if (r.pagine.length) aggiorna(r); else scarta(r); }
              } catch (e) {
                eliminaLotto(dest);
                if (scelta.tipo === 'nuova') {
                  const tutte = schedeNuove().filter(n => n.id !== scelta.id);
                  salvaSchedeNuove(tutte);
                  setNuove(tutte);
                }
                throw e;
              }
              setTesto(null);
              setVisore(null);
              notizia(t('Creato «{nome}»', { nome }));
            })
          }
        ]);
    };
    if (visore !== null && sorgenti.length) {
      const su = (fn: (b: Bozza, pg: Pagina) => void) => (i: number) => fn(sorgenti[i].b, sorgenti[i].pg);
      const copia = async (s: string) => {
        await Clipboard.setStringAsync(s);
        notizia(t('Testo copiato'));
      };
      const sulTelefono = sorgenti.filter(x => !x.stato);
      const riconosciTutte = async () => {
        const correnti = new Map<string, Bozza>();
        const testi: (string | undefined)[] = [];
        for (const x of sulTelefono) {
          let b = correnti.get(x.b.id) ?? x.b;
          if (!staPartendo(b.id)) {
            b = await riconosciPagina(b, x.pg.file);
            correnti.set(x.b.id, b);
            aggiorna(b);
          }
          testi.push(testoOcrPagina(b, x.pg) ?? undefined);
        }
        return testoDiPiuPagine(testi);
      };
      const scrivi = (i: number, scrittura: (b: Bozza, file: string) => Bozza) => {
        const { b, pg } = sorgenti[i];
        if (staPartendo(b.id)) return setLotti(ls => [...ls]);
        aggiorna(conModificate(b, scrittura(b, pg.file)));
      };
      return (
        <Schermo>
          <Visore
            titolo={titoloScheda}
            titoloMono={scheda.tipo !== 'smistare'}
            pagine={pagineVisore}
            indice={visore}
            onIndice={setVisore}
            dopoInvio={impostazioni.dopoInvio}
            occupato={!!occupato}
            onChiudi={() => { setTesto(null); setVisore(null); }}
            filtri={{
              onScegli: (i, f) => { const x = sorgenti[i]; if (x.stato !== 'invio') modifica(x.b, () => impostaFiltroPagina(x.b, x.pg.file, f)); },
              onTutte: f => esegui(t('Filtro'), async () => {
                const correnti = new Map<string, Bozza>();
                for (const x of sulTelefono) {
                  if (staPartendo(x.b.id)) throw new Error(t('Invio in corso: riprova tra poco.'));
                  const b = await impostaFiltroPagina(correnti.get(x.b.id) ?? x.b, x.pg.file, f);
                  correnti.set(x.b.id, b);
                  aggiorna(b);
                }
              })
            }}
            parole={i => paroleOcrPagina(sorgenti[i].b, sorgenti[i].pg)}
            onCopia={s => esegui(t('Copia'), async () => { await copia(s); })}
            onRiconosci={i => {
              const x = sorgenti[i];
              if (x.stato === 'invio') return;
              modifica(x.b, async () => {
                const nb = await riconosciPagina(x.b, x.pg.file);
                if (!paroleOcrPagina(nb, x.pg)?.length) notizia(t('Nessun testo riconosciuto in questa pagina.'));
                return nb;
              });
            }}
            onTesto={i => {
              const x = sorgenti[i];
              if (bloccato(x.b.id)) return;
              setTesto(i);
              esegui(t('Riconoscimento del testo'), async () => {
                try { aggiorna(await riconosciPagina(x.b, x.pg.file)); } catch (e) { setTesto(null); throw e; }
              });
            }}
            onEtichetta={(i, s) => scrivi(i, (b, file) => etichettaPagina(b, file, s))}
            onNota={(i, s) => scrivi(i, (b, file) => notaPagina(b, file, s))}
            onRimanda={i => rimanda([sorgenti[i]])}
            onRuota={su((b, p) => modifica(b, () => ruotaPagina(b, p.file)))}
            onRitaglia={su((b, p) => setDaRitagliare({ lotto: b.id, file: p.file }))}
            onRifai={su(rifai)}
            onDividi={su((b, p) => setDaDividere({ lotto: b.id, file: p.file }))}
            onSepara={separa}
            separabile={i => !!paginePerSeparare(sorgenti, i)}
            onElimina={su((b, p) => elimina(b, p, sorgenti.length === 1))}
          />
          {testo !== null && sorgenti[testo] && sorgenti[testo].stato !== 'invio' && (() => {
            const { b, pg } = sorgenti[testo];
            return (
              <TestoPagina
                visibile
                titolo={t('Testo della pagina {n}', { n: testo + 1 })}
                testo={testoOcrPagina(b, pg)}
                pagine={sulTelefono.length}
                occupato={!!occupato}
                onCorreggi={s => modifica(b, () => correggiTestoPagina(b, pg.file, s))}
                onCopia={s => esegui(t('Copia'), async () => { await copia(s); })}
                onCopiaTutte={() => esegui(t('Copia'), async () => { await copia(await riconosciTutte()); })}
                onChiudi={() => setTesto(null)}
              />
            );
          })()}
          <BarraStato />
        </Schermo>
      );
    }

    return (
      <Schermo conBarra>
        <Scheda
          scheda={scheda}
          archivio={archivio.nome}
          lotti={daInviare}
          inviati={inviati}
          dopoInvio={impostazioni.dopoInvio}
          onApri={setVisore}
          onTogliInviate={() => togliInviati(inviati)}
          onRimandaInviate={() => rimanda(inviati.filter(b => !inViaggioIds.has(b.id)).flatMap(b => b.pagine.map(pg => ({ b, pg }))))}
          onRimandaPagine={indici => rimanda(indici.map(i => sorgenti[i]).filter(Boolean))}
          inInvio={lottoInInvio() ?? undefined}
          percorso={percorso}
          primoInvio={primoInvio}
          suDrive={sueTracce.filter(l => !l.arrivatoIl).map(l => l.id)}
          attesa={attesa(!mioInvio)}
          numera={auto}
          onNumera={setAuto}
          cartaIniziale={cartaIniziale}
          onCartaIniziale={setCartaIniziale}
          titoloSmistare={titoloSmistare}
          onTitoloSmistare={v => { setTitoloSmistare(v); smistareInAttesa(v, notaSmistare); }}
          notaSmistare={notaSmistare}
          onNotaSmistare={v => { setNotaSmistare(v); smistareInAttesa(titoloSmistare, v); }}
          onCambiaCartella={cartellaCambiabile ? () => setSceltaCartella(true) : undefined}
          onFotoLibera={() => apriFotoLibera(scheda)}
          onCondividi={sorgenti.length ? () => setFoglio(true) : undefined}
          onEliminaPagine={eliminaPagine}
          onRiordina={suoi.some(l => staPartendo(l.id)) ? undefined : riordinaPagine}
          rinominabile={cartellaCambiabile}
          notaScheda={scheda.tipo === 'nuova' ? { testo: nuove.find(n => n.id === scheda.id)?.nota || '', partita: !cartellaCambiabile } : undefined}
          onModifica={scheda.tipo === 'nuova' ? m => aggiornaSchedaNuova(scheda, m) : undefined}
          onElimina={cartellaCambiabile && scheda.tipo === 'nuova' ? () => eliminaSchedaNuova(scheda, precedenti.length) : undefined}
          onIndietro={() => setScheda(null)}
        />
        <Condividi
          visibile={foglio}
          pagine={sorgenti.length}
          cartellaScelta={!!cartellaSalvata()}
          occupato={!!occupato}
          onChiudi={() => setFoglio(false)}
          onCondividi={(f, r) => esegui(t('Condivisione'), async () => { await condividi(await esportabili(r), f, r); setFoglio(false); })}
          onSalva={(f, r) => esegui(t('Salvataggio'), async () => {
            const esito = await salva(await esportabili(r), f, r);
            setFoglio(false);
            avviso(t('Salvato'), esito.file.length === 1
              ? t('«{file}» in «{cartella}».', { file: esito.file[0], cartella: esito.cartella })
              : t('{n} immagini in «{cartella}».', { n: esito.file.length, cartella: esito.cartella }));
          })}
          onCambiaCartella={() => esegui(t('Cartella'), async () => { await scegliCartella(); })}
        />
        <BarraFondo
          sinistra={vaiInvio}
          centro={{ etichetta: scheda.tipo === 'smistare' ? t('Scansiona pagine senza scheda') : t('Scansiona pagine di {nome}', { nome: scheda.segnatura }), icona: ScanLine, onPress: () => scansiona(scheda, precedenti), disabilitata: !!occupato }}
          destra={vaiImpostazioni}
        />
        <BarraStato />
      </Schermo>
    );
  }

  const gruppi = new Map<string, SchedaInAttesa>();
  const recente = new Map<string, string>();
  for (const l of delArchivio) {
    if (l.stato === 'inviato') continue;
    const s = sceltaDelLotto(l);
    const k = chiaveScelta(s);
    const g = gruppi.get(k) ?? { scelta: s, pagine: 0 };
    gruppi.set(k, g);
    g.pagine += l.pagine.length;
    if (l.pagine.length && (!g.miniatura || l.creatoIl > (recente.get(k) ?? ''))) { g.miniatura = uriAnteprima(l, l.pagine[0]); recente.set(k, l.creatoIl); }
  }
  const precedentiSmistare = delArchivio.filter(l => l.destinazione.tipo === 'nessuna').flatMap(l => l.pagine);

  return (
    <Schermo conBarra>
      <Archivio
        archivio={archivio}
        elenco={elenco}
        cartelleNuove={cartelleNuove}
        caricando={caricaElenco}
        nuove={nuove.filter(s => s.archivio === archivio.nome)}
        inAttesa={[...gruppi.values()]}
        invii={righeInvio}
        primoInvio={primoInvio}
        onApriInvio={vaiInvio.onPress}
        aperte={aperte}
        onAlterna={alterna}
        attesa={attesa(!righeInvio.some(r => r.stato === 'caricamento'))}
        onApri={apriScheda}
        onCambiaArchivio={() => setTendina(true)}
        daRecuperare={rotti.length}
        onRecupera={recupera}
        viste={impostazioni.viste?.[archivio.nome] || []}
      />
      <BarraFondo
        sinistra={vaiInvio}
        centro={{ etichetta: t('Scansiona o crea una scheda'), icona: Plus, onPress: () => setMenuPiu(true), disabilitata: !!occupato }}
        destra={vaiImpostazioni}
      />
      {tendina && <TendinaArchivi archivi={archivi} onAggiorna={onAggiornaArchivi} attuale={archivio} onScegli={scegliArchivio} onDocumenti={apriDocumenti} onChiudi={() => setTendina(false)} />}
      <MenuPiu
        visibile={menuPiu}
        onChiudi={() => setMenuPiu(false)}
        voci={[
          { titolo: t('Nuova scheda'), sotto: cartellaCorrente ? t('in «{cartella}»', { cartella: percorsoLeggibile(cartellaCorrente) }) : t('senza cartella'), icona: FilePlus, onPress: () => setFoglioNuovo(true) },
          { titolo: t('Scannerizza senza scheda'), sotto: t('da smistare al computer'), icona: ScanLine, onPress: () => { const s: SchedaScelta = { tipo: 'smistare' }; apriScheda(s); scansiona(s, precedentiSmistare); } }
        ]}
      />
      <Nuovo
        visibile={foglioNuovo}
        archivio={archivio.nome}
        cartelle={cartelleArchivio}
        cartellaIniziale={cartellaCorrente}
        onChiudi={() => setFoglioNuovo(false)}
        onNuova={(segnatura, nota, cartella) => { const s = nuovaScheda(segnatura, nota, cartella); if (s) scansiona(s, [], true); }}
        onNuovaCartella={nuovaCartella}
      />
      <BarraStato />
    </Schermo>
  );
}
