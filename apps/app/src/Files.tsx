// spec/app/files.md, "Story: Find and open something I saved"; spec/app/files.md, "Story: Save, share and remove the chosen file"; spec/app/files.md, "Delete takes the photo or paper away at once, with Undo, and does not delete its source email"; spec/app/files.md, "Email it to someone else opens a draft without sending it"
import { personOf, statusOf } from "@repo/shared";
import { AppWindow, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, FilePhotoViewer, FilesApp, type FilesPhotoGroup, Input, PageHeading, PageText, Panel, PdfViewer, RetryNotice } from "@repo/ui";
import { Effect } from "effect";
import { Camera, FileText, Folder, Image as ImageIcon, MessageCircle, Play, Search, Share2, Square, Upload, Video, Volume2 } from "lucide-react";
import { type ComponentProps, useMemo, useState, useTransition } from "react";
import { deviceOrigin, enabled, type Event, familyMark, fileAt, type Files as Library, highlightedFile, isPaged, offersVideoCall, readAloudPage, type SavedFile, shareLine, slidePhoto } from "../gen/app__files.ts";
import type { Setup } from "../gen/app__setup.ts";
import { WindowNotice } from "./Notices.tsx";
import { canImport, FileLibrary, type FileSnapshot } from "./fileLibrary.vibe";
import { filesAccount, type Origin } from "./files.vibe";
import { SpeechActions } from "./graceSpeech.vibe";
import { useCarePlatform, useCarePlatformActions, useFileLibrarySnapshot, useRuntime, useSetupSelector, useWorkspaceActions } from "./useApp.ts";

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

function shareStatusText(model: Library): string | undefined {
  const line = shareLine(model);
  switch (line.tag) {
    case "SendingTo": return `Sending to ${line.member}…`;
    case "SentTo": return `Sent to ${line.member}.`;
    case "CouldNotSendTo": return `Couldn’t send to ${line.member}.`;
    case "NoShareLine": return undefined;
    default: {
      const _exhaustive: never = line;
      return _exhaustive;
    }
  }
}

const offered = (model: Library, event: Event, act: () => void) => (enabled(model, event, "FileUser") ? act : undefined);
const selectFilesAccount = (setup: Setup | undefined) => filesAccount(setup?.graceAccount);
const emptyGroups: FilesPhotoGroup[] = [];
const emptyDocuments: { id: string; name: string; detail: string; unread: boolean }[] = [];

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;
type ReadySnapshot = Extract<FileSnapshot, { kind: "ready" }>;
type RunCommand = (command: Parameters<FileLibrary.Shape["run"]>[0]) => void;

function FamilyShareDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  members,
  onSendMember,
  onEmailOther,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle: string;
  members: readonly { readonly id: string; readonly name: string }[];
  onSendMember: (member: string) => void;
  onEmailOther?: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-4">
        <DialogTitle>{title}</DialogTitle>
        <PageText tone="secondary">{subtitle}</PageText>
        <div className="flex flex-col gap-3">
          {members.map((member) => (
            <Button
              key={member.id}
              variant="prominent"
              size="pill"
              onClick={() => {
                onOpenChange(false);
                onSendMember(member.name);
              }}
            >
              <Share2 size={20} aria-hidden />
              Send to {member.name}
            </Button>
          ))}
          {onEmailOther ? (
            <Button
              variant="tinted"
              size="pill"
              onClick={() => {
                onOpenChange(false);
                onEmailOther();
              }}
            >
              Email it to someone else
            </Button>
          ) : null}
        </div>
        <DialogActions>
          <Button variant="plain" size="pill" onClick={() => onOpenChange(false)}>Cancel</Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

function useFamilyShareTargets() {
  const care = useCarePlatform();
  return useMemo(() => (
    care.circle.knownIds
      .filter((id) => id !== "senior" && statusOf(care.circle, id) === "ActiveMember")
      .map((id) => ({ id, name: personOf(care.circle, id).name }))
      .filter((entry) => entry.name !== "")
  ), [care.circle]);
}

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
}) {
  const { send } = useWorkspaceActions();
  const care = useCarePlatform();
  const careActions = useCarePlatformActions();
  const familyTargets = useFamilyShareTargets();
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
    run({ kind: "deletePhoto", ...target });
  });
  const canEmail = selected.origin !== deviceOrigin && enabled(model, { type: "sharePhoto", ...target }, "FileUser");
  const canSendFamily = familyTargets.length > 0 && enabled(model, { type: "sendToFamily", ...target, member: familyTargets[0].name }, "FileUser");
  const share = !waiting && (canEmail || canSendFamily) ? () => setShareOpen(true) : undefined;
  const previous = idle({ type: "movePhoto", direction: -1 }, () => run({ kind: "photo", direction: -1 }));
  const next = idle({ type: "movePhoto", direction: 1 }, () => run({ kind: "photo", direction: 1 }));
  const deleteFailed = model.feedback === "WriteFailed";
  const sender = origin?.from ?? (selected.origin === "companion" ? selected.account : undefined);
  const canCallSender = offersVideoCall(model, care.remote.callable);
  const shareText = shareStatusText(model);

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
          canCallSender && sender ? (
            <Button
              variant="plain"
              size="compact"
              onClick={() => {
                void careActions.run((svc) => svc.placeCall(selected.account));
                void send({ type: "visit", destination: "VideoCalling" });
              }}
            >
              <Video size={20} aria-hidden />
              Video call {sender}
            </Button>
          ) : undefined
        }
        caption={
          sender || shareText ? (
            <div className="flex flex-col items-center gap-2">
              {sender ? (
                <div className="rounded-full bg-panel px-5 py-2 text-body font-semibold text-foreground shadow-tile">
                  From {sender}{origin?.subject ? ` · ${origin.subject}` : ""}
                </div>
              ) : null}
              {shareText ? <PageText role="status" tone="secondary">{shareText}</PageText> : null}
            </div>
          ) : undefined
        }
        deleteError={deleteFailed ? "This photo wasn’t deleted." : unshared === selected.id ? "This photo couldn’t be shared." : undefined}
        onRetryDelete={deleteFailed ? remove : share}
      />
      <FamilyShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        title={`Share ${selected.name}`}
        subtitle="Choose who should receive this photo."
        members={familyTargets}
        onSendMember={(member) => run({ kind: "sendToFamily", ...target, member })}
        onEmailOther={canEmail ? () => run({ kind: "sharePhoto", ...target }) : undefined}
      />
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
}) {
  const runtime = useRuntime();
  const { send } = useWorkspaceActions();
  const familyTargets = useFamilyShareTargets();
  const [readingDoc, setReadingDoc] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const { model } = readySnapshot;
  const origin = readySnapshot.origins[selected.id];
  const target = { id: selected.id, lease: readySnapshot.lease, generation: model.generation };
  const idle = (event: Event, act: () => void) => (waiting ? undefined : offered(model, event, act));
  const remove = idle({ type: "deleteFile", ...target }, () => {
    run({ kind: "deleteFile", ...target });
  });
  const canSendFamily = familyTargets.length > 0 && enabled(model, { type: "sendToFamily", ...target, member: familyTargets[0].name }, "FileUser");
  const share = !waiting && canSendFamily ? () => setShareOpen(true) : undefined;
  const pageToRead = readAloudPage(model, false, false);
  const shareText = shareStatusText(model);

  const toggleReadAloud = () => {
    if (readingDoc) {
      setReadingDoc(false);
      void runtime.runPromise(Effect.flatMap(SpeechActions, (speech) => speech.stopReadAloud()));
      return;
    }
    if (pageToRead <= 0) return;
    const text = `${selected.name}, page ${pageToRead} of ${selected.pages}.${origin?.from ? ` From ${origin.from}.` : ""}`;
    void runtime.runPromise(Effect.flatMap(SpeechActions, (speech) => speech.readAloud(text))).then((started) => {
      setReadingDoc(started);
    });
  };

  return (
    <>
      <PdfViewer
        {...cover}
        onClose={() => {
          if (readingDoc) {
            setReadingDoc(false);
            void runtime.runPromise(Effect.flatMap(SpeechActions, (speech) => speech.stopReadAloud()));
          }
          onBack();
        }}
        closeLabel={`Back to ${standaloneTitle}`}
        title={selected.name}
        pageLabel={`Page ${model.page} of ${selected.pages}`}
        status={previewStatus}
        errorLabel="This page couldn’t be shown."
        onRetry={onRetry}
        onShare={share}
        onDelete={remove}
      >
        <div className="flex w-full flex-col items-center gap-4">
          <Panel className="flex w-full max-w-[820px] flex-col gap-3">
            <PageHeading level="section">Summary</PageHeading>
            <PageText>
              {origin?.from ? `From ${origin.from}. ` : ""}Saved paper ({selected.pages} page{selected.pages === 1 ? "" : "s"}).
            </PageText>
            {readingDoc ? <PageText role="status" tone="secondary">Reading {selected.name} out loud…</PageText> : null}
            {shareText ? <PageText role="status" tone="secondary">{shareText}</PageText> : null}
            <div className="flex flex-wrap gap-3">
              <Button variant="tinted" size="compact" disabled={pageToRead <= 0 && !readingDoc} onClick={toggleReadAloud}>
                <Volume2 size={20} aria-hidden />
                {readingDoc ? "Stop reading" : "Read it to me"}
              </Button>
              <Button
                variant="prominent"
                size="compact"
                onClick={() => {
                  void send({ type: "openGrace" }).then(() =>
                    send({ type: "interact", input: { tag: "EditDraft", text: `What does ${selected.name} say?` } }),
                  );
                }}
              >
                <MessageCircle size={20} aria-hidden />
                Not sure what this says? Ask Grace.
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
      <FamilyShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        title={`Share ${selected.name}`}
        subtitle="Choose who in your care circle should see this paper."
        members={familyTargets}
        onSendMember={(member) => run({ kind: "sendToFamily", ...target, member })}
      />
    </>
  );
}

function FilesBrowseActions({
  currentTab,
  query,
  setQuery,
  find,
  startSlideshow,
  importer,
  pick,
  capture,
}: {
  currentTab: "Photos" | "Documents";
  query: string;
  setQuery: (next: string) => void;
  find?: () => void;
  startSlideshow?: () => void;
  importer: boolean;
  pick?: () => void;
  capture?: () => void;
}) {
  return (
    <>
      <form className="flex items-center gap-0.5 pl-2.5" onSubmit={(event) => { event.preventDefault(); find?.(); }}>
        <Search size={20} strokeWidth={2.2} className="shrink-0 text-muted-foreground" aria-hidden />
        <Input aria-label="Find a file" placeholder="Find a file" value={query} maxLength={120}
          className="h-12 w-40 bg-transparent px-2.5 shadow-none focus:shadow-none"
          onChange={(event) => setQuery(event.currentTarget.value)} />
        <Button type="submit" variant="plain" size="compact" disabled={!find}>Find</Button>
      </form>
      {currentTab === "Photos" && startSlideshow && (
        <Button variant="plain" size="compact" onClick={startSlideshow}>
          <Play size={20} strokeWidth={2.2} aria-hidden />
          Slideshow
        </Button>
      )}
      {importer && (
        <Button variant="plain" size="compact" disabled={!pick} onClick={pick}>
          <Upload size={20} strokeWidth={2.2} aria-hidden />
          {currentTab === "Photos" ? "Add a photo" : "Add a file"}
        </Button>
      )}
      {importer && currentTab === "Photos" && (
        <Button variant="plain" size="compact" disabled={!capture} onClick={capture}>
          <Camera size={20} strokeWidth={2.2} aria-hidden />
          Take photo
        </Button>
      )}
      {importer && currentTab === "Documents" && (
        <Button variant="plain" size="compact" disabled={!pick} onClick={pick}>
          <Camera size={20} strokeWidth={2.2} aria-hidden />
          Scan a paper
        </Button>
      )}
    </>
  );
}

export function Files({ mode, onClose, ...cover }: Covered & { mode?: "photos" | "documents"; onClose: () => void }) {
  const runtime = useRuntime();
  const account = useSetupSelector(selectFilesAccount);
  const [query, setQuery] = useState("");
  const [syncedQuery, setSyncedQuery] = useState("");
  const [failed, setFailed] = useState(false);
  const [unshared, setUnshared] = useState<string>();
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
  const readyModel = readySnapshot?.model;

  const groupedPhotos = useMemo(() => {
    if (!entries || !thumbs || !origins || listedAt === undefined || effectiveTab !== "Photos") return emptyGroups;
    const now = new Date(listedAt);
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return photoGroups(entries.filter((entry) => entry.kind === "Photo"), thumbs, origins, todayStart, now.getFullYear());
  }, [entries, thumbs, origins, listedAt, effectiveTab]);

  const formattedDocuments = useMemo(() => {
    if (!entries || !origins || !readyModel || listedAt === undefined || effectiveTab !== "Documents") return emptyDocuments;
    const now = new Date(listedAt);
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const currentYear = now.getFullYear();
    const docs: { id: string; name: string; detail: string; unread: boolean }[] = [];
    for (const entry of entries) {
      if (!isPaged(entry.kind)) continue;
      const { from } = origins[entry.id] ?? {};
      const { detail } = savedWhen(entry.savedAt, todayStart, currentYear);
      const mark = familyMark(readyModel, entry);
      const line = mark.tag === "FromFamily"
        ? `From ${mark.member} · ${detail}`
        : mark.tag === "FamilyCanSee"
          ? `${from ? `From ${from} · ` : ""}${detail} · Susan can see this`
          : from
            ? `From ${from} · ${detail}`
            : detail;
      docs.push({
        id: entry.id,
        name: entry.name,
        detail: line,
        unread: !readyModel.seen.includes(entry.id),
      });
    }
    return docs;
  }, [entries, origins, readyModel, listedAt, effectiveTab]);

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

  if (model.slideshow) {
    const currentSlide = slidePhoto(model);
    const slideSrc = readySnapshot.thumbs[currentSlide.id];
    const stop = () => run({ kind: "stopSlideshow" });
    return (
      <AppWindow
        {...cover}
        onClose={stop}
        closeLabel="Stop slideshow"
        title={currentSlide.name || "Slideshow"}
        icon={standaloneIcon}
        actions={
          <Button variant="plain" size="compact" onClick={stop}>
            <Square size={20} aria-hidden />
            Stop slideshow
          </Button>
        }
      >
        <div className="flex h-full flex-col items-center justify-center gap-4" onClick={stop}>
          {slideSrc ? (
            <img src={slideSrc} alt={currentSlide.name} className="max-h-[540px] max-w-[820px] rounded-day object-contain shadow-photo" />
          ) : (
            <PageText role="status">Showing {currentSlide.name}…</PageText>
          )}
          <PageText tone="secondary">Tap anywhere to stop the slideshow.</PageText>
        </div>
      </AppWindow>
    );
  }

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
      />
    );
  }

  const open = (id: string) => run({ kind: "open", id });
  const idle = (event: Event, act: () => void) => (waiting ? undefined : offered(model, event, act));
  const find = idle({ type: "findFiles", owner: readySnapshot.lease, query: query.trim() }, () => run({ kind: "search", query }));
  const startSlideshow = idle({ type: "startSlideshow" }, () => run({ kind: "startSlideshow" }));
  const undoDelete = idle({ type: "undoDelete" }, () => run({ kind: "undoDelete" }));
  const importing = !waiting && canImport(readySnapshot);
  const currentTab = effectiveTab ?? "Photos";
  const pick = importing ? () => run({ kind: "pick", file: currentTab === "Photos" ? "photo" : "pdf" }) : undefined;
  const capture = importing && currentTab === "Photos" ? () => run({ kind: "capture" }) : undefined;
  const tab = (next: "Photos" | "Documents") => idle({ type: "openFiles", owner: readySnapshot.lease, tab: next }, () => run({ kind: "tab", tab: next }));
  const canUndo = model.feedback === "FileDeleted" && undoDelete !== undefined;
  const statusNote = canUndo
    ? undefined
    : shareStatusText(model)
      ?? (failed || model.feedback === "WriteFailed"
        ? "The file wasn’t saved or opened."
        : model.feedback === "FilesSaved"
          ? `Saved in ${standaloneTitle}.`
          : model.feedback === "DeleteUndone"
            ? "Restored."
            : model.feedback === "FileDeleted"
              ? (model.removed.kind === "Photo" ? "Photo deleted." : "Document deleted.")
              : undefined);
  const browse = (model.loaded || model.pending === "ReadingCatalog") && (
    <FilesBrowseActions
      currentTab={currentTab}
      query={query}
      setQuery={setQuery}
      find={find}
      startSlideshow={startSlideshow}
      importer={readySnapshot.importer}
      pick={pick}
      capture={capture}
    />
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
      {canUndo ? (
        <WindowNotice onUndo={undoDelete}>
          {model.removed.kind === "Photo" ? "Photo deleted." : "Document deleted."}
        </WindowNotice>
      ) : statusNote ? (
        <WindowNotice>{statusNote}</WindowNotice>
      ) : null}
    </>
  );
}
