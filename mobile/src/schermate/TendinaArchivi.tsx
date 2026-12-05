import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, FileText, Plus } from 'lucide-react-native';
import { t } from '../lingua';
import { nomeArchivioValido } from '../scelta';
import { spazio, TOCCO, useColori } from '../theme';
import { Campo } from '../ui/Campo';
import { Pulsante } from '../ui/Pulsante';
import { Testo } from '../ui/Testo';
import { Gruppo, Voce } from '../ui/Voce';

type Props = {
  archivi: string[];
  attuale?: { nome: string; nuovo: boolean };
  onScegli: (nome: string, nuovo: boolean) => void;
  onChiudi?: () => void;
  testa?: ReactNode;
  onDocumenti: () => void;
  inDocumenti?: boolean;
  onAggiorna?: () => Promise<boolean>;
};

function Contenuto({ archivi, attuale: inUsoArchivio, onScegli, onChiudi, testa, onDocumenti, inDocumenti, onAggiorna }: Props) {
  const attuale = inDocumenti ? undefined : inUsoArchivio;
  const c = useColori();
  const [creando, setCreando] = useState(false);
  const [nome, setNome] = useState('');
  const [aggiorno, setAggiorno] = useState(() => !!onChiudi && !!onAggiorna);
  const [nonAggiornato, setNonAggiornato] = useState(false);
  const fine = (ok: boolean) => { setNonAggiornato(!ok); setAggiorno(false); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (aggiorno) onAggiorna?.().then(fine); }, []);
  const aggiorna = () => {
    if (!onAggiorna || aggiorno) return;
    setAggiorno(true);
    onAggiorna().then(fine);
  };
  const pulito = nome.trim();
  const valido = nomeArchivioValido(pulito);
  const esiste = archivi.includes(pulito);
  const tutti = inUsoArchivio && !archivi.includes(inUsoArchivio.nome) ? [inUsoArchivio.nome, ...archivi] : archivi;
  const titolo = inDocumenti ? t('Documenti') : attuale?.nome;

  return (
    <View style={{ gap: spazio.md - 6, paddingBottom: spazio.md }}>
      {(!titolo || !onChiudi) && (
        <View style={{ paddingHorizontal: spazio.md, paddingTop: spazio.sm, gap: 2 }}>
          <Testo variante="titolo" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 38 }}>ArchiScanner</Testo>
        </View>
      )}
      {testa}
      <Testo variante="aiuto" accessibilityRole="header" style={{ paddingHorizontal: spazio.md, paddingTop: spazio.sm }}>{t('Archivi · vanno al computer')}</Testo>
      {nonAggiornato && <Testo variante="aiuto" tono="danger" style={{ paddingHorizontal: spazio.md }}>{t('Elenco degli archivi non aggiornato: riprova.')}</Testo>}

      {!tutti.length && <Testo variante="aiuto" style={{ paddingHorizontal: spazio.md }}>{t('Nessun archivio su Drive: compaiono quelli sincronizzati col cloud dal computer.')}</Testo>}
      {(!!tutti.length || !creando) && (
        <Gruppo>
          {tutti.map((a, i) => {
            const inUso = a === attuale?.nome;
            return (
              <Voce key={a} titolo={a} ultima={i === tutti.length - 1 && creando} evidenziata={inUso}
                sotto={inUso && attuale?.nuovo ? t('Creato qui · il computer lo crea alla prima ricezione') : inUso ? t('Archivio in uso') : undefined}
                destra={inUso ? <Check size={20} color={c.primaryHover} strokeWidth={2.5} accessibilityLabel={t('Archivio in uso')} /> : undefined}
                onPress={() => onScegli(a, a === inUsoArchivio?.nome ? !!inUsoArchivio.nuovo : false)} />
            );
          })}
          {!creando && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setCreando(true)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spazio.sm, minHeight: TOCCO, paddingHorizontal: spazio.md, backgroundColor: pressed ? c.bgHover : 'transparent' })}
            >
              <Plus size={20} color={c.primaryHover} strokeWidth={2.25} />
              <Testo variante="controllo" tono="accento" style={{ fontWeight: '600' }}>{t('Nuovo archivio')}</Testo>
            </Pressable>
          )}
        </Gruppo>
      )}

      {creando && (
        <View style={{ paddingHorizontal: spazio.md, gap: spazio.sm }}>
            <Campo etichetta={t('Nome del nuovo archivio')} placeholder={t('Diventa la cartella sul computer')} value={nome} onChangeText={setNome} maxLength={200} autoFocus />
            {!!pulito && !valido && <Testo variante="aiuto" tono="danger">{t('Nome non valido come cartella: niente \\ / : * ? " < > |, né punto finale.')}</Testo>}
            {esiste && <Testo variante="aiuto">{t('Esiste già: si userà quello.')}</Testo>}
            <View style={{ flexDirection: 'row', gap: spazio.sm }}>
              <Pulsante variante="primario" titolo={esiste ? t('Usa «{nome}»', { nome: pulito }) : t('Crea archivio')} disabilitato={!valido} style={{ flex: 1 }}
                onPress={() => { onScegli(pulito, !esiste); setNome(''); setCreando(false); }} />
              <Pulsante variante="ghost" titolo={t('Annulla')} onPress={() => { setCreando(false); setNome(''); }} />
            </View>
        </View>
      )}

      <Gruppo>
        <Voce titolo={t('Documenti')} sotto={`${t('Ricevute, articoli, fotocopie')} · ${t('Solo su questo telefono')}`} icona={FileText} ultima evidenziata={inDocumenti}
          destra={inDocumenti ? <Check size={20} color={c.primaryHover} strokeWidth={2.5} accessibilityLabel={t('Sezione in uso')} /> : undefined}
          onPress={onDocumenti} />
      </Gruppo>

      {!!onChiudi && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spazio.md }}>
          {onAggiorna ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('Aggiorna l\'elenco degli archivi')} accessibilityState={{ busy: aggiorno }} disabled={aggiorno} onPress={aggiorna}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spazio.sm, minHeight: TOCCO, opacity: pressed ? 0.7 : 1 })}>
              {aggiorno && <ActivityIndicator color={c.textMuted} />}
              <Testo variante="controllo" tono="accento">{t('Aggiorna l\'elenco')}</Testo>
            </Pressable>
          ) : <View />}
          <Pulsante titolo={t('Chiudi l\'elenco')} etichetta={t('Chiudi l\'elenco degli archivi')} onPress={onChiudi} style={{ paddingHorizontal: spazio.md }} />
        </View>
      )}
    </View>
  );
}

export function TendinaArchivi(p: Props) {
  const c = useColori();
  const margini = useSafeAreaInsets();
  const scorri = useRef<ScrollViewInstance>(null);
  const inFondo = () => { if (Keyboard.isVisible()) scorri.current?.scrollToEnd(); };
  const elenco = <ScrollView ref={scorri} keyboardShouldPersistTaps="handled" onLayout={inFondo} onContentSizeChange={inFondo}><Contenuto {...p} /></ScrollView>;
  if (!p.onChiudi) {
    return (
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bgPanel }}>{elenco}</KeyboardAvoidingView>
    );
  }
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={p.onChiudi}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Pressable accessibilityLabel={t('Chiudi l\'elenco degli archivi')} onPress={p.onChiudi} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20, 19, 18, 0.45)' }} />
        <View accessibilityViewIsModal style={{ maxHeight: '85%', paddingTop: margini.top, backgroundColor: c.bgPanel, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden' }}>
          {elenco}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
