// spec/app/mailboxes.md, "Each account’s state is read from its own mailbox and never stored twice"; spec/app/wake.md, "Settings and the sleep screen say when wake detection is unavailable"
import { Duration, Effect, type Exit, type ManagedRuntime, Option, Stream, SubscriptionRef } from "effect";
import { type ComponentProps, createContext, createElement, type ReactNode, use, useMemo, useState, useSyncExternalStore } from "react";
import { type Accounts as AccountsState, companyNotReady, type Event as AccountEvent } from "../gen/app__accounts.ts";
import { Machine as Accounts } from "../gen/app__accounts.effect.vibe";
import { useMachine as useAccountsMachine } from "../gen/app__accounts.react.ts";
import { sentBy } from "./actors.auth.vibe";
import { entryAt, type Event as CalendarEvent, Machine as CalendarMachine } from "../gen/app__calendarView.effect.vibe";
import { useMachine as useCalendarMachine } from "../gen/app__calendarView.react.ts";
import type { Event as MailEvent, MessageTarget } from "../gen/app__email.effect.vibe";
import type { Attachment, Files as LibraryFiles, SavedFile } from "../gen/app__files.effect.vibe";
import { Library } from "./files.vibe";
import { type Attached, Attachments } from "./attachments.vibe";
import { PaperReading, type PaperOnScreen } from "./paperReading.vibe";
import { GuidedRecovery } from "./guidedRecovery.vibe";
import { useMachine as useMailMachine } from "../gen/app__email.react.ts";
import type { Event as ProposalEvent, Machine as Proposal } from "../gen/app__proposal.effect.vibe";
import { useMachine as useProposalMachine } from "../gen/app__proposal.react.ts";
import { Machine as PageLayers } from "../gen/app__surface.effect.vibe";
import type { PageLayer } from "../gen/app__surface.ts";
import type { Machine as ShortcutsMachine } from "../gen/app__shortcuts.effect.vibe";
import type { Machine as MailChoices } from "../gen/app__mailboxes.effect.vibe";
import { type Event as WebsiteEvent, Machine as WebsiteRequests } from "../gen/app__websiteRequests.effect.vibe";
import { useMachine as useWebsiteRequestsMachine } from "../gen/app__websiteRequests.react.ts";
import { type Event, type GuidedNameCorrection, type WorkspaceActor, Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { enabled, guidanceVisible, type Workspace } from "../gen/app__workspace.ts";
import { type GuidanceKind, guidanceLabel, guidanceMayShow } from "../gen/app__assistant.ts";
import type { Guide, GuidePointing, HomeEmailCardProps, HomeEvent, HomeMail, MailContact, MailPhoto } from "@repo/ui";
import type { Help } from "./context.vibe";
import { Machine as Setup } from "../gen/app__setup.effect.vibe";
import type { Setup as SetupState } from "../gen/app__setup.ts";
import { FileLibrary, type FileHome, type FileSnapshot } from "./fileLibrary.vibe";
import { filesAccount } from "./files.vibe";
import { ManagedReads, type HomeCards, type ManagedSnapshot } from "./managedReads.vibe";
import type { AccountActions } from "./graceAccount.vibe";
import { ReplyControls, type ReplyOffer } from "./replyControls.vibe";
import { SpeechActions, type Heard, type Spoken, type WakeStatus } from "./graceSpeech.vibe";
import { LocalPii, type LocalPiiState } from "./localPii.vibe";
import { Updates, type UpdateView } from "./updates.vibe";
import { Machine as PasswordView } from "../gen/app.effect.vibe";
import type { PasswordGuide, PasswordView as PasswordViewState } from "../gen/app.ts";
import { Passwords } from "./passwords.vibe";
import type { SavedPasswords } from "../gen/app__shell.ts";
import type { AppAnswer } from "../gen/app__shortcuts.ts";
import { type MailServers, type OtherDetails, SignIns } from "./accounts.vibe";
import type { Agent } from "./agent.vibe";
import { Keyboard } from "./app.vibe";
import { BrowserGuide, type BrowserGuidance } from "./browserGuide.vibe";
import { hostedAppointmentDate } from "./calendarDisplay.ts";
import { CalendarNews, dayOf, horizon, laterCommand, longDate, midnight, type Opening, openingPlan, relative, settled, timeLabel } from "./calendar.vibe";
import { Conversation, type PersonTurn } from "./conversation.vibe";
import type { StreamingReply } from "./streamText.ts";
import type { MailContent } from "./connector.vibe";
import { Instances, type Updated } from "./instances.vibe";
import { type Board, Mail } from "./mail.vibe";
import type { Machine as Intentions } from "../gen/app__intents.effect.vibe";
import type { LaterThings } from "./laterThings.vibe";
import { CarePlatform, type CarePlatformSnapshot, primaryHelperNameOf } from "./carePlatform.vibe";
import { OfficialApps } from "./officialApps.vibe";
import { HomeShortcuts, type AddShortcutInput, type Shortcuts } from "./shortcuts.vibe";
import { PageHost } from "./page.vibe";
import type { Commitment, PriorReport } from "../gen/app__commitment.ts";
import type { ClashConsent, FillBy, Prep } from "../gen/app__prep.ts";
import { PageCues } from "./pageCues.vibe";
import { type GraceHand, type ObservedPage, type OkCheck, type ValidatedTerms, Walkthrough } from "./walkthrough.vibe";
import type { Offer } from "../gen/app__notices.ts";
import { NoticeHost, type NoticeServices } from "./notices.vibe";
import { Bills } from "./bills.vibe";
import { type BillFound, type BillList, billOffered } from "../gen/app__bills.ts";
import { billEmailOf, type EmailShown } from "./billMail.ts";
import { SavedDetailsService } from "./savedDetails.vibe";
import type { SavedDetails } from "../gen/app__savedDetails.ts";
import type { SetupOnboarding } from "./setupOnboarding.vibe";
import type { Talk } from "./setupScript.ts";
import { SetupSpeech } from "./setupSpeech.vibe";
import { Handoffs } from "./handoffs.vibe";
import type { BillPayment, EventRow } from "../gen/app__handoffs.ts";
import type { EntryDetails } from "../gen/app__calendar.ts";
import { type CalendarSource, type CalRow, homeCalendarHint, homeCalendarSays, homeCalendarSignIn, homeCalendarStatus, type HomeCalendarStatus, type ManagedCalendar, plannedStatus, shownReminders, sleepLine, tabletKey, upcoming } from "../gen/app__calendars.ts";
import { type HomeMailStatus, type MailSource, type Row as MailRow, homeRows, homeSignIn, homeStatus, type ManagedInbox, managedHomeEmails, managedHomeStatus, showsMail } from "../gen/app__mailboxes.ts";

export type Runtime = ManagedRuntime.ManagedRuntime<Workspaces | PageLayers | WebsiteRequests | PageHost | Keyboard | Setup | SetupOnboarding | SetupSpeech | SavedDetailsService | Bills | Handoffs | AccountActions | ManagedReads | FileLibrary | Attachments | PaperReading | SpeechActions | LocalPii | Updates | PasswordView | Passwords | ReplyControls | Agent | Conversation | BrowserGuide | GuidedRecovery | Walkthrough | PageCues | CalendarNews | Accounts | Proposal | Instances | SignIns | NoticeServices | Library | MailChoices | CarePlatform | HomeShortcuts | OfficialApps | ShortcutsMachine | LaterThings | Intentions, never>;
type RuntimeEnv = Runtime extends ManagedRuntime.ManagedRuntime<infer Env, never> ? Env : never;

export const RuntimeContext = createContext<Runtime | null>(null);
export const NoticeLayerContext = createContext<HTMLElement | null>(null);

export function useRuntime(): Runtime {
  const runtime = use(RuntimeContext);
  if (!runtime) throw new Error("useRuntime outside RuntimeContext");
  return runtime;
}

type SubscriptionStore<T> = {
  readonly subscribe: (notify: () => void) => () => void;
  readonly get: () => T;
};

type ValueStore<T> = SubscriptionStore<T> & {
  readonly seed: (value: T) => void;
};

export function shallowEqual<T extends Record<string, unknown>>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key) || !Object.is(a[key], b[key])) return false;
  }
  return true;
}

export function sameArray<T>(a: readonly T[], b: readonly T[]): boolean {
  if (Object.is(a, b)) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) return false;
  }
  return true;
}

function useStoreSelector<S, T>(
  store: SubscriptionStore<S>,
  select: (state: S) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  const snapshot = useMemo(() => {
    let has = false;
    let lastState: S;
    let lastValue: T;
    return () => {
      const state = store.get();
      if (has && Object.is(lastState, state)) return lastValue;
      const next = select(state);
      if (has && equals(lastValue, next)) {
        lastState = state;
        return lastValue;
      }
      has = true;
      lastState = state;
      lastValue = next;
      return next;
    };
  }, [store, select, equals]);
  return useSyncExternalStore(store.subscribe, snapshot, snapshot);
}

function createStreamStore<S, E>(
  runtime: Runtime,
  stream: Stream.Stream<E, never, RuntimeEnv>,
  get: (active: boolean) => S,
  onStart: (emit: () => void) => void,
  onEmit: (event: E, emit: () => void) => void,
): SubscriptionStore<S> {
  const listeners = new Set<() => void>();
  let active: object | undefined;
  let stop: (() => void) | undefined;
  const emit = () => {
    for (const listener of listeners) listener();
  };
  return {
    get: () => get(active !== undefined),
    subscribe: (notify) => {
      listeners.add(notify);
      if (!active) {
        const token = {};
        active = token;
        onStart(emit);
        const fiber = runtime.runFork(
          Stream.runForEach(
            stream,
            (event) => Effect.sync(() => {
              if (active !== token) return;
              onEmit(event, emit);
            }),
          ),
        );
        stop = () => { fiber.interruptUnsafe(); };
      }
      return () => {
        listeners.delete(notify);
        if (listeners.size === 0) {
          active = undefined;
          stop?.();
          stop = undefined;
        }
      };
    },
  };
}

function createValueStreamStore<S>(
  cache: WeakMap<Runtime, ValueStore<S>>,
  runtime: Runtime,
  initial: S,
  stream: Stream.Stream<S, never, RuntimeEnv>,
): ValueStore<S> {
  const known = cache.get(runtime);
  if (known) return known;
  let seen = initial;
  let notify = () => {};
  const base = createStreamStore(
    runtime,
    stream,
    () => seen,
    (emit) => { notify = emit; },
    (next, emit) => {
      if (Object.is(seen, next)) return;
      seen = next;
      emit();
    },
  );
  const store: ValueStore<S> = {
    ...base,
    seed: (value) => {
      if (seen !== undefined || Object.is(seen, value)) return;
      seen = value;
      notify();
    },
  };
  cache.set(runtime, store);
  return store;
}

function createReadStreamStore<S>(
  cache: WeakMap<Runtime, ValueStore<S>>,
  runtime: Runtime,
  read: () => S,
  changes: Stream.Stream<unknown, never, RuntimeEnv>,
): ValueStore<S> {
  const known = cache.get(runtime);
  if (known) return known;
  let initialized = false;
  let seeded = false;
  let seen: S;
  const base = createStreamStore(
    runtime,
    changes,
    (isActive) => {
      if (!initialized || (!isActive && !seeded)) {
        seen = read();
        initialized = true;
      }
      return seen;
    },
    () => {
      seen = read();
      initialized = true;
      seeded = false;
    },
    (_, emit) => {
      const next = read();
      if (initialized && Object.is(seen, next)) return;
      initialized = true;
      seen = next;
      emit();
    },
  );
  const store: ValueStore<S> = {
    ...base,
    seed: (value) => {
      if (initialized) return;
      seen = value;
      initialized = true;
      seeded = true;
    },
  };
  cache.set(runtime, store);
  return store;
}

const workspaceChanges = Stream.unwrap(Effect.map(Effect.service(Workspaces), (m) => m.changes));
const setupChanges = Stream.unwrap(Effect.map(Effect.service(Setup), (m) => m.changes));
const passwordViewChanges = Stream.unwrap(Effect.map(Effect.service(PasswordView), (m) => m.changes));
const pageLayerChanges = Stream.unwrap(Effect.map(Effect.service(PageLayers), (m) => m.changes));
const accountsChanges = Stream.unwrap(Effect.map(Effect.service(Accounts), (m) => m.changes));
const keyboardHeights = Stream.unwrap(Effect.map(Effect.service(Keyboard), (k) => k.height));
const libraryChanges = Stream.unwrap(Effect.map(Library, (library) => library.changes));
const fileLibraryChanges = Stream.unwrap(Effect.map(FileLibrary, (files) => files.changes));
const fileLibraryHomeChanges = Stream.unwrap(Effect.map(FileLibrary, (files) => files.home));
const managedReadsChanges = Stream.unwrap(Effect.map(ManagedReads, (reads) => reads.state));
const managedHomeChanges = Stream.unwrap(Effect.map(ManagedReads, (reads) => reads.home));
const autofillSetupChanges = Stream.unwrap(Effect.map(Passwords, (passwords) => SubscriptionRef.changes(passwords.autofillSetupAvailable)));
const savedPasswordsChanges = Stream.unwrap(Effect.map(Passwords, (passwords) => passwords.saved));
const attachedChanges = Stream.unwrap(Effect.map(Attachments, (service) => SubscriptionRef.changes(service.state)));
const paperChanges = Stream.unwrap(Effect.map(PaperReading, (service) => SubscriptionRef.changes(service.state)));
const attachedStores = new WeakMap<Runtime, ValueStore<Attached>>();
const paperStores = new WeakMap<Runtime, ValueStore<PaperOnScreen>>();
const replyOfferChanges = Stream.unwrap(Effect.map(ReplyControls, (controls) => controls.state));
const graceHandChanges = Stream.unwrap(Effect.map(Walkthrough, (walkthrough) => walkthrough.hand));
const okCheckChanges = Stream.unwrap(Effect.map(Walkthrough, (walkthrough) => walkthrough.okChecks));
const earlierAttemptChanges = Stream.unwrap(Effect.map(Walkthrough, (walkthrough) => walkthrough.earlierAttemptChanges));
const feeShownChanges = Stream.unwrap(Effect.map(Walkthrough, (walkthrough) => walkthrough.feeShownChanges));
const billPaymentChanges = Stream.unwrap(Effect.map(Handoffs, (handoffs) => SubscriptionRef.changes(handoffs.payments)));
const noNumberChanges = Stream.unwrap(Effect.map(Walkthrough, (walkthrough) => walkthrough.noNumberChanges));
const walkthroughPrepChanges = Stream.unwrap(Effect.map(Walkthrough, (walkthrough) => walkthrough.prepChanges));
const wakeStatusChanges = Stream.unwrap(Effect.map(SpeechActions, (speech) => SubscriptionRef.changes(speech.wakeStatus)));
const localPiiChanges = Stream.unwrap(Effect.map(LocalPii, (service) => SubscriptionRef.changes(service.state)));
const carePlatformChanges = Stream.unwrap(Effect.map(CarePlatform, (care) => care.changes));
const updatesViewChanges = Stream.unwrap(Effect.map(Updates, (service) => SubscriptionRef.changes(service.view)));
const heardChanges = Stream.unwrap(Effect.map(SpeechActions, (speech) => SubscriptionRef.changes(speech.heard)));
const micOpeningChanges = Stream.unwrap(Effect.map(SpeechActions, (speech) => Stream.map(SubscriptionRef.changes(speech.starting), (count) => count > 0)));
const spokenChanges = Stream.unwrap(Effect.map(SpeechActions, (speech) => SubscriptionRef.changes(speech.spoken)));
const setupVoiceChanges = Stream.unwrap(Effect.map(SetupSpeech, (speech) => SubscriptionRef.changes(speech.talk)));
const streamingChanges = Stream.unwrap(Effect.map(Conversation, (conversation) => SubscriptionRef.changes(conversation.streaming)));
const agentStartingChanges = Stream.unwrap(Effect.map(Conversation, (conversation) => SubscriptionRef.changes(conversation.agentStarting)));
const billsChanges = Stream.unwrap(Effect.map(Bills, (bills) => bills.changes));
const savedDetailsChanges = Stream.unwrap(Effect.map(SavedDetailsService, (details) => details.changes));

const workspaceStores = new WeakMap<Runtime, ValueStore<Workspace | undefined>>();
const setupStores = new WeakMap<Runtime, ValueStore<SetupState | undefined>>();
const passwordViewStores = new WeakMap<Runtime, ValueStore<PasswordViewState | undefined>>();
const autofillSetupStores = new WeakMap<Runtime, ValueStore<boolean>>();
const savedPasswordsStores = new WeakMap<Runtime, ValueStore<SavedPasswords>>();
const pageLayerStores = new WeakMap<Runtime, ValueStore<PageLayer | undefined>>();
const accountsStores = new WeakMap<Runtime, ValueStore<AccountsState | undefined>>();
const keyboardStores = new WeakMap<Runtime, ValueStore<number>>();
const filesStores = new WeakMap<Runtime, ValueStore<LibraryFiles>>();
const fileLibraryStores = new WeakMap<Runtime, ValueStore<FileSnapshot>>();
const fileLibraryHomeStores = new WeakMap<Runtime, ValueStore<FileHome | undefined>>();
const managedReadsStores = new WeakMap<Runtime, ValueStore<ManagedSnapshot>>();
const managedHomeStores = new WeakMap<Runtime, ValueStore<HomeCards | undefined>>();
const replyOfferStores = new WeakMap<Runtime, ValueStore<ReplyOffer | undefined>>();
const graceHandStores = new WeakMap<Runtime, ValueStore<GraceHand | undefined>>();
const okCheckStores = new WeakMap<Runtime, ValueStore<OkCheck>>();
const feeShownStores = new WeakMap<Runtime, ValueStore<boolean>>();
const noNumberStores = new WeakMap<Runtime, ValueStore<boolean>>();
const billPaymentStores = new WeakMap<Runtime, ValueStore<readonly BillPayment[]>>();
const earlierAttemptStores = new WeakMap<Runtime, ValueStore<readonly Commitment[]>>();
const walkthroughPrepStores = new WeakMap<Runtime, ValueStore<Prep>>();
const wakeStatusStores = new WeakMap<Runtime, ValueStore<WakeStatus>>();
const localPiiStores = new WeakMap<Runtime, ValueStore<LocalPiiState>>();
const carePlatformStores = new WeakMap<Runtime, ValueStore<CarePlatformSnapshot>>();
const updatesViewStores = new WeakMap<Runtime, ValueStore<UpdateView>>();
const heardStores = new WeakMap<Runtime, ValueStore<Heard>>();
const micOpeningStores = new WeakMap<Runtime, ValueStore<boolean>>();
const spokenStores = new WeakMap<Runtime, ValueStore<Spoken>>();
const setupVoiceStores = new WeakMap<Runtime, ValueStore<Talk>>();
const streamingStores = new WeakMap<Runtime, ValueStore<StreamingReply>>();
const agentStartingStores = new WeakMap<Runtime, ValueStore<boolean>>();
const billsStores = new WeakMap<Runtime, ValueStore<BillList>>();
const savedDetailsStores = new WeakMap<Runtime, ValueStore<SavedDetails>>();
const minuteStores = new WeakMap<Runtime, SubscriptionStore<Date>>();
const pageHostCache = new WeakMap<Runtime, PageHost["Service"]>();
const instancesCache = new WeakMap<Runtime, Instances["Service"]>();
const carePlatformCache = new WeakMap<Runtime, CarePlatform["Service"]>();
const pageObservationChanges = Stream.unwrap(Effect.map(Walkthrough, (walkthrough) => walkthrough.observationChanges));
const shortcutsChanges = Stream.unwrap(Effect.map(HomeShortcuts, (shortcuts) => shortcuts.changes));
const pageObservationStores = new WeakMap<Runtime, ValueStore<ObservedPage | undefined>>();
const shortcutsStores = new WeakMap<Runtime, ValueStore<Shortcuts>>();
const shortcutsCache = new WeakMap<Runtime, HomeShortcuts["Service"]>();

function pageHostFor(runtime: Runtime): PageHost["Service"] {
  const known = pageHostCache.get(runtime);
  if (known) return known;
  const host = runtime.runSync(Effect.service(PageHost));
  pageHostCache.set(runtime, host);
  return host;
}

function filesStoreFor(runtime: Runtime) {
  return createReadStreamStore(filesStores, runtime, () => runtime.runSync(Effect.flatMap(Library, (library) => library.get())), libraryChanges);
}

function wakeStatusStoreFor(runtime: Runtime) {
  return createReadStreamStore(wakeStatusStores, runtime, () => runtime.runSync(Effect.flatMap(SpeechActions, (speech) => SubscriptionRef.get(speech.wakeStatus))), wakeStatusChanges);
}

function localPiiStoreFor(runtime: Runtime) {
  return createReadStreamStore(localPiiStores, runtime, () => runtime.runSync(Effect.flatMap(LocalPii, (service) => SubscriptionRef.get(service.state))), localPiiChanges);
}

function updatesViewStoreFor(runtime: Runtime) {
  return createReadStreamStore(updatesViewStores, runtime, () => runtime.runSync(Effect.flatMap(Updates, (service) => SubscriptionRef.get(service.view))), updatesViewChanges);
}

function heardStoreFor(runtime: Runtime) {
  return createReadStreamStore(heardStores, runtime, () => runtime.runSync(Effect.flatMap(SpeechActions, (speech) => SubscriptionRef.get(speech.heard))), heardChanges);
}

function attachedStoreFor(runtime: Runtime) {
  return createReadStreamStore(attachedStores, runtime, () => runtime.runSync(Effect.flatMap(Attachments, (service) => SubscriptionRef.get(service.state))), attachedChanges);
}

function paperStoreFor(runtime: Runtime) {
  return createReadStreamStore(paperStores, runtime, () => runtime.runSync(Effect.flatMap(PaperReading, (service) => SubscriptionRef.get(service.state))), paperChanges);
}

function micOpeningStoreFor(runtime: Runtime) {
  return createReadStreamStore(micOpeningStores, runtime, () => runtime.runSync(Effect.flatMap(SpeechActions, (speech) => SubscriptionRef.get(speech.starting))) > 0, micOpeningChanges);
}

function spokenStoreFor(runtime: Runtime) {
  return createReadStreamStore(spokenStores, runtime, () => runtime.runSync(Effect.flatMap(SpeechActions, (speech) => SubscriptionRef.get(speech.spoken))), spokenChanges);
}

function setupVoiceStoreFor(runtime: Runtime) {
  return createReadStreamStore(setupVoiceStores, runtime, () => runtime.runSync(Effect.flatMap(SetupSpeech, (speech) => SubscriptionRef.get(speech.talk))), setupVoiceChanges);
}

function streamingStoreFor(runtime: Runtime) {
  return createReadStreamStore(streamingStores, runtime, () => runtime.runSync(Effect.flatMap(Conversation, (conversation) => SubscriptionRef.get(conversation.streaming))), streamingChanges);
}

function agentStartingStoreFor(runtime: Runtime) {
  return createReadStreamStore(agentStartingStores, runtime, () => runtime.runSync(Effect.flatMap(Conversation, (conversation) => SubscriptionRef.get(conversation.agentStarting))), agentStartingChanges);
}

function savedDetailsStoreFor(runtime: Runtime) {
  return createReadStreamStore(savedDetailsStores, runtime, () => runtime.runSync(Effect.flatMap(SavedDetailsService, (details) => details.get())), savedDetailsChanges);
}

function billsStoreFor(runtime: Runtime) {
  return createReadStreamStore(billsStores, runtime, () => runtime.runSync(Effect.flatMap(Bills, (bills) => bills.get())), billsChanges);
}

// spec/app/bills.md, "Story: Grace keeps one record of each of my bills"
export function useBills() {
  const runtime = useRuntime();
  const store = billsStoreFor(runtime);
  const list = useSyncExternalStore(store.subscribe, store.get, store.get);
  return useMemo(() => {
    const run = (act: (bills: Bills["Service"]) => Effect.Effect<boolean>) => runtime.runPromise(Effect.flatMap(Bills, act)).catch(() => false);
    return {
      list,
      answer: (mention: BillFound, hers: boolean) => run((bills) => bills.answer(mention, hers)),
      sayPaid: (billKey: string) => run((bills) => bills.sayPaid(billKey)),
      remind: (billKey: string) => run((bills) => bills.remind(billKey)),
      help: (billKey: string) => run((bills) => bills.help(billKey)),
    };
  }, [list, runtime]);
}

// spec/app/bills.md, "Story: See a bill that came by email, and say if it is mine"
export function useEmailBill(shown: EmailShown | undefined) {
  const today = useToday();
  const bills = useBills();
  const { shortcuts } = useHomeShortcuts();
  const mail = useMemo(() => shown && billEmailOf(shown, today, [...new Set([...shortcuts.items.map(({ domain }) => domain), ...bills.list.bills.filter(({ hers }) => hers).map(({ site }) => site)])]),
    [shown, today, shortcuts, bills.list]);
  return mail && { mail, bills, today, offered: billOffered(bills.list, mail), herAddress: shortcuts.items.find(({ domain }) => domain === mail.mention.site)?.url };
}

export function useSavedDetails(): SavedDetails {
  const store = savedDetailsStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function currentPageLayer(runtime: Runtime): PageLayer {
  return runtime.runSync(Effect.flatMap(Effect.service(PageLayers), (m) => m.get()));
}

export function currentSetup(runtime: Runtime): SetupState {
  return runtime.runSync(Effect.flatMap(Effect.service(Setup), (m) => m.get()));
}

export function leaveFullscreenPage(runtime: Runtime): Promise<unknown> {
  return runtime.runPromiseExit(Effect.flatMap(Effect.service(PageLayers), (m) => m.send({ type: "leaveFullscreen" })));
}

function fileLibraryStoreFor(runtime: Runtime) {
  return createReadStreamStore(fileLibraryStores, runtime, () => runtime.runSync(Effect.flatMap(FileLibrary, (files) => files.get())), fileLibraryChanges);
}

function fileLibraryHomeStoreFor(runtime: Runtime) {
  return createReadStreamStore(fileLibraryHomeStores, runtime, () => runtime.runSync(Effect.flatMap(FileLibrary, (files) => files.getHome())), fileLibraryHomeChanges);
}

function managedReadsStoreFor(runtime: Runtime) {
  return createReadStreamStore(managedReadsStores, runtime, () => runtime.runSync(Effect.flatMap(ManagedReads, (reads) => reads.get())), managedReadsChanges);
}

function managedHomeStoreFor(runtime: Runtime) {
  return createReadStreamStore(managedHomeStores, runtime, () => runtime.runSync(Effect.flatMap(ManagedReads, (managed) => managed.homeCards())), managedHomeChanges);
}

function graceHandStoreFor(runtime: Runtime) {
  return createReadStreamStore(graceHandStores, runtime, () => runtime.runSync(Effect.flatMap(Walkthrough, (walkthrough) => walkthrough.currentHand())), graceHandChanges);
}

function okCheckStoreFor(runtime: Runtime) {
  return createReadStreamStore(okCheckStores, runtime, () => runtime.runSync(Effect.flatMap(Walkthrough, (walkthrough) => walkthrough.currentOkCheck())), okCheckChanges);
}

function pageObservationStoreFor(runtime: Runtime) {
  return createReadStreamStore(pageObservationStores, runtime, () => runtime.runSync(Effect.flatMap(Walkthrough, (walkthrough) => walkthrough.pageObservation())), pageObservationChanges);
}

export function usePageObservation(): ObservedPage | undefined {
  const store = pageObservationStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

function feeShownStoreFor(runtime: Runtime) {
  return createReadStreamStore(feeShownStores, runtime, () => runtime.runSync(Effect.flatMap(Walkthrough, (walkthrough) => walkthrough.feeShown())), feeShownChanges);
}

function noNumberStoreFor(runtime: Runtime) {
  return createReadStreamStore(noNumberStores, runtime, () => runtime.runSync(Effect.flatMap(Walkthrough, (walkthrough) => walkthrough.noNumberShown())), noNumberChanges);
}

function earlierAttemptStoreFor(runtime: Runtime) {
  return createReadStreamStore(earlierAttemptStores, runtime, () => runtime.runSync(Effect.flatMap(Walkthrough, (walkthrough) => walkthrough.earlierAttempts())), earlierAttemptChanges);
}

function billPaymentStoreFor(runtime: Runtime) {
  return createReadStreamStore(billPaymentStores, runtime, () => runtime.runSync(Effect.flatMap(Handoffs, (handoffs) => SubscriptionRef.get(handoffs.payments))), billPaymentChanges);
}

function walkthroughPrepStoreFor(runtime: Runtime) {
  return createReadStreamStore(walkthroughPrepStores, runtime, () => runtime.runSync(Effect.flatMap(Walkthrough, (walkthrough) => walkthrough.prepState())), walkthroughPrepChanges);
}

function replyOfferStoreFor(runtime: Runtime) {
  return createReadStreamStore(replyOfferStores, runtime, () => runtime.runSync(Effect.flatMap(ReplyControls, (controls) => controls.get())), replyOfferChanges);
}

function carePlatformServiceFor(runtime: Runtime): CarePlatform["Service"] {
  const known = carePlatformCache.get(runtime);
  if (known) return known;
  const service = runtime.runSync(Effect.service(CarePlatform));
  carePlatformCache.set(runtime, service);
  return service;
}

function carePlatformStoreFor(runtime: Runtime): ValueStore<CarePlatformSnapshot> {
  return carePlatformStores.get(runtime) ?? createValueStreamStore(carePlatformStores, runtime, runtime.runSync(carePlatformServiceFor(runtime).snapshot()), carePlatformChanges);
}

function shortcutsServiceFor(runtime: Runtime): HomeShortcuts["Service"] {
  const known = shortcutsCache.get(runtime);
  if (known) return known;
  const service = runtime.runSync(Effect.service(HomeShortcuts));
  shortcutsCache.set(runtime, service);
  return service;
}

function shortcutsStoreFor(runtime: Runtime): ValueStore<Shortcuts> {
  return shortcutsStores.get(runtime) ?? createValueStreamStore(shortcutsStores, runtime, runtime.runSync(shortcutsServiceFor(runtime).get()), shortcutsChanges);
}

export function useHomeShortcuts() {
  const runtime = useRuntime();
  const store = shortcutsStoreFor(runtime);
  const shortcuts = useSyncExternalStore(store.subscribe, store.get, store.get);
  const service = shortcutsServiceFor(runtime);
  return useMemo(() => ({
    shortcuts,
    addShortcut: (input: AddShortcutInput) => runtime.runPromise(service.addShortcut(input)),
    editShortcut: (id: string, title: string, subtitle: string) => runtime.runPromise(service.editShortcut(id, title, subtitle)),
    removeShortcut: (id: string) => runtime.runPromise(service.removeShortcut(id)),
    restoreDefaultShortcuts: () => runtime.runPromise(service.restoreDefaultShortcuts()),
    openShortcut: (id: string) => runtime.runPromise(service.openShortcut(id)),
    asksForApp: (domain: string) => runtime.runPromise(Effect.flatMap(Effect.service(OfficialApps), (apps) => apps.asks(domain))),
    answerForApp: (domain: string, appAnswer: AppAnswer) => runtime.runPromise(Effect.flatMap(Effect.service(OfficialApps), (apps) => apps.answer(domain, appAnswer))),
    setHomePage: (page: number) => runtime.runPromise(service.setHomePage(page)),
    setHasPasswords: (hasPasswords: boolean) => runtime.runPromise(service.setHasPasswords(hasPasswords)),
  }), [shortcuts, runtime, service]);
}

const savedOriginChanges = Stream.unwrap(Effect.map(Passwords, (passwords) => passwords.loginOrigin));
const savedOriginStores = new WeakMap<Runtime, ValueStore<string>>();

export function useLoginOrigin(): string {
  const store = createValueStreamStore<string>(savedOriginStores, useRuntime(), "", savedOriginChanges);
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

function workspaceStoreFor(runtime: Runtime) {
  return createValueStreamStore<Workspace | undefined>(workspaceStores, runtime, undefined, workspaceChanges);
}

function setupStoreFor(runtime: Runtime) {
  return createValueStreamStore<SetupState | undefined>(setupStores, runtime, undefined, setupChanges);
}

function passwordViewStoreFor(runtime: Runtime) {
  return createValueStreamStore<PasswordViewState | undefined>(passwordViewStores, runtime, undefined, passwordViewChanges);
}

function pageLayerStoreFor(runtime: Runtime) {
  return createValueStreamStore<PageLayer | undefined>(pageLayerStores, runtime, undefined, pageLayerChanges);
}

function accountsStoreFor(runtime: Runtime) {
  return createValueStreamStore<AccountsState | undefined>(accountsStores, runtime, undefined, accountsChanges);
}

const primedRuntimes = new WeakSet<Runtime>();

export function isRuntimePrimed(runtime: Runtime): boolean {
  return primedRuntimes.has(runtime);
}

export async function primeRuntime(runtime: Runtime): Promise<void> {
  const [
    workspace,
    setup,
    passwordView,
    pageLayer,
    accounts,
    pageHost,
    signIns,
    mail,
    calendarNews,
    instances,
    libraryFiles,
    wakeStatus,
    updatesView,
    fileSnapshot,
    fileHome,
    managedSnapshot,
    managedHome,
    replyOffer,
    careService,
    shortcutsService,
    shortcutsState,
    details,
  ] = await runtime.runPromise(
    Effect.all([
      Effect.flatMap(Effect.service(Workspaces), (m) => m.get()),
      Effect.flatMap(Effect.service(Setup), (m) => m.get()),
      Effect.flatMap(Effect.service(PasswordView), (m) => m.get()),
      Effect.flatMap(Effect.service(PageLayers), (m) => m.get()),
      Effect.flatMap(Effect.service(Accounts), (m) => m.get()),
      Effect.service(PageHost),
      Effect.service(SignIns),
      Effect.serviceOption(Mail),
      Effect.serviceOption(CalendarNews),
      Effect.service(Instances),
      Effect.flatMap(Library, (library) => library.get()),
      Effect.flatMap(SpeechActions, (speech) => SubscriptionRef.get(speech.wakeStatus)),
      Effect.flatMap(Updates, (service) => SubscriptionRef.get(service.view)),
      Effect.flatMap(FileLibrary, (files) => files.get()),
      Effect.flatMap(FileLibrary, (files) => files.getHome()),
      Effect.flatMap(ManagedReads, (reads) => reads.get()),
      Effect.flatMap(ManagedReads, (reads) => reads.homeCards()),
      Effect.flatMap(ReplyControls, (controls) => controls.get()),
      Effect.service(CarePlatform),
      Effect.service(HomeShortcuts),
      Effect.flatMap(HomeShortcuts, (svc) => svc.get()),
      Effect.flatMap(SavedDetailsService, (svc) => svc.get()),
    ]),
  );
  pageHostCache.set(runtime, pageHost);
  signInsCache.set(runtime, signIns);
  if (Option.isSome(mail)) mailActionsFor(runtime, mail.value);
  else mailServiceCache.set(runtime, null);
  calendarNewsCache.set(runtime, Option.getOrUndefined(calendarNews) ?? null);
  instancesCache.set(runtime, instances);
  carePlatformCache.set(runtime, careService);
  shortcutsCache.set(runtime, shortcutsService);
  workspaceStoreFor(runtime).seed(workspace);
  setupStoreFor(runtime).seed(setup);
  passwordViewStoreFor(runtime).seed(passwordView);
  pageLayerStoreFor(runtime).seed(pageLayer);
  accountsStoreFor(runtime).seed(accounts);
  filesStoreFor(runtime).seed(libraryFiles);
  wakeStatusStoreFor(runtime).seed(wakeStatus);
  updatesViewStoreFor(runtime).seed(updatesView);
  fileLibraryStoreFor(runtime).seed(fileSnapshot);
  fileLibraryHomeStoreFor(runtime).seed(fileHome);
  managedReadsStoreFor(runtime).seed(managedSnapshot);
  managedHomeStoreFor(runtime).seed(managedHome);
  replyOfferStoreFor(runtime).seed(replyOffer);
  shortcutsStoreFor(runtime).seed(shortcutsState);
  savedDetailsStoreFor(runtime).seed(details);
  primedRuntimes.add(runtime);
}

function minuteStoreFor(runtime: Runtime): SubscriptionStore<Date> {
  const known = minuteStores.get(runtime);
  if (known) return known;
  let current = new Date();
  const listeners = new Set<() => void>();
  let stop: (() => void) | undefined;
  const tick = () => {
    current = new Date();
    for (const listener of listeners) listener();
  };
  const store: SubscriptionStore<Date> = {
    get: () => {
      const nowMs = Date.now();
      if (Math.floor(nowMs / 60_000) !== Math.floor(current.getTime() / 60_000)) {
        current = new Date(nowMs);
      }
      return current;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      if (!stop) {
        current = new Date();
        const delay = Math.max(1_000, 60_000 - (current.getTime() % 60_000));
        const fiber = runtime.runFork(
          Effect.flatMap(
            Effect.sleep(Duration.millis(delay)),
            () => Effect.andThen(
              Effect.sync(tick),
              Effect.forever(Effect.flatMap(Effect.sleep(Duration.minutes(1)), () => Effect.sync(tick))),
            ),
          ),
        );
        stop = () => { fiber.interruptUnsafe(); };
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          stop?.();
          stop = undefined;
        }
      };
    },
  };
  minuteStores.set(runtime, store);
  return store;
}

export function useMinute(): Date {
  const store = minuteStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

const selectToday = (now: Date) => dayOf(now.getTime());

export function useToday(): number {
  return useStoreSelector(minuteStoreFor(useRuntime()), selectToday);
}

export function useWorkspaceSelector<T>(
  select: (workspace: Workspace | undefined) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  return useStoreSelector(workspaceStoreFor(useRuntime()), select, equals);
}

export function useSetupSelector<T>(
  select: (setup: SetupState | undefined) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  return useStoreSelector(setupStoreFor(useRuntime()), select, equals);
}

export function usePageLayerSelector<T>(
  select: (layer: PageLayer | undefined) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  return useStoreSelector(pageLayerStoreFor(useRuntime()), select, equals);
}

export function useAccountsSelector<T>(
  select: (accounts: AccountsState | undefined) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  return useStoreSelector(accountsStoreFor(useRuntime()), select, equals);
}

const emptyIds: readonly number[] = [];
const selectAccountIds = (accounts: AccountsState | undefined): readonly number[] =>
  accounts ? accounts.accounts.map((a) => a.id) : emptyIds;
const selectCalendarKeys = (accounts: AccountsState | undefined): readonly number[] =>
  accounts ? [tabletKey, ...accounts.accounts.map((a) => a.id)] : emptyIds;

export function useAccountIds(): readonly number[] {
  return useAccountsSelector(selectAccountIds, sameArray);
}

export function useCalendarKeys(): readonly number[] {
  return useAccountsSelector(selectCalendarKeys, sameArray);
}

type PasswordGuideSlice = { readonly guide: PasswordGuide | undefined; readonly mic: PasswordViewState["guideMic"] | undefined };
const selectPasswordGuide = (state: PasswordViewState | undefined): PasswordGuideSlice => ({
  guide: state?.guide,
  mic: state?.guideMic,
});

const passwordRequests = new WeakMap<Runtime, (revision: number) => Promise<boolean>>();
const savedLoginGuides = new WeakMap<Runtime, () => Promise<boolean>>();

export function usePasswordGuide() {
  const runtime = useRuntime();
  const { guide, mic } = useStoreSelector(passwordViewStoreFor(runtime), selectPasswordGuide, shallowEqual);
  let request = passwordRequests.get(runtime);
  if (!request) {
    request = (revision: number) => runtime.runPromise(Effect.flatMap(Effect.service(Passwords), (service) => service.guideTyped(revision)));
    passwordRequests.set(runtime, request);
  }
  let guideSavedLogin = savedLoginGuides.get(runtime);
  if (!guideSavedLogin) {
    guideSavedLogin = () => runtime.runPromise(Effect.flatMap(Effect.service(Passwords), (service) => service.guideSavedLogin()));
    savedLoginGuides.set(runtime, guideSavedLogin);
  }
  return useMemo(() => ({ guide, mic, request, guideSavedLogin }), [guide, mic, request, guideSavedLogin]);
}

const pointings: Record<GuidanceKind, GuidePointing["kind"]> = { Look: "point", Tap: "instruction", Done: "confirm" };
const compact = { type: "interact", input: { tag: "Resize", expanded: false } } as const;
const askedForHelp = { type: "interact", input: { tag: "HostTurn", turnOrigin: "AskedForHelp" } } as const;
export const canAskGrace = (workspace: Workspace) =>
  enabled(workspace, { type: "openGrace" }, "Person") || enabled(workspace, compact, "Person") || enabled(workspace, askedForHelp, "Person");

export function guideOn<Target extends string>(workspace: Workspace | undefined, idOf: (target: string) => Target | undefined, onClose?: () => void): Guide<Target> | undefined {
  if (workspace === undefined || !guidanceVisible(workspace) || !guidanceMayShow(workspace.assistant)) return undefined;
  const { assistant } = workspace;
  const targetId = idOf(assistant.guidance.target);
  if (targetId === undefined) return undefined;
  return { targetId, kind: pointings[assistant.guidance.kind], title: assistant.guidance.kind === "Look" ? undefined : guidanceLabel(assistant), onClose };
}

type WorkspaceActions = {
  readonly send: (event: Event, by?: WorkspaceActor) => Promise<Exit.Exit<unknown, unknown>>;
  readonly help: (need: Help) => Promise<void>;
  readonly current: () => Workspace;
  readonly say: (input: PersonTurn) => Promise<boolean>;
  readonly startReadReview: (revision: number) => Promise<boolean>;
  readonly resumeReadPlan: () => Promise<boolean>;
  readonly checkGuidedRead: () => ReturnType<Conversation["Service"]["checkGuidedRead"]> extends Effect.Effect<infer A, unknown, unknown> ? Promise<A> : never;
  readonly pointAtReadLink: (onMenu: (guidance: BrowserGuidance) => void) => Promise<BrowserGuidance>;
  readonly confirmGuidedName: (correction: GuidedNameCorrection) => Promise<boolean>;
  readonly continueWalkthrough: () => Promise<boolean>;
  readonly approveWalkthroughCommitment: () => Promise<boolean>;
  readonly checkBillApproval: () => Promise<boolean>;
  readonly declineWalkthroughCommitment: () => Promise<boolean>;
  readonly observeCommitmentTap: () => Promise<boolean>;
  readonly reconcilePriorCommitment: (prior: PriorReport) => Promise<boolean>;
  readonly completeWalkthrough: (evidence: string) => Promise<boolean>;
  readonly confirmPrepFacts: () => Promise<boolean>;
  readonly disputePrepFacts: () => Promise<boolean>;
  readonly choosePrepTerms: (terms: ValidatedTerms, clashConsent?: ClashConsent) => Promise<boolean>;
  readonly decidePrepFill: (fillBy: FillBy) => Promise<boolean>;
  readonly adoptPrepFormChoice: (proposal: ValidatedTerms, evidence: string) => Promise<boolean>;
  readonly checkCommitmentOutcome: () => Promise<boolean>;
  readonly retryCommitmentSave: () => Promise<boolean>;
  readonly lookAtEarlier: (attempt: Commitment) => Promise<boolean>;
  readonly lookedAtEarlier: (attempt: Commitment) => Promise<boolean>;
  readonly opensWebsites: boolean;
  readonly closeBrowser: () => Promise<unknown>;
};

const workspaceActionCache = new WeakMap<Runtime, WorkspaceActions>();

export function workspaceActionsFor(runtime: Runtime): WorkspaceActions {
  const known = workspaceActionCache.get(runtime);
  if (known) return known;
  const current = () => runtime.runSync(Effect.flatMap(Effect.service(Workspaces), (m) => m.get()));
  const sendRaw = (event: Event, by: WorkspaceActor) =>
    runtime.runPromiseExit(Workspaces.use((machine) => machine.send(event, sentBy(by))));
  const send = async (event: Event, by: WorkspaceActor = "Person") => {
    if (event.type === "openGrace") await runtime.runPromise(Effect.flatMap(Effect.service(GuidedRecovery), (r) => r.beforeOpen()));
    if (event.type === "abandonTask" && by === "Person") {
      const workspace = current();
      const fence = { task: workspace.assistant.taskId, version: workspace.assistant.workVersion };
      return runtime.runPromiseExit(Effect.flatMap(Effect.service(GuidedRecovery), (r) => r.abandon(fence)));
    }
    return sendRaw(event, by);
  };
  const help = async (need: Help) => {
    const status = runtime.runSync(Effect.flatMap(SpeechActions, (speech) => SubscriptionRef.get(speech.wakeStatus)));
    await runtime.runPromise(Effect.flatMap(Effect.service(Conversation), (c) => c.help(need, status.saving)));
  };
  const actions: WorkspaceActions = {
    send,
    help,
    current,
    say: (input: PersonTurn) => runtime.runPromise(Effect.flatMap(Effect.service(Conversation), (c) => c.say(input))),
    startReadReview: (revision: number) => runtime.runPromise(Effect.flatMap(Effect.service(Conversation), (c) => c.startReadReview(revision))),
    resumeReadPlan: () => runtime.runPromise(Effect.flatMap(Effect.service(Conversation), (c) => c.resumeReadPlan())),
    checkGuidedRead: () => runtime.runPromise(Effect.flatMap(Effect.service(Conversation), (c) => c.checkGuidedRead())),
    pointAtReadLink: (onMenu: (guidance: BrowserGuidance) => void) => runtime.runPromise(Effect.flatMap(Effect.service(BrowserGuide), (guide) => guide.point(onMenu))),
    confirmGuidedName: (correction: GuidedNameCorrection) => runtime.runPromise(correction.witness.tag === "LocatedSortCategory"
      ? Effect.flatMap(Effect.service(Conversation), (conversation) => conversation.confirmSortName(correction))
      : Effect.flatMap(Effect.service(BrowserGuide), (guide) => guide.confirmName(correction))),
    continueWalkthrough: () => runtime.runPromise(Effect.flatMap(Effect.service(Conversation), (c) => c.continueTask())),
    checkBillApproval: () => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) => w.checkBillApproval())),
    approveWalkthroughCommitment: () => runtime.runPromise(Effect.flatMap(Effect.service(PageCues), (cues) => cues.approve())),
    declineWalkthroughCommitment: () => runtime.runPromise(Effect.flatMap(Effect.service(PageCues), (cues) => cues.decline())),
    observeCommitmentTap: () => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) => w.observeCommitmentTap())),
    reconcilePriorCommitment: (prior: PriorReport) => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) => w.reconcilePriorCommitment(prior))),
    completeWalkthrough: (evidence: string) => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) => w.complete(evidence))),
    confirmPrepFacts: () => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) => w.confirmPrepFacts())),
    disputePrepFacts: () => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) => w.disputePrepFacts())),
    choosePrepTerms: (terms: ValidatedTerms, clashConsent?: ClashConsent) => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) => w.choosePrepTerms(terms, clashConsent))),
    decidePrepFill: (fillBy: FillBy) => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) => w.decidePrepFill(fillBy))),
    adoptPrepFormChoice: (proposal: ValidatedTerms, evidence: string) => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) => w.adoptPrepFormChoice(proposal, evidence))),
    checkCommitmentOutcome: () => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) => w.checkCommitmentOutcome())),
    retryCommitmentSave: () => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) => w.retryCommitmentSave())),
    lookAtEarlier: ({ key }: Commitment) => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) =>
      w.begin({ kind: "WebWalkthrough", goal: "Look at whether my last request went through", owner: key.owner, site: key.origin }))),
    lookedAtEarlier: ({ key }: Commitment) => runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), (w) => w.lookedAtEarlier(key))),
    opensWebsites: pageHostFor(runtime).opensWebsites,
    closeBrowser: () => runtime.runPromiseExit(Effect.flatMap(Effect.service(PageHost), (host) => host.closeBrowser())),
  };
  workspaceActionCache.set(runtime, actions);
  return actions;
}

export function useWorkspaceActions(): WorkspaceActions {
  return workspaceActionsFor(useRuntime());
}

export function useWorkspace() {
  const runtime = useRuntime();
  const store = workspaceStoreFor(runtime);
  const workspace = useSyncExternalStore(store.subscribe, store.get, store.get);
  const actions = workspaceActionsFor(runtime);
  return useMemo(() => {
    const can = (event: Event) => workspace !== undefined && enabled(workspace, event, "Person");
    const offer = (event: Event) => can(event) ? () => void actions.send(event, "Person") : undefined;
    return {
      workspace,
      can,
      send: actions.send,
      // spec/app/assistant.md, "Story: Dismiss guidance without stopping the task"
      guide: <Target extends string>(idOf: (target: string) => Target | undefined) =>
        guideOn(workspace, idOf, workspace && offer({ type: "interact", input: { tag: "DismissGuidance", revision: workspace.assistant.guidance.revision } })),
      askGrace: (need: Help) => workspace !== undefined && canAskGrace(workspace) ? () => void actions.help(need) : undefined,
      current: actions.current,
      say: actions.say,
      startReadReview: actions.startReadReview,
      resumeReadPlan: actions.resumeReadPlan,
      checkGuidedRead: actions.checkGuidedRead,
      pointAtReadLink: actions.pointAtReadLink,
      confirmGuidedName: actions.confirmGuidedName,
      continueWalkthrough: actions.continueWalkthrough,
      approveWalkthroughCommitment: actions.approveWalkthroughCommitment,
      checkBillApproval: actions.checkBillApproval,
      declineWalkthroughCommitment: actions.declineWalkthroughCommitment,
      observeCommitmentTap: actions.observeCommitmentTap,
      reconcilePriorCommitment: actions.reconcilePriorCommitment,
      completeWalkthrough: actions.completeWalkthrough,
      confirmPrepFacts: actions.confirmPrepFacts,
      disputePrepFacts: actions.disputePrepFacts,
      choosePrepTerms: actions.choosePrepTerms,
      decidePrepFill: actions.decidePrepFill,
      adoptPrepFormChoice: actions.adoptPrepFormChoice,
      checkCommitmentOutcome: actions.checkCommitmentOutcome,
      retryCommitmentSave: actions.retryCommitmentSave,
      lookAtEarlier: actions.lookAtEarlier,
      lookedAtEarlier: actions.lookedAtEarlier,
      opensWebsites: actions.opensWebsites,
      closeBrowser: actions.closeBrowser,
    };
  }, [workspace, actions]);
}

type WebsiteRequestActions = {
  readonly send: (event: WebsiteEvent) => Promise<void>;
  readonly current: () => ReturnType<WebsiteRequests["Service"]["get"]> extends Effect.Effect<infer A, unknown, unknown> ? A : never;
  readonly said: (id: number) => string;
  readonly suggested: (id: number) => string | undefined;
};

const websiteActionCache = new WeakMap<Runtime, WebsiteRequestActions>();

export function websiteRequestActionsFor(runtime: Runtime): WebsiteRequestActions {
  const known = websiteActionCache.get(runtime);
  if (known) return known;
  const host = pageHostFor(runtime);
  const actions: WebsiteRequestActions = {
    send: (event: WebsiteEvent) => runtime.runPromise(host.website(event)),
    current: () => runtime.runSync(Effect.flatMap(Effect.service(WebsiteRequests), (m) => m.get())),
    said: (id: number) => host.said.get(id) ?? "",
    suggested: (id: number) => host.suggested.get(id),
  };
  websiteActionCache.set(runtime, actions);
  return actions;
}

export function useWebsiteRequests() {
  const runtime = useRuntime();
  const { state: requests, can } = useWebsiteRequestsMachine(runtime);
  const actions = websiteRequestActionsFor(runtime);
  return useMemo(() => ({
    requests,
    can: (event: WebsiteEvent) => can(event, "WebsitePerson"),
    send: actions.send,
    current: actions.current,
    said: actions.said,
    suggested: actions.suggested,
  }), [requests, can, actions]);
}

export function useAccounts() {
  const { state: accounts, can, send } = useAccountsMachine(useRuntime());
  return useMemo(() => ({
    accounts,
    can: (event: AccountEvent) => can(event, "AccountPerson"),
    send: (event: AccountEvent) => send(event, sentBy("AccountPerson")),
  }), [accounts, can, send]);
}

const signInsCache = new WeakMap<Runtime, SignIns["Service"]>();

export function useSignIns() {
  const runtime = useRuntime();
  let flows = signInsCache.get(runtime);
  if (!flows) {
    flows = runtime.runSync(Effect.service(SignIns));
    signInsCache.set(runtime, flows);
  }
  const note = useSyncExternalStore(flows.notes.subscribe, flows.notes.current);
  const page = useSyncExternalStore(flows.page.subscribe, flows.page.current);
  const owner = useSyncExternalStore(flows.owner.subscribe, flows.owner.current);
  return useMemo(() => ({
    note,
    page,
    owner,
    other: (details: OtherDetails) => runtime.runPromise(flows.other(details)),
    servers: (servers: MailServers) => runtime.runPromise(flows.servers(servers)),
    lookUp: () => runtime.runPromise(flows.lookUp()),
  }), [runtime, flows, note, page, owner]);
}

export function useProposal() {
  const { state: proposal, can, send } = useProposalMachine(useRuntime());
  return useMemo(() => ({
    proposal,
    can: (event: ProposalEvent) => can(event, "Person"),
    send: (event: ProposalEvent) => send(event, sentBy("Person")),
  }), [proposal, can, send]);
}

const shelves = new WeakMap<Runtime, Promise<Instances["Service"]>>();

function useInstances() {
  const runtime = useRuntime();
  const ready = instancesCache.get(runtime);
  if (ready) return ready;
  const known = shelves.get(runtime);
  if (known) return use(known);
  const found = runtime.runPromise(Effect.service(Instances)).then((value) => {
    instancesCache.set(runtime, value);
    return value;
  });
  shelves.set(runtime, found);
  return use(found);
}

export function useMailContent() {
  return useInstances().content;
}

export function useUpdated() {
  return useInstances().updated;
}

export type UpdatedAt = (kind: Updated, id: number) => number | undefined;

const fewMinutes = 15 * 60_000;

export function lastUpdated(at: number | undefined, now: number): string {
  if (at === undefined) return "Not updated yet";
  if (now - at < fewMinutes) return "Last updated a few minutes ago";
  const ago = dayOf(now) - dayOf(at);
  if (ago === 0) return `Last updated ${timeLabel(at)}`;
  if (ago === 1) return `Last updated yesterday at ${timeLabel(at)}`;
  return `Last updated ${longDate(dayOf(at))} at ${timeLabel(at)}`;
}

const oldest = (kind: Updated, ids: readonly number[], updated: UpdatedAt) => {
  const stamps = ids.map((id) => updated(kind, id));
  return stamps.length === 0 || stamps.some((at) => at === undefined) ? undefined : Math.min(...stamps.filter((at) => at !== undefined));
};

export function useMailFile() {
  return useInstances().file;
}

export function useMailHeld() {
  return useInstances().held;
}

export function useFiles(): LibraryFiles {
  const store = filesStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useWakeStatus(): WakeStatus {
  const store = wakeStatusStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useLocalPii(): LocalPiiState {
  const store = localPiiStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useUpdates(): UpdateView {
  const store = updatesViewStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useHeard(): Heard {
  const store = heardStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useSetupTalk(): Talk {
  const store = setupVoiceStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useSpoken(): Spoken {
  const store = spokenStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useMicOpening(): boolean {
  const store = micOpeningStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useStreaming(): StreamingReply {
  const store = streamingStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useAgentStarting(): boolean {
  const store = agentStartingStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useFileLibrarySnapshot(): FileSnapshot {
  const store = fileLibraryStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useAutofillSetupAvailable(): boolean {
  const runtime = useRuntime();
  const store = createReadStreamStore(autofillSetupStores, runtime,
    () => runtime.runSync(Effect.flatMap(Passwords, (passwords) => SubscriptionRef.get(passwords.autofillSetupAvailable))),
    autofillSetupChanges);
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useSavedPasswords(): SavedPasswords {
  const store = createValueStreamStore<SavedPasswords>(savedPasswordsStores, useRuntime(), "SavedUnknown", savedPasswordsChanges);
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useFileLibraryHomeSnapshot(): FileHome | undefined {
  const store = fileLibraryHomeStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useManagedReadsSnapshot(): ManagedSnapshot {
  const store = managedReadsStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useManagedHomeCardsSnapshot(): HomeCards | undefined {
  const store = managedHomeStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useGraceHand(): GraceHand | undefined {
  const store = graceHandStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useOkCheck(): OkCheck {
  const store = okCheckStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useFeeShown(): boolean {
  const store = feeShownStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useNoNumber(): boolean {
  const store = noNumberStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

// spec/app/handoffs.md, "A bill shows the result of the payment begun from it, and no other bill does"
export function useBillPayments(): readonly BillPayment[] {
  const store = billPaymentStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useEarlierAttempts(): readonly Commitment[] {
  const store = earlierAttemptStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useWalkthroughPrep(): Prep {
  const store = walkthroughPrepStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useAttached(): Attached {
  const store = attachedStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

function makeAttachmentActions(runtime: Runtime) {
  const service = runtime.runSync(Effect.service(Attachments));
  return {
    offered: service.offered,
    camera: service.camera,
    mayShowPictures: () => runtime.runPromise(service.mayShowPictures()),
    give: (file: SavedFile, page: number) => runtime.runPromise(service.give(file, page)),
    takePhoto: () => runtime.runPromise(service.takePhoto()),
    takeBack: (item: Attachment) => void runtime.runFork(service.takeBack(item)),
  };
}

const attachmentActions = new WeakMap<Runtime, ReturnType<typeof makeAttachmentActions>>();

export function useAttachmentActions(): ReturnType<typeof makeAttachmentActions> {
  const runtime = useRuntime();
  const known = attachmentActions.get(runtime);
  if (known) return known;
  const made = makeAttachmentActions(runtime);
  attachmentActions.set(runtime, made);
  return made;
}

export function usePaperOnScreen(): PaperOnScreen {
  const store = paperStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

const paperActions = new WeakMap<Runtime, { readonly readAloud: () => void; readonly stop: () => void }>();

export function usePaperActions() {
  const runtime = useRuntime();
  const known = paperActions.get(runtime);
  if (known) return known;
  const service = runtime.runSync(Effect.service(PaperReading));
  const made = { readAloud: () => void runtime.runFork(service.readAloud()), stop: () => void runtime.runFork(service.stop()) };
  paperActions.set(runtime, made);
  return made;
}

export function useReplyControlsSnapshot(): ReplyOffer | undefined {
  const store = replyOfferStoreFor(useRuntime());
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

const carePlatformActions = new WeakMap<Runtime, ReturnType<typeof makeCarePlatformActions>>();

function makeCarePlatformActions(runtime: Runtime) {
  const care = carePlatformServiceFor(runtime);
  return {
    current: () => runtime.runSync(care.snapshot()),
    run: <A>(action: (service: CarePlatform["Service"]) => Effect.Effect<A>) => runtime.runPromise(action(care)),
  };
}

export function carePlatformActionsFor(runtime: Runtime) {
  const known = carePlatformActions.get(runtime);
  if (known) return known;
  const actions = makeCarePlatformActions(runtime);
  carePlatformActions.set(runtime, actions);
  return actions;
}

export function useCarePlatformSelector<T>(
  select: (snapshot: CarePlatformSnapshot) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  return useStoreSelector(carePlatformStoreFor(useRuntime()), select, equals);
}

export type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;

export const selectOnline = (w: { device: { connectivity: string } } | undefined) => w?.device.connectivity === "Online";

export function useCarePlatform(): CarePlatformSnapshot {
  return useCarePlatformSelector((snapshot) => snapshot);
}

export function useCarePlatformActions() {
  return carePlatformActionsFor(useRuntime());
}

type NestedProps<T> = { ids: readonly number[]; use: (id: number) => T | undefined; children: (all: readonly T[]) => ReactNode };

function Nested<T>({ ids, use, children }: NestedProps<T>): ReactNode {
  const [first, ...rest] = ids;
  return first === undefined ? children([]) : createElement(Level<T>, { key: first, id: first, rest, use, children });
}

function Level<T>({ id, rest, use, children }: Omit<NestedProps<T>, "ids"> & { id: number; rest: readonly number[] }): ReactNode {
  const own = use(id);
  return createElement(Nested<T>, { ids: rest, use, children: (others: readonly T[]) => children(own === undefined ? others : [own, ...others]) });
}

function useMailbox(id: number) {
  const { state, can, send } = useMailMachine(useInstances().mailRuntime(id));
  return useMemo(() => state && {
    id,
    state,
    can: (event: MailEvent) => can(event, "MailUser"),
    send: (event: MailEvent) => send(event, sentBy("MailUser")),
  }, [id, state, can, send]);
}

export function useCalendar(key: number) {
  const runtime = useInstances().calendarRuntime(key);
  const { state, can, send } = useCalendarMachine(runtime);
  return useMemo(() => state && {
    key,
    state,
    can: (event: CalendarEvent) => can(event, "ViewUser"),
    send: (event: CalendarEvent) => send(event, sentBy("ViewUser")),
    settled: (id: string) => runtime.runPromise(Effect.flatMap(Effect.service(CalendarMachine), (box) => settled(box, id))),
    current: () => runtime.runPromise(Effect.flatMap(Effect.service(CalendarMachine), (box) => box.get())),
  }, [key, runtime, state, can, send]);
}

export type MailInstance = NonNullable<ReturnType<typeof useMailbox>>;

const silence = () => () => {};
const blank: Board = { note: undefined, undeleted: new Set(), replies: new Map(), unsaved: new Set(), unsendable: new Map(), unkept: new Map(), people: undefined };
const nothing = () => blank;

type MailActions = {
  readonly service: Mail["Service"];
  readonly hush: Mail["Service"]["hush"];
  readonly nameOf: Mail["Service"]["nameOf"];
  readonly reply: (id: number) => Promise<void>;
  readonly confirmSend: (id: number, revision: number) => Promise<void>;
  readonly retrySendSave: (id: number) => Promise<void>;
  readonly closeUndo: (id: number, target: MessageTarget) => Promise<void>;
  readonly moveDraft: (from: number, to: number) => Promise<void>;
  readonly save: (id: number, refs: readonly string[]) => Promise<void>;
  readonly attach: (id: number, asset: SavedFile) => Promise<boolean>;
  readonly camera: Mail["Service"]["camera"];
  readonly capture: (id: number) => Promise<boolean>;
};

const mailServiceCache = new WeakMap<Runtime, MailActions | null>();

function mailActionsFor(runtime: Runtime, resolved?: Mail["Service"]): MailActions | undefined {
  const known = mailServiceCache.get(runtime);
  if (known !== undefined) return known ?? undefined;
  const mail = resolved ?? Option.getOrUndefined(runtime.runSync(Effect.serviceOption(Mail)));
  if (!mail) {
    mailServiceCache.set(runtime, null);
    return undefined;
  }
  const actions: MailActions = {
    service: mail,
    hush: mail.hush,
    nameOf: mail.nameOf,
    reply: (id: number) => runtime.runPromise(mail.reply(id)),
    confirmSend: (id: number, revision: number) => runtime.runPromise(mail.confirmSend(id, revision)),
    retrySendSave: (id: number) => runtime.runPromise(mail.retrySendSave(id)),
    closeUndo: (id: number, target: MessageTarget) => runtime.runPromise(mail.closeUndo(id, target)),
    moveDraft: (from: number, to: number) => runtime.runPromise(mail.moveDraft(from, to)),
    save: (id: number, refs: readonly string[]) => runtime.runPromise(mail.save(id, refs)),
    attach: (id: number, asset: SavedFile) => runtime.runPromise(mail.attach(id, asset)),
    camera: mail.camera,
    capture: (id: number) => runtime.runPromise(mail.capture(id)),
  };
  mailServiceCache.set(runtime, actions);
  return actions;
}

export function useMail() {
  const runtime = useRuntime();
  const actions = mailActionsFor(runtime);
  const mail = actions?.service;
  const board = useSyncExternalStore(mail?.board.subscribe ?? silence, mail?.board.current ?? nothing);
  return useMemo(() => actions && {
    ...board,
    hush: actions.hush,
    nameOf: actions.nameOf,
    reply: actions.reply,
    confirmSend: actions.confirmSend,
    retrySendSave: actions.retrySendSave,
    closeUndo: actions.closeUndo,
    moveDraft: actions.moveDraft,
    save: actions.save,
    attach: actions.attach,
    camera: actions.camera,
    capture: actions.capture,
  }, [actions, board]);
}

const unnoted = () => undefined;
const calendarNewsCache = new WeakMap<Runtime, CalendarNews["Service"] | null>();

export function calendarNewsFor(runtime: Runtime): CalendarNews["Service"] | undefined {
  const known = calendarNewsCache.get(runtime);
  if (known !== undefined) return known ?? undefined;
  const news = Option.getOrUndefined(runtime.runSync(Effect.serviceOption(CalendarNews)));
  calendarNewsCache.set(runtime, news ?? null);
  return news;
}

export function useCalendarNote() {
  const news = calendarNewsFor(useRuntime());
  return useSyncExternalStore(news?.notes.subscribe ?? silence, news?.notes.current ?? unnoted);
}

export function useRecoveredCalendarDrafts() {
  const news = calendarNewsFor(useRuntime());
  return useSyncExternalStore(news?.recoveredDrafts.subscribe ?? silence, news?.recoveredDrafts.current ?? unnoted);
}

export type MailWriter = NonNullable<ReturnType<typeof useMail>>;
export type CalendarInstance = NonNullable<ReturnType<typeof useCalendar>>;

export function WithMailboxes({ ids, children }: { ids: readonly number[]; children: (boxes: readonly MailInstance[]) => ReactNode }) {
  return createElement(Nested<MailInstance>, { ids, use: useMailbox, children });
}

export function WithCalendars({ keys, children }: { keys: readonly number[]; children: (views: readonly CalendarInstance[]) => ReactNode }) {
  return createElement(Nested<CalendarInstance>, { ids: keys, use: useCalendar, children });
}

export function useDraft(value: string, typing: boolean, resetKey?: string | number): [string, (text: string) => void] {
  const [typed, setTyped] = useState<string | null>(null);
  const [wasTyping, setWasTyping] = useState(typing);
  const [lastReset, setLastReset] = useState(resetKey);
  if (typing !== wasTyping) {
    setWasTyping(typing);
    if (!typing && typed !== null) setTyped(null);
  }
  if (resetKey !== lastReset) {
    setLastReset(resetKey);
    if (typed !== null) setTyped(null);
  }
  return [typed ?? value, setTyped];
}

// spec/app/notices.md, "A notice stays its whole lifetime unless the person closes it or acts"
export function useLeaveAfterLifetime() {
  const runtime = useRuntime();
  return (offer: Offer, leave: () => void) => void runtime.runPromise(Effect.flatMap(Effect.service(NoticeHost), (host) => host.leaveAfterLifetime(offer, leave)));
}

export function useKeyboardHeight(): number {
  const runtime = useRuntime();
  const store = createValueStreamStore<number>(keyboardStores, runtime, 0, keyboardHeights);
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

const selectFilesAccount = (setup: SetupState | undefined) => filesAccount(setup?.graceAccount);

export function useFilesHome(): FileHome | undefined {
  const account = useSetupSelector(selectFilesAccount);
  const home = useFileLibraryHomeSnapshot();
  return account !== undefined ? home : undefined;
}

export type CalendarActions = {
  readonly open: (key: number, id: string, how: Opening, homeRow?: EventRow) => void;
  readonly edit: (key: number, id: string) => void;
  readonly add: (day: number) => void;
  readonly reminderAt: CalendarNews["Service"]["reminderAt"];
};

const calendarActionsCache = new WeakMap<Runtime, CalendarActions | null>();

export function useCalendarActions(): CalendarActions | undefined {
  const runtime = useRuntime();
  const known = calendarActionsCache.get(runtime);
  if (known !== undefined) return known ?? undefined;
  const news = calendarNewsFor(runtime);
  if (!news) {
    calendarActionsCache.set(runtime, null);
    return undefined;
  }
  const actions: CalendarActions = {
    open: (key: number, id: string, how: Opening, homeRow?: EventRow) => void runtime.runPromise(news.open(key, id, how, homeRow)),
    edit: (key: number, id: string) => void runtime.runPromise(news.edit(key, id)),
    add: (day: number) => void runtime.runPromise(news.add(day)),
    reminderAt: news.reminderAt,
  };
  calendarActionsCache.set(runtime, actions);
  return actions;
}

export type HomeReminderNotice = { title: string; line: string; seeDetails: boolean; dismiss: boolean };
type HomeReminders = (subject: string) => HomeReminderNotice | undefined;

const homeWeekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const byStart = (a: CalRow, b: CalRow) => a.details.startAt - b.details.startAt;
const shortDay = (n: number, today: number) => (n === today ? "Today" : homeWeekdays[(new Date(midnight(n)).getDay() + 6) % 7]);
const whoWhere = (d: EntryDetails) => (d.participant ? [d.participant, d.location.split(" · ")[0]].filter(Boolean).join(" · ") : d.location);
const calendarSourcesOf = (views: readonly CalendarInstance[]): CalendarSource[] => views.map((v) => ({ key: v.key, view: v.state }));

function opensOccurrence(views: readonly CalendarInstance[], r: CalRow, how: Opening) {
  const lead = views.find((v) => v.key === tabletKey);
  const box = views.find((v) => v.key === r.key);
  return !!lead && !!box && openingPlan(lead.state, box.state, lead === box, dayOf(r.details.startAt), how, r.identity.occurrenceId) !== undefined;
}

const calendarStatusText: Record<Exclude<HomeCalendarStatus, "CalendarLastUpdated" | "CalendarNeedsSignIn">, string> = {
  CalendarToday: "Today",
  NothingToday: "Nothing today",
  NothingPlanned: "Nothing planned",
};

// spec/app/handoffs.md, "Story: Open an event from Home"
export function homeEvents(registry: AccountsState, views: readonly CalendarInstance[], now: number, actions: CalendarActions | undefined): (HomeEvent & { at: number })[] {
  const today = dayOf(now);
  return upcoming(registry, calendarSourcesOf(views), now, now + horizon).sort(byStart).slice(0, 3).map((r) => ({
    id: `${r.key}/${r.identity.occurrenceId}`,
    "data-story": 'spec/app/handoffs.md, "Story: Open an event from Home"',
    "data-quint": "openHomeEvent",
    at: r.details.startAt,
    weekday: shortDay(dayOf(r.details.startAt), today).toUpperCase(),
    time: timeLabel(r.details.startAt),
    title: r.details.title,
    detail: whoWhere(r.details) || undefined,
    next: r.details.important,
    onClick: actions && opensOccurrence(views, r, "Occurrence")
      ? (e: { stopPropagation: () => void }) => {
          e.stopPropagation();
          const view = views.find((v) => v.key === r.key)?.state;
          if (!view) return;
          const { owner, calendarId, occurrenceId } = r.identity;
          actions.open(r.key, occurrenceId, "Occurrence", { owner, calendarId, occurrenceId,
            generation: view.generation, revision: entryAt(view, occurrenceId).revision });
        }
      : undefined,
  }));
}

// spec/app/accounts.md, "Only a provider this tablet can finish is offered"
function signInStatus(registry: AccountsState, id: number): { status: string; statusTone?: "needs" } {
  const account = registry.accounts.find((a) => a.id === id);
  const name = account?.name || account?.address || "An account";
  return companyNotReady(registry, id) ? { status: `${name} isn’t ready yet` } : { status: `${name} needs you to sign in`, statusTone: "needs" };
}

export function homeCalendar(
  registry: AccountsState,
  views: readonly CalendarInstance[],
  online: boolean,
  now: number,
  updated: UpdatedAt,
  actions: CalendarActions | undefined,
  shared: (HomeEvent & { at: number })[] = [],
): { events: HomeEvent[]; status: string; statusTone?: "needs"; hint?: string } {
  const today = dayOf(now);
  const sources = calendarSourcesOf(views);
  const direct = homeCalendarStatus(registry, sources, online, now, now + horizon, midnight(today), midnight(today + 1));
  const upcomingEvents = [...homeEvents(registry, views, now, actions), ...shared].sort((a, b) => a.at - b.at).slice(0, 3);
  const events = upcomingEvents.map(({ at: _at, ...event }) => event);
  const status = !shared.length || direct === "CalendarLastUpdated" || direct === "CalendarNeedsSignIn" ? direct
    : plannedStatus(upcomingEvents.map((e) => e.at), midnight(today + 1));
  const accounts = views.filter((v) => v.key !== tabletKey && registry.accounts.some((a) => a.id === v.key && a.use.calendar)).map((v) => v.key);
  if (status === "CalendarNeedsSignIn") {
    return { events, ...signInStatus(registry, homeCalendarSignIn(registry, sources)) };
  }
  return {
    events,
    status: status === "CalendarLastUpdated" ? lastUpdated(oldest("calendar", accounts, updated), now) : calendarStatusText[status],
    hint: homeCalendarHint(status) ? "Ask Grace to add to your calendar." : undefined,
  };
}

export function reminderNotice(registry: AccountsState, views: readonly CalendarInstance[], now: number, actions: CalendarActions | undefined, visiting: boolean): HomeReminders {
  const due = shownReminders(registry, calendarSourcesOf(views));
  const today = dayOf(now);
  return (subject: string): HomeReminderNotice | undefined => {
    const shown = actions?.reminderAt(subject);
    const r = shown && due.find((c) => c.key === shown.key && c.identity.occurrenceId === shown.id);
    const box = r && views.find((v) => v.key === r.key);
    if (!r || !box) return undefined;
    const d = r.details;
    const day = relative(dayOf(d.startAt), today);
    const at = ` at ${timeLabel(d.startAt)}`;
    return {
      title: d.title,
      line: [day + at, d.location.split(" · ")[0]].filter(Boolean).join(" · "),
      seeDetails: visiting && opensOccurrence(views, r, "Reminder"),
      dismiss: box.can({ type: "changeOccurrence", id: r.identity.occurrenceId, command: laterCommand(entryAt(box.state, r.identity.occurrenceId)) }),
    };
  };
}

// spec/app/calendars.md, "The sleep screen's one line is a reminder waiting on her, else her ride today, else her next appointment"
export function nextAppointment(registry: AccountsState, views: readonly CalendarInstance[], now: number, external?: { at: number; text: string | undefined }): string | undefined {
  const today = dayOf(now);
  const next = sleepLine(registry, calendarSourcesOf(views), now, now + horizon, midnight(today), midnight(today + 1));
  if (next.tag === "SleepReminder") return `${next.title} · not done yet`;
  if (next.tag === "SleepRide") return `Your car comes at ${timeLabel(next.rideAt)}`;
  if (next.tag === "SleepNothing") return external?.text;
  if (external && external.at < next.details.startAt) return external.text;
  return `${relative(dayOf(next.details.startAt), today)}: ${next.details.title}, ${next.details.allDay ? "All day" : timeLabel(next.details.startAt)}`;
}

const mailTones = [1, 2, 3, 4, 5, 6] as const;
const toneOf = (key: string) => mailTones[[...key.trim().toLowerCase()].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 9973, 0) % mailTones.length];
const mailContact = (name: string, address: string): MailContact => ({ name, tone: toneOf(address || name) });
export const mailAddressParts = (text: string) => {
  const [, display = "", address = text] = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(text) ?? [];
  return { display, address: address.trim() };
};
export const senderName = (from: string) => {
  const { display, address } = mailAddressParts(from);
  return display || address || "Unknown sender";
};
const mailSourcesOf = (boxes: readonly MailInstance[]): MailSource[] => boxes.map((b) => ({ account: b.id, mailbox: b.state }));

export function homeMail(
  registry: AccountsState,
  boxes: readonly MailInstance[],
  read: (id: number, ref: string) => MailContent | undefined,
  online: boolean,
  now: number,
  updated: UpdatedAt,
): Pick<HomeEmailCardProps, "messages" | "status" | "statusTone" | "notConnected"> {
  const sources = mailSourcesOf(boxes);
  const newest = (a: MailRow, b: MailRow) =>
    (read(b.account, b.record.identity.ref)?.receivedAt ?? 0) - (read(a.account, a.record.identity.ref)?.receivedAt ?? 0);
  const messages: HomeMail[] = homeRows(registry, sources).toSorted(newest).slice(0, 2).map((r) => {
    const c = read(r.account, r.record.identity.ref);
    return { id: `${r.account}/${r.record.identity.ref}`, ...mailContact(c?.from ?? "", c?.fromAddress ?? ""), subject: c?.subject ?? "", unread: r.record.unread };
  });
  const status: HomeMailStatus = homeStatus(registry, sources, online);
  switch (status.tag) {
    case "NoEmailAdded": return { messages, notConnected: true };
    case "HomeNeedsSignIn": return { messages, ...signInStatus(registry, homeSignIn(registry, sources)) };
    case "LastUpdated": return { messages, status: lastUpdated(oldest("mail", boxes.filter((b) => showsMail(registry, b.id)).map((b) => b.id), updated), now) };
    case "NewCount": return { messages, status: `${status.count} new` };
    case "AllCaughtUp": return { messages, status: "All caught up" };
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

// spec/app/mailboxes.md, "A signed-in tablet’s Home Email card says No email added yet until Google mail may be read, then how many are new"
export function managedHomeMail(cards: HomeCards | undefined, readable: boolean | undefined): Pick<HomeEmailCardProps, "messages" | "status" | "notConnected"> {
  const inbox: ManagedInbox = readable === false ? { tag: "InboxNotAllowed" }
    : readable && cards?.mail ? { tag: "InboxRead", emails: cards.mail.length, unread: cards.unread } : { tag: "InboxNotRead" };
  const messages: HomeMail[] = (cards?.mail ?? []).slice(0, managedHomeEmails(inbox)).map((m) => ({ id: m.externalId, ...mailContact(senderName(m.from), mailAddressParts(m.from).address), subject: m.subject || "No subject", unread: m.isUnread }));
  const says = managedHomeStatus(inbox);
  if (says.tag === "InboxSaysNothing") return { messages };
  const { status } = says;
  switch (status.tag) {
    case "NoEmailAdded": return { messages, notConnected: true };
    case "NewCount": return { messages, status: `${status.count} new` };
    case "AllCaughtUp": return { messages, status: "All caught up" };
    case "LastUpdated": case "HomeNeedsSignIn": return { messages };
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

// spec/app/calendars.md, "A signed-in tablet’s Home calendar card says what is planned from its Google calendar"
export function managedHomeCalendar(cards: HomeCards | undefined, readable: boolean | undefined, now: number, local: number[] = []): { status?: string; hint?: string } {
  const starts = cards?.events?.map((event) => hostedAppointmentDate(event).getTime());
  const stale = cards?.stale === true;
  const calendar: ManagedCalendar = readable === false ? { tag: "CalendarNotAllowed" }
    : starts && (readable || stale) ? { tag: "CalendarRead", starts } : { tag: "CalendarNotRead" };
  const says = homeCalendarSays(calendar, local, midnight(dayOf(now) + 1), stale);
  if (says.tag === "CalendarSaysNothing") return {};
  const { status } = says;
  return {
    status: status === "CalendarLastUpdated" ? lastUpdated(cards?.readAt, now) : status === "CalendarNeedsSignIn" ? undefined : calendarStatusText[status],
    hint: homeCalendarHint(status) ? "Ask Grace to add to your calendar." : undefined,
  };
}

const escapedSvg = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const thumbnailCache = new Map<string, MailPhoto>();

export function mailThumbnail(file: Pick<SavedFile, "id" | "kind" | "name">): MailPhoto {
  const key = `${file.kind}|${file.id}|${file.name}`;
  const cached = thumbnailCache.get(key);
  if (cached) return cached;
  const label = file.kind === "Pdf" ? "PDF" : "Photo";
  const drawn = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 110"><desc>${escapedSvg(file.id)}</desc><rect width="150" height="110" fill="white"/><text x="75" y="50" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="700">${label}</text><text x="75" y="78" text-anchor="middle" font-family="sans-serif" font-size="13">${escapedSvg(file.name)}</text></svg>`;
  const photo: MailPhoto = { src: `data:image/svg+xml,${encodeURIComponent(drawn)}`, alt: file.name };
  if (thumbnailCache.size > 200) thumbnailCache.clear();
  thumbnailCache.set(key, photo);
  return photo;
}

export function useCareSurface() {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const { send } = useWorkspaceActions();
  const online = useWorkspaceSelector(selectOnline);
  const connectivity = useWorkspaceSelector((w) => w?.device.connectivity ?? "Offline");
  return { snapshot, run, send, online, connectivity, helperName: primaryHelperNameOf(snapshot.circle) };
}
