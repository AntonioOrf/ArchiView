import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { BackHandler } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Scanner } from './schermate/Scanner';
import type { Modo, PaginaScattata } from './scanner/lavora';
import { avvisaNonSalvate, cancellaScattate } from './scanner/cancella';
import { avviso, notizia } from './ui/Avviso';
import * as Clipboard from 'expo-clipboard';
import { BarraStato } from './ui/BarraStato';
import { FileText, ScanLine } from 'lucide-react-native';
import { File } from 'expo-file-system';
import { aggiungiPagine, correggiTesto, dividiDocumento, dividiPaginaDoc, eliminaDocumento, elencaDocumenti, etichettaPaginaDoc, impostaFiltro, notaPaginaDoc, leggiCartelle, nuovoDocumento, paroleOcr, riconosci, rimuoviPagina, salvaCartelle, salvaDocumento, sostituisciPagina, unisciDocumenti, uriFile, uriPagina, uriUscita } from './documenti';
import { nomeAutomatico, nomeSeguito, ocrAggiornato, spostata, type Documento as Doc } from './elencoDocumenti';
import { testoDiPiuPagine } from './testo';
import { TestoPagina } from './schermate/TestoPagina';
import { prontoAScansionare } from './consenso';
import { annullato, cartellaSalvata, condividi, daDocumento, salva, scegliCartella } from './esporta';
import { Condividi } from './schermate/Condividi';
import { t } from './lingua';
import { raddrizzata, ruotata } from './immagini';
import { Documenti } from './schermate/Documenti';
import { Documento } from './schermate/Documento';
import { Dividi } from './Dividi';
import { paginaDaMandare, type PaginaDaMandare } from './mandaDocumento';
import { Fotocamera } from './schermate/Fotocamera';
import { Ritaglia } from './schermate/Ritaglia';
import { ScegliCartella } from './schermate/ScegliCartella';
import { ScegliDocumento } from './schermate/ScegliDocumento';
import { Visore } from './schermate/Visore';
import { BarraFondo } from './ui/BarraFondo';
import { Schermo } from './ui/Schermo';

type VoceBarra = ComponentProps<typeof BarraFondo>['sinistra'];

type Props = {
  invio: VoceBarra; impostazioni: VoceBarra; onCambiaArchivio: () => void; archivio?: { nome: string; onManda: (titolo: string, pagine: PaginaDaMandare[]) => Promise<void> };
  modo: Modo | undefined; onModo: (m: Modo | undefined) => void;
};

type Scansione = { tipo: 'nuovo' } | { tipo: 'aggiungi'; d: Doc } | { tipo: 'rifai'; d: Doc; file: string; n: number };

export function SezioneDocumenti({ invio, impostazioni, onCambiaArchivio, archivio, modo, onModo }: Props) {
  const [scansione, setScansione] = useState<Scansione | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [cartelle, setCartelle] = useState<string[]>([]);
  const [cartella, setCartella] = useState<string | null>(null);
  const [aperto, setAperto] = useState<string | null>(null);
  const [visore, setVisore] = useState<number | null>(null);
  const [ritaglio, setRitaglio] = useState<string | null>(null);
  const [spostando, setSpostando] = useState(false);
  const [unendo, setUnendo] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [foglio, setFoglio] = useState(false);
  const [testo, setTesto] = useState<number | null>(null);
  const [dividendo, setDividendo] = useState<string | null>(null);
  const [libera, setLibera] = useState<{ d?: Doc } | null>(null);

  const ricarica = useCallback(() => {
    try {
      setDocs(elencaDocumenti());
      setCartelle(leggiCartelle());
    } catch (e: any) {
      avviso(t('Errore'), t('Lettura dei documenti: {motivo}', { motivo: e?.message || String(e) }));
    }
  }, []);
  useEffect(ricarica, [ricarica]);

  useEffect(() => {
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      if (libera) return false;
      if (dividendo) { setDividendo(null); return true; }
      if (ritaglio) { setRitaglio(null); return true; }
      if (visore !== null) { setVisore(null); return true; }
      if (spostando) { setSpostando(false); return true; }
      if (unendo) { setUnendo(false); return true; }
      if (aperto) { setAperto(null); return true; }
      if (cartella !== null) { setCartella(null); return true; }
      return false;
    });
    return () => s.remove();
  }, [libera, dividendo, ritaglio, visore, spostando, unendo, aperto, cartella]);

  const doc = docs.find(d => d.id === aperto);
  const aggiorna = (d: Doc) => setDocs(ds => (ds.some(x => x.id === d.id) ? ds.map(x => (x.id === d.id ? d : x)) : [...ds, d]));

  async function esegui(etichetta: string, fn: () => Promise<void> | void) {
    setOccupato(true);
    try {
      await fn();
    } catch (e: any) {
      if (annullato(e)) return;
      console.error('[documenti]', etichetta, e);
      avviso(t('Errore'), `${etichetta}: ${e?.message || String(e)}`);
      ricarica();
    } finally {
      setOccupato(false);
    }
  }

  const riconosciTutte = async (d: Doc) => {
    for (const p of d.pagine) { d = await riconosci(d, p.file); aggiorna(d); }
    return d;
  };

  const copia = async (s: string) => {
    await Clipboard.setStringAsync(s);
    notizia(t('Testo copiato'));
  };

  const apriScanner = (s: Scansione) => esegui(t('Scansione'), async () => {
    if (await prontoAScansionare()) setScansione(s);
  });

  const filtra = async (d: Doc | null | undefined, da: number, pagine: PaginaScattata[]) => {
    for (const [i, p] of pagine.entries()) if (d && p.filtro && d.pagine[da + i]) d = await impostaFiltro(d, d.pagine[da + i].file, p.filtro);
    return d ?? undefined;
  };

  const fineScansione = (s: Scansione, pagine: PaginaScattata[]) => {
    setScansione(null);
    if (!pagine.length) return;
    esegui(t('Scansione'), async () => {
      try {
        // ponytail: il filtro si ricalcola qui anche se la pagina è già filtrata (doppio calcolo), per tenerlo reversibile dal visore.
        const colori = pagine.map(p => p.pagina);
        if (s.tipo === 'nuovo') {
          const d = await filtra(await nuovoDocumento(nomeAutomatico(new Date()), cartella || '', colori, true), 0, pagine);
          if (d) { aggiorna(d); setAperto(d.id); }
        } else if (s.tipo === 'aggiungi') {
          aggiorna((await filtra(await aggiungiPagine(s.d, colori, true), s.d.pagine.length, pagine))!);
        } else {
          const i = s.d.pagine.findIndex(p => p.file === s.file);
          aggiorna((await filtra(await sostituisciPagina(s.d, s.file, colori[0]), i, pagine.slice(0, 1)))!);
        }
        cancellaScattate(pagine);
      } catch (e) {
        const rimaste = pagine.filter(p => new File(p.pagina).exists);
        cancellaScattate(pagine.filter(p => !rimaste.includes(p)));
        if (!rimaste.length) throw e;
        ricarica();
        avvisaNonSalvate(rimaste.length, e, () => {
          const dove = s.tipo === 'nuovo' ? s : { ...s, d: elencaDocumenti().find(x => x.id === s.d.id) ?? s.d };
          fineScansione(dove, rimaste);
        }, () => cancellaScattate(rimaste));
      }
    });
  };

  const nuovo = () => apriScanner({ tipo: 'nuovo' });

  const apriLibera = (d?: Doc) => esegui(t('Foto libera'), async () => {
    if (await prontoAScansionare()) setLibera({ d });
  });

  const fineLibera = (l: { d?: Doc }, uris: string[]) => {
    setLibera(null);
    if (!uris.length) return;
    esegui(t('Foto libera'), async () => {
      try {
        if (l.d) aggiorna(await aggiungiPagine(l.d, uris, true));
        else {
          const d = await nuovoDocumento(nomeAutomatico(new Date()), cartella || '', uris, true);
          if (d) { aggiorna(d); setAperto(d.id); }
        }
      } catch (e) {
        const rimaste = uris.filter(u => new File(u).exists);
        if (!rimaste.length) throw e;
        ricarica();
        avvisaNonSalvate(rimaste.length, e,
          () => fineLibera(l.d ? { d: elencaDocumenti().find(x => x.id === l.d!.id) ?? l.d } : l, rimaste),
          () => eliminaFoto(rimaste));
      }
    });
  };

  const eliminaFoto = (uris: string[]) => {
    for (const u of uris) { try { const f = new File(u); if (f.exists) f.delete(); } catch (e) { console.warn('[documenti] foto temporanea non eliminata', u, e); } }
  };

  const altrePagine = (d: Doc) => apriScanner({ tipo: 'aggiungi', d });

  const elimina = (d: Doc) => avviso(t('Eliminare il documento?'), t('«{nome}» e le sue pagine spariscono dal telefono.', { nome: d.nome }), [
    { text: t('Annulla'), style: 'cancel' },
    { text: t('Elimina'), style: 'destructive', onPress: () => esegui(t('Eliminazione'), () => { eliminaDocumento(d); setAperto(null); setDocs(ds => ds.filter(x => x.id !== d.id)); }) }
  ]);

  const eliminaPagina = (d: Doc, file: string) => {
    const ultima = d.pagine.length === 1;
    avviso(ultima ? t('Eliminare il documento?') : t('Eliminare la pagina?'), ultima ? t('È l\'ultima pagina: si elimina tutto il documento.') : t('La perdi.'), [
      { text: t('Annulla'), style: 'cancel' },
      {
        text: t('Elimina'), style: 'destructive', onPress: () => esegui(t('Eliminazione'), () => {
          if (ultima) { eliminaDocumento(d); setVisore(null); setAperto(null); setDocs(ds => ds.filter(x => x.id !== d.id)); return; }
          aggiorna(rimuoviPagina(d, file));
        })
      }
    ]);
  };

  if (scansione) {
    return (
      <Schermo>
        <Scanner
          titolo={scansione.tipo === 'nuovo' ? cartella || t('Documenti') : scansione.d.nome}
          singola={scansione.tipo === 'rifai' ? { pagina: scansione.n, vecchia: uriPagina(scansione.d, scansione.d.pagine.find(p => p.file === scansione.file) ?? scansione.d.pagine[scansione.n - 1]) } : undefined}
          modo={modo}
          onModo={onModo}
          onFine={pagine => fineScansione(scansione, pagine)}
          onChiudi={() => setScansione(null)}
        />
        <StatusBar style="light" />
      </Schermo>
    );
  }

  if (libera) {
    return (
      <Schermo>
        <Fotocamera titolo={libera.d ? libera.d.nome : cartella || t('Documenti')} onFine={uris => fineLibera(libera, uris)} />
        <StatusBar style="light" />
      </Schermo>
    );
  }

  if (doc && dividendo) {
    const pg = doc.pagine.find(p => p.file === dividendo);
    if (pg) {
      return (
        <Schermo>
          <Dividi uri={uriFile(doc, pg)} onAnnulla={() => setDividendo(null)}
            onDividi={async frazione => { await esegui(t('Dividi'), async () => { aggiorna(await dividiPaginaDoc(doc, pg.file, frazione)); }); setDividendo(null); }} />
          <BarraStato />
        </Schermo>
      );
    }
  }

  if (doc && ritaglio) {
    const pg = doc.pagine.find(p => p.file === ritaglio);
    if (pg) {
      return (
        <Schermo>
          <Ritaglia titolo={t('Ritaglia la pagina')} uri={uriPagina(doc, pg)} onAnnulla={() => setRitaglio(null)}
            onRitaglia={q => esegui(t('Ritaglio'), async () => { aggiorna(await sostituisciPagina(doc, pg.file, (await raddrizzata(uriFile(doc, pg), q)).uri)); setRitaglio(null); })} />
          <BarraStato />
        </Schermo>
      );
    }
  }

  if (doc && visore !== null && doc.pagine.length) {
    const file = (i: number) => doc.pagine[i].file;
    return (
      <Schermo>
        <Visore
          titolo={doc.nome}
          pagine={doc.pagine.map(p => ({ chiave: p.file + p.v, uri: uriPagina(doc, p), filtro: p.filtro, etichetta: p.etichetta, nota: p.nota, doppia: !!p.doppia }))}
          onEtichetta={(i, s) => aggiorna(etichettaPaginaDoc(doc, file(i), s))}
          onNota={(i, s) => aggiorna(notaPaginaDoc(doc, file(i), s))}
          onDividi={i => setDividendo(file(i))}
          filtri={{
            onScegli: (i, f) => esegui(t('Filtro'), async () => aggiorna(await impostaFiltro(doc, file(i), f))),
            onTutte: f => esegui(t('Filtro'), async () => {
              let d = doc;
              for (const p of doc.pagine) { d = await impostaFiltro(d, p.file, f); aggiorna(d); }
            })
          }}
          parole={i => paroleOcr(doc, doc.pagine[i])}
          onCopia={s => esegui(t('Copia'), async () => { await copia(s); })}
          onRiconosci={i => esegui(t('Riconoscimento del testo'), async () => {
            const d = await riconosci(doc, file(i));
            aggiorna(d);
            if (!paroleOcr(d, d.pagine[i])?.length) notizia(t('Nessun testo riconosciuto in questa pagina.'));
          })}
          indice={visore}
          onIndice={setVisore}
          occupato={occupato}
          onChiudi={() => setVisore(null)}
          onRuota={i => esegui(t('Rotazione'), async () => aggiorna(await sostituisciPagina(doc, file(i), (await ruotata(uriFile(doc, doc.pagine[i]))).uri)))}
          onRitaglia={i => setRitaglio(file(i))}
          onRifai={i => apriScanner({ tipo: 'rifai', d: doc, file: file(i), n: i + 1 })}
          onElimina={i => eliminaPagina(doc, file(i))}
          onSepara={i => {
            const nome = nomeSeguito(doc.nome);
            avviso(t('Separare il documento?'), t('Le pagine da {da} a {a} diventano «{nome}», nella stessa cartella.', { da: i + 1, a: doc.pagine.length, nome }), [
              { text: t('Annulla'), style: 'cancel' },
              {
                text: t('Separa'), onPress: () => esegui(t('Separazione'), async () => {
                  const { prima, seconda } = await dividiDocumento(doc, i, nome);
                  aggiorna(prima);
                  aggiorna(seconda);
                  setVisore(null);
                  notizia(t('Creato «{nome}»', { nome: seconda.nome }));
                })
              }
            ]);
          }}
          onTesto={i => {
            setTesto(i);
            esegui(t('Riconoscimento del testo'), async () => {
              try { aggiorna(await riconosci(doc, file(i))); } catch (e) { setTesto(null); throw e; }
            });
          }}
        />
        {testo !== null && doc.pagine[testo] && (() => {
          const pg = doc.pagine[testo];
          return (
            <TestoPagina
              visibile
              titolo={t('Testo della pagina {n}', { n: testo + 1 })}
              testo={pg.ocr && (ocrAggiornato(pg) || pg.ocr.corretto) ? pg.ocr.testo : null}
              pagine={doc.pagine.length}
              occupato={occupato}
              onCorreggi={s => esegui(t('Correzione'), () => { aggiorna(correggiTesto(doc, pg.file, s)); })}
              onCopia={s => esegui(t('Copia'), async () => { await copia(s); })}
              onCopiaTutte={() => esegui(t('Copia'), async () => { await copia(testoDiPiuPagine((await riconosciTutte(doc)).pagine.map(p => p.ocr?.testo))); })}
              onChiudi={() => setTesto(null)}
            />
          );
        })()}
        <BarraStato />
      </Schermo>
    );
  }

  if (doc && unendo) {
    return (
      <Schermo>
        <ScegliDocumento titolo={doc.nome} documenti={docs.filter(d => d.id !== doc.id)} onIndietro={() => setUnendo(false)}
          onScegli={altro => avviso(t('Unire i documenti?'), altro.pagine.length === 1
            ? t('La pagina di «{altro}» va in fondo a «{doc}». «{altro}» sparisce.', { altro: altro.nome, doc: doc.nome })
            : t('Le {n} pagine di «{altro}» vanno in fondo a «{doc}». «{altro}» sparisce.', { n: altro.pagine.length, altro: altro.nome, doc: doc.nome }), [
            { text: t('Annulla'), style: 'cancel' },
            {
              text: t('Unisci'), onPress: () => esegui(t('Unione'), async () => {
                const unito = await unisciDocumenti(doc, altro);
                setDocs(ds => ds.filter(x => x.id !== altro.id).map(x => (x.id === unito.id ? unito : x)));
                setUnendo(false);
              })
            }
          ])} />
        <BarraStato />
      </Schermo>
    );
  }

  if (doc && spostando) {
    return (
      <Schermo>
        <ScegliCartella titolo={t('Sposta «{nome}»', { nome: doc.nome })} sotto={t('Documenti')} cartelle={[...cartelle, ...docs.map(d => d.cartella || '')]} attuale={doc.cartella || ''}
          piede={t('Le cartelle nuove si creano dall\'elenco dei Documenti.')}
          onIndietro={() => setSpostando(false)}
          onScegli={v => esegui(t('Spostamento'), () => {
            const { cartella: _vecchia, ...resto } = doc;
            aggiorna(salvaDocumento(v ? { ...resto, cartella: v } : resto));
            setSpostando(false);
          })} />
        <BarraStato />
      </Schermo>
    );
  }

  if (doc) {
    return (
      <Schermo conBarra>
        <Documento doc={doc} onIndietro={() => setAperto(null)} onApri={setVisore} onSposta={() => setSpostando(true)} onElimina={() => elimina(doc)}
          onCondividi={() => setFoglio(true)}
          onUnisci={() => setUnendo(true)}
          onFotoLibera={() => apriLibera(doc)}
          archivio={archivio?.nome}
          onArchivio={archivio ? () => avviso(t('Mandare all\'archivio «{nome}»?', { nome: archivio.nome }),
            doc.pagine.length === 1
              ? t('La pagina va in «Da smistare» e parte col prossimo invio, con filtro e testo. Il documento resta qui.')
              : t('Le {n} pagine vanno in «Da smistare» e partono col prossimo invio, con filtro e testo. Il documento resta qui.', { n: doc.pagine.length }), [
              { text: t('Annulla'), style: 'cancel' },
              { text: t('Manda'), onPress: () => esegui(t('Invio all\'archivio'), async () => { await archivio.onManda(doc.nome, doc.pagine.map(p => paginaDaMandare(p, uriUscita(doc, p), uriFile(doc, p), paroleOcr(doc, p)))); notizia(t('Pagine in «Sul telefono»')); }) }
            ]) : undefined}
          onEliminaPagine={file => {
            const tutte = file.length >= doc.pagine.length;
            avviso(tutte ? t('Eliminare il documento?') : file.length === 1 ? t('Eliminare la pagina?') : t('Eliminare {n} pagine?', { n: file.length }),
              tutte ? t('Sono tutte le pagine: si elimina tutto il documento.') : file.length === 1 ? t('La perdi.') : t('Le perdi.'), [
                { text: t('Annulla'), style: 'cancel' },
                {
                  text: t('Elimina'), style: 'destructive', onPress: () => esegui(t('Eliminazione'), () => {
                    if (tutte) { eliminaDocumento(doc); setAperto(null); setDocs(ds => ds.filter(x => x.id !== doc.id)); return; }
                    aggiorna(file.reduce((d, f) => rimuoviPagina(d, f), doc));
                  })
                }
              ]);
          }}
          onRinomina={nome => esegui(t('Rinomina'), () => { aggiorna(salvaDocumento({ ...doc, nome })); })}
          onRiordina={(da, a, insieme) => {
            const pagine = spostata(doc.pagine, da, a, insieme);
            if (pagine !== doc.pagine) esegui(t('Riordino'), () => { aggiorna(salvaDocumento({ ...doc, pagine })); });
          }} />
        <Condividi
          visibile={foglio}
          pagine={doc.pagine.length}
          cartellaScelta={!!cartellaSalvata()}
          occupato={occupato}
          onChiudi={() => setFoglio(false)}
          onCondividi={(f, r) => esegui(t('Condivisione'), async () => { await condividi(daDocumento(r ? await riconosciTutte(doc) : doc), f, r); setFoglio(false); })}
          onSalva={(f, ricercabile) => esegui(t('Salvataggio'), async () => {
            const r = await salva(daDocumento(ricercabile ? await riconosciTutte(doc) : doc), f, ricercabile);
            setFoglio(false);
            avviso(t('Salvato'), r.file.length === 1
              ? t('«{file}» in «{cartella}».', { file: r.file[0], cartella: r.cartella })
              : t('{n} immagini in «{cartella}».', { n: r.file.length, cartella: r.cartella }));
          })}
          onCambiaCartella={() => esegui(t('Cartella'), async () => { await scegliCartella(); })}
        />
        <BarraFondo
          sinistra={{ etichetta: t('Documenti'), icona: FileText, onPress: () => setAperto(null) }}
          centro={{ etichetta: t('Aggiungi pagine a {nome}', { nome: doc.nome }), icona: ScanLine, onPress: () => altrePagine(doc), disabilitata: occupato }}
          destra={impostazioni}
        />
        <BarraStato />
      </Schermo>
    );
  }

  return (
    <Schermo conBarra>
      <Documenti
        onFotoLibera={() => apriLibera()}
        docs={docs}
        cartelle={cartelle}
        cartella={cartella}
        onApriCartella={setCartella}
        onIndietro={() => setCartella(null)}
        onApri={d => setAperto(d.id)}
        onNuovaCartella={nome => esegui(t('Cartella'), () => { const tutte = [...cartelle, nome]; salvaCartelle(tutte); setCartelle(tutte); })}
        onEliminaCartella={nome => esegui(t('Cartella'), () => { const tutte = cartelle.filter(x => x !== nome); salvaCartelle(tutte); setCartelle(tutte); setCartella(null); })}
        onCambiaArchivio={onCambiaArchivio}
      />
      <BarraFondo
        sinistra={invio}
        centro={{ etichetta: cartella ? t('Scansiona un documento in {cartella}', { cartella }) : t('Scansiona un documento'), icona: ScanLine, onPress: nuovo, disabilitata: occupato }}
        destra={impostazioni}
      />
      <BarraStato />
    </Schermo>
  );
}
