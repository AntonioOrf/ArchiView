import { useState, type ComponentType } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Check, CloudUpload, Columns2, Crop, Palette, RotateCcw, RotateCw, ScanLine, ScanText, Scissors, Trash2, TriangleAlert } from 'lucide-react-native';
import { ScannerLotto } from '../contratto';
import { FILTRI, nomeFiltro, type Filtro } from '../filtri';
import { t } from '../lingua';
import { giorniRimasti, quantiGiorni, type DopoInvio } from '../pagine';
import { raggio, spazio, tipo, TOCCO, useColori } from '../theme';
import { Intestazione } from '../ui/Intestazione';
import { Pulsante } from '../ui/Pulsante';
import type { Parola } from '../testo';
import { Testo } from '../ui/Testo';
import { Zoom } from '../ui/Zoom';

export type PaginaVisore = { chiave: string; uri: string; etichetta?: string; nota?: string; doppia?: boolean; stato?: 'invio' | 'inviata'; inviatoIl?: string; filtro?: Filtro; sfocata?: boolean; modificata?: boolean };
type Azione = (i: number) => void;

type Props = {
  titolo: string;
  titoloMono?: boolean;
  pagine: PaginaVisore[];
  indice: number;
  onIndice: (i: number) => void;
  dopoInvio?: DopoInvio;
  occupato: boolean;
  onChiudi: () => void;
  onEtichetta?: (i: number, etichetta: string) => void;
  onNota?: (i: number, nota: string) => void;
  onRuota: Azione;
  onRitaglia: Azione;
  onRifai: Azione;
  onDividi?: Azione;
  onElimina: Azione;
  onRimanda?: Azione;
  onSepara?: Azione;
  separabile?: (i: number) => boolean;
  onTesto?: Azione;
  parole?: (i: number) => Parola[] | null;
  onCopia?: (testo: string) => void;
  onRiconosci?: Azione;
  filtri?: { onScegli: (i: number, f: Filtro | null) => void; onTutte: (f: Filtro | null) => void };
};

function Bottone({ titolo, icona: Icona, pericolo, spento, attivo, segnalata, onPress }: { titolo: string; icona: ComponentType<{ size?: number; color?: string }>; pericolo?: boolean; spento?: boolean; attivo?: boolean; segnalata?: boolean; onPress: () => void }) {
  const c = useColori();
  const colore = pericolo ? c.dangerText : segnalata ? c.warning : attivo ? c.primaryHover : c.textSecondary;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={titolo} accessibilityState={{ disabled: !!spento, ...(attivo !== undefined ? { expanded: attivo } : {}) }} disabled={spento} onPress={onPress}
      style={({ pressed }) => ({ width: 64, minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: spazio.xs, borderRadius: raggio.md, backgroundColor: pressed ? c.bgHover : segnalata ? c.warningLight : attivo ? c.primaryLight : 'transparent', opacity: spento ? 0.5 : 1 })}
    >
      <Icona size={20} color={colore} />
      <Testo variante="aiuto" numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ color: colore }}>{titolo}</Testo>
    </Pressable>
  );
}

export function Visore(p: Props) {
  const c = useColori();
  const [pannello, setPannello] = useState(false);
  const n = p.pagine.length;
  const i = Math.min(p.indice, n - 1);
  const pg = p.pagine[i];
  const stato = pg.stato;
  const nome = pg.etichetta || t('Pagina {n}', { n: i + 1 });
  const scorri = (verso: 1 | -1) => { const j = i + verso; if (j >= 0 && j < n) p.onIndice(j); };

  const barra = { backgroundColor: c.bgPanel, borderColor: c.divisore, paddingHorizontal: spazio.md, paddingVertical: spazio.sm };
  const avvisoGiallo = !stato || (stato === 'inviata' && !!pg.modificata);
  const avviso = stato === 'invio'
    ? t('In invio · sola lettura')
    : stato === 'inviata'
      ? pg.modificata
        ? t('Modificata dopo l\'invio: rimandala per aggiornare il PC')
        : p.dopoInvio?.modo === 'giorni'
          ? t('Sul PC · resta sul telefono ancora {giorni}', { giorni: quantiGiorni(giorniRimasti(pg.inviatoIl, p.dopoInvio.giorni, new Date())) })
          : t('Sul PC')
      : pg.sfocata
        ? t('Sembra mossa o sfocata: ingrandisci e, se serve, «Rifai».')
        : null;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Intestazione titolo={t('Pagina {i} di {n}', { i: i + 1, n })} piccolo onIndietro={p.onChiudi} />
      {avviso && (
        <View accessibilityRole="text" accessibilityLiveRegion="polite" style={[barra, { flexDirection: 'row', alignItems: 'center', gap: spazio.sm, borderBottomWidth: 1 }, avvisoGiallo && { marginHorizontal: spazio.md, marginTop: spazio.sm, borderRadius: raggio.md, borderBottomWidth: 0, backgroundColor: c.warningLight }]}>
          {stato === 'invio' ? <CloudUpload size={18} color={c.primary} /> : stato === 'inviata' && !pg.modificata ? <Check size={18} color={c.primary} /> : <TriangleAlert size={18} color={c.warning} />}
          <Testo variante="aiuto" tono="main" style={[{ flex: 1 }, avvisoGiallo && { color: c.warning }]}>{avviso}</Testo>
        </View>
      )}

      <View style={{ flex: 1, margin: spazio.md, borderRadius: raggio.md, overflow: 'hidden', backgroundColor: c.bgHover }}>
        <Zoom key={pg.chiave} uri={pg.uri} etichetta={nome} onScorri={scorri} parole={p.parole?.(i)} onCopia={p.onCopia} onRiconosci={p.onRiconosci && !p.occupato && stato !== 'invio' ? () => p.onRiconosci!(i) : undefined} />
        {p.occupato && <ActivityIndicator size="large" color={c.primary} accessibilityLabel={t('Elaborazione della pagina')} style={{ position: 'absolute', top: spazio.md, right: spazio.md, padding: spazio.sm, borderRadius: raggio.tondo, backgroundColor: c.bgPanel }} />}
      </View>

      {stato !== 'invio' && (
        <>
          {(p.onEtichetta || p.onNota) && (
            <View style={{ flexDirection: 'row', gap: spazio.sm, marginHorizontal: spazio.md, marginBottom: spazio.md, padding: spazio.md, backgroundColor: c.bgPanel, borderWidth: 1, borderColor: c.divisore, borderRadius: raggio.lg }}>
              {p.onEtichetta && (
                <View style={{ flex: 1, gap: spazio.xs }}>
                  <Testo variante="aiuto">{t('Carta')}</Testo>
                  <TextInput
                    accessibilityLabel={t('Etichetta di {nome}', { nome })} value={pg.etichetta || ''} onChangeText={s => p.onEtichetta!(i, s)} editable={!p.occupato}
                    placeholder={t('Es. 12v')} placeholderTextColor={c.textPlaceholder} maxLength={ScannerLotto.LIMITI.etichetta} selectionColor={c.primary}
                    style={[tipo.mono, { minHeight: TOCCO, paddingHorizontal: spazio.md, color: c.textMain, backgroundColor: c.bgPanel, borderWidth: 1, borderColor: c.borderInput, borderRadius: raggio.md }]}
                  />
                </View>
              )}
              {p.onNota && (
                <View style={{ flex: 2, gap: spazio.xs }}>
                  <Testo variante="aiuto">{t('Nota')}</Testo>
                  <TextInput
                    accessibilityLabel={t('Nota di {nome}', { nome })} value={pg.nota || ''} onChangeText={s => p.onNota!(i, s)} editable={!p.occupato}
                    placeholder={t('Es. rifilata, macchia')} placeholderTextColor={c.textPlaceholder} maxLength={ScannerLotto.LIMITI.notaPagina} selectionColor={c.primary}
                    style={[tipo.voce, { minHeight: TOCCO, paddingHorizontal: spazio.md, color: c.textMain, backgroundColor: c.bgPanel, borderWidth: 1, borderColor: c.borderInput, borderRadius: raggio.md }]}
                  />
                </View>
              )}
            </View>
          )}
        <View style={[barra, { gap: spazio.xs, borderTopWidth: 1 }]}>
          {p.filtri && pannello && (
            <View style={{ gap: spazio.xs }}>
              <View accessibilityRole="radiogroup" accessibilityLabel={t('Filtro della pagina')} style={{ flexDirection: 'row', gap: spazio.sm }}>
                {FILTRI.map(valore => {
                  const nome = nomeFiltro(valore);
                  const scelto = (pg.filtro ?? null) === valore;
                  return (
                    <Pressable key={nome} accessibilityRole="radio" accessibilityState={{ checked: scelto, disabled: p.occupato }} disabled={p.occupato}
                      onPress={() => p.filtri!.onScegli(i, valore)}
                      style={({ pressed }) => ({ flex: 1, minHeight: TOCCO, alignItems: 'center', justifyContent: 'center', borderRadius: raggio.md, borderWidth: scelto ? 2 : 1, borderColor: scelto ? c.primary : c.divisore, backgroundColor: pressed ? c.bgHover : scelto ? c.primaryLight : c.bgPanel, opacity: p.occupato ? 0.5 : 1 })}>
                      <Testo variante="controllo" numberOfLines={1} maxFontSizeMultiplier={1.5} tono={scelto ? 'accento' : 'main'}>{nome}</Testo>
                    </Pressable>
                  );
                })}
              </View>
              {n > 1 && <Pulsante variante="ghost" titolo={t('Usa per tutte')} disabilitato={p.occupato} onPress={() => p.filtri!.onTutte(pg.filtro ?? null)} style={{ alignSelf: 'flex-end' }} />}
            </View>
          )}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="toolbar" contentContainerStyle={{ gap: spazio.xs }}>
            <Bottone titolo={t('Ruota')} icona={RotateCw} spento={p.occupato} onPress={() => p.onRuota(i)} />
            <Bottone titolo={t('Ritaglia')} icona={Crop} spento={p.occupato} onPress={() => p.onRitaglia(i)} />
            {p.filtri && <Bottone titolo={t('Filtri')} icona={Palette} attivo={pannello} onPress={() => setPannello(v => !v)} />}
            {p.onTesto && <Bottone titolo={t('Testo')} icona={ScanText} spento={p.occupato} onPress={() => p.onTesto!(i)} />}
            <Bottone titolo={t('Rifai')} icona={ScanLine} spento={p.occupato} segnalata={!!pg.sfocata} onPress={() => p.onRifai(i)} />
            {p.onDividi && <Bottone titolo={t('Dividi')} icona={Columns2} spento={p.occupato || !!pg.doppia} onPress={() => p.onDividi!(i)} />}
            {p.onSepara && <Bottone titolo={t('Separa')} icona={Scissors} spento={p.occupato || i === 0 || p.separabile?.(i) === false} onPress={() => p.onSepara!(i)} />}
            <Bottone titolo={t('Elimina')} icona={Trash2} pericolo spento={p.occupato} onPress={() => p.onElimina(i)} />
          </ScrollView>
          {stato === 'inviata' && p.onRimanda && <Pulsante variante="primario" icona={RotateCcw} titolo={t('Rimanda al PC')} disabilitato={p.occupato} onPress={() => p.onRimanda!(i)} style={{ alignSelf: 'stretch' }} />}
        </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}
