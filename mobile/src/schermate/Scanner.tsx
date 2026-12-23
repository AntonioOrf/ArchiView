import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type MutableRefObject, type RefObject } from 'react';
import { ActivityIndicator, Alert, BackHandler, Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, Vibration, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { Camera, CommonResolutions, useCameraDevice, useCameraPermission, useFrameOutput, usePhotoOutput, type CameraRef } from 'react-native-vision-camera';
import { useResizer } from 'react-native-vision-camera-resizer';
import type { TensorflowModel } from 'react-native-fast-tflite';
import Animated, { Easing, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';
import { Directory, File, Paths } from 'expo-file-system';
import { Pulsante } from '../ui/Pulsante';
import { t } from '../lingua';
import { Testo } from '../ui/Testo';
import { avviso } from '../ui/Avviso';
import { leggiUscita, media, versoBuffer } from '../scanner/rete';
import { INIZIO, P_PAGINA, dopoScatto, passo, type Autoscatto } from '../scanner/autoscatto';
import { useModelloBordi } from '../scanner/useModelloBordi';
import { Zoom } from '../ui/Zoom';
import { angoliFoto } from '../scanner/foto';
import { limitaZoom, livelliZoom, livelloAttivo } from '../scanner/zoom';
import { creaCoda, lavoraFoto, ritagliaScattata, type Modo, type PaginaScattata, type Scatto } from '../scanner/lavora';
import type { Filtro } from '../filtri';
import { filtrata, raddrizzata } from '../immagini';
import type { Angoli } from '../scanner/bordi';
import { Ritaglia } from './Ritaglia';
import Nativo from '../../modules/nativo';

const LATO = 224;

async function cronometra<R>(voce: string, f: () => Promise<R>): Promise<R> {
  if (!__DEV__) return f();
  const t0 = performance.now();
  try { return await f(); } finally { console.log(`[scanner] tempo ${voce} ${Math.round(performance.now() - t0)} ms`); }
}
const BLU = '#8fb0f0';
const BLU_SCURO = '#23468f';
const GRIGIO = '#6b675f';
const CHIARO = '#c9c5bd';
const RAGGIO_ANELLO = 39;
const RAGGIO_FUOCO = 34;
const DURATA_FUOCO = 1500;
const CARTA_L = 52;
const CARTA_A = 68;
const CARTA_X = 8;
const CARTA_Y = 12;

const PercorsoAnimato = Animated.createAnimatedComponent(Path);

function cerchio(x: number, y: number, r: number): string {
  'worklet';
  return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
}

type Rett = { x: number; y: number; w: number; h: number };

type RefVista = ComponentRef<typeof View>;

function misura(r: RefObject<RefVista | null>): Promise<Rett> {
  return new Promise((ok, ko) => {
    const v = r.current;
    if (!v) { ko(new Error('vista assente')); return; }
    v.measureInWindow((x, y, w, h) => ok({ x, y, w, h }));
  });
}

function cancella(uri: string) {
  try { const f = new File(uri); if (f.exists) f.delete(); } catch (e) { console.warn('[scanner] foto non cancellata', e); }
}

const AVANZO_MS = 10 * 60 * 1000;

function pulisciAvanzi() {
  const limite = Date.now() - AVANZO_MS;
  for (const d of [new Directory(Paths.cache, 'scanner'), new Directory(Paths.cache)]) {
    try {
      if (!d.exists) continue;
      for (const f of d.list()) {
        if (f instanceof File && /^(pagina|raddrizzata|filtrata)-.+\.jpg$/.test(f.name) && (f.modificationTime ?? 0) < limite) cancella(f.uri);
      }
    } catch (e) {
      console.warn('[scanner] cache non pulita', e);
    }
  }
}

type Props = {
  titolo: string;
  singola?: { pagina: number; vecchia: string };
  modo: Modo | undefined;
  onModo: (m: Modo | undefined) => void;
  onFine: (pagine: PaginaScattata[]) => void;
  onChiudi: () => void;
};

type Comuni = Props & {
  foto: string[];
  anteprime: string[];
  riquadro: { uri: string | null; attesa: boolean };
  aggiungi: (uri: string) => void;
  chiedi: () => void;
  fine: () => void;
  rifai: number | null;
  pausa: boolean;
  spenta: boolean;
  apriPannello: () => void;
  menuAperto: boolean;
  apriModo: () => void;
  scatti: MutableRefObject<Map<string, Scatto>>;
};

function Icona({ d, size = 24, colore = '#fff', largo = 2 }: { d: string; size?: number; colore?: string; largo?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={d} stroke={colore} strokeWidth={largo} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

const nomiModo = (): { valore: Modo | undefined; corto: string; lungo: string; fondo: string; riga: string }[] => [
  { valore: undefined, corto: t('Colore'), lungo: t('Colore'), fondo: '#e6dcc3', riga: '#9b7a4a' },
  { valore: 'grigi', corto: t('Grigi'), lungo: t('Grigi'), fondo: '#d6d6d6', riga: '#6e6e6e' },
  { valore: 'bn', corto: t('B/N'), lungo: t('Bianco e nero'), fondo: '#ffffff', riga: '#141312' }
];

const vocePer = (m: Modo | undefined) => nomiModo().find(v => v.valore === m) ?? nomiModo()[0];

function BottoneModo({ modo, invertito, onPress }: { modo: Modo | undefined; invertito: boolean; onPress: () => void }) {
  const colore = invertito ? '#141312' : '#fff';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t('Modo di scatto: {modo}. Cambia', { modo: vocePer(modo).lungo.toLowerCase() })}
      style={{ minWidth: 72, height: 48, borderRadius: 24, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: invertito ? '#fff' : 'rgba(255,255,255,0.14)' }}>
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path d="M12 3a9 9 0 0 0 0 18z" fill={colore} />
        <Path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" stroke={colore} strokeWidth={2} fill="none" />
      </Svg>
      <Testo style={{ color: colore, fontSize: 14, fontWeight: '600' }}>{vocePer(modo).corto}</Testo>
    </Pressable>
  );
}

function MenuModo({ modo, onScegli, onChiudi }: { modo: Modo | undefined; onScegli: (m: Modo | undefined) => void; onChiudi: () => void }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable onPress={onChiudi} accessibilityRole="button" accessibilityLabel={t('Chiudi il menu del modo')} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]} />
      <View style={{ position: 'absolute', right: 16, top: 64, minWidth: 220, borderRadius: 16, backgroundColor: '#26241f', paddingVertical: 8 }}>
        <Testo style={{ color: CHIARO, fontSize: 12, paddingHorizontal: 16, paddingVertical: 8 }}>{t('Vale per le prossime pagine')}</Testo>
        {nomiModo().map(v => (
          <Pressable key={v.corto} onPress={() => onScegli(v.valore)} accessibilityRole="radio" accessibilityState={{ checked: v.valore === modo }}
            style={{ minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 28, height: 36, borderRadius: 3, backgroundColor: v.fondo, paddingTop: 7, paddingHorizontal: 5, gap: 4 }}>
              {[0, 1, 2].map(i => <View key={i} style={{ height: 2, backgroundColor: v.riga, width: i === 2 ? '60%' : '100%' }} />)}
            </View>
            <Testo style={{ flex: 1, color: '#fff', fontSize: 15, fontWeight: '600' }}>{v.lungo}</Testo>
            {v.valore === modo && <Spunta />}
          </Pressable>
        ))}
      </View>
      <View style={{ position: 'absolute', right: 8, top: 8 }}>
        <BottoneModo modo={modo} invertito onPress={onChiudi} />
      </View>
    </View>
  );
}

function Spunta() {
  return <Icona d="M4 12l5 5L20 6" size={16} colore={BLU} largo={3} />;
}

function Corpo({ model, titolo, singola, foto, riquadro, aggiungi, chiedi, fine, rifai, pausa, spenta, apriPannello, modo, menuAperto, apriModo, scatti }: Comuni & { model: TensorflowModel }) {
  const ultimoScatto = useRef(0);
  useEffect(() => { ultimoScatto.current = performance.now(); }, []);
  const device = useCameraDevice('back');
  const cameraRef = useRef<CameraRef>(null);
  const radiceRef = useRef<RefVista>(null);
  const mirinoRef = useRef<RefVista>(null);
  const riquadroRef = useRef<RefVista>(null);
  const resizer = useResizer({ width: LATO, height: LATO, channelOrder: 'rgb', dataType: 'uint8', scaleMode: 'stretch', pixelLayout: 'interleaved' });
  const photoOutput = usePhotoOutput({ targetResolution: CommonResolutions.HIGHEST_4_3, qualityPrioritization: 'quality' });
  const ridotto = useReducedMotion();
  const precedente = useSharedValue<number[]>([]);
  const uscita = useSharedValue<number[]>([]);
  const inviato = useSharedValue(0);
  const analizzato = useSharedValue(0);
  const vista = useSharedValue<number[]>([]);
  const stato = useSharedValue<Autoscatto>(INIZIO);
  const angoliCorr = useSharedValue<number[]>([]);
  const avanz = useSharedValue(0);
  const autoSV = useSharedValue(true);
  const inCorsoSV = useSharedValue(false);
  const fx = useSharedValue(0);
  const fy = useSharedValue(0);
  const fw = useSharedValue(0);
  const fh = useSharedValue(0);
  const fop = useSharedValue(0);
  const scala = useSharedValue(1);
  const disco = useSharedValue(1);
  const lampo = useSharedValue(0);
  const zoom = useSharedValue(1);
  const zoomInizio = useSharedValue(1);
  const [livello, setLivello] = useState(1);
  const [fuoco, setFuoco] = useState<{ x: number; y: number } | null>(null);
  const inCorso = useRef(false);
  const seq = useRef(0);
  const prima = useRef(pausa);
  const ultimi = useRef({ aggiungi, n: foto.length, ultimo: riquadro.uri, propsSingola: !!singola, ridotto });
  useEffect(() => { ultimi.current = { aggiungi, n: foto.length, ultimo: riquadro.uri, propsSingola: !!singola, ridotto }; });
  const [auto, setAuto] = useState(true);
  const [pagina, setPagina] = useState(false);
  const [scattata, setScattata] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [volo, setVolo] = useState<string | null>(null);
  const [congela, setCongela] = useState<{ n: number; uri: string | null } | null>(null);
  const rz = resizer.resizer;
  const iCoord = model.outputs.findIndex(o => o.shape[o.shape.length - 1] === 8);
  const iLogit = iCoord === 0 ? 1 : 0;

  useEffect(() => { autoSV.set(auto && !pausa); }, [auto, pausa, autoSV]);
  useEffect(() => {
    if (prima.current && !pausa) {
      const a = angoliCorr.value;
      stato.set(dopoScatto(a.length ? a : null));
    }
    prima.current = pausa;
  }, [pausa, angoliCorr, stato]);

  const arrivato = useCallback(() => {
    setVolo(null);
    setCongela(null);
    scala.set(withSequence(withTiming(1.12, { duration: 100 }), withTiming(1, { duration: 100 })));
  }, [scala]);

  const partenza = useCallback(async (uri: string) => {
    try {
      const [rad, mir, riq] = await Promise.all([misura(radiceRef), misura(mirinoRef), misura(riquadroRef)]);
      const a = angoliCorr.value;
      const v = vista.value;
      let x = 0, y = 0, w = mir.w, h = mir.h;
      if (a.length && v.length >= 8) {
        const xs = [v[0], v[2], v[4], v[6]], ys = [v[1], v[3], v[5], v[7]];
        x = Math.max(0, Math.min(...xs));
        y = Math.max(0, Math.min(...ys));
        w = Math.max(24, Math.min(mir.w, Math.max(...xs)) - x);
        h = Math.max(24, Math.min(mir.h, Math.max(...ys)) - y);
      }
      fx.set(mir.x - rad.x + x);
      fy.set(mir.y - rad.y + y);
      fw.set(w);
      fh.set(h);
      fop.set(1);
      setCongela(c => c ?? { n: ultimi.current.n, uri: ultimi.current.ultimo });
      setVolo(uri);
      const cfg = { duration: 450, easing: Easing.bezier(0.4, 0, 0.2, 1) };
      fx.set(withTiming(riq.x - rad.x + CARTA_X, cfg));
      fy.set(withTiming(riq.y - rad.y + CARTA_Y, cfg));
      fw.set(withTiming(CARTA_L, cfg));
      fh.set(withTiming(CARTA_A, cfg, finito => {
        'worklet';
        if (finito) {
          fop.set(0);
          scheduleOnRN(arrivato);
        }
      }));
    } catch (e) {
      console.warn('[scanner] animazione non riuscita', e);
    }
  }, [angoliCorr, vista, fx, fy, fw, fh, fop, arrivato]);

  const scatta = useCallback(async (manuale: boolean) => {
    if (inCorso.current) return;
    inCorso.current = true;
    inCorsoSV.set(true);
    lampo.set(withSequence(withTiming(0.7, { duration: 35 }), withTiming(0, { duration: 185 })));
    if (!manuale && !ultimi.current.ridotto) disco.set(withSequence(withTiming(0.84, { duration: 85 }), withTiming(1.04, { duration: 150 }), withTiming(1, { duration: 105 })));
    const inizioScatto = performance.now();
    try {
      const f = await photoOutput.capturePhotoToFile({ enableShutterSound: false }, {});
      Vibration.vibrate(15);
      const dir = new Directory(Paths.cache, 'scanner');
      dir.create({ intermediates: true, idempotent: true });
      const dest = new File(dir, `pagina-${Date.now()}-${++seq.current}.jpg`);
      await new File(`file://${f.filePath}`).move(dest);
      if (manuale) {
        const a = angoliCorr.value;
        stato.set(dopoScatto(a.length ? a : null));
      }
      setErrore(null);
      scatti.current.set(dest.uri, { auto: !manuale, ms: Math.max(0, Math.min(600000, Math.round(inizioScatto - ultimoScatto.current))) });
      if (!ultimi.current.ridotto && !ultimi.current.propsSingola) await partenza(dest.uri);
      ultimi.current.aggiungi(dest.uri);
    } catch (e) {
      setErrore(t('Scatto non riuscito: {motivo}', { motivo: (e as Error)?.message || String(e) }));
    } finally {
      ultimoScatto.current = performance.now();
      inCorso.current = false;
      inCorsoSV.set(false);
    }
  }, [photoOutput, angoliCorr, stato, inCorsoSV, partenza, scatti, lampo, disco]);

  const scattaAuto = useCallback(() => { void scatta(false); }, [scatta]);

  const frameOutput = useFrameOutput({
    pixelFormat: 'yuv',
    targetResolution: { width: 640, height: 480 },
    onFrame(frame) {
      'worklet';
      try {
        if (!rz) return;
        const adesso = performance.now();
        if (adesso - analizzato.value < 66) return;
        analizzato.value = adesso;
        const gpu = rz.resize(frame);
        try {
          const out = model.runSync([gpu.getPixelBuffer()]);
          const { angoli, p } = leggiUscita(new Float32Array(out[iCoord]), new Float32Array(out[iLogit])[0]);
          const m = media(precedente.value.length ? precedente.value : null, angoli);
          precedente.value = m;
          const punti: number[] = [];
          for (let i = 0; i < 4; i++) {
            const b = versoBuffer(m[2 * i], m[2 * i + 1], frame.orientation);
            const c = frame.convertFramePointToCameraPoint({ x: b.x * frame.width, y: b.y * frame.height });
            punti.push(c.x, c.y);
          }
          angoliCorr.value = p >= P_PAGINA ? m : [];
          const r = passo(stato.value, m, p, performance.now());
          const consenti = autoSV.value && !inCorsoSV.value;
          if (r.scatta && !consenti) {
            avanz.value = autoSV.value ? 1 : 0;
          } else {
            stato.value = r.stato;
            avanz.value = autoSV.value ? r.avanzamento : 0;
            if (r.scatta) scheduleOnRN(scattaAuto);
          }
          uscita.value = [...punti, p, r.stato.scattato ? 1 : 0];
        } finally {
          gpu.dispose();
        }
      } finally {
        frame.dispose();
      }
    }
  });

  const aggiorna = (u: number[]) => {
    const camera = cameraRef.current;
    if (!camera || u.length < 10) return;
    const punti: number[] = [];
    for (let i = 0; i < 4; i++) {
      const vp = camera.convertCameraPointToViewPoint({ x: u[2 * i], y: u[2 * i + 1] });
      punti.push(vp.x, vp.y);
    }
    vista.set(vista.value.length ? withTiming(punti, { duration: 100, easing: Easing.linear }) : punti);
    setPagina(u[8] >= P_PAGINA);
    setScattata(u[9] === 1);
  };

  useAnimatedReaction(
    () => uscita.value,
    u => {
      const ora = performance.now();
      if (!u.length || ora - inviato.value < 66) return;
      inviato.value = ora;
      scheduleOnRN(aggiorna, u);
    }
  );

  useAnimatedReaction(
    () => livelloAttivo(zoom.value),
    (l, prima) => {
      if (l !== prima) scheduleOnRN(setLivello, l);
    }
  );

  useEffect(() => {
    if (!fuoco) return;
    cameraRef.current?.focusTo(fuoco).catch((e: unknown) => console.warn('[scanner] fuoco non riuscito', e));
    const id = setTimeout(() => setFuoco(null), DURATA_FUOCO);
    return () => clearTimeout(id);
  }, [fuoco]);

  const maxZoom = device?.maxZoom ?? 1;
  const livelli = livelliZoom(maxZoom);
  const tocco = Gesture.Tap()
    .enabled(!pausa && !!device?.supportsFocusMetering)
    .onEnd(e => { scheduleOnRN(setFuoco, { x: e.x, y: e.y }); });
  const pizzico = Gesture.Pinch()
    .enabled(!pausa)
    .onStart(() => { zoomInizio.set(zoom.get()); })
    .onUpdate(e => { zoom.set(limitaZoom(zoomInizio.get() * e.scale, maxZoom)); });

  const propsPoligono = useAnimatedProps(() => {
    const v = vista.value;
    return { d: v.length < 8 ? '' : `M${v[0]} ${v[1]}L${v[2]} ${v[3]}L${v[4]} ${v[5]}L${v[6]} ${v[7]}Z` };
  });
  const propsPallini = useAnimatedProps(() => {
    const v = vista.value;
    return { d: v.length < 8 ? '' : cerchio(v[0], v[1], 6) + cerchio(v[2], v[3], 6) + cerchio(v[4], v[5], 6) + cerchio(v[6], v[7], 6) };
  });
  const propsArco = useAnimatedProps(() => {
    const a = Math.min(0.9999, avanz.value);
    if (a < 0.002) return { d: '' };
    const th = 2 * Math.PI * a;
    return { d: `M42 ${42 - RAGGIO_ANELLO}A${RAGGIO_ANELLO} ${RAGGIO_ANELLO} 0 ${th > Math.PI ? 1 : 0} 1 ${42 + RAGGIO_ANELLO * Math.sin(th)} ${42 - RAGGIO_ANELLO * Math.cos(th)}` };
  });
  const stileVolo = useAnimatedStyle(() => ({ left: fx.value, top: fy.value, width: fw.value, height: fh.value, opacity: fop.value }));
  const stileRimbalzo = useAnimatedStyle(() => ({ transform: [{ scale: scala.value }] }));
  const stileDisco = useAnimatedStyle(() => ({ transform: [{ scale: disco.value }] }));
  const stileLampo = useAnimatedStyle(() => ({ opacity: lampo.value }));

  const interna = rifai !== null;
  const rifacendo = interna ? { pagina: rifai + 1 } : singola;
  const n = congela ? congela.n : foto.length;
  const uriRiquadro = congela ? congela.uri : riquadro.uri;
  const testoStato = errore
    ? errore
    : scattata ? t('Pagina {n} scattata · gira la pagina', { n: foto.length })
    : pagina ? t('Pagina trovata · tieni fermo')
    : livello !== 1 ? t('Dettaglio · scatta tu')
    : t('Inquadra una pagina');
  const conSpunta = !errore && (pagina || scattata);

  if (resizer.state === 'error') return <Testo style={{ padding: 16, color: '#fff' }}>{t('Errore della fotocamera: {motivo}', { motivo: resizer.error.message })}</Testo>;
  if (!device) return <Testo style={{ padding: 16, color: '#fff' }}>{t('Nessuna fotocamera posteriore')}</Testo>;

  const sottotitolo = rifacendo ? titolo : foto.length ? (foto.length === 1 ? t('Nuovo lotto · 1 pagina') : t('Nuovo lotto · {n} pagine', { n: foto.length })) : t('Nuovo lotto');

  return (
    <View ref={radiceRef} collapsable={false} style={{ flex: 1, backgroundColor: '#000' }}>
      <View style={{ height: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 8 }}>
        <Pressable testID="scanner-chiudi" onPress={chiedi} accessibilityRole="button" accessibilityLabel={rifacendo ? t('Annulla, tieni la pagina com\'è') : t('Chiudi lo scanner')}
          style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icona d="M6 6L18 18M18 6L6 18" />
        </Pressable>
        <View style={{ flex: 1 }}>
          {rifacendo
            ? <Testo numberOfLines={1} style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>{t('Rifai la pagina {n}', { n: rifacendo.pagina })}</Testo>
            : <Testo numberOfLines={1} ellipsizeMode="tail" style={{ color: '#fff', fontSize: 15, fontWeight: '600', fontFamily: 'monospace' }}>{titolo}</Testo>}
          <Testo numberOfLines={1} ellipsizeMode="tail" style={{ color: CHIARO, fontSize: 12, fontFamily: rifacendo ? 'monospace' : undefined }}>{sottotitolo}</Testo>
        </View>
        <Pressable onPress={() => setAuto(a => !a)} accessibilityRole="switch" accessibilityState={{ checked: auto }}
          style={{ minHeight: 48, padding: 12, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.14)', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Testo style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>{t('Auto')}</Testo>
          <View style={{ width: 32, height: 18, borderRadius: 9, backgroundColor: auto ? BLU : GRIGIO, justifyContent: 'center', paddingHorizontal: 2, alignItems: auto ? 'flex-end' : 'flex-start' }}>
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: '#fff' }} />
          </View>
        </Pressable>
        {!rifacendo && <BottoneModo modo={modo} invertito={menuAperto} onPress={apriModo} />}
      </View>

      <GestureDetector gesture={Gesture.Race(pizzico, tocco)}>
        <View ref={mirinoRef} collapsable={false} style={{ width: '100%', aspectRatio: 3 / 4, flexShrink: 1, backgroundColor: '#000' }}>
          <Camera ref={cameraRef} style={StyleSheet.absoluteFill} device={device} isActive={!spenta} outputs={[frameOutput, photoOutput]} orientationSource="interface" resizeMode="contain" zoom={zoom}
            onPreviewStarted={() => { cameraRef.current?.controller?.setZoom(zoom.get()).catch((e: unknown) => console.warn('[scanner] ingrandimento non ripristinato', e)); }} />
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#fff' }, stileLampo]} />
          {pagina && (
            <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
              <PercorsoAnimato animatedProps={propsPoligono} fill={BLU} fillOpacity={0.22} stroke={BLU} strokeWidth={3} strokeLinejoin="round" />
              <PercorsoAnimato animatedProps={propsPallini} fill="#fff" stroke={BLU_SCURO} strokeWidth={2} />
            </Svg>
          )}
          {fuoco && (
            <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
              <Path d={cerchio(fuoco.x, fuoco.y, RAGGIO_FUOCO)} fill="none" stroke="#000" strokeOpacity={0.45} strokeWidth={5.5} />
              <Path d={cerchio(fuoco.x, fuoco.y, RAGGIO_FUOCO)} fill="none" stroke="#fff" strokeWidth={2.5} />
              <Path d={cerchio(fuoco.x, fuoco.y, 3)} fill="#fff" stroke="#000" strokeOpacity={0.45} strokeWidth={1.5} />
            </Svg>
          )}
          <View pointerEvents="none" style={{ position: 'absolute', top: 20, left: 0, right: 0, alignItems: 'center' }}>
            <View accessibilityLiveRegion="polite" accessibilityRole="text"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.66)' }}>
              {conSpunta && <Spunta />}
              <Testo style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>{testoStato}</Testo>
            </View>
          </View>
        </View>
      </GestureDetector>

      <View style={{ marginTop: 'auto', paddingHorizontal: 16, paddingBottom: 28, gap: 16 }}>
        {rifacendo && (
          <View style={{ height: 40, alignItems: 'center', justifyContent: 'center' }}>
            <Testo style={{ color: CHIARO, fontSize: 13, textAlign: 'center' }}>
              {interna ? t('Una sola foto: sostituisce la pagina {n} e torna alla serie', { n: rifacendo.pagina }) : t('Una sola foto: sostituisce la pagina {n} e torna al lotto', { n: rifacendo.pagina })}
            </Testo>
          </View>
        )}
        {livelli.length > 1 && (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            {livelli.map(l => (
              <Pressable key={l} testID={`scanner-zoom-${l}`} onPress={() => zoom.set(l)} accessibilityRole="button" accessibilityState={{ selected: livello === l }} accessibilityLabel={t('Ingrandimento {n} per', { n: l })}
                style={{ width: 56, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: livello === l ? '#fff' : 'rgba(255,255,255,0.14)' }}>
                <Testo style={{ color: livello === l ? '#141312' : '#fff', fontSize: 15, fontWeight: '700' }}>{`${l}×`}</Testo>
              </Pressable>
            ))}
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View ref={riquadroRef} collapsable={false} style={{ width: 72, height: 84 }}>
            {!rifacendo && n > 0 && (
              <Animated.View style={[{ width: 72, height: 84 }, stileRimbalzo]}>
                <Pressable onPress={apriPannello} accessibilityRole="button" accessibilityLabel={t('Pagine scattate: {n}. Apri', { n })} style={{ width: 72, height: 84 }}>
                  <View style={{ position: 'absolute', left: 12, top: 8, width: CARTA_L, height: CARTA_A, borderRadius: 6, backgroundColor: '#b9b0a0', transform: [{ rotate: '-6deg' }] }} />
                  <View style={{ position: 'absolute', left: CARTA_X, top: CARTA_Y, width: CARTA_L, height: CARTA_A, borderRadius: 6, borderWidth: 2, borderColor: '#fff', overflow: 'hidden', backgroundColor: '#222' }}>
                    {uriRiquadro ? <Image source={{ uri: uriRiquadro }} resizeMode="cover" resizeMethod="resize" style={{ width: '100%', height: '100%' }} /> : null}
                    {!congela && riquadro.attesa && (
                      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: uriRiquadro ? 'rgba(0,0,0,0.45)' : 'transparent' }]}>
                        <ActivityIndicator color="#fff" />
                      </View>
                    )}
                  </View>
                  <View style={{ position: 'absolute', right: 0, top: 2, width: 22, height: 22, borderRadius: 11, backgroundColor: BLU_SCURO, alignItems: 'center', justifyContent: 'center' }}>
                    <Testo style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{n}</Testo>
                  </View>
                </Pressable>
              </Animated.View>
            )}
          </View>
          <Pressable testID="scanner-scatta" onPress={() => { void scatta(true); }}
            onPressIn={() => { if (!ridotto) disco.set(withTiming(0.86, { duration: 80 })); }}
            onPressOut={() => { if (!ridotto) disco.set(withSequence(withTiming(1.04, { duration: 150 }), withTiming(1, { duration: 110 }))); }}
            accessibilityRole="button" accessibilityLabel={t('Scatta')} style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={84} height={84} viewBox="0 0 84 84" style={StyleSheet.absoluteFill}>
              <Path d={cerchio(42, 42, RAGGIO_ANELLO)} fill="none" stroke={GRIGIO} strokeWidth={4} />
              <PercorsoAnimato animatedProps={propsArco} fill="none" stroke={BLU} strokeWidth={4} />
            </Svg>
            <Animated.View style={[{ width: 66, height: 66, borderRadius: 33, backgroundColor: '#fff' }, stileDisco]} />
          </Pressable>
          {rifacendo ? <View style={{ width: 72, height: 64 }} /> : (
            <Pressable testID="scanner-fine" onPress={() => { if (inCorso.current) return; inCorso.current = true; fine(); }} disabled={foto.length === 0} accessibilityRole="button" accessibilityLabel={foto.length ? t('Fine, {n} pagine', { n: foto.length }) : t('Fine')} accessibilityState={{ disabled: foto.length === 0 }}
              style={{ minWidth: 72, height: 64, borderRadius: 16, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: foto.length ? '#fff' : 'rgba(255,255,255,0.14)' }}>
              <Testo style={{ color: foto.length ? '#141312' : '#9c978e', fontSize: 15, fontWeight: '700' }}>{t('Fine')}</Testo>
              {foto.length > 0 && (
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: BLU_SCURO, alignItems: 'center', justifyContent: 'center' }}>
                  <Testo style={{ color: '#fff', fontSize: 12 }}>{foto.length}</Testo>
                </View>
              )}
            </Pressable>
          )}
        </View>
      </View>

      {volo && (
        <Animated.View pointerEvents="none"
          style={[{ position: 'absolute', borderWidth: 3, borderColor: '#fff', borderRadius: 4, backgroundColor: '#222', elevation: 8, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } }, stileVolo]}>
          <Image source={{ uri: volo }} resizeMode="cover" resizeMethod="resize" style={{ width: '100%', height: '100%' }} />
        </Animated.View>
      )}
    </View>
  );
}

function Pannello({ foto, onApri, onTorna, onChiudi }: { foto: string[]; onApri: (k: number) => void; onTorna: () => void; onChiudi: () => void }) {
  const { width, height } = useWindowDimensions();
  const lato = (width - 40 - 20) / 3;
  const n = foto.length;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable onPress={onChiudi} accessibilityRole="button" accessibilityLabel={t('Chiudi le pagine')} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fbfaf7', borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingTop: 12, paddingHorizontal: 20, paddingBottom: 28, gap: 16 }}>
        <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: '#cfcac0' }} />
        <View style={{ gap: 4 }}>
          <Testo style={{ color: '#141312', fontSize: 20, fontWeight: '700' }}>{n === 1 ? t('1 pagina scattata') : t('{n} pagine scattate', { n })}</Testo>
          <Testo style={{ color: '#3f3c37', fontSize: 15 }}>{t('Tocca una pagina per vederla grande')}</Testo>
        </View>
        <ScrollView style={{ maxHeight: height * 0.6 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {foto.map((uri, i) => (
              <Pressable key={uri} onPress={() => onApri(i)} accessibilityRole="button" accessibilityLabel={t('Pagina {n}, apri', { n: i + 1 })}
                style={{ width: lato, aspectRatio: 3 / 4, borderRadius: 4, borderWidth: 1, borderColor: '#e3e0d8', overflow: 'hidden' }}>
                <Image source={{ uri }} resizeMode="cover" resizeMethod="resize" style={{ width: '100%', height: '100%' }} />
                <View style={{ position: 'absolute', right: 4, bottom: 4, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.72)' }}>
                  <Testo style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{i + 1}</Testo>
                </View>
              </Pressable>
            ))}
          </View>
        </ScrollView>
        <Testo style={{ color: '#5e5a53', fontSize: 14 }}>{t('Riordini e rotazioni dopo «Fine», nel lotto.')}</Testo>
        <Pressable onPress={onTorna} accessibilityRole="button" style={{ height: 48, borderRadius: 10, backgroundColor: BLU_SCURO, alignItems: 'center', justifyContent: 'center' }}>
          <Testo style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{t('Torna a scattare')}</Testo>
        </Pressable>
      </View>
    </View>
  );
}

function Confronto({ titolo, pagina, vecchia, nuova, grande, onGrande, onTieni, onUsa, onRiscatta }: {
  titolo: string; pagina: number; vecchia: string; nuova: string; grande: 'vecchia' | 'nuova' | null; onGrande: (g: 'vecchia' | 'nuova' | null) => void;
  onTieni: () => void; onUsa: () => void; onRiscatta: () => void;
}) {
  const riquadro = { flex: 1, backgroundColor: '#1c1b19', borderRadius: 10, overflow: 'hidden' as const };
  if (grande) {
    const etichetta = grande === 'vecchia' ? t('Prima') : t('Nuova');
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]}>
        <View style={{ height: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 8 }}>
          <Pressable testID="confronto-indietro" onPress={() => onGrande(null)} accessibilityRole="button" accessibilityLabel={t('Torna al confronto')} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Icona d="M15 18l-6-6 6-6" />
          </Pressable>
          <Testo style={{ flex: 1, color: grande === 'nuova' ? BLU : '#fff', fontSize: 15, fontWeight: '700' }}>{etichetta}</Testo>
        </View>
        <View style={{ flex: 1 }}>
          <Zoom key={grande} uri={grande === 'vecchia' ? vecchia : nuova} etichetta={etichetta} onScorri={() => onGrande(grande === 'vecchia' ? 'nuova' : 'vecchia')} />
        </View>
      </View>
    );
  }
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]}>
      <View style={{ height: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 8 }}>
        <Pressable onPress={onTieni} accessibilityRole="button" accessibilityLabel={t('Annulla, tieni la pagina vecchia')} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icona d="M6 6l12 12M18 6L6 18" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Testo numberOfLines={1} style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>{t('Pagina {n}: quale tieni?', { n: pagina })}</Testo>
          <Testo numberOfLines={1} ellipsizeMode="tail" style={{ color: CHIARO, fontSize: 12, fontFamily: 'monospace' }}>{titolo}</Testo>
        </View>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', gap: 12, padding: 16 }}>
        <View style={{ flex: 1, gap: 8 }}>
          <Testo style={{ color: CHIARO, fontSize: 13, fontWeight: '600' }}>{t('Prima')}</Testo>
          <Pressable testID="confronto-zoom-vecchia" onPress={() => onGrande('vecchia')} accessibilityRole="imagebutton" accessibilityLabel={t('Pagina vecchia')} accessibilityHint={t('Apre a schermo intero')} style={riquadro}>
            <Image source={{ uri: vecchia }} resizeMode="contain" style={{ flex: 1 }} />
          </Pressable>
        </View>
        <View style={{ flex: 1, gap: 8 }}>
          <Testo style={{ color: BLU, fontSize: 13, fontWeight: '600' }}>{t('Nuova')}</Testo>
          <Pressable testID="confronto-zoom-nuova" onPress={() => onGrande('nuova')} accessibilityRole="imagebutton" accessibilityLabel={t('Pagina nuova')} accessibilityHint={t('Apre a schermo intero')} style={riquadro}>
            <Image source={{ uri: nuova }} resizeMode="contain" style={{ flex: 1 }} />
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: BLU, borderRadius: 10 }]} />
          </Pressable>
        </View>
      </View>
      <Testo style={{ color: CHIARO, fontSize: 13, textAlign: 'center', paddingHorizontal: 16 }}>{t('La pagina vecchia si cancella solo se scegli la nuova.')}</Testo>
      <View style={{ paddingHorizontal: 16, paddingBottom: 28, paddingTop: 12, gap: 12 }}>
        <Pressable testID="confronto-riscatta" onPress={onRiscatta} accessibilityRole="button" style={{ height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icona d="M4 8h3l2-3h6l2 3h3v11H4zM9 13a3 3 0 1 0 6 0a3 3 0 1 0 -6 0" size={18} />
          <Testo style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{t('Riscatta')}</Testo>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Pressable testID="confronto-vecchia" onPress={onTieni} accessibilityRole="button" style={{ flex: 1, height: 48, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }}>
            <Testo style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{t('Tieni la vecchia')}</Testo>
          </Pressable>
          <Pressable testID="confronto-nuova" onPress={onUsa} accessibilityRole="button" style={{ flex: 1, height: 48, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <Testo style={{ color: '#141312', fontSize: 15, fontWeight: '700' }}>{t('Usa la nuova')}</Testo>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function PaginaSingola({ titolo, foto, k, pronta, onIndietro, onElimina, onRiscatta, onRitaglia, onTorna }: {
  titolo: string; foto: string[]; k: number; pronta: boolean; onIndietro: () => void; onElimina: () => void; onRiscatta: () => void; onRitaglia: () => void; onTorna: () => void;
}) {
  const bordo = { height: 48, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8 };
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]}>
      <View style={{ height: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 8 }}>
        <Pressable onPress={onIndietro} accessibilityRole="button" accessibilityLabel={t('Torna alle pagine')} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icona d="M15 5L8 12l7 7" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Testo numberOfLines={1} style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>{t('Pagina {k} di {n}', { k: k + 1, n: foto.length })}</Testo>
          <Testo numberOfLines={1} ellipsizeMode="tail" style={{ color: CHIARO, fontSize: 12, fontFamily: 'monospace' }}>{titolo}</Testo>
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <Image source={{ uri: foto[k] }} resizeMode="contain" style={{ flex: 1 }} />
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 28, paddingTop: 12, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Pressable onPress={onElimina} accessibilityRole="button" accessibilityLabel={t('Elimina la pagina {n}', { n: k + 1 })} style={[bordo, { flex: 1 }]}>
            <Icona d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" size={18} />
            <Testo style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{t('Elimina')}</Testo>
          </Pressable>
          <Pressable onPress={onRiscatta} accessibilityRole="button" accessibilityLabel={t('Riscatta la pagina {n}', { n: k + 1 })} style={[bordo, { flex: 1 }]}>
            <Icona d="M4 8h3l2-3h6l2 3h3v11H4zM9 13a3 3 0 1 0 6 0a3 3 0 1 0 -6 0" size={18} />
            <Testo style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{t('Riscatta')}</Testo>
          </Pressable>
          <Pressable onPress={onRitaglia} disabled={!pronta} accessibilityRole="button" accessibilityState={{ disabled: !pronta }} accessibilityLabel={t('Ritaglia la pagina {n}', { n: k + 1 })} style={[bordo, { flex: 1, opacity: pronta ? 1 : 0.4 }]}>
            <Icona d="M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2" size={18} />
            <Testo style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{t('Ritaglia')}</Testo>
          </Pressable>
        </View>
        <Pressable onPress={onTorna} accessibilityRole="button" style={{ height: 48, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Testo style={{ color: '#141312', fontSize: 15, fontWeight: '700' }}>{t('Torna a scattare')}</Testo>
        </Pressable>
      </View>
    </View>
  );
}

export function Scanner({ titolo, singola, modo, onModo, onFine, onChiudi }: Props) {
  useKeepAwake();
  const { hasPermission, requestPermission } = useCameraPermission();
  const { model, errore } = useModelloBordi(false, 'mirino');
  const { model: modelloFoto, errore: erroreFoto } = useModelloBordi(false, 'foto');
  const [foto, setFoto] = useState<string[]>([]);
  const [rifai, setRifai] = useState<number | null>(null);
  const [pannello, setPannello] = useState(false);
  const [paginaK, setPaginaK] = useState<number | null>(null);
  const [ritaglio, setRitaglio] = useState<{ k: number; uri: string; p: PaginaScattata } | null>(null);
  const [alertAperto, setAlertAperto] = useState(false);
  const [finendo, setFinendo] = useState<number | null>(null);
  const [restano, setRestano] = useState(0);
  const [pronte, setPronte] = useState<Record<string, string>>({});
  const [menuModo, setMenuModo] = useState(false);
  const [confronto, setConfronto] = useState<{ uri: string; p: PaginaScattata } | null>(null);
  const [grande, setGrande] = useState<'vecchia' | 'nuova' | null>(null);
  const modiRef = useRef(new Map<string, Filtro | null>());
  const scatti = useRef(new Map<string, Scatto>());
  const conScatto = useCallback((p: PaginaScattata): PaginaScattata => ({ ...p, scatto: scatti.current.get(p.originale) }), []);
  const nFiltrate = useRef(0);
  const modelRef = useRef(modelloFoto);
  const codaRef = useRef<ReturnType<typeof creaCoda> | null>(null);
  useEffect(() => { modelRef.current = modelloFoto; }, [modelloFoto]);
  useEffect(() => { pulisciAvanzi(); }, []);

  const dipendenze = useMemo(() => ({
    angoli: (u: string) => cronometra('angoli', async () => {
      const e = await angoliFoto(Nativo, modelRef.current!, u);
      return { angoli: e.angoli, luce: e.luce, larghezza: e.larghezza, altezza: e.altezza };
    }),
    libera: () => Nativo.libera(),
    raddrizza: (u: string, q: Angoli) => cronometra('raddrizza', () => raddrizzata(u, q)),
    filtra: (uri: string, filtro: Filtro) => cronometra('filtro', async () => {
      const dest = new File(new Directory(Paths.cache, 'scanner'), `filtrata-${Date.now()}-${++nFiltrate.current}.jpg`);
      await filtrata(uri, filtro, dest.uri);
      return dest.uri;
    })
  }), []);

  const coda = useCallback(() => {
    codaRef.current ??= creaCoda(
      (uri, filtro) => cronometra('pagina', () => lavoraFoto(dipendenze, uri, filtro)),
      cancella,
      () => {
        const c = codaRef.current;
        if (!c) return;
        setRestano(c.pendenti);
        setPronte(Object.fromEntries([...c.esiti].map(([k, p]) => [k, p.filtrata ?? p.pagina])));
      }
    );
    return codaRef.current;
  }, [dipendenze]);

  const aggiungi = useCallback((uri: string) => {
    const c = coda();
    const filtro = rifai !== null ? modiRef.current.get(foto[rifai]) ?? null : modo ?? null;
    modiRef.current.set(uri, filtro);
    c.aggiungi(uri, filtro);
    setRestano(c.pendenti);
    if (singola) {
      setFinendo(1);
      void c.attendi().then(() => { const p = c.esiti.get(uri); if (p) { setFinendo(null); setConfronto({ uri, p }); } });
      return;
    }
    if (rifai !== null) {
      const vecchio = foto[rifai];
      setFoto(f => f.map((u, i) => (i === rifai ? uri : u)));
      if (vecchio) c.scarta(vecchio);
      setRifai(null);
      return;
    }
    setFoto(f => [...f, uri]);
  }, [coda, singola, rifai, foto, modo]);

  const scartaConfronto = useCallback(() => {
    if (confronto) coda().scarta(confronto.uri);
    setConfronto(null);
    setGrande(null);
  }, [confronto, coda]);

  const tieniVecchia = useCallback(() => {
    scartaConfronto();
    onChiudi();
  }, [scartaConfronto, onChiudi]);

  const chiedi = useCallback(() => {
    if (rifai !== null) { setRifai(null); return; }
    if (!foto.length) { onChiudi(); return; }
    setAlertAperto(true);
    avviso(t('Scartare {n} pagine?', { n: foto.length }), t('Non sono ancora state aggiunte al documento. Se le scarti non si possono recuperare.'), [
      { text: t('Continua a scattare'), style: 'cancel', onPress: () => setAlertAperto(false) },
      { text: t('Scarta'), style: 'destructive', onPress: () => {
        setAlertAperto(false);
        for (const uri of foto) coda().scarta(uri);
        onChiudi();
      } }
    ], foto);
  }, [foto, onChiudi, rifai, coda]);

  useEffect(() => {
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      if (finendo !== null) return true;
      if (grande) setGrande(null);
      else if (confronto) tieniVecchia();
      else if (menuModo) setMenuModo(false);
      else if (ritaglio) setRitaglio(null);
      else if (paginaK !== null) setPaginaK(null);
      else if (pannello) setPannello(false);
      else chiedi();
      return true;
    });
    return () => s.remove();
  }, [chiedi, paginaK, pannello, finendo, ritaglio, menuModo, confronto, tieniVecchia, grande]);

  const apriRitaglio = useCallback((k: number) => {
    const p = coda().esiti.get(foto[k]);
    if (p) setRitaglio({ k, uri: foto[k], p });
  }, [coda, foto]);

  const ritaglia = useCallback(async (uri: string, q: Angoli) => {
    const c = coda();
    const p = c.esiti.get(uri);
    if (!p) { setRitaglio(null); return; }
    try {
      const n = await ritagliaScattata(dipendenze, cancella, p, q);
      c.esiti.set(uri, n);
      setPronte(x => ({ ...x, [uri]: n.filtrata ?? n.pagina }));
      setRitaglio(null);
    } catch (e) {
      console.warn('[scanner] ritaglio non riuscito', e);
      Alert.alert(t('Ritaglio non riuscito'),e instanceof Error ? e.message : String(e));
    }
  }, [coda, dipendenze]);

  const fine = useCallback(async () => {
    const c = coda();
    setFinendo(foto.length);
    await c.attendi();
    onFine(foto.map(u => c.esiti.get(u)).filter((p): p is PaginaScattata => !!p).map(conScatto));
  }, [foto, onFine, coda, conScatto]);

  const elimina = (k: number) => {
    setAlertAperto(true);
    avviso(t('Eliminare la pagina {n}?', { n: k + 1 }), undefined, [
      { text: t('Annulla'), style: 'cancel', onPress: () => setAlertAperto(false) },
      { text: t('Elimina'), style: 'destructive', onPress: () => {
        setAlertAperto(false);
        coda().scarta(foto[k]);
        setFoto(f => f.filter((_, i) => i !== k));
        setPaginaK(null);
        if (foto.length <= 1) setPannello(false);
      } }
    ]);
  };

  if (!hasPermission || errore || erroreFoto || !model || !modelloFoto) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000', padding: 16, gap: 16, justifyContent: 'center' }}>
        {!hasPermission
          ? <Pulsante variante="primario" titolo={t('Consenti la fotocamera')} onPress={requestPermission} />
          : <Testo style={{ color: '#fff' }}>{errore || erroreFoto || t('Carico il modello…')}</Testo>}
        <Pulsante variante="secondario" titolo={t('Chiudi')} onPress={onChiudi} />
      </View>
    );
  }

  const tornaAScattare = () => { setPaginaK(null); setPannello(false); };
  const pausa = pannello || paginaK !== null || ritaglio !== null || alertAperto || finendo !== null || menuModo || confronto !== null;
  const anteprime = foto.map(u => pronte[u] ?? u);
  const ultimaPronta = [...foto].reverse().find(u => pronte[u]);
  const riquadro = { uri: ultimaPronta ? pronte[ultimaPronta] : null, attesa: foto.length > 0 && !pronte[foto[foto.length - 1]] };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <Corpo model={model} titolo={titolo} singola={singola} onFine={onFine} onChiudi={onChiudi} foto={foto} anteprime={anteprime} riquadro={riquadro} aggiungi={aggiungi} chiedi={singola ? onChiudi : chiedi} fine={() => { void fine(); }}
        rifai={rifai} pausa={pausa} spenta={ritaglio !== null || confronto !== null} apriPannello={() => setPannello(true)}
        modo={modo} onModo={onModo} menuAperto={menuModo} apriModo={() => setMenuModo(true)} scatti={scatti} />
      {menuModo && <MenuModo modo={modo} onScegli={m => { onModo(m); setMenuModo(false); }} onChiudi={() => setMenuModo(false)} />}
      {pannello && paginaK === null && (
        <Pannello foto={anteprime} onApri={setPaginaK} onTorna={tornaAScattare} onChiudi={() => setPannello(false)} />
      )}
      {paginaK !== null && foto[paginaK] && (
        <PaginaSingola titolo={titolo} foto={anteprime} k={paginaK} onIndietro={() => setPaginaK(null)} onElimina={() => elimina(paginaK)}
          pronta={!!pronte[foto[paginaK]]} onRitaglia={() => apriRitaglio(paginaK)}
          onRiscatta={() => { setRifai(paginaK); setPaginaK(null); setPannello(false); }} onTorna={tornaAScattare} />
      )}
      {ritaglio && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]}>
          <Ritaglia titolo={t('Pagina {k} di {n}', { k: ritaglio.k + 1, n: foto.length })} uri={ritaglio.p.originale} iniziali={ritaglio.p.angoli ?? undefined}
            onRitaglia={q => ritaglia(ritaglio.uri, q)} onAnnulla={() => setRitaglio(null)} />
        </View>
      )}
      {confronto && singola && (
        <Confronto titolo={titolo} pagina={singola.pagina} vecchia={singola.vecchia} nuova={confronto.p.filtrata ?? confronto.p.pagina}
          grande={grande} onGrande={setGrande} onTieni={tieniVecchia} onUsa={() => onFine([conScatto(confronto.p)])} onRiscatta={scartaConfronto} />
      )}
      {finendo !== null && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.78)', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 }]}>
          <Testo accessibilityLiveRegion="polite" style={{ color: '#fff', fontSize: 17, fontWeight: '600', textAlign: 'center' }}>
            {t('Raddrizzo le pagine… {k} di {n}', { k: Math.max(0, finendo - restano), n: finendo })}
          </Testo>
          <View style={{ width: '100%', height: 6, borderRadius: 3, backgroundColor: GRIGIO, overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, Math.max(0, (finendo - restano) / Math.max(1, finendo) * 100))}%`, height: 6, backgroundColor: BLU }} />
          </View>
        </View>
      )}
    </View>
  );
}
