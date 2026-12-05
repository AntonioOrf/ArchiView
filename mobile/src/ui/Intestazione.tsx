import { useState, type ComponentType, type ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, MoreHorizontal, X } from 'lucide-react-native';
import { t } from '../lingua';
import { raggio, spazio, TOCCO, useColori } from '../theme';
import { Testo } from './Testo';

type Icona = ComponentType<{ size?: number; color?: string }>;
export type VoceAltre = { titolo: string; icona: Icona; pericolo?: boolean; onPress: () => void };

type Props = { titolo: string; sotto?: string; onIndietro?: () => void; chiudi?: boolean; azioni?: ReactNode; altre?: VoceAltre[]; mono?: boolean; piccolo?: boolean; etichettaIndietro?: string };

function Altre({ voci }: { voci: VoceAltre[] }) {
  const c = useColori();
  const margini = useSafeAreaInsets();
  const [aperto, setAperto] = useState(false);
  const chiudi = () => setAperto(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Altre azioni')} onPress={() => setAperto(true)} hitSlop={4}
        style={({ pressed }) => ({ width: TOCCO, height: TOCCO, alignItems: 'center', justifyContent: 'center', borderRadius: raggio.tondo, backgroundColor: pressed ? c.bgHover : 'transparent' })}>
        <MoreHorizontal size={22} color={c.textMain} />
      </Pressable>
      <Modal visible={aperto} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={chiudi}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable accessible={false} importantForAccessibility="no" onPress={chiudi} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20, 19, 18, 0.45)' }} />
          <View accessibilityViewIsModal style={{ backgroundColor: c.bgPanel, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: spazio.md, paddingTop: spazio.sm, paddingBottom: spazio.md + margini.bottom, gap: spazio.sm }}>
            <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: spazio.sm }} />
            {voci.map(v => (
              <Pressable key={v.titolo} accessibilityRole="menuitem" accessibilityLabel={v.titolo} onPress={() => { chiudi(); v.onPress(); }}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spazio.md, minHeight: TOCCO + spazio.sm, paddingHorizontal: spazio.md, borderRadius: raggio.lg, backgroundColor: pressed ? c.bgHover : c.bgBase })}>
                <v.icona size={22} color={v.pericolo ? c.dangerText : c.textMuted} />
                <Testo variante="controllo" tono={v.pericolo ? 'danger' : 'main'} style={{ flex: 1 }}>{v.titolo}</Testo>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" accessibilityLabel={t('Chiudi')} onPress={chiudi}
              style={({ pressed }) => ({ minHeight: TOCCO, alignItems: 'center', justifyContent: 'center', borderRadius: raggio.lg, backgroundColor: pressed ? c.bgHover : 'transparent' })}>
              <Testo variante="controllo" tono="muted">{t('Chiudi')}</Testo>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

export function Intestazione({ titolo, sotto, onIndietro, chiudi, azioni, altre, mono, piccolo, etichettaIndietro }: Props) {
  const c = useColori();
  const Freccia = chiudi ? X : ArrowLeft;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.sm, paddingHorizontal: spazio.sm + spazio.xs, paddingTop: spazio.sm, paddingBottom: spazio.xs }}>
      {onIndietro ? (
        <Pressable accessibilityRole="button" accessibilityLabel={etichettaIndietro ?? (chiudi ? t('Chiudi') : t('Indietro'))} onPress={onIndietro} hitSlop={4}
          style={({ pressed }) => ({ width: TOCCO, height: TOCCO, alignItems: 'center', justifyContent: 'center', borderRadius: raggio.tondo, backgroundColor: pressed ? c.bgHover : 'transparent' })}>
          <Freccia size={22} color={c.textMain} strokeWidth={2} />
        </Pressable>
      ) : <View style={{ width: spazio.sm }} />}
      <View style={{ flex: 1 }}>
        <Testo variante={mono ? 'mono' : piccolo ? 'sezione' : 'titolo'} accessibilityRole="header" numberOfLines={2}
          style={mono ? { fontSize: 20, fontWeight: '500' } : piccolo ? { fontSize: 17 } : undefined}>{titolo}</Testo>
        {!!sotto && <Testo variante="aiuto">{sotto}</Testo>}
      </View>
      {azioni}
      {!!altre?.length && <Altre voci={altre} />}
    </View>
  );
}
