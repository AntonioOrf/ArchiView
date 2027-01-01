import type { App, BrowserWindow, Dialog, WebContents, RenderProcessGoneDetails } from 'electron';
import { scriviLogAuth } from './logAuth';

type Dipendenze = {
  app: App;
  dialog: Dialog;
  file: string;
  principale: () => BrowserWindow | null;
  processo?: NodeJS.EventEmitter;
};

function installaGuardieErrori({ app, dialog, file, principale, processo = process }: Dipendenze): void {
  let avvisato = false;
  const annota = (tipo: string, dettaglio: any) => {
    const testo = `${tipo}: ${dettaglio?.stack || dettaglio?.message || String(dettaglio)}`;
    console.error(testo);
    void scriviLogAuth(file, testo);
    return testo;
  };

  processo.on('uncaughtException', (e: unknown) => {
    const testo = annota('uncaughtException', e);
    if (!app.isReady()) return dialog.showErrorBox('ArchiView non si è avviato', testo);
    if (avvisato) return;
    avvisato = true;
    dialog.showMessageBox({
      type: 'error',
      title: 'ArchiView',
      message: 'Si è verificato un errore imprevisto.',
      detail: `Salva il lavoro e riavvia ArchiView. I dettagli sono in:\n${file}`,
      buttons: ['OK']
    }).catch(() => {});
  });

  processo.on('unhandledRejection', (motivo: unknown) => { annota('unhandledRejection', motivo); });

  app.on('render-process-gone', async (_e: unknown, wc: WebContents, d: RenderProcessGoneDetails) => {
    if (d.reason === 'clean-exit') return;
    annota('render-process-gone', `${d.reason} (codice ${d.exitCode}) ${wc.getURL()}`);
    const finestra = principale();
    if (!finestra || finestra.isDestroyed() || finestra.webContents !== wc) return;
    const { response } = await dialog.showMessageBox(finestra, {
      type: 'error',
      title: 'ArchiView',
      message: 'La finestra di ArchiView si è interrotta.',
      detail: 'Ricaricandola si riparte dall\'ultimo salvataggio.',
      buttons: ['Ricarica', 'Chiudi ArchiView'],
      defaultId: 0,
      cancelId: 1
    });
    if (finestra.isDestroyed()) return;
    if (response === 0) finestra.reload();
    else finestra.destroy();
  });
}

export { installaGuardieErrori };
