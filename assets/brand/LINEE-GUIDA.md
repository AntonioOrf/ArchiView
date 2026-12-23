# Marchio ArchiView

Una A a ogiva con il tratto di una penna a punta larga: gamba sinistra sottile, gamba destra spessa. Dalla traversa pende un segnalibro arancione.

## File

| File | Uso |
|---|---|
| `../logo.svg` | Logo senza fondo, da 16 px in su |
| `logo-nero.svg` | Una tinta su fondo chiaro (stampa, timbri, incisione) |
| `logo-bianco.svg` | Una tinta su fondo scuro |
| `png/archiview-<lato>.png` | PNG trasparenti del logo, 16–1024 px |
| `png/archiview-nero-512.png`, `png/archiview-bianco-512.png` | PNG trasparenti a una tinta |
| `../icon.svg` | Icona di ArchiView da 24 px in su: fondo ruggine pieno, A color carta |
| `../icon-piccola.svg` | Icona di ArchiView a 16 e 20 px: gamba sinistra e segnalibro più spessi |
| `../icon.ico`, `../icon.png` | Icona dell'app desktop e dell'installer |
| `../../mobile/assets/logo.svg` | Icona di ArchiScanner: la stessa A dentro gli angoli di inquadratura |

I PNG e l'`.ico` non si modificano a mano: si cambiano gli SVG e si lancia `npm run generate-icon`.

## Colori

| Nome | HEX | RGB |
|---|---|---|
| Ruggine | `#A2391A` | 162, 57, 26 |
| Carta | `#FBF1DE` | 251, 241, 222 |
| Segnalibro | `#F08C28` | 240, 140, 40 |
| Inchiostro (una tinta) | `#141413` | 20, 20, 19 |

## Regole

- La traversa ha sempre il colore della A. Solo il segnalibro è arancione: se anche la traversa lo diventa, i due insieme si leggono come una T.
- Nelle versioni a una tinta il segnalibro è staccato dalla traversa, per lo stesso motivo.
- Spazio di rispetto attorno al logo: almeno 1/6 dell'altezza.
- Dimensione minima: 16 px.
- Fondi ammessi per il logo a colori: bianco, carta, grigi chiari. Su fondi scuri o fotografie usare `logo-bianco.svg` o l'icona con il fondo ruggine.
- Non specchiare la A (la gamba spessa è a destra), non ricolorarla, non aggiungere ombre o sfumature.
- Il riquadro ruggine è riservato alle icone delle app.

## Da completare

- Logotipo orizzontale con la scritta in Libre Caslon Text Bold convertita in tracciati.
- Verifica di somiglianza con marchi registrati prima di un uso pubblico.
