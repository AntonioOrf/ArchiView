import * as fsp from 'fs/promises';
import * as path from 'path';
import { hashFile } from '../chunkingLogic';
import { scriviAtomico } from '../scritturaAtomica';
import { testoPianoInHtml } from '../ocr/ocrText';
const ScannerLotto = require('../../shared/scannerLotto');

export type CartelleScanner = { arrivo: string; assegnati: string };

function cartellaLotto(c: CartelleScanner, id: unknown): string {
  if (!ScannerLotto.idValido(id)) throw new Error('id_non_valido');
  return path.join(c.arrivo, id as string);
}

async function leggiLotto(c: CartelleScanner, id: unknown): Promise<any> {
  const testo = await fsp.readFile(path.join(cartellaLotto(c, id), ScannerLotto.NOME_MANIFEST), 'utf8');
  const esito = ScannerLotto.valida(JSON.parse(testo));
  if (!esito.ok) throw new Error('manifest_non_valido');
  if (esito.lotto.id !== id) throw new Error('id_diverso');
  return esito.lotto;
}

async function assegnato(c: CartelleScanner, id: string): Promise<boolean> {
  if (!c.assegnati) return false;
  try {
    await fsp.access(path.join(c.assegnati, id));
    return true;
  } catch {
    return false;
  }
}

async function cancellaAssegnato(c: CartelleScanner, id: string): Promise<void> {
  try {
    await fsp.rm(cartellaLotto(c, id), { recursive: true, force: true });
  } catch (e: any) {
    console.warn('[scanner] lotto assegnato non ancora cancellato, riprovo al prossimo elenco:', id, e && e.message);
  }
}

async function elencaArrivo(c: CartelleScanner): Promise<any[]> {
  let nomi: string[];
  try {
    nomi = await fsp.readdir(c.arrivo);
  } catch (e: any) {
    if (e && e.code === 'ENOENT') return [];
    throw e;
  }
  const out: any[] = [];
  for (const id of nomi.filter((n: string) => ScannerLotto.idValido(n)).sort()) {
    if (await assegnato(c, id)) {
      await cancellaAssegnato(c, id);
      continue;
    }
    try {
      out.push(await leggiLotto(c, id));
    } catch (e: any) {
      console.warn('[scanner] lotto in arrivo illeggibile:', id, e && e.message);
    }
  }
  return out;
}

function percorsoPagina(c: CartelleScanner, id: unknown, file: unknown): string {
  if (!ScannerLotto.nomeFileValido(file)) throw new Error('file_non_valido');
  return path.join(cartellaLotto(c, id), file as string);
}

function prefissoScheda(schedaId: unknown): string {
  const pulito = typeof schedaId === 'string' || typeof schedaId === 'number'
    ? String(schedaId).replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 64)
    : '';
  if (!pulito) throw new Error('scheda_non_valida');
  return pulito;
}

type VoceAllegato = { nome: string; tipo: 'immagine' | 'pdf'; originalName: string; hash: string; trascrizione?: string; nota?: string };

function voceImmagine(nome: string, pg: { file: string; sha256: string; etichetta?: string; nota?: string }): VoceAllegato {
  const v: VoceAllegato = { nome, tipo: 'immagine', originalName: pg.etichetta || pg.file, hash: pg.sha256 };
  if (pg.nota) v.nota = pg.nota;
  return v;
}

function conTesto(v: VoceAllegato, html: string): VoceAllegato {
  return html ? { ...v, trascrizione: html } : v;
}

function trascrizionePdf(lotto: any): string {
  const pagine = lotto.pagine.map((pg: any, k: number) => ({ k, html: testoPianoInHtml(pg.testo) })).filter((x: any) => x.html);
  if (pagine.length === 1 && pagine[0].k === 0) return pagine[0].html;
  return pagine.map((x: any) => '<p class="ocr-pagina"><strong>[p. ' + (x.k + 1) + ']</strong></p>\n' + x.html).join('\n');
}

async function hashEsistente(p: string): Promise<string | null> {
  try {
    return await hashFile(p);
  } catch (e: any) {
    if (e && e.code === 'ENOENT') return null;
    throw e;
  }
}

async function pdfIntegro(p: string, pagine: number): Promise<boolean> {
  let byte: Buffer;
  try {
    byte = await fsp.readFile(p);
  } catch (e: any) {
    if (e && e.code === 'ENOENT') return false;
    throw e;
  }
  const { PDFDocument } = require('pdf-lib');
  try {
    return (await PDFDocument.load(byte, { throwOnInvalidObject: true })).getPageCount() === pagine;
  } catch {
    return false;
  }
}

async function copiaInAllegati(c: CartelleScanner, id: unknown, schedaId: unknown, cartellaAllegati: string): Promise<VoceAllegato[]> {
  const lotto = await leggiLotto(c, id);
  const prefisso = prefissoScheda(schedaId) + '_' + lotto.id + '_';
  const copiati: string[] = [];
  try {
    const voci: VoceAllegato[] = [];
    for (const pg of lotto.pagine) {
      const nome = prefisso + pg.file;
      const dest = path.join(cartellaAllegati, nome);
      const voce = conTesto(voceImmagine(nome, pg), testoPianoInHtml(pg.testo));
      const presente = await hashEsistente(dest);
      if (presente === pg.sha256) {
        voci.push(voce);
        continue;
      }
      if (presente !== null) throw Object.assign(new Error('file_esistente'), { code: 'EEXIST' });
      await scriviAtomico(dest, await fsp.readFile(path.join(cartellaLotto(c, id), pg.file)));
      copiati.push(dest);
      voci.push(voce);
    }
    return voci;
  } catch (e) {
    await Promise.all(copiati.map(p => fsp.rm(p, { force: true }).catch(() => {})));
    throw e;
  }
}

async function unisciInPdf(c: CartelleScanner, id: unknown, schedaId: unknown, cartellaAllegati: string): Promise<VoceAllegato> {
  const lotto = await leggiLotto(c, id);
  const nome = prefissoScheda(schedaId) + '_' + lotto.id + '.pdf';
  const dest = path.join(cartellaAllegati, nome);
  if (await pdfIntegro(dest, lotto.pagine.length)) {
    return conTesto({ nome, tipo: 'pdf', originalName: lotto.titolo || lotto.id, hash: await hashFile(dest) }, trascrizionePdf(lotto));
  }
  const { PDFDocument } = require('pdf-lib');
  // ponytail: il PDF si compone in memoria (pdf-lib non scrive a flusso): ~ somma delle pagine,
  // ok per lotti da qualche centinaio di MB; oltre, servirebbe un writer PDF incrementale.
  const doc = await PDFDocument.create();
  for (const pg of lotto.pagine) {
    const byte = await fsp.readFile(path.join(cartellaLotto(c, id), pg.file));
    const img = pg.file.endsWith('.png') ? await doc.embedPng(byte) : await doc.embedJpg(byte);
    const pagina = doc.addPage([img.width, img.height]);
    pagina.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
  }
  if (lotto.titolo) doc.setTitle(lotto.titolo);
  await scriviAtomico(dest, Buffer.from(await doc.save()));
  try {
    return conTesto({ nome, tipo: 'pdf', originalName: lotto.titolo || lotto.id, hash: await hashFile(dest) }, trascrizionePdf(lotto));
  } catch (e) {
    await fsp.rm(dest, { force: true }).catch(() => {});
    throw e;
  }
}

async function togliDaArrivo(c: CartelleScanner, id: unknown): Promise<void> {
  cartellaLotto(c, id);
  await fsp.mkdir(c.assegnati, { recursive: true });
  await fsp.writeFile(path.join(c.assegnati, id as string), '');
  await cancellaAssegnato(c, id as string);
}

export { elencaArrivo, percorsoPagina, copiaInAllegati, unisciInPdf, togliDaArrivo };
