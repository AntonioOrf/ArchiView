import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, TextInput, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Copy } from 'lucide-react-native';
import { t } from '../lingua';
import { spazio, tipo, useColori } from '../theme';
import { Pulsante } from '../ui/Pulsante';
import { Testo } from '../ui/Testo';

type Props = {
  visibile: boolean;
  titolo: string;
  testo: string | null;
  pagine: number;
  occupato: boolean;
  onCorreggi: (testo: string) => void;
  onCopia: (testo: string) => void;
  onCopiaTutte: () => void;
  onChiudi: () => void;
};

export function TestoPagina(p: Props) {
  const c = useColori();
  const margini = useSafeAreaInsets();
  const [valore, setValore] = useState(p.testo ?? '');
  const campo = useRef<TextInputInstance>(null);
  const [ultimo, setUltimo] = useState(p.testo);
  if (p.testo !== ultimo) { setUltimo(p.testo); setValore(p.testo ?? ''); }
  useEffect(() => { if (p.testo !== null) setTimeout(() => campo.current?.setSelection(0, 0), 0); }, [p.testo]);
  const salva = () => { if (p.testo !== null && valore !== p.testo) p.onCorreggi(valore); };
  const chiudi = () => { salva(); p.onChiudi(); };

  return (
    <Modal visible={p.visibile} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={chiudi}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessible={false} importantForAccessibility="no" onPress={chiudi} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20, 19, 18, 0.55)' }} />
        <View accessibilityViewIsModal style={{ height: '70%', backgroundColor: c.bgPanel, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: spazio.sm, paddingBottom: spazio.lg + margini.bottom, gap: spazio.sm + 4 }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border }} />
          <Testo variante="sezione" accessibilityRole="header" style={{ fontSize: 18, marginTop: spazio.xs }}>{p.titolo}</Testo>
          {p.testo === null ? (
            <View accessibilityLiveRegion="polite" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spazio.sm }}>
              <ActivityIndicator color={c.primary} />
              <Testo variante="aiuto">{t('Riconosco il testo…')}</Testo>
            </View>
          ) : (
            <TextInput
              ref={campo} accessibilityLabel={t('Testo riconosciuto')} value={valore} onChangeText={setValore} onBlur={salva} multiline textAlignVertical="top" spellCheck={false} autoCorrect={false}
              placeholder={t('Nessun testo riconosciuto in questa pagina.')} placeholderTextColor={c.textPlaceholder} selectionColor={c.primary}
              style={[tipo.voce, { flex: 1, padding: spazio.md - 2, lineHeight: 27, color: c.textMain, backgroundColor: c.bgBase, borderWidth: 1, borderColor: c.divisore, borderRadius: 14 }]}
            />
          )}
          <Testo variante="aiuto">{t('Le correzioni restano col documento.')}</Testo>
          <View style={{ flexDirection: 'row', gap: spazio.sm }}>
            <Pulsante icona={Copy} titolo={t('Copia testo')} disabilitato={p.testo === null || !valore.trim()} style={{ flex: 1, minHeight: 50, borderRadius: 14 }}
              onPress={() => { salva(); p.onCopia(valore); }} />
            {p.pagine > 1 && <Pulsante titolo={t('Tutte le pagine')} caricamento={p.occupato && p.testo !== null} disabilitato={p.testo === null} style={{ flex: 1, minHeight: 50, borderRadius: 14 }} onPress={() => { salva(); p.onCopiaTutte(); }} />}
          </View>
          <Pulsante variante="primario" titolo={t('Chiudi')} style={{ minHeight: 52, borderRadius: 14 }} onPress={chiudi} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
