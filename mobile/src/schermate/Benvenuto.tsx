import { useEffect, useState, type ComponentType } from 'react';
import { BackHandler, Linking, ScrollView, View } from 'react-native';
import { avviso } from '../ui/Avviso';
import { ArrowLeft, Check, CloudUpload, LogIn, Minus, Plus, ScanLine, ShieldCheck, Camera } from 'lucide-react-native';
import { informativa } from '../consenso';
import { t } from '../lingua';
import { quantiGiorni, type DopoInvio } from '../pagine';
import { raggio, spazio, tipo, useColori } from '../theme';
import { Pulsante } from '../ui/Pulsante';
import { Testo } from '../ui/Testo';
import { Collegamento, Scelta } from './Impostazioni';

type Props = {
  dopoInvio: DopoInvio;
  email?: string;
  onAccedi: () => void;
  aiutaScanner: boolean;
  onFine: (dopoInvio: DopoInvio, aiuta: boolean) => void;
};

type Icona = ComponentType<{ size?: number; color?: string }>;

const ULTIMO = 4;

export function Benvenuto(p: Props) {
  const c = useColori();
  const [passo, setPasso] = useState(0);
  const [dopo, setDopo] = useState(p.dopoInvio);
  const [aiuta, setAiuta] = useState(p.aiutaScanner);

  useEffect(() => {
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      if (passo === 0 || passo === ULTIMO) return false;
      setPasso(passo - 1);
      return true;
    });
    return () => s.remove();
  }, [passo]);

  const pannello = { padding: spazio.md, gap: spazio.md, backgroundColor: c.bgPanel, borderWidth: 1, borderColor: c.divisore, borderRadius: raggio.lg } as const;
  const punto = (I: Icona, testo: string) => (
    <View key={testo} style={{ flexDirection: 'row', gap: spazio.md, alignItems: 'flex-start' }}>
      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: c.primaryLight, alignItems: 'center', justifyContent: 'center' }}>
        <I size={20} color={c.primary} />
      </View>
      <Testo style={{ flex: 1, paddingTop: 7 }}>{testo}</Testo>
    </View>
  );
  const titolo = (n: number, testo: string, sotto: string) => (
    <View style={{ gap: spazio.sm }}>
      <Testo variante="aiuto" style={{ color: c.primary, fontWeight: '600' }}>{n === 3 ? t('Passo {n} di 3 · facoltativo', { n }) : t('Passo {n} di 3', { n })}</Testo>
      <Testo variante="titolo" accessibilityRole="header" style={{ fontSize: 26 }}>{testo}</Testo>
      <Testo tono="main">{sotto}</Testo>
    </View>
  );
  const giorni = (g: number) => setDopo({ modo: 'giorni', giorni: Math.min(365, Math.max(1, g)) });
  const gg = quantiGiorni(dopo.giorni);
  const riepilogo: [string, string][] = [
    [t('Dopo l\'invio'), dopo.modo === 'subito' ? t('Cancella subito') : dopo.modo === 'giorni' ? t('Conserva {giorni}', { giorni: gg }) : t('Conserva sempre')],
    ['Google Drive', p.email || t('Non collegato')],
    [t('Aiuta lo scanner'), aiuta ? t('Sì') : t('No')]
  ];
  const informativaLink = (
    <View style={{ alignSelf: 'flex-start' }}><Collegamento titolo={t('Leggi l\'informativa sulla privacy')}
      onPress={() => Linking.openURL(informativa()).catch(e => avviso(t('Errore'), t('Informativa non aperta: {motivo}', { motivo: e?.message || String(e) })))} /></View>
  );
  const scegli = (v: boolean) => { setAiuta(v); setPasso(ULTIMO); };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spazio.sm, paddingVertical: spazio.xs, minHeight: 56 }}>
        {passo > 0 && passo < ULTIMO ? <Pulsante variante="ghost" icona={ArrowLeft} etichetta={t('Indietro')} onPress={() => setPasso(passo - 1)} /> : <View />}
        {passo < 2 && <Collegamento titolo={t('Salta')} onPress={() => setPasso(2)} />}
      </View>
      {passo < ULTIMO && (
        <View importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap: 6, marginHorizontal: spazio.lg, marginBottom: spazio.sm }}>
          {[0, 1, 2, 3].map(i => <View key={i} style={{ flex: 1, height: 4, borderRadius: raggio.tondo, backgroundColor: i <= passo ? c.primary : c.border }} />)}
        </View>
      )}

      <ScrollView contentContainerStyle={{ paddingHorizontal: spazio.lg, paddingBottom: spazio.lg, gap: spazio.lg }}>
        {passo === 0 && (
          <View style={{ gap: spazio.lg, paddingTop: spazio.lg }}>
            <View style={{ width: 88, height: 88, borderRadius: 24, backgroundColor: c.primaryLight, alignItems: 'center', justifyContent: 'center' }}>
              <ScanLine size={44} color={c.primary} />
            </View>
            <View style={{ gap: spazio.md }}>
              <Testo variante="titolo" accessibilityRole="header" style={{ fontSize: 30 }}>{t('Benvenuto in ArchiScanner')}</Testo>
              <Testo tono="main" style={{ fontSize: 16 }}>{t('Fotografa le pagine dei manoscritti e mandale al tuo archivio ArchiView, su Drive o direttamente al computer.')}</Testo>
            </View>
            <View style={{ gap: spazio.md }}>
              {punto(Camera, t('Scansiona, ritaglia e raddrizza le pagine in lotti.'))}
              {punto(CloudUpload, t('Invia su Google Drive o via Wi-Fi al computer.'))}
            </View>
            <View style={pannello}>
              <View style={{ flexDirection: 'row', gap: spazio.md, alignItems: 'center' }}>
                <ShieldCheck size={22} color={c.success} />
                <Testo variante="sezione" accessibilityRole="header">{t('I tuoi dati')}</Testo>
              </View>
              <Testo variante="aiuto">{t('Le pagine restano sul telefono finché non le invii tu, al tuo Drive o al tuo computer. Nessuna pubblicità; le statistiche dello scanner partono solo se le accendi tu.')}</Testo>
              {informativaLink}
            </View>
          </View>
        )}

        {passo === 1 && (
          <>
            {titolo(1, t('Dopo l\'invio, le pagine…'), t('Quando una pagina è arrivata su Drive o sul computer, cosa ne fa il telefono?'))}
            <View accessibilityRole="radiogroup" style={[pannello, { gap: 0, padding: 0, overflow: 'hidden' }]}>
              <Scelta etichetta={t('Cancellale subito')} attiva={dopo.modo === 'subito'} onPress={() => setDopo({ ...dopo, modo: 'subito' })}>
                <Testo variante="voce">{t('Cancellale subito')}</Testo>
              </Scelta>
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: spazio.sm, borderTopWidth: 1, borderColor: c.divisore, backgroundColor: dopo.modo === 'giorni' ? c.primaryLight : 'transparent' }}>
                <View style={{ flex: 1 }}>
                  <Scelta etichetta={t('Conservale per {giorni}', { giorni: gg })} attiva={dopo.modo === 'giorni'} onPress={() => setDopo({ ...dopo, modo: 'giorni' })}>
                    <Testo variante="voce" style={{ flexShrink: 1 }}>{t('Conservale per {giorni}', { giorni: gg })}</Testo>
                  </Scelta>
                </View>
                {dopo.modo === 'giorni' && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: c.borderInput, borderRadius: raggio.md }}>
                    <Pulsante variante="ghost" icona={Minus} etichetta={t('Un giorno in meno')} onPress={() => giorni(dopo.giorni - 1)} />
                    <Testo style={[tipo.controllo, { minWidth: 32, textAlign: 'center' }]} accessibilityLiveRegion="polite">{String(dopo.giorni)}</Testo>
                    <Pulsante variante="ghost" icona={Plus} etichetta={t('Un giorno in più')} onPress={() => giorni(dopo.giorni + 1)} />
                  </View>
                )}
              </View>
              <Scelta separata etichetta={t('Conservale sempre')} attiva={dopo.modo === 'sempre'} onPress={() => setDopo({ ...dopo, modo: 'sempre' })}>
                <Testo variante="voce">{t('Conservale sempre')}</Testo>
              </Scelta>
            </View>
            <Testo variante="aiuto">{t('Le pagine conservate restano nella scheda in sola lettura.')}</Testo>
          </>
        )}

        {passo === 2 && (
          <>
            {titolo(2, t('Collega il tuo Drive'), t('Con l\'account Google le pagine arrivano nell\'archivio su Drive e vedi gli archivi che hai già.'))}
            <View style={pannello}>
              {punto(Check, t('Accesso solo ai file creati dall\'app, non a tutto il Drive.'))}
              {punto(Check, t('Senza account puoi inviare via Wi-Fi al computer.'))}
              {punto(Check, t('Puoi accedere o uscire quando vuoi da Impostazioni.'))}
            </View>
          </>
        )}

        {passo === 3 && (
          <>
            {titolo(3, t('Aiuta a migliorare lo scanner'), t('Quando correggi gli angoli di una pagina, l\'app impara dove ha sbagliato. Se vuoi, manda queste correzioni allo sviluppatore.'))}
            <View style={pannello}>
              <Testo variante="sezione" accessibilityRole="header">{t('Cosa parte')}</Testo>
              {punto(Check, t('Angoli proposti e corretti, scatto automatico, pagine sfocate o rifatte'))}
              {punto(Check, t('Modello del telefono e versione dell\'app'))}
              <View style={{ height: 1, backgroundColor: c.divisore }} />
              <Testo variante="sezione" accessibilityRole="header">{t('Cosa non parte mai')}</Testo>
              <View style={{ flexDirection: 'row', gap: spazio.md, alignItems: 'flex-start' }}>
                <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: c.successLight, alignItems: 'center', justifyContent: 'center' }}>
                  <ShieldCheck size={20} color={c.success} />
                </View>
                <Testo style={{ flex: 1, paddingTop: 7 }}>{t('Le foto, i testi, le segnature, il tuo account Google')}</Testo>
              </View>
            </View>
            <Testo variante="aiuto">{t('Spento di default. Lo cambi quando vuoi da Impostazioni → Privacy.')}</Testo>
            {informativaLink}
          </>
        )}

        {passo === ULTIMO && (
          <View style={{ gap: spazio.lg, paddingTop: spazio.md }}>
            <View style={{ width: 72, height: 72, borderRadius: raggio.tondo, backgroundColor: c.successLight, alignItems: 'center', justifyContent: 'center' }}>
              <Check size={36} color={c.success} />
            </View>
            <Testo variante="titolo" accessibilityRole="header" style={{ fontSize: 26 }}>{t('Tutto pronto')}</Testo>
            <View style={[pannello, { gap: 0, paddingVertical: spazio.xs }]}>
              {riepilogo.map(([k, v], i) => (
                <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spazio.md, paddingVertical: spazio.md, borderBottomWidth: i < riepilogo.length - 1 ? 1 : 0, borderColor: c.divisore }}>
                  <Testo tono="muted">{k}</Testo>
                  <Testo style={{ fontWeight: '600', flexShrink: 1, textAlign: 'right' }}>{v}</Testo>
                </View>
              ))}
            </View>
            <Testo variante="aiuto">{t('Tutto si cambia dopo da Impostazioni.')}</Testo>
          </View>
        )}
      </ScrollView>

      <View style={{ paddingHorizontal: spazio.lg, paddingTop: spazio.md, paddingBottom: spazio.lg, gap: spazio.md }}>
        {passo === 2 ? (
          <>
            <Pulsante variante="primario" icona={LogIn} titolo={t('Accedi con Google')} style={{ minHeight: 54, borderRadius: 14 }} onPress={() => { p.onAccedi(); setPasso(3); }} />
            <Pulsante variante="ghost" titolo={t('Più tardi')} onPress={() => setPasso(3)} />
          </>
        ) : passo === 3 ? (
          <>
            <Pulsante variante="primario" style={{ minHeight: 54, borderRadius: 14 }} titolo={t('Sì, invia le correzioni')} onPress={() => scegli(true)} />
            <Pulsante variante="secondario" style={{ minHeight: 54, borderRadius: 14 }} titolo={t('No, grazie')} onPress={() => scegli(false)} />
          </>
        ) : (
          <Pulsante variante="primario" style={{ minHeight: 54, borderRadius: 14 }} titolo={passo === 0 ? t('Inizia') : passo === ULTIMO ? t('Vai all\'app') : t('Avanti')}
            onPress={() => (passo === ULTIMO ? p.onFine(dopo, aiuta) : setPasso(passo + 1))} />
        )}
      </View>
    </View>
  );
}
