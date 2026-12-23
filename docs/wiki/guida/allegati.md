# Allegati

A ogni scheda puoi allegare le riproduzioni del documento: fotografie, scansioni, PDF.

## Aggiungere un allegato

Dall'editor della scheda, nella sezione dedicata agli allegati. I file vengono **copiati** dentro
la cartella `allegati_manoscritti` della tua cartella di lavoro: se in seguito sposti o cancelli
l'originale, la scheda continua a funzionare.

Due file con lo stesso nome (per esempio `IMG_0001.jpg` da due cartelle diverse) non si
sovrascrivono: il secondo riceve un nome libero, con `_2`, `_3` in coda.

In **Impostazioni → Archivio Dati → Cartella Allegati Locale** puoi tenere gli allegati in una
cartella diversa. La scelta vale per l'archivio aperto, non per tutti, e il backup ZIP
dell'archivio include anche gli allegati che stanno lì.

Un manoscritto già digitalizzato da una biblioteca si aggiunge senza scaricarlo: vedi
[Importare da IIIF](/guida/iiif).

## Visualizzare

Il visore integrato apre immagini e PDF senza uscire dal programma. I comandi valgono anche per le
pagine di un PDF, che si sfogliano una alla volta (vedi [Trascrizione](/guida/trascrizione#i-pdf-una-pagina-alla-volta)):

![Il visore degli allegati affiancato all'editor, con la barra di zoom, rotazione e filtri](/img/trascrizione.png){.light-only}
![Il visore degli allegati affiancato all'editor, con la barra di zoom, rotazione e filtri](/img/trascrizione-scuro.png){.dark-only}

| Azione | Come |
| --- | --- |
| Ingrandire / ridurre | Rotella del mouse, oppure i tasti <kbd>+</kbd> e <kbd>-</kbd> |
| Spostare l'immagine | Trascinamento col mouse |
| Ruotare di 90 gradi | Tasto <kbd>R</kbd> |
| Adattare alla pagina o alla larghezza | Pulsanti del visore |
| Allegato precedente / successivo | `Alt` + frecce sinistra/destra |
| Pagina precedente / successiva (anche fra allegati) | `PagSu` / `PagGiù` |
| Solo la fonte, nella trascrizione | `Alt+F` |
| Adatta alla pagina / dimensione reale | `0` / `1` |

Ci sono inoltre i regolatori di **luminosità**, **contrasto** e la modalità **negativo**: sono
pensati per le scritture sbiadite o difficili da decifrare, e a volte fanno emergere un tratto
che a occhio nudo non si legge.

Per arrivare al file sul disco, tasto destro sull'immagine → **Esplora risorse**. La stessa voce è nel
menu della scheda, sotto **Vedi**, e porta al primo allegato presente su questo computer.

## Consigli sui file

- **Nomi ordinati**: `c001r.jpg`, `c001v.jpg`, `c002r.jpg`. L'ordine alfabetico diventa l'ordine
  delle carte, e con la scorciatoia di scorrimento le sfogli nella sequenza giusta.
- **Un PDF unico o tante immagini?** Il PDF è comodo per un documento già digitalizzato in blocco;
  le singole immagini sono più flessibili se lavori carta per carta.
- **Attenzione allo spazio su disco**: le scansioni ad alta risoluzione occupano molto. Gli
  allegati sono copiati, quindi lo spazio occupato raddoppia rispetto agli originali.

## Riordinare le carte

Le miniature si trascinano per metterle nell'ordine giusto (o si spostano con le frecce, da
tastiera). La trascrizione segue la carta: riordinare non mescola i testi.

## Far leggere il testo all'app

Su scansioni di documenti tardi o a stampa, l'[OCR](/guida/ocr) può riconoscere il testo e
renderlo cercabile senza trascriverlo a mano.
