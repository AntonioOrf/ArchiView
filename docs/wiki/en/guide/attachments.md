# Attachments

You can attach reproductions of the document to every record: photographs, scans, PDFs.

## Adding an attachment

From the record form, in the attachments section. Files are **copied** into the
`allegati_manoscritti` folder of your working folder: if you later move or delete the original, the
record keeps working.

Two files with the same name (for example `IMG_0001.jpg` from two different folders) do not
overwrite each other: the second gets a free name, with `_2`, `_3` at the end.

In **Settings → Data Archive → Local Attachments Folder** you can keep attachments in a different
folder. The choice applies to the open archive, not to all of them, and the archive's ZIP backup
also includes the attachments stored there.

A manuscript already digitised by a library can be added without downloading it: see
[Importing from IIIF](/en/guide/iiif).

## Viewing

The built-in viewer opens images and PDFs without leaving the program. The commands also apply to the
pages of a PDF, which are browsed one at a time (see [Transcription](/en/guide/transcription#pdfs-one-page-at-a-time)):

![The attachment viewer next to the editor, with the zoom, rotation and filter bar](/img/en/trascrizione.png){.light-only}
![The attachment viewer next to the editor, with the zoom, rotation and filter bar](/img/en/trascrizione-scuro.png){.dark-only}

| Action | How |
| --- | --- |
| Zoom in / out | Mouse wheel, or the <kbd>+</kbd> and <kbd>-</kbd> keys |
| Move the image | Drag with the mouse |
| Rotate by 90 degrees | <kbd>R</kbd> key |
| Fit to page or width | Viewer buttons |
| Previous / next attachment | `Alt` + left/right arrows |
| Previous / next page (across attachments too) | `Page Up` / `Page Down` |
| Source only, in transcription | `Alt+F` |
| Fit to page / actual size | `0` / `1` |

There are also **brightness** and **contrast** controls and a **negative** mode: they are meant for
faded or hard-to-read hands, and sometimes they bring out a stroke you cannot read with the naked
eye.

To get to the file on disk, right-click the image and choose **File explorer**. The same entry is in
the record's menu, under **View**, and leads to the first attachment present on this computer.

## Advice on files

- **Ordered names**: `c001r.jpg`, `c001v.jpg`, `c002r.jpg`. Alphabetical order becomes folio order,
  and the navigation shortcut takes you through them in the right sequence.
- **One PDF or many images?** A PDF is convenient for a document already digitised as a whole;
  single images are more flexible if you work folio by folio.
- **Mind the disk space**: high-resolution scans take up a lot. Attachments are copied, so the space
  used doubles compared with the originals.

## Reordering folios

Thumbnails can be dragged into the right order (or moved with the arrow keys). The transcription
follows the folio: reordering does not mix up the texts.

## Letting the program read the text

On scans of later or printed documents, [OCR](/en/guide/ocr) can recognise the text and make it
searchable without transcribing it by hand.
