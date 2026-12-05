import { useMemo, useState, type ReactNode } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Miniatura } from '../ui/Miniatura';
import { ChevronDown, ChevronRight, Eye, FileText, Folder, FolderOpen, Search } from 'lucide-react-native';
import type { ConfigScanner } from '../contratto';
import type { SchedaNuova } from '../coda';
import { quando } from '../elencoDocumenti';
import { t } from '../lingua';
import { righeAlbero, statoScheda, type Riga, type SchedaAlbero, type SchedaScelta } from '../scelta';
import { raggio, spazio, TOCCO, useColori } from '../theme';
import { SPORGENZA_BARRA } from '../ui/BarraFondo';
import { Campo } from '../ui/Campo';
import { Pulsante } from '../ui/Pulsante';
import { PrimoInvio, type StatoRiga } from '../ui/StatoInvio';
import { Testo } from '../ui/Testo';

const RIENTRO = 24;
const conta = (n: number) => (n === 1 ? t('1 pagina') : t('{n} pagine', { n }));

type RigaAlbero = Riga | { tipo: 'smistare' };

export type SchedaInAttesa = { scelta: SchedaScelta; pagine: number; miniatura?: string };
export type RigaInvio = { chiave: string; scelta: SchedaScelta; pagine: number; stato: StatoRiga; fatte?: number; totali?: number; partitoIl?: string; arrivatoIl?: string; parcheggiato?: string };

type Props = {
  archivio: { nome: string; nuovo: boolean };
  elenco: ConfigScanner | null;
  cartelleNuove: string[];
  caricando: boolean;
  nuove: SchedaNuova[];
  inAttesa: SchedaInAttesa[];
  invii: RigaInvio[];
  primoInvio: boolean;
  onApriInvio: () => void;
  aperte: string[];
  onAlterna: (percorso: string) => void;
  attesa: ReactNode;
  onApri: (s: SchedaScelta) => void;
  onCambiaArchivio: () => void;
  daRecuperare: number;
  onRecupera: () => void;
  viste: string[];
};

export function NomeArchivio({ nome, aperta, onPress }: { nome: string; aperta?: boolean; onPress: () => void }) {
  const c = useColori();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('{nome}, cambia archivio', { nome })}
      accessibilityState={{ expanded: !!aperta }}
      onPress={onPress}
      style={({ pressed }) => ({
        alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: spazio.sm,
        minHeight: TOCCO, paddingLeft: spazio.md, paddingRight: spazio.sm + 2, borderRadius: raggio.tondo,
        borderWidth: 1, borderColor: c.border, backgroundColor: pressed || aperta ? c.bgHover : c.bgPanel
      })}
    >
      <Testo variante="titolo" accessibilityRole="header" style={{ fontSize: 18, lineHeight: 24, flexShrink: 1 }}>{nome}</Testo>
      <ChevronDown size={20} color={c.textMuted} strokeWidth={2.25} style={aperta ? { transform: [{ rotate: '180deg' }] } : undefined} />
    </Pressable>
  );
}

export const minuscola = (s: string) => s.replace(/^\p{Lu}/u, x => x.toLowerCase());

function testoStato(r: RigaInvio): string {
  if (r.stato === 'telefono') return t('Sul telefono');
  if (r.stato === 'caricamento') return t('In viaggio · {fatte} di {totali}', { fatte: r.fatte ?? 0, totali: r.totali ?? r.pagine });
  if (r.stato === 'drive') return t('In viaggio · su Drive');
  return t('Sul PC · {quando}', { quando: minuscola(quando(r.arrivatoIl || '', new Date())) });
}

function Invii({ righe, primo, onApri }: { righe: RigaInvio[]; primo: boolean; onApri: () => void }) {
  const c = useColori();
  const somma = (...st: StatoRiga[]) => righe.filter(r => st.includes(r.stato)).reduce((n, r) => n + r.pagine, 0);
  const sulTelefono = somma('telefono', 'caricamento');
  const inViaggio = somma('drive');
  if (!sulTelefono && !inViaggio) return primo ? <PrimoInvio /> : null;
  const etichetta = [sulTelefono && t('{n} sul telefono', { n: sulTelefono }), inViaggio && t('{n} in viaggio', { n: inViaggio })].filter(Boolean).join(', ');
  const parti = [
    sulTelefono ? { n: sulTelefono, testo: t('sul telefono'), colore: c.warning } : null,
    inViaggio ? { n: inViaggio, testo: t('in viaggio'), colore: c.primary } : null
  ].filter((x): x is NonNullable<typeof x> => !!x);
  return (
    <>
      {primo && <PrimoInvio />}
      <Pressable accessibilityRole="button" accessibilityLabel={`${t('Invio')}, ${etichetta}`} onPress={onApri}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spazio.sm, marginHorizontal: spazio.md, marginTop: spazio.md, minHeight: TOCCO + spazio.sm, paddingLeft: spazio.md, paddingRight: spazio.sm, paddingVertical: spazio.sm, backgroundColor: pressed ? c.bgHover : c.bgPanel, borderWidth: 1, borderColor: c.divisore, borderRadius: raggio.lg })}>
        <View style={{ flex: 1, gap: 2 }}>
          <Testo variante="sezione">{t('Invio')} ›</Testo>
          <Testo variante="aiuto">
            {parti.map((x, i) => <Testo key={x.testo} variante="aiuto">{i ? ' · ' : ''}<Testo variante="aiuto" style={{ color: x.colore, fontWeight: '700' }}>{x.n}</Testo>{` ${x.testo}`}</Testo>)}
          </Testo>
        </View>
        {!!sulTelefono && (
          <View style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: spazio.md, borderRadius: raggio.tondo, backgroundColor: c.warning }}>
            <Testo variante="controllo" style={{ color: c.onPrimary }}>{t('Invia {n}', { n: sulTelefono })}</Testo>
          </View>
        )}
      </Pressable>
    </>
  );
}

export function Archivio(p: Props) {
  const c = useColori();
  const [q, setQ] = useState('');

  const schede = useMemo<SchedaAlbero[]>(() => {
    const sulComputer = (p.elenco?.schede || []).map(s => ({ ...s, nuova: false }));
    const ids = new Set(sulComputer.map(s => s.id));
    const nuove = p.nuove.filter(n => !ids.has(n.id)).map(n => ({ id: n.id, segnatura: n.segnatura, titolo: '', cartella: n.cartella || '', nuova: true }));
    return [...sulComputer, ...nuove];
  }, [p.elenco, p.nuove]);
  const aperte = useMemo(() => new Set(p.aperte), [p.aperte]);
  const [soloDaVedere, setSoloDaVedere] = useState(false);
  const viste = useMemo(() => new Set(p.viste), [p.viste]);
  const daVedere = useMemo(() => schede.filter(s => s.daVedere), [schede]);
  const mancanti = daVedere.filter(s => !viste.has(s.id)).length;
  const righe = useMemo(() => righeAlbero(schede, [...new Set([...(p.elenco?.cartelle || []), ...p.cartelleNuove])], aperte, q, soloDaVedere && !!daVedere.length), [schede, p.elenco, p.cartelleNuove, aperte, q, soloDaVedere, daVedere.length]);
  const inAttesa = useMemo(() => new Map(p.inAttesa.map(g => [g.scelta.tipo === 'smistare' ? '' : g.scelta.id, g])), [p.inAttesa]);
  const ultimoInvio = useMemo(() => {
    const m = new Map<string, RigaInvio>();
    for (const r of p.invii) {
      const k = r.scelta.tipo === 'smistare' ? '' : r.scelta.id;
      if (r.stato !== 'telefono' && !m.has(k)) m.set(k, r);
    }
    return m;
  }, [p.invii]);
  const conSmistare = !q.trim() && !(soloDaVedere && !!daVedere.length);
  const dati = useMemo<RigaAlbero[]>(() => (conSmistare ? [{ tipo: 'smistare' as const }, ...righe] : righe), [conSmistare, righe]);

  const apri = (s: SchedaAlbero) => {
    const n = p.nuove.find(x => x.id === s.id);
    p.onApri(s.nuova && n ? { tipo: 'nuova', id: n.id, segnatura: n.segnatura, nota: n.nota, cartella: n.cartella } : { tipo: 'esistente', id: s.id, segnatura: s.segnatura || s.id });
  };

  const aggiornato = p.elenco && minuscola(quando(p.elenco.aggiornatoIl, new Date()));
  const stato = p.archivio.nuovo
    ? t('Archivio nuovo: il computer lo crea quando riceve le scansioni')
    : p.elenco ? [t('{n} schede sul computer', { n: p.elenco.schede.length }), aggiornato && t('aggiornato {quando}', { quando: aggiornato })].filter(Boolean).join(' · ') : p.caricando ? t('Caricamento dell\'archivio…') : t('Elenco delle schede non ancora arrivato');

  const chipDaVedere = !!daVedere.length && (
    <Pressable
      accessibilityRole="switch" accessibilityState={{ checked: soloDaVedere }}
      accessibilityLabel={mancanti ? t('Solo da vedere: {n} schede, {m} ancora da fotografare', { n: daVedere.length, m: mancanti }) : t('Solo da vedere: {n} schede, tutte fotografate', { n: daVedere.length })}
      onPress={() => setSoloDaVedere(v => !v)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spazio.xs, minHeight: TOCCO, paddingHorizontal: spazio.md, borderRadius: raggio.tondo, borderWidth: 1, borderColor: soloDaVedere ? c.primary : c.divisore, backgroundColor: pressed ? c.bgHover : soloDaVedere ? c.primaryLight : c.bgPanel })}
    >
      <Eye size={18} color={soloDaVedere ? c.primaryHover : c.textMuted} />
      <Testo variante="controllo" tono={soloDaVedere ? 'accento' : 'main'}>{`${t('Da vedere')} · ${mancanti ? t('{m} di {n}', { m: mancanti, n: daVedere.length }) : t('fatte tutte')}`}</Testo>
    </Pressable>
  );

  const testa = (
    <View>
      <View style={{ paddingHorizontal: spazio.md, paddingTop: spazio.sm, paddingBottom: spazio.xs, gap: spazio.md - 4 }}>
        <NomeArchivio nome={p.archivio.nome} onPress={p.onCambiaArchivio} />
        <View>
          <Campo placeholder={t('Cerca segnatura, titolo o cartella')} segnapostoBreve={t('Cerca')} value={q} onChangeText={setQ} accessibilityLabel={t('Cerca nell\'archivio')} style={{ paddingLeft: 42, fontSize: 14 }} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 14, top: 15 }}><Search size={18} color={c.textMuted} /></View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.sm }}>
          <Testo variante="aiuto" style={{ flex: 1 }}>{stato}</Testo>
          {chipDaVedere}
        </View>
      </View>
      {p.attesa}
      {!!p.daRecuperare && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spazio.sm, marginHorizontal: spazio.md, marginTop: spazio.md, paddingLeft: spazio.md, paddingRight: spazio.xs, backgroundColor: c.bgPanel, borderWidth: 1, borderColor: c.divisore, borderRadius: raggio.lg }}>
          <Testo style={{ flex: 1 }}>{p.daRecuperare === 1 ? t('1 scansione da recuperare') : t('{n} scansioni da recuperare', { n: p.daRecuperare })}</Testo>
          <Pulsante variante="ghost" titolo={t('Recupera')} onPress={p.onRecupera} />
        </View>
      )}
      {!q.trim() && !!p.invii.length && <Invii righe={p.invii} primo={p.primoInvio} onApri={p.onApriInvio} />}
      {!righe.length && (
        <Testo variante="aiuto" style={{ paddingHorizontal: spazio.lg }}>
          {q.trim() || soloDaVedere ? t('Nessuna scheda trovata.') : p.elenco ? t('Archivio vuoto.') : p.caricando ? t('Caricamento dell\'archivio…') : t('L\'elenco delle schede di questo archivio non è ancora sul telefono.')}
        </Testo>
      )}
    </View>
  );

  const riga = ({ item: r, index }: { item: RigaAlbero; index: number }) => {
    const prima = index === 0, ultima = index === dati.length - 1;
    const bordo = {
      marginHorizontal: spazio.md, borderLeftWidth: 1, borderRightWidth: 1, borderColor: c.divisore,
      borderTopWidth: prima ? 1 : 0, borderBottomWidth: 1, borderBottomColor: c.divisore,
      borderTopLeftRadius: prima ? raggio.lg : 0, borderTopRightRadius: prima ? raggio.lg : 0,
      borderBottomLeftRadius: ultima ? raggio.lg : 0, borderBottomRightRadius: ultima ? raggio.lg : 0
    };
    if (r.tipo === 'smistare') {
      const g = inAttesa.get('');
      const pagine = g?.pagine ?? 0;
      const ultimo = ultimoInvio.get('');
      const st = statoScheda(pagine, ultimo?.stato, false);
      const testoRiga = st === 'inviare' ? t('{pagine} sul telefono', { pagine: conta(pagine) })
        : ultimo && (st === 'arrivato' || st === 'drive' || st === 'caricamento') ? testoStato(ultimo) : '';
      const tonoRiga = st === 'inviare' ? c.warning : st === 'arrivato' ? c.success : st === 'caricamento' ? c.primaryHover : c.textMuted;
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[t('Da smistare'), t('da smistare al computer'), pagine ? t('{pagine} sul telefono', { pagine: conta(pagine) }) : ''].filter(Boolean).join(', ')}
          onPress={() => p.onApri({ tipo: 'smistare' })}
          style={({ pressed }) => [bordo, { flexDirection: 'row', alignItems: 'center', gap: spazio.sm + 4, minHeight: TOCCO + spazio.md + 4, paddingVertical: spazio.sm, paddingLeft: spazio.md, paddingRight: spazio.md, backgroundColor: pressed ? c.bgHover : c.bgPanel }]}
        >
          {g?.miniatura
            ? <Miniatura uri={g.miniatura} style={{ width: 40, height: 52, borderRadius: 6, backgroundColor: c.bgHover }} resizeMode="cover" />
            : <View style={{ width: 40, height: 52, borderRadius: 6, borderWidth: 1, borderStyle: 'dashed', borderColor: c.borderInput, alignItems: 'center', justifyContent: 'center' }}><FileText size={16} color={c.textMuted} /></View>}
          <View style={{ flex: 1, gap: 1 }}>
            <Testo numberOfLines={1}>{t('Da smistare')}</Testo>
            <Testo variante="aiuto" numberOfLines={1}>{t('da smistare al computer')}</Testo>
            {!!testoRiga && <Testo variante="aiuto" numberOfLines={1} style={{ color: tonoRiga, fontWeight: st === 'inviare' ? '600' : undefined }}>{testoRiga}</Testo>}
          </View>
        </Pressable>
      );
    }
    if (r.tipo === 'cartella') {
      const Icona = r.aperta ? FolderOpen : Folder;
      const Freccia = r.aperta ? ChevronDown : ChevronRight;
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Cartella {nome}, {contenuto}', { nome: r.nome, contenuto: r.conta ? t('{n} schede', { n: r.conta }) : t('vuota') })}
          accessibilityState={{ expanded: r.aperta }}
          disabled={!!q.trim()}
          onPress={() => p.onAlterna(r.percorso)}
          style={({ pressed }) => [bordo, { flexDirection: 'row', alignItems: 'center', gap: spazio.sm, minHeight: TOCCO + 4, paddingLeft: spazio.sm + r.livello * RIENTRO, paddingRight: spazio.md, backgroundColor: pressed ? c.bgHover : c.bgPanel }]}
        >
          <Freccia size={20} color={r.conta ? c.textMuted : c.borderInput} />
          <Icona size={22} color={r.aperta ? c.primaryHover : c.textMuted} />
          <View style={{ flex: 1 }}>
            <Testo numberOfLines={1} style={{ fontSize: 16, fontWeight: '600' }}>{r.nome}</Testo>
            <Testo variante="aiuto">{r.conta ? t('{n} schede', { n: r.conta }) : t('vuota')}</Testo>
          </View>
        </Pressable>
      );
    }
    const s = r.scheda;
    const g = inAttesa.get(s.id);
    const pagine = g?.pagine;
    const sotto = s.titolo || (s.nuova ? t('Creata qui') : '');
    const vista = !!s.daVedere && viste.has(s.id);
    const ultimo = ultimoInvio.get(s.id);
    const st = statoScheda(pagine ?? 0, ultimo?.stato, !!s.daVedere);
    const testoRiga = st === 'inviare' ? t('{pagine} sul telefono', { pagine: conta(pagine ?? 0) })
      : ultimo && (st === 'arrivato' || st === 'drive' || st === 'caricamento') ? testoStato(ultimo)
      : st === 'daVedere' ? (vista ? t('da vedere, fotografata') : t('da vedere')) : '';
    const tonoRiga = st === 'inviare' ? c.warning : st === 'arrivato' ? c.success : st === 'caricamento' ? c.primaryHover : c.textMuted;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[s.segnatura || s.id, sotto, s.daVedere ? (vista ? t('da vedere, fotografata') : t('da vedere')) : '', pagine ? t('{pagine} sul telefono', { pagine: conta(pagine) }) : ''].filter(Boolean).join(', ')}
        onPress={() => apri(s)}
        style={({ pressed }) => [bordo, { flexDirection: 'row', alignItems: 'center', gap: spazio.sm + 4, minHeight: TOCCO + spazio.md + 4, paddingVertical: spazio.sm, paddingLeft: spazio.md + r.livello * RIENTRO, paddingRight: spazio.md, backgroundColor: pressed ? c.bgHover : c.bgPanel }]}
      >
        {g?.miniatura
          ? <Miniatura uri={g.miniatura} style={{ width: 40, height: 52, borderRadius: 6, backgroundColor: c.bgHover }} resizeMode="cover" />
          : <View style={{ width: 40, height: 52, borderRadius: 6, borderWidth: 1, borderStyle: 'dashed', borderColor: c.borderInput, alignItems: 'center', justifyContent: 'center' }}><FileText size={16} color={c.textMuted} /></View>}
        <View style={{ flex: 1, gap: 1 }}>
          <Testo variante="mono" numberOfLines={1}>{s.segnatura || s.id}</Testo>
          {!!sotto && (s.titolo
            ? <Testo variante="voce" numberOfLines={1} style={{ fontSize: 15, color: c.textSecondary }}>{sotto}</Testo>
            : <Testo variante="aiuto" numberOfLines={1}>{sotto}</Testo>)}
          {!!testoRiga && <Testo variante="aiuto" numberOfLines={1} style={{ color: tonoRiga, fontWeight: st === 'inviare' ? '600' : undefined }}>{testoRiga}</Testo>}
        </View>
      </Pressable>
    );
  };

  return (
    <FlatList
      data={dati}
      keyExtractor={r => (r.tipo === 'smistare' ? 'smistare' : r.tipo === 'cartella' ? 'c:' + r.percorso : 's:' + r.scheda.id)}
      renderItem={riga}
      ListHeaderComponent={testa}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: SPORGENZA_BARRA + spazio.md }}
    />
  );
}
