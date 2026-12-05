import type { ReactNode } from 'react';
import { Check, WifiOff } from 'lucide-react-native';
import { Pressable, ScrollView, View } from 'react-native';
import { ScannerLotto } from '../contratto';
import { t } from '../lingua';
import type { DopoInvio } from '../pagine';
import { quantiGiorni } from '../pagine';
import type { Sezione, SezioniInvio } from '../sezioniInvio';
import { raggio, spazio, TOCCO, useColori } from '../theme';
import { Intestazione } from '../ui/Intestazione';
import { Pulsante } from '../ui/Pulsante';
import { Avanzamento } from '../ui/StatoInvio';
import { Testo } from '../ui/Testo';

type Props = {
  sezioni: SezioniInvio;
  via: 'drive' | 'wifi';
  onVia: (v: 'drive' | 'wifi') => void;
  inLinea: boolean;
  driveCollegato: boolean;
  onCollegaDrive: () => void;
  dopoInvio: DopoInvio;
  archivio: string;
  archivioNuovo: boolean;
  archivioPc?: string;
  invio: { fatte: number; totali: number } | null;
  pagineInCoda: number;
  abbinamento: { archivio: string; host: string } | null;
  onRiabbina: () => void;
  attesa: ReactNode;
  onInvia: () => void;
  onIndietro: () => void;
};

const conta = (n: number) => (n === 1 ? t('1 pagina') : t('{n} pagine', { n }));
const oraDi = (iso?: string) => {
  const d = new Date(iso || '');
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

type Tono = 'warning' | 'primary' | 'success';

function Riquadro({ titolo, sezione, tono, destra, children }: { titolo: string; sezione: Sezione; tono: Tono; destra: (r: Sezione['righe'][number]) => string | undefined; children?: ReactNode }) {
  const c = useColori();
  const colore = c[tono];
  return (
    <View style={{ marginHorizontal: spazio.md, backgroundColor: c.bgPanel, borderWidth: 1, borderColor: c.divisore, borderRadius: raggio.lg, overflow: 'hidden' }}>
      <View accessible accessibilityRole="header" accessibilityLabel={`${titolo}, ${conta(sezione.pagine)}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spazio.sm, minHeight: TOCCO, paddingHorizontal: spazio.md }}>
        <Testo variante="sezione">{titolo}</Testo>
        <Testo variante="controllo" style={{ color: colore }}>{conta(sezione.pagine)}</Testo>
      </View>
      {sezione.righe.map(r => {
        const nome = r.scelta.tipo === 'smistare' ? t('Da smistare') : r.scelta.segnatura || r.scelta.id;
        const d = destra(r);
        const parcheggio = r.parcheggiato ? t('da mettere nell\'archivio «{nome}»', { nome: ScannerLotto.nomeArchivio(r.parcheggiato) }) : undefined;
        return (
          <View key={r.chiave} accessible accessibilityLabel={[nome, d ?? conta(r.pagine), parcheggio].filter(Boolean).join(', ')} style={{ minHeight: TOCCO, justifyContent: 'center', paddingHorizontal: spazio.md, borderTopWidth: 1, borderColor: c.divisore }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spazio.sm }}>
              <Testo numberOfLines={1} variante={r.scelta.tipo === 'smistare' ? 'corpo' : 'mono'} style={{ flexShrink: 1 }}>{nome}</Testo>
              <Testo variante="aiuto">{d ?? conta(r.pagine)}</Testo>
            </View>
            {!!parcheggio && <Testo variante="aiuto" style={{ paddingBottom: spazio.sm }}>{parcheggio}</Testo>}
          </View>
        );
      })}
      {children}
    </View>
  );
}

export function Invio(p: Props) {
  const c = useColori();
  const { telefono, viaggio, pc } = p.sezioni;
  const vuoto = !telefono.righe.length && !viaggio.righe.length;
  const senzaRete = !p.inLinea;
  const senzaDrive = p.inLinea && p.via === 'drive' && !p.driveCollegato;
  const vie: { v: 'drive' | 'wifi'; titolo: string }[] = [{ v: 'drive', titolo: t('Con Drive') }, { v: 'wifi', titolo: t('Wi-Fi al PC') }];
  const notaPc = p.dopoInvio.modo === 'giorni' ? t('Restano sul telefono ancora {giorni}, poi si cancellano.', { giorni: quantiGiorni(p.dopoInvio.giorni) })
    : p.dopoInvio.modo === 'sempre' ? t('Restano sul telefono finché non le togli.') : t('Già tolte dal telefono.');
  const nomePc = p.archivioPc ? ScannerLotto.nomeArchivio(p.archivioPc) : '';
  const altroArchivio = !!nomePc && nomePc !== ScannerLotto.nomeArchivio(p.archivio);
  const legenda: [string, string][] = [[t('Sul telefono'), c.warning], [t('In viaggio'), c.primary], [t('Sul PC'), c.success]];

  return (
    <View style={{ flex: 1 }}>
      <Intestazione titolo={t('Invio')} onIndietro={p.onIndietro} etichettaIndietro={t('Torna all\'archivio')} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spazio.md, paddingBottom: spazio.lg }}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.xs, paddingHorizontal: spazio.md }}>
          {legenda.map(([nome, colore], i) => (
            <View key={nome} style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.xs, flex: i < 2 ? 1 : undefined }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colore }} />
              <Testo variante="aiuto">{nome}</Testo>
              {i < 2 && <View style={{ flex: 1, height: 1, backgroundColor: c.divisore }} />}
            </View>
          ))}
        </View>
        {p.attesa}
        {!!telefono.righe.length && (
          <Riquadro titolo={t('Sul telefono')} sezione={telefono} tono="warning" destra={() => undefined}>
            <View style={{ padding: spazio.md, gap: spazio.sm, borderTopWidth: 1, borderColor: c.divisore }}>
              {!senzaRete && !senzaDrive && <Testo variante="sezione">{t('Come inviarle')}</Testo>}
              {senzaRete ? (
                <>
                  <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: spazio.sm, padding: spazio.md, borderRadius: raggio.md, borderWidth: 1, borderColor: c.warningBorder, backgroundColor: c.warningLight }}>
                    <WifiOff size={20} color={c.warning} />
                    <Testo variante="aiuto" tono="main" style={{ flex: 1 }}>{t('Nessuna rete. Le pagine restano al sicuro sul telefono: partono da sole quando torna il Wi-Fi.')}</Testo>
                  </View>
                  <Pulsante variante="primario" titolo={t('In attesa di rete')} disabilitato onPress={() => {}} />
                </>
              ) : senzaDrive ? (
                <>
                  <Testo variante="aiuto">{t('Per inviare con Drive serve l\'account Google usato da ArchiView sul PC.')}</Testo>
                  <Pulsante variante="primario" titolo={t('Collega Drive')} onPress={p.onCollegaDrive} />
                  <Pulsante variante="secondario" titolo={t('Invia via Wi-Fi al PC')} onPress={() => p.onVia('wifi')} />
                </>
              ) : (
              <>
              <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: spazio.sm }}>
                {vie.map(({ v, titolo }) => {
                  const scelta = p.via === v;
                  return (
                    <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: scelta, disabled: !!p.invio }} accessibilityLabel={titolo} disabled={!!p.invio} onPress={() => p.onVia(v)}
                      style={({ pressed }) => ({ flex: 1, minHeight: TOCCO, alignItems: 'center', justifyContent: 'center', borderRadius: raggio.md, borderWidth: scelta ? 2 : 1, borderColor: scelta ? c.primary : c.border, backgroundColor: scelta ? c.primaryLight : pressed ? c.bgHover : c.bgPanel })}>
                      <Testo variante="controllo" tono={scelta ? 'accento' : 'main'}>{titolo}</Testo>
                    </Pressable>
                  );
                })}
              </View>
              <Testo variante="aiuto">{p.via === 'wifi' ? t('Subito e senza Drive: PC acceso, ArchiView aperto, stessa rete. Inquadra il QR del pannello «Dal telefono».') : t('Arrivano quando ArchiView è aperto sul PC, anche più tardi.')}</Testo>
              {p.via === 'wifi' && p.abbinamento && !p.invio && (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spazio.sm }}>
                  <Testo variante="aiuto" style={{ flex: 1 }}>{t('Collegato a «{archivio}» ({host})', p.abbinamento)}</Testo>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Inquadra di nuovo il QR')} onPress={p.onRiabbina} style={{ minHeight: TOCCO, justifyContent: 'center' }}>
                    <Testo variante="controllo" style={{ color: c.primary, textDecorationLine: 'underline' }}>{t('Inquadra di nuovo il QR')}</Testo>
                  </Pressable>
                </View>
              )}
              {p.invio ? (
                <View accessibilityLiveRegion="polite" accessibilityRole="progressbar" style={{ gap: spazio.sm }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Testo variante="controllo">{t('Invio in corso')}</Testo>
                    <Testo variante="controllo">{t('{fatte} di {totali}', p.invio)}</Testo>
                  </View>
                  <Avanzamento fatte={p.invio.fatte} totali={p.invio.totali} />
                </View>
              ) : (
                <>
                {altroArchivio && (
                  <View accessibilityRole="alert" style={{ padding: spazio.md, borderRadius: raggio.md, borderWidth: 1, borderColor: c.warningBorder, backgroundColor: c.warningLight }}>
                    <Testo variante="aiuto" tono="main">{p.archivioNuovo
                      ? t('Sul PC è aperto «{pc}», queste pagine sono di «{telefono}», che sul PC non c\'è ancora. Il PC le tiene da parte: le trovi nel pannello «Dal telefono», con «Crea archivio».', { pc: nomePc, telefono: p.archivio })
                      : t('Sul PC è aperto «{pc}», queste pagine sono di «{telefono}». Il PC le tiene da parte: le trovi nel pannello «Dal telefono», oppure entrano da sole quando apri «{telefono}».', { pc: nomePc, telefono: p.archivio })}</Testo>
                  </View>
                )}
                <Pulsante variante="primario" titolo={p.pagineInCoda === 1 ? t('Invia 1 pagina') : t('Invia {n} pagine', { n: p.pagineInCoda })} disabilitato={!p.pagineInCoda} onPress={p.onInvia} />
                </>
              )}
              </>
              )}
            </View>
          </Riquadro>
        )}
        {!!viaggio.righe.length && (
          <Riquadro titolo={t('In viaggio')} sezione={viaggio} tono="primary" destra={r => t('su Drive dalle {ora}', { ora: oraDi(r.partitoIl) })}>
            <View style={{ margin: spazio.md, padding: spazio.md, borderRadius: raggio.md, backgroundColor: c.primaryLight }}>
              <Testo variante="aiuto" tono="main">{t('Il PC non le ha ancora prese. Apri ArchiView sul PC con l\'archivio «{archivio}».', { archivio: p.archivio })}</Testo>
            </View>
          </Riquadro>
        )}
        {!!pc.righe.length && (
          <Riquadro titolo={t('Sul PC · oggi')} sezione={pc} tono="success" destra={r => t('alle {ora}', { ora: oraDi(r.arrivatoIl) })}>
            <View style={{ padding: spazio.md, borderTopWidth: 1, borderColor: c.divisore }}>
              <Testo variante="aiuto">{notaPc}</Testo>
            </View>
          </Riquadro>
        )}
        {vuoto && (
          <View accessible style={{ alignItems: 'center', gap: spazio.sm, paddingHorizontal: spazio.lg, paddingVertical: spazio.lg }}>
            <Check size={28} color={c.success} />
            <Testo variante="sezione">{t('Tutte le pagine sono sul PC')}</Testo>
            <Testo variante="aiuto" style={{ textAlign: 'center' }}>{t('Le nuove scansioni compaiono qui finché non le invii.')}</Testo>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
