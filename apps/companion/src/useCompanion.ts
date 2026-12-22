// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"
import { Cause, Effect, Exit } from "effect";
import { createContext, use, useCallback, useState, useSyncExternalStore } from "react";
import { resolvedSeniorLabel, showsCallAndScreenControlUi, showsRemoteControlUi, type CompanionPairing } from "../gen/companion.ts";
import { useMachineSelector as usePairingMachine } from "../gen/companion.react.ts";
import { useMachineSelector as useNotificationsMachine } from "../gen/companion__notifications.react.ts";
import { useMachineSelector as useSharedCalendarMachine } from "../gen/companion__sharedCalendar.react.ts";
import type { TodayDigest } from "../gen/companion__todayDigest.ts";
import { useMachineSelector as useTodayDigestMachine } from "../gen/companion__todayDigest.react.ts";
import { useMachineSelector as useVaultManagerMachine } from "../gen/companion__vaultManager.react.ts";
import { useMachineSelector as useBillPayMachine } from "../gen/concierge__billPayGuardrails.react.ts";
import { useMachineSelector as useDeliveriesMachine } from "../gen/concierge__groceryAndErrands.react.ts";
import { useMachineSelector as useServicesMachine } from "../gen/concierge__homeServices.react.ts";
import { useMachineSelector as useRidesMachine } from "../gen/concierge__ridePlanning.react.ts";
import { useMachineSelector as useCallingMachine } from "../gen/shared__calling.react.ts";
import { personOf, type CareCircle } from "../gen/shared__careCircle.ts";
import { useMachineSelector as useCareCircleMachine } from "../gen/shared__careCircle.react.ts";
import { CompanionShell, readCompanion, type CompanionActions, type CompanionRuntime } from "./companion.vibe";
import {
  resolveMemberId,
  type CompanionAboutHerState,
  type CompanionActivityLogState,
  type CompanionBillState,
  type CompanionCallMediaState,
  type CompanionCalendarMeta,
  type CompanionHouseholdParityState,
  type CompanionMediaState,
  type CompanionNotificationPrefs,
  type CompanionPasswordVaultState,
  type CompanionUiMetaState,
  type HouseholdSession,
} from "./companionTypes.ts";
import type { CompanionIdentitySession } from "./identityClient.vibe";
import type { CallMediaSnapshot } from "./livekitMedia.ts";

type CompanionReading = Effect.Success<ReturnType<typeof readCompanion>>;
type MachineStates = Omit<
  CompanionReading,
  | "sessionSvc"
  | "mediaStore"
  | "activityLogStore"
  | "passwordVaultStore"
  | "parityStore"
  | "uiMetaStore"
  | "billStore"
  | "aboutHerStore"
  | "notifPrefsStore"
  | "calendarMetaStore"
  | "callMediaStore"
  | "callMediaController"
  | "identityStore"
>;
type MachineKey = keyof MachineStates;

export interface PrimedCompanion {
  readonly runtime: CompanionRuntime;
  readonly reading: CompanionReading;
}

export const CompanionContext = createContext<PrimedCompanion | null>(null);

export async function primeCompanion(
  runtime: CompanionRuntime,
  options: { readonly hydrate?: boolean; readonly bootstrapIdentity?: boolean } = {},
): Promise<PrimedCompanion> {
  if (options.bootstrapIdentity) {
    await runtime.runPromiseExit(Effect.flatMap(Effect.service(CompanionShell), (shell) => shell.bootstrapIdentity()));
  }
  if (options.hydrate) {
    await runtime.runPromiseExit(Effect.flatMap(Effect.service(CompanionShell), (shell) => shell.hydrateHousehold()));
  }
  const reading = await runtime.runPromise(readCompanion());
  if (reading.sessionSvc.snapshot().kind === "Connected") {
    void runtime.runPromise(
      Effect.ignore(Effect.flatMap(Effect.service(CompanionShell), (shell) => shell.hydrateFromEnclave())),
    );
  }
  return { runtime, reading };
}

function useCompanion(): PrimedCompanion {
  const companion = use(CompanionContext);
  if (!companion) throw new Error("CompanionContext missing");
  return companion;
}

export function useSession(): HouseholdSession {
  const { sessionSvc } = useCompanion().reading;
  return useSyncExternalStore(sessionSvc.subscribe, sessionSvc.snapshot, sessionSvc.snapshot);
}

export function useMediaState(): CompanionMediaState {
  const { mediaStore } = useCompanion().reading;
  return useSyncExternalStore(mediaStore.subscribe, mediaStore.get, mediaStore.get);
}

export function useActivityLogState(): CompanionActivityLogState {
  const { activityLogStore } = useCompanion().reading;
  return useSyncExternalStore(activityLogStore.subscribe, activityLogStore.get, activityLogStore.get);
}

export function usePasswordVaultState(): CompanionPasswordVaultState {
  const { passwordVaultStore } = useCompanion().reading;
  return useSyncExternalStore(passwordVaultStore.subscribe, passwordVaultStore.get, passwordVaultStore.get);
}

export function useHouseholdParityState(): CompanionHouseholdParityState {
  const { parityStore } = useCompanion().reading;
  return useSyncExternalStore(parityStore.subscribe, parityStore.get, parityStore.get);
}

export function useUiMetaState(): CompanionUiMetaState {
  const { uiMetaStore } = useCompanion().reading;
  return useSyncExternalStore(uiMetaStore.subscribe, uiMetaStore.get, uiMetaStore.get);
}

export function useBillCoSignState(): CompanionBillState {
  const { billStore } = useCompanion().reading;
  return useSyncExternalStore(billStore.subscribe, billStore.get, billStore.get);
}

export function useAboutHerState(): CompanionAboutHerState {
  const { aboutHerStore } = useCompanion().reading;
  return useSyncExternalStore(aboutHerStore.subscribe, aboutHerStore.get, aboutHerStore.get);
}

export function useNotificationPrefs(): CompanionNotificationPrefs {
  const { notifPrefsStore } = useCompanion().reading;
  return useSyncExternalStore(notifPrefsStore.subscribe, notifPrefsStore.get, notifPrefsStore.get);
}

export function useCalendarMeta(): CompanionCalendarMeta {
  const { calendarMetaStore } = useCompanion().reading;
  return useSyncExternalStore(calendarMetaStore.subscribe, calendarMetaStore.get, calendarMetaStore.get);
}

export function useCallMediaState(): CompanionCallMediaState {
  const { callMediaStore } = useCompanion().reading;
  return useSyncExternalStore(callMediaStore.subscribe, callMediaStore.get, callMediaStore.get);
}

export function useCallMediaSnapshot(): CallMediaSnapshot {
  const { callMediaController } = useCompanion().reading;
  return useSyncExternalStore(callMediaController.subscribe, callMediaController.read, callMediaController.read);
}

export function useIdentitySession(): CompanionIdentitySession {
  const { identityStore } = useCompanion().reading;
  return useSyncExternalStore(identityStore.subscribe, identityStore.get, identityStore.get);
}

export function selectWhole<T>(state: T): T {
  return state;
}

type UseMachine<S> = <T>(
  runtime: CompanionRuntime,
  select: (state: S | undefined) => T,
  equals?: (a: T, b: T) => boolean,
) => T;

function primedSelector<K extends MachineKey>(key: K, useMachine: UseMachine<MachineStates[K]>) {
  return function useSelector<T>(
    select: (state: MachineStates[K]) => T,
    equals: (a: T, b: T) => boolean = Object.is,
  ): T {
    const { runtime, reading } = useCompanion();
    const seeded = reading[key];
    const fromSeed = useCallback(
      (state: MachineStates[K] | undefined) => select(state ?? seeded),
      [select, seeded],
    );
    return useMachine(runtime, fromSeed, equals);
  };
}

export const usePairingSelector = primedSelector("pairing", usePairingMachine);
export const useTodayDigestSelector = primedSelector("today", useTodayDigestMachine);
export const useCalendarSelector = primedSelector("calendar", useSharedCalendarMachine);
export const useVaultManagerSelector = primedSelector("vault", useVaultManagerMachine);
export const useNotificationsSelector = primedSelector("notifications", useNotificationsMachine);
export const useCallingSelector = primedSelector("calling", useCallingMachine);
export const useCareCircleSelector = primedSelector("circle", useCareCircleMachine);
export const useRidesSelector = primedSelector("rides", useRidesMachine);
export const useDeliveriesSelector = primedSelector("deliveries", useDeliveriesMachine);
export const useServicesSelector = primedSelector("services", useServicesMachine);
export const useBillPaySelector = primedSelector("billPay", useBillPayMachine);

export function useVideoCallingEnabled(): boolean {
  return useCallingSelector(showsCallAndScreenControlUi);
}

export function useRemoteControlEnabled(): boolean {
  const remoteMachineOn = useCallingSelector(showsRemoteControlUi);
  const callMedia = useCallMediaState();
  return remoteMachineOn && callMedia.remoteControlEnabled;
}

const selectTodayName = (today: TodayDigest) => today.seniorName;
const selectPairingName = (pairing: CompanionPairing) => pairing.firstName;
const selectCircle = (circle: CareCircle) => circle;

export function useSeniorLabel(): string {
  const session = useSession();
  const todayName = useTodayDigestSelector(selectTodayName);
  const pairingName = usePairingSelector(selectPairingName);
  const circle = useCareCircleSelector(selectCircle);
  if (session.kind !== "Connected") return resolvedSeniorLabel("", pairingName);
  const memberId = resolveMemberId(session, circle);
  const callsHer = personOf(circle, memberId).callsHer;
  const firstName = todayName || pairingName || (circle.revision > 0 ? personOf(circle, "senior").name : "");
  return resolvedSeniorLabel(callsHer, firstName);
}

function formatActionError(cause: Cause.Cause<unknown>): string {
  const error = Cause.squash(cause);
  if (typeof error === "object" && error !== null && "reason" in error && typeof error.reason === "string" && error.reason.trim() !== "") {
    return error.reason;
  }
  return "That action could not be completed right now.";
}

export function useActionFeedback() {
  const { runtime } = useCompanion();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <A, E>(action: (shell: CompanionActions) => Effect.Effect<A, E>): Promise<Exit.Exit<A, E>> => {
      setBusy(true);
      try {
        const exit = await runtime.runPromiseExit(Effect.flatMap(Effect.service(CompanionShell), action));
        setError(Exit.isFailure(exit) ? formatActionError(exit.cause) : null);
        return exit;
      } finally {
        setBusy(false);
      }
    },
    [runtime],
  );
  return { error, busy, run };
}
