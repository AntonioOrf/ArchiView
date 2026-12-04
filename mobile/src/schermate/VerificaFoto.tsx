import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import Nativo from '../../modules/nativo';
import { Intestazione } from '../ui/Intestazione';
import { Pulsante } from '../ui/Pulsante';
import { Testo } from '../ui/Testo';
import { angoliFoto, scartoEtichetta, scartoMassimo } from '../scanner/foto';
import { useModelloBordi } from '../scanner/useModelloBordi';

type Riferimento = { larghezza: number; altezza: number; etichetta?: number[]; rete: number[]; zoom: number[]; rifinita: number[] };

type Vs = { rete: number[]; zoom: number[]; rifinita: number[] };

function rigaEtichetta(nome: string, v: number[]): string {
  const sotto = (s: number) => `${v.filter(x => x < s).length}/${v.length}`;
  return `${nome}: mediana ${(quantile(v, 0.5) * 100).toFixed(2)}% sotto 1% ${sotto(0.01)} 2% ${sotto(0.02)} 5% ${sotto(0.05)}`;
}

const SOGLIE = { rete: 0.005, zoom: 0.005, rifinita: 0.003 };
const BUDGET_MS = 800;

function quantile(v: number[], q: number): number {
  const a = [...v].sort((x, y) => x - y);
  return a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : 0;
}

function riga(nome: string, v: number[], soglia: number): string {
  const entro = v.filter(x => x <= soglia).length;
  const pc = (x: number) => (x * 100).toFixed(2);
  return `${nome}: mediana ${pc(quantile(v, 0.5))}% p90 ${pc(quantile(v, 0.9))}% max ${pc(Math.max(0, ...v))}% entro ${pc(soglia)}%: ${entro}/${v.length}`;
}

async function verifica(model: NonNullable<ReturnType<typeof useModelloBordi>['model']>, avanza: (s: string) => void): Promise<string> {
  const cartella = new Directory(Paths.document, 'verifica');
  const rif = new File(cartella, 'riferimento.json');
  if (!rif.exists) return 'Manca verifica/riferimento.json';
  const riferimento = JSON.parse(rif.textSync()) as Record<string, Riferimento>;
  const foto = cartella.list().filter((v): v is File => v instanceof File && /\.jpe?g$/i.test(v.name)).sort((a, b) => a.name.localeCompare(b.name));
  const rete: number[] = [], zoom: number[] = [], rifinita: number[] = [], isolata: number[] = [], totali: number[] = [];
  const etTel: Vs = { rete: [], zoom: [], rifinita: [] }, etPy: Vs = { rete: [], zoom: [], rifinita: [] };
  let senzaRif = 0, rifiutate = 0;
  for (const f of foto) {
    const r = riferimento[f.name.replace(/\.[^.]+$/, '')];
    if (!r) { senzaRif++; continue; }
    try {
      const e = await angoliFoto(Nativo, model, f.uri);
      const w = e.larghezza, h = e.altezza;
      const dRete = scartoMassimo(e.rete, r.rete, w, h);
      const dZoom = scartoMassimo(e.zoom, r.zoom, w, h);
      rete.push(dRete);
      zoom.push(dZoom);
      let riga1 = `[verifica] ${f.name} p ${e.p.toFixed(2)} rete ${(dRete * 100).toFixed(2)}% zoom ${(dZoom * 100).toFixed(2)}%`;
      if (!e.angoli) {
        rifiutate++;
        console.log(`${riga1} rifiutata (p < soglia)`);
        continue;
      }
      const dRif = scartoMassimo(e.angoli, r.rifinita, w, h);
      rifinita.push(dRif);
      const t0 = performance.now();
      const iso = await Nativo.rifinisci(f.uri, r.zoom);
      const msIso = performance.now() - t0;
      const dIso = scartoMassimo(iso, r.rifinita, w, h);
      isolata.push(dIso);
      if (r.etichetta) {
        etTel.rete.push(scartoEtichetta(e.rete, r.etichetta, w, h));
        etTel.zoom.push(scartoEtichetta(e.zoom, r.etichetta, w, h));
        etTel.rifinita.push(scartoEtichetta(e.angoli, r.etichetta, w, h));
        etPy.rete.push(scartoEtichetta(r.rete, r.etichetta, w, h));
        etPy.zoom.push(scartoEtichetta(r.zoom, r.etichetta, w, h));
        etPy.rifinita.push(scartoEtichetta(r.rifinita, r.etichetta, w, h));
      }
      Nativo.libera();
      const t1 = performance.now();
      const out =await Nativo.raddrizza(f.uri, e.angoli, 3000, 90);
      const msRaddr = performance.now() - t1;
      const totale = e.ms.riduci + e.ms.rete + e.ms.zoom + e.ms.rifinisci + msRaddr;
      totali.push(totale);
      new File(out.uri).delete();
      riga1 += ` rifinita ${(dRif * 100).toFixed(2)}% isolata ${(dIso * 100).toFixed(2)}% | ms riduci ${e.ms.riduci.toFixed(0)} rete ${e.ms.rete.toFixed(0)} zoom ${e.ms.zoom.toFixed(0)} rifinisci ${e.ms.rifinisci.toFixed(0)} (isolata ${msIso.toFixed(0)}) raddrizza ${msRaddr.toFixed(0)} totale ${totale.toFixed(0)}`;
      console.log(riga1);
      avanza(`${rete.length}/${foto.length}`);
    } catch (err) {
      console.log(`[verifica] ${f.name} errore ${(err as Error)?.message || String(err)}`);
    }
  }
  const righe = [
    `Foto ${rete.length}, rifiutate ${rifiutate}, senza riferimento ${senzaRif}`,
    riga('rete', rete, SOGLIE.rete),
    riga('zoom', zoom, SOGLIE.zoom),
    riga('rifinita', rifinita, SOGLIE.rete),
    riga('rifinitura isolata', isolata, SOGLIE.rifinita),
    ...(['rete', 'zoom', 'rifinita'] as const).flatMap(k => [rigaEtichetta(`${k} telefono vs etichetta`, etTel[k]), rigaEtichetta(`${k} Python vs etichetta`, etPy[k])]),
    `tempo totale: mediana ${quantile(totali, 0.5).toFixed(0)} ms p90 ${quantile(totali, 0.9).toFixed(0)} ms max ${Math.max(0, ...totali).toFixed(0)} ms entro ${BUDGET_MS} ms: ${totali.filter(x => x <= BUDGET_MS).length}/${totali.length}`
  ];
  const testo = righe.join('\n');
  console.log(`[verifica] riepilogo\n${testo}`);
  return testo;
}

export function VerificaFoto({ onIndietro }: { onIndietro: () => void }) {
  const stato = useModelloBordi(false);
  const [corso, setCorso] = useState(false);
  const [testo, setTesto] = useState('');

  const avvia = async () => {
    if (!stato.model) return;
    setCorso(true);
    setTesto('');
    try {
      setTesto(await verifica(stato.model, s => setTesto(s)));
    } catch (e) {
      setTesto(`Errore: ${(e as Error)?.message || String(e)}`);
    } finally {
      setCorso(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Intestazione titolo="Verifica foto (debug)" onIndietro={onIndietro} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Pulsante variante="primario" titolo="Avvia" disabilitato={corso || !stato.model} caricamento={corso} onPress={avvia} />
        {stato.errore ? <Testo>{stato.errore}</Testo> : !stato.model ? <Testo>Carico il modello…</Testo> : null}
        {!!testo && <Testo>{testo}</Testo>}
      </ScrollView>
    </View>
  );
}
