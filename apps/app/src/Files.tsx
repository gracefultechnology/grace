// spec/app/files.md, "Story: Find and open something I saved"; spec/app/files.md, "Story: Save, share and remove the chosen file"; spec/app/files.md, "Delete takes the photo or paper away at once, with Undo, and does not delete its source email"; spec/app/files.md, "Email it to someone else opens a draft without sending it"; spec/app/files.md, "Story: Look at my photos and have my papers read to me"; spec/app/files.md, "She can narrow the list on screen by who sent it, when it was saved and what it is"; spec/app/files.md, "A file that cannot be added says why in one plain line"; spec/app/files.md, "A scan is one paper made of the pages she photographed, in order"
import { personOf, statusOf } from "@repo/shared";
import { AppWindow, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, FilePhotoViewer, FilesApp, type FilesPhotoGroup, Input, Menu, MenuOption, PageHeading, PageText, Panel, PdfViewer, RetryNotice, SizeButtons, type SizeControl, SizeFrame } from "@repo/ui";
import { Effect } from "effect";
import { Camera, ChevronDown, ChevronRight, FileText, Folder, Image as ImageIcon, MessageCircle, Play, Printer, Receipt, Search, Share2, Square, Upload, Video, Volume2 } from "lucide-react";
import { type ComponentProps, useMemo, useState, useTransition } from "react";
import { answersNeed, anyFile, biggerSize, type DateChoice, enabled, type Event, familyMark, fileAt, type FileDays, type Files as Library, highlightedFile, isPaged, isRefusal, largestSize, narrowedTo, photos as libraryPhotos, refusalLine, type SavedFile, savesScan, scanOpen, shareLine, shortList, smallerSize, takesPage, wholeSize } from "../gen/app__files.ts";
import type { Setup } from "../gen/app__setup.ts";
import { primaryHelperNameOf, resolveCircleMemberId } from "./carePlatform.vibe";
import { WindowNotice } from "./Notices.tsx";
import { canImport, fileDays, FileLibrary, type FileSnapshot, senderOf } from "./fileLibrary.vibe";
import { filesAccount, type Origin } from "./files.vibe";
import { androidHost } from "./surfacePlugin.ts";
import { selectOnline, useAttachmentActions, usePaperActions, usePaperOnScreen, useCarePlatform, useCarePlatformActions, useFileLibrarySnapshot, useRuntime, useSetupSelector, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

const month = new Intl.DateTimeFormat(undefined, { month: "long" });
const monthYear = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });
const story = { "data-story": 'spec/app/files.md, "Story: Save, share and remove the chosen file"' };
const undoBinding = { ...story, "data-quint": "undoDelete" };
const forgetBinding = { ...story, "data-quint": "forgetDeleted" };
const refusalBinding = { ...story, "data-quint": "dismissRefusal" };
const photographBinding = { ...story, "data-quint": "pagePhotographed" };
const keepBinding = { ...story, "data-quint": "pageKept" };
const paperBinding = { ...story, "data-quint": "savesScan" };
const look = { "data-story": 'spec/app/files.md, "Story: Look at my photos and have my papers read to me"' };
const sizeBinding = { ...look, "data-quint": "sizeWithin" };
const readBinding = { ...look, "data-quint": "readAloudPage" };
const gistBinding = { ...look, "data-quint": "showsGist" };
const payBinding = { ...look, "data-quint": "offersToPay" };
const showBinding = { "data-story": 'spec/app/files.md, "Story: Show Grace a photo or a paper"', "data-quint": "attach" };

type Narrowed = { person: string; dates: DateChoice; kind: "" | "Pdf" | "Scan" };
const everything: Narrowed = { person: "", dates: "AllDates", kind: "" };
const dateNames: Record<DateChoice, string> = { AllDates: "All dates", ThisWeek: "This week", ThisMonth: "This month", Older: "Older" };
const paperNames: Record<Narrowed["kind"], string> = { "": "PDFs and scans", Pdf: "PDFs", Scan: "Scans" };

function savedWhen(savedAt: number, days: FileDays, currentYear: number) {
  const saved = new Date(savedAt);
  const name = (saved.getFullYear() === currentYear ? month : monthYear).format(saved);
  return { group: savedAt >= days.weekAgo ? "This week" : name, detail: savedAt >= days.today ? "Saved today" : `Saved in ${name}` };
}

const fromLine = ({ from, subject }: Partial<Origin>) => (from ? [`From ${from}`, subject].filter(Boolean).join(" · ") : undefined);

function photoGroups(
  photos: readonly SavedFile[],
  thumbs: Readonly<Record<string, string>>,
  origins: Readonly<Record<string, Partial<Origin>>>,
  days: FileDays,
  currentYear: number,
) {
  const grouped = new Map<string, SavedFile[]>();
  const sorted = [...photos].sort((a, b) => b.savedAt - a.savedAt);
  for (const entry of sorted) {
    const title = savedWhen(entry.savedAt, days, currentYear).group;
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

function savedNote({ feedback, removed }: Library, title: string, failed: boolean): string | undefined {
  const photo = removed.kind === "Photo";
  if (feedback === "UndoFailed") return photo ? "This photo couldn’t be brought back." : "This document couldn’t be brought back.";
  if (isRefusal(feedback)) return refusalLine(feedback);
  if (failed || feedback === "WriteFailed") return "The file wasn’t saved or opened.";
  if (feedback === "FilesSaved") return `Saved in ${title}.`;
  if (feedback === "DeleteUndone") return "Restored.";
  if (feedback === "FileDeleted") return photo ? "Photo deleted." : "Document deleted.";
  return undefined;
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
      <DialogContent className="gap-4" data-tablet-only="true">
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

const sizing = (size: number, choose: (size: number) => void): SizeControl => {
  const change = (next: number) => (next === size ? undefined : () => choose(next));
  return {
    size,
    smallest: wholeSize,
    largest: largestSize,
    onBigger: change(biggerSize(size)),
    onSmaller: change(smallerSize(size)),
    onPinch: choose,
    binding: sizeBinding,
  };
};
const sizedBy = ({ size }: ReadySnapshot, run: RunCommand) => sizing(size, (next) => run({ kind: "size", size: next }));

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
  onToast: (toast: { message: string } | null) => void;
};

function useSelectedFileDialogs(
  fileKind: "photo" | "document",
  readySnapshot: ReadySnapshot,
  selected: SavedFile,
  waiting: boolean,
  run: RunCommand,
  onToast: (toast: { message: string } | null) => void,
) {
  const care = useCarePlatform();
  const online = useWorkspaceSelector(selectOnline);
  const [shareOpen, setShareOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const target = { id: selected.id, lease: readySnapshot.lease, generation: readySnapshot.model.generation };
  const deleteAction = waiting ? undefined : offered(readySnapshot.model, { type: "deleteFile", ...target }, () => {
    setConfirmDeleteOpen(false);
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
        sized={sizedBy(readySnapshot, run)}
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

function SelectedDocumentView(props: SelectedItemProps) {
  const { cover, readySnapshot, selected, standaloneTitle, waiting, previewStatus, run, onBack, onRetry, onToast } = props;
  const { send } = useWorkspaceActions();
  const dialogs = useSelectedFileDialogs("document", readySnapshot, selected, waiting, run, onToast);
  const { model } = readySnapshot;
  const origin = readySnapshot.origins[selected.id];
  const paper = usePaperOnScreen();
  const reader = usePaperActions();
  const attaching = useAttachmentActions();
  const reading = paper.aloud.file === selected.id && paper.aloud.page === model.page;
  const show = async (request: string) => {
    await send({ type: "openGrace" });
    if (attaching.offered && !await attaching.give(selected, model.page)) return;
    await send({ type: "interact", input: { tag: "TypeIntoChat" } });
    await send({ type: "interact", input: { tag: "EditDraft", text: request } });
  };
  const shareText = shareStatusText(model);
  const isScan = selected.kind === "Scan";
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
        sized={sizedBy(readySnapshot, run)}
        intro={
          <div className="flex w-full flex-col items-center gap-4">
            <Panel className="flex w-full flex-col gap-3">
              <PageHeading level="section">Summary</PageHeading>
              <PageText>{summaryText}</PageText>
              {paper.gist ? (
                <PageText {...gistBinding}>
                  {[...paper.gist.amounts.map((amount) => `Amount due ${amount}`), ...paper.gist.dates.map((date) => `Due ${date}`)].join(" · ")}
                </PageText>
              ) : null}
              {reading ? <PageText role="status" tone="secondary">Reading page {model.page} out loud…</PageText>
                : paper.line ? <PageText role="status">{paper.line}</PageText> : null}
              {shareText ? <PageText role="status" tone="secondary">{shareText}</PageText> : null}
              <div className="flex flex-wrap gap-3">
                <Button
                  {...readBinding}
                  variant="prominent"
                  size="pill"
                  aria-pressed={reading}
                  disabled={!reading && !model.contentReady}
                  onClick={reading ? reader.stop : reader.readAloud}
                >
                  <Volume2 size={20} aria-hidden />
                  {reading ? "Stop reading" : "Read it to me"}
                </Button>
                <Button
                  {...showBinding}
                  variant="tinted"
                  size="pill"
                  disabled={!model.contentReady}
                  onClick={() => void show(`What does ${selected.name} say?`)}
                >
                  <MessageCircle size={20} aria-hidden />
                  Not sure what this says? Ask Grace.
                </Button>
                {paper.pays ? (
                  <Button {...payBinding} variant="tinted" size="pill" onClick={() => void show(`Help me pay ${selected.name}`)}>
                    <Receipt size={20} aria-hidden />
                    Help me pay this bill
                  </Button>
                ) : null}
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
          </div>
        }
      >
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
          readySnapshot.image && <img src={readySnapshot.image} alt={`Page ${model.page} of ${selected.name}`} className="h-auto w-full" />
        )}
      </PdfViewer>
      <FileItemDialogs {...dialogs.props} />
    </>
  );
}

function FilterMenu<Value extends string>({ label, value, choices, onChoose }: { label: string; value: Value; choices: readonly (readonly [Value, string])[]; onChoose: (value: Value) => void }) {
  const chosen = choices.find(([choice]) => choice === value)?.[1];
  return (
    <Menu
      surface="page"
      trigger={
        <Button variant="tinted" size="pill" aria-label={`${label}: ${chosen}`}>
          {chosen}
          <ChevronDown size={20} strokeWidth={2.2} aria-hidden />
        </Button>
      }
    >
      {choices.map(([choice, name]) => (
        <MenuOption key={choice} selected={choice === value} onSelect={() => onChoose(choice)}>{name}</MenuOption>
      ))}
    </Menu>
  );
}

function FileFilters({ narrowed, onNarrow, people, bothPapers }: { narrowed: Narrowed; onNarrow: (next: Narrowed) => void; people: readonly string[]; bothPapers: boolean }) {
  return (
    <div data-story='spec/app/files.md, "Story: Find and open something I saved"' data-quint="narrowedTo" role="group" aria-label="Show only" className="contents">
      {people.length > 0 && (
        <FilterMenu label="Sent by" value={narrowed.person} onChoose={(person) => onNarrow({ ...narrowed, person })}
          choices={[["", "From anyone"], ...people.map((name) => [name, `From ${name}`] as const)]} />
      )}
      <FilterMenu label="Saved" value={narrowed.dates} onChoose={(dates) => onNarrow({ ...narrowed, dates })}
        choices={(["AllDates", "ThisWeek", "ThisMonth", "Older"] as const).map((dates) => [dates, dateNames[dates]] as const)} />
      {bothPapers && (
        <FilterMenu label="Kind" value={narrowed.kind} onChoose={(kind) => onNarrow({ ...narrowed, kind })}
          choices={(["", "Pdf", "Scan"] as const).map((kind) => [kind, paperNames[kind]] as const)} />
      )}
    </div>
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
  scanner,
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
  scanner: boolean;
  pick?: () => void;
  capture?: () => void;
  scan?: () => void;
}) {
  return (
    <>
      <form data-story='spec/app/files.md, "Story: Find and open something I saved"' data-quint="findFiles" className="flex items-center gap-0.5 pl-2.5" onSubmit={(event) => { event.preventDefault(); find?.(); }}>
        <Search size={20} strokeWidth={2.2} className="shrink-0 text-muted-foreground" aria-hidden />
        <Input aria-label="Find a file" placeholder="Find a file" value={query} maxLength={120}
          className="h-12 w-40 bg-transparent px-2.5 shadow-none focus:shadow-none"
          onChange={(event) => setQuery(event.currentTarget.value)} />
        <Button type="submit" variant="plain" size="compact" disabled={!find}>Find</Button>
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
      {scanner && currentTab === "Documents" && (
        <Button {...photographBinding} variant="plain" size="compact" disabled={!scan} onClick={scan}>
          <Camera size={20} strokeWidth={2.2} aria-hidden />
          Scan a paper
        </Button>
      )}
    </>
  );
}

function documentRows(shown: readonly SavedFile[], origins: Readonly<Record<string, Partial<Origin>>>, model: Library, listedAt: number, helperName: string) {
  const days = fileDays(listedAt);
  const currentYear = new Date(listedAt).getFullYear();
  return shown.filter((entry) => isPaged(entry.kind)).map((entry) => {
    const { from } = origins[entry.id] ?? {};
    const { detail } = savedWhen(entry.savedAt, days, currentYear);
    const mark = familyMark(model, entry);
    const line = mark.tag === "FromFamily"
      ? `From ${mark.member} · ${detail}`
      : mark.tag === "FamilyCanSee"
        ? `${from ? `From ${from} · ` : ""}${detail} · ${helperName} can see this`
        : from
          ? `From ${from} · ${detail}`
          : detail;
    return { id: entry.id, name: entry.name, detail: line, unread: !model.seen.includes(entry.id) };
  });
}

export function Files({ mode, onClose, ...cover }: Covered & { mode?: "photos" | "documents"; onClose: () => void }) {
  const runtime = useRuntime();
  const care = useCarePlatform();
  const account = useSetupSelector(selectFilesAccount);
  const [query, setQuery] = useState("");
  const [syncedQuery, setSyncedQuery] = useState("");
  const [syncedFind, setSyncedFind] = useState("");
  const [narrowed, setNarrowed] = useState(everything);
  const [failed, setFailed] = useState(false);
  const [unshared, setUnshared] = useState<string>();
  const [toastState, setToastState] = useState<{ message: string } | null>(null);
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

  const found = JSON.stringify([effectiveTab, readySnapshot?.finds]);
  if (found !== syncedFind) {
    setSyncedFind(found);
    setNarrowed(everything);
  }

  const shown = useMemo(() => {
    if (!entries || !origins || listedAt === undefined) return undefined;
    const fileNeed = narrowedTo(narrowed.person ? [narrowed.person] : [], narrowed.dates, narrowed.kind ? [narrowed.kind] : [], fileDays(listedAt));
    return entries.filter((entry) => answersNeed(entry, { id: entry.id, sender: [senderOf(entry, origins[entry.id])], holds: [] }, fileNeed));
  }, [entries, origins, listedAt, narrowed]);

  const groupedPhotos = useMemo(() => {
    if (!shown || !thumbs || !origins || listedAt === undefined || effectiveTab !== "Photos") return emptyGroups;
    const now = new Date(listedAt);
    return photoGroups(shown.filter((entry) => entry.kind === "Photo"), thumbs, origins, fileDays(listedAt), now.getFullYear());
  }, [shown, thumbs, origins, listedAt, effectiveTab]);

  const formattedDocuments = useMemo(() => {
    if (!shown || !origins || !readyModel || listedAt === undefined || effectiveTab !== "Documents") return emptyDocuments;
    return documentRows(shown, origins, readyModel, listedAt, helperName);
  }, [shown, origins, readyModel, listedAt, effectiveTab, helperName]);

  const run: RunCommand = (command) => startTransition(async () => {
    setFailed(false);
    setUnshared(undefined);
    if (command.kind !== "sendToFamily") setToastState(null);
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
    } else if (command.kind !== "forgetDeleted" && command.kind !== "undoDelete") {
      setFailed(true);
    }
  });

  if (!readySnapshot) {
    return (
      <AppWindow {...cover} onClose={onClose} title={standaloneTitle} icon={standaloneIcon} closeLabel={`Close ${standaloneTitle}`}>
        <ClosedLibrary kind={snapshot.kind} mode={mode} title={standaloneTitle} run={run} />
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
        {failed && <PageText role="status">{isRefusal(model.feedback) && model.feedback !== "AddFailed" ? refusalLine(model.feedback) : "The attachment couldn’t be saved."}</PageText>}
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

  if (effectiveTab === "Documents" && scanOpen(readySnapshot.scan)) return <ScanView cover={cover} readySnapshot={readySnapshot} waiting={waiting} onClose={onClose} run={run} />;

  const open = (id: string) => run({ kind: "open", id });
  const idle = (event: Event, act: () => void) => (waiting ? undefined : offered(model, event, act));
  const find = idle({ type: "findFiles", owner: readySnapshot.lease, query: query.trim(), fileNeed: anyFile }, () => run({ kind: "search", query }));
  const importing = !waiting && canImport(readySnapshot);
  const currentTab = effectiveTab ?? "Photos";
  const pick = importing ? () => run({ kind: "pick", file: currentTab === "Photos" ? "photo" : "pdf" }) : undefined;
  const capture = importing && currentTab === "Photos" ? () => run({ kind: "capture" }) : undefined;
  const scan = importing && readySnapshot.scanner && currentTab === "Documents" ? () => run({ kind: "scanPage" }) : undefined;
  const canStartSlideshow = currentTab === "Photos" && !waiting && enabled(model, { type: "startSlideshow" }, "FileUser");
  const tab = (next: "Photos" | "Documents") => idle({ type: "openFiles", owner: readySnapshot.lease, tab: next }, () => run({ kind: "tab", tab: next }));
  const undo = idle({ type: "undoDelete" }, () => run({ kind: "undoDelete" }));
  const undoOpen = model.feedback === "FileDeleted" || model.feedback === "UndoFailed";
  const statusNote = toastState?.message ?? shareStatusText(model) ?? savedNote(model, standaloneTitle, failed);
  const browse = (model.loaded || model.pending === "ReadingCatalog") && (
    <FilesBrowseActions
      currentTab={currentTab}
      query={query}
      setQuery={setQuery}
      find={find}
      canStartSlideshow={canStartSlideshow}
      onStartSlideshow={() => run({ kind: "startSlideshow" })}
      importer={readySnapshot.importer}
      scanner={readySnapshot.scanner}
      pick={pick}
      capture={capture}
      scan={scan}
    />
  );

  const kept = model.entries.filter((entry) => (currentTab === "Photos" ? entry.kind === "Photo" : isPaged(entry.kind)));
  const people = [...new Set(kept.map((entry) => senderOf(entry, readySnapshot.origins[entry.id])).filter((name) => name !== ""))];
  const bothPapers = kept.some((entry) => entry.kind === "Pdf") && kept.some((entry) => entry.kind === "Scan");
  const nothingFits = kept.length > 0 ? (
    <EmptyState title="Nothing here fits that.">
      <Button data-story='spec/app/files.md, "Story: Find and open something I saved"' data-quint="narrowedTo" variant="tinted" size="pill" onClick={() => setNarrowed(everything)}>Show all</Button>
    </EmptyState>
  ) : undefined;
  const matchLabel = (id: string) => {
    const match = fileAt(model, id);
    const sender = senderOf(match, readySnapshot.origins[id]);
    return sender ? `${match.name} · From ${sender}` : match.name;
  };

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
        matches={model.matches.slice(0, shortList).map((id) => ({ id, label: matchLabel(id) }))}
        moreMatches={Math.max(0, model.matches.length - shortList)}
        onPickMatch={open}
        noMatch={model.feedback === "NothingFound" ? model.query : undefined}
        onTabChange={mode === undefined ? (tab(model.tab) && ((next) => tab(next === "photos" ? "Photos" : "Documents")?.())) : undefined}
        note={model.damaged === 0 ? undefined : model.damaged === 1 ? "One saved file is damaged and can’t be shown." : `${model.damaged} saved files are damaged and can’t be shown.`}
        filters={kept.length > 1 ? <FileFilters narrowed={narrowed} onNarrow={setNarrowed} people={people} bothPapers={bothPapers} /> : undefined}
        photoGroups={groupedPhotos}
        documents={formattedDocuments}
        emptyPhotos={nothingFits ?? <EmptyState title="No photos yet"><PageText tone="secondary">Photos your family sends will appear here.</PageText></EmptyState>}
        emptyDocuments={nothingFits ?? <EmptyState title="No documents yet"><PageText tone="secondary">Papers you scan or save from email will appear here.</PageText></EmptyState>}
        onOpenPhoto={open}
        onOpenDocument={open}
      />
      {statusNote && (
        <WindowNotice
          onUndo={undo}
          undoBinding={undoBinding}
          closeBinding={undoOpen ? forgetBinding : isRefusal(model.feedback) ? refusalBinding : undefined}
          onClose={() => {
            if (undoOpen) run({ kind: "forgetDeleted" });
            else if (isRefusal(model.feedback)) run({ kind: "dismissRefusal" });
            else setToastState(null);
          }}
        >
          {statusNote}
        </WindowNotice>
      )}
    </>
  );
}

function ClosedLibrary({ kind, mode, title, run }: { kind: FileSnapshot["kind"]; mode?: "photos" | "documents"; title: string; run: RunCommand }) {
  return kind === "unsupported" ? (
    <EmptyState title={mode === "photos" ? "No photos yet" : mode === "documents" ? "No documents yet" : "Open Files on your Grace tablet"}>
      <PageText tone="secondary">
        {mode === "photos"
          ? "Photos your family sends or photos you save from email appear here."
          : mode === "documents"
            ? "Bills, letters, and scans you save appear here."
            : "Saved photos and papers appear here on your tablet."}
      </PageText>
    </EmptyState>
  ) : kind === "unavailable" ? (
    <RetryNotice onRetry={() => run({ kind: "retry" })}>Grace couldn’t read your files.</RetryNotice>
  ) : kind === "signedOut" ? (
    <EmptyState title={`Sign in to see your ${title.toLowerCase()}`}>
      <Button variant="prominent" size="pill" onClick={() => run({ kind: "account" })}>Go to Account</Button>
    </EmptyState>
  ) : (
    <PageText role="status">Opening {title}…</PageText>
  );
}

function ScanView({
  cover,
  readySnapshot: { scan, scanned, model },
  waiting,
  onClose,
  run,
}: {
  cover: Covered;
  readySnapshot: ReadySnapshot;
  waiting: boolean;
  onClose: () => void;
  run: RunCommand;
}) {
  const [zoom, setZoom] = useState({ page: "", size: wholeSize });
  const sized = sizing(zoom.page === scan.shown ? zoom.size : wholeSize, (size) => setZoom({ page: scan.shown, size }));
  const pages = scan.kept.length;
  const keptPages = pages === 1 ? "1 page kept." : `${pages} pages kept.`;
  const problem = isRefusal(model.feedback) ? refusalLine(model.feedback) : model.feedback === "WriteFailed" ? "The paper wasn’t saved. Its pages are still here." : undefined;
  const cancel = <Button {...story} variant="tinted" size="pill" disabled={waiting} onClick={() => run({ kind: "cancelScan" })}>Cancel</Button>;
  return (
    <AppWindow {...cover} onClose={onClose} title="Scan a paper" icon={<Camera size={26} strokeWidth={2} aria-hidden />} closeLabel="Close Documents">
      {scan.shown !== "" && scanned ? (
        <div className="flex flex-col items-center gap-5">
          <PageText role="status">{scanned.cut ? `This is page ${pages + 1}. Can you read it?` : `This is page ${pages + 1}. The edges of the paper weren’t clear, so the whole photo is here.`}</PageText>
          <div className="flex flex-wrap justify-center gap-3">
            <Button {...keepBinding} variant="prominent" size="pill" disabled={waiting} onClick={() => run({ kind: "keepPage" })}>Keep this page</Button>
            <Button {...photographBinding} variant="tinted" size="pill" disabled={waiting} onClick={() => run({ kind: "scanPage" })}>Take it again</Button>
            {cancel}
          </div>
          <SizeButtons {...sized} />
          <SizeFrame {...sized} fill className="h-[540px] w-full max-w-[880px] rounded-day bg-panel shadow-photo">
            <img src={scanned.image} alt={`Page ${pages + 1} of the paper`} className="size-full object-contain" />
          </SizeFrame>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-5">
          <PageText role="status">{keptPages}</PageText>
          <div className="flex flex-wrap justify-center gap-3">
            <Button {...paperBinding} variant="prominent" size="pill" disabled={waiting || !savesScan(scan)} onClick={() => run({ kind: "finishScan" })}>Save the paper</Button>
            {takesPage(scan) && <Button {...photographBinding} variant="tinted" size="pill" disabled={waiting} onClick={() => run({ kind: "scanPage" })}>Add another page</Button>}
            {cancel}
          </div>
        </div>
      )}
      {problem && <PageText role="status">{problem}</PageText>}
    </AppWindow>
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
