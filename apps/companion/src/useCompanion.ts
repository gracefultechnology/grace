// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"
import { Cause, Effect, Exit } from "effect";
import { createContext, use, useCallback, useState, useSyncExternalStore } from "react";
import { resolvedSeniorLabel, type CompanionPairing } from "../gen/companion.ts";
import { useMachineSelector as usePairingMachine } from "../gen/companion.react.ts";
import { useMachineSelector as useNotificationsMachine } from "../gen/companion__notifications.react.ts";
import { useMachineSelector as useSharedCalendarMachine } from "../gen/companion__sharedCalendar.react.ts";
import type { TodayDigest } from "../gen/companion__todayDigest.ts";
import { useMachineSelector as useTodayDigestMachine } from "../gen/companion__todayDigest.react.ts";
import { useMachineSelector as useVaultManagerMachine } from "../gen/companion__vaultManager.react.ts";
import { useMachineSelector as useDeliveriesMachine } from "../gen/concierge__groceryAndErrands.react.ts";
import { useMachineSelector as useServicesMachine } from "../gen/concierge__homeServices.react.ts";
import { useMachineSelector as useRidesMachine } from "../gen/concierge__ridePlanning.react.ts";
import { useMachineSelector as useCallingMachine } from "../gen/shared__calling.react.ts";
import { personOf, type CareCircle } from "../gen/shared__careCircle.ts";
import { useMachineSelector as useCareCircleMachine } from "../gen/shared__careCircle.react.ts";
import { CompanionShell, readCompanion, type CompanionActions, type CompanionRuntime } from "./companion.vibe";
import {
  memberIdForRole,
  type CompanionBillState,
  type CompanionMediaState,
  type HouseholdSession,
} from "./companionTypes.ts";

type CompanionReading = Effect.Success<ReturnType<typeof readCompanion>>;
type MachineStates = Omit<CompanionReading, "session" | "mediaStore" | "billStore">;
type MachineKey = keyof MachineStates;

export interface PrimedCompanion {
  readonly runtime: CompanionRuntime;
  readonly reading: CompanionReading;
}

export const CompanionContext = createContext<PrimedCompanion | null>(null);

export async function primeCompanion(runtime: CompanionRuntime): Promise<PrimedCompanion> {
  return { runtime, reading: await runtime.runPromise(readCompanion()) };
}

function useCompanion(): PrimedCompanion {
  const companion = use(CompanionContext);
  if (!companion) throw new Error("CompanionContext missing");
  return companion;
}

export function useSession(): HouseholdSession {
  return useCompanion().reading.session;
}

export function useMediaState(): CompanionMediaState {
  const { mediaStore } = useCompanion().reading;
  return useSyncExternalStore(mediaStore.subscribe, mediaStore.get, mediaStore.get);
}

export function useBillCoSignState(): CompanionBillState {
  const { billStore } = useCompanion().reading;
  return useSyncExternalStore(billStore.subscribe, billStore.get, billStore.get);
}

export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => Object.hasOwn(b, key) && Object.is(Reflect.get(a, key), Reflect.get(b, key)));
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

const selectTodayName = (today: TodayDigest) => today.seniorName;
const selectPairingName = (pairing: CompanionPairing) => pairing.firstName;
const selectCircle = (circle: CareCircle) => circle;

export function useSeniorLabel(): string {
  const session = useSession();
  const todayName = useTodayDigestSelector(selectTodayName);
  const pairingName = usePairingSelector(selectPairingName);
  const circle = useCareCircleSelector(selectCircle);
  if (session.kind !== "Connected") return resolvedSeniorLabel("", pairingName);
  const callsHer = personOf(circle, memberIdForRole(session.role)).callsHer;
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
  const run = useCallback(
    async <A, E>(action: (shell: CompanionActions) => Effect.Effect<A, E>): Promise<Exit.Exit<A, E>> => {
      const exit = await runtime.runPromiseExit(Effect.flatMap(Effect.service(CompanionShell), action));
      setError(Exit.isFailure(exit) ? formatActionError(exit.cause) : null);
      return exit;
    },
    [runtime],
  );
  return { error, run };
}
