import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Camera, useCameraDevice, useCameraPermission, useFrameOutput, type CameraRef } from 'react-native-vision-camera';
import { useResizer } from 'react-native-vision-camera-resizer';
import type { TensorflowModel } from 'react-native-fast-tflite';
import Animated, { Easing, useAnimatedProps, useAnimatedReaction, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';
import { Intestazione } from '../ui/Intestazione';
import { Pulsante } from '../ui/Pulsante';
import { Testo } from '../ui/Testo';
import { leggiUscita, media, versoBuffer } from '../scanner/rete';
import { useModelloBordi } from '../scanner/useModelloBordi';

const LATO = 224;
const FINESTRA = 60;

function mediana(v: number[], k: number): number {
  'worklet';
  const a: number[] = [];
  for (let i = k; i < v.length; i += 3) a.push(v[i]);
  a.sort((x, y) => x - y);
  return a.length ? a[Math.floor(a.length / 2)] : 0;
}

const PoligonoAnimato = Animated.createAnimatedComponent(Path);

type Uscita = { r: number; n: number; t: number; fps: number; p: number };

type Riquadro = 'animato' | 'diretto' | 'spento';
const PROSSIMO: Record<Riquadro, Riquadro> = { animato: 'diretto', diretto: 'spento', spento: 'animato' };

function Mirino({ model, delegato, riquadro }: { model: TensorflowModel; delegato: string; riquadro: Riquadro }) {
  const device = useCameraDevice('back');
  const cameraRef = useRef<CameraRef>(null);
  const resizer = useResizer({ width: LATO, height: LATO, channelOrder: 'rgb', dataType: 'uint8', scaleMode: 'stretch', pixelLayout: 'interleaved' });
  const misure = useSharedValue<number[]>([]);
  const precedente = useSharedValue<number[]>([]);
  const uscita = useSharedValue<number[]>([]);
  const conta = useSharedValue(0);
  const ultimo = useSharedValue(0);
  const fps = useSharedValue(0);
  const inviato = useSharedValue(0);
  const vista = useSharedValue<number[]>([]);
  const modo = useSharedValue<string>(riquadro);
  useEffect(() => { modo.value = riquadro; }, [riquadro, modo]);
  const [mostra, setMostra] = useState<Uscita | null>(null);
  const iCoord = model.outputs.findIndex(o => o.shape[o.shape.length - 1] === 8);
  const iLogit = iCoord === 0 ? 1 : 0;
  const rz = resizer.resizer;

  const frameOutput = useFrameOutput({
    pixelFormat: 'yuv',
    targetResolution: { width: 640, height: 480 },
    onFrame(frame) {
      'worklet';
      try {
        if (!rz) return;
        const t0 = performance.now();
        const gpu = rz.resize(frame);
        try {
          const buf = gpu.getPixelBuffer();
          const t1 = performance.now();
          const out = model.runSync([buf]);
          const t2 = performance.now();
          const { angoli, p } = leggiUscita(new Float32Array(out[iCoord]), new Float32Array(out[iLogit])[0]);
          const m = media(precedente.value.length ? precedente.value : null, angoli);
          precedente.value = m;
          const punti: number[] = [];
          for (let i = 0; i < 4; i++) {
            const b = versoBuffer(m[2 * i], m[2 * i + 1], frame.orientation);
            const c = frame.convertFramePointToCameraPoint({ x: b.x * frame.width, y: b.y * frame.height });
            punti.push(c.x, c.y);
          }
          let v = misure.value.concat([t1 - t0, t2 - t1, performance.now() - t0]);
          if (v.length > FINESTRA * 3) v = v.slice(v.length - FINESTRA * 3);
          misure.value = v;
          const ora = performance.now();
          if (ultimo.value) fps.value = 0.9 * fps.value + 0.1 * (1000 / Math.max(1, ora - ultimo.value));
          ultimo.value = ora;
          conta.value += 1;
          uscita.value = [...punti, mediana(v, 0), mediana(v, 1), mediana(v, 2), fps.value, p];
          if (conta.value % 30 === 0) {
            console.log(`[bordi] ${modo.value} resize ${mediana(v, 0).toFixed(1)} ms, rete ${mediana(v, 1).toFixed(1)} ms, totale ${mediana(v, 2).toFixed(1)} ms, ${fps.value.toFixed(1)} fps, p ${p.toFixed(2)}, ${frame.orientation}`);
          }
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
    if (!camera || u.length < 13) return;
    const punti: number[] = [];
    for (let i = 0; i < 4; i++) {
      const vp = camera.convertCameraPointToViewPoint({ x: u[2 * i], y: u[2 * i + 1] });
      punti.push(vp.x, vp.y);
    }
    if (riquadro === 'animato') vista.value = vista.value.length ? withTiming(punti, { duration: 100, easing: Easing.linear }) : punti;
    else if (riquadro === 'diretto') vista.value = punti;
    setMostra({ r: u[8], n: u[9], t: u[10], fps: u[11], p: u[12] });
  };
  const propsPoligono = useAnimatedProps(() => {
    const v = vista.value;
    return { d: v.length < 8 ? '' : `M${v[0]} ${v[1]}L${v[2]} ${v[3]}L${v[4]} ${v[5]}L${v[6]} ${v[7]}Z` };
  });

  useAnimatedReaction(
    () => uscita.value,
    u => {
      const ora = performance.now();
      if (!u.length || ora - inviato.value < 66) return;
      inviato.value = ora;
      scheduleOnRN(aggiorna, u);
    }
  );

  if (resizer.state === 'error') return <Testo style={{ padding: 16 }}>{`Resizer in errore: ${resizer.error.message}`}</Testo>;
  if (!device) return <Testo style={{ padding: 16 }}>Nessuna fotocamera posteriore</Testo>;

  const colore = mostra && mostra.p >= 0.5 ? '#22c55e' : '#9ca3af';
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <Camera ref={cameraRef} style={StyleSheet.absoluteFill} device={device} isActive outputs={[frameOutput]} orientationSource="interface" resizeMode="contain" />
      {mostra && riquadro !== 'spento' && (
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          <PoligonoAnimato animatedProps={propsPoligono} fill="none" stroke={colore} strokeWidth={3} />
        </Svg>
      )}
      <View pointerEvents="none" style={{ position: 'absolute', left: 8, bottom: 8, padding: 8, backgroundColor: 'rgba(0,0,0,0.65)' }}>
        <Testo style={{ color: '#fff' }}>
          {mostra
            ? `resize ${mostra.r.toFixed(1)} ms · rete ${mostra.n.toFixed(1)} ms · totale ${mostra.t.toFixed(1)} ms\n${mostra.fps.toFixed(1)} fps · p ${mostra.p.toFixed(2)} · ${delegato} · riquadro ${riquadro}`
            : `In attesa del primo fotogramma · ${delegato}`}
        </Testo>
      </View>
    </View>
  );
}

export function ProvaBordi({ onIndietro }: { onIndietro: () => void }) {
  const { hasPermission, requestPermission } = useCameraPermission();
  const [gpu, setGpu] = useState(false);
  const [riquadro, setRiquadro] = useState<Riquadro>('animato');
  const stato = useModelloBordi(gpu);

  return (
    <View style={{ flex: 1 }}>
      <Intestazione titolo="Prova bordi (debug)" onIndietro={onIndietro}
        azioni={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pulsante variante="secondario" titolo={`Riquadro: ${riquadro}`} onPress={() => setRiquadro(r => PROSSIMO[r])} />
            <Pulsante variante="secondario" titolo={gpu ? 'Delegato: GPU' : 'Delegato: CPU'} onPress={() => setGpu(g => !g)} />
          </View>
        } />
      {!hasPermission
        ? <View style={{ padding: 16 }}><Pulsante variante="primario" titolo="Consenti la fotocamera" onPress={requestPermission} /></View>
        : stato.errore
          ? <Testo style={{ padding: 16 }}>{stato.errore}</Testo>
          : stato.model
            ? <Mirino key={gpu ? 'gpu' : 'cpu'} model={stato.model} delegato={gpu ? 'android-gpu' : 'CPU'} riquadro={riquadro} />
            : <Testo style={{ padding: 16 }}>Carico il modello…</Testo>}
    </View>
  );
}
