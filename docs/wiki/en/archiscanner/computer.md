# Receiving on the computer

## The notice when an archive opens

When you open an archive and there are scanned pages on Drive, ArchiView shows a single summary:
how many pages are for this archive, which records they go to, how many need sorting, and what
is waiting for other archives.

![The notice on opening: pages for this archive, pages to sort and pages for other archives](/img/en/scanner-avviso.png){.light-only}
![The notice on opening: pages for this archive, pages to sort and pages for other archives](/img/en/scanner-avviso-scuro.png){.dark-only}

**Import now** opens the panel and downloads. **Later** closes the notice, which only comes back
when something new arrives. With **Don't ask: always import on opening** that archive's pages
are always imported without a question.

The notice only appears if you have already signed in to Google on that computer for sync: the
check never opens a login window.

## The panel

Open the panel with the phone icon at the bottom of the sidebar. It checks Drive by itself when
it opens. It sits at the side, so the list of records stays usable while it is open. The **From
the phone** button also shows how many pages are waiting to be sorted («From the phone · 3 to
sort»).

![The «From the phone» panel: pages just imported, a batch to sort and new archives created on the phone](/img/en/dal-telefono.png){.light-only}
![The «From the phone» panel: pages just imported, a batch to sort and new archives created on the phone](/img/en/dal-telefono-scuro.png){.dark-only}

**On the PC · today** lists the records that have just received pages, with **Open**. Pages whose
record was chosen on the phone need nothing from you: they go in by themselves. In the sidebar
the record shows **+N** next to its name until you close the app.

**To sort** collects the scans without a record, with title, note and thumbnails. For each
batch:

- search for the record in the field and press **Add**;
- or **New record**: shelfmark and notes come from the title and note written on the phone, and
  the record opens for you to complete;
- or **Discard**, after a confirmation. Discarded photos cannot be recovered.

**For other archives** shows pages meant for archives other than the open one. They stay on
Drive until you open that archive (**Open archive**) or, if it is new, until you create it
(**Create archive…**). Pages that arrived over [Wi-Fi](#direct-wi-fi-without-drive) stay on the
computer instead, and go into the right archive with one click.

**Not received** lists the scans ArchiView could not import, with the reason: a damaged or missing
page, a folder renamed on Drive, a version of ArchiView that is too old. They stay on Drive: **Check
again** retries them, **Discard** moves them to the Drive trash, which deletes them after 30 days.
Before discarding them, make sure you still have the pages.

If ArchiScanner has read the text of a page, that text becomes the **transcription** of the leaf.
A transcription you have already written by hand is left untouched.

Notes written on the phone for single pages are added to the record's **Notes** field, one line
per page with the leaf label (`1v: trimmed`), also when the pages are merged into a PDF. The
batch note is added to an existing record too, even when that record is open in the form or in a
detached window: saving the record keeps the note.

ArchiView removes pages from Drive only after downloading and checking them. Scans the phone is
still uploading are left alone and arrive with the next receive. If an upload cut off by the
network left a duplicate copy of the same batch on Drive, the batch arrives only once and the
copies go to the Drive trash.

## Options

In **Settings → Documents → Scans from the phone**:

- **Merge the pages of each scan into a single PDF**: the record gets one PDF instead of an
  image per page;
- **Import without asking when the archive opens**: the same choice as «Don't ask».

## Direct Wi-Fi, without Drive

If you don't want to use a Google account, or there is no network in the archive, the phone can
send pages straight to the computer, as long as both are on the same Wi-Fi network.

1. On the computer, in the «From the phone» panel, press **Receive over Wi-Fi, without
   Drive…**: a QR code appears, with the steps to follow.
2. On the phone, in ArchiScanner, tap **Invio** (Sending) and choose **Wi-Fi al PC** (Wi-Fi to
   PC): the camera opens. Frame the code.
3. Tap **Invia N pagine** (Send N pages): the waiting pages move to the computer.

Phone and computer must be on the same Wi-Fi network, not on mobile data. The phone pairs **only
once**: receiving stays on even with the panel closed and turns back on by itself with ArchiView,
until you press **Stop Wi-Fi**. If the phone can no longer find the computer, tap **Inquadra di
nuovo il QR** (Scan the QR code again) on the phone. The first time, Windows asks for firewall
permission, which you need to grant.

If the computer has a different archive open from the one chosen on the phone, the app tells you.
The pages are not lost: they stay on the computer under **For other archives**, and **Open
archive** or **Create archive…** puts them in place.

## If something doesn't add up

**The archive does not appear on the phone.** Open the «From the phone» panel on the computer:
receiving also publishes the list of archives and records, with a mark on the records tagged
`da vedere` or `da consultare` (the tags never leave the computer). Archives shared through the
Hub do not appear in any case.

**A record created on the computer is missing on the phone.** The phone's list updates when the
computer receives from Drive. Open the panel, then reopen the archive on the phone.

**Pages are not leaving.** Pages leave only when you tap **Invia N pagine** (Send N pages) in the
**Invio** (Sending) screen. For sending with Drive, also check that you are signed in to Google.

**An archive created on the computer is missing from the list.** Open the archive list: it
refreshes on its own, and the button next to its title reloads it.

**The computer does not find the pages.** Open on the computer the archive chosen on the phone:
pages for other archives stay on Drive and show up under «For other archives».
