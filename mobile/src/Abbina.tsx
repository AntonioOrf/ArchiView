import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Camera as IconaCamera } from 'lucide-react-native';
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import { useBarcodeScannerOutput, type Barcode } from 'react-native-vision-camera-barcode-scanner';
import { t } from './lingua';
import { colori } from './theme/colori';
import { raggio, spazio, useColori } from './theme';
import { Intestazione } from './ui/Intestazione';
import { Pulsante } from './ui/Pulsante';
import { Testo } from './ui/Testo';
import { leggiQr, verificaAbbinamento, type Abbinamento } from './wifi';

type Props = {
  onAbbinato: (a: Abbinamento, archivio: string) => void;
  onAnnulla: () => void;
};

const scuro = colori.scuro;

const angolo = (v: 'top' | 'bottom', h: 'left' | 'right') => ({
  position: 'absolute', [v]: 0, [h]: 0, width: 44, height: 44,
  [h === 'left' ? 'borderLeftWidth' : 'borderRightWidth']: 4, [v === 'top' ? 'borderTopWidth' : 'borderBottomWidth']: 4,
  borderColor: scuro.info,
  [(v === 'top' ? 'borderTop' : 'borderBottom') + (h === 'left' ? 'LeftRadius' : 'RightRadius')]: 14
}) as const;

export function Abbina({ onAbbinato, onAnnulla }: Props) {
  const c = useColori();
  const device = useCameraDevice('back');
  const { hasPermission, requestPermission } = useCameraPermission();
  const [stato, setStato] = useState(() => t('Inquadra il codice QR sul computer.'));
  const inVerifica = useRef(false);

  const letti = useCallback((codici: Barcode[]) => {
    if (inVerifica.current) return;
    for (const codice of codici) {
      if (!codice.rawValue) continue;
      const a = leggiQr(codice.rawValue);
      if (!a) { setStato(t('Questo QR non è di ArchiView.')); continue; }
      inVerifica.current = true;
      setStato(t('Collegamento a {host}…', { host: a.host }));
      verificaAbbinamento(a)
        .then(archivio => onAbbinato(a, archivio))
        .catch(e => {
          console.warn('[abbina] desktop non raggiungibile', e);
          setStato(t('Computer non raggiungibile: stessa rete Wi-Fi? Riprova.'));
          inVerifica.current = false;
        });
      return;
    }
  }, [onAbbinato]);
  const qr = useBarcodeScannerOutput({
    barcodeFormats: ['qr-code'],
    onBarcodeScanned: letti,
    onError: e => console.warn('[abbina] lettore QR', e)
  });

  if (!hasPermission || !device) {
    return (
      <View style={{ flex: 1 }}>
        <Intestazione titolo={t('Abbina col computer')} sotto={t('Wi-Fi diretto')} onIndietro={onAnnulla} />
        <View style={{ flex: 1, padding: spazio.lg, gap: spazio.md, justifyContent: 'center' }}>
          <IconaCamera size={40} color={c.textMuted} />
          <Testo variante="sezione" accessibilityRole="header">{device ? t('Serve la fotocamera') : t('Nessuna fotocamera posteriore')}</Testo>
          <Testo>{device ? t('L\'abbinamento usa la fotocamera per leggere il QR.') : t('Senza fotocamera non si legge il QR: usa l\'invio con Google Drive.')}</Testo>
          {device && <Pulsante variante="primario" titolo={t('Consenti')} onPress={requestPermission} />}
        </View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: scuro.bgBase }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 28, paddingBottom: spazio.md, gap: spazio.xs }}>
        <Testo variante="aiuto" style={{ fontSize: 12, color: scuro.textMuted }}>{t('Wi-Fi diretto')}</Testo>
        <Testo variante="titolo" accessibilityRole="header" style={{ fontSize: 24, color: scuro.textMain }}>{t('Abbina col computer')}</Testo>
      </View>
      <View style={{ flex: 1, marginHorizontal: spazio.md, borderRadius: 20, overflow: 'hidden' }}>
        <Camera style={StyleSheet.absoluteFill} device={device} isActive outputs={[qr]} />
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <View style={{ width: 240, height: 240 }}>
            <View style={angolo('top', 'left')} />
            <View style={angolo('top', 'right')} />
            <View style={angolo('bottom', 'left')} />
            <View style={angolo('bottom', 'right')} />
          </View>
        </View>
        <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: spazio.md, right: spazio.md, bottom: 20, alignSelf: 'center', alignItems: 'center' }}>
          <View style={{ paddingVertical: spazio.sm, paddingHorizontal: 14, borderRadius: raggio.tondo, backgroundColor: 'rgba(15, 16, 18, 0.85)' }}>
            <Testo style={{ fontSize: 14, color: scuro.textMain, textAlign: 'center' }}>{stato}</Testo>
          </View>
        </View>
      </View>
      <View style={{ padding: spazio.md, paddingBottom: 28 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Annulla')} onPress={onAnnulla}
          style={({ pressed }) => ({ minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: scuro.border, backgroundColor: pressed ? scuro.bgHover : 'transparent' })}>
          <Testo style={{ color: scuro.textMain }}>{t('Annulla')}</Testo>
        </Pressable>
      </View>
    </View>
  );
}
