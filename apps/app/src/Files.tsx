// spec/app/files.md, "Story: Find and open something I saved"; spec/app/files.md, "Story: Save, share and remove the chosen file"; spec/app/files.md, "Delete takes the photo or paper away at once, with Undo, and does not delete its source email"; spec/app/files.md, "Email it to someone else opens a draft without sending it"; spec/app/files.md, "Story: Look at my photos and have my papers read to me"
import { personOf, statusOf } from "@repo/shared";
import { AppWindow, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, FilePhotoViewer, FilesApp, type FilesPhotoGroup, Input, PageHeading, PageText, Panel, PdfViewer, RetryNotice } from "@repo/ui";
import { Effect } from "effect";
import { Camera, ChevronRight, FileText, Folder, Image as ImageIcon, MessageCircle, Play, Printer, Receipt, Search, Share2, Square, Upload, Video, Volume2 } from "lucide-react";
import { type ComponentProps, useMemo, useState, useTransition } from "react";
import { enabled, type Event, familyMark, fileAt, type Files as Library, highlightedFile, isPaged, photos as libraryPhotos, type SavedFile, shareLine } from "../gen/app__files.ts";
import type { Setup } from "../gen/app__setup.ts";
import { primaryHelperNameOf, resolveCircleMemberId } from "./carePlatform.vibe";
import { WindowNotice } from "./Notices.tsx";
import { canImport, FileLibrary, type FileSnapshot } from "./fileLibrary.vibe";
import { filesAccount, type Origin } from "./files.vibe";
import { androidHost } from "./surfacePlugin.ts";
import { selectOnline, useCarePlatform, useCarePlatformActions, useFileLibrarySnapshot, useRuntime, useSetupSelector, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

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
  itemName,
  online,
  recipients,
  onSendToMember,
  onEmail,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  itemName: string;
  online: boolean;
  recipients: readonly { readonly id: string; readonly name: string }[];
  onSendToMember: (memberId: string, memberName: string) => void;
  onEmail?: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-4">
        <DialogTitle>Share {itemName}</DialogTitle>
        {!online ? (
          <PageText tone="secondary">Sharing with family needs the internet.</PageText>
        ) : recipients.length === 0 ? (
          <PageText tone="secondary">No family members are connected yet.</PageText>
        ) : (
          <PageText tone="secondary">Choose who you want to share this with.</PageText>
        )}
        <div className="flex flex-col gap-3">
          {recipients.map((member, index) => (
            <Button
              key={member.id}
              variant={index === 0 ? "prominent" : "tinted"}
              size="pill"
              disabled={!online}
              onClick={() => {
                onOpenChange(false);
                onSendToMember(member.id, member.name);
              }}
            >
              <Share2 size={20} aria-hidden />
              Send to {member.name}
            </Button>
          ))}
          {onEmail ? (
            <Button
              variant="tinted"
              size="pill"
              onClick={() => {
                onOpenChange(false);
                onEmail();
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

function activeFamilyRecipients(circle: ReturnType<typeof useCarePlatform>["circle"]) {
  return circle.knownIds
    .filter((id) => id !== "senior" && statusOf(circle, id) === "ActiveMember")
    .map((id) => ({ id, name: personOf(circle, id).name || id }))
    .filter((m) => m.name !== "");
}

function FileItemDialogs({
  fileKind,
  itemName,
  online,
  recipients,
  shareOpen,
  onShareOpenChange,
  confirmDeleteOpen,
  onConfirmDeleteOpenChange,
  onEmail,
  onDelete,
  onSend,
}: {
  fileKind: "photo" | "document";
  itemName: string;
  online: boolean;
  recipients: readonly { readonly id: string; readonly name: string }[];
  shareOpen: boolean;
  onShareOpenChange: (open: boolean) => void;
  confirmDeleteOpen: boolean;
  onConfirmDeleteOpenChange: (open: boolean) => void;
  onEmail?: () => void;
  onDelete?: () => void;
  onSend: (memberId: string, memberName: string) => void;
}) {
  return (
    <>
      <FamilyShareDialog
        open={shareOpen}
        onOpenChange={onShareOpenChange}
        itemName={itemName}
        online={online}
        recipients={recipients}
        onEmail={onEmail}
        onSendToMember={onSend}
      />
      <Dialog open={confirmDeleteOpen} onOpenChange={onConfirmDeleteOpenChange}>
        <DialogContent className="gap-4">
          <DialogTitle>Delete {itemName}?</DialogTitle>
          <PageText tone="secondary">
            {fileKind === "photo"
              ? "This removes the photo from Photos. You can undo right after deleting."
              : "This removes the paper from Documents. You can undo right after deleting."}
          </PageText>
          <DialogActions>
            <Button variant="tinted-warn" size="pill" onClick={onDelete}>
              {fileKind === "photo" ? "Delete photo" : "Delete document"}
            </Button>
            <Button variant="tinted" size="pill" onClick={() => onConfirmDeleteOpenChange(false)}>
              Keep it
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </>
  );
}

type SelectedItemProps = {
  cover: Covered;
  readySnapshot: ReadySnapshot;
  selected: SavedFile;
  standaloneTitle: string;
  waiting: boolean;
  previewStatus: "ready" | "failed" | "loading";
  run: RunCommand;
  onBack: () => void;
  onRetry: () => void;
  onToast: (toast: { message: string; undo?: boolean } | null) => void;
};

function useSelectedFileDialogs(
  fileKind: "photo" | "document",
  readySnapshot: ReadySnapshot,
  selected: SavedFile,
  waiting: boolean,
  run: RunCommand,
  onToast: (toast: { message: string; undo?: boolean } | null) => void,
) {
  const care = useCarePlatform();
  const online = useWorkspaceSelector(selectOnline);
  const [shareOpen, setShareOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const target = { id: selected.id, lease: readySnapshot.lease, generation: readySnapshot.model.generation };
  const deleteAction = waiting ? undefined : offered(readySnapshot.model, { type: "deleteFile", ...target }, () => {
    setConfirmDeleteOpen(false);
    onToast({ message: `Deleted ${selected.name}.`, undo: true });
    run({ kind: "deletePhoto", ...target });
  });
  return {
    care,
    online,
    target,
    deleteAction,
    openShare: () => setShareOpen(true),
    openDelete: () => setConfirmDeleteOpen(true),
    props: {
      fileKind,
      itemName: selected.name,
      online,
      recipients: activeFamilyRecipients(care.circle),
      shareOpen,
      onShareOpenChange: setShareOpen,
      confirmDeleteOpen,
      onConfirmDeleteOpenChange: setConfirmDeleteOpen,
      onDelete: deleteAction,
      onSend: (memberId: string, memberName: string) => {
        onToast({ message: `Sending ${selected.name} to ${memberName}…` });
        run({ kind: "sendToFamily", ...target, member: memberId, name: selected.name, fileKind });
      },
    },
  };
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
  onToast,
}: SelectedItemProps & { unshared: string | undefined }) {
  const { send } = useWorkspaceActions();
  const careActions = useCarePlatformActions();
  const dialogs = useSelectedFileDialogs("photo", readySnapshot, selected, waiting, run, onToast);

  const { model } = readySnapshot;
  const origin = readySnapshot.origins[selected.id];
  const allPhotos = libraryPhotos(model);
  const photoIndex = allPhotos.findIndex((p) => p.id === selected.id);
  const photoTitle = photoIndex >= 0 ? `Photo ${photoIndex + 1} of ${allPhotos.length}` : selected.name;

  if (!readySnapshot.image) {
    return (
      <AppWindow {...cover} onClose={onBack} backLabel={standaloneTitle} onBack={onBack} closeLabel={`Close ${standaloneTitle}`} title={photoTitle}>
        {previewStatus === "failed" ? <RetryNotice onRetry={onRetry}>This photo couldn’t be shown.</RetryNotice> : <PageText role="status">Opening the photo…</PageText>}
      </AppWindow>
    );
  }
  const idle = (event: Event, act: () => void) => (waiting ? undefined : offered(model, event, act));
  const canShareFamily = !waiting && enabled(model, { type: "sendToFamily", ...dialogs.target, member: "primary" }, "FileUser");
  const emailShare = idle({ type: "sharePhoto", ...dialogs.target }, () => run({ kind: "sharePhoto", ...dialogs.target }));
  const share = canShareFamily || emailShare !== undefined ? dialogs.openShare : undefined;
  const previous = idle({ type: "movePhoto", direction: -1 }, () => run({ kind: "photo", direction: -1 }));
  const next = idle({ type: "movePhoto", direction: 1 }, () => run({ kind: "photo", direction: 1 }));
  const deleteFailed = model.feedback === "WriteFailed";
  const sender = origin?.from ?? (selected.origin === "companion" ? selected.account : undefined);
  const resolvedSenderId = sender ? resolveCircleMemberId(dialogs.care.circle, sender) : undefined;
  const shareText = shareStatusText(model);

  return (
    <>
      <FilePhotoViewer
        {...cover}
        onClose={onBack}
        backLabel={standaloneTitle}
        onBack={onBack}
        closeLabel={`Close ${standaloneTitle}`}
        title={photoTitle}
        src={readySnapshot.image}
        alt={selected.name}
        first={!enabled(model, { type: "movePhoto", direction: -1 }, "FileUser")}
        last={!enabled(model, { type: "movePhoto", direction: 1 }, "FileUser")}
        onPrevious={previous}
        onNext={next}
        onShare={share}
        onDelete={dialogs.deleteAction ? dialogs.openDelete : undefined}
        extraActions={
          <>
            <Button
              variant="plain"
              size="compact"
              aria-pressed={model.slideshow}
              onClick={() => run({ kind: model.slideshow ? "stopSlideshow" : "startSlideshow" })}
            >
              {model.slideshow ? <Square size={20} aria-hidden /> : <Play size={20} aria-hidden />}
              {model.slideshow ? "Stop slideshow" : "Slideshow"}
            </Button>
            {dialogs.care.remote.videoCallingEnabled && sender && resolvedSenderId ? (
              <Button
                variant="plain"
                size="compact"
                disabled={!dialogs.online}
                onClick={() => {
                  void careActions.run((service) => service.placeCall(resolvedSenderId));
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
        onRetryDelete={deleteFailed ? dialogs.deleteAction : share}
      />
      <FileItemDialogs {...dialogs.props} onEmail={emailShare} />
    </>
  );
}

const billHintRe = /\b(bill|invoice|statement|due|payment|electric|water|gas|utility|insurance|clinic|hospital|pharmacy|medicare|account)\b/i;

function looksLikeBillDocument(name: string, origin: Partial<Origin> | undefined): boolean {
  return billHintRe.test(name) || billHintRe.test(origin?.subject ?? "") || billHintRe.test(origin?.from ?? "");
}

function SelectedDocumentView(props: SelectedItemProps) {
  const { cover, readySnapshot, selected, standaloneTitle, waiting, previewStatus, run, onBack, onRetry, onToast } = props;
  const { send } = useWorkspaceActions();
  const dialogs = useSelectedFileDialogs("document", readySnapshot, selected, waiting, run, onToast);
  const { model } = readySnapshot;
  const origin = readySnapshot.origins[selected.id];
  const readingDoc = readySnapshot.readingId === selected.id;
  const shareText = shareStatusText(model);
  const isScan = selected.kind === "Scan";
  const isBill = looksLikeBillDocument(selected.name, origin);
  const summaryParts = [
    origin?.from ? `From ${origin.from}.` : undefined,
    origin?.subject ? `Subject: ${origin.subject}.` : undefined,
    `${isScan ? "Scanned paper" : "Document"}: ${selected.name}, ${selected.pages} page${selected.pages === 1 ? "" : "s"}.`,
  ].filter((part): part is string => part !== undefined);
  const summaryText = summaryParts.join(" ");
  const isRawPdf = readySnapshot.image?.startsWith("data:application/pdf;") === true;

  const printDocument = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      onToast({ message: `Opening print for ${selected.name}…` });
      window.print();
    } else {
      onToast({ message: "Printing isn’t available on this tablet right now." });
    }
  };

  return (
    <>
      <PdfViewer
        {...cover}
        onClose={onBack}
        backLabel={standaloneTitle}
        onBack={onBack}
        closeLabel={`Close ${standaloneTitle}`}
        title={selected.name}
        pageLabel={`Page ${model.page} of ${selected.pages}`}
        status={previewStatus}
        errorLabel="This page couldn’t be shown."
        onRetry={onRetry}
        onShare={dialogs.online ? dialogs.openShare : undefined}
        onDelete={dialogs.deleteAction ? dialogs.openDelete : undefined}
      >
        <div className="flex w-full flex-col items-center gap-4">
          <Panel
            className="flex w-full max-w-[820px] flex-col gap-3"
            data-story='spec/app/files.md, "Story: Look at my photos and have my papers read to me"'
            data-quint="showsGist"
          >
            <PageHeading level="section">Summary</PageHeading>
            <PageText>{summaryText}</PageText>
            {readingDoc ? <PageText role="status" tone="secondary">Reading {selected.name} out loud…</PageText> : null}
            {shareText ? <PageText role="status" tone="secondary">{shareText}</PageText> : null}
            <div className="flex flex-wrap gap-3">
              <Button
                variant="tinted"
                size="pill"
                aria-pressed={readingDoc}
                data-story='spec/app/files.md, "Story: Look at my photos and have my papers read to me"'
                data-quint="readAloudPage"
                onClick={() => run(readingDoc ? { kind: "stopReading" } : { kind: "readAloud", id: selected.id, text: summaryText })}
              >
                <Volume2 size={20} aria-hidden />
                {readingDoc ? "Stop reading" : "Read it to me"}
              </Button>
              <Button
                variant="prominent"
                size="pill"
                data-story='spec/shared/documentVault.md, "Story: Read my own papers and share one with Susan"'
                data-quint="seniorMayOpen"
                onClick={() => {
                  void send({ type: "openGrace" }).then(() =>
                    send({ type: "interact", input: { tag: "EditDraft", text: `What does ${selected.name} say?` } }),
                  );
                }}
              >
                <MessageCircle size={20} aria-hidden />
                Not sure what this says? Ask Grace.
              </Button>
              {isBill ? (
                <Button
                  variant="tinted"
                  size="pill"
                  data-story='spec/app/handoffs.md, "Story: Start paying a bill from the bill itself"'
                  data-quint="offersHelpToPay"
                  onClick={() => {
                    void send({ type: "openGrace" }).then(() =>
                      send({ type: "interact", input: { tag: "EditDraft", text: `Help me pay ${selected.name}` } }),
                    );
                  }}
                >
                  <Receipt size={20} aria-hidden />
                  Help me pay this bill
                </Button>
              ) : null}
              <Button
                variant="tinted"
                size="pill"
                data-story='spec/app/files.md, "Story: Find and open something I saved"'
                data-quint="openFile"
                onClick={printDocument}
              >
                <Printer size={20} aria-hidden />
                Print
              </Button>
              <Button
                variant="tinted"
                size="pill"
                disabled={!dialogs.online}
                data-story='spec/app/files.md, "Story: Save, share and remove the chosen file"'
                data-quint="sendToFamily"
                onClick={dialogs.openShare}
              >
                <Share2 size={20} aria-hidden />
                Share with family
              </Button>
            </div>
          </Panel>
          <div className="flex gap-3">
            {([-1, 1] as const).map((direction) => {
              const turn = waiting ? undefined : offered(model, { type: "movePage", direction }, () => run({ kind: "page", direction }));
              return (
                <Button
                  key={direction}
                  variant="tinted"
                  size="pill"
                  disabled={!turn}
                  data-story='spec/app/files.md, "Story: Find and open something I saved"'
                  data-quint="movePage"
                  onClick={turn}
                >
                  {direction < 0 ? "Previous page" : "Next page"}
                </Button>
              );
            })}
          </div>
          {isRawPdf ? (
            androidHost ? (
              <Panel className="flex w-full max-w-[820px] flex-col items-center gap-3 py-8 text-center">
                <FileText size={44} className="text-primary" aria-hidden />
                <PageHeading level="section">{selected.name}</PageHeading>
                <PageText tone="secondary">
                  Page {model.page} of {selected.pages}. Use Read it to me, Ask Grace, or Print above.
                </PageText>
              </Panel>
            ) : (
              <object
                key={model.page}
                data={`${readySnapshot.image}#page=${model.page}`}
                type="application/pdf"
                aria-label={selected.name}
                className="h-[640px] w-full"
              >
                <Panel className="flex w-full flex-col items-center gap-3 py-8 text-center">
                  <FileText size={44} className="text-primary" aria-hidden />
                  <PageHeading level="section">{selected.name}</PageHeading>
                  <PageText tone="secondary">
                    Page {model.page} of {selected.pages}. Use Read it to me, Ask Grace, or Print above.
                  </PageText>
                </Panel>
              </object>
            )
          ) : (
            readySnapshot.image && <img src={readySnapshot.image} alt={`Page ${model.page} of ${selected.name}`} className="h-auto max-w-full" />
          )}
        </div>
      </PdfViewer>
      <FileItemDialogs {...dialogs.props} />
    </>
  );
}

function FilesBrowseActions({
  currentTab,
  query,
  setQuery,
  find,
  canStartSlideshow,
  onStartSlideshow,
  importer,
  pick,
  capture,
  scan,
}: {
  currentTab: "Photos" | "Documents";
  query: string;
  setQuery: (next: string) => void;
  find?: () => void;
  canStartSlideshow: boolean;
  onStartSlideshow: () => void;
  importer: boolean;
  pick?: () => void;
  capture?: () => void;
  scan?: () => void;
}) {
  return (
    <>
      <form className="flex items-center gap-0.5 pl-2.5" onSubmit={(event) => { event.preventDefault(); find?.(); }}>
        <Search size={20} strokeWidth={2.2} className="shrink-0 text-muted-foreground" aria-hidden />
        <Input aria-label="Find a file" placeholder="Find a file" value={query} maxLength={120}
          className="h-12 w-40 bg-transparent px-2.5 shadow-none focus:shadow-none"
          onChange={(event) => setQuery(event.currentTarget.value)} />
        <Button
          type="submit"
          variant="plain"
          size="compact"
          disabled={!find}
          data-story='spec/app/files.md, "Story: Find and open something I saved"'
          data-quint="findFiles"
        >
          Find
        </Button>
      </form>
      {currentTab === "Photos" && canStartSlideshow && (
        <Button
          variant="plain"
          size="compact"
          data-story='spec/app/files.md, "Story: Look at my photos and have my papers read to me"'
          data-quint="startSlideshow"
          onClick={onStartSlideshow}
        >
          <Play size={20} strokeWidth={2.2} aria-hidden />
          Slideshow
        </Button>
      )}
      {importer && (
        <Button
          variant="plain"
          size="compact"
          disabled={!pick}
          data-story='spec/app/files.md, "Story: Save, share and remove the chosen file"'
          data-quint="saveFiles"
          onClick={pick}
        >
          <Upload size={20} strokeWidth={2.2} aria-hidden />
          {currentTab === "Photos" ? "Add a photo" : "Add a file"}
        </Button>
      )}
      {importer && currentTab === "Photos" && (
        <Button
          variant="plain"
          size="compact"
          disabled={!capture}
          data-story='spec/app/files.md, "Story: Save, share and remove the chosen file"'
          data-quint="saveFiles"
          onClick={capture}
        >
          <Camera size={20} strokeWidth={2.2} aria-hidden />
          Take photo
        </Button>
      )}
      {importer && currentTab === "Documents" && (
        <Button
          variant="plain"
          size="compact"
          disabled={!scan && !pick}
          data-story='spec/app/files.md, "Story: Save, share and remove the chosen file"'
          data-quint="saveFiles"
          onClick={scan ?? pick}
        >
          <Camera size={20} strokeWidth={2.2} aria-hidden />
          Scan a paper
        </Button>
      )}
    </>
  );
}

export function Files({ mode, onClose, ...cover }: Covered & { mode?: "photos" | "documents"; onClose: () => void }) {
  const runtime = useRuntime();
  const care = useCarePlatform();
  const account = useSetupSelector(selectFilesAccount);
  const [query, setQuery] = useState("");
  const [syncedQuery, setSyncedQuery] = useState("");
  const [failed, setFailed] = useState(false);
  const [unshared, setUnshared] = useState<string>();
  const [toastState, setToastState] = useState<{ message: string; undo?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const snapshot = useFileLibrarySnapshot();
  const helperName = primaryHelperNameOf(care.circle);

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
          ? `${from ? `From ${from} · ` : ""}${detail} · ${helperName} can see this`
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
  }, [entries, origins, readyModel, listedAt, effectiveTab, helperName]);

  const run: RunCommand = (command) => startTransition(async () => {
    setFailed(false);
    setUnshared(undefined);
    if (command.kind !== "deletePhoto" && command.kind !== "sendToFamily") {
      setToastState(null);
    }
    const accepted = await runtime.runPromise(Effect.flatMap(FileLibrary, (files) => files.run(command)));
    if (accepted) {
      if (command.kind === "sendToFamily") {
        setToastState({ message: `Sent ${command.name ?? "file"} to family.` });
      }
      return;
    }
    if (command.kind === "sharePhoto" || command.kind === "sendToFamily") {
      setToastState(null);
      setUnshared(command.id);
    } else {
      if (command.kind === "deletePhoto") setToastState(null);
      setFailed(true);
    }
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
    return <SlideshowView cover={cover} model={model} image={readySnapshot.image} thumbs={readySnapshot.thumbs} run={run} />;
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
          onToast={setToastState}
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
        onToast={setToastState}
      />
    );
  }

  const open = (id: string) => run({ kind: "open", id });
  const idle = (event: Event, act: () => void) => (waiting ? undefined : offered(model, event, act));
  const find = idle({ type: "findFiles", owner: readySnapshot.lease, query: query.trim() }, () => run({ kind: "search", query }));
  const importing = !waiting && canImport(readySnapshot);
  const currentTab = effectiveTab ?? "Photos";
  const pick = importing ? () => run({ kind: "pick", file: currentTab === "Photos" ? "photo" : "pdf" }) : undefined;
  const capture = importing && currentTab === "Photos" ? () => run({ kind: "capture" }) : undefined;
  const scan = importing && currentTab === "Documents" ? () => run({ kind: "capture" }) : undefined;
  const canStartSlideshow = currentTab === "Photos" && !waiting && enabled(model, { type: "startSlideshow" }, "FileUser");
  const tab = (next: "Photos" | "Documents") => idle({ type: "openFiles", owner: readySnapshot.lease, tab: next }, () => run({ kind: "tab", tab: next }));
  const canUndoDelete = !waiting && enabled(model, { type: "undoDelete" }, "FileUser");
  const statusNote = toastState?.message ?? shareStatusText(model) ?? (
    failed || model.feedback === "WriteFailed"
      ? "The file wasn’t saved or opened."
      : model.feedback === "FilesSaved"
        ? `Saved in ${standaloneTitle}.`
        : model.feedback === "DeleteUndone"
          ? "Restored."
          : model.feedback === "FileDeleted"
            ? (model.removed.kind === "Photo" ? "Photo deleted." : "Document deleted.")
            : undefined
  );
  const browse = (model.loaded || model.pending === "ReadingCatalog") && (
    <FilesBrowseActions
      currentTab={currentTab}
      query={query}
      setQuery={setQuery}
      find={find}
      canStartSlideshow={canStartSlideshow}
      onStartSlideshow={() => run({ kind: "startSlideshow" })}
      importer={readySnapshot.importer}
      pick={pick}
      capture={capture}
      scan={scan}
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
      {statusNote && (
        <WindowNotice
          onUndo={(toastState?.undo || model.feedback === "FileDeleted") && canUndoDelete ? () => {
            setToastState(null);
            run({ kind: "undoDelete" });
          } : undefined}
          onClose={() => setToastState(null)}
        >
          {statusNote}
        </WindowNotice>
      )}
    </>
  );
}

function SlideshowView({
  cover,
  model,
  image,
  thumbs,
  run,
}: {
  cover: Covered;
  model: ReadySnapshot["model"];
  image: string | undefined;
  thumbs: Readonly<Record<string, string>>;
  run: RunCommand;
}) {
  const slides = libraryPhotos(model);
  const currentSlide = slides[model.slide] ?? slides[0];
  const src = image ?? (currentSlide ? thumbs[currentSlide.id] : undefined);
  return (
    <AppWindow
      {...cover}
      title={currentSlide ? `Photo ${model.slide + 1} of ${slides.length}` : "Slideshow"}
      backLabel="Photos"
      closeLabel="Close slideshow"
      onBack={() => run({ kind: "stopSlideshow" })}
      onClose={() => run({ kind: "stopSlideshow" })}
      actions={
        <>
          <Button variant="plain" size="compact" onClick={() => run({ kind: "nextSlide" })}>
            <ChevronRight size={20} aria-hidden />
            Next
          </Button>
          <Button variant="plain" size="compact" onClick={() => run({ kind: "stopSlideshow" })}>
            <Square size={20} aria-hidden />
            Stop slideshow
          </Button>
        </>
      }
    >
      <div className="flex h-full flex-col items-center justify-center gap-4">
        {src ? (
          <img src={src} alt={currentSlide?.name ?? "Slideshow photo"} className="max-h-[540px] max-w-full rounded-day object-contain shadow-photo" />
        ) : (
          <PageText role="status">Loading slideshow…</PageText>
        )}
        {currentSlide ? <PageText tone="secondary">{currentSlide.name}</PageText> : null}
      </div>
    </AppWindow>
  );
}
