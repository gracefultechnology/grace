# Photos and Documents over one library

One local library holds everything saved on the tablet: photos and family
video clips, PDFs and scanned papers. Two apps show it, each with its own
Home card, both drawn by Camilla's `filesView` with its tab fixed and the
Photos/Documents switch hidden. Photos keeps her photo screens: the date
groups ("This week", "October", "From Susan · Lily's recital"), and a viewer
with Back, "Photo 2 of 6", Share and Delete; it adds only the sender's
capsule ("Susan · Sunday" with her face), Video call Susan when the sender
can be called, and Slideshow in the grid's header; its hint is "Ask Grace to
find a photo". Documents keeps her rows (a PDF or Scan tile, the name, "From
Main St Clinic · Saved today", Open) with a dot on one not yet opened, and
its header has Scan a paper and Add a file; its hint is "Ask Grace to find a
paper". One list, newest first, holds the tablet's papers and the ones in
Susan's family vault, and a row Susan can see says so. A paper's viewer has
Back "Documents", Share and Delete, her "Page 1 of 4" with arrows, Bigger and
Smaller, Read it to me, and Grace's offer "Not sure what this says? Ask
Grace." The photo viewer has Bigger and Smaller too.
[Videos](./videos.md) plays the clips from the same library. Email
attachment saves, a family member's share from the Companion, the camera,
Scan a paper and a website's download all feed this same library. Share
offers the family first, one face for each person in the care circle, sent
to their Companion, then "Email it to someone else", which opens an email
draft. This model owns the library and its current selection, not email
sending or personal memory. Raw document/image bytes remain in the
access-controlled content store; only immutable references and sanitized
display metadata enter this state.

## Story: Find and open something I saved

> As Margaret, I want my photos in Photos and my papers in Documents, each
> with readable previews and help finding the item I mean, and I always want
> to be able to open my own papers.

### A library belongs to one owner and identifies files independently of their names

An asset's source is the verified origin, account, containing message/document
and source attachment reference. Its local ID and content reference are stable.
Two attachments with the same filename are different files; saving the same
source again is idempotent. Example values are simulation fixtures, not a fixed
provider, person or filename. The host authenticates actors independently of
request JSON and resolves source access before importing content. A file is a
photo, a video, a PDF or a scan; a PDF or a scan has pages and the others
have none. Photos and videos belong to the Photos side of the library, PDFs
and scans to the Documents side. A file a family member sent from the
Companion has the Companion as its origin and that person as its account,
and a paper from Susan's family vault has the vault as its origin.

```quint
type FileActor = FileUser | FileHost | FileStore
type FileKind = Photo | Video | Pdf | Scan
type LibraryApp = Photos | Documents
type FileOperation = NoFileOperation | ReadingCatalog | ReadingFile | Locating | SavingFiles | DeletingFile
  | RestoringFile | SendingToFamily
type FileFeedback = NoFileFeedback | FilesSaved | FileDeleted | DeleteUndone | UndoFailed | CatalogFailed | ContentFailed | WriteFailed
  | NothingFound | SeveralMatches | SentToFamily | SendFailed
  | TooLarge | LibraryFull | StorageFull | NotSupported | LockedPaper | DamagedFile | CameraRefused | NoCamera | AddFailed
type SavedFile = {
  id: str, kind: FileKind, name: str, origin: str, account: str, container: str,
  sourceRef: str, contentRef: str, group: str, savedAt: int, pages: int
}
type FileNeed = { words: List[str], person: List[str], kinds: List[FileKind], since: int, until: int }
type Files = {
  owner: str, opened: bool, loaded: bool, entries: List[SavedFile], tab: LibraryApp,
  selected: str, contentReady: bool, generation: int, pending: FileOperation,
  pendingId: str, pendingFiles: List[SavedFile], feedback: FileFeedback,
  query: str, fileNeed: FileNeed, matches: List[str], damaged: int, page: int, seen: List[str],
  removed: SavedFile, sendingTo: str, sent: List[str], slideshow: bool, slide: int
}
type FileEffect = LoadLibrary({ owner: str, generation: int }) |
  SearchFiles({ owner: str, generation: int, query: str, fileNeed: FileNeed }) |
  ReadFile({ owner: str, generation: int, file: SavedFile }) |
  StoreFiles({ owner: str, generation: int, files: List[SavedFile] }) |
  RemoveFile({ owner: str, generation: int, id: str }) |
  RestoreFile({ owner: str, generation: int, file: SavedFile }) |
  ForgetFile({ owner: str, id: str }) |
  SharePhoto({ owner: str, file: SavedFile }) |
  SendToFamily({ owner: str, generation: int, file: SavedFile, member: str })
type FilesResult = { state: Files, out: List[FileEffect] }
type CatalogReport = { owner: str, generation: int, entries: List[SavedFile], damaged: int, succeeded: bool, evidence: str }
type FileReceipt = { owner: str, generation: int, id: str, succeeded: bool, evidence: str }
type FileImport = { owner: str, generation: int, entries: List[SavedFile], authorization: str }
type LocateReport = { owner: str, generation: int, query: str, ids: List[str] }
type PhotoCursor = { at: int, found: int }
pure val noPhotoCursor: PhotoCursor = { at: 0, found: -1 }
pure val emptyFile: SavedFile = { id: "", kind: Photo, name: "", origin: "", account: "", container: "", sourceRef: "", contentRef: "", group: "", savedAt: 0, pages: 0 }
pure val anyFile: FileNeed = { words: List(), person: List(), kinds: List(), since: 0, until: 0 }
pure val initial: Files = { owner: "", opened: false, loaded: false, entries: List(), tab: Photos,
  selected: "", contentReady: false, generation: 0, pending: NoFileOperation, pendingId: "",
  pendingFiles: List(), feedback: NoFileFeedback, query: "", fileNeed: anyFile, matches: List(), damaged: 0, page: 0, seen: List(),
  removed: emptyFile, sendingTo: "", sent: List(), slideshow: false, slide: 0 }
pure val companionOrigin: str = "companion"
pure val familyVaultOrigin: str = "family-vault"
pure def validFile(file: SavedFile): bool =
  file.id != "" and file.name != "" and file.origin != "" and file.account != "" and file.container != "" and
  file.sourceRef != "" and file.contentRef != "" and file.savedAt >= 0 and
  (if (isPaged(file.kind)) file.pages > 0 else file.pages == 0)
pure def isPaged(kind: FileKind): bool = kind == Pdf or kind == Scan
pure def sameSource(a: SavedFile, b: SavedFile): bool =
  a.origin == b.origin and a.account == b.account and a.container == b.container and a.sourceRef == b.sourceRef
pure def sameAsset(a: SavedFile, b: SavedFile): bool =
  a.id == b.id and sameSource(a, b) and a.contentRef == b.contentRef and a.kind == b.kind and a.pages == b.pages
pure def validCatalog(entries: List[SavedFile]): bool =
  entries.every(f => validFile(f) and entries.select(g => g.id == f.id).length() == 1 and
    entries.select(g => sameSource(f, g)).length() == 1)
pure def hasFile(f: Files, id: str): bool = f.entries.some(e => e.id == id)
pure def fileAt(f: Files, id: str): SavedFile = f.entries.select(e => e.id == id).nthOr(0, emptyFile)
pure def photos(f: Files): List[SavedFile] = f.entries.select(e => e.kind == Photo)
pure def videos(f: Files): List[SavedFile] = f.entries.select(e => e.kind == Video)
pure def documents(f: Files): List[SavedFile] = f.entries.select(e => isPaged(e.kind))
pure def tabFor(file: SavedFile): LibraryApp = if (isPaged(file.kind)) Documents else Photos
pure def alwaysLibraryIdentity(f: Files): bool =
  f.generation >= 0 and ((f.opened or f.loaded or f.pending != NoFileOperation) implies f.owner != "")
pure def alwaysCatalogValid(f: Files): bool = validCatalog(f.entries) and f.damaged >= 0 and
  (not(f.loaded) implies (f.entries == List() and f.damaged == 0))
pure def alwaysCatalogLoadHasNoStaleView(f: Files): bool =
  f.pending == ReadingCatalog implies not(f.loaded) and f.selected == "" and not(f.contentReady) and f.matches == List()
pure def alwaysSelectionExists(f: Files): bool =
  (f.selected != "" implies f.opened and f.loaded and hasFile(f, f.selected) and f.tab == tabFor(fileAt(f, f.selected))) and
  (f.contentReady implies f.selected != "")
```

### Opening and retrying load the authoritative local library

Opening Photos or Documents clears the previous preview and shows that app's
half of the library. Opening it and opening any of her files needs nothing
but the library: no caregiver's lease ever stands between Margaret and her
own papers; a lease limits only what Grace is shown and what she sends. The
first
open, a retry after load failure, or an open after restart reads the local store.
A matching successful result alone establishes a loaded library. Saved local
content can be used offline; an email source needs its own current access when
saving a new attachment. Loading errors have a Retry path, not an empty library
presented as proof that the files disappeared.
A saved file the tablet can no longer read is left out of the list by itself
and counted, so it never hides the others. A line above the list then says
"One saved file is damaged and can’t be shown." or, for more, "3 saved files
are damaged and can’t be shown."
An attachment save may load the same catalog in the background without leaving
the email. That internal load neither opens Photos or Documents nor authorizes saving content.

```quint
pure def canOpenFiles(f: Files, owner: str, tab: LibraryApp, by: FileActor): bool =
  by == FileUser and owner != "" and (f.owner == "" or owner == f.owner) and
  (f.pending == NoFileOperation or (f.loaded and isWrite(f.pending)))
pure def isWrite(op: FileOperation): bool =
  op == SavingFiles or op == DeletingFile or op == RestoringFile or op == SendingToFamily
pure def openFiles(f: Files, owner: str, tab: LibraryApp, by: FileActor): FilesResult = {
  state: { ...f, owner: owner, opened: true, tab: tab, selected: "", contentReady: false, page: 0,
    pending: if (f.loaded) f.pending else ReadingCatalog, generation: if (f.loaded) f.generation else f.generation + 1,
    feedback: if (f.pending == NoFileOperation) NoFileFeedback else f.feedback, query: "", fileNeed: anyFile, matches: List() },
  out: if (f.loaded) List() else List(LoadLibrary({ owner: owner, generation: f.generation + 1 }))
}
pure def canLoadForSave(f: Files, owner: str, by: FileActor): bool =
  by == FileHost and owner != "" and (f.owner == "" or owner == f.owner) and not(f.loaded) and f.pending == NoFileOperation
pure def loadForSave(f: Files, owner: str, by: FileActor): FilesResult = {
  state: { ...f, owner: owner, pending: ReadingCatalog, generation: f.generation + 1, feedback: NoFileFeedback,
    selected: "", contentReady: false, page: 0, query: "", fileNeed: anyFile, matches: List() },
  out: List(LoadLibrary({ owner: owner, generation: f.generation + 1 }))
}
pure def canLoadCatalog(f: Files, catalogReport: CatalogReport, by: FileActor): bool =
  by == FileStore and f.pending == ReadingCatalog and catalogReport.owner == f.owner and
  catalogReport.generation == f.generation and catalogReport.damaged >= 0 and
  (catalogReport.succeeded implies catalogReport.evidence != "" and validCatalog(catalogReport.entries))
pure def loadCatalog(f: Files, catalogReport: CatalogReport, by: FileActor): FilesResult =
  val locating = catalogReport.succeeded and f.opened and f.query != ""
  { state: { ...f, loaded: catalogReport.succeeded, entries: if (catalogReport.succeeded) catalogReport.entries else List(),
      damaged: if (catalogReport.succeeded) catalogReport.damaged else 0,
      pending: if (locating) Locating else NoFileOperation, feedback: if (catalogReport.succeeded) NoFileFeedback else CatalogFailed },
    out: if (locating) List(SearchFiles({ owner: f.owner, generation: f.generation, query: f.query, fileNeed: f.fileNeed })) else List() }
pure def sometimesLibraryLoaded(f: Files): bool = f.loaded
pure def sometimesCatalogFailure(f: Files): bool = f.feedback == CatalogFailed
pure def sometimesDamagedFileLeftOut(f: Files): bool = f.loaded and f.damaged > 0 and f.entries.length() > 0
pure val eval_witness_sometimesDamagedFileLeftOut = (
  ("openFiles", "owner", Documents, FileUser),
  ("loadCatalog", { owner: "owner", generation: 1, entries: List(samplePhoto, samplePdf), damaged: 1, succeeded: true, evidence: "catalog" }, FileStore)
)
```

### Opening a file verifies that exact content before presenting a preview

The grid and document rows select stable IDs, never array positions retained
across a save or delete. Opening preserves the source file. Photo preview has
Previous and Next at actual bounds; document preview identifies its filename and
shows "Page n of N" for the page on screen, as the prototype does
(`filesView`). The prototype draws only page one of documents such as its
four-page "Medicare summary.pdf"; here every page is reachable. A document or a scan opens at page 1, and
the person moves to the previous or next page within 1 to its page count. A
photo has no page. A video is not opened here: Videos plays it. Corrupt,
missing or unsupported content gives a visible failure and
Back/Retry. The content renderer must sandbox active content and must not execute
instructions embedded in a file or upload it merely because it was opened.

```quint
pure def canOpenFile(f: Files, id: str, by: FileActor): bool =
  by == FileUser and f.opened and f.loaded and f.pending == NoFileOperation and hasFile(f, id) and
  fileAt(f, id).kind != Video
pure def openFile(f: Files, id: str, by: FileActor): FilesResult = {
  state: { ...f, selected: id, tab: tabFor(fileAt(f, id)), contentReady: false, page: if (isPaged(fileAt(f, id).kind)) 1 else 0,
    pending: ReadingFile, pendingId: id, generation: f.generation + 1, feedback: NoFileFeedback },
  out: List(ReadFile({ owner: f.owner, generation: f.generation + 1, file: fileAt(f, id) }))
}
pure def canContentResult(f: Files, fileReceipt: FileReceipt, by: FileActor): bool =
  by == FileHost and f.pending == ReadingFile and fileReceipt.owner == f.owner and
  fileReceipt.generation == f.generation and fileReceipt.id == f.pendingId and
  (fileReceipt.succeeded implies fileReceipt.evidence != "")
pure def contentResult(f: Files, fileReceipt: FileReceipt, by: FileActor): Files =
  { ...f, pending: NoFileOperation, pendingId: "", contentReady: fileReceipt.succeeded,
    feedback: if (fileReceipt.succeeded) NoFileFeedback else ContentFailed,
    seen: if (fileReceipt.succeeded and not(f.seen.includes(f.pendingId))) f.seen.append(f.pendingId) else f.seen }
pure def photoPosition(f: Files): int =
  photos(f).foldl(noPhotoCursor, (r, e) => { at: r.at + 1, found: if (e.id == f.selected) r.at else r.found }).found
pure def canMovePhoto(f: Files, direction: int, by: FileActor): bool =
  by == FileUser and f.opened and f.pending == NoFileOperation and f.selected != "" and
  fileAt(f, f.selected).kind == Photo and (direction == -1 or direction == 1) and
  photoPosition(f) + direction >= 0 and photoPosition(f) + direction < photos(f).length()
pure def movePhoto(f: Files, direction: int, by: FileActor): FilesResult =
  openFile(f, photos(f).nthOr(photoPosition(f) + direction, emptyFile).id, by)
pure def canBackToFiles(f: Files, by: FileActor): bool =
  by == FileUser and f.opened and f.selected != "" and (f.pending == NoFileOperation or f.pending == ReadingFile)
pure def backToFiles(f: Files, by: FileActor): Files =
  { ...f, selected: "", contentReady: false, page: 0, pending: NoFileOperation, pendingId: "", generation: f.generation + 1, feedback: NoFileFeedback }
pure def canMovePage(f: Files, direction: int, by: FileActor): bool =
  by == FileUser and f.opened and f.contentReady and f.pending == NoFileOperation and f.selected != "" and
  isPaged(fileAt(f, f.selected).kind) and (direction == -1 or direction == 1) and
  f.page + direction >= 1 and f.page + direction <= fileAt(f, f.selected).pages
pure def movePage(f: Files, direction: int, by: FileActor): Files = { ...f, page: f.page + direction }
pure def alwaysPageInBounds(f: Files): bool =
  if (f.selected != "" and isPaged(fileAt(f, f.selected).kind)) f.page >= 1 and f.page <= fileAt(f, f.selected).pages
  else f.page == 0
pure def alwaysPendingFileExists(f: Files): bool =
  ((f.pending == ReadingFile or f.pending == DeletingFile or f.pending == SendingToFamily) implies
    f.loaded and hasFile(f, f.pendingId)) and
  ((f.pending == NoFileOperation or f.pending == ReadingCatalog or f.pending == Locating or f.pending == SavingFiles or
    f.pending == RestoringFile) implies f.pendingId == "") and
  (f.pending == ReadingFile implies f.opened and f.selected == f.pendingId and not(f.contentReady)) and
  ((f.pending == DeletingFile or f.pending == SendingToFamily) implies fileAt(f, f.pendingId).kind != Video) and
  (f.pending == SendingToFamily implies f.sendingTo != "")
pure def sometimesPhotoOpened(f: Files): bool = f.contentReady and fileAt(f, f.selected).kind == Photo
pure def sometimesDocumentOpened(f: Files): bool = f.contentReady and fileAt(f, f.selected).kind == Pdf
pure def sometimesScanOpened(f: Files): bool = f.contentReady and fileAt(f, f.selected).kind == Scan
pure def sometimesContentFailure(f: Files): bool = f.feedback == ContentFailed
pure def sometimesLaterPage(f: Files): bool = f.contentReady and f.page > 1
```

### Find help distinguishes one match, multiple matches and no match

“Ask Grace to find anything” uses only the owner's permitted file metadata or
explicitly authorized content. Finding happens on the tablet and sends no
photo, paper or name of a file anywhere. The retrieval adapter supplies current
stable IDs, newest first. A single result highlights the actual row, shows the
app it belongs to, Photos or Documents, and scrolls it into view; multiple
matches ask which item rather than guessing from a repeated name, in the app
that holds them all when one does. That short list shows the newest six and
says how many more there are. No match says so plainly and what to try next.
Finding does not open, share or delete content.
Each explicit find request carries a new generation. A new query replaces the
old request, including while the open app waits for its catalog. A
catalog load for an attachment on a closed library stays separate.
Close cancels the find. A result must match the owner, generation and
exact requested query, so stale retrieval cannot reopen the library or replace the
current answer.

Grace's find opens the library from any screen (`axApply`), so it does not
need Photos or Documents to have been opened first, and it opens whichever of
the two holds the match. When the library has not been loaded yet, before
its first opening or after a restart, the find opens the library, keeps the
query and reads the catalog for the owner who asked. A
successful load for that same request generation then starts the search with
the kept query; a failed load shows the catalog failure with Retry and searches
nothing.

```quint
pure val shortList: int = 6
pure def canFindFiles(f: Files, owner: str, query: str, by: FileActor): bool =
  by == FileUser and owner != "" and (f.owner == "" or owner == f.owner) and query != "" and
  (f.pending == NoFileOperation or
    (f.loaded and f.pending == Locating) or
    (not(f.loaded) and f.pending == ReadingCatalog and f.opened))
pure def findFiles(f: Files, owner: str, query: str, fileNeed: FileNeed, by: FileActor): FilesResult = {
  state: { ...f, owner: owner, opened: true, selected: "", contentReady: false, page: 0,
    pending: if (f.loaded) Locating else ReadingCatalog,
    query: query, fileNeed: fileNeed, matches: List(), generation: f.generation + 1, feedback: NoFileFeedback },
  out: List(if (f.loaded) SearchFiles({ owner: owner, generation: f.generation + 1, query: query, fileNeed: fileNeed })
    else LoadLibrary({ owner: owner, generation: f.generation + 1 }))
}
pure def lawReplacingAColdFindRefusesItsFirstCatalog(f: Files, owner: str, query: str, fileNeed: FileNeed, catalogReport: CatalogReport): bool =
  not(f.loaded) and f.pending == ReadingCatalog and f.query != "" and
    canFindFiles(f, owner, query, FileUser) and canLoadCatalog(f, catalogReport, FileStore) implies
    not(canLoadCatalog(findFiles(f, owner, query, fileNeed, FileUser).state, catalogReport, FileStore))
pure def canLocate(f: Files, locateReport: LocateReport, by: FileActor): bool =
  by == FileHost and f.loaded and f.opened and f.pending == Locating and locateReport.owner == f.owner and
  locateReport.generation == f.generation and locateReport.query == f.query and
  locateReport.ids.every(id => hasFile(f, id) and locateReport.ids.select(other => other == id).length() == 1)
pure def sameApp(f: Files, ids: List[str]): bool =
  ids.length() > 0 and ids.every(id => tabFor(fileAt(f, id)) == tabFor(fileAt(f, ids.nthOr(0, ""))))
pure def locate(f: Files, locateReport: LocateReport, by: FileActor): Files =
  { ...f, pending: NoFileOperation, selected: "", contentReady: false, page: 0, matches: locateReport.ids,
    tab: if (sameApp(f, locateReport.ids)) tabFor(fileAt(f, locateReport.ids.nthOr(0, ""))) else f.tab,
    feedback: if (locateReport.ids.length() == 0) NothingFound else if (locateReport.ids.length() > 1) SeveralMatches else NoFileFeedback }
pure def highlightedFile(f: Files): str = if (f.matches.length() == 1) f.matches.nthOr(0, "") else ""
pure def alwaysMatchesExist(f: Files): bool = f.matches.every(id => hasFile(f, id)) and
  ((f.matches.length() > 0 or f.pending == Locating) implies f.query != "") and
  (f.pending == Locating implies f.opened and f.loaded)
pure def sometimesSeveralMatches(f: Files): bool = f.feedback == SeveralMatches
pure def sometimesNothingFound(f: Files): bool = f.feedback == NothingFound
```

### Ordinary words find a file by its name, who sent it, what it was about, its kind and when it was saved

The words can come in any order. A file matches when it holds every word that
matters: in its name, its sender, the subject of the email it came from, the
name of its kind ("photo", "paper") or the time it was saved ("today", "last
week", "October"). So "the photo from Susan last week" and "electric bill",
said about `PSEG_bill_2026.pdf` from an email called "Your electric bill",
both find the file. Letter case, punctuation, a plural ending ("bills",
"taxes", "policies") and small words such as "the", "from" and "my" make no
difference, and the start of a word is enough. Words run together in a name or
a subject count apart as well as together, so "tax" finds `TaxReturn2025.pdf`,
and there four letters are enough anywhere in a word, so "bill" finds
`electricbill.pdf`. Last week is the last calendar week; this week is the last
seven days, as the Photos headings say it. "Newest", "latest" and
"last" narrow nothing by themselves, because the matches are already newest
first.

Grace may also give the person, a range of days and a kind; the person is
matched only with who sent the file. The days then say when, and nothing else
does: the words for a time that are left in her request ("last Sunday",
"October 5", "two weeks ago") are not looked for in the file. Asked for
nothing but small words, it looks for those; asked for nothing at all, it finds
nothing.

```quint
type FileText = { id: str, sender: List[str], holds: List[str] }
type FileDays = {
  today: int, yesterday: int, weekAgo: int, weekStart: int, twoWeeksAgo: int,
  monthStart: int, lastMonthStart: int, yearStart: int, lastYearStart: int
}
pure val spareWords = Set("a", "an", "the", "my", "me", "i", "it", "of", "in", "on", "at", "to", "for", "from", "by", "with", "about",
  "and", "that", "this", "one", "some", "any", "is", "are", "was", "did", "do", "you", "can", "find", "show", "open", "get", "look",
  "where", "please", "sent", "send", "saved", "save", "got", "called", "named", "file", "files", "newest", "latest", "last", "recent")
pure val dateWords = Set("today", "yesterday", "tonight", "morning", "afternoon", "evening", "night", "weekend", "weekends",
  "day", "days", "week", "weeks", "month", "months", "year", "years", "lastweek", "thisweek", "lastmonth", "thismonth", "lastyear", "thisyear",
  "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday",
  "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december",
  "past", "previous", "ago", "since", "until", "before", "after", "between", "during", "around", "early", "earlier", "late", "later",
  "beginning", "end", "first", "couple", "few", "two", "three", "four", "five", "six", "seven",
  "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16",
  "17", "18", "19", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30", "31",
  "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th", "11th", "12th", "13th", "14th", "15th", "16th",
  "17th", "18th", "19th", "20th", "21st", "22nd", "23rd", "24th", "25th", "26th", "27th", "28th", "29th", "30th", "31st")
pure def needFor(spoken: List[str], narrowed: FileNeed): FileNeed =
  val dated = narrowed.since > 0 or narrowed.until > 0
  val matter = spoken.select(w => not(spareWords.contains(w)) and not(dated and dateWords.contains(w)))
  { ...narrowed, words: if (matter.length() == 0 and narrowed == anyFile) spoken else matter }
pure def kindWords(kind: FileKind): List[str] =
  if (kind == Photo) List("photo", "picture", "image") else if (kind == Video) List("video", "clip")
  else if (kind == Pdf) List("pdf", "paper", "document") else List("scan", "paper", "document")
pure def savedWords(savedAt: int, days: FileDays): List[str] =
  (if (savedAt >= days.today) List("today") else if (savedAt >= days.yesterday) List("yesterday") else List())
    .concat(if (savedAt >= days.weekAgo) List("thisweek") else List())
    .concat(if (savedAt >= days.twoWeeksAgo and savedAt < days.weekStart) List("lastweek") else List())
    .concat(if (savedAt >= days.monthStart) List("thismonth") else if (savedAt >= days.lastMonthStart) List("lastmonth") else List())
    .concat(if (savedAt >= days.yearStart) List("thisyear") else if (savedAt >= days.lastYearStart) List("lastyear") else List())
pure def answersNeed(savedAs: SavedFile, fileText: FileText, fileNeed: FileNeed): bool =
  fileText.id == savedAs.id and fileNeed.words.every(w => fileText.holds.includes(w)) and
  fileNeed.person.every(w => fileText.sender.includes(w)) and
  (fileNeed.kinds.length() == 0 or fileNeed.kinds.includes(savedAs.kind)) and
  savedAs.savedAt >= fileNeed.since and (fileNeed.until == 0 or savedAs.savedAt < fileNeed.until)
pure def placedByDate(sorted: List[SavedFile], e: SavedFile): List[SavedFile] =
  sorted.select(s => s.savedAt >= e.savedAt).append(e).concat(sorted.select(s => s.savedAt < e.savedAt))
pure def newestFirst(files: List[SavedFile]): List[SavedFile] =
  files.foldl(List(), (sorted, e) => placedByDate(sorted, e))
pure def foundFiles(files: List[SavedFile], fileTexts: List[FileText], fileNeed: FileNeed): List[str] =
  if (fileNeed == anyFile) List()
  else newestFirst(files.select(e => fileTexts.some(t => answersNeed(e, t, fileNeed)))).listMap(e => e.id)
pure def lawAPersonKindOrDateOnlyNarrows(savedAs: SavedFile, fileText: FileText, fileNeed: FileNeed): bool =
  (savedAs.savedAt >= 0 and answersNeed(savedAs, fileText, fileNeed)) implies
    answersNeed(savedAs, fileText, { ...anyFile, words: fileNeed.words })
pure val savedAsValues = Set(samplePhoto, sampleFamilyPhoto, samplePdf)
pure val fileTextValues = Set(
  { id: "photo", sender: List("susan"), holds: List("recital", "susan", "photo", "lastweek") },
  { id: "familyPhoto", sender: List("susan"), holds: List("recital", "susan", "photo") },
  { id: "document", sender: List("main", "st", "clinic"), holds: List("visit", "form", "main", "st", "clinic", "pdf", "paper", "document") })
pure val fileNeedValues = Set(
  anyFile,
  { words: List("recital"), person: List("susan"), kinds: List(Photo), since: 0, until: 2 },
  { words: List("form"), person: List(), kinds: List(Pdf, Scan), since: 1, until: 0 },
  { words: List("recital"), person: List("david"), kinds: List(), since: 2, until: 0 })
```

### She can narrow the list on screen by who sent it, when it was saved and what it is

Above more than one photo or paper are the people who sent them, and All
dates, This week, This month and Older; Documents adds PDFs and Scans when it
holds both. A choice only hides what does not fit, keeps the list newest first
and forgets itself when she leaves or finds something, even the same thing
again, so what was found is never hidden. When nothing fits, the
list says "Nothing here fits that." and offers Show all.

```quint
type DateChoice = AllDates | ThisWeek | ThisMonth | Older
pure def narrowedTo(person: List[str], dates: DateChoice, kinds: List[FileKind], days: FileDays): FileNeed = {
  words: List(), person: person, kinds: kinds,
  since: if (dates == ThisWeek) days.weekAgo else if (dates == ThisMonth) days.monthStart else 0,
  until: if (dates != Older) 0 else if (days.weekAgo < days.monthStart) days.weekAgo else days.monthStart
}
```

### Asking Grace to find a file works before Photos or Documents was ever opened

The first request a fresh library makes carries generation 1, so a single
highlighted match at generation 1 was found by a find that began with the
library unloaded.

```quint
pure def sometimesFindWaitsForLibrary(f: Files): bool = f.pending == ReadingCatalog and f.query != ""
pure def sometimesFoundBeforeLibraryOpened(f: Files): bool = highlightedFile(f) != "" and f.generation == 1
```

## Story: See my newest photo and papers on Home

> As Margaret, I want the Photos card to show the newest photo, who sent it
> and whether family sent something I have not looked at, and the Documents
> card to show my two newest papers, and neither to say "nothing yet" when
> it just has not looked, nor to stay silent when it could not look.

### A file is seen only once it was shown to her

A photo or a paper counts as seen only once its content was read and shown
to her on the tablet, opened on its own; a save, a find, a failed read or a
slideshow never marks it seen.

```quint
pure def stepSeenOnlyWhenShown(before: Files, via: str, after: Files): bool =
  after.seen.some(id => not(before.seen.includes(id))) implies (via == "contentResult" and after.contentReady)
pure def sometimesPhotoSeen(f: Files): bool = photos(f).some(p => f.seen.includes(p.id))
```

### The Photos and Documents cards say only what the library holds

Until the library has been read, both cards show placeholder frames and no
status, never that there is nothing; when reading it failed they say
"Couldn't open your photos" or "Couldn't open your documents", and the app
offers Try again. The Photos card then shows the newest photo, with how
many photos she has not seen and who sent the newest ("3 new photos from
Susan", then "Susan · this week"), or No photos yet, "Photos your family
sends will appear here." The Documents card shows the two newest papers,
newest first, and whether the newest is one she has not opened ("New from
Main St Clinic"), or No documents yet, "Ask Grace to scan a paper." The
library lists newest first.

```quint
type LatestPhotoLine = { id: str, unseen: int, sentBy: str }
type NewestDocumentsLine = { ids: List[str], newestUnseen: bool }
type PhotosGlance = PhotosNotRead | PhotosCouldNotOpen | NoPhotos | LatestPhoto(LatestPhotoLine)
type DocumentsGlance = DocumentsNotRead | DocumentsCouldNotOpen | NoDocuments | NewestDocuments(NewestDocumentsLine)
pure val documentsOnCard: int = 2
pure def sender(file: SavedFile): str = if (file.origin == companionOrigin) file.account else ""
pure def photosGlance(f: Files): PhotosGlance =
  if (not(f.loaded)) (if (f.feedback == CatalogFailed) PhotosCouldNotOpen else PhotosNotRead)
  else if (photos(f).length() == 0) NoPhotos
  else LatestPhoto({ id: photos(f).nthOr(0, emptyFile).id,
    unseen: photos(f).select(p => not(f.seen.includes(p.id))).length(),
    sentBy: sender(photos(f).nthOr(0, emptyFile)) })
pure def documentsGlance(f: Files): DocumentsGlance =
  if (not(f.loaded)) (if (f.feedback == CatalogFailed) DocumentsCouldNotOpen else DocumentsNotRead)
  else if (documents(f).length() == 0) NoDocuments
  else NewestDocuments({
    ids: documents(f).foldl(List(), (ids, d) => if (ids.length() < documentsOnCard) ids.append(d.id) else ids),
    newestUnseen: not(f.seen.includes(documents(f).nthOr(0, emptyFile).id)) })
pure def lawNoPhotosOnlyWhenThereAreNone(f: Files): bool =
  (photosGlance(f) == NoPhotos iff (f.loaded and photos(f).length() == 0)) and
  ((photosGlance(f) == PhotosNotRead or photosGlance(f) == PhotosCouldNotOpen) iff not(f.loaded)) and
  (photosGlance(f) == PhotosCouldNotOpen iff (not(f.loaded) and f.feedback == CatalogFailed))
pure def lawNoDocumentsOnlyWhenThereAreNone(f: Files): bool =
  (documentsGlance(f) == NoDocuments iff (f.loaded and documents(f).length() == 0)) and
  ((documentsGlance(f) == DocumentsNotRead or documentsGlance(f) == DocumentsCouldNotOpen) iff not(f.loaded)) and
  (documentsGlance(f) == DocumentsCouldNotOpen iff (not(f.loaded) and f.feedback == CatalogFailed))
pure def lawTheCardShowsTheTwoNewestPapers(f: Files): bool =
  val glance = documentsGlance(f)
  match glance {
    | NewestDocuments(x) => x.ids.length() <= documentsOnCard and x.ids.length() > 0 and
        x.ids.nthOr(0, "") == documents(f).nthOr(0, emptyFile).id and x.ids.every(id => documents(f).some(d => d.id == id))
    | _ => true
  }
pure def sometimesCouldNotOpenPhotos(f: Files): bool = photosGlance(f) == PhotosCouldNotOpen
pure def sometimesUnseenPhoto(f: Files): bool =
  val glance = photosGlance(f)
  match glance { | LatestPhoto(latest) => latest.unseen > 0 | _ => false }
pure def sometimesNewestDocuments(f: Files): bool =
  val glance = documentsGlance(f)
  match glance { | NewestDocuments(x) => x.ids.length() == documentsOnCard | _ => false }
```

## Story: Look at my photos and have my papers read to me

> As Margaret, I want to call the person who sent me a photo, to watch my
> photos as a slideshow I can stop with a tap, to see what a paper asks of me
> only when Grace really read it, and to have the page in front of me read
> out loud in Grace's own voice, or be told plainly why it can't be.

### A photo offers Video call only to the family member who sent it, while she can call them

The open photo's viewer shows its sender's capsule, and Video call with that
sender's name only when the photo came from a family member she can call
now; a photo she took, or one from someone she cannot call, offers no call.

```quint
pure def offersVideoCall(f: Files, callable: List[str]): bool =
  f.contentReady and fileAt(f, f.selected).kind == Photo and sender(fileAt(f, f.selected)) != "" and
    callable.includes(sender(fileAt(f, f.selected)))
pure def lawCallOnlyTheSenderWhoCanBeCalled(f: Files, callable: List[str]): bool =
  offersVideoCall(f, callable) implies
    (fileAt(f, f.selected).origin == companionOrigin and callable.includes(fileAt(f, f.selected).account))
pure val callableValues = Set(List(), List("susan"))
```

### A slideshow shows her photos newest first, one each tick, and a tap or a call stops it

Slideshow, in the Photos grid's header, shows her photos one at a time,
newest first, moving on one photo each tick of the tablet's clock and
starting again after the last. A Stop capsule shows all the while; her tap
anywhere, or a call ringing, stops it, and so does closing Photos. A photo
shown in a slideshow is not marked seen.

```quint
pure def canStartSlideshow(f: Files, by: FileActor): bool =
  by == FileUser and f.opened and f.loaded and f.tab == Photos and f.selected == "" and f.pending == NoFileOperation and
  not(f.slideshow) and photos(f).length() > 0
pure def startSlideshow(f: Files, by: FileActor): Files = { ...f, slideshow: true, slide: 0 }
pure def canNextSlide(f: Files, by: FileActor): bool = by == FileHost and f.slideshow
pure def nextSlide(f: Files, by: FileActor): Files =
  { ...f, slide: if (f.slide + 1 < photos(f).length()) f.slide + 1 else 0 }
pure def canStopSlideshow(f: Files, by: FileActor): bool = (by == FileUser or by == FileHost) and f.slideshow
pure def stopSlideshow(f: Files, by: FileActor): Files = { ...f, slideshow: false, slide: 0 }
pure def slidePhoto(f: Files): SavedFile = photos(f).nthOr(f.slide, emptyFile)
pure def alwaysSlideshowOnlyInAnOpenLibrary(f: Files): bool =
  (f.slideshow implies (f.opened and f.loaded)) and f.slide >= 0 and (not(f.slideshow) implies f.slide == 0)
pure def stepASlideshowMarksNothingSeen(before: Files, via: str, after: Files): bool =
  (via == "startSlideshow" or via == "nextSlide" or via == "stopSlideshow") implies after.seen == before.seen
pure def sometimesSlideshowMovedOn(f: Files): bool = f.slideshow and f.slide > 0
```

### What a paper asks of her shows only when every amount and date in it is on the page Grace read

Over an open paper, a strip may say what it asks of her ("You owe $68.40 ·
due Tuesday, Dec 15") with a small "Grace read this". It shows only when
Grace read the page on screen, and every amount and date in the strip is on
that page as she read it. A paper set aside as suspicious, and a scan Grace
has not read, show no strip.

```quint
type PageReading = { file: str, page: int, amounts: List[str], dates: List[str], quarantined: bool }
type Gist = { file: str, amounts: List[str], dates: List[str] }
pure def showsGist(f: Files, gist: Gist, reading: PageReading): bool =
  f.contentReady and isPaged(fileAt(f, f.selected).kind) and gist.file == f.selected and reading.file == f.selected and
  reading.page == f.page and not(reading.quarantined) and (gist.amounts.length() > 0 or gist.dates.length() > 0) and
  gist.amounts.every(a => reading.amounts.includes(a)) and gist.dates.every(d => reading.dates.includes(d))
pure def lawGistOnlyFromWhatGraceRead(f: Files, gist: Gist, reading: PageReading): bool =
  showsGist(f, gist, reading) implies
    (not(reading.quarantined) and reading.file == f.selected and reading.page == f.page and
      gist.amounts.every(a => reading.amounts.includes(a)) and gist.dates.every(d => reading.dates.includes(d)))
pure val gistValues = Set({ file: "document", amounts: List("$68.40"), dates: List("Dec 15") },
  { file: "document", amounts: List("$99.00"), dates: List() }, { file: "document", amounts: List("$0.00"), dates: List() })
pure val readingValues = Set({ file: "document", page: 1, amounts: List("$68.40"), dates: List("Dec 15"), quarantined: false },
  { file: "document", page: 1, amounts: List("$0.00"), dates: List(), quarantined: false },
  { file: "document", page: 1, amounts: List("$68.40"), dates: List("Dec 15"), quarantined: true })
```

### The words of a page come only from that page, and a page without words says so

A digital paper carries its own words, and Grace uses those, one page at a
time. Nothing on the tablet recognises writing in a picture, so a photo, a
scan and a page that is only a picture have no words, and a page that will
not open was not read. Older tablets cannot look for the words in a digital
paper at all; such a page is never called empty, and Grace says the tablet
cannot read it. Grace says so plainly and never fills it in with a guess.

```quint
type PageState = PageHasWords | PageHasNoWords | PageNotRead | PageWordsUnknown
pure def pageStateOf(paper: bool, readable: bool, worded: bool, looked: bool): PageState =
  if (not(paper)) PageHasNoWords
  else if (not(readable)) PageNotRead
  else if (worded) PageHasWords
  else if (looked) PageHasNoWords
  else PageWordsUnknown
pure def lawWordsComeOnlyFromAPaperThatOpened(paper: bool, readable: bool, worded: bool, looked: bool): bool =
  pageStateOf(paper, readable, worded, looked) == PageHasWords implies (paper and readable and worded)
pure def lawAPageIsCalledEmptyOnlyWhenItWasLookedAt(paper: bool, readable: bool, worded: bool, looked: bool): bool =
  (paper and pageStateOf(paper, readable, worded, looked) == PageHasNoWords) implies looked
```

### Help me pay this bill is offered only when the page she is looking at says an amount to pay

Under an open paper, Help me pay this bill shows only with the strip above
and only when that strip holds an amount above zero. A letter, a scan Grace
has not read, a page with no amount due and a bill for $0.00 offer no such
button. It opens Grace with
this page attached and the request written for her to send; it pays nothing
by itself.

```quint
pure def isNothing(amount: str): bool = amount == "$0" or amount == "$0.00"
pure def offersToPay(f: Files, gist: Gist, reading: PageReading): bool =
  showsGist(f, gist, reading) and gist.amounts.some(a => not(isNothing(a)))
pure def lawPayingNeedsAnAmountOnThePage(f: Files, gist: Gist, reading: PageReading): bool =
  offersToPay(f, gist, reading) implies
    (gist.amounts.length() > 0 and gist.amounts.every(a => reading.amounts.includes(a)))
pure def lawZeroIsNotAnAmountToPay(f: Files, gist: Gist, reading: PageReading): bool =
  gist.amounts.every(a => isNothing(a)) implies not(offersToPay(f, gist, reading))
```

### Read it to me reads the page on screen, never a paper set aside or kept for Susan only

Read it to me, the paper viewer's prominent button, reads aloud the words of
the page she is looking at, in Grace's own cloud voice, and Stop ends it. The
line beside it says which page is being read, only while that reading goes on.
Grace never reads aloud a paper set aside as suspicious, nor one Susan keeps
for herself; Margaret can still open and look at every paper of her own. No
saved paper carries either mark yet, so this half of the rule takes effect
only once one can.

```quint
pure def readAloudPage(f: Files, quarantined: bool, susanOnly: bool): int =
  if (f.contentReady and isPaged(fileAt(f, f.selected).kind) and not(quarantined) and not(susanOnly)) f.page else 0
pure def lawReadsOnlyThePageOnScreen(f: Files, quarantined: bool, susanOnly: bool): bool =
  readAloudPage(f, quarantined, susanOnly) != 0 implies
    (readAloudPage(f, quarantined, susanOnly) == f.page and f.contentReady and not(quarantined) and not(susanOnly))
```

### Reading aloud ends with the page, and says plainly when it cannot be done

The tablet makes no speech of its own, so reading aloud needs the internet.
It ends at the last word, on Stop, when she turns the page or leaves the
paper, when the connection drops, and when she or Grace talks, a reminder is
said out loud or a call comes in; the button is then Read it to me again. When
it cannot be done one plain line says why: the page has no words, this tablet
cannot read the words in such a paper, it may be about her health, the sound is off, there is no
internet, or the voice did not answer. A page without words is offered to
Grace instead. One reading goes on at a time: a second tap begins it again,
and Stop ends it even before the first word. The voice is a cloud service
too, so a saved password, a card number, a Social Security number and a code
are said as "hidden", and any other long number by its last four digits.
Names, addresses, phone numbers and dates are read as they stand, as they
are in Grace's own spoken answers.

```quint
type ReadingAloud = { file: str, page: int }
type AloudEnd = AloudDone | AloudNoWords | AloudWordsUnknown | AloudAboutHealth | AloudSoundOff | AloudNoInternet | AloudFailed
pure val nothingAloud: ReadingAloud = { file: "", page: 0 }
pure def keepsReading(f: Files, aloud: ReadingAloud, interrupted: bool): bool =
  aloud != nothingAloud and not(interrupted) and aloud.file == f.selected and aloud.page == readAloudPage(f, false, false)
pure def lawReadingEndsWithThePage(f: Files, aloud: ReadingAloud, interrupted: bool): bool =
  keepsReading(f, aloud, interrupted) implies
    (not(interrupted) and aloud.file == f.selected and (aloud.page == f.page or aloud.page == 0))
pure def aloudLine(ending: AloudEnd): str = match ending {
  | AloudDone => ""
  | AloudNoWords => "I can’t find words on this page to read out loud."
  | AloudWordsUnknown => "This tablet can’t read the words in this paper, so I can’t read it out loud."
  | AloudAboutHealth => "This page may be about your health, so it stays on your tablet and I can’t read it out loud."
  | AloudSoundOff => "The sound is off. Turn it up to hear this page."
  | AloudNoInternet => "Reading out loud needs the internet, and it isn’t connected right now."
  | AloudFailed => "I couldn’t read this page out loud just now. Please try again."
}
pure val aloudValues = Set(nothingAloud, { file: "document", page: 1 }, { file: "document", page: 2 })
```

### A page can be made larger and stays sharp

A photo and a page of a paper first show whole, as wide as the window has
room for, with nothing cut off. Bigger and Smaller, two large buttons beside
them, change the size one step at a time, up to three times as large, and
two fingers do the same without ever being needed. When she makes one
larger, the tablet draws it again with more detail, up to a width it can
hold, so letters stay sharp instead of blurring. Turning the page of a paper
keeps the size; another photo or another paper starts whole again.

```quint
pure val wholeSize: int = 100
pure val largestSize: int = 300
pure val sizeStep: int = 50
pure val wholeWidth: int = 1300
pure val largestWidth: int = 2600
pure def sizeWithin(percent: int): int = if (percent < wholeSize) wholeSize else if (percent > largestSize) largestSize else percent
pure def biggerSize(percent: int): int = sizeWithin(sizeWithin(percent) + sizeStep)
pure def smallerSize(percent: int): int = sizeWithin(sizeWithin(percent) - sizeStep)
pure def drawnWidth(percent: int): int =
  if (sizeWithin(percent) * 13 > largestWidth) largestWidth else sizeWithin(percent) * 13
pure def lawSizeStaysBetweenWholeAndLargest(percent: int): bool =
  sizeWithin(percent) >= wholeSize and sizeWithin(percent) <= largestSize and
  biggerSize(percent) >= sizeWithin(percent) and smallerSize(percent) <= sizeWithin(percent)
pure def lawALargerPageIsDrawnWithNoLessDetail(percent: int): bool =
  drawnWidth(percent) >= wholeWidth and drawnWidth(percent) <= largestWidth and drawnWidth(biggerSize(percent)) >= drawnWidth(percent)
pure val percentValues = Set(0, 100, 150, 200, 300, 500)
```

## Story: Show Grace a photo or a paper

> As a person with a letter in front of me, I want to hand it to Grace with
> one tap, see that she has it, ask about it and take it back, and I want
> nothing of mine to leave the tablet that I did not hand over myself.

### Only what she attached and can still see in Grace's window is sent, and removing it takes it out

Attach, in Grace's window, takes a photo with the camera, a saved photo or a
saved paper; Ask Grace on an open paper attaches the page on screen. A paper
goes one page at a time: the page she was looking at, or its first. Each
shows in Grace's window with its name and Remove, up to four, and goes with
her own requests while it shows there, so that a second question about it
works too. It goes with nothing Grace starts by herself. Closing Grace, a new
conversation and signing out take everything out, one still being opened
included. A request that fails leaves
what she attached where it is, to try again. A fifth one is not taken, and
she is told to take one out first.

```quint
type Attachment = { file: str, page: int, kind: FileKind, name: str, pages: int }
pure val mostAttached: int = 4
pure val attachedFullLine: str = "That’s four already. Take one out before you add another."
pure def attachmentOf(file: SavedFile, page: int): Attachment =
  { file: file.id, page: if (not(isPaged(file.kind))) 0 else if (page < 1) 1 else page, kind: file.kind, name: file.name, pages: file.pages }
pure def attach(attached: List[Attachment], attachment: Attachment): List[Attachment] =
  if (attached.includes(attachment) or attached.length() >= mostAttached) attached else attached.concat(List(attachment))
pure def detach(attached: List[Attachment], attachment: Attachment): List[Attachment] = attached.select(a => a != attachment)
pure def sentWith(attached: List[Attachment], herRequest: bool): List[Attachment] = if (herRequest) attached else List()
pure def lawAtMostFourAreAttached(attached: List[Attachment], attachment: Attachment): bool =
  attached.length() <= mostAttached implies attach(attached, attachment).length() <= mostAttached
pure def lawRemovingTakesItOut(attached: List[Attachment], attachment: Attachment, herRequest: bool): bool =
  not(sentWith(detach(attached, attachment), herRequest).includes(attachment))
pure def lawNothingGoesWithATurnGraceStarted(attached: List[Attachment], herRequest: bool): bool =
  sentWith(attached, herRequest).length() > 0 implies herRequest
pure val sampleAttachment: Attachment = { file: "document", page: 1, kind: Pdf, name: "Letter", pages: 2 }
pure val attachmentValues = Set(sampleAttachment, { ...sampleAttachment, page: 2 })
pure val attachedValues = Set(List(), List(sampleAttachment), List(sampleAttachment, { ...sampleAttachment, page: 2 }))
```

### Words about her health stay on the tablet, and a picture goes only to a Grace who can see pictures

A page with words of its own goes as those words, with private details
hidden as [the redaction rules](./localPii.md) say. A page whose words may be
about her health does not go: health details belong to the enclave, not to
Grace's chat. The whole page and the paper's name are looked at, with the
same check that keeps her own health questions out of the chat, and hospital
papers, test results, surgery and prescriptions count too. What a page or its
name says goes in quotation marks it cannot close, so it never passes for her
own words. A photo, a scan or a page without words goes as a picture, and
only when Grace's cloud model can read pictures; until it says it can, the
answer is no. Private details in a picture cannot be hidden, so while one is
attached Grace's window says that the picture itself goes to her cloud
service. Anything that stays is not shown as attached, and Grace says in
one plain line why; a digital paper whose words this tablet cannot read stays
too, for nobody knows what it says. An account number on a page goes as its
last four digits, however its digits are grouped, and the dates, amounts and
phone numbers beside it stay whole.

```quint
type Leaving = GoesAsWords | GoesAsPicture | StaysAboutHealth | StaysPicture | StaysUnread | StaysUnknown
pure def leavingAs(kind: FileKind, pageState: PageState, aboutHealth: bool, seesPictures: bool): Leaving =
  if (kind == Video or pageState == PageNotRead) StaysUnread
  else if (aboutHealth) StaysAboutHealth
  else if (pageState == PageWordsUnknown) StaysUnknown
  else if (pageState == PageHasWords) GoesAsWords
  else if (seesPictures) GoesAsPicture
  else StaysPicture
pure def leaves(way: Leaving): bool = way == GoesAsWords or way == GoesAsPicture
pure def lawHealthWordsNeverLeave(kind: FileKind, pageState: PageState, aboutHealth: bool, seesPictures: bool): bool =
  aboutHealth implies not(leaves(leavingAs(kind, pageState, aboutHealth, seesPictures)))
pure def lawAPictureNeedsAGraceWhoSees(kind: FileKind, pageState: PageState, aboutHealth: bool, seesPictures: bool): bool =
  leavingAs(kind, pageState, aboutHealth, seesPictures) == GoesAsPicture implies (seesPictures and pageState == PageHasNoWords)
pure val pictureGoesLine: str = "The picture goes to Grace’s cloud service just as it is, so please don’t attach one about your health."
pure def stayLine(way: Leaving, kind: FileKind): str = match way {
  | GoesAsWords => ""
  | GoesAsPicture => ""
  | StaysAboutHealth => "That page may be about your health, so it stays on your tablet."
  | StaysPicture => if (isPaged(kind)) "I can’t find words on that page, and I can’t look at pictures yet. It stays on your tablet."
      else "I can’t look at pictures yet. Your photos stay on your tablet."
  | StaysUnknown => "This tablet can’t read the words in that paper, so it stays here."
  | StaysUnread => "I couldn’t open that one, so it stays on your tablet. Please try again."
}
```

### A picture leaves the tablet only as a smaller copy without its location

What is sent is a copy drawn again from the picture: upright, a JPEG no
longer than 2048 pixels on its longer side and no larger than 1.4 million
bytes, so that four fit in one message. Drawing it again leaves behind
everything the camera wrote beside the picture, the place it was taken
included. The photo in her library is not changed.

```quint
pure val copyLongestSide: int = 2048
pure val largestCopyBytes: int = 1400000
pure def copyMayLeave(longestSide: int, copyBytes: int): bool =
  longestSide > 0 and longestSide <= copyLongestSide and copyBytes > 0 and copyBytes <= largestCopyBytes
pure def lawALargePictureNeverLeavesWhole(longestSide: int, copyBytes: int): bool =
  copyMayLeave(longestSide, copyBytes) implies (longestSide <= copyLongestSide and copyBytes <= largestCopyBytes)
pure val longestSideValues = Set(0, 1200, 2048, 4032)
pure val copyBytesValues = Set(0, 400000, 1400000, 3000000)
```

## Story: Save, share and remove the chosen file

> As Margaret, I want a clear result when I save an attachment, send a photo
> or a paper to Susan or email it, or delete a photo or a paper, with Undo
> right after, without changing the wrong item, and I want "Sent to Susan"
> only once her phone has it.

### Saving one attachment or all selected photos is one acknowledged local transaction

The Email Save/Save all action supplies an authorized source-bound batch. The
host must verify the current owner, source attachment and immutable content;
planner text cannot manufacture this receipt. New files appear first in supplied
save order, while repeated saves retain existing entries. The prototype's
filename-only document deduplication is not carried forward. A collision between
an ID and another source/content is refused. The store stages bytes and commits
the complete batch atomically, or leaves the library unchanged and offers Retry.
On an Android tablet, choosing Save to Grace from a hosted original photo
or PDF opens the tablet's private file picker for confirmation. Cancel leaves the library unchanged.
Grace fetches the original only after confirmation from the same signed-in device
account. The handoff expires after five minutes, and Grace verifies the source
and the content again before saving. Repeating a save keeps the same entry.
A photo or paper saved from an email keeps who sent it and the email's subject,
so both find it later. One brought over by that handoff does not, because the
original arrives without them; its name, kind and saved time still find it.

```quint
pure def compatibleImport(f: Files, incoming: List[SavedFile]): bool =
  incoming.every(a => f.entries.every(b => (a.id == b.id or sameSource(a, b)) implies sameAsset(a, b)))
pure def mergeFiles(existing: List[SavedFile], incoming: List[SavedFile]): List[SavedFile] =
  incoming.select(a => not(existing.some(b => b.id == a.id))).concat(existing)
pure def canSaveFiles(f: Files, fileImport: FileImport, by: FileActor): bool =
  by == FileHost and f.loaded and f.pending == NoFileOperation and fileImport.owner == f.owner and
  fileImport.generation == f.generation and fileImport.authorization != "" and fileImport.entries.length() > 0 and validCatalog(fileImport.entries) and compatibleImport(f, fileImport.entries)
pure def saveFiles(f: Files, fileImport: FileImport, by: FileActor): FilesResult = {
  state: { ...f, pending: SavingFiles, pendingFiles: fileImport.entries, generation: f.generation + 1, feedback: NoFileFeedback },
  out: List(StoreFiles({ owner: f.owner, generation: f.generation + 1, files: fileImport.entries }))
}
pure def canWriteResult(f: Files, fileReceipt: FileReceipt, by: FileActor): bool =
  by == FileStore and (f.pending == SavingFiles or f.pending == DeletingFile or f.pending == RestoringFile) and
  fileReceipt.owner == f.owner and fileReceipt.generation == f.generation and fileReceipt.id == f.pendingId and
  (fileReceipt.succeeded implies fileReceipt.evidence != "")
pure def writeResult(f: Files, fileReceipt: FileReceipt, by: FileActor): Files =
  val deleting = f.pending == DeletingFile and fileReceipt.succeeded
  val restoring = f.pending == RestoringFile and fileReceipt.succeeded
  { ...f, entries: if (not(fileReceipt.succeeded)) f.entries else if (deleting) f.entries.select(e => e.id != f.pendingId)
      else if (restoring) newestFirst(mergeFiles(f.entries, f.pendingFiles)) else mergeFiles(f.entries, f.pendingFiles),
    selected: if (deleting) "" else f.selected, contentReady: if (deleting) false else f.contentReady,
    page: if (deleting) 0 else f.page,
    removed: if (deleting) fileAt(f, f.pendingId) else if (restoring) emptyFile else f.removed,
    pending: NoFileOperation, pendingId: "", pendingFiles: List(), query: "", fileNeed: anyFile, matches: List(),
    feedback: if (not(fileReceipt.succeeded)) (if (f.pending == RestoringFile) UndoFailed else WriteFailed) else if (deleting) FileDeleted else if (restoring) DeleteUndone else FilesSaved }
pure def alwaysPendingImportValid(f: Files): bool =
  if (f.pending == SavingFiles or f.pending == RestoringFile)
    f.loaded and f.pendingFiles.length() > 0 and validCatalog(f.pendingFiles) and compatibleImport(f, f.pendingFiles)
  else f.pendingFiles == List()
pure def stepFailedWriteKeepsLibrary(before: Files, via: str, after: Files): bool =
  (via == "writeResult" and (after.feedback == WriteFailed or after.feedback == UndoFailed)) implies after.entries == before.entries
pure def sometimesSavedFiles(f: Files): bool = f.feedback == FilesSaved
pure def sometimesWriteFailure(f: Files): bool = f.feedback == WriteFailed
```

### A photo taken or a file chosen on the device has its own local source identity

Email's Attach menu offers Take a photo, Choose from Photos and Choose a file
(`mailView`); Take a photo shows only on a
tablet with a camera. Choose from Photos and Choose a file attach a saved
photo or document with the identity it already has, whichever account
or message it came from. A new camera photo, or a file taken from the
system picker, has no mailbox source, so its source is the device:
origin `device`, the owner's account, the capture or picker session as its
container, and the capture or picked item's ID as both its source reference and
its stable local ID. Its content reference names the captured bytes. A paper
scanned in Documents is such a capture too, saved as a scan with its pages, and
Add a file is such a pick. What a chosen file is comes from its first bytes,
then from the type its provider gives, never from the ending of its name; a
name with a missing or wrong ending gets the right one. A photo in a form her
other screens cannot show (HEIC, HEIF, AVIF, GIF or BMP) is kept as a JPEG,
or as a PNG when it is partly see-through, turned the right way up and at most
4096 dots on its long side. A photo she takes is named for its day and time,
"Photo December 21, 2026 at 3.41 PM.jpg", and is dated when it was taken. A photo
taken from Email is saved to the library by the same acknowledged write as any
import before it joins the draft, because its bytes must outlast the camera
and wait for Send; a photo the library did not keep is not attached, and the draft
keeps the revision it had when the camera opened. Every attachment is sent as
its own bytes: those the library holds, or, for one forwarded from a message and
never saved, the bytes fetched from that message in the account sending it.
One that is neither is refused, and the email is not sent.

```quint
type DeviceCapture = {
  owner: str, session: str, captureId: str, contentRef: str, name: str, kind: FileKind, takenAt: int, pages: int
}
pure val deviceOrigin: str = "device"
pure def captureFile(capture: DeviceCapture): SavedFile = {
  id: capture.captureId, kind: capture.kind, name: capture.name, origin: deviceOrigin, account: capture.owner,
  container: capture.session, sourceRef: capture.captureId, contentRef: capture.contentRef, group: "",
  savedAt: capture.takenAt, pages: capture.pages
}
pure def lawCaptureHasDeviceIdentity(capture: DeviceCapture): bool =
  val file = captureFile(capture)
  (capture.owner != "" and capture.session != "" and capture.captureId != "" and capture.contentRef != "" and
    capture.name != "" and capture.takenAt >= 0 and (if (isPaged(capture.kind)) capture.pages > 0 else capture.pages == 0)) implies
    (validFile(file) and file.origin == deviceOrigin and file.account == capture.owner and
      file.container == capture.session and file.sourceRef == capture.captureId)
pure val captureValues = Set(
  { owner: "owner", session: "camera-session", captureId: "capture", contentRef: "blob-capture", name: "Photo.jpg", kind: Photo, takenAt: 1, pages: 0 },
  { owner: "owner", session: "picker-session", captureId: "picked", contentRef: "blob-picked", name: "Program.pdf", kind: Pdf, takenAt: 1, pages: 3 },
  { owner: "owner", session: "picker-session", captureId: "", contentRef: "blob-picked", name: "Program.pdf", kind: Pdf, takenAt: 1, pages: 0 },
  { owner: "owner", session: "scan-session", captureId: "scanned", contentRef: "blob-scan", name: "Letter.jpg", kind: Scan, takenAt: 1, pages: 1 })
```

### A file a website gave keeps that website as its source

A paper or photo she chose to save from a website joins Documents or Photos by
the same checks and the same acknowledged write as a file she adds. Its source
is the website: origin `website`, her account, and the website's address as its
container, so the list shows it as from that website and she can find it by that
name. The website never names the source: it is the page she was on when she
tapped Save. Grace takes the file only from its own finished download, and only
when exactly one matches the name and the time; then the tablet's own copy in
Downloads is removed, so there is one. A file that is refused or not kept stays
in the tablet's Downloads.

```quint
pure val websiteOrigin: str = "website"
pure def websiteFile(capture: DeviceCapture, website: str): SavedFile =
  { ...captureFile(capture), origin: websiteOrigin, container: website }
pure def lawAWebsiteFileKeepsItsWebsite(capture: DeviceCapture, website: str): bool =
  val file = websiteFile(capture, website)
  (validFile(captureFile(capture)) and website != "") implies
    (validFile(file) and file.origin == websiteOrigin and file.container == website and
      file.sourceRef == capture.captureId and file.name == capture.name and file.pages == capture.pages)
pure val websiteValues = Set("", "https://clinic.example")
```

### A scan is one paper made of the pages she photographed, in order

Scan a paper, in Documents, opens the camera for the first page. The photo is cut
to the paper's edges, with a little room left around them, where those are plain
and straight. It is kept whole where they are not plain or the paper lies tilted
or at an angle, so no corner of the paper is cut away; Grace does not straighten
a tilted page. The page is made easier to read. She sees each page before it
counts, with Bigger and Smaller beside it: Keep this page adds it at the end, and Take it again
replaces it. Then she adds another page, up to twenty, or saves the paper.
Saving makes one PDF of the pages she kept, in the order she kept them, and
writes it once like any other file, as a scan. Until then nothing is in
Documents. The page she is on shows only in Documents: she can look at her
photos and come back to it. Cancel, closing Documents and a restart drop every
page and a paper made from them that was not saved, so no photo of a paper is
left behind; a save that failed keeps the pages for another try. The pages and the paper stay on the tablet.

```quint
type PaperScan = { kept: List[str], shown: str }
pure val noScan: PaperScan = { kept: List(), shown: "" }
pure val mostScanPages: int = 20
pure def scanOpen(scan: PaperScan): bool = scan.shown != "" or scan.kept.length() > 0
pure def takesPage(scan: PaperScan): bool = scan.kept.length() < mostScanPages
pure def pagePhotographed(scan: PaperScan, photo: str): PaperScan =
  if (takesPage(scan)) { ...scan, shown: photo } else scan
pure def pageKept(scan: PaperScan): PaperScan =
  if (scan.shown == "") scan else { kept: scan.kept.concat(List(scan.shown)), shown: "" }
pure def savesScan(scan: PaperScan): bool = scan.shown == "" and scan.kept.length() > 0
pure def isScanOf(scan: PaperScan, file: SavedFile): bool =
  savesScan(scan) and file.kind == Scan and file.pages == scan.kept.length()
pure def lawAPhotographedPageCountsOnlyOnceKept(scan: PaperScan, photo: str): bool =
  pagePhotographed(scan, photo).kept == scan.kept and
  (scan.shown != "" implies
    (pageKept(scan).kept.length() == scan.kept.length() + 1 and pageKept(scan).shown == "" and
      pageKept(scan).kept.nthOr(scan.kept.length(), "") == scan.shown))
pure def lawAPaperIsSavedOnlyFromKeptPages(scan: PaperScan): bool =
  savesScan(scan) implies (scanOpen(scan) and pageKept(scan) == scan)
pure val scanValues = Set(noScan, { kept: List(), shown: "page-1" }, { kept: List("page-1"), shown: "" },
  { kept: List("page-1"), shown: "page-2" }, { kept: List("page-1", "page-2"), shown: "" })
pure val photoValues = Set("page-1", "page-3")
```

### A file that cannot be added says why in one plain line

Adding a file either saves it or says why not, once, in words with nothing
technical in them. A file may be 20 MB. The library may hold 4 GB of photos
and papers, however many there are, counting one held for Undo, and it always
leaves the tablet 500 MB free. A paper locked with a password, a kind of file
Grace does not keep and a damaged file each have their own line, and so do a
camera she may not use and a tablet with none. Any other failure says to try
again. When she backs out of the camera or the picker nothing is said, because
nothing went wrong. A refused file is never listed, changes nothing already
saved and leaves no bytes behind. The line goes when she closes it or adds
another file. Saving from an email or a hosted attachment uses the same lines.
Email has a smaller limit of its own, 8 MB for a hosted message, and an
attachment past it offers no Save. In a web browser the library holds 250
files, and a full one says the same as a full tablet.

```quint
type FileRefusal = { owner: str, generation: int, reason: FileFeedback }
pure def isRefusal(feedback: FileFeedback): bool =
  feedback == TooLarge or feedback == LibraryFull or feedback == StorageFull or feedback == NotSupported or
  feedback == LockedPaper or feedback == DamagedFile or feedback == CameraRefused or feedback == NoCamera or feedback == AddFailed
pure def refusalLine(feedback: FileFeedback): str =
  if (feedback == TooLarge) "This file can’t be added because it is over 20 MB."
  else if (feedback == LibraryFull) "This file can’t be added until you delete some photos or papers you don’t need."
  else if (feedback == StorageFull) "This file can’t be added because the tablet is almost full. Delete something you don’t need, then try again."
  else if (feedback == NotSupported) "This kind of file can’t be added. Grace keeps photos and PDF papers."
  else if (feedback == LockedPaper) "This paper can’t be added because it is locked with a password."
  else if (feedback == DamagedFile) "This file can’t be added because it is damaged."
  else if (feedback == CameraRefused) "Grace can’t use the camera yet. Turn on Camera for Grace in the tablet’s settings."
  else if (feedback == NoCamera) "Grace can’t find a camera on this tablet. You can add a saved photo instead."
  else if (feedback == AddFailed) "This file couldn’t be added. Please try again."
  else ""
pure def canRefuseFile(f: Files, fileRefusal: FileRefusal, by: FileActor): bool =
  by == FileHost and f.loaded and f.pending == NoFileOperation and fileRefusal.owner == f.owner and
  fileRefusal.generation == f.generation and isRefusal(fileRefusal.reason)
pure def refuseFile(f: Files, fileRefusal: FileRefusal, by: FileActor): Files = { ...f, feedback: fileRefusal.reason }
pure def canDismissRefusal(f: Files, by: FileActor): bool =
  (by == FileUser or by == FileHost) and isRefusal(f.feedback)
pure def dismissRefusal(f: Files, by: FileActor): Files = { ...f, feedback: NoFileFeedback }
pure def lawEveryRefusalSaysWhy(feedback: FileFeedback): bool = isRefusal(feedback) iff refusalLine(feedback) != ""
pure def sometimesFileRefused(f: Files): bool = isRefusal(f.feedback)
pure val fileRefusalValues = Set(
  { owner: "owner", generation: 1, reason: LockedPaper },
  { owner: "owner", generation: 1, reason: TooLarge },
  { owner: "owner", generation: 1, reason: FilesSaved },
  { owner: "owner", generation: 2, reason: StorageFull },
  { owner: "other", generation: 1, reason: DamagedFile })
pure val eval_witness_sometimesFileRefused = (
  ("openFiles", "owner", Documents, FileUser),
  ("loadCatalog", { owner: "owner", generation: 1, entries: List(samplePhoto, sampleOtherPhoto, samplePdf), damaged: 0, succeeded: true, evidence: "catalog" }, FileStore),
  ("refuseFile", { owner: "owner", generation: 1, reason: LockedPaper }, FileHost)
)
pure val eval_witness_canDismissRefusal = (
  ("openFiles", "owner", Documents, FileUser),
  ("loadCatalog", { owner: "owner", generation: 1, entries: List(samplePhoto, sampleOtherPhoto, samplePdf), damaged: 0, succeeded: true, evidence: "catalog" }, FileStore),
  ("refuseFile", { owner: "owner", generation: 1, reason: LockedPaper }, FileHost),
  ("dismissRefusal", FileUser)
)
```

### Delete takes the photo or paper away at once, with Undo, and does not delete its source email

Delete in a photo's or a paper's viewer is her choice; there is no
confirmation question. The file stays until the store acknowledges its
removal; then the notice says "Photo deleted · Undo" or "Document deleted ·
Undo". Behind that notice the store holds the file's own bytes, out of every
list, search, preview and card. Undo asks the store to put those same bytes
back, under the same identity, name and saved time, and only the store's
answer brings the file back. It returns to its place by date among the
others, newest first. When the store cannot, the notice says "This
photo couldn’t be brought back" or "This document couldn’t be brought back",
never that it is back, and still offers Undo. Deleting and undoing copy no
file bytes and a held file keeps its place in the library's limit, so both
work on a full tablet.

The hold ends for good when the notice leaves by itself after the ten seconds
every notice has ([Notices](./notices.md)), or sooner when she closes it, does
anything else in Photos or Documents, or leaves them. The notice of a failed
Undo has its own ten seconds. A restart ends the hold too, and brings nothing
back. An Undo she has already tapped is finished even when she leaves at once.
When the hold ends the store erases the bytes and every small picture made
from them, and an erase that was cut short is finished the next time the store
starts or opens.

The family vault's copy of a paper goes when the hold ends, not at Delete, so
Undo never leaves the family without it. A restart, a sign-out or a change of
account while Undo is offered leaves that copy where it is, and so does
leaving before the store has answered the Delete or the Undo.

A delete the store could not finish keeps the file and allows Retry. There is
no folder manager, trash manager or editing surface.
Deleting the local copy does not delete its source message, revoke a sent
attachment or alter transaction evidence. A later deliberate Save may import
the source again.

```quint
pure def canDeleteFile(f: Files, id: str, generation: int, by: FileActor): bool =
  by == FileUser and f.opened and f.loaded and f.pending == NoFileOperation and f.selected != "" and
  id == f.selected and generation == f.generation and fileAt(f, f.selected).kind != Video
pure def deleteFile(f: Files, id: str, generation: int, by: FileActor): FilesResult = {
  state: { ...f, pending: DeletingFile, pendingId: f.selected, generation: f.generation + 1, feedback: NoFileFeedback },
  out: List(RemoveFile({ owner: f.owner, generation: f.generation + 1, id: f.selected }))
}
pure def canUndoDelete(f: Files, by: FileActor): bool =
  by == FileUser and f.loaded and f.pending == NoFileOperation and
  (f.feedback == FileDeleted or f.feedback == UndoFailed) and
  validFile(f.removed) and not(hasFile(f, f.removed.id)) and compatibleImport(f, List(f.removed))
pure def undoDelete(f: Files, by: FileActor): FilesResult = {
  state: { ...f, pending: RestoringFile, pendingFiles: List(f.removed), generation: f.generation + 1, feedback: NoFileFeedback },
  out: List(RestoreFile({ owner: f.owner, generation: f.generation + 1, file: f.removed }))
}
pure def canForgetDeleted(f: Files, by: FileActor): bool =
  (by == FileUser or by == FileHost) and f.pending == NoFileOperation and f.removed.id != ""
pure def forgetDeleted(f: Files, by: FileActor): FilesResult = {
  state: { ...f, removed: emptyFile,
    feedback: if (f.feedback == FileDeleted or f.feedback == UndoFailed) NoFileFeedback else f.feedback },
  out: List(ForgetFile({ owner: f.owner, id: f.removed.id }))
}
pure def stepOnlyAcknowledgedWritesChangeLibrary(before: Files, via: str, after: Files): bool =
  (via != "loadCatalog" and via != "writeResult" and via != "restartFiles") implies after.entries == before.entries
pure def stepUndoBringsBackWhatWasDeleted(before: Files, via: str, after: Files): bool =
  (via == "writeResult" and after.feedback == DeleteUndone) implies before.pendingFiles.every(p => hasFile(after, p.id))
pure def stepUndoPutsItBackInDateOrder(before: Files, via: str, after: Files): bool =
  (via == "writeResult" and after.feedback == DeleteUndone) implies after.entries == newestFirst(after.entries)
pure def stepAFailedUndoKeepsTheHeldFile(before: Files, via: str, after: Files): bool =
  (via == "writeResult" and after.feedback == UndoFailed) implies after.removed == before.removed
pure def stepAForgottenFileCannotComeBack(before: Files, via: str, after: Files): bool =
  via == "forgetDeleted" implies not(canUndoDelete(after, FileUser))
pure def sometimesDeletedPhoto(f: Files): bool = f.feedback == FileDeleted and f.removed.kind == Photo
pure def sometimesDeletedDocument(f: Files): bool = f.feedback == FileDeleted and isPaged(f.removed.kind)
pure def sometimesDeleteUndone(f: Files): bool = f.feedback == DeleteUndone
pure def sometimesUndoFailed(f: Files): bool = f.feedback == UndoFailed
pure val eval_witness_sometimesDeleteUndone = (
  ("openFiles", "owner", Photos, FileUser),
  ("loadCatalog", { owner: "owner", generation: 1, entries: List(samplePhoto, sampleOtherPhoto, samplePdf), damaged: 0, succeeded: true, evidence: "catalog" }, FileStore),
  ("openFile", "photo", FileUser),
  ("contentResult", { owner: "owner", generation: 2, id: "photo", succeeded: true, evidence: "read" }, FileHost),
  ("deleteFile", "photo", 2, FileUser),
  ("writeResult", { owner: "owner", generation: 3, id: "photo", succeeded: true, evidence: "stored" }, FileStore),
  ("undoDelete", FileUser),
  ("writeResult", { owner: "owner", generation: 4, id: "", succeeded: true, evidence: "restored" }, FileStore)
)
pure val eval_witness_sometimesUndoFailed = (
  ("openFiles", "owner", Photos, FileUser),
  ("loadCatalog", { owner: "owner", generation: 1, entries: List(samplePhoto, sampleOtherPhoto, samplePdf), damaged: 0, succeeded: true, evidence: "catalog" }, FileStore),
  ("openFile", "photo", FileUser),
  ("contentResult", { owner: "owner", generation: 2, id: "photo", succeeded: true, evidence: "read" }, FileHost),
  ("deleteFile", "photo", 2, FileUser),
  ("writeResult", { owner: "owner", generation: 3, id: "photo", succeeded: true, evidence: "stored" }, FileStore),
  ("undoDelete", FileUser),
  ("writeResult", { owner: "owner", generation: 4, id: "", succeeded: false, evidence: "" }, FileStore)
)
pure val eval_witness_canForgetDeleted = (
  ("openFiles", "owner", Photos, FileUser),
  ("loadCatalog", { owner: "owner", generation: 1, entries: List(samplePhoto, sampleOtherPhoto, samplePdf), damaged: 0, succeeded: true, evidence: "catalog" }, FileStore),
  ("openFile", "photo", FileUser),
  ("contentResult", { owner: "owner", generation: 2, id: "photo", succeeded: true, evidence: "read" }, FileHost),
  ("deleteFile", "photo", 2, FileUser),
  ("writeResult", { owner: "owner", generation: 3, id: "photo", succeeded: true, evidence: "stored" }, FileStore),
  ("forgetDeleted", FileHost)
)
```

### Sending a photo or a paper to family says Sent only once their phone has it

Share offers one face for each person in the care circle whose phone is
paired. Her tap on a face sends the exact open photo or paper to that
person's Companion: "Sending to Susan…" until the Companion's receipt for
that file reaches the tablet, then "Sent to Susan", or "Couldn't send to
Susan · Try again" when it failed. Sending a paper to Susan is the only way
a tablet paper reaches the family vault; from then on its row says "Susan can
see this", as a paper from the vault says "From Susan".

A family phone cannot yet fetch a file or report that it has one. Until it
can, Share says "Grace can’t send photos or papers to a family phone yet." and
offers no family member, nothing is uploaded, and no send counts as Sent.

```quint
type FamilyReceipt = { owner: str, generation: int, id: str, member: str, succeeded: bool, evidence: str }
pure def canSendToFamily(f: Files, id: str, generation: int, member: str, by: FileActor): bool =
  by == FileUser and f.opened and f.contentReady and f.pending == NoFileOperation and member != "" and
  id == f.selected and generation == f.generation and fileAt(f, f.selected).kind != Video
pure def sendToFamily(f: Files, id: str, generation: int, member: str, by: FileActor): FilesResult = {
  state: { ...f, pending: SendingToFamily, pendingId: f.selected, sendingTo: member, generation: f.generation + 1,
    feedback: NoFileFeedback },
  out: List(SendToFamily({ owner: f.owner, generation: f.generation + 1, file: fileAt(f, f.selected), member: member }))
}
pure def canFamilyReceived(f: Files, familyReceipt: FamilyReceipt, by: FileActor): bool =
  by == FileHost and f.pending == SendingToFamily and familyReceipt.owner == f.owner and
  familyReceipt.generation == f.generation and familyReceipt.id == f.pendingId and familyReceipt.member == f.sendingTo and
  (familyReceipt.succeeded implies familyReceipt.evidence != "")
pure def familyReceived(f: Files, familyReceipt: FamilyReceipt, by: FileActor): Files =
  { ...f, pending: NoFileOperation, pendingId: "",
    sent: if (familyReceipt.succeeded and not(f.sent.includes(f.pendingId))) f.sent.append(f.pendingId) else f.sent,
    feedback: if (familyReceipt.succeeded) SentToFamily else SendFailed }
type MemberLine = { member: str }
type ShareLine = NoShareLine | SendingTo(MemberLine) | SentTo(MemberLine) | CouldNotSendTo(MemberLine)
pure def shareLine(f: Files): ShareLine =
  if (f.pending == SendingToFamily) SendingTo({ member: f.sendingTo })
  else if (f.feedback == SentToFamily) SentTo({ member: f.sendingTo })
  else if (f.feedback == SendFailed) CouldNotSendTo({ member: f.sendingTo })
  else NoShareLine
type FamilyMark = NoFamilyMark | FromFamily(MemberLine) | FamilyCanSee
pure def familyMark(f: Files, file: SavedFile): FamilyMark =
  if (file.origin == familyVaultOrigin or file.origin == companionOrigin) FromFamily({ member: file.account })
  else if (f.sent.includes(file.id)) FamilyCanSee
  else NoFamilyMark
pure def stepSentOnlyOnTheirReceipt(before: Files, via: str, after: Files): bool =
  ((after.feedback == SentToFamily and before.feedback != SentToFamily) or after.sent != before.sent) implies
    via == "familyReceived"
pure def sometimesSending(f: Files): bool = f.pending == SendingToFamily
pure def sometimesSentToSusan(f: Files): bool = f.feedback == SentToFamily
pure def sometimesSendFailed(f: Files): bool = f.feedback == SendFailed
```

### Email it to someone else opens a draft without sending it

After the faces, Share's "Email it to someone else" uses the exact selected,
readable local photo and opens Email's recipient chooser with that
attachment. Recipient choice, editing, review and explicit Send belong to
Email. This effect contains no recipient or permission to send, so sharing
cannot become silent publication. A photo she took herself can be shared as
any other.

```quint
pure def canSharePhoto(f: Files, id: str, generation: int, by: FileActor): bool =
  by == FileUser and f.opened and f.contentReady and f.pending == NoFileOperation and
  id == f.selected and generation == f.generation and fileAt(f, f.selected).kind == Photo
pure def sharePhoto(f: Files, id: str, generation: int, by: FileActor): FilesResult = {
  state: { ...f, selected: "", contentReady: false, page: 0 },
  out: List(SharePhoto({ owner: f.owner, file: fileAt(f, f.selected) }))
}
```

### Close and restart stop previews without inventing a storage result

Close returns Home and clears the preview while preserving the saved
library and stops a slideshow; it ends any Undo. A loaded library can reopen while a write or
a send finishes; reopening does not change that pending request generation.
Reads are cancelled; a storage operation or a send already dispatched may
finish and report its matching result. Restart discards the view and reloads
the durable catalog on the next open, and keeps which files she has seen and
which she sent to family. The store serializes commits or compares
request versions at commit; a rejected late callback cannot overwrite newer
storage.

```quint
pure def canCloseFiles(f: Files, by: FileActor): bool = by == FileUser and f.opened
pure def closeFiles(f: Files, by: FileActor): Files =
  val reading = f.pending == ReadingCatalog or f.pending == ReadingFile or f.pending == Locating
  { ...f, opened: false, selected: "", contentReady: false, page: 0, slideshow: false, slide: 0,
    feedback: if (f.feedback == FileDeleted or f.feedback == UndoFailed) NoFileFeedback else f.feedback,
    pending: if (reading) NoFileOperation else f.pending, pendingId: if (reading) "" else f.pendingId,
    generation: if (reading) f.generation + 1 else f.generation }
pure def canRestartFiles(f: Files, by: FileActor): bool = by == FileHost and f.owner != ""
pure def restartFiles(f: Files, by: FileActor): Files =
  { ...initial, owner: f.owner, tab: f.tab, generation: f.generation + 1, seen: f.seen, sent: f.sent }
pure def stepOwnerDoesNotChange(before: Files, after: Files): bool = before.owner != "" implies after.owner == before.owner
```

### A surface that hands a library on keeps every library rule

Email and the handoffs between apps change a library only through these
operations, and check the library they return against all of its rules at once.

```quint
pure def validFiles(f: Files): bool =
  alwaysLibraryIdentity(f) and alwaysCatalogValid(f) and alwaysCatalogLoadHasNoStaleView(f) and
  alwaysSelectionExists(f) and alwaysPageInBounds(f) and alwaysPendingFileExists(f) and
  alwaysMatchesExist(f) and alwaysPendingImportValid(f) and alwaysSlideshowOnlyInAnOpenLibrary(f)
```

### Local save, preview, recovery and handoff paths have representative inputs

```quint
pure val samplePhoto: SavedFile = { id: "photo", kind: Photo, name: "Recital.jpg", origin: "https://mail.example", account: "mail-account", container: "message", sourceRef: "attachment-photo", contentRef: "blob-photo", group: "This week", savedAt: 1, pages: 0 }
pure val sampleOtherPhoto: SavedFile = { ...samplePhoto, id: "photo2", sourceRef: "attachment-photo2", contentRef: "blob-photo2" }
pure val samplePdf: SavedFile = { ...samplePhoto, id: "document", kind: Pdf, name: "Visit form.pdf", sourceRef: "attachment-pdf", contentRef: "blob-pdf", pages: 2 }
pure val sampleScan: SavedFile = { ...samplePhoto, id: "scan", kind: Scan, name: "Letter.jpg", origin: "device", sourceRef: "scan", contentRef: "blob-scan", pages: 1 }
pure val sampleFamilyPhoto: SavedFile = { ...samplePhoto, id: "familyPhoto", origin: "companion", account: "susan", container: "share", sourceRef: "share-photo", contentRef: "blob-family" }
pure val sampleVideo: SavedFile = { ...samplePhoto, id: "clip", kind: Video, name: "Garden.mp4", sourceRef: "attachment-clip", contentRef: "blob-clip" }
pure val ownerValues = Set("owner", "other", "")
pure val idValues = Set("photo", "photo2", "document", "scan", "clip", "familyPhoto", "missing", "")
pure val tabValues = Set(Photos, Documents)
pure val directionValues = Set(-1, 1, 0)
pure val queryValues = Set("", "recital", "form", "photos", "missing", "bad")
pure val catalogReportValues = Set(
  { owner: "owner", generation: 1, entries: List(samplePhoto, sampleOtherPhoto, samplePdf), damaged: 0, succeeded: true, evidence: "catalog" },
  { owner: "owner", generation: 1, entries: List(samplePhoto, sampleVideo, sampleScan, samplePdf), damaged: 0, succeeded: true, evidence: "catalog" },
  { owner: "owner", generation: 1, entries: List(sampleFamilyPhoto, samplePhoto, samplePdf), damaged: 2, succeeded: true, evidence: "catalog" },
  { owner: "owner", generation: 1, entries: List(), damaged: 0, succeeded: true, evidence: "empty-catalog" },
  { owner: "owner", generation: 2, entries: List(samplePhoto, samplePdf), damaged: 0, succeeded: true, evidence: "catalog" },
  { owner: "owner", generation: 3, entries: List(samplePhoto, samplePdf), damaged: 0, succeeded: true, evidence: "catalog" },
  { owner: "owner", generation: 1, entries: List(), damaged: 0, succeeded: false, evidence: "" },
  { owner: "other", generation: 1, entries: List(samplePhoto), damaged: 0, succeeded: true, evidence: "catalog" })
pure val fileImportValues = Set(
  { owner: "owner", generation: 1, entries: List(samplePhoto, sampleOtherPhoto), authorization: "save-all-choice" },
  { owner: "owner", generation: 1, entries: List(samplePdf), authorization: "save-choice" },
  { owner: "owner", generation: 1, entries: List(samplePhoto), authorization: "save-choice" },
  { owner: "other", generation: 1, entries: List(samplePhoto), authorization: "save-choice" },
  { owner: "owner", generation: 1, entries: List(samplePhoto), authorization: "" },
  { owner: "owner", generation: 2, entries: List(samplePhoto), authorization: "save-choice" },
  { owner: "owner", generation: 3, entries: List(samplePhoto), authorization: "save-choice" },
  { owner: "owner", generation: 1, entries: List({ ...samplePhoto, contentRef: "different-content" }), authorization: "save-choice" })
pure val fileReceiptValues = Set(
  { owner: "owner", generation: 2, id: "photo", succeeded: true, evidence: "read" },
  { owner: "owner", generation: 2, id: "photo2", succeeded: true, evidence: "read" },
  { owner: "owner", generation: 2, id: "document", succeeded: true, evidence: "read" },
  { owner: "owner", generation: 2, id: "scan", succeeded: true, evidence: "read" },
  { owner: "owner", generation: 2, id: "familyPhoto", succeeded: true, evidence: "read" },
  { owner: "owner", generation: 4, id: "", succeeded: true, evidence: "restored" },
  { owner: "owner", generation: 4, id: "", succeeded: false, evidence: "" },
  { owner: "owner", generation: 2, id: "photo", succeeded: false, evidence: "" },
  { owner: "owner", generation: 2, id: "", succeeded: true, evidence: "saved" },
  { owner: "owner", generation: 2, id: "", succeeded: false, evidence: "" },
  { owner: "owner", generation: 3, id: "photo", succeeded: true, evidence: "stored" },
  { owner: "owner", generation: 3, id: "document", succeeded: true, evidence: "stored" },
  { owner: "owner", generation: 3, id: "photo2", succeeded: true, evidence: "read" },
  { owner: "owner", generation: 3, id: "photo", succeeded: false, evidence: "" },
  { owner: "owner", generation: 4, id: "photo2", succeeded: true, evidence: "read" },
  { owner: "owner", generation: 4, id: "document", succeeded: true, evidence: "read" },
  { owner: "other", generation: 2, id: "photo", succeeded: true, evidence: "wrong-owner" })
pure val locateReportValues = Set(
  { owner: "owner", generation: 2, query: "recital", ids: List("photo") }, { owner: "owner", generation: 2, query: "form", ids: List("document") },
  { owner: "owner", generation: 2, query: "photos", ids: List("photo", "photo2") }, { owner: "owner", generation: 2, query: "missing", ids: List() },
  { owner: "owner", generation: 2, query: "bad", ids: List("missing") }, { owner: "owner", generation: 2, query: "", ids: List() },
  { owner: "owner", generation: 1, query: "recital", ids: List("photo") }, { owner: "other", generation: 2, query: "recital", ids: List("photo") })
pure val memberValues = Set("susan", "")
pure val familyReceiptValues = Set(
  { owner: "owner", generation: 3, id: "photo", member: "susan", succeeded: true, evidence: "companion-receipt" },
  { owner: "owner", generation: 3, id: "document", member: "susan", succeeded: true, evidence: "companion-receipt" },
  { owner: "owner", generation: 3, id: "photo", member: "susan", succeeded: false, evidence: "" },
  { owner: "owner", generation: 4, id: "photo2", member: "susan", succeeded: true, evidence: "companion-receipt" },
  { owner: "owner", generation: 3, id: "photo", member: "david", succeeded: true, evidence: "companion-receipt" },
  { owner: "owner", generation: 3, id: "photo", member: "susan", succeeded: true, evidence: "" })
pure val weight_openFiles = 3
pure val weight_loadCatalog = 5
pure val weight_openFile = 3
pure val weight_contentResult = 4
pure val weight_saveFiles = 3
pure val weight_writeResult = 4
```

### Grace's file search reply action binds only the person-admitted search step

The action carries her words and, when Grace is sure of them, the person who
sent the file, the first and last day it was saved and whether it is a photo,
a video or a paper. She gives days only for a time the tablet does not know by
itself, which is any but today, yesterday, this or last week, month or year and
a month's name, and then leaves the words for that time out. On the tablet
Grace offers the search only when every word and name in it is in what she just
said, and it runs only when she taps it.

```quint
import agentAction.* from "../kinds/agentAction"
pure val findFileAction: AgentAction = { name: "findFile", machine: reflected, does: "findFiles", as: senderName(FileUser), irreversible: false }
```

### Saved files native bridge calls use only GraceFiles and admitted file steps

```quint
import nativeBridge as NB from "../kinds/nativeBridge"
pure val graceFilesOpenCall: NB::NativeCall = { plugin: "GraceFiles", method: "open", does: "openFiles", as: senderName(FileUser), platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesCloseCall: NB::NativeCall = { plugin: "GraceFiles", method: "close", does: "closeFiles", as: senderName(FileUser), platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesListCall: NB::NativeCall = { plugin: "GraceFiles", method: "list", does: "loadCatalog", as: senderName(FileStore), platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesPreviewCall: NB::NativeCall = { plugin: "GraceFiles", method: "preview", does: "contentResult", as: senderName(FileHost), platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesContentCall: NB::NativeCall = { plugin: "GraceFiles", method: "content", does: "contentResult", as: senderName(FileHost), platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesSaveAttachmentsCall: NB::NativeCall = { plugin: "GraceFiles", method: "saveAttachments", does: "writeResult", as: senderName(FileStore), platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesRemoveCall: NB::NativeCall = { plugin: "GraceFiles", method: "remove", does: "writeResult", as: senderName(FileStore), platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesRestoreCall: NB::NativeCall = { plugin: "GraceFiles", method: "restore", does: "writeResult", as: senderName(FileStore), platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesForgetCall: NB::NativeCall = { plugin: "GraceFiles", method: "forget", does: "", as: "", platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesImportDownloadCall: NB::NativeCall = { plugin: "GraceFiles", method: "importDownload", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesScanPageCall: NB::NativeCall = { plugin: "GraceFiles", method: "scanPage", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::Camera, NB::Filesystem), machine: reflected }
pure val graceFilesFinishScanCall: NB::NativeCall = { plugin: "GraceFiles", method: "finishScan", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesCancelScanCall: NB::NativeCall = { plugin: "GraceFiles", method: "cancelScan", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesCaptureCall: NB::NativeCall = { plugin: "GraceFiles", method: "capture", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::Camera, NB::Filesystem), machine: reflected }
pure val graceFilesPickCall: NB::NativeCall = { plugin: "GraceFiles", method: "pick", does: "", as: "", platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesSaveCall: NB::NativeCall = { plugin: "GraceFiles", method: "save", does: "writeResult", as: senderName(FileStore), platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesAttachmentImportCall: NB::NativeCall = { plugin: "GraceFiles", method: "attachmentImport", does: "", as: "", platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesCancelAttachmentImportCall: NB::NativeCall = { plugin: "GraceFiles", method: "cancelAttachmentImport", does: "", as: "", platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesStageAttachmentImportCall: NB::NativeCall = { plugin: "GraceFiles", method: "stageAttachmentImport", does: "", as: "", platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesCommitCall: NB::NativeCall = { plugin: "GraceFiles", method: "commit", does: "writeResult", as: senderName(FileStore), platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesPageTextCall: NB::NativeCall = { plugin: "GraceFiles", method: "pageText", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::Filesystem), machine: reflected }
pure val graceFilesSendingCopyCall: NB::NativeCall = { plugin: "GraceFiles", method: "sendingCopy", does: "", as: "", platforms: Set(NB::Android, NB::Desktop), permissions: Set(NB::Filesystem), machine: reflected }
```
