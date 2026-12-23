# Search and filters

Three tools that add up: free-text search, [tags](/en/guide/tags) and advanced filters.

## Global search

Left panel, magnifier icon (`Ctrl+F`). It searches in real time through **metadata, titles, the
body of transcriptions** and the text recognised by [OCR](/en/guide/ocr).

Accents and capitals do not matter: `citta` finds "città". Nor do brackets inside a word: `domino`
finds "d(omi)no". When you type several words, the search returns records containing **all** of them,
not just any one.

To search for an exact phrase, use quotation marks:

```
"ad instantiam"
```

## Searching inside a specific field

Type the field name followed by a colon:

```
notaio:rossi
```

This returns only records whose *notary* field contains "rossi": not those mentioning Rossi in a
note, nor those that lack that field.

If the value contains spaces, use quotation marks:

```
notaio:"de rubeis"
```

Recognised shortcuts, which nobody would type out in full:

| Type | Searches in |
| --- | --- |
| `tag:` | The record's tags |
| `tipo:` | The document type |
| `archivio:` | The folder |
| `modificato:` | The modification date |
| `ocr:` | The text automatically recognised in attachments |

Constraints can be combined with each other and with free text:

```
tipo:imbreviature notaio:rossi dote
```

## Advanced filters

The filter button above the list narrows the records by:

- **document type**;
- **subfolders** (extends the search to the branch, not only the open folder);
- **document period**: a range of years or a century, see
  [Historical dates](/en/guide/historical-dates);
- **modification date range**;
- **presence of attachments**;
- **presence of a transcription**;
- **presence of OCR**;
- **presence of links** to other records.

![The advanced filter panel, with type, document period, century, attachments, transcription, OCR and links](/img/en/filtri.png){.light-only}
![The advanced filter panel, with type, document period, century, attachments, transcription, OCR and links](/img/en/filtri-scuro.png){.dark-only}

Active filters stay visible above the list as removable labels, and the button carries a counter, so
a filtered archive cannot be mistaken for an empty one.

::: tip Document period ≠ modification date
The first is when the document was written, the second when you touched the record. They are two
distinct filters.
:::

## Saved searches

A combination of filters you use often can be **saved under a name** and recalled with one click:
"to transcribe 1432", "folios without attachment", "judicial acts of this year".

Saved searches are **yours and tied to this computer**: they are not synchronised, because they
refer to folders and types that might not exist on the other computer.

## Searching other archives

Below the search box, **"Also search other archives"** extends the same search to every archive
opened at least once on this computer, without leaving the one you are working in. Results appear
in a separate section **below the list**: the records of the open archive stay where they are and
are never mixed with the others.

Other archives are **only read, never modified**. The usual search rules apply: accents and case do
not matter, and several words must all appear.

Clicking a result opens a read-only **preview** of the record, with its fields, transcription and
attachment thumbnails (a PDF opens from its own archive). From there:

- **Copy the value** or **Insert into the open record**, for a single field;
- **Copy into this archive**, for the whole record or only some fields, with the attachments if
  they are on this computer.

Before confirming the copy you see what will happen: the document type in this archive, the folder
(the open one), which people and places already exist and which are new, which fields become fields
of that record only because your model does not have them. The copied record **remembers where it
comes from** ("Copied from…", with a link to the original) and does not change if the original is
edited.

::: warning Shared archives
If the open archive is shared, the copied record and its attachments become visible to all its
members. The copy window reminds you before you confirm.
:::

In **Settings, Data archive, Search across archives** you choose which archives to search and can
turn off the namesake notice (see [Links](/en/guide/links#links-to-other-archives)). An archive that
has been moved or sits on a disconnected drive shows as "unreachable" and is skipped.

## Concordance

Search tells you which records contain a word. The **concordance** shows every occurrence in the
transcriptions of the open archive, one line each, with the text before and after it: it lets you see
how a notary uses a formula, or in which contexts a term recurs.

Open it with `Ctrl+K`: type the word and choose **Concordance of "…"**, or look for the
**Concordance** command and type the word in the window.

![The concordance of a word: each line with the shelfmark, the folio and the context before and after](/img/en/concordanza.png){.light-only}
![The concordance of a word: each line with the shelfmark, the folio and the context before and after](/img/en/concordanza-scuro.png){.dark-only}

- **Sort by** orders the lines by following word, preceding word, date or shelfmark.
- **All words that start like this** gathers inflected forms: `test` finds *testes*, *testibus*,
  *testium*.
- You can also type several consecutive words.
- Clicking a line **opens the folio** at that point.

The window shows at most 2000 lines; beyond that it tells you how many there are in all, and sorting
applies to the ones shown.

## Sorting and table view

The list can be sorted by shelfmark, by a field of the document type, by modification date or by
number of attachments. Shelfmark sorting is **natural**: `MS 2` comes before `MS 10`, not after.

The dedicated command switches between the **record grid** and **table view**. In table view every
column header sorts (a second click reverses) and visible columns are chosen from the "⋯" menu,
"Visible columns", separately for each document type.

![Table view with the columns shelfmark, marginalia, notary, chronic date, tags, attachments and modification date](/img/en/vista-tabella.png){.light-only}
![Table view with the columns shelfmark, marginalia, notary, chronic date, tags, attachments and modification date](/img/en/vista-tabella-scuro.png){.dark-only}

To check a whole fonds, the table is far more readable than the grid, and it is also the view used
by [table-format printing](/en/export/print).
