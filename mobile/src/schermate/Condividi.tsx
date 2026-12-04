import { useState } from 'react';
import { Modal, Pressable, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Formato } from '../esporta';
import { t } from '../lingua';
import { raggio, spazio, TOCCO, useColori } from '../theme';
import { Collegamento } from './Impostazioni';
import { Pulsante } from '../ui/Pulsante';
import { Testo } from '../ui/Testo';

type Props = {
  visibile: boolean;
  pagine: number;
  cartellaScelta: boolean;
  occupato: boolean;
  onChiudi: () => void;
  onCondividi: (f: Formato, ricercabile: boolean) => void;
  onSalva: (f: Formato, ricercabile: boolean) => void;
  onCambiaCartella: () => void;
};

export function Condividi(p: Props) {
  const c = useColori();
  const margini = useSafeAreaInsets();
  const [formato, setFormato] = useState<Formato>('pdf');
  const [ricercabile, setRicercabile] = useState(true);
  const conTesto = formato === 'pdf' && ricercabile;
  const condivisibile = formato === 'pdf' || p.pagine === 1;
  const scelte: { f: Formato; titolo: string; sotto: string }[] = [
    { f: 'pdf', titolo: t('Un file con tutte le pagine'), sotto: 'PDF' },
    { f: 'jpeg', titolo: t('Immagini JPEG'), sotto: p.pagine === 1 ? t('Un\'immagine') : t('Una per pagina · {n} file', { n: p.pagine }) }
  ];

  return (
    <Modal visible={p.visibile} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={p.onChiudi}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel={t('Chiudi')} onPress={p.onChiudi} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20, 19, 18, 0.55)' }} />
        <View accessibilityViewIsModal style={{ backgroundColor: c.bgPanel, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28 + margini.bottom, gap: 12 }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border }} />
          <Testo variante="sezione" accessibilityRole="header" style={{ fontSize: 18, marginTop: 4 }}>{t('Condividi o salva')}</Testo>

          <View accessibilityRole="radiogroup" accessibilityLabel={t('Formato')} style={{ borderWidth: 1, borderColor: c.divisore, borderRadius: raggio.lg, overflow: 'hidden' }}>
            {scelte.map((s, i) => {
              const scelta = s.f === formato;
              return (
                <Pressable key={s.f} accessibilityRole="radio" accessibilityState={{ checked: scelta }} accessibilityLabel={`${s.titolo}, ${s.sotto}`} onPress={() => setFormato(s.f)}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spazio.md, paddingVertical: 14, minHeight: TOCCO + spazio.md, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderColor: c.divisore, backgroundColor: pressed ? c.bgHover : scelta ? c.primaryLight : c.bgPanel })}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: scelta ? c.primary : c.borderInput, alignItems: 'center', justifyContent: 'center' }}>
                    {scelta && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary }} />}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Testo variante="sezione">{s.titolo}</Testo>
                    <Testo variante="aiuto" style={{ color: c.textSecondary }}>{s.sotto}</Testo>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {formato === 'pdf' && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.md, minHeight: TOCCO, paddingVertical: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: c.divisore, borderRadius: raggio.lg }}>
              <Testo style={{ flex: 1 }}>{t('Testo cercabile nel PDF')}</Testo>
              <Switch value={ricercabile} onValueChange={setRicercabile} accessibilityLabel={t('Testo cercabile nel PDF')}
                trackColor={{ false: c.borderInput, true: c.primary }} thumbColor={ricercabile ? c.onPrimary : c.textMuted} />
            </View>
          )}

          <View style={{ flexDirection: 'row', gap: spazio.sm }}>
            <Pulsante variante="primario" titolo={t('Condividi…')} disabilitato={!condivisibile} caricamento={p.occupato} onPress={() => p.onCondividi(formato, conTesto)} style={{ flex: 1, minHeight: 52, borderRadius: 14 }} />
            <Pulsante titolo={t('Salva in Download')} caricamento={p.occupato} onPress={() => p.onSalva(formato, conTesto)} style={{ flex: 1, minHeight: 52, borderRadius: 14 }} />
          </View>
          {!condivisibile && <Testo variante="aiuto">{t('Condividi manda un file solo: per più immagini usa il PDF o «Salva in Download».')}</Testo>}
          {p.cartellaScelta
            ? <Testo variante="aiuto">{t('Salva nella cartella scelta l\'ultima volta.')}</Testo>
            : <Testo variante="aiuto">{t('La prima volta Android ti chiede la cartella: dentro «Download» creane una (per esempio «Scansioni») e usa quella, poi la ricorda. Download da sola non è ammessa.')}</Testo>}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {p.cartellaScelta ? <Collegamento titolo={t('Cambia cartella')} onPress={p.onCambiaCartella} /> : <View />}
            <Pressable accessibilityRole="button" accessibilityLabel={t('Chiudi')} onPress={p.onChiudi} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Testo style={{ color: c.textSecondary }}>{t('Chiudi')}</Testo>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
