## ArchiView 4.2.0 — Medieval dates, concordance and safer transcription

### Before you update

- **Shared archives**: from now on an invitation link works only once, on one PC, and expires after 7 days. Using a new invitation requires ArchiView 4.2.0: earlier versions cannot join. Existing members keep working and need no new invitation.

### New

- **Medieval dates**: calends, nones and ides, `die V mensis februarii`, Roman numerals and double years such as `1290/91` are now read as exact dates. Your text is never changed.
- **Dating styles**: Florentine, Pisan, Venetian, Nativity and Byzantine, set for a folder (right-click, "Dating style…") or for a single record. If the place is an Italian city listed in Cappelli's *Cronologia* (1930), ArchiView suggests its style and you decide.
- **Indiction check**: when a date includes the indiction, the form tells you which reckonings it matches, or that the year or the reading needs checking.
- **Concordance**: every occurrence of a word in the transcriptions of the open archive, with the text before and after it. Open it with Ctrl+K; a click takes you to the leaf.
- **Transcription saves by itself**: after a short pause and at every change of leaf. "Undo changes" goes back to the text as it was when opened or at the last Ctrl+S. A transcription reopens at the leaf where you left off.
- **Formulas and abbreviations**: keep your own list of short forms, type one in the transcription and press Tab to expand it.
- **Search through expansions**: `domino` now finds `d(omi)no`, and `benedictus` finds `[be]nedictus`.
- **Other spellings of a name**: add them in the register of people and places, and "Show the records mentioning it" looks for those too.
- **Transcription progress**: the status bar shows how many leaves of the open folder are transcribed and how many are doubtful. Click to list them.
- **Attachments in File Explorer**: "File explorer" in a record's menu, under "View", or by right-clicking an image, opens the folder that holds the file.
- **New logo and icon.**

### Fixes

- **Sync and shared archives**: changes made by colleagues while a record or transcription is open are no longer overwritten, restored records reach everyone, and "Undo" keeps changes that arrived later.
- **Deletions and conflicts**: deletions, transcriptions and field order are merged correctly, and resolving a conflict on attachments no longer affects the other ones.
- **Google Drive**: an archive is never uploaded over another folder with the same name; ArchiView stops and explains what to do.
- **Attachments of removed members**: they are uploaded again by the owner's PC, so new members can still download them.
- **Scans from the phone**: scans that cannot be received are listed with the reason, and can be retried or discarded.
- **Files**: an error in the trash, while importing a ZIP or while adding IIIF leaves no longer loses or overwrites files.
- **Network archives**: an archive on a disconnected network drive no longer freezes the app.
- **Security**: stricter checks on file paths, CSV headers and printing.

ArchiScanner 0.6.0 for Android is released separately.
