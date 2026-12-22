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
Back "Documents", Share and Delete, her "Page 1 of 4" with arrows, Read it to
me, and Grace's offer "Not sure what this says? Ask Grace."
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
type SavedFile = {
  id: str, kind: FileKind, name: str, origin: str, account: str, container: str,
  sourceRef: str, contentRef: str, group: str, savedAt: int, pages: int
}
type Files = {
  owner: str, opened: bool, loaded: bool, entries: List[SavedFile], tab: LibraryApp,
  selected: str, contentReady: bool, generation: int, pending: FileOperation,
  pendingId: str, pendingFiles: List[SavedFile], feedback: FileFeedback,
  query: str, matches: List[str], page: int, seen: List[str],
  removed: SavedFile, sendingTo: str, sent: List[str], slideshow: bool, slide: int
}
type FileEffect = LoadLibrary({ owner: str, generation: int }) |
  SearchFiles({ owner: str, generation: int, query: str }) |
  ReadFile({ owner: str, generation: int, file: SavedFile }) |
  StoreFiles({ owner: str, generation: int, files: List[SavedFile] }) |
  RemoveFile({ owner: str, generation: int, id: str }) |
  RestoreFile({ owner: str, generation: int, file: SavedFile }) |
  ForgetFile({ owner: str, id: str }) |
  SharePhoto({ owner: str, file: SavedFile }) |
  SendToFamily({ owner: str, generation: int, file: SavedFile, member: str })
type FilesResult = { state: Files, out: List[FileEffect] }
type CatalogReport = { owner: str, generation: int, entries: List[SavedFile], succeeded: bool, evidence: str }
type FileReceipt = { owner: str, generation: int, id: str, succeeded: bool, evidence: str }
type FileImport = { owner: str, generation: int, entries: List[SavedFile], authorization: str }
type LocateReport = { owner: str, generation: int, query: str, ids: List[str] }
type PhotoCursor = { at: int, found: int }
pure val noPhotoCursor: PhotoCursor = { at: 0, found: -1 }
pure val emptyFile: SavedFile = { id: "", kind: Photo, name: "", origin: "", account: "", container: "", sourceRef: "", contentRef: "", group: "", savedAt: 0, pages: 0 }
pure val initial: Files = { owner: "", opened: false, loaded: false, entries: List(), tab: Photos,
  selected: "", contentReady: false, generation: 0, pending: NoFileOperation, pendingId: "",
  pendingFiles: List(), feedback: NoFileFeedback, query: "", matches: List(), page: 0, seen: List(),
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
pure def alwaysCatalogValid(f: Files): bool = validCatalog(f.entries) and (not(f.loaded) implies f.entries == List())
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
    feedback: if (f.pending == NoFileOperation) NoFileFeedback else f.feedback, query: "", matches: List() },
  out: if (f.loaded) List() else List(LoadLibrary({ owner: owner, generation: f.generation + 1 }))
}
pure def canLoadForSave(f: Files, owner: str, by: FileActor): bool =
  by == FileHost and owner != "" and (f.owner == "" or owner == f.owner) and not(f.loaded) and f.pending == NoFileOperation
pure def loadForSave(f: Files, owner: str, by: FileActor): FilesResult = {
  state: { ...f, owner: owner, pending: ReadingCatalog, generation: f.generation + 1, feedback: NoFileFeedback,
    selected: "", contentReady: false, page: 0, query: "", matches: List() },
  out: List(LoadLibrary({ owner: owner, generation: f.generation + 1 }))
}
pure def canLoadCatalog(f: Files, catalogReport: CatalogReport, by: FileActor): bool =
  by == FileStore and f.pending == ReadingCatalog and catalogReport.owner == f.owner and
  catalogReport.generation == f.generation and
  (catalogReport.succeeded implies catalogReport.evidence != "" and validCatalog(catalogReport.entries))
pure def loadCatalog(f: Files, catalogReport: CatalogReport, by: FileActor): FilesResult =
  val locating = catalogReport.succeeded and f.opened and f.query != ""
  { state: { ...f, loaded: catalogReport.succeeded, entries: if (catalogReport.succeeded) catalogReport.entries else List(),
      pending: if (locating) Locating else NoFileOperation, feedback: if (catalogReport.succeeded) NoFileFeedback else CatalogFailed },
    out: if (locating) List(SearchFiles({ owner: f.owner, generation: f.generation, query: f.query })) else List() }
pure def sometimesLibraryLoaded(f: Files): bool = f.loaded
pure def sometimesCatalogFailure(f: Files): bool = f.feedback == CatalogFailed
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
explicitly authorized content. The retrieval adapter supplies current stable
IDs. A single result highlights the actual row and shows the app it belongs
to, Photos or Documents; multiple
matches ask which item rather than guessing from a repeated name. No match
states that plainly. Finding does not open, share or delete content.
Each explicit find request carries a new generation. A new query replaces the
old request, including while the open app waits for its catalog. A
catalog load for an attachment on a closed library stays separate.
Close cancels the find. A result must match the owner, generation and
exact requested query, so stale retrieval cannot reopen the library or replace the
current answer.

Grace's find opens the library from any screen (`axApply`), so it does not
need Photos or Documents to have been opened first, and it opens whichever of
the two holds the one match. When the library has not been loaded yet, before
its first opening or after a restart, the find opens the library, keeps the
query and reads the catalog for the owner who asked. A
successful load for that same request generation then starts the search with
the kept query; a failed load shows the catalog failure with Retry and searches
nothing.

```quint
pure def canFindFiles(f: Files, owner: str, query: str, by: FileActor): bool =
  by == FileUser and owner != "" and (f.owner == "" or owner == f.owner) and query != "" and
  (f.pending == NoFileOperation or
    (f.loaded and f.pending == Locating) or
    (not(f.loaded) and f.pending == ReadingCatalog and f.opened))
pure def findFiles(f: Files, owner: str, query: str, by: FileActor): FilesResult = {
  state: { ...f, owner: owner, opened: true, selected: "", contentReady: false, page: 0,
    pending: if (f.loaded) Locating else ReadingCatalog,
    query: query, matches: List(), generation: f.generation + 1, feedback: NoFileFeedback },
  out: List(if (f.loaded) SearchFiles({ owner: owner, generation: f.generation + 1, query: query })
    else LoadLibrary({ owner: owner, generation: f.generation + 1 }))
}
pure def lawReplacingAColdFindRefusesItsFirstCatalog(f: Files, owner: str, query: str, catalogReport: CatalogReport): bool =
  not(f.loaded) and f.pending == ReadingCatalog and f.query != "" and
    canFindFiles(f, owner, query, FileUser) and canLoadCatalog(f, catalogReport, FileStore) implies
    not(canLoadCatalog(findFiles(f, owner, query, FileUser).state, catalogReport, FileStore))
pure def canLocate(f: Files, locateReport: LocateReport, by: FileActor): bool =
  by == FileHost and f.loaded and f.opened and f.pending == Locating and locateReport.owner == f.owner and
  locateReport.generation == f.generation and locateReport.query == f.query and
  locateReport.ids.every(id => hasFile(f, id) and locateReport.ids.select(other => other == id).length() == 1)
pure def locate(f: Files, locateReport: LocateReport, by: FileActor): Files =
  { ...f, pending: NoFileOperation, selected: "", contentReady: false, page: 0, matches: locateReport.ids,
    tab: if (locateReport.ids.length() == 1) tabFor(fileAt(f, locateReport.ids.nthOr(0, ""))) else f.tab,
    feedback: if (locateReport.ids.length() == 0) NothingFound else if (locateReport.ids.length() > 1) SeveralMatches else NoFileFeedback }
pure def highlightedFile(f: Files): str = if (f.matches.length() == 1) f.matches.nthOr(0, "") else ""
pure def alwaysMatchesExist(f: Files): bool = f.matches.every(id => hasFile(f, id)) and
  ((f.matches.length() > 0 or f.pending == Locating) implies f.query != "") and
  (f.pending == Locating implies f.opened and f.loaded)
pure def sometimesSeveralMatches(f: Files): bool = f.feedback == SeveralMatches
pure def sometimesNothingFound(f: Files): bool = f.feedback == NothingFound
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
> out loud.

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
  { file: "document", amounts: List("$99.00"), dates: List() })
pure val readingValues = Set({ file: "document", page: 1, amounts: List("$68.40"), dates: List("Dec 15"), quarantined: false },
  { file: "document", page: 1, amounts: List("$68.40"), dates: List("Dec 15"), quarantined: true })
```

### Read it to me reads the page on screen, never a paper set aside or kept for Susan only

Read it to me, the paper viewer's prominent button, reads aloud the page she
is looking at, and Stop ends it. Grace never reads aloud a paper set aside
as suspicious, nor one Susan keeps for herself; Margaret can still open and
look at every paper of her own.

```quint
pure def readAloudPage(f: Files, quarantined: bool, susanOnly: bool): int =
  if (f.contentReady and isPaged(fileAt(f, f.selected).kind) and not(quarantined) and not(susanOnly)) f.page else 0
pure def lawReadsOnlyThePageOnScreen(f: Files, quarantined: bool, susanOnly: bool): bool =
  readAloudPage(f, quarantined, susanOnly) != 0 implies
    (readAloudPage(f, quarantined, susanOnly) == f.page and f.contentReady and not(quarantined) and not(susanOnly))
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
  { ...f, entries: if (not(fileReceipt.succeeded)) f.entries else if (deleting) f.entries.select(e => e.id != f.pendingId) else mergeFiles(f.entries, f.pendingFiles),
    selected: if (deleting) "" else f.selected, contentReady: if (deleting) false else f.contentReady,
    page: if (deleting) 0 else f.page,
    removed: if (deleting) fileAt(f, f.pendingId) else if (restoring) emptyFile else f.removed,
    pending: NoFileOperation, pendingId: "", pendingFiles: List(), query: "", matches: List(),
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
its stable local ID. Its content reference names the captured bytes. Scan a
paper in Documents is such a capture too, saved as a scan with its pages, and
Add a file is such a pick. A photo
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

### Delete takes the photo or paper away at once, with Undo, and does not delete its source email

Delete in a photo's or a paper's viewer is her choice; there is no
confirmation question. The file stays until the store acknowledges its
removal; then the notice says "Photo deleted · Undo" or "Document deleted ·
Undo". Behind that notice the store holds the file's own bytes, out of every
list, search, preview and card. Undo asks the store to put those same bytes
back, under the same identity, name and saved time, and only the store's
answer brings the file back. When the store cannot, the notice says "This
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
  ("loadCatalog", { owner: "owner", generation: 1, entries: List(samplePhoto, sampleOtherPhoto, samplePdf), succeeded: true, evidence: "catalog" }, FileStore),
  ("openFile", "photo", FileUser),
  ("contentResult", { owner: "owner", generation: 2, id: "photo", succeeded: true, evidence: "read" }, FileHost),
  ("deleteFile", "photo", 2, FileUser),
  ("writeResult", { owner: "owner", generation: 3, id: "photo", succeeded: true, evidence: "stored" }, FileStore),
  ("undoDelete", FileUser),
  ("writeResult", { owner: "owner", generation: 4, id: "", succeeded: true, evidence: "restored" }, FileStore)
)
pure val eval_witness_sometimesUndoFailed = (
  ("openFiles", "owner", Photos, FileUser),
  ("loadCatalog", { owner: "owner", generation: 1, entries: List(samplePhoto, sampleOtherPhoto, samplePdf), succeeded: true, evidence: "catalog" }, FileStore),
  ("openFile", "photo", FileUser),
  ("contentResult", { owner: "owner", generation: 2, id: "photo", succeeded: true, evidence: "read" }, FileHost),
  ("deleteFile", "photo", 2, FileUser),
  ("writeResult", { owner: "owner", generation: 3, id: "photo", succeeded: true, evidence: "stored" }, FileStore),
  ("undoDelete", FileUser),
  ("writeResult", { owner: "owner", generation: 4, id: "", succeeded: false, evidence: "" }, FileStore)
)
pure val eval_witness_canForgetDeleted = (
  ("openFiles", "owner", Photos, FileUser),
  ("loadCatalog", { owner: "owner", generation: 1, entries: List(samplePhoto, sampleOtherPhoto, samplePdf), succeeded: true, evidence: "catalog" }, FileStore),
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
  { owner: "owner", generation: 1, entries: List(samplePhoto, sampleOtherPhoto, samplePdf), succeeded: true, evidence: "catalog" },
  { owner: "owner", generation: 1, entries: List(samplePhoto, sampleVideo, sampleScan, samplePdf), succeeded: true, evidence: "catalog" },
  { owner: "owner", generation: 1, entries: List(sampleFamilyPhoto, samplePhoto, samplePdf), succeeded: true, evidence: "catalog" },
  { owner: "owner", generation: 1, entries: List(), succeeded: true, evidence: "empty-catalog" },
  { owner: "owner", generation: 2, entries: List(samplePhoto, samplePdf), succeeded: true, evidence: "catalog" },
  { owner: "owner", generation: 3, entries: List(samplePhoto, samplePdf), succeeded: true, evidence: "catalog" },
  { owner: "owner", generation: 1, entries: List(), succeeded: false, evidence: "" },
  { owner: "other", generation: 1, entries: List(samplePhoto), succeeded: true, evidence: "catalog" })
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
pure val graceFilesCaptureCall: NB::NativeCall = { plugin: "GraceFiles", method: "capture", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::Camera, NB::Filesystem), machine: reflected }
```
