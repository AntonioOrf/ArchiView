# Ricevere sul computer

## L'avviso all'apertura

Quando apri un archivio e su Drive ci sono pagine scansionate, ArchiView mostra un solo
riepilogo: quante pagine sono per questo archivio, a quali schede vanno, quante sono da
smistare, e cosa c'è per gli altri archivi.

![L'avviso all'apertura: pagine per questo archivio, pagine da smistare e pagine per altri archivi](/img/scanner-avviso.png){.light-only}
![L'avviso all'apertura: pagine per questo archivio, pagine da smistare e pagine per altri archivi](/img/scanner-avviso-scuro.png){.dark-only}

**Importa ora** apre il pannello e scarica. **Più tardi** chiude l'avviso, che torna solo
quando arriva qualcosa di nuovo. Con **Non chiedere** le pagine di quell'archivio si importano
sempre senza domande.

L'avviso compare solo se su quel computer hai già fatto l'accesso a Google per la
sincronizzazione: il controllo non apre mai una finestra di login.

## Il pannello

Il pannello si apre dall'icona del telefono in fondo alla barra laterale, e all'apertura
controlla Drive da solo. Sta di lato: l'elenco delle schede resta utilizzabile mentre è aperto.
Il pulsante **Dal telefono** mostra anche quante pagine aspettano di essere smistate
(«Dal telefono · 3 da smistare»).

![Il pannello «Dal telefono»: le pagine appena importate, un gruppo da smistare e gli archivi nuovi creati sul telefono](/img/dal-telefono.png){.light-only}
![Il pannello «Dal telefono»: le pagine appena importate, un gruppo da smistare e gli archivi nuovi creati sul telefono](/img/dal-telefono-scuro.png){.dark-only}

**Sul PC · oggi** elenca le schede che hanno appena ricevuto pagine, con **Apri**. Le pagine
con una scheda scelta sul telefono non chiedono niente: entrano da sole. Nella barra laterale
la scheda mostra **+N** accanto al nome fino alla chiusura dell'app.

**Da smistare** raccoglie le scansioni senza scheda, con titolo, nota e miniature. Per ciascun
gruppo:

- cerca la scheda nel campo e premi **Aggiungi**;
- oppure **Nuova scheda**: segnatura e note vengono dal titolo e dalla nota scritti sul
  telefono, e la scheda si apre da completare;
- oppure **Scarta**, dopo una conferma. Le foto scartate non si recuperano.

**Per altri archivi** mostra le pagine destinate ad archivi diversi da quello aperto. Restano su
Drive finché non apri quell'archivio (**Apri archivio**), oppure, se è nuovo, finché non lo crei
(**Crea archivio…**). Le pagine arrivate via [Wi-Fi](#wi-fi-diretto-senza-drive) restano invece
sul computer, e vanno nell'archivio giusto con un clic.

**Non ricevuti** elenca le scansioni che ArchiView non è riuscito a importare, con il motivo: una
pagina danneggiata o mancante, una cartella rinominata su Drive, una versione troppo vecchia di
ArchiView. Restano su Drive: **Controlla di nuovo** le ritenta, **Scarta** le mette nel cestino di
Drive, che le elimina dopo 30 giorni. Prima di scartarle verifica di avere ancora le pagine.

Se ArchiScanner ha letto il testo di una pagina, quel testo diventa la **trascrizione** della
carta. Una trascrizione che hai già scritto a mano non viene toccata.

Le note scritte sul telefono per le singole pagine si aggiungono al campo **Note** della scheda,
una riga per pagina con l'etichetta della carta (`1v: rifilata`), anche quando le pagine si
uniscono in un PDF. La nota del lotto si aggiunge anche a una scheda che esiste già, anche se in
quel momento è aperta nel modulo o in una finestra staccata: salvando la scheda la nota resta.

ArchiView rimuove le pagine da Drive solo dopo averle scaricate e controllate. Le scansioni
ancora in caricamento dal telefono non si toccano: arrivano alla ricezione successiva. Se un
invio interrotto dalla rete ha lasciato su Drive una copia doppia dello stesso lotto, il lotto
arriva una volta sola e le copie finiscono nel cestino di Drive.

## Le opzioni

In **Impostazioni → Documenti → Scansioni dal telefono**:

- **Unisci le pagine di ogni scansione in un solo PDF**: invece di un'immagine per pagina, la
  scheda riceve un PDF;
- **All'apertura dell'archivio importa senza chiedere**: la stessa scelta di «Non chiedere».

## Wi-Fi diretto, senza Drive

Se non vuoi usare un account Google, o in archivio non c'è rete, il telefono può mandare le
pagine direttamente al computer, purché siano sulla stessa rete Wi-Fi.

1. Sul computer, nel pannello «Dal telefono», premi **Ricevi via Wi-Fi, senza Drive…**: compare
   un codice QR con i passi da seguire.
2. Sul telefono, in ArchiScanner, tocca **Invio** e scegli **Wi-Fi al PC**: si apre la
   fotocamera. Inquadra il codice.
3. Tocca **Invia N pagine**: le pagine in attesa passano al computer.

Telefono e computer devono essere sulla stessa rete Wi-Fi, non sui dati mobili. Il telefono si
abbina **una volta sola**: la ricezione resta accesa anche a pannello chiuso e si riattiva da sola
con ArchiView, finché non premi **Ferma il Wi-Fi**. Se il telefono non trova più il computer, tocca
**Inquadra di nuovo il QR**. La prima volta Windows chiede il permesso del firewall, che va
concesso.

Se sul computer è aperto un archivio diverso da quello scelto sul telefono, l'app te lo dice. Le
pagine non vanno perse: restano sul computer in **Per altri archivi**, e **Apri archivio** o
**Crea archivio…** le mette al loro posto.

## Se qualcosa non torna

**L'archivio non compare sul telefono.** Apri sul computer il pannello «Dal telefono»: la
ricezione pubblica anche l'elenco degli archivi e delle schede, con il segno delle schede che
hanno il tag `da vedere` o `da consultare` (i tag non escono dal computer). Gli archivi condivisi via Hub
non compaiono comunque.

**Una scheda creata sul computer non si vede sul telefono.** L'elenco del telefono si aggiorna
quando il computer riceve da Drive. Apri il pannello, poi sul telefono riapri l'archivio.

**Le pagine non partono.** Le pagine partono solo quando tocchi **Invia N pagine** nella
schermata **Invio**. Per l'invio con Drive controlla anche di aver fatto l'accesso a Google.

**Un archivio creato sul computer non compare nella tendina.** Apri la tendina degli archivi:
l'elenco si aggiorna da solo, e il pulsante accanto al titolo lo ricarica.

**Il computer non trova le pagine.** Devi aprire sul computer l'archivio scelto sul telefono:
le pagine per gli altri archivi restano su Drive e compaiono in «Per altri archivi».
