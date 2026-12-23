# Datazioni storiche

Le date dei documenti d'archivio non sono date da calendario: sono `c. 1340`, `ante 1350`,
`sec. XIV in.`, `1340-45`, `s.d.`. ArchiView le **interpreta**, senza mai riscriverle, e da
quell'interpretazione ricava l'ordinamento cronologico e il filtro per periodo.

## Come si scrive una data

Scrivi come scriveresti in un regesto. L'app riconosce:

| Forma | Esempi |
| --- | --- |
| Data completa | `12 maggio 1340`, `1340 maggio 12`, `12/05/1340`, mesi latini compresi |
| Calende, none e idi | `III kalendas maii 1290` (29 aprile), `idibus martii 1290`, `pridie kal. martii 1292` |
| Forme notarili | `die V mensis februarii 1290`, `MCCLXXXX die V februarii`, mese entrante e uscente |
| Anno doppio | `5 febbraio 1290/91`, `1340 [1341]` |
| Con lo stile | `5 febbraio 1290 s.f.`, `5 febbraio 1290 more veneto` |
| Solo anno | `1340` |
| Mese e anno | `maggio 1340` |
| Approssimazione | `c. 1340`, `ca. 1340`, `circa 1340`, `verso il 1340`, `intorno al 1340` |
| Termine ante quem | `ante 1350`, `prima del 1350` |
| Termine post quem | `post 1330`, `dopo il 1330` |
| Intervallo | `1340-1345`, `1340-45`, `tra il 1340 e il 1345` |
| Secolo | `sec. XIV`, `sec. XIV in.`, `sec. XIV ex.`, `sec. XIV med.`, prima e seconda metà |
| Senza data | `s.d.` |

Sotto il campo, mentre scrivi, l'app dichiara **come ha letto** quello che hai scritto, così
verifichi subito se l'ordinamento collocherà la scheda dove ti aspetti.

![Il campo Data Cronica con il riscontro dell'interpretazione sotto](/img/form-scheda.png){.light-only}
![Il campo Data Cronica con il riscontro dell'interpretazione sotto](/img/form-scheda-scuro.png){.dark-only}

## Lo stile di datazione

A Firenze l'anno cominciava il 25 marzo: il `5 febbraio 1290` di un notaio fiorentino è, per noi, il
5 febbraio 1291. Sotto il campo data la tendina **Stile** dice come va letto l'anno:

| Stile | L'anno comincia |
| --- | --- |
| Moderno | il 1 gennaio |
| Fiorentino | il 25 marzo, dopo il nostro |
| Pisano | il 25 marzo dell'anno prima |
| Veneto | il 1 marzo |
| Della Natività | il 25 dicembre dell'anno prima |
| Bizantino | il 1 settembre dell'anno prima |

Lo stile cambia solo la posizione nell'ordine cronologico e nei filtri: **il testo della data resta
come l'hai scritto**, e il riscontro sotto il campo mostra la data in stile moderno.

**Per un'intera cartella.** Tasto destro sulla cartella → **Stile di datazione…**: vale per tutte le
sue schede e per le sottocartelle, e prima di confermare vedi quante schede cambiano data. Una
singola scheda può sempre scegliere uno stile diverso.

**Il suggerimento.** Se il luogo del documento è una città italiana elencata nella *Cronologia* di
A. Cappelli (Hoepli, 1930), ArchiView propone lo stile in uso in quel periodo, con la pagina della
fonte. Scegli tu fra **Usa lo stile…** e **Lascia la data com'è**: nella stessa città gli usi
convivevano, e l'app non decide mai da sola. Senza uno stile indicato le date si leggono come sono
scritte. Lo stile francese, che comincia a Pasqua, non è previsto.

## L'indizione

Se nella data c'è l'indizione (`4 luglio 1464, indizione XI`), l'app la confronta con l'anno e dice
con quale uso torna: romano, greco, senese, bedano o genovese. Se non torna con nessuno, consiglia di
controllare l'anno o la lettura. È solo un avviso: non impedisce di salvare.

## Quello che non viene riconosciuto

Non viene indovinato. Una datazione che l'app non capisce resta un testo qualsiasi: non entra
negli ordinamenti cronologici (finisce **in coda**, in entrambe le direzioni) e non risponde ai
filtri per periodo. È il caso, per esempio, degli anni scritti in parole (`millesimo
ducentesimo…`).

Il motivo: un intervallo inventato entrerebbe negli ordinamenti come se fosse un dato certo.
Se una datazione ti serve ordinabile e l'app non la riconosce, riformulala in una delle forme
qui sopra.

## Ordinare cronologicamente

Nell'elenco puoi ordinare per il campo data: le schede si dispongono in ordine cronologico
vero, non alfabetico. Senza questa interpretazione «12 maggio 1340» verrebbe prima di «3 aprile
1290», perché 1 viene prima di 3.

Le datazioni con il solo termine *ante* si ordinano sulla loro **fine**, non avendo un inizio:
altrimenti finirebbero in testa all'archivio insieme ai documenti più antichi.

## Filtrare per periodo

Nei filtri avanzati puoi chiedere un intervallo di anni o un secolo.

Il criterio è la **sovrapposizione**, non il contenimento: cercando il Trecento, una scheda
datata `1290-1310` **compare**. Escluderla nasconderebbe proprio i documenti a cavallo, che sono
quelli che di solito si stanno cercando.

::: tip Due filtri diversi, da non confondere
**Periodo del documento** = quando il documento è stato scritto.
**Data di modifica** = quando tu hai toccato la scheda l'ultima volta.
Sono due filtri distinti, con icone e intestazioni diverse.
:::

## Dettagli

- `circa` **non allarga** l'intervallo di cinque anni: è un'incertezza dichiarata, non una
  quantità che nessuno ha scritto.
- L'interpretazione **non viene salvata** nella scheda: nel database resta il testo che hai
  scritto. Se il riconoscimento migliorerà in una versione futura, le tue schede ne
  beneficeranno senza che tu debba correggerle.
- Un tipo di documento che non ha nessun campo di tipo data non compare mai nei risultati di un
  filtro per periodo: mostrarlo equivarrebbe a dire che quella scheda è del Trecento senza
  saperlo.
