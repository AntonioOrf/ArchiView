import { Children, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { avviso } from '../ui/Avviso';
import { ArrowLeft, ChevronRight } from 'lucide-react-native';
import { cercaAggiornamento, noteVersione, versioneApp } from '../aggiornaApp';
import type { Nuova } from '../aggiornamento';
import { apriImpostazioni, fotocameraConsentita, informativa } from '../consenso';
import { localeDate, t, type SceltaLingua } from '../lingua';
import { quantiGiorni, type DopoInvio } from '../pagine';
import { raggio, spazio, tipo, TOCCO, useColori, type Tema } from '../theme';
import { Pulsante } from '../ui/Pulsante';
import { Riquadro } from '../ui/Riquadro';
import { Testo } from '../ui/Testo';

type Props = {
  email?: string;
  onAccedi: () => void;
  onEsci: () => void;
  dopoInvio: DopoInvio;
  onDopoInvio: (d: DopoInvio) => void;
  abbinamento: { archivio: string; host: string } | null;
  archivio?: string;
  inCoda: boolean;
  invioInCorso: boolean;
  onAbbina: () => void;
  onInviaWifi: () => void;
  onScollega: () => void;
  copiaDocumenti: boolean;
  ultimaCopia?: string;
  onCopiaDocumenti: (v: boolean) => void;
  aiutaScanner: boolean;
  idAnonimo?: string;
  onAiutaScanner: (v: boolean) => void;
  onRipristina: () => void;
  tema: Tema;
  onTema: (t: Tema) => void;
  lingua: SceltaLingua;
  onLingua: (l: SceltaLingua) => void;
  onIndietro: () => void;
  onProvaBordi?: () => void;
  onScanner?: () => void;
  onVerificaFoto?: () => void;
  nuova: Nuova | null;
  onAggiorna: (n: Nuova) => void;
};

type StatoAggiornamento = { stato: 'ignoto' | 'cerco' } | { stato: 'recente'; ora: string } | { stato: 'nuova'; nuova: Nuova };

export function Sezione({ titolo, evidenza, children }: { titolo: string; evidenza?: boolean; children: ReactNode }) {
  const c = useColori();
  const righe = Children.toArray(children);
  return (
    <View style={{ gap: spazio.sm }}>
      <Testo variante="aiuto" accessibilityRole="header" style={{ marginHorizontal: spazio.xs, fontSize: 12, fontWeight: '500' }}>{titolo}</Testo>
      <View style={{ overflow: 'hidden', backgroundColor: c.bgPanel, borderWidth: evidenza ? 2 : 1, borderColor: evidenza ? c.primary : c.divisore, borderRadius: raggio.lg }}>
        {righe.map((r, i) => <View key={i} style={{ borderTopWidth: i ? 1 : 0, borderColor: c.divisore }}>{r}</View>)}
      </View>
    </View>
  );
}

export function Riga({ children }: { children: ReactNode }) {
  return <View style={{ paddingHorizontal: 14, paddingVertical: spazio.md - 2, gap: spazio.sm }}>{children}</View>;
}

export function RigaVoce({ etichetta, onPress, aiuto }: { etichetta: string; onPress: () => void; aiuto?: string }) {
  const c = useColori();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etichetta} onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spazio.sm, minHeight: TOCCO, paddingHorizontal: 14, paddingVertical: spazio.sm, backgroundColor: pressed ? c.bgHover : 'transparent' })}>
      <View style={{ flex: 1, gap: 2 }}>
        <Testo>{etichetta}</Testo>
        {!!aiuto && <Testo variante="aiuto" style={{ fontSize: 12 }}>{aiuto}</Testo>}
      </View>
      <ChevronRight size={16} color={c.textMuted} />
    </Pressable>
  );
}

export function Collegamento({ titolo, onPress, disabilitato }: { titolo: string; onPress: () => void; disabilitato?: boolean }) {
  const c = useColori();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={titolo} accessibilityState={{ disabled: !!disabilitato }} disabled={disabilitato} onPress={onPress}
      style={{ minHeight: 40, justifyContent: 'center', opacity: disabilitato ? 0.5 : 1 }}>
      <Testo style={{ color: c.primary, fontWeight: '600' }}>{titolo}</Testo>
    </Pressable>
  );
}

export function Scelta({ attiva, onPress, children, etichetta, separata }: { attiva: boolean; onPress: () => void; children: ReactNode; etichetta: string; separata?: boolean }) {
  const c = useColori();
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={etichetta} accessibilityState={{ checked: attiva }} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.md, minHeight: TOCCO + spazio.sm, paddingHorizontal: 14, borderTopWidth: separata ? 1 : 0, borderColor: c.divisore, backgroundColor: attiva ? c.primaryLight : 'transparent' }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: attiva ? c.primary : c.borderInput, alignItems: 'center', justifyContent: 'center' }}>
        {attiva && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.primary }} />}
      </View>
      {children}
    </Pressable>
  );
}

export function Impostazioni(p: Props) {
  const c = useColori();
  const d = p.dopoInvio;
  const [giorni, setGiorni] = useState(String(d.giorni));
  const [fotocamera, setFotocamera] = useState(fotocameraConsentita);
  useEffect(() => {
    const s = AppState.addEventListener('change', st => { if (st === 'active') setFotocamera(fotocameraConsentita()); });
    return () => s.remove();
  }, []);
  const temi: [Tema, string][] = [['chiaro', t('Chiaro')], ['scuro', t('Scuro')], ['bluScuro', t('Blu scuro')], ['automatico', t('Automatico (tema del telefono)')]];
  const lingue: [SceltaLingua, string][] = [['auto', t('Automatica (lingua del telefono)')], ['it', 'Italiano'], ['en', 'English']];
  const [agg, setAgg] = useState<StatoAggiornamento>(p.nuova ? { stato: 'nuova', nuova: p.nuova } : { stato: 'ignoto' });
  const cerca = async () => {
    setAgg({ stato: 'cerco' });
    try {
      const n = await cercaAggiornamento(true);
      setAgg(n ? { stato: 'nuova', nuova: n } : { stato: 'recente', ora: new Date().toLocaleTimeString(localeDate(), { timeStyle: 'short' }) });
    } catch (e: any) {
      setAgg({ stato: 'ignoto' });
      avviso(t('Errore'), t('Controllo degli aggiornamenti: {motivo}', { motivo: e?.message || String(e) }));
    }
  };
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.sm, paddingHorizontal: spazio.sm, paddingTop: spazio.md, paddingBottom: spazio.sm }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Indietro')} onPress={p.onIndietro}
          style={({ pressed }) => ({ width: TOCCO, height: TOCCO, borderRadius: raggio.tondo, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border, backgroundColor: pressed ? c.bgHover : c.bgPanel })}>
          <ArrowLeft size={22} color={c.textMain} />
        </Pressable>
        <Testo variante="titolo" accessibilityRole="header" style={{ flex: 1, fontSize: 26 }}>{t('Impostazioni')}</Testo>
      </View>
      <ScrollView contentContainerStyle={{ padding: spazio.md, gap: spazio.md }}>
        <Sezione titolo={t('Account Google')}>
          {p.email ? (
            [<Riga key="e"><Testo>{p.email}</Testo></Riga>, <RigaVoce key="x" etichetta={t('Esci')} onPress={p.onEsci} />]
          ) : (
            <Riga>
              <Testo variante="aiuto" style={{ color: c.textSecondary }}>{t('Serve per inviare le pagine su Drive e leggere gli archivi.')}</Testo>
              <Pulsante variante="primario" titolo={t('Accedi con Google')} onPress={p.onAccedi} style={{ borderRadius: raggio.md, minHeight: 46 }} />
            </Riga>
          )}
        </Sezione>

        <Sezione titolo={t('Dopo l\'invio')}>
          <View accessibilityRole="radiogroup">
            <Scelta etichetta={t('Cancella subito')} attiva={d.modo === 'subito'} onPress={() => p.onDopoInvio({ ...d, modo: 'subito' })}>
              <Testo>{t('Cancella subito')}</Testo>
            </Scelta>
            <Scelta separata etichetta={t('Conserva per {giorni}', { giorni: quantiGiorni(d.giorni) })} attiva={d.modo === 'giorni'} onPress={() => p.onDopoInvio({ ...d, modo: 'giorni' })}>
              <Testo>{t('Conserva per')}</Testo>
              <TextInput
                accessibilityLabel={t('Giorni')} keyboardType="number-pad" maxLength={3} value={giorni} selectionColor={c.primary}
                onChangeText={setGiorni}
                onEndEditing={() => {
                  const g = parseInt(giorni, 10);
                  if (g > 0) p.onDopoInvio({ modo: 'giorni', giorni: g });
                  else setGiorni(String(d.giorni));
                }}
                style={[tipo.corpo, { width: 64, minHeight: TOCCO, paddingHorizontal: spazio.sm, textAlign: 'center', color: c.textMain, backgroundColor: c.bgPanel, borderWidth: 1, borderColor: c.borderInput, borderRadius: raggio.md }]}
              />
              <Testo>{d.giorni === 1 ? t('giorno') : t('giorni')}</Testo>
            </Scelta>
            <Scelta separata etichetta={t('Conserva sempre')} attiva={d.modo === 'sempre'} onPress={() => p.onDopoInvio({ ...d, modo: 'sempre' })}>
              <Testo>{t('Conserva sempre')}</Testo>
            </Scelta>
          </View>
          <Riga><Testo variante="aiuto">{t('Le pagine conservate restano nella scheda in sola lettura e si rimuovono anche a mano.')}</Testo></Riga>
        </Sezione>

        <Sezione titolo={t('Documenti')}>
          <Riga>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.md }}>
              <Testo style={{ flex: 1 }}>{t('Copia su Drive')}</Testo>
              <Switch value={p.copiaDocumenti} onValueChange={p.onCopiaDocumenti} disabled={!p.email} accessibilityLabel={t('Copia dei Documenti su Drive')}
                trackColor={{ false: c.borderInput, true: c.primary }} thumbColor={p.copiaDocumenti ? c.onPrimary : c.textMuted} />
            </View>
            <Testo variante="aiuto">{!p.email
              ? t('I Documenti stanno solo su questo telefono. Accedi con Google per copiarli su Drive.')
              : p.copiaDocumenti
                ? `${t('Solo col Wi-Fi, in «ArchiView/Documenti telefono».')} ${p.ultimaCopia ? t('Ultima copia: {data}.', { data: new Date(p.ultimaCopia).toLocaleString(localeDate(), { dateStyle: 'short', timeStyle: 'short' }) }) : t('Nessuna copia ancora.')}`
                : t('I Documenti stanno solo su questo telefono: se lo perdi, li perdi.')}</Testo>
          </Riga>
          {!!p.email && <RigaVoce etichetta={t('Ripristina da Drive')} onPress={p.onRipristina} />}
        </Sezione>

        <Sezione titolo={t('Privacy')}>
          <Riga>
            <View accessible accessibilityLabel={fotocamera ? t('Fotocamera consentita') : t('Fotocamera non consentita')} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Testo style={{ flex: 1 }}>{t('Fotocamera')}</Testo>
              <Testo variante="aiuto" tono={fotocamera ? 'success' : 'danger'}>{fotocamera ? t('consentita') : t('non consentita')}</Testo>
            </View>
            {!fotocamera && <Testo variante="aiuto">{t('Senza, non si scansiona. Android la richiede al prossimo uso; se l\'hai negata due volte, si attiva da qui.')}</Testo>}
          </Riga>
          <RigaVoce etichetta={t('Gestisci nelle impostazioni di Android')} onPress={apriImpostazioni} />
          <Riga>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.md }}>
              <Testo style={{ flex: 1 }}>{t('Aiuta a migliorare lo scanner')}</Testo>
              <Switch value={p.aiutaScanner} onValueChange={p.onAiutaScanner} accessibilityLabel={t('Aiuta a migliorare lo scanner')}
                trackColor={{ false: c.borderInput, true: c.primary }} thumbColor={p.aiutaScanner ? c.onPrimary : c.textMuted} />
            </View>
            <Testo variante="aiuto">{t('Manda le correzioni degli angoli e i dati dello scatto, senza foto né testi. Solo col Wi-Fi.')}</Testo>
            {!!p.idAnonimo && (
              <>
                <Testo>{t('Codice anonimo')}</Testo>
                <Testo selectable style={tipo.mono}>{p.idAnonimo}</Testo>
                <Testo variante="aiuto">{t('Per far cancellare i dati inviati, indica questo codice.')}</Testo>
              </>
            )}
          </Riga>
          <RigaVoce etichetta={t('Informativa sulla privacy')}
            onPress={() => Linking.openURL(informativa()).catch(e => avviso(t('Errore'), t('Informativa non aperta: {motivo}', { motivo: e?.message || String(e) })))} />
        </Sezione>

        <Sezione titolo={t('Wi-Fi diretto')}>
          <Riga><Testo variante="aiuto">{t('Senza Drive né account: il telefono manda le pagine al computer sulla stessa rete. Sul computer: pannello «Dal telefono» → «Ricevi via Wi-Fi, senza Drive…», poi inquadra il QR.')}</Testo></Riga>
          {p.abbinamento ? (
            <Riga>
              <Testo>{t('Collegato a «{archivio}» ({host})', p.abbinamento)}</Testo>
              {!!p.archivio && p.abbinamento.archivio !== p.archivio && (
                <Riquadro tono="avviso"><Testo variante="aiuto" tono="main">{t('Sul computer è aperto un altro archivio: le pagine di «{archivio}» verranno rifiutate.', { archivio: p.archivio })}</Testo></Riquadro>
              )}
              <Pulsante variante="primario" titolo={t('Invia via Wi-Fi')} disabilitato={!p.inCoda || p.invioInCorso} onPress={p.onInviaWifi} style={{ borderRadius: raggio.md }} />
            </Riga>
          ) : (
            <RigaVoce etichetta={t('Abbina col computer')} onPress={p.onAbbina} />
          )}
          {!!p.abbinamento && <RigaVoce etichetta={t('Scollega')} onPress={p.onScollega} />}
        </Sezione>

        <Sezione titolo={t('Tema')}>
          <View accessibilityRole="radiogroup">
            {temi.map(([valore, nome], k) => (
              <Scelta key={valore} separata={k > 0} etichetta={nome} attiva={p.tema === valore} onPress={() => p.onTema(valore)}>
                <Testo>{nome}</Testo>
              </Scelta>
            ))}
          </View>
        </Sezione>

        <Sezione titolo={t('Lingua')}>
          <View accessibilityRole="radiogroup">
            {lingue.map(([valore, nome]) => (
              <Scelta key={valore} separata={valore !== 'auto'} etichetta={nome} attiva={p.lingua === valore} onPress={() => p.onLingua(valore)}>
                <Testo>{nome}</Testo>
              </Scelta>
            ))}
          </View>
        </Sezione>

        <Sezione titolo={t('App')} evidenza={agg.stato === 'nuova'}>
          <Riga>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.md }} accessibilityLiveRegion="polite">
              <View style={{ flex: 1, gap: 2 }}>
                <Testo>{agg.stato === 'nuova' ? t('Versione {v} disponibile', { v: agg.nuova.versione }) : t('Versione {v}', { v: versioneApp() })}</Testo>
                {agg.stato === 'nuova' && <Testo variante="aiuto" style={{ fontSize: 12 }}>{t('Installata: {v}. Le pagine in attesa restano dove sono.', { v: versioneApp() })}</Testo>}
                {agg.stato === 'recente' && <Testo variante="aiuto" style={{ fontSize: 12 }}>{t('È la più recente · controllato alle {ora}', { ora: agg.ora })}</Testo>}
                {agg.stato === 'cerco' && <Testo variante="aiuto" style={{ fontSize: 12 }}>{t('Controllo su GitHub…')}</Testo>}
              </View>
              {agg.stato === 'cerco' ? <ActivityIndicator color={c.textMuted} /> : agg.stato !== 'nuova' && <Collegamento titolo={t('Cerca aggiornamenti')} onPress={cerca} />}
            </View>
          </Riga>
          {agg.stato === 'nuova' && (
            [<Riga key="a"><Pulsante variante="primario" titolo={t('Aggiorna')} onPress={() => p.onAggiorna(agg.nuova)} style={{ borderRadius: raggio.md }} /></Riga>,
              <RigaVoce key="n" etichetta={t('Novità della versione')}
                onPress={() => Linking.openURL(noteVersione(agg.nuova.versione)).catch(e => avviso(t('Errore'), t('Note della versione non aperte: {motivo}', { motivo: e?.message || String(e) })))} />]
          )}
        </Sezione>
        {__DEV__ && p.onProvaBordi && <Pulsante variante="secondario" titolo="Prova bordi (debug)" onPress={p.onProvaBordi} />}
        {__DEV__ && p.onScanner && <Pulsante variante="secondario" titolo="Scanner ArchiView (debug)" onPress={p.onScanner} />}
        {__DEV__ && p.onVerificaFoto && <Pulsante variante="secondario" titolo="Verifica foto (debug)" onPress={p.onVerificaFoto} />}
      </ScrollView>
    </View>
  );
}
