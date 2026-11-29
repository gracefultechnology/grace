// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/todayDigest.md, "Story: Follow the senior's daily rhythm without clinical diagnoses"; spec/companion/sharedCalendar.md, "Story: Share events with Tell Senior announcements, transport inference and delivery receipts"; spec/companion/servicesHub.md, "Story: Track active concierge requests and inspect itemized quotes"; spec/companion/remoteHelp.md, "Story: Launch biometric-gated remote screen sharing with live task-state sideband"; spec/companion/vaultManager.md, "Story: Gate all vault operations on biometrics and device attestation while isolating raw secrets"; spec/companion/notifications.md, "Story: Route four alert tiers with zero marketing spam and zero PHI on push relays"
import { Cause, Effect, Exit, Stream } from "effect";
import { createContext, use, useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useMachineSelector as useNotificationsMachineSelector } from "../gen/companion__notifications.react.ts";
import { useMachineSelector as useRemoteHelpMachineSelector } from "../gen/companion__remoteHelp.react.ts";
import { useMachineSelector as useServicesHubMachineSelector } from "../gen/companion__servicesHub.react.ts";
import { useMachineSelector as useSharedCalendarMachineSelector } from "../gen/companion__sharedCalendar.react.ts";
import { useMachineSelector as useTodayDigestMachineSelector } from "../gen/companion__todayDigest.react.ts";
import { useMachineSelector as useVaultManagerMachineSelector } from "../gen/companion__vaultManager.react.ts";
import {
  CompanionShell,
  NotificationsMachine,
  RemoteHelpMachine,
  ServicesHubMachine,
  SharedCalendarMachine,
  TodayDigestMachine,
  VaultManagerMachine,
  type CompanionNotifications,
  type CompanionRemoteHelp,
  type CompanionRuntime,
  type CompanionSnapshot,
  type CompanionVaultManager,
  type ServicesHub,
  type SharedCalendar,
  type TodayDigest,
} from "./companion.vibe";

export const CompanionRuntimeContext = createContext<CompanionRuntime | null>(null);

function useRuntime(): CompanionRuntime {
  const runtime = use(CompanionRuntimeContext);
  if (!runtime) throw new Error("CompanionRuntimeContext missing");
  return runtime;
}

export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!Object.is(a[i], b[i])) return false;
    }
    return true;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.hasOwn(b, key) || !Object.is(Reflect.get(a, key), Reflect.get(b, key))) return false;
  }
  return true;
}

interface SnapshotStore {
  readonly get: () => CompanionSnapshot;
  readonly seed: (snapshot: CompanionSnapshot) => void;
  readonly subscribe: (notify: () => void) => () => void;
}

interface PrimedMachines {
  readonly todayDigest: TodayDigest;
  readonly sharedCalendar: SharedCalendar;
  readonly servicesHub: ServicesHub;
  readonly remoteHelp: CompanionRemoteHelp;
  readonly vaultManager: CompanionVaultManager;
  readonly notifications: CompanionNotifications;
}

const snapshotStores = new WeakMap<CompanionRuntime, SnapshotStore>();
const primedMachines = new WeakMap<CompanionRuntime, PrimedMachines>();
const primedRuntimes = new WeakSet<CompanionRuntime>();
const primingPromises = new WeakMap<CompanionRuntime, Promise<void>>();

function createSnapshotStore(runtime: CompanionRuntime, initial: CompanionSnapshot): SnapshotStore {
  let current = initial;
  const listeners = new Set<() => void>();
  let stop: (() => void) | undefined;

  const store: SnapshotStore = {
    get: () => current,
    seed: (snapshot) => {
      current = snapshot;
    },
    subscribe: (notify) => {
      listeners.add(notify);
      if (!stop) {
        const fiber = runtime.runFork(
          Stream.runForEach(
            Stream.unwrap(Effect.map(Effect.service(CompanionShell), (shell) => shell.changes)),
            (next) =>
              Effect.sync(() => {
                if (Object.is(current, next)) return;
                current = next;
                for (const listener of listeners) listener();
              }),
          ),
        );
        stop = () => {
          fiber.interruptUnsafe();
        };
      }
      return () => {
        listeners.delete(notify);
        if (listeners.size === 0) {
          stop?.();
          stop = undefined;
        }
      };
    },
  };
  snapshotStores.set(runtime, store);
  return store;
}

export function isCompanionRuntimePrimed(runtime: CompanionRuntime): boolean {
  return primedRuntimes.has(runtime);
}

export function primeCompanionRuntime(runtime: CompanionRuntime): Promise<void> {
  if (primedRuntimes.has(runtime)) return Promise.resolve();
  const inFlight = primingPromises.get(runtime);
  if (inFlight) return inFlight;

  const promise = runtime
    .runPromise(
      Effect.all([
        Effect.flatMap(Effect.service(CompanionShell), (shell) => shell.snapshot()),
        Effect.flatMap(Effect.service(TodayDigestMachine), (m) => m.get()),
        Effect.flatMap(Effect.service(SharedCalendarMachine), (m) => m.get()),
        Effect.flatMap(Effect.service(ServicesHubMachine), (m) => m.get()),
        Effect.flatMap(Effect.service(RemoteHelpMachine), (m) => m.get()),
        Effect.flatMap(Effect.service(VaultManagerMachine), (m) => m.get()),
        Effect.flatMap(Effect.service(NotificationsMachine), (m) => m.get()),
      ]),
    )
    .then(
      ([snapshot, todayDigest, sharedCalendar, servicesHub, remoteHelp, vaultManager, notifications]) => {
        const existing = snapshotStores.get(runtime);
        if (existing) existing.seed(snapshot);
        else createSnapshotStore(runtime, snapshot);
        primedMachines.set(runtime, {
          todayDigest,
          sharedCalendar,
          servicesHub,
          remoteHelp,
          vaultManager,
          notifications,
        });
        primedRuntimes.add(runtime);
        primingPromises.delete(runtime);
      },
      (error: unknown) => {
        primingPromises.delete(runtime);
        throw error;
      },
    );
  primingPromises.set(runtime, promise);
  return promise;
}

function usePrimedBoundary(): {
  readonly runtime: CompanionRuntime;
  readonly store: SnapshotStore;
  readonly machines: PrimedMachines;
} {
  const runtime = useRuntime();
  if (!primedRuntimes.has(runtime)) {
    use(primeCompanionRuntime(runtime));
  }
  const store = snapshotStores.get(runtime);
  const machines = primedMachines.get(runtime);
  if (!store || !machines) {
    throw new Error("Companion runtime state missing after priming");
  }
  return { runtime, store, machines };
}

export function useCompanionSelector<T>(
  select: (snapshot: CompanionSnapshot) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  const { store } = usePrimedBoundary();
  const getSelected = useMemo(() => {
    let has = false;
    let lastSnapshot: CompanionSnapshot;
    let lastValue: T;
    return () => {
      const snapshot = store.get();
      if (has && Object.is(lastSnapshot, snapshot)) return lastValue;
      const next = select(snapshot);
      if (has && equals(lastValue, next)) {
        lastSnapshot = snapshot;
        return lastValue;
      }
      has = true;
      lastSnapshot = snapshot;
      lastValue = next;
      return next;
    };
  }, [store, select, equals]);
  return useSyncExternalStore(store.subscribe, getSelected, getSelected);
}

export function useTodayDigestSelector<T>(
  select: (state: TodayDigest) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  const { runtime, machines } = usePrimedBoundary();
  const seeded = machines.todayDigest;
  const wrapped = useCallback((state: TodayDigest | undefined) => select(state ?? seeded), [select, seeded]);
  return useTodayDigestMachineSelector(runtime, wrapped, equals);
}

export function useCalendarSelector<T>(
  select: (state: SharedCalendar) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  const { runtime, machines } = usePrimedBoundary();
  const seeded = machines.sharedCalendar;
  const wrapped = useCallback((state: SharedCalendar | undefined) => select(state ?? seeded), [select, seeded]);
  return useSharedCalendarMachineSelector(runtime, wrapped, equals);
}

export function useServicesSelector<T>(
  select: (state: ServicesHub) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  const { runtime, machines } = usePrimedBoundary();
  const seeded = machines.servicesHub;
  const wrapped = useCallback((state: ServicesHub | undefined) => select(state ?? seeded), [select, seeded]);
  return useServicesHubMachineSelector(runtime, wrapped, equals);
}

export function useRemoteHelpSelector<T>(
  select: (state: CompanionRemoteHelp) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  const { runtime, machines } = usePrimedBoundary();
  const seeded = machines.remoteHelp;
  const wrapped = useCallback((state: CompanionRemoteHelp | undefined) => select(state ?? seeded), [select, seeded]);
  return useRemoteHelpMachineSelector(runtime, wrapped, equals);
}

export function useVaultManagerSelector<T>(
  select: (state: CompanionVaultManager) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  const { runtime, machines } = usePrimedBoundary();
  const seeded = machines.vaultManager;
  const wrapped = useCallback((state: CompanionVaultManager | undefined) => select(state ?? seeded), [select, seeded]);
  return useVaultManagerMachineSelector(runtime, wrapped, equals);
}

export function useNotificationsSelector<T>(
  select: (state: CompanionNotifications) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  const { runtime, machines } = usePrimedBoundary();
  const seeded = machines.notifications;
  const wrapped = useCallback((state: CompanionNotifications | undefined) => select(state ?? seeded), [select, seeded]);
  return useNotificationsMachineSelector(runtime, wrapped, equals);
}

function formatActionError(cause: Cause.Cause<unknown>): string {
  const error = Cause.squash(cause);
  if (typeof error === "object" && error !== null) {
    if ("reason" in error && typeof error.reason === "string" && error.reason.trim() !== "") {
      return error.reason;
    }
    if ("message" in error && typeof error.message === "string" && error.message.trim() !== "") {
      return error.message;
    }
  }
  return "That action could not be completed right now.";
}

export function useCompanionAction() {
  const runtime = useRuntime();
  return useMemo(
    () =>
      <A, E>(run: (shell: CompanionShell.Shape) => Effect.Effect<A, E>): Promise<Exit.Exit<A, E>> =>
        runtime.runPromiseExit(Effect.flatMap(Effect.service(CompanionShell), run)),
    [runtime],
  );
}

export function useActionFeedback() {
  const runAction = useCompanionAction();
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    <A, E>(action: (shell: CompanionShell.Shape) => Effect.Effect<A, E>): Promise<Exit.Exit<A, E>> =>
      runAction(action).then((exit) => {
        if (Exit.isFailure(exit)) {
          setError(formatActionError(exit.cause));
        } else {
          setError(null);
        }
        return exit;
      }),
    [runAction],
  );
  const clearError = useCallback(() => setError(null), []);
  return { error, clearError, run };
}
