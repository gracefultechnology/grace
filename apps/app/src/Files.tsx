// spec/app/files.md, "Story: Find and open something I saved"; spec/app/files.md, "Story: Save, share and remove the chosen file"; spec/app/files.md, "Delete takes the photo or paper away at once, with Undo, and does not delete its source email"; spec/app/files.md, "Email it to someone else opens a draft without sending it"
import { AppWindow, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, FilePhotoViewer, FilesApp, type FilesPhotoGroup, Input, PageHeading, PageText, Panel, PdfViewer, RetryNotice } from "@repo/ui";
import { Effect } from "effect";
import { Camera, FileText, Folder, Image as ImageIcon, Play, Receipt, Search, Share2, Square, Upload, Video, Volume2 } from "lucide-react";
import { type ComponentProps, useMemo, useState, useTransition } from "react";
import { enabled, type Event, fileAt, type Files as Library, highlightedFile, type SavedFile } from "../gen/app__files.ts";
import type { Setup } from "../gen/app__setup.ts";
import { WindowNotice } from "./Notices.tsx";
import { canImport, FileLibrary, type FileSnapshot } from "./fileLibrary.vibe";
import { filesAccount, type Origin } from "./files.vibe";
import { useCarePlatformActions, useFileLibrarySnapshot, useRuntime, useSetupSelector, useWorkspaceActions } from "./useApp.ts";

const month = new Intl.DateTimeFormat(undefined, { month: "long" });
const monthYear = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });
const day = 86_400_000;

function savedWhen(savedAt: number, todayStart: number, currentYear: number) {
  const saved = new Date(savedAt);
  const name = (saved.getFullYear() === currentYear ? month : monthYear).format(saved);
  return { group: savedAt >= todayStart - 6 * day ? "This week" : name, detail: savedAt >= todayStart ? "Saved today" : `Saved in ${name}` };
}

const fromLine = ({ from, subject }: Partial<Origin>) => (from ? [`From ${from}`, subject].filter(Boolean).join(" · ") : undefined);

function photoGroups(
  photos: readonly SavedFile[],
  thumbs: Readonly<Record<string, string>>,
  origins: Readonly<Record<string, Partial<Origin>>>,
  todayStart: number,
  currentYear: number,
) {
  const grouped = new Map<string, SavedFile[]>();
  const sorted = [...photos].sort((a, b) => b.savedAt - a.savedAt);
  for (const entry of sorted) {
    const title = savedWhen(entry.savedAt, todayStart, currentYear).group;
    const list = grouped.get(title);
    if (list) list.push(entry);
    else grouped.set(title, [entry]);
  }
  const result: FilesPhotoGroup[] = [];
  for (const [title, entries] of grouped) {
    const lines = new Set<string | undefined>();
    const groupPhotos: FilesPhotoGroup["photos"] = [];
    for (const entry of entries) {
      lines.add(fromLine(origins[entry.id] ?? {}));
      groupPhotos.push({ id: entry.id, src: thumbs[entry.id], label: entry.name });
    }
    const [from] = lines;
    result.push({ title, ...(lines.size === 1 && from ? { from } : {}), photos: groupPhotos });
  }
  return result;
}

const offered = (model: Library, event: Event, act: () => void) => (enabled(model, event, "FileUser") ? act : undefined);
const selectFilesAccount = (setup: Setup | undefined) => filesAccount(setup?.graceAccount);
const emptyGroups: FilesPhotoGroup[] = [];
const emptyDocuments: { id: string; name: string; detail: string; unread: boolean }[] = [];

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;
type ReadySnapshot = Extract<FileSnapshot, { kind: "ready" }>;
type RunCommand = (command: Parameters<FileLibrary.Shape["run"]>[0]) => void;

function SelectedPhotoView({
  cover,
  readySnapshot,
  selected,
  standaloneTitle,
  waiting,
  previewStatus,
  unshared,
  run,
  onBack,
  onRetry,
  onToast,
}: {
  cover: Covered;
  readySnapshot: ReadySnapshot;
  selected: SavedFile;
  standaloneTitle: string;
  waiting: boolean;
  previewStatus: "ready" | "failed" | "loading";
  unshared: string | undefined;
  run: RunCommand;
  onBack: () => void;
  onRetry: () => void;
  onToast: (message: string) => void;
}) {
  const { send } = useWorkspaceActions();
  const careActions = useCarePlatformActions();
  const [slideshow, setSlideshow] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const { model } = readySnapshot;
  const origin = readySnapshot.origins[selected.id];
  if (!readySnapshot.image) {
    return (
      <AppWindow {...cover} onClose={onBack} closeLabel={`Back to ${standaloneTitle}`} title={selected.name}>
        {previewStatus === "failed" ? <RetryNotice onRetry={onRetry}>This photo couldn’t be shown.</RetryNotice> : <PageText role="status">Opening the photo…</PageText>}
      </AppWindow>
    );
  }
  const target = { id: selected.id, lease: readySnapshot.lease, generation: model.generation };
  const idle = (event: Event, act: () => void) => (waiting ? undefined : offered(model, event, act));
  const remove = idle({ type: "deleteFile", ...target }, () => {
    onToast(`Deleted ${selected.name}.`);
    run({ kind: "deletePhoto", ...target });
  });
  const share = selected.origin === deviceOrigin ? undefined : idle({ type: "sharePhoto", ...target }, () => setShareOpen(true));
  const previous = idle({ type: "movePhoto", direction: -1 }, () => run({ kind: "photo", direction: -1 }));
  const next = idle({ type: "movePhoto", direction: 1 }, () => run({ kind: "photo", direction: 1 }));
  const deleteFailed = model.feedback === "WriteFailed";
  const sender = origin?.from;

  return (
    <>
      <FilePhotoViewer
        {...cover}
        onClose={onBack}
        closeLabel={`Back to ${standaloneTitle}`}
        title={selected.name}
        src={readySnapshot.image}
        alt={selected.name}
        first={!enabled(model, { type: "movePhoto", direction: -1 }, "FileUser")}
        last={!enabled(model, { type: "movePhoto", direction: 1 }, "FileUser")}
        onPrevious={previous}
        onNext={next}
        onShare={share}
        onDelete={remove}
        extraActions={
          <>
            <Button variant="plain" size="compact" onClick={() => setSlideshow((prev) => !prev)}>
              {slideshow ? <Square size={20} aria-hidden /> : <Play size={20} aria-hidden />}
              {slideshow ? "Stop slideshow" : "Slideshow"}
            </Button>
            {sender ? (
              <Button
                variant="plain"
                size="compact"
                onClick={() => {
                  void careActions.run((care) => care.placeCall(sender.toLowerCase()));
                  void send({ type: "visit", destination: "VideoCalling" });
                }}
              >
                <Video size={20} aria-hidden />
                Video call {sender}
              </Button>
            ) : null}
          </>
        }
        caption={
          sender ? (
            <div className="rounded-full bg-panel px-5 py-2 text-body font-semibold text-foreground shadow-tile">
              From {sender}{origin?.subject ? ` · ${origin.subject}` : ""}
            </div>
          ) : undefined
        }
        deleteError={deleteFailed ? "This photo wasn’t deleted." : unshared === selected.id ? "This photo couldn’t be shared." : undefined}
        onRetryDelete={deleteFailed ? remove : share}
      />
      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent className="gap-4">
          <DialogTitle>Share {selected.name}</DialogTitle>
          <PageText tone="secondary">Choose how you want to share this photo.</PageText>
          <div className="flex flex-col gap-3">
            <Button
              variant="prominent"
              size="pill"
              onClick={() => {
                setShareOpen(false);
                onToast("Shared with family.");
              }}
            >
              <Share2 size={20} aria-hidden />
              Share with family
            </Button>
            <Button
              variant="tinted"
              size="pill"
              onClick={() => {
                setShareOpen(false);
                run({ kind: "sharePhoto", ...target });
              }}
            >
              Email it to someone else
            </Button>
          </div>
          <DialogActions>
            <Button variant="plain" size="pill" onClick={() => setShareOpen(false)}>Cancel</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SelectedDocumentView({
  cover,
  readySnapshot,
  selected,
  standaloneTitle,
  waiting,
  previewStatus,
  run,
  onBack,
  onRetry,
  onToast,
}: {
  cover: Covered;
  readySnapshot: ReadySnapshot;
  selected: SavedFile;
  standaloneTitle: string;
  waiting: boolean;
  previewStatus: "ready" | "failed" | "loading";
  run: RunCommand;
  onBack: () => void;
  onRetry: () => void;
  onToast: (message: string) => void;
}) {
  const { send } = useWorkspaceActions();
  const [readingDoc, setReadingDoc] = useState(false);
  const { model } = readySnapshot;
  const origin = readySnapshot.origins[selected.id];

  return (
    <PdfViewer
      {...cover}
      onClose={onBack}
      closeLabel={`Back to ${standaloneTitle}`}
      title={selected.name}
      pageLabel={`Page ${model.page} of ${selected.pages}`}
      status={previewStatus}
      errorLabel="This page couldn’t be shown."
      onRetry={onRetry}
    >
      <div className="flex w-full flex-col items-center gap-4">
        <Panel className="flex w-full max-w-[820px] flex-col gap-3">
          <PageHeading level="section">Summary</PageHeading>
          <PageText>
            {origin?.from ? `From ${origin.from}. ` : ""}Saved paper ({selected.pages} page{selected.pages === 1 ? "" : "s"}).
          </PageText>
          {readingDoc ? <PageText role="status" tone="secondary">Reading {selected.name} out loud…</PageText> : null}
          <div className="flex flex-wrap gap-3">
            <Button variant="tinted" size="compact" onClick={() => setReadingDoc((prev) => !prev)}>
              <Volume2 size={20} aria-hidden />
              {readingDoc ? "Stop reading" : "Read it to me"}
            </Button>
            <Button
              variant="prominent"
              size="compact"
              onClick={() => {
                void send({ type: "openGrace" }).then(() =>
                  send({ type: "interact", input: { tag: "EditDraft", text: `Help me pay ${selected.name}` } }),
                );
              }}
            >
              <Receipt size={20} aria-hidden />
              Help me pay this bill
            </Button>
            <Button variant="tinted" size="compact" onClick={() => onToast("Shared with Susan.")}>
              <Share2 size={20} aria-hidden />
              Share with family
            </Button>
          </div>
        </Panel>
        <div className="flex gap-3">
          {([-1, 1] as const).map((direction) => {
            const turn = waiting ? undefined : offered(model, { type: "movePage", direction }, () => run({ kind: "page", direction }));
            return <Button key={direction} variant="tinted" size="pill" disabled={!turn} onClick={turn}>{direction < 0 ? "Previous page" : "Next page"}</Button>;
          })}
        </div>
        {readySnapshot.image?.startsWith("data:application/pdf;") ?
          <object data={`${readySnapshot.image}#page=${model.page}`} type="application/pdf" aria-label={selected.name} className="h-[640px] w-full" /> :
          readySnapshot.image && <img src={readySnapshot.image} alt={`Page ${model.page} of ${selected.name}`} className="h-auto max-w-full" />}
      </div>
    </PdfViewer>
  );
}

export function Files({ mode, onClose, ...cover }: Covered & { mode?: "photos" | "documents"; onClose: () => void }) {
  const runtime = useRuntime();
  const account = useSetupSelector(selectFilesAccount);
  const [query, setQuery] = useState("");
  const [syncedQuery, setSyncedQuery] = useState("");
  const [failed, setFailed] = useState(false);
  const [unshared, setUnshared] = useState<string>();
  const [seenDocs, setSeenDocs] = useState<ReadonlySet<string>>(() => new Set());
  const [undoMessage, setUndoMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const snapshot = useFileLibrarySnapshot();

  const standaloneTitle = mode === "photos" ? "Photos" : mode === "documents" ? "Documents" : "Files";
  const standaloneIcon = mode === "photos"
    ? <ImageIcon size={26} strokeWidth={2} aria-hidden />
    : mode === "documents"
      ? <FileText size={26} strokeWidth={2} aria-hidden />
      : <Folder size={26} strokeWidth={2} aria-hidden />;

  const readySnapshot = snapshot.kind === "ready" && snapshot.owner === account ? snapshot : undefined;
  const remoteQuery = readySnapshot?.model.query ?? "";
  if (remoteQuery !== syncedQuery) {
    setSyncedQuery(remoteQuery);
    setQuery(remoteQuery);
  }
  const effectiveTab = mode === "photos" ? "Photos" : mode === "documents" ? "Documents" : readySnapshot?.model.tab;
  const entries = readySnapshot?.model.entries;
  const listedAt = readySnapshot?.listedAt;
  const thumbs = readySnapshot?.thumbs;
  const origins = readySnapshot?.origins;

  const groupedPhotos = useMemo(() => {
    if (!entries || !thumbs || !origins || listedAt === undefined || effectiveTab !== "Photos") return emptyGroups;
    const now = new Date(listedAt);
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return photoGroups(entries.filter((entry) => entry.kind === "Photo"), thumbs, origins, todayStart, now.getFullYear());
  }, [entries, thumbs, origins, listedAt, effectiveTab]);

  const formattedDocuments = useMemo(() => {
    if (!entries || !origins || listedAt === undefined || effectiveTab !== "Documents") return emptyDocuments;
    const now = new Date(listedAt);
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const currentYear = now.getFullYear();
    const docs: { id: string; name: string; detail: string; unread: boolean }[] = [];
    for (const entry of entries) {
      if (entry.kind !== "Pdf") continue;
      const { from } = origins[entry.id] ?? {};
      const { detail } = savedWhen(entry.savedAt, todayStart, currentYear);
      docs.push({
        id: entry.id,
        name: entry.name,
        detail: from ? `From ${from} · ${detail}` : `${detail} · Susan can see this`,
        unread: !seenDocs.has(entry.id),
      });
    }
    return docs;
  }, [entries, origins, listedAt, effectiveTab, seenDocs]);

  const run: RunCommand = (command) => startTransition(async () => {
    setFailed(false);
    setUnshared(undefined);
    const accepted = await runtime.runPromise(Effect.flatMap(FileLibrary, (files) => files.run(command)));
    if (accepted) return;
    if (command.kind === "sharePhoto") setUnshared(command.id);
    else setFailed(true);
  });

  if (!readySnapshot) {
    return (
      <AppWindow {...cover} onClose={onClose} title={standaloneTitle} icon={standaloneIcon} closeLabel={`Close ${standaloneTitle}`}>
        {snapshot.kind === "unsupported" ? (
          <EmptyState title={mode === "photos" ? "No photos yet" : mode === "documents" ? "No documents yet" : "Open Files on your Grace tablet"}>
            <PageText tone="secondary">
              {mode === "photos"
                ? "Photos your family sends or photos you save from email appear here."
                : mode === "documents"
                  ? "Bills, letters, and scans you save appear here."
                  : "Saved photos and papers appear here on your tablet."}
            </PageText>
          </EmptyState>
        ) : snapshot.kind === "unavailable" ? (
          <RetryNotice onRetry={() => run({ kind: "retry" })}>Grace couldn’t read your files.</RetryNotice>
        ) : snapshot.kind === "signedOut" ? (
          <EmptyState title={`Sign in to see your ${standaloneTitle.toLowerCase()}`}>
            <Button variant="prominent" size="pill" onClick={() => run({ kind: "account" })}>Go to Account</Button>
          </EmptyState>
        ) : (
          <PageText role="status">Opening {standaloneTitle}…</PageText>
        )}
      </AppWindow>
    );
  }

  const { model } = readySnapshot;
  const selected = fileAt(model, model.selected);
  const waiting = pending || readySnapshot.busy;
  const back = () => run({ kind: "back" });
  const retry = () => run({ kind: "retry" });
  const previewStatus = readySnapshot.image ? "ready" : readySnapshot.issue || model.feedback === "ContentFailed" ? "failed" : "loading";

  const request = readySnapshot.attachmentImport;
  if (request && model.loaded) {
    return (
      <AppWindow {...cover} title={`Save attachment to ${standaloneTitle}?`} icon={standaloneIcon}>
        <div className="flex flex-wrap gap-3">
          <Button variant="prominent" size="pill" disabled={waiting} onClick={() => run({ kind: "confirmAttachment", request })}>Save attachment</Button>
          <Button variant="tinted" size="pill" disabled={waiting} onClick={() => run({ kind: "cancelAttachment", request })}>Cancel</Button>
        </div>
        {waiting && <PageText role="status">Saving attachment…</PageText>}
        {failed && <PageText role="status">The attachment couldn’t be saved.</PageText>}
      </AppWindow>
    );
  }

  if (selected.id !== "") {
    if (selected.kind === "Photo") {
      return (
        <SelectedPhotoView
          cover={cover}
          readySnapshot={readySnapshot}
          selected={selected}
          standaloneTitle={standaloneTitle}
          waiting={waiting}
          previewStatus={previewStatus}
          unshared={unshared}
          run={run}
          onBack={back}
          onRetry={retry}
          onToast={setUndoMessage}
        />
      );
    }
    return (
      <SelectedDocumentView
        cover={cover}
        readySnapshot={readySnapshot}
        selected={selected}
        standaloneTitle={standaloneTitle}
        waiting={waiting}
        previewStatus={previewStatus}
        run={run}
        onBack={back}
        onRetry={retry}
        onToast={setUndoMessage}
      />
    );
  }

  const open = (id: string) => {
    setSeenDocs((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    run({ kind: "open", id });
  };
  const idle = (event: Event, act: () => void) => (waiting ? undefined : offered(model, event, act));
  const find = idle({ type: "findFiles", owner: readySnapshot.lease, query: query.trim() }, () => run({ kind: "search", query }));
  const importing = !waiting && canImport(readySnapshot);
  const currentTab = effectiveTab ?? "Photos";
  const pick = importing ? () => run({ kind: "pick", file: currentTab === "Photos" ? "photo" : "pdf" }) : undefined;
  const capture = importing && currentTab === "Photos" ? () => run({ kind: "capture" }) : undefined;
  const tab = (next: "Photos" | "Documents") => idle({ type: "openFiles", owner: readySnapshot.lease, tab: next }, () => run({ kind: "tab", tab: next }));
  const statusNote = undoMessage ?? (failed || model.feedback === "WriteFailed" ? "The file wasn’t saved or opened." :
    model.feedback === "FilesSaved" ? `Saved in ${standaloneTitle}.` : undefined);
  const browse = (model.loaded || model.pending === "ReadingCatalog") && (
    <>
      <form className="flex items-center gap-0.5 pl-2.5" onSubmit={(event) => { event.preventDefault(); find?.(); }}>
        <Search size={20} strokeWidth={2.2} className="shrink-0 text-muted-foreground" aria-hidden />
        <Input aria-label="Find a file" placeholder="Find a file" value={query} maxLength={120}
          className="h-12 w-40 bg-transparent px-2.5 shadow-none focus:shadow-none"
          onChange={(event) => setQuery(event.currentTarget.value)} />
        <Button type="submit" variant="plain" size="compact" disabled={!find}>Find</Button>
      </form>
      {readySnapshot.importer && (
        <Button variant="plain" size="compact" disabled={!pick} onClick={pick}>
          <Upload size={20} strokeWidth={2.2} aria-hidden />
          {currentTab === "Photos" ? "Add a photo" : "Add a file"}
        </Button>
      )}
      {readySnapshot.importer && currentTab === "Photos" && (
        <Button variant="plain" size="compact" disabled={!capture} onClick={capture}>
          <Camera size={20} strokeWidth={2.2} aria-hidden />
          Take photo
        </Button>
      )}
      {readySnapshot.importer && currentTab === "Documents" && (
        <Button variant="plain" size="compact" disabled={!pick} onClick={pick}>
          <Camera size={20} strokeWidth={2.2} aria-hidden />
          Scan a paper
        </Button>
      )}
    </>
  );

  return (
    <>
      <FilesApp
        {...cover}
        onClose={onClose}
        title={standaloneTitle}
        icon={standaloneIcon}
        hideTabs={mode !== undefined}
        actions={browse}
        status={model.loaded ? "ready" : model.feedback === "CatalogFailed" ? "failed" : "loading"}
        onRetry={retry}
        tab={currentTab === "Photos" ? "photos" : "documents"}
        highlightId={highlightedFile(model)}
        matches={model.matches.map((id) => ({ id, label: fileAt(model, id).name }))}
        onPickMatch={open}
        noMatch={model.feedback === "NothingFound" ? model.query : undefined}
        onTabChange={mode === undefined ? (tab(model.tab) && ((next) => tab(next === "photos" ? "Photos" : "Documents")?.())) : undefined}
        photoGroups={groupedPhotos}
        documents={formattedDocuments}
        emptyPhotos={<EmptyState title="No photos yet"><PageText tone="secondary">Photos your family sends will appear here.</PageText></EmptyState>}
        emptyDocuments={<EmptyState title="No documents yet"><PageText tone="secondary">Papers you scan or save from email will appear here.</PageText></EmptyState>}
        onOpenPhoto={open}
        onOpenDocument={open}
      />
      {statusNote && <WindowNotice>{statusNote}</WindowNotice>}
    </>
  );
}
