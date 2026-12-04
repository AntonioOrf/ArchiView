import type { ComponentType } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../lingua';
import { raggio, spazio, useColori } from '../theme';
import { Testo } from './Testo';

type Voce = { titolo: string; sotto: string; icona: ComponentType<{ size?: number; color?: string }>; onPress: () => void };

export function MenuPiu({ visibile, voci, onChiudi }: { visibile: boolean; voci: Voce[]; onChiudi: () => void }) {
  const c = useColori();
  const margini = useSafeAreaInsets();
  return (
    <Modal visible={visibile} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onChiudi}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessible={false} importantForAccessibility="no" onPress={onChiudi} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20, 19, 18, 0.55)' }} />
        <View accessibilityViewIsModal style={{ backgroundColor: c.bgPanel, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: spazio.md, paddingTop: 10, paddingBottom: 28 + margini.bottom, gap: spazio.sm }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: spazio.sm }} />
          {voci.map(v => (
            <Pressable
              key={v.titolo}
              accessibilityRole="menuitem"
              accessibilityLabel={`${v.titolo}, ${v.sotto}`}
              onPress={() => { onChiudi(); v.onPress(); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, padding: 14, borderRadius: raggio.lg, backgroundColor: pressed ? c.bgHover : c.bgBase })}
            >
              <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primaryLight }}>
                <v.icona size={22} color={c.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Testo variante="sezione">{v.titolo}</Testo>
                <Testo variante="aiuto">{v.sotto}</Testo>
              </View>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Chiudi')}
            onPress={onChiudi}
            style={({ pressed }) => ({ marginTop: 6, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: pressed ? c.bgHover : c.bgPanel })}
          >
            <Testo>{t('Chiudi')}</Testo>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
