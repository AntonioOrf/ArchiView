import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { Miniatura } from '../ui/Miniatura';
import { Archive, Camera, Check, Folder, Pencil, Share2, Trash2 } from 'lucide-react-native';
import { ScannerLotto, type Pagina } from '../contratto';
import { t } from '../lingua';
import { uriAnteprima, type Bozza } from '../lotti';
import { quantiGiorni, type DopoInvio } from '../pagine';
import { percorsoLeggibile, type SchedaScelta } from '../scelta';
import { raggio, spazio, tipo, TOCCO, useColori } from '../theme';
import { SPORGENZA_BARRA } from '../ui/BarraFondo';
import { Campo } from '../ui/Campo';
import { ContaSpostate, Griglia, useFinestra, useMisure } from '../ui/Griglia';
import { Intestazione } from '../ui/Intestazione';
import { Pulsante } from '../ui/Pulsante';
import { Avanzamento, Pallino, PrimoInvio, type StatoRiga } from '../ui/StatoInvio';
import { quando } from '../elencoDocumenti';
import { minuscola } from './Archivio';
import { SegnoScelta, TestataSelezione, useSelezione } from '../ui/Selezione';
import { Testo } from '../ui/Testo';

type Cella = { b: Bozza; pg: Pagina; indice: number; inviata: boolean };
export type Percorso = { stato: Exclude<StatoRiga, 'telefono'>; partitoIl?: string; fatte?: number; totali?: number; arrivatoIl?: string };

function DovePagine({ percorso: r }: { percorso: Percorso }) {
  const c = useColori();
  const adesso = new Date();
  const ora = (iso?: string) => (iso ? ` · ${minuscola(quando(iso, adesso))}` : '');
  const corrente = r.stato === 'caricamento' ? 1 : r.stato === 'drive' ? 2 : 4;
  const passi: { titolo: string; sotto?: ReactNode }[] = [
    { titolo: t('Partite dal telefono') + ora(r.partitoIl) },
    {
      titolo: corrente === 1 ? t('In caricamento su Drive · {fatte} di {totali}', { fatte: r.fatte ?? 0, totali: r.totali ?? 0 }) : t('In caricamento su Drive'),
      sotto: corrente === 1 && <Avanzamento fatte={r.fatte ?? 0} totali={r.totali ?? 0} />
    },
    { titolo: t('Su Drive, in attesa del computer'), sotto: corrente === 2 && <Testo variante="aiuto">{t('Arriva quando il computer con ArchiView è acceso')}</Testo> },
    { titolo: t('Arrivate sul computer') + (corrente === 4 ? ora(r.arrivatoIl) : '') }
  ];
  return (
    <View accessibilityLiveRegion="polite" style={{ marginHorizontal: spazio.md, padding: spazio.md, backgroundColor: c.bgPanel, borderWidth: 1, borderColor: c.divisore, borderRadius: raggio.lg }}>
      <Testo variante="sezione" accessibilityRole="header" style={{ marginBottom: spazio.sm }}>{t('Dove sono le pagine')}</Testo>
      {passi.map((p, i) => {
        const fatto = i < corrente;
        const qui = i === corrente;
        return (
          <View key={i} style={{ flexDirection: 'row', gap: spazio.sm }}>
            <View style={{ alignItems: 'center' }}>
              <Pallino stato={fatto ? 'arrivato' : qui ? (i === 1 ? 'caricamento' : 'drive') : 'futuro'} />
              {i < passi.length - 1 && <View style={{ width: 2, flex: 1, minHeight: spazio.md, backgroundColor: fatto ? c.successBorder : c.border }} />}
            </View>
            <View style={{ flex: 1, gap: spazio.xs, paddingTop: 4, paddingBottom: spazio.md }}>
              <Testo variante="aiuto" style={{ fontWeight: '600', color: fatto ? c.success : qui ? c.primaryHover : c.textMuted }}>{p.titolo}</Testo>
              {p.sotto}
            </View>
          </View>
        );
      })}
    </View>
  );
}

type Props = {
  scheda: SchedaScelta;
  archivio: string;
  lotti: Bozza[];
  inviati: Bozza[];
  inInvio?: string;
  percorso?: Percorso;
  primoInvio: boolean;
  suDrive: string[];
  numera: boolean;
  onNumera: (v: boolean) => void;
  cartaIniziale: string;
  onCartaIniziale: (v: string) => void;
  titoloSmistare: string;
  onTitoloSmistare: (v: string) => void;
  notaSmistare: string;
  onNotaSmistare: (v: string) => void;
  dopoInvio: DopoInvio;
  attesa: ReactNode;
  onIndietro: () => void;
  onApri: (indice: number) => void;
  onTogliInviate: () => void;
  onRimandaInviate: () => void;
  onRimandaPagine: (indici: number[]) => void;
  onCambiaCartella?: () => void;
  rinominabile?: boolean;
  notaScheda?: { testo: string; partita: boolean };
  onModifica?: (m: { segnatura?: string; nota?: string }) => void;
  onElimina?: () => void;
  onFotoLibera: () => void;
  onCondividi?: () => void;
  onEliminaPagine: (indici: number[]) => void;
  onRiordina?: (da: number, a: number, insieme: number[]) => void;
};

export function Scheda(p: Props) {
  const c = useColori();
  const { lato } = useMisure();
  const finestra = useFinestra();
  const daInviare = p.lotti.flatMap(b => b.pagine.map(pg => ({ b, pg })));
  const inViaggio = (b: Bozza) => p.suDrive.includes(b.id);
  const inviate = p.inviati.flatMap(b => b.pagine.map(pg => ({ b, pg })));
  const nViaggio = p.inviati.filter(inViaggio).reduce((n, b) => n + b.pagine.length, 0);
  const celle: Cella[] = [...daInviare, ...inviate].map((x, indice) => ({ ...x, indice, inviata: indice >= daInviare.length }));
  const titolo = p.scheda.tipo === 'smistare' ? t('Da smistare') : p.scheda.segnatura || p.scheda.id;
  const sotto = p.scheda.tipo === 'smistare' ? `${p.archivio} · ${t('da smistare al computer')}` : undefined;
  const cartella = p.scheda.tipo === 'nuova' ? p.scheda.cartella || '' : null;
  const conta = (n: number) => (n === 1 ? t('1 pagina') : t('{n} pagine', { n }));
  const [modifica, setModifica] = useState<{ segnatura: string; nota: string } | null>(null);
  const sel = useSelezione();
  const selezionabile = (x: Cella) => p.inInvio !== x.b.id;


  const riquadro = { marginHorizontal: spazio.md, marginTop: spazio.md, backgroundColor: c.bgPanel, borderWidth: 1, borderColor: c.divisore, borderRadius: raggio.lg };
  const testa = (
    <View>
      {p.attesa}
      {modifica !== null && (
        <View style={{ paddingHorizontal: spazio.md, paddingTop: spazio.md, gap: spazio.sm }}>
          {p.rinominabile && <Campo etichetta={t('Segnatura')} value={modifica.segnatura} onChangeText={v => setModifica({ ...modifica, segnatura: v })} maxLength={200} autoFocus selectTextOnFocus />}
          {p.notaScheda && (
            <Campo etichetta={p.notaScheda?.partita ? t('Nota da aggiungere') : t('Nota')} value={modifica.nota} onChangeText={v => setModifica({ ...modifica, nota: v })}
              placeholder={p.notaScheda?.partita ? t('Si aggiunge alla nota sul computer') : t('Cosa sono queste pagine')} multiline maxLength={ScannerLotto.LIMITI.nota} autoFocus={!p.rinominabile} />
          )}
          <View style={{ flexDirection: 'row', gap: spazio.sm }}>
            <Pulsante variante="primario" titolo={t('Salva')} disabilitato={!!p.rinominabile && !modifica.segnatura.trim()} style={{ flex: 1 }} onPress={() => {
              const segnatura = modifica.segnatura.trim();
              const nota = modifica.nota.trim();
              const m = {
                ...(p.rinominabile && p.scheda.tipo === 'nuova' && segnatura !== p.scheda.segnatura ? { segnatura } : {}),
                ...(p.notaScheda && nota !== p.notaScheda.testo ? { nota } : {})
              };
              if (Object.keys(m).length) p.onModifica?.(m);
              setModifica(null);
            }} />
            <Pulsante variante="ghost" titolo={t('Annulla')} onPress={() => setModifica(null)} />
          </View>
        </View>
      )}
      {cartella !== null && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('Cartella: {nome}', { nome: cartella ? percorsoLeggibile(cartella) : t('nessuna') })}${p.onCambiaCartella ? `. ${t('Cambia')}` : ''}`}
          disabled={!p.onCambiaCartella}
          onPress={p.onCambiaCartella}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spazio.sm, minHeight: TOCCO, paddingHorizontal: spazio.md, backgroundColor: pressed ? c.bgHover : 'transparent' })}
        >
          {cartella ? <Folder size={16} color={c.textSecondary} /> : <Archive size={16} color={c.textSecondary} />}
          <Testo numberOfLines={1} style={{ flexShrink: 1, fontSize: 14, color: c.textSecondary }}>{cartella ? t('Cartella: {nome}', { nome: percorsoLeggibile(cartella) }) : t('Nessuna cartella')}</Testo>
          {p.onCambiaCartella && <Testo variante="controllo" tono="accento" style={{ fontSize: 14, fontWeight: '600' }}>{t('Cambia')}</Testo>}
        </Pressable>
      )}
      <View style={[riquadro, { paddingHorizontal: spazio.md, paddingVertical: spazio.sm, gap: spazio.sm }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.md, minHeight: TOCCO }}>
          <Testo style={{ flex: 1 }}>{t('Numera le carte')}</Testo>
          <Switch value={p.numera} onValueChange={p.onNumera} accessibilityLabel={t('Numera le carte')}
            trackColor={{ false: c.borderInput, true: c.primary }} thumbColor={p.numera ? c.onPrimary : c.textMuted} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.md }}>
          <Testo variante="aiuto" tono="main" style={{ flex: 1, opacity: p.numera ? 1 : 0.5 }}>{t('Prima carta')}</Testo>
          <TextInput
            accessibilityLabel={t('Prima carta')} value={p.cartaIniziale} onChangeText={p.onCartaIniziale} editable={p.numera}
            maxLength={ScannerLotto.LIMITI.etichetta} placeholder="1r" placeholderTextColor={c.textPlaceholder}
            style={[tipo.mono, { width: 96, minHeight: TOCCO, paddingHorizontal: spazio.md, color: c.textMain, backgroundColor: c.bgPanel, borderWidth: 1, borderColor: c.borderInput, borderRadius: raggio.md, opacity: p.numera ? 1 : 0.5 }]}
          />
        </View>
      </View>
      <Pulsante variante="ghost" icona={Camera} titolo={t('Foto libera, senza ritaglio')} onPress={p.onFotoLibera} style={{ marginHorizontal: spazio.md, marginTop: spazio.xs, alignSelf: 'flex-start' }} />
      {p.onCondividi && (daInviare.length > 0 || inviate.length > 0) && (
        <Pulsante variante="primario" icona={Share2} titolo={t('Condividi o salva')} onPress={p.onCondividi} style={{ marginHorizontal: spazio.md }} />
      )}
      {p.scheda.tipo === 'smistare' && (
        <View style={[riquadro, { padding: spazio.md, gap: spazio.sm }]}>
          <Campo etichetta={t('Titolo')} placeholder={t('Es. la segnatura, se la sai')} value={p.titoloSmistare} onChangeText={p.onTitoloSmistare} maxLength={ScannerLotto.LIMITI.titolo} />
          <Campo etichetta={t('Nota')} placeholder={t('Cosa sono queste pagine')} value={p.notaSmistare} onChangeText={p.onNotaSmistare} multiline maxLength={ScannerLotto.LIMITI.nota} />
          <Testo variante="aiuto">{t('Valgono per le pagine in attesa e per la prossima scansione: li vedrai sul computer.')}</Testo>
        </View>
      )}
      {!daInviare.length && (
        <Testo variante="aiuto" style={{ paddingHorizontal: spazio.md, paddingTop: spazio.md }}>
          {inviate.length ? t('Nessuna pagina sul telefono.') : t('Nessuna pagina.')}
        </Testo>
      )}
    </View>
  );

  const bloccata = (x: Cella) => p.inInvio === x.b.id;
  const descrivi = ({ b, pg, indice, inviata }: Cella, scegliendo: boolean) => {
    const nome = pg.etichetta || t('Pagina {n}', { n: indice + 1 });
    const sfocata = !inviata && !!b.sfocate?.includes(pg.file);
    return {
      etichetta: [scegliendo ? nome : t('Apri {nome}', { nome }), p.inInvio === b.id ? t('in invio') : inviata ? t('inviata') : '', sfocata ? t('forse sfocata') : ''].filter(Boolean).join(', '),
      aiuto: scegliendo ? undefined : !inviata && p.onRiordina && daInviare.length > 1 ? t('Tieni premuto per selezionare, trascina per spostarla') : t('Tieni premuto per selezionare più pagine')
    };
  };
  const contenuto = (x: Cella, evidenza: boolean) => {
    const { b, pg, indice, inviata } = x;
    const ferma = bloccata(x);
    const sfocata = !inviata && !!b.sfocate?.includes(pg.file);
    return (
      <View style={{ width: lato, height: lato * 4 / 3, backgroundColor: c.bgHover, borderWidth: evidenza ? 3 : sfocata ? 2 : 1, borderColor: evidenza ? c.primary : sfocata ? c.warning : c.divisore, borderRadius: 10, overflow: 'hidden', opacity: sel.scelte && ferma ? 0.7 : 1 }}>
        <Miniatura uri={uriAnteprima(b, pg)} style={{ flex: 1 }} resizeMode="cover" />
        {ferma && <Testo variante="aiuto" numberOfLines={1} maxFontSizeMultiplier={1.5} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: c.primary, color: c.onPrimary, fontWeight: '600' }}>{t('In invio')}</Testo>}
        {inviata && p.suDrive.includes(b.id) && <Testo variante="aiuto" numberOfLines={1} maxFontSizeMultiplier={1.5} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: c.success, color: c.onPrimary, fontWeight: '600' }}>{t('Su Drive')}</Testo>}
        {!!pg.doppia && <Testo variante="aiuto" style={{ position: 'absolute', top: 0, right: 0, paddingHorizontal: 6, backgroundColor: c.bgPanel }}>{pg.doppia.lato === 'sx' ? t('sx') : t('dx')}</Testo>}
        {inviata && !sel.scelte && !p.suDrive.includes(b.id) && (
          <View pointerEvents="none" style={{ position: 'absolute', top: 6, left: 6, width: 22, height: 22, borderRadius: raggio.tondo, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center' }}>
            <Check size={14} color={c.onPrimary} strokeWidth={3} />
          </View>
        )}
        {!!sel.scelte && !ferma && <SegnoScelta scelta={sel.scelta(indice)} />}
      </View>
    );
  };
  const etichetta = ({ b, pg, inviata }: Cella) => {
    const sfocata = !inviata && !!b.sfocate?.includes(pg.file);
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.xs }}>
        <Testo variante="mono" numberOfLines={1} maxFontSizeMultiplier={1.5} tono={!inviata && !pg.etichetta ? 'muted' : 'main'} style={{ flex: 1, fontSize: 13, ...(sfocata ? { color: c.warning } : null) }}>
          {`${pg.etichetta || '—'}${sfocata ? ` · ${t('forse sfocata')}` : ''}`}
        </Testo>
      </View>
    );
  };
  const griglia = (parte: Cella[], primo: number, onRiordina?: Props['onRiordina']) => (
    <Griglia n={parte.length} chiave={i => parte[i].b.id + parte[i].pg.file} vista={finestra.vista} sel={sel} primo={primo}
      bloccata={i => bloccata(parte[i])} onApri={i => p.onApri(primo + i)} onRiordina={onRiordina} onSpostando={finestra.setSpostando}
      descrivi={(i, scegliendo) => descrivi(parte[i], scegliendo)} contenuto={(i, ev) => contenuto(parte[i], ev)} etichetta={i => etichetta(parte[i])} />
  );
  const titoloSezione = (titolo: string, n: number, destra?: string, azione?: ReactNode) => (
    <View style={{ paddingHorizontal: spazio.md, paddingTop: spazio.sm }}>
      <View accessible accessibilityRole="header" accessibilityLabel={`${titolo} · ${conta(n)}`} style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spazio.sm }}>
        <Testo variante="sezione">{titolo}</Testo>
        <Testo variante="aiuto" style={{ flexShrink: 1, textAlign: 'right' }}>{destra || conta(n)}</Testo>
      </View>
      {azione && <View style={{ alignItems: 'flex-end' }}>{azione}</View>}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      {sel.scelte ? (
        <TestataSelezione n={sel.scelte.length} totale={celle.filter(selezionabile).length}
          onTutte={() => sel.tutte(celle.filter(selezionabile).map(x => x.indice))} onEsci={sel.esci}
          onRimanda={sel.scelte.some(i => celle[i]?.inviata && !inViaggio(celle[i].b)) ? () => { p.onRimandaPagine(sel.scelte!.filter(i => celle[i]?.inviata && !inViaggio(celle[i].b))); sel.esci(); } : undefined}
          onElimina={() => { p.onEliminaPagine(sel.scelte!.filter(i => celle[i] && selezionabile(celle[i]))); sel.esci(); }} />
      ) : (
        <Intestazione titolo={titolo} mono={p.scheda.tipo !== 'smistare'} sotto={sotto} onIndietro={p.onIndietro} altre={p.onModifica && p.scheda.tipo === 'nuova' ? [
          { titolo: p.rinominabile ? t('Modifica la scheda') : t('Aggiungi una nota'), icona: Pencil, onPress: () => setModifica({ segnatura: p.scheda.tipo === 'nuova' ? p.scheda.segnatura : '', nota: p.notaScheda?.testo || '' }) },
          ...(p.onElimina ? [{ titolo: t('Elimina la scheda'), icona: Trash2, pericolo: true, onPress: p.onElimina }] : [])
        ] : undefined} />
      )}
      <View style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spazio.md, paddingBottom: SPORGENZA_BARRA + spazio.md }} {...finestra.scorrimento}>
          {testa}
          {p.primoInvio && p.percorso && p.percorso.stato !== 'arrivato' && <PrimoInvio />}
          {p.percorso && <DovePagine percorso={p.percorso} />}
          {!!daInviare.length && titoloSezione(t('Sul telefono'), daInviare.length)}
          {!!daInviare.length && griglia(celle.slice(0, daInviare.length), 0, p.onRiordina)}
          {!!daInviare.length && p.onRiordina && daInviare.length > 1 && <Testo variante="aiuto" style={{ paddingHorizontal: spazio.md }}>{t('Tieni premuto per selezionare, trascina per spostarla.')}</Testo>}
          {!!nViaggio && titoloSezione(t('In viaggio'), nViaggio)}
          {!!nViaggio && griglia(celle.slice(daInviare.length, daInviare.length + nViaggio), daInviare.length)}
          {inviate.length > nViaggio && titoloSezione(t('Sul PC'), inviate.length - nViaggio,
            p.dopoInvio.modo === 'giorni' ? t('Restano {giorni} dopo l\'invio', { giorni: quantiGiorni(p.dopoInvio.giorni) }) : undefined,
            <View style={{ flexDirection: 'row', gap: spazio.xs }}>
              <Pulsante variante="ghost" titolo={t('Rimanda tutte')} onPress={p.onRimandaInviate} />
              <Pulsante variante="ghost" titolo={t('Rimuovi tutte')} onPress={p.onTogliInviate} />
            </View>)}
          {inviate.length > nViaggio && griglia(celle.slice(daInviare.length + nViaggio), daInviare.length + nViaggio)}
        </ScrollView>
        <ContaSpostate n={finestra.spostando} />
      </View>
    </View>
  );
}
