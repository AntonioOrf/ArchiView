## ArchiView 4.1.1 — Pages sent again from the phone

### New

- **Pages sent again from ArchiScanner 0.5.1**: a page already sent can still be corrected on the phone (label, note, filter, crop) and sent to the computer again, on its own, in groups or all together.

### Fixes

- **Pages for an archive not on this PC**: under "For other archives", "Create archive…" now also appears for pages received over Wi-Fi for an archive that is not yet on the computer.
- **Security**: updated the DOMPurify and minimatch libraries for two reported vulnerabilities.

## ArchiView 4.1.0 — Wi-Fi from the phone and page text

### New

- **Text recognized on the phone**: the text ArchiScanner reads on a page becomes the transcription of that sheet, without touching a transcription already written by hand.
- **Guided Wi-Fi pairing**: in the "From the phone" panel, a QR code with step-by-step instructions pairs ArchiScanner with the computer. Wi-Fi stays on with the panel closed and turns off with "Stop Wi-Fi".
- **Pages for other archives**: pages received over Wi-Fi for an archive other than the open one stay on the computer, under "For other archives", and go into the right archive with one click.
- **Pages to sort at a glance**: the "From the phone" button shows how many pages are waiting to be sorted.

### Fixes

- **Damaged database on Drive**: sync stops without uploading anything and explains how to restore an earlier version from the history.
- **Attachments missing on Drive**: a message lists the attachments that could not be downloaded, instead of failing silently.
- **Moving to a Shared archive without Drive**: if the latest changes from Drive cannot be downloaded, you are asked to confirm before starting from the data on this computer.
- **Archive created from the scanner panel**: it becomes a Personal backup right away, like those created on the phone.

## ArchiView 4.0.5 — Scan notes

### Fixes

- **Sheet notes from the phone**: a note written on a page in ArchiScanner now reaches that sheet. It shows in a box over the image in the transcription view, can be edited or hidden, and appears as a caption in the documents gallery.
- **Record note visible**: the note sent from the phone now shows in the form even for types without a Notes field, such as Notarial imbreviature, including records imported earlier.

## ArchiView 4.0.4 — Archives created on the phone

### New

- **Archives created with ArchiScanner**: a new archive created on the phone shows up on Drive right away and opens on the computer from "Join a Shared Archive" → "Browse Google Drive…". If the folder is yours, the archive becomes a Personal backup instead of a Shared archive.
