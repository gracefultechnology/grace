// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/todayDigest.md, "Story: Follow the senior's daily rhythm without clinical diagnoses"; spec/companion/sharedCalendar.md, "Story: Share events with Tell Senior announcements, transport inference and delivery receipts"; spec/companion/servicesHub.md, "Story: Track active concierge requests and inspect itemized quotes"; spec/companion/remoteHelp.md, "Story: Launch biometric-gated remote screen sharing with live task-state sideband"; spec/companion/vaultManager.md, "Story: Gate all vault operations on biometrics and device attestation while isolating raw secrets"; spec/companion/notifications.md, "Story: Route four alert tiers with zero marketing spam and zero PHI on push relays"
import { Effect, type Exit, Stream } from "effect";
import { createContext, use, useMemo, useSyncExternalStore } from "react";
import { useMachine as useNotificationsMachine } from "../gen/companion__notifications.react.ts";
import { useMachine as useRemoteHelpMachine } from "../gen/companion__remoteHelp.react.ts";
import { useMachine as useServicesHubMachine } from "../gen/companion__servicesHub.react.ts";
import { useMachine as useSharedCalendarMachine } from "../gen/companion__sharedCalendar.react.ts";
import { useMachine as useTodayDigestMachine } from "../gen/companion__todayDigest.react.ts";
import { useMachine as useVaultManagerMachine } from "../gen/companion__vaultManager.react.ts";
import {
  CompanionShell,
  notificationsInitial,
  remoteHelpInitial,
  servicesHubInitial,
  sharedCalendarInitial,
  todayDigestInitial,
  vaultManagerInitial,
  type CompanionRuntime,
  type CompanionSnapshot,
} from "./companion.vibe";

export const CompanionRuntimeContext = createContext<CompanionRuntime | null>(null);

export function useCompanionRuntime(): CompanionRuntime {
  const runtime = use(CompanionRuntimeContext);
  if (!runtime) throw new Error("CompanionRuntimeContext missing");
  return runtime;
}

interface SnapshotStore {
  readonly get: () => CompanionSnapshot;
  readonly seed: (snapshot: CompanionSnapshot) => void;
  readonly subscribe: (notify: () => void) => () => void;
}

const snapshotStores = new WeakMap<CompanionRuntime, SnapshotStore>();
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
    .runPromise(Effect.flatMap(Effect.service(CompanionShell), (shell) => shell.snapshot()))
    .then(
      (snapshot) => {
        const existing = snapshotStores.get(runtime);
        if (existing) existing.seed(snapshot);
        else createSnapshotStore(runtime, snapshot);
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

function usePrimedSnapshotStore(): SnapshotStore {
  const runtime = useCompanionRuntime();
  if (!primedRuntimes.has(runtime)) {
    use(primeCompanionRuntime(runtime));
  }
  const store = snapshotStores.get(runtime);
  if (!store) throw new Error("Companion snapshot store missing after runtime priming");
  return store;
}

export function useCompanionSelector<T>(
  select: (snapshot: CompanionSnapshot) => T,
  equals: (a: T, b: T) => boolean = Object.is,
): T {
  const store = usePrimedSnapshotStore();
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

export function useCompanionAction() {
  const runtime = useCompanionRuntime();
  return useMemo(
    () =>
      <A, E>(run: (shell: CompanionShell.Shape) => Effect.Effect<A, E>): Promise<Exit.Exit<A, E>> =>
        runtime.runPromiseExit(Effect.flatMap(Effect.service(CompanionShell), run)),
    [runtime],
  );
}

export function useTodayDigest() {
  const result = useTodayDigestMachine(useCompanionRuntime());
  return {
    ...result,
    state: result.state ?? todayDigestInitial,
    ready: result.state !== undefined,
  };
}

export function useSharedCalendar() {
  const result = useSharedCalendarMachine(useCompanionRuntime());
  return {
    ...result,
    state: result.state ?? sharedCalendarInitial,
    ready: result.state !== undefined,
  };
}

export function useServicesHub() {
  const result = useServicesHubMachine(useCompanionRuntime());
  return {
    ...result,
    state: result.state ?? servicesHubInitial,
    ready: result.state !== undefined,
  };
}

export function useRemoteHelp() {
  const result = useRemoteHelpMachine(useCompanionRuntime());
  return {
    ...result,
    state: result.state ?? remoteHelpInitial,
    ready: result.state !== undefined,
  };
}

export function useVaultManager() {
  const result = useVaultManagerMachine(useCompanionRuntime());
  return {
    ...result,
    state: result.state ?? vaultManagerInitial,
    ready: result.state !== undefined,
  };
}

export function useNotifications() {
  const result = useNotificationsMachine(useCompanionRuntime());
  return {
    ...result,
    state: result.state ?? notificationsInitial,
    ready: result.state !== undefined,
  };
}
