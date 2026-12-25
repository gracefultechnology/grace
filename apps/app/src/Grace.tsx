// spec/app/assistant.md, "Story: Keep control of one task across windows and pauses"; spec/app/conversation.md, "Story: Talk or type without losing the conversation"; spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
import {
  AnswerChip, AnswerChips, type AttachOption, besideRail, billCheckLabels, billReviewLabels, bookingCheckLabels, bookingReviewLabels,
  cn, GraceAttachMenu, GraceBubble, GraceBubbleAction, GraceDock, GraceHeader, GraceMessages, GraceVoiceMenu, type GraceVoiceMenuProps,
  GraceWindow, OutcomeCheckCard, type OutcomeCheckLabels, PageText, paymentStatusLabels,
  TaskProblem, TaskReviewCard, type TaskReviewLabels, type TaskReviewRow, useReducedMotion, UserBubble, WorkingLabel,
} from "@repo/ui";
import { startingNotice, unansweredNotice } from "@repo/platform";
import { Effect, Exit } from "effect";
import { Camera, FileText, Image as ImageIcon } from "lucide-react";
import { Fragment, memo, type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { billAnswers, billAnswerWords } from "../gen/app__billCues.ts";
import { noNumberWords } from "../gen/app__billKind.ts";
import { type Commitment, mayPointAtSubmit } from "../gen/app__commitment.ts";
import { commitmentStatuses } from "./commitmentStatus.ts";
import { micSwitch, showsOutage } from "../gen/app__conversation.ts";
import type { Pace } from "../gen/app__preferences.ts";
import { billUnderWay } from "../gen/app__prep.ts";
import { validProposal, type Proposal } from "../gen/app__task.ts";
import type { Connectivity } from "../gen/app__shell.ts";
import { networkStepEvent, networkStepWords } from "./noInternet.ts";
import { accountNeedAction, accountNeedStopsGrace, accountNeedWords, mayReadManaged, type Setup } from "../gen/app__setup.ts";
import { useAccountNeed } from "./needs.ts";
import { activeTab, tabUrl } from "../gen/app__browser.ts";
import { mailAccounts } from "../gen/app__accounts.ts";
import { safeLocation, websiteCodeHelp } from "./walkthrough.schema.ts";
import { billChoices, billWords, fillOffer, payTerms } from "./billFacts.ts";
import { observedOnActiveTab, type ObservedPage } from "./walkthrough.vibe";
import { canConfirmCommitment, canObserveCommitmentTap, currentGuidedNameCorrection, enabled, guidanceVisible, guidedDetails, hasNext, localPasswordCommands, lookFirstWords, mayGuideReadLink, needsRecoveredPublicTab, nextOutcome, priorGuidedMail, resumeAvailable, reviewIsOpen, type Event as WorkspaceEvent, type GuidedStep, type Workspace } from "../gen/app__workspace.ts";
import type { Interaction } from "../gen/app__interaction.ts";
import { ReplyControls, replyControlIsVisible } from "./replyControls.vibe";
import { CalendarNews } from "./calendar.vibe";
import { FileLibrary } from "./fileLibrary.vibe";
import type { BrowserGuidance } from "./browserGuide.vibe";
import { Bills } from "./bills.vibe";
import type { GuidedCheck } from "./conversation.vibe";
import { OverPage } from "./PageLayer.tsx";
import { passwordDirection } from "./passwords.vibe";
import { VoiceNoticeDialog } from "./VoiceNoticeDialog.tsx";
import { mayOfferTalk, talkNeedsInternet, SpeechActions, type VoiceNotice } from "./graceSpeech.vibe";
import { useAccountsSelector, useAgentStarting, usePageObservation, useDraft, useFeeShown, useHeard, useKeyboardHeight, useMicOpening, useNoNumber, useOkCheck, useSpoken, useStreaming, usePasswordGuide, useReplyControlsSnapshot, useRuntime, useSetupSelector, useWalkthroughPrep, useWorkspace, useWorkspaceSelector, useEarlierAttempts, useToday } from "./useApp.ts";
import type { StreamingReply } from "./streamText.ts";
import { privateFormRecovery } from "./nativePage.vibe";
import { guidedAuthority, guidedOwner, openWebsiteEmail, findWebsiteCode, type CodeLook, surfaceOwner } from "./managedReads.vibe";

const Said = memo(UserBubble);
const Answered = memo(GraceBubble);
const closeGrace = { type: "closeGrace" } as const;
function stepSignature(step: GuidedStep): string {
  switch (step.tag) {
    case "SortPublicListing": return `${step.tag}:${step.origin}:${step.subject}:${step.direction}`;
    case "ReachNamedPage": return `${step.tag}:${step.subject}`;
    case "ReadLatestRecord": return `${step.tag}:${step.collection}:${step.status}`;
    case "SearchPublicSite": return `${step.tag}:${step.origin}:${step.query}`;
    case "ReadBrowser":
    case "ReadCalendar":
    case "ReadChangedBrowser":
    case "ReadMail":
    case "ReadStatement":
    case "SaveMailAppointment":
    case "SurfaceOutcome": {
      const d = guidedDetails(step);
      return `${step.tag}:${d.surface}:${d.subject}:${d.outcome}`;
    }
  }
}

function keyedSteps(steps: readonly GuidedStep[]) {
  const occurrences = new Map<string, number>();
  return steps.map((step) => {
    const content = stepSignature(step);
    const occurrence = occurrences.get(content) ?? 0;
    occurrences.set(content, occurrence + 1);
    return { step, key: `${content}:${occurrence}` };
  });
}

function recordCriteria(step: Extract<GuidedStep, { tag: "ReadLatestRecord" }>): string {
  return `Latest record in “${step.collection}” with status “${step.status}”`;
}

function stepInstruction(step: GuidedStep): string {
  if (step.tag === "SortPublicListing") return `Open “${step.subject}” and sort by ${step.direction === "PriceAscending" ? "lowest" : "highest"} price first.`;
  if (step.tag === "ReachNamedPage") return `Find and check “${step.subject}”.`;
  if (step.tag === "ReadLatestRecord") return recordCriteria(step);
  if (step.tag === "SearchPublicSite") return `Use ${step.origin}’s search for “${step.query}”.`;
  return guidedDetails(step).outcome;
}

const checks: Record<GuidedStep["tag"], { label: string; item: string; missing: string }> = {
  ReadMail: { label: "Check email", item: "email", missing: "I couldn’t read an open email. Open the one you want me to check." },
  ReadBrowser: { label: "Check page", item: "page", missing: "I couldn’t read the page in this tab. Wait for it to load, then check again." },
  ReadChangedBrowser: { label: "Check page", item: "page", missing: "Open the page you want me to read, then check again." },
  SortPublicListing: { label: "Check price order", item: "page", missing: "I couldn’t verify the category and price order here. Use the site’s Sort By control, then check again." },
  ReachNamedPage: { label: "Check page", item: "page", missing: "" },
  ReadLatestRecord: { label: "Check page", item: "page", missing: "I couldn’t verify the latest record here. Open the website’s record history to check the status and full dates." },
  SearchPublicSite: { label: "Check search results", item: "page", missing: "I couldn’t verify these search results. Use the reviewed website’s search and try again." },
  ReadStatement: { label: "Read statement", item: "page", missing: "I couldn’t find one amount due and one due date on this page." },
  ReadCalendar: { label: "Check appointment", item: "appointment", missing: "I couldn’t read an open appointment. Open the one you want me to check." },
  SaveMailAppointment: { label: "Check saved appointment", item: "appointment", missing: "I couldn’t verify the saved appointment. Open it on your calendar and try again." },
  SurfaceOutcome: { label: "", item: "item", missing: "I couldn’t confirm this step yet." },
};

const notCounted = (check: Exclude<GuidedCheck, "Confirmed">, step: GuidedStep | undefined): string => {
  const { item, missing } = checks[step?.tag ?? "SurfaceOutcome"];
  switch (check) {
    case "NotFound": return step?.tag === "ReachNamedPage" ? `I couldn’t verify “${step.subject}” on this page. Check the page again or try another link.` : missing;
    case "Several": return "I found more than one amount due or due date on this page.";
    case "Past": return "This is an earlier statement. Open the current one.";
    case "Changed": return `The ${item} changed while I checked it. Check it again.`;
    case "Covered": return "Something on the website covers the page. Close it or answer it there, then check again.";
    case "Used": return `You already used this ${item} for an earlier step. Open the next one.`;
    case "PrivateForm": return privateFormRecovery;
    case "CategoryOffered": return "Use the category name shown on this website, then check the price order again.";
    case "Refused": return "I couldn’t confirm this step yet.";
  }
};

const selectAuthority = (setup: Setup | undefined) => guidedAuthority(setup, window.location.hash);
const selectGraceOpen = (workspace: Workspace | undefined) => workspace !== undefined && workspace.assistant.presentation !== "Closed";

type VoiceSpeed = NonNullable<GraceVoiceMenuProps["speed"]>;
const speedOfPace: Record<Pace, VoiceSpeed> = { Slower: "slower", Normal: "normal", Faster: "faster" };
const paceOfSpeed: Record<VoiceSpeed, Pace> = { slower: "Slower", normal: "Normal", faster: "Faster" };

function GraceVoice({ expanded }: { expanded: boolean }) {
  const { workspace, can, send } = useWorkspace();
  if (!workspace) return null;
  const preferences = workspace.preferences.session;
  const setPreferences = (settings: typeof preferences) => {
    const event = { type: "changePreferences", settings } as const;
    if (can(event)) void send(event);
  };
  const repeat = { type: "interact", input: { tag: "RepeatReply", audible: preferences.voiceOutput } } as const;
  const startOver = { type: "newConversation" } as const;
  return (
    <GraceVoiceMenu
      side={expanded ? "bottom" : "top"}
      voiceOn={preferences.voiceOutput}
      onVoiceChange={(voiceOutput) => setPreferences({ ...preferences, voiceOutput })}
      speed={speedOfPace[preferences.pace]}
      onSpeedChange={(speed) => setPreferences({ ...preferences, pace: paceOfSpeed[speed] })}
      canRepeat={can(repeat)}
      onRepeat={() => { if (can(repeat)) void send(repeat); }}
      canStartOver={can(startOver)}
      onNewConversation={() => { if (can(startOver)) void send(startOver); }}
    />
  );
}

function spokenSplit(text: string, fraction: number) {
  if (fraction >= 1) return { said: text, rest: "" };
  const reached = text.indexOf(" ", Math.floor(text.length * fraction));
  const cut = fraction <= 0 ? 0 : reached < 0 ? text.length : reached;
  return { said: text.slice(0, cut), rest: text.slice(cut).trim() };
}

const Transcript = memo(function Transcript({ messages, speaking, thinking, streaming, inserted }: {
  messages: Workspace["assistant"]["conversation"]["messages"];
  speaking: number | undefined;
  thinking: boolean;
  streaming?: StreamingReply;
  inserted?: { readonly afterIndex: number; readonly node: ReactNode };
}) {
  return (
    <>
      {messages.map((message, index) => {
        const bubble = message.author === "HumanMessage"
          ? <Said>{message.text}</Said>
          : index !== messages.length - 1 || speaking === undefined
            ? <Answered>{message.text}</Answered>
            : (() => {
                const { said, rest } = spokenSplit(message.text, speaking);
                return <GraceBubble activity="speaking" rest={rest}>{said || undefined}</GraceBubble>;
              })();
        return (
          // eslint-disable-next-line @eslint-react/no-array-index-key -- the transcript only grows at its end
          <Fragment key={index}>
            {bubble}
            {inserted?.afterIndex === index && inserted.node}
          </Fragment>
        );
      })}
      {thinking && (streaming?.text && !streaming.interrupted
        ? <GraceBubble activity="working" activityLabel={streaming.activity || "Grace is answering"}>{streaming.text}</GraceBubble>
        : <GraceBubble activity="thinking" activityLabel={streaming?.activity || "Grace is thinking"} />)}
      {!thinking && streaming?.interrupted && streaming.text && (
        <GraceBubble stopped="Interrupted">{streaming.text.replace(/[.,;:!?…]+$/, "")}</GraceBubble>
      )}
    </>
  );
});

// spec/app/conversation.md, "Without the internet, only something blocked shows the no-internet message, and typed messages wait"; spec/app/conversation.md, "Offline, the no-internet message offers the tablet's one step"
function Outage({ conversation, connectivity, onConnect, onRemove }: {
  conversation: Workspace["assistant"]["conversation"];
  connectivity: Connectivity;
  onConnect: () => void;
  onRemove: (position: number, text: string) => void;
}) {
  return (
    <>
      {/* eslint-disable-next-line @eslint-react/no-array-index-key -- two waiting messages may say the same */}
      {conversation.waiting.map((text, position) => <UserBubble key={position} waiting onRemove={() => onRemove(position, text)}>{text}</UserBubble>)}
      {showsOutage(connectivity === "Online", conversation) && (
        <GraceBubble tone="system" role="status" action={<GraceBubbleAction onClick={onConnect}>{networkStepWords(connectivity)}</GraceBubbleAction>}>{conversation.outage}</GraceBubble>
      )}
      <AccountNeedMessage />
    </>
  );
}

// spec/app/setup.md, "Each state has one sentence and one action"
function AccountNeedMessage() {
  const { need, open } = useAccountNeed();
  if (!accountNeedStopsGrace(need)) return null;
  return (
    <GraceBubble tone="system" role="status"
      action={<GraceBubbleAction data-story='spec/app/setup.md, "Story: Know when my Grace account needs me"' data-quint="accountNeedAction" onClick={open}>{accountNeedAction(need)}</GraceBubbleAction>}>
      {accountNeedWords(need)}
    </GraceBubble>
  );
}

type ComposerProps = {
  conversationDraft: string;
  generation: number;
  typing: boolean;
  expanded: boolean;
  localCommands: boolean;
  reasoningAvailable: boolean;
  needsInternet: boolean;
  turn: Workspace["assistant"]["conversation"]["turn"];
  voice: Workspace["assistant"]["conversation"]["voice"];
  canTalk: boolean;
  gettingReady: boolean;
  needsMicPermission: boolean;
  talk: (acknowledged?: VoiceNotice) => void;
  interact: (input: Interaction) => void;
  editDraft: (text: string) => Promise<unknown>;
  current: () => Workspace;
  requestGuide: (revision: number) => Promise<boolean>;
  say: ReturnType<typeof useWorkspace>["say"];
  heard: string | undefined;
  onAttach: (choice: string) => void;
};

const graceAttachOptions: AttachOption[] = [
  { id: "camera", label: "Take a photo", icon: <Camera size={22} strokeWidth={2.2} aria-hidden /> },
  { id: "photo", label: "Choose a photo", icon: <ImageIcon size={22} strokeWidth={2.2} aria-hidden /> },
  { id: "file", label: "Choose a file", icon: <FileText size={22} strokeWidth={2.2} aria-hidden /> },
];

// spec/app/assistant.md, "Story: Keep voice and typing available in either Grace window"
function GraceComposer({
  conversationDraft, generation, typing, expanded, localCommands, reasoningAvailable, needsInternet, turn, voice,
  canTalk, gettingReady, needsMicPermission, talk, interact, editDraft, current, requestGuide, say, heard, onAttach,
}: ComposerProps) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const pendingEditRef = useRef<Promise<unknown>>(Promise.resolve());
  const [draft, setDraft] = useDraft(conversationDraft, typing, generation);
  // spec/app/conversation.md, "A tap on Talk is answered at once, and Mic on shows only once she is being recorded"
  const mic = micSwitch(useMicOpening(), voice);
  return (
    <GraceDock value={heard ?? draft} listening={heard !== undefined} placeholder={localCommands ? "Type a Passwords command" : needsInternet ? "Type a message" : undefined} maxLines={expanded ? 6 : 4} mic={mic === "MicOn"} micStarting={mic === "MicStarting"}
      data-story='spec/app/assistant.md, "Story: Keep voice and typing available in either Grace window"'
      data-quint="sendDraft"
      attach={!localCommands ? (
        <GraceAttachMenu
          options={graceAttachOptions}
          onChoose={onAttach}
          data-story='spec/app/files.md, "Story: Save, share and remove the chosen file"'
          data-quint="saveFiles"
        />
      ) : undefined}
      quiet={((localCommands || (!reasoningAvailable && !needsInternet)) && passwordDirection(draft) === "NoPasswordGuide") || (turn === "Thinking" && heard === undefined)}
      micUnavailable={!canTalk ? (localCommands ? "Type a Passwords command" : gettingReady ? "Getting ready…" : "Type your request") : needsMicPermission ? "Allow the microphone to talk to Grace" : undefined}
      onFixMic={needsMicPermission ? () => talk() : undefined} fixMicLabel={needsMicPermission ? "Allow mic" : undefined}
      onMicChange={(on) => { if (on && canTalk) talk(); else if (!on) interact({ tag: "StopVoice" }); }}
      onFieldFocus={(event) => { fieldRef.current = event.currentTarget; interact({ tag: "TypeIntoChat" }); }}
      onValueChange={(text) => {
        setDraft(text);
        const edit = editDraft(text).catch(() => undefined);
        pendingEditRef.current = pendingEditRef.current.then(() => edit);
      }}
      onSend={() => {
        void pendingEditRef.current.then(async () => {
          const state = current();
          const revision = state.assistant.conversation.draftRevision;
          const guided = await requestGuide(revision);
          if (guided) { setDraft(""); return; }
          if (localPasswordCommands(state.device)) return;
          const sent = await say({ tag: "SendDraft", revision });
          if (sent && current().assistant.conversation.waiting.length > 0) setDraft("");
          if (sent && fieldRef.current?.isConnected && current().assistant.keyboard === "NoKeyboard") fieldRef.current.blur();
        });
      }} />
  );
}

const walkthroughReviewLabels: TaskReviewLabels = {
  heading: "Review {who}",
  note: "You submit this yourself on the website.",
  stale: "These details changed",
};

const walkthroughCheckLabels: OutcomeCheckLabels = {
  ...billCheckLabels,
  message: "Please don’t submit again until you’ve checked {site}.",
  status: {
    ...paymentStatusLabels,
    completed: "Completed",
    name: "Action",
  },
};

function siteHost(origin: string): string {
  return URL.parse(origin)?.hostname || origin || "the website";
}

function formatMoney(minor: number, currency: string): string {
  const code = currency || "USD";
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code }).format(minor / 100);
  } catch {
    return `$${(minor / 100).toFixed(2)}`;
  }
}

function reviewRowsFor(proposal: Workspace["commitment"]["proposal"], today = 0, feeShown = false): TaskReviewRow[] {
  switch (proposal.tag) {
    case "WalkthroughTerms": {
      const wt = proposal.walkthrough;
      return [
        { label: "Action", value: wt.summary },
        ...(wt.priced ? [{ label: "Amount", value: formatMoney(wt.cost, wt.currency || "USD") }] : []),
        { label: "Frequency", value: wt.recurring ? "Recurring" : "One-time" },
        ...(wt.shares.length > 0 ? [{ label: "Details shared", value: wt.shares.join(", ") }] : []),
      ];
    }
    case "PayTerms": {
      const { amount, fee, date, from } = payTerms(proposal.pay, today, feeShown);
      return [
        { label: "Amount", value: amount },
        { label: "Fee", value: fee },
        { label: "Date", value: date },
        { label: "From", value: from },
      ];
    }
    case "BookTerms": {
      const book = proposal.book;
      return [
        { label: "Visit", value: book.service },
        ...(book.slot.venue ? [{ label: "Where", value: book.slot.venue }] : []),
        ...(book.priced ? [{ label: "Cost", value: formatMoney(book.cost, book.currency || "USD") }] : []),
      ];
    }
    case "NoTerms":
      return [];
  }
}

type WalkthroughSectionProps = {
  workspace: Workspace;
  canAbandon: boolean;
  onContinue: () => void;
  onAbandon: () => void;
};

function WalkthroughSection({ workspace, canAbandon, onContinue, onAbandon }: WalkthroughSectionProps) {
  const { assistant, execution } = workspace;
  if (execution.phase === "Idle") return null;
  if (assistant.activity === "UserWait" || execution.phase === "Blocked") {
    return (
      <TaskProblem
        text={assistant.checkpoint || execution.reason || "Complete this private step on the website."}
        question="Let me know when you're ready for Grace to continue."
        actions={
          <AnswerChips>
            <AnswerChip data-story='spec/app/billCues.md, "Story: Say or tap Continue and get the next step"' data-quint="putsTheTaskToWork" onClick={onContinue}>I'm done — continue</AnswerChip>
            {canAbandon && <AnswerChip data-story='spec/app/workspace.md, "Story: Leave and return without hidden work"' data-quint="abandonTask" onClick={onAbandon}>End this task</AnswerChip>}
          </AnswerChips>
        }
      />
    );
  }
  if (assistant.activity === "DoingWork") {
    return <WorkingLabel text={assistant.checkpoint || "Working on the website"} />;
  }
  if (assistant.activity === "Paused") {
    return (
      <div data-answers="" className="flex flex-none flex-wrap items-center justify-between gap-3">
        <WorkingLabel paused text={assistant.checkpoint || "Walkthrough"} pausedText="Paused" />
        <div className="flex flex-wrap items-center justify-end gap-3">
          {resumeAvailable(workspace, "Person") && <AnswerChip data-story='spec/app/billCues.md, "Story: Say or tap Continue and get the next step"' data-quint="putsTheTaskToWork" onClick={onContinue}>Continue task</AnswerChip>}
          {canAbandon && <AnswerChip data-story='spec/app/workspace.md, "Story: Leave and return without hidden work"' data-quint="abandonTask" onClick={onAbandon}>End this task</AnswerChip>}
        </div>
      </div>
    );
  }
  return null;
}

// spec/app/workspace.md, "After a restart her saved attempts come back, and one that may have been sent is looked at before another"
function EarlierAttemptNotice({ onLook, onLooked }: { onLook: (attempt: Commitment) => Promise<boolean>; onLooked: (attempt: Commitment) => Promise<boolean> }) {
  const [earlier] = useEarlierAttempts();
  if (earlier === undefined) return null;
  return (
    <div data-story={'spec/app/workspace.md, "Story: Tap the website\'s button myself, and keep what may have happened"'} data-quint="attemptsToLookAt" className="flex flex-none flex-col gap-3">
      <GraceBubble role="status" aria-label="Earlier attempt not confirmed">{lookFirstWords(earlier)} It was on {siteHost(earlier.key.origin)}.</GraceBubble>
      <AnswerChips>
        <AnswerChip onClick={() => void onLook(earlier)}>Open {siteHost(earlier.key.origin)}</AnswerChip>
        <AnswerChip data-tablet-only="true" onClick={() => void onLooked(earlier)}>I’ve looked</AnswerChip>
      </AnswerChips>
    </div>
  );
}

type CommitmentSectionProps = {
  workspace: Workspace;
  compact: boolean;
  onApprove: () => Promise<boolean>;
  onCheckApproval: () => Promise<boolean>;
  onDecline: () => void;
  onObserveTap: () => void;
  onCheckOutcome: () => Promise<boolean>;
  onRetrySave: () => void;
};

function compactCardHeight(workspace: Workspace, hasPlan: boolean, resolvedSuperseded: boolean): number | undefined {
  const { commitment, execution, assistant } = workspace;
  if (commitment.stage === "Guarded" && !(commitment.confirmed && resolvedSuperseded)) {
    return Math.min(560, 412 + reviewRowsFor(commitment.proposal).length * 44);
  }
  if (commitment.stage === "Checking" || commitment.saveError || (commitment.stage === "Resolved" && !resolvedSuperseded)) {
    return 450;
  }
  if (!hasPlan && execution.phase !== "Idle" &&
      (assistant.activity === "UserWait" || assistant.activity === "Paused" || execution.phase === "Blocked")) {
    return 440;
  }
  return undefined;
}

// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
// spec/app/workspace.md, "Story: Tap the website's button myself, and keep what may have happened"; spec/app/workspace.md, "Story: Leave and return without hidden work"
// spec/app/commitment.md, "Story: A bill that needs Susan's OK waits at the review"
function CommitmentSection({ workspace, compact, onApprove, onCheckApproval, onDecline, onObserveTap, onCheckOutcome, onRetrySave }: CommitmentSectionProps) {
  const [approval, setApproval] = useState<{ key: string; failed?: boolean }>();
  const okCheck = useOkCheck();
  const noNumber = useNoNumber();
  const today = useToday();
  const feeShown = useFeeShown();
  const { commitment, device, browser, assistant } = workspace;
  if (commitment.stage === "Reviewed" && commitment.saveError) {
    return (
      <>
        <PageText role="alert">{commitment.key.kind === "BillPay" ? "Wait a moment before you tap Submit payment." : "Wait a moment before you tap the website’s button."} I couldn’t save this review on the tablet.</PageText>
        <AnswerChips>
          <AnswerChip data-story={'spec/app/workspace.md, "Story: Tap the website\'s button myself, and keep what may have happened"'} data-quint="journalCommitment" onClick={onRetrySave}>Try again</AnswerChip>
          <AnswerChip data-story='spec/app/workspace.md, "Story: Leave and return without hidden work"' data-quint="abandonTask" onClick={onDecline}>Cancel</AnswerChip>
        </AnswerChips>
      </>
    );
  }
  if (commitment.stage === "Empty" || commitment.stage === "Draft" || commitment.stage === "Reviewed") return null;
  const host = siteHost(commitment.key.origin);
  if (commitment.stage === "Guarded") {
    const tokens = {
      deviceVersion: device.contextVersion,
      browserRevision: browser.revision,
      taskVersion: assistant.workVersion,
      revision: commitment.revision,
      attempt: commitment.attempt,
    };
    const caregiverHold = commitment.ok === "OkNeeded" || commitment.ok === "OkAsked" || commitment.ok === "OkRefused";
    const unanswered = commitment.ok === "OkNotChecked" && okCheck === "Unanswered";
    const approvable = !caregiverHold && canConfirmCommitment(workspace, tokens, false, "Person");
    const confirmed = mayPointAtSubmit(commitment);
    const leftReview = commitment.live && !commitment.fresh;
    const key = JSON.stringify([assistant.taskId, commitment.attempt, leftReview ? "left" : tokens, commitment.ok]);
    const busy = approval?.key === key && approval.failed === undefined;
    const failed = approval?.key === key && approval.failed === true;
    const act = (action: () => Promise<boolean>) => {
      const attempt = { key };
      setApproval(attempt);
      const report = (ok: boolean) => setApproval((current) => current === attempt ? { key, failed: !ok } : current);
      void action().then(report, () => report(false));
    };
    const action = commitment.proposal.tag === "WalkthroughTerms" ? commitment.proposal.walkthrough.summary
      : commitment.proposal.tag === "BookTerms" ? "Book appointment" : "Submit payment";
    const labels = commitment.key.kind === "BillPay"
      ? billReviewLabels
      : commitment.key.kind === "AppointmentBooking"
        ? bookingReviewLabels
        : walkthroughReviewLabels;
    return (
      <>
        <TaskReviewCard
          data-story={'spec/app/commitment.md, "Story: Hear the website\'s review and tap its button myself"'} data-quint="review"
          who={host}
          rows={reviewRowsFor(commitment.proposal, today, feeShown)}
          stale={!commitment.fresh}
          labels={labels}
          className={compact ? "gap-3 py-4" : undefined}
        />
        {caregiverHold && <PageText role="status">{commitment.ok === "OkAsked" ? "Waiting for your caregiver" : commitment.ok === "OkRefused" ? "Your caregiver said not now." : "I need your caregiver’s OK before I can show you where to pay."}</PageText>}
        {commitment.ok === "OkNotChecked" && okCheck === "Checking" && <PageText role="status">Checking whether this payment needs your caregiver’s OK…</PageText>}
        {unanswered && <PageText role="status">I can’t check right now whether this payment needs your caregiver’s OK. You can still tap the website’s button yourself.</PageText>}
        {commitment.ok === "OkGiven" && !confirmed && !failed && <PageText role="status">Your caregiver said yes. Please check the payment details.</PageText>}
        {failed && leftReview && <PageText role="alert">I can’t tell from this page whether it was sent. Open the page that shows your {commitment.key.kind === "BillPay" ? "payment" : commitment.key.kind === "AppointmentBooking" ? "booking" : "order"}, then check again.</PageText>}
        {failed && !leftReview && <PageText role="alert">I couldn’t verify this review. Check your connection and the website, then try again. If the review has expired, cancel and start again.</PageText>}
        <AnswerChips>
          {unanswered && !leftReview && <AnswerChip data-story={'spec/app/workspace.md, "Story: Tap the website\'s button myself, and keep what may have happened"'} data-quint="checkSusansOk" disabled={busy || !commitment.fresh} onClick={() => act(onCheckApproval)}>Check again</AnswerChip>}
          {commitment.ok === "OkNeeded" && <AnswerChip data-story={'spec/app/workspace.md, "Story: Tap the website\'s button myself, and keep what may have happened"'} data-quint="askSusan" disabled={busy || !commitment.fresh} onClick={() => act(onCheckApproval)}>Ask my caregiver</AnswerChip>}
          {commitment.ok === "OkAsked" && <AnswerChip data-story={'spec/app/workspace.md, "Story: Tap the website\'s button myself, and keep what may have happened"'} data-quint="receiveSusansAnswer" disabled={busy || !commitment.fresh} onClick={() => act(onCheckApproval)}>Check for a reply</AnswerChip>}
          {leftReview && <AnswerChip data-story={'spec/app/workspace.md, "Story: Tap the website\'s button myself, and keep what may have happened"'} data-quint="recordCommitment" disabled={busy} onClick={() => act(onCheckOutcome)}>Check again</AnswerChip>}
          {!confirmed && <AnswerChip data-story={'spec/app/workspace.md, "Story: Tap the website\'s button myself, and keep what may have happened"'} data-quint="confirmCommitment" data-tablet-only="true" disabled={!approvable || busy} onClick={() => act(onApprove)}>Yes, that's right</AnswerChip>}
          {canObserveCommitmentTap(workspace, tokens, "Host") && (
            <AnswerChip data-story={'spec/app/workspace.md, "Story: Tap the website\'s button myself, and keep what may have happened"'} data-quint="observeCommitmentTap" data-tablet-only="true" aria-label={confirmed ? "I already tapped " + action : undefined} onClick={onObserveTap}>{confirmed ? "I tapped it on the website" : "I already tapped submit"}</AnswerChip>
          )}
          <AnswerChip data-story='spec/app/workspace.md, "Story: Leave and return without hidden work"' data-quint="abandonTask" onClick={onDecline}>Cancel</AnswerChip>
        </AnswerChips>
      </>
    );
  }
  const baseLabels = commitment.key.kind === "BillPay"
    ? billCheckLabels
    : commitment.key.kind === "AppointmentBooking"
      ? bookingCheckLabels
      : walkthroughCheckLabels;
  const labels: OutcomeCheckLabels = {
    ...baseLabels,
    status: {
      ...baseLabels.status,
      scheduled: commitment.key.kind === "AppointmentBooking" ? "Booked" : "Scheduled",
      completed: commitment.key.kind === "BillPay" ? "Paid" : "Completed",
    },
  };
  const resolved = commitment.stage === "Resolved" && !commitment.saveError;
  return (
    <OutcomeCheckCard
      site={host}
      labels={labels}
      title={resolved ? (commitment.result === "NotSubmitted" ? "Not submitted" : "Website result") : undefined}
      message={commitment.saveError
        ? "The website recorded the result, but saving it locally didn’t work."
        : commitment.stage === "Checking" && noNumber ? noNumberWords
          : commitment.evidence || undefined}
      onCheck={commitment.stage === "Checking" ? () => void onCheckOutcome() : undefined}
      onRetrySave={commitment.saveError ? onRetrySave : undefined}
      className={compact ? "gap-3 py-4" : undefined}
      result={resolved ? {
        status: commitmentStatuses[commitment.result],
        company: host,
        reference: commitment.reference || undefined,
      } : undefined}
    />
  );
}

type GuidedPlanSectionProps = {
  plan: Workspace["plan"];
  status: string | null;
  expanded: boolean;
  keyedPlanSteps: readonly { step: GuidedStep; key: string }[];
  next: number;
  currentStep: GuidedStep | undefined;
  recoveryInstruction: string | undefined;
  stepKind: GuidedStep["tag"];
  recoveredSave: Extract<Workspace["plan"]["saveRecovery"], { tag: "GuidedSaveReconcile" }> | undefined;
  showCalendarAction: boolean;
  canAbandon: boolean;
  onOpenCalendar: () => void;
  onAbandon: () => void;
};

function GuidedPlanSection({
  plan, status, expanded, keyedPlanSteps, next, currentStep, recoveryInstruction,
  stepKind, recoveredSave, showCalendarAction, canAbandon, onOpenCalendar, onAbandon,
}: GuidedPlanSectionProps) {
  return (
    <section aria-label="Task plan" className="flex flex-col gap-2 rounded-window bg-bubble px-5 py-2.5 text-grace-ink">
      {status && <p className="text-body font-semibold">{status}</p>}
      {expanded ? (
        <>
          <blockquote className="text-body">{plan.originalAsk}</blockquote>
          <ol className="flex flex-col gap-2">
            {keyedPlanSteps.map(({ step, key }, index) => {
              const displayed = index === next && currentStep ? currentStep : step;
              return <li key={key} aria-current={index === next ? "step" : undefined}>
                {index < next ? plan.receipts[index]?.evidence : index === next && recoveryInstruction ? recoveryInstruction : stepInstruction(displayed)}
              </li>;
            })}
          </ol>
        </>
      ) : <p aria-current={currentStep ? "step" : undefined}>{recoveryInstruction ?? (stepKind === "SaveMailAppointment" && plan.savedOccurrence ? "Check the appointment saved to your calendar." : currentStep ? stepInstruction(currentStep) : plan.receipts.at(-1)?.evidence)}</p>}
      {recoveredSave && <AnswerChips>
        {showCalendarAction && <AnswerChip onClick={onOpenCalendar}>Open Calendar</AnswerChip>}
        {canAbandon && <AnswerChip data-story='spec/app/workspace.md, "Story: Leave and return without hidden work"' data-quint="abandonTask" onClick={onAbandon}>End this task</AnswerChip>}
      </AnswerChips>}
    </section>
  );
}

function recoveryInstructionFor(
  plan: Workspace["plan"],
  currentStep: GuidedStep | undefined,
  recoveredSave: Extract<Workspace["plan"]["saveRecovery"], { tag: "GuidedSaveReconcile" }> | undefined,
  reopenMail: boolean,
): string | undefined {
  if (recoveredSave) {
    return recoveredSave.occurrence
      ? "Open the saved appointment in Calendar to check it."
      : "The save was interrupted. Check your calendar before asking to save this appointment again.";
  }
  if (reopenMail) return "Reopen the original email and check it before reviewing the appointment.";
  if (needsRecoveredPublicTab(plan) && (currentStep?.tag === "SearchPublicSite" || currentStep?.tag === "SortPublicListing")) {
    return `Open a public page on ${currentStep.origin} in Internet. Allow Grace to read it, then choose Resume Grace.`;
  }
  return undefined;
}

function ReadPlanReviewSection({
  goal,
  keyedReviewSteps,
  failed,
  onStart,
}: {
  goal: string;
  keyedReviewSteps: readonly { step: GuidedStep; key: string }[];
  failed: boolean;
  onStart: () => void;
}) {
  return (
    <section aria-label="Review read plan" className="flex flex-col gap-2 rounded-window bg-bubble px-5 py-2.5 text-grace-ink">
      <blockquote className="text-body">{goal}</blockquote>
      <p className="text-body">I can check the items you open. These checks leave any requested changes for separate review.</p>
      <ol aria-label="Read plan" className="list-decimal pl-6">
        {keyedReviewSteps.map(({ step, key }) =>
          <li key={key}>{step.tag === "SortPublicListing" || step.tag === "ReadLatestRecord" || step.tag === "SearchPublicSite" ? stepInstruction(step) : guidedDetails(step).subject}</li>)}
      </ol>
      {failed && <p role="status">Grace couldn’t start this plan. Check your account and device storage, then try again.</p>}
      <AnswerChips><AnswerChip data-tablet-only="true" onClick={onStart}>Start read plan</AnswerChip></AnswerChips>
    </section>
  );
}

function useCompactCommitmentLayout(workspace: Workspace | undefined, onHeightChange: (height: number) => void) {
  const [resolvedAt, setResolvedAt] = useState<{ key: string; messages: number }>();
  const resolvedKey = workspace && (workspace.commitment.stage === "Resolved" || (workspace.commitment.stage === "Guarded" && workspace.commitment.confirmed)) && !workspace.commitment.saveError
    ? `${workspace.commitment.key.origin}|${workspace.commitment.key.ref}|${workspace.commitment.revision}|${workspace.commitment.attempt}`
    : undefined;
  const messageCount = workspace?.assistant.conversation.messages.length ?? 0;
  if (resolvedKey !== undefined && resolvedAt?.key !== resolvedKey) {
    setResolvedAt({ key: resolvedKey, messages: messageCount });
  } else if (resolvedKey === undefined && resolvedAt !== undefined) {
    setResolvedAt(undefined);
  }
  const resolvedSuperseded = workspace !== undefined && resolvedKey !== undefined &&
    resolvedAt?.key === resolvedKey &&
    (messageCount > resolvedAt.messages || workspace.assistant.conversation.turn === "Thinking" || workspace.execution.phase !== "Idle");
  const compactHeight = workspace && workspace.assistant.presentation !== "Expanded"
    ? compactCardHeight(workspace, workspace.plan.steps.length > 0, resolvedSuperseded)
    : undefined;
  const reportCompactHeight = useCallback(
    (node: HTMLDivElement | null) => {
      if (node && compactHeight !== undefined) onHeightChange(compactHeight);
    },
    [compactHeight, onHeightChange],
  );
  return { resolvedAt, resolvedSuperseded, compactHeight, reportCompactHeight };
}

function WalkthroughPrepControls({
  hasPlan,
  prep,
  workspace,
  onConfirmFacts,
  onDisputeFacts,
  onChoosePay,
  onDecideFill,
  onComplete,
  onEndBill,
}: {
  hasPlan: boolean;
  prep: ReturnType<typeof useWalkthroughPrep>;
  workspace: Workspace;
  onConfirmFacts: () => void;
  onDisputeFacts: () => void;
  onChoosePay: (pay: Proposal) => void;
  onDecideFill: (choice: "GraceFills" | "PersonFills") => void;
  onComplete: (summary: string) => void;
  onEndBill: (words: string) => void;
}) {
  const today = useToday();
  if (hasPlan) return null;
  const { browser, device, execution } = workspace;
  const unreviewed = !reviewIsOpen(workspace);
  const working = execution.phase === "Observed" && unreviewed;
  const billInView = billUnderWay(prep) && unreviewed && (working || execution.phase === "NeedObservation") &&
    workspace.assistant.conversation.turn !== "Thinking" && device.surface === "Browser" &&
    URL.parse(tabUrl(activeTab(browser)))?.origin === prep.key.origin;
  const words = billWords(prep);
  const choices = billChoices(prep, today);
  const offer = fillOffer(prep, today);
  return (
    <>
      {words !== undefined && <PageText role="status" data-story='spec/app/prep.md, "Story: Understand the bill before deciding how to pay"' data-quint="readFacts">{words}</PageText>}
      {prep.phase === "Choosing" && !prep.factsConfirmed && (
        <AnswerChips>
          <AnswerChip data-story='spec/app/prep.md, "Story: Understand the bill before deciding how to pay"' data-quint="confirmFacts" data-tablet-only="true" onClick={onConfirmFacts}>{"Yes, that's right"}</AnswerChip>
          <AnswerChip data-story='spec/app/prep.md, "Story: Understand the bill before deciding how to pay"' data-quint="disputeFacts" onClick={onDisputeFacts}>{"That doesn't look right"}</AnswerChip>
        </AnswerChips>
      )}
      {(prep.phase === "AlreadyUnderWay" || prep.phase === "NothingNeeded") && (
        <AnswerChips>
          <AnswerChip data-story='spec/app/prep.md, "Story: Understand the bill before deciding how to pay"' data-quint="disputeFacts" onClick={onDisputeFacts}>{"That doesn't look right"}</AnswerChip>
        </AnswerChips>
      )}
      {choices.length > 0 && (
        <AnswerChips>{choices.map(({ words: chosen, pay }) =>
          <AnswerChip key={chosen} data-story='spec/app/prep.md, "Story: Understand the bill before deciding how to pay"' data-quint="choose" data-tablet-only="true" onClick={() => onChoosePay(pay)}>{chosen}</AnswerChip>)}</AnswerChips>
      )}
      {offer !== undefined && <PageText role="status" data-story='spec/app/prep.md, "Story: Understand the bill before deciding how to pay"' data-quint="decideFill">{offer}</PageText>}
      {prep.phase === "Preparing" && prep.fillBy === "NotAsked" && (
        <AnswerChips>
          <AnswerChip data-story='spec/app/prep.md, "Story: Understand the bill before deciding how to pay"' data-quint="decideFill" data-tablet-only="true" onClick={() => onDecideFill("GraceFills")}>Yes, fill it in</AnswerChip>
          <AnswerChip data-story='spec/app/prep.md, "Story: Understand the bill before deciding how to pay"' data-quint="decideFill" data-tablet-only="true" onClick={() => onDecideFill("PersonFills")}>{"No, I'll do it"}</AnswerChip>
        </AnswerChips>
      )}
      {billInView && (
        <AnswerChips>{billAnswers.map(billAnswerWords).map((words) =>
          <AnswerChip key={words} data-story='spec/app/billCues.md, "Story: Pay my bill with my own taps while Grace keeps pace"' data-quint="billAnswers"
            onClick={() => onEndBill(words)}>{words}</AnswerChip>)}</AnswerChips>
      )}
      {working && !billUnderWay(prep) && workspace.assistant.goal !== "" && (
        <AnswerChips>
          <AnswerChip onClick={() => onComplete(workspace.assistant.goal)}>Mark task done</AnswerChip>
        </AnswerChips>
      )}
    </>
  );
}

// spec/app/browserControls.md, "Story: Find a sign-in code"
function WebsiteCodeHelp({ workspace }: { workspace: Workspace }) {
  const runtime = useRuntime();
  const { send } = useWorkspace();
  const seen = usePageObservation();
  const setup = useSetupSelector((state) => state);
  const local = useAccountsSelector((state) => !!state && mailAccounts(state).length > 0);
  const [from, setFrom] = useState<{ version: number; tab: number; load: number; page: ObservedPage }>();
  const [look, setLook] = useState<CodeLook | "Looking">("Looking");
  const tab = activeTab(workspace.browser);
  const device = workspace.device;
  const find = (page: ObservedPage, version: number) => {
    setLook("Looking");
    void runtime.runPromise(findWebsiteCode(page, version)).then(setLook);
  };
  if (device.surface === "Email" && from?.version === device.contextVersion && tab.id === from.tab && tab.loadVersion === from.load) {
    return <>
      {look === "Looking" && <PageText role="status" data-story='spec/app/browserControls.md, "Story: Find a sign-in code"' data-quint="codeSearch">I’m looking for the email with your code. It can take a minute.</PageText>}
      {look === "NotHere" && <PageText role="status" data-story='spec/app/browserControls.md, "Story: Find a sign-in code"' data-quint="codeSearch">It hasn’t come yet.</PageText>}
      <AnswerChips>
        {look === "NotHere" && <AnswerChip data-story='spec/app/browserControls.md, "Story: Find a sign-in code"' data-quint="codeSearch" onClick={() => find(from.page, from.version)}>Look again</AnswerChip>}
        <AnswerChip data-story='spec/app/workspace.md, "Story: Leave and return without hidden work"' data-quint="visit"
          onClick={() => void send({ type: "visit", destination: "Browser" })}>Back to website</AnswerChip>
      </AnswerChips>
    </>;
  }
  if (device.surface !== "Browser" || !seen || !observedOnActiveTab(seen, workspace) || !tab.secure || safeLocation(tabUrl(tab)) !== seen.result.url) return null;
  const owner = surfaceOwner(setup, window.location.hash);
  const mailbox = owner === "Ours" ? local : owner === "Hosted" && !!setup && mayReadManaged(setup.graceAccount, setup.googleLink, "ManagedEmail");
  const help = websiteCodeHelp(seen, mailbox);
  if (help === "LookOnYourPhone") return <PageText role="status" data-story='spec/app/browserControls.md, "Story: Find a sign-in code"' data-quint="codeHelp">Look on your phone for a text with a code.</PageText>;
  if (help !== "CheckMyEmail") return null;
  return <AnswerChips><AnswerChip data-story='spec/app/browserControls.md, "Story: Find a sign-in code"' data-quint="codeHelp"
    onClick={() => {
      void runtime.runPromise(openWebsiteEmail(seen)).then((version) => {
        if (version === undefined) return;
        setFrom({ version, tab: tab.id, load: tab.loadVersion, page: seen });
        find(seen, version);
      });
    }}>Check my email</AnswerChip></AnswerChips>;
}

function attachChoiceToGrace(
  choice: string,
  current: () => Workspace,
  send: (event: WorkspaceEvent) => Promise<unknown>,
  runtime: ReturnType<typeof useRuntime>,
) {
  const destination = choice === "file" ? "Documents" : "Photos";
  const command = choice === "camera"
    ? ({ kind: "capture" } as const)
    : choice === "file"
      ? ({ kind: "pick", file: "pdf" } as const)
      : ({ kind: "pick", file: "photo" } as const);
  const visit = { type: "visit", destination } as const;
  void (enabled(current(), visit, "Person") ? send(visit) : Promise.resolve()).then(() =>
    runtime.runPromise(Effect.flatMap(FileLibrary, (files) => files.run(command))).catch(() => false),
  );
}

// spec/app/billCues.md, "A bill ends only on a recorded outcome or on her own words"
function useAnswerInHerWords() {
  const { send, say, current } = useWorkspace();
  const [unsentAnswer, setUnsentAnswer] = useState<{ words: string; generation: number }>();
  const writeDraft = async (text: string) =>
    Exit.isSuccess(await send({ type: "interact", input: { tag: "TypeIntoChat" } })) &&
    Exit.isSuccess(await send({ type: "interact", input: { tag: "EditDraft", text } }));
  const sayHerAnswer = async (words: string) => {
    const { keyboard: keyboardBefore, conversation: { draft: unfinished } } = current().assistant;
    const told = await writeDraft(words) &&
      await say({ tag: "SendDraft", revision: current().assistant.conversation.draftRevision }).catch(() => false);
    if (unfinished !== "" || !told) await writeDraft(unfinished);
    if (keyboardBefore !== "ChatKeyboard" && current().assistant.keyboard === "ChatKeyboard") await send({ type: "interact", input: { tag: "DismissKeyboard" } });
    if (!told) setUnsentAnswer({ words, generation: current().assistant.conversation.generation });
  };
  return { unsentAnswer, forgetUnsentAnswer: () => setUnsentAnswer(undefined), sayHerAnswer };
}

function useConnectWifi() {
  const { current, send } = useWorkspace();
  return useCallback(() => {
    if (enabled(current(), closeGrace, "Person")) void send(closeGrace);
    const step = networkStepEvent(current().device.connectivity);
    if (enabled(current(), step, "Person")) void send(step);
  }, [current, send]);
}

function PasswordsMicNotice({ mic }: { mic: ReturnType<typeof usePasswordGuide>["mic"] }) {
  if (mic === "GuideMicUnavailable") return <PageText role="status">Cloud speech is unavailable. You can type a Passwords command.</PageText>;
  if (mic === "GuideMicNoMatch") return <PageText role="status">I couldn’t recognize that Passwords command. Try typing it.</PageText>;
  return null;
}

function NoAnswerNotice({ gettingReady, draft }: { gettingReady: boolean; draft: string }) {
  return gettingReady
    ? <PageText role="status" data-story='spec/app/workspace.md, "Story: Leave and return without hidden work"' data-quint="gettingReady">{startingNotice(draft)}</PageText>
    : <PageText>{unansweredNotice(draft)}</PageText>;
}

function GracePanel({ top, open, onClosed, onHeightChange }: { top: number; open: boolean; onClosed: () => void; onHeightChange: (height: number) => void }) {
  const {
    workspace, can, send, say, current, checkGuidedRead, pointAtReadLink, confirmGuidedName, startReadReview, resumeReadPlan,
    continueWalkthrough, checkBillApproval, approveWalkthroughCommitment, declineWalkthroughCommitment, observeCommitmentTap, completeWalkthrough,
    confirmPrepFacts, disputePrepFacts, choosePrepTerms, decidePrepFill, checkCommitmentOutcome, retryCommitmentSave, lookAtEarlier, lookedAtEarlier,
  } = useWorkspace();
  const guide = usePasswordGuide();
  const prep = useWalkthroughPrep();
  const runtime = useRuntime();
  const [voiceNotice, setVoiceNotice] = useState<VoiceNotice>();
  const authority = useSetupSelector(selectAuthority);
  const [unavailable, setUnavailable] = useState<number>();
  const offered = useReplyControlsSnapshot();
  const [startFailure, setStartFailure] = useState<number>();
  const [endFailure, setEndFailure] = useState<string>();
  const { unsentAnswer, forgetUnsentAnswer, sayHerAnswer } = useAnswerInHerWords();
  const [stepCheck, setStepCheck] = useState<{ key: string; result?: GuidedCheck }>();
  const [linkFeedback, setLinkFeedback] = useState<{ key: string; attempt: symbol; result?: BrowserGuidance }>();
  const keyboard = useKeyboardHeight();
  const heard = useHeard();
  const spoken = useSpoken();
  const streaming = useStreaming();
  const agentStarting = useAgentStarting();
  const connectWifi = useConnectWifi();
  const cancelVoiceNotice = useCallback(() => setVoiceNotice(undefined), []);

  const reviewSteps = workspace?.review.request.steps;
  const planSteps = workspace?.plan.steps;
  const keyedReviewSteps = useMemo(() => (reviewSteps ? keyedSteps(reviewSteps) : []), [reviewSteps]);
  const keyedPlanSteps = useMemo(() => (planSteps ? keyedSteps(planSteps) : []), [planSteps]);
  const { resolvedAt, resolvedSuperseded, compactHeight, reportCompactHeight } = useCompactCommitmentLayout(workspace, onHeightChange);

  if (!workspace) return null;
  const { assistant, plan, review, device, browser } = workspace;
  const conversation = assistant.conversation;
  const offeredControls = (offered?.labels ?? []).map((label, index) => ({ label, index })).filter(({ index }) => {
    const bound = offered?.bounds[index];
    return bound !== undefined && replyControlIsVisible(workspace, bound);
  });
  const blockedOffer = offered?.blocked !== undefined && replyControlIsVisible(workspace, offered.blocked);
  const expanded = assistant.presentation === "Expanded";
  const localCommands = localPasswordCommands(device);
  const needsInternet = talkNeedsInternet(workspace);
  const canTalk = needsInternet || mayOfferTalk(workspace);
  const unanswered = !device.reasoningAvailable || (localCommands && (guide.mic === "GuideMicNoMatch" ||
    (conversation.draft.trim() !== "" && passwordDirection(conversation.draft) === "NoPasswordGuide")));
  const gettingReady = agentStarting && !device.reasoningAvailable && !localCommands;
  const talk = (acknowledged?: VoiceNotice) => {
    if (acknowledged) setVoiceNotice(undefined);
    runtime.runFork(Effect.flatMap(SpeechActions, (speech) =>
      Effect.tap(speech.talk(acknowledged), (notice) => Effect.sync(() => setVoiceNotice(notice)))));
  };
  const needsMicPermission = canTalk && !needsInternet && !device.microphoneAllowed;
  const answerEvent = (text: string): Interaction => ({ tag: "ChooseAnswer", token: conversation.generation, text });
  const answers = conversation.answers.filter((text) => can({ type: "interact", input: answerEvent(text) }));
  // spec/app/interaction.md, "Story: Use the same conversation through every input and window control"
  const interact = (input: Interaction) => { if (can({ type: "interact", input })) void send({ type: "interact", input }); };
  const editDraft = (text: string): Promise<unknown> => {
    const event: WorkspaceEvent = { type: "interact", input: { tag: "EditDraft", text } };
    return can(event) ? send(event) : Promise.resolve();
  };
  const start = { type: "startReadReview", reviewRevision: review.revision } as const;
  const showReview = can(start) && review.request.owner === guidedOwner(authority, review.request.steps);
  const next = plan.receipts.length;
  const currentStep = hasNext(plan) ? nextOutcome(plan) : undefined;
  const hasPlan = plan.steps.length > 0;
  const owner = guidedOwner(authority, plan.steps);
  const ownsPlan = plan.owner === owner;
  const abandon = { type: "abandonTask" } as const;
  const savePlan = plan.steps.some((step) => step.tag === "SaveMailAppointment");
  const status = assistant.activity === "Paused" ? "Paused" : assistant.outcome === "Completed"
    ? savePlan ? "Planned checks complete" : "Read checks complete"
    : null;
  const stop = { type: "stop" } as const;
  const activeWalkthrough = workspace.execution.phase !== "Idle" && !hasPlan;
  const paused = ((hasPlan && ownsPlan) || activeWalkthrough) && resumeAvailable(workspace, "Person");
  const pausable = ((hasPlan && ownsPlan) || activeWalkthrough) && assistant.activity !== "Paused" && can(stop);
  const stepKind = currentStep?.tag ?? "SurfaceOutcome";
  const details = currentStep && guidedDetails(currentStep);
  const recoveredSave = stepKind === "SaveMailAppointment" && plan.saveRecovery.tag === "GuidedSaveReconcile" ? plan.saveRecovery : undefined;
  const reopenMail = stepKind === "SaveMailAppointment" && !recoveredSave && !plan.mail.ref && priorGuidedMail(plan).digest !== "";
  const checkSurface = reopenMail ? "Email" : details?.surface;
  const label = reopenMail ? "Check original email" : stepKind === "SaveMailAppointment" && !plan.savedOccurrence && !recoveredSave?.occurrence ? "" : checks[stepKind].label;
  const calendar = { type: "visit", destination: "Calendar" } as const;
  const closeInterruptedDraft = () => ownsPlan && recoveredSave && !recoveredSave.occurrence
    ? runtime.runPromise(Effect.flatMap(CalendarNews, (news) => news.openRecoveredSaveList(recoveredSave.owner, recoveredSave.calendar)))
    : Promise.resolve(true);
  const openRecoveryCalendar = async () => {
    await closeInterruptedDraft();
    if (enabled(current(), calendar, "Person")) await send(calendar);
    const opened = current();
    const collapse: WorkspaceEvent = { type: "interact", input: { tag: "Resize", expanded: false } };
    if (opened.device.surface === "Calendar" && opened.assistant.presentation === "Expanded" && enabled(opened, collapse, "Person")) {
      void send(collapse);
    }
  };
  const recoveryInstruction = recoveryInstructionFor(plan, currentStep, recoveredSave, reopenMail);
  const canCheck = ownsPlan && label && (checkSurface !== "Browser" || device.observationAllowed) &&
    checkSurface === device.surface &&
    (assistant.activity === "ReadyForStep" || assistant.activity === "Rechecking") && assistant.replacementId === "" &&
    conversation.turn === "Ready" && !conversation.question;
  const scopeKey = `${owner}|${assistant.taskId}|${assistant.workVersion}|${conversation.generation}|${next}|${device.contextVersion}|${browser.revision}`;
  const endTaskSaying = (words: string) => {
    setEndFailure(undefined);
    forgetUnsentAnswer();
    const finish = async () => {
      if (!(await closeInterruptedDraft()) || Exit.isFailure(await send(abandon))) return setEndFailure(scopeKey);
      if (words === billAnswerWords("ShePaidIt")) await runtime.runPromise(Effect.flatMap(Bills, (bills) => bills.sayPaid(prep.key.ref)));
      if (words !== "") await sayHerAnswer(words);
    };
    void finish().catch(() => setEndFailure(scopeKey));
  };
  const endTask = () => endTaskSaying("");
  const guideKey = ownsPlan && mayGuideReadLink(workspace) ? scopeKey : "";
  const checked = canCheck && stepCheck?.key === scopeKey ? stepCheck : undefined;
  const checking = checked !== undefined && checked.result === undefined;
  const failed = checked?.result === undefined || checked.result === "Confirmed" ? undefined
    : reopenMail ? "Open the same email you checked for this task and try again." : notCounted(checked.result, currentStep);
  const check = () => {
    const attempt = { key: scopeKey };
    setStepCheck(attempt);
    const report = (result: GuidedCheck) => setStepCheck((curr) =>
      curr === attempt ? (result === "Confirmed" ? undefined : { key: scopeKey, result }) : curr);
    void checkGuidedRead().then(report, () => report("Refused"));
  };
  const feedback = guideKey && linkFeedback?.key === guideKey ? linkFeedback : undefined;
  const alternateHref = feedback?.result && "alternateHref" in feedback.result ? feedback.result.alternateHref : undefined;
  const nameOffer = currentGuidedNameCorrection(workspace);
  const correction = nameOffer.tag === "PendingGuidedNameCorrection" &&
    (nameOffer.value.witness.tag === "LocatedSortCategory" ? checked?.result === "CategoryOffered" : alternateHref === nameOffer.value.href)
    ? nameOffer.value : undefined;
  const chooseSiteName = () => {
    if (!correction) return;
    const refused = () => {
      if (correction.witness.tag === "LocatedSortCategory") {
        setStepCheck((curr) => curr === checked ? { key: scopeKey, result: "Changed" } : curr);
      } else {
        setLinkFeedback((curr) => curr === feedback
          ? { key: guideKey, attempt: Symbol(), result: { kind: "Unavailable", words: "The page or task changed. Ask me again on the page you want." } } : curr);
      }
    };
    void confirmGuidedName(correction).then((accepted) => { if (!accepted) refused(); }, refused);
  };
  const showLink = () => {
    const attempt = Symbol();
    setLinkFeedback({ key: guideKey, attempt });
    const report = (result: BrowserGuidance) => setLinkFeedback((curr) => curr?.attempt === attempt ? { ...curr, result } : curr);
    void pointAtReadLink(report).then(report, () => report({ kind: "Unavailable", words: "I could not highlight a link on this page." }));
  };
  const chooseReply = (id: number, index: number) => {
    void runtime.runPromise(Effect.flatMap(ReplyControls, (controls) => controls.choose(id, index))).then((accepted) => {
      const latest = current();
      const collapse: WorkspaceEvent = { type: "interact", input: { tag: "Resize", expanded: false } };
      if (!accepted) setUnavailable(latest.assistant.conversation.generation);
      else if (latest.assistant.presentation === "Expanded" && enabled(latest, collapse, "Person"))
        void send(collapse);
    });
  };

  const showGuide: Interaction = { tag: "ShowGuidance", revision: assistant.guidance.revision };
  const nudge = expanded && guidanceVisible(workspace) && assistant.keyboard !== "ChatKeyboard" && conversation.turn !== "Thinking" && conversation.turn !== "Speaking";

  const busy = conversation.turn === "Thinking" || assistant.activity === "DoingWork";
  const commitmentCard = (
    <CommitmentSection workspace={workspace} compact={!expanded} onApprove={approveWalkthroughCommitment} onCheckApproval={checkBillApproval} onDecline={() => void declineWalkthroughCommitment()}
      onObserveTap={() => void observeCommitmentTap()} onCheckOutcome={checkCommitmentOutcome} onRetrySave={() => void retryCommitmentSave()} />
  );
  const resolvedInserted = resolvedSuperseded && resolvedAt !== undefined && resolvedAt.messages > 0
    ? { afterIndex: resolvedAt.messages - 1, node: commitmentCard }
    : undefined;

  // spec/app/surface.md, "A Grace control is drawn over the page only after the host routes its rect to Grace"
  return (
    <OverPage aria-hidden={!open || undefined} className={cn(besideRail, "pointer-events-none z-[3]")} style={{ bottom: 6 + keyboard }}>
      <div ref={reportCompactHeight} className="contents" />
      <GraceWindow size={expanded ? "expanded" : "compact"} open={open} onClosed={onClosed} height={compactHeight} onHeightChange={onHeightChange}
        aria-busy={busy || undefined}
        expandedHeight={`calc(100dvh - ${top + 6 + keyboard}px)`}
        header={
          <GraceHeader pause={paused ? "paused" : pausable ? "live" : conversation.turn === "Paused" ? "paused" : conversation.turn === "Speaking" ? "live" : "idle"}
            onPause={() => pausable ? void send(stop) : interact({ tag: "PauseSpeech" })}
            onResume={() => paused ? void (hasPlan ? resumeReadPlan() : continueWalkthrough()) : interact({ tag: "ResumeSpeech" })}
            voice={<GraceVoice expanded={expanded} />}
            showGuide={can({ type: "interact", input: showGuide })} onShowGuide={() => interact(showGuide)}
            expanded={expanded} onExpandedChange={(larger) => interact({ tag: "Resize", expanded: larger })} nudge={nudge}
            onClose={() => { if (can({ type: "closeGrace" })) void send({ type: "closeGrace" }); }} />
        }
        dock={
          <GraceComposer conversationDraft={conversation.draft} generation={conversation.generation} typing={assistant.keyboard === "ChatKeyboard"} expanded={expanded}
            localCommands={localCommands} reasoningAvailable={device.reasoningAvailable} needsInternet={device.connectivity !== "Online"} turn={conversation.turn} voice={conversation.voice}
            canTalk={canTalk} gettingReady={gettingReady} needsMicPermission={needsMicPermission} talk={talk} interact={interact} editDraft={editDraft}
            current={current} requestGuide={guide.request} say={say}
            heard={heard?.token === conversation.generation && (conversation.turn === "Listening" || conversation.turn === "Thinking") ? heard.words : undefined}
            onAttach={(choice) => attachChoiceToGrace(choice, current, send, runtime)} />
        }>
        <GraceMessages compact={!expanded}>
          {resolvedSuperseded && resolvedInserted === undefined && commitmentCard}
          <Transcript messages={conversation.messages}
            speaking={conversation.turn === "Speaking" && conversation.messages.at(-1)?.author === "GraceMessage" ? (spoken?.token === conversation.generation ? spoken.fraction : 0) : undefined}
            thinking={conversation.turn === "Thinking"}
            streaming={streaming && (streaming.interrupted || (conversation.turn === "Thinking" && streaming.token === conversation.generation)) ? streaming : undefined}
            inserted={resolvedInserted} />
          {offered && offeredControls.length > 0 && (
            <AnswerChips>{offeredControls.map(({ label, index }) =>
              <AnswerChip key={label} onClick={() => chooseReply(offered.id, index)}>{label}</AnswerChip>)}</AnswerChips>
          )}
          {(blockedOffer || unavailable === conversation.generation) &&
            <PageText role="status">Grace can’t complete that action here.</PageText>}
          {showReview && <ReadPlanReviewSection goal={review.request.goal} keyedReviewSteps={keyedReviewSteps} failed={startFailure === review.revision}
            onStart={() => {
              setStartFailure(undefined);
              void startReadReview(review.revision).then((started) => { if (!started) setStartFailure(review.revision); }, () => setStartFailure(review.revision));
            }} />}
          {endFailure === scopeKey && can(abandon) && <GraceBubble role="status" aria-label="End task result">This task is still open. Try ending it again.</GraceBubble>}
          {unsentAnswer?.generation === conversation.generation && <GraceBubble role="status" aria-label="Answer not sent">The task has ended, but I didn’t get “{unsentAnswer.words}”. Please tell me again.</GraceBubble>}
          {hasPlan && !ownsPlan && can(abandon) && <AnswerChips><AnswerChip onClick={endTask}>End previous task</AnswerChip></AnswerChips>}
          {hasPlan && ownsPlan && (
            <GuidedPlanSection plan={plan} status={status} expanded={expanded} keyedPlanSteps={keyedPlanSteps} next={next}
              currentStep={currentStep} recoveryInstruction={recoveryInstruction} stepKind={stepKind} recoveredSave={recoveredSave}
              showCalendarAction={device.surface !== "Calendar" && can(calendar)} canAbandon={can(abandon)}
              onOpenCalendar={() => void openRecoveryCalendar()} onAbandon={endTask} />
          )}
          {feedback?.result && <GraceBubble role="status" aria-label={feedback.result.kind === "Menu" ? "Open submenu guidance" : feedback.result.kind === "Link" ? "Link guide result" : feedback.result.kind === "RecordUnavailable" ? "Record check unavailable" : "Link unavailable"}>{feedback.result.words}</GraceBubble>}
          {failed && <GraceBubble role="status" aria-label={details?.surface === "Browser" ? "Page check result" : "Task check result"}>{failed}</GraceBubble>}
          {localCommands && <PasswordsMicNotice mic={guide.mic} />}
          {canCheck && <AnswerChips>
            {correction && <AnswerChip className="mr-0 h-auto min-h-13 max-w-full shrink whitespace-normal wrap-anywhere" onClick={chooseSiteName}>Use “{correction.label}” for this step</AnswerChip>}
            {guideKey && <AnswerChip disabled={checking || (feedback !== undefined && (feedback.result === undefined || feedback.result.kind === "Menu"))} onClick={showLink}>{feedback?.result?.kind === "Unavailable" && feedback.result.tryAnotherMenu ? "Try another menu" : "Show me the link"}</AnswerChip>}
            <AnswerChip disabled={checking} onClick={check}>{label}</AnswerChip>
          </AnswerChips>}
          <WebsiteCodeHelp workspace={workspace} />
          <WalkthroughPrepControls
            hasPlan={hasPlan}
            prep={prep}
            workspace={workspace}
            onConfirmFacts={() => void confirmPrepFacts()}
            onDisputeFacts={() => void disputePrepFacts()}
            onChoosePay={(pay) => { if (validProposal(pay)) void choosePrepTerms({ tag: "PayTerms", pay }); }}
            onDecideFill={(choice) => void decidePrepFill(choice)}
            onComplete={(goal) => void completeWalkthrough(goal)}
            onEndBill={endTaskSaying}
          />
          {!hasPlan && <WalkthroughSection workspace={workspace} canAbandon={can(abandon)} onContinue={() => void continueWalkthrough()} onAbandon={endTask} />}
          <EarlierAttemptNotice onLook={lookAtEarlier} onLooked={lookedAtEarlier} />
          {!resolvedSuperseded && commitmentCard}
          <Outage conversation={conversation} connectivity={device.connectivity} onConnect={connectWifi} onRemove={(position, text) => interact({ tag: "RemoveWaiting", position, text })} />
          {answers.length > 0 && <AnswerChips>{answers.map((text) => <AnswerChip key={text} onClick={() => void say({ tag: "ChooseAnswer", token: conversation.generation, text })}>{text}</AnswerChip>)}</AnswerChips>}
          {unanswered && <NoAnswerNotice gettingReady={gettingReady} draft={conversation.draft} />}
        </GraceMessages>
      </GraceWindow>
      <VoiceNoticeDialog notice={voiceNotice} continueWith={talk} cancel={cancelVoiceNotice} />
    </OverPage>
  );
}

/** @model spec/app/assistant.md */
export function Grace({ top, onHeightChange }: { top: number; onHeightChange: (height: number) => void }) {
  const open = useWorkspaceSelector(selectGraceOpen);
  const still = useReducedMotion();
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  if (!open && shown && still) setShown(false);
  const handleClosed = useCallback(() => setShown(false), []);
  if (!open && !shown) return null;
  return <GracePanel top={top} open={open} onClosed={handleClosed} onHeightChange={onHeightChange} />;
}
