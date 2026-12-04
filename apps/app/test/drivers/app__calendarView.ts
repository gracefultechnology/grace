import { Effect, Layer, ManagedRuntime } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import type { Driver, Options } from "../../gen/app__calendarView.conformance.ts";
import type { ViewActor } from "../../gen/app__calendarView.ts";
import { accounts } from "../../src/accounts.vibe";
import { sentBy } from "../../src/actors.auth.vibe";
import { Instances, instances, tablet } from "../../src/instances.vibe";

const viewActors = new Set<string>(["ViewUser", "ViewStore", "ViewClock", "ViewConsent"]);
const isViewActor = (value: unknown): value is ViewActor => typeof value === "string" && viewActors.has(value);
const refused = () => Effect.succeed("refused" as const);

const makeRuntime = () =>
  ManagedRuntime.make(Layer.orDie(Layer.provide(Layer.provideMerge(instances, accounts), KeyValueStore.layerMemory)));

type AppRuntime = ReturnType<typeof makeRuntime>;
const runtimes = new Map<string, AppRuntime>();

const runtimeFor = (key: string): AppRuntime => {
  const existing = runtimes.get(key);
  if (existing !== undefined) return existing;
  const created = makeRuntime();
  runtimes.set(key, created);
  return created;
};

const disposeAll = async () => {
  const active = [...runtimes.values()];
  runtimes.clear();
  await Promise.all(active.map((runtime) => runtime.dispose()));
};

const receive = (key: string, raw: unknown, by?: unknown) => {
  if (!isViewActor(by)) return Promise.resolve("refused" as const);
  const actor = sentBy(by);
  return runtimeFor(key).runPromise(
    Effect.flatMap(
      Effect.flatMap(Effect.service(Instances), (shelf) => shelf.calendar(tablet)),
      (calendar) => calendar.receive(raw, actor),
    ).pipe(
      Effect.as("accepted" as const),
      Effect.catchTags({ Rejected: refused, NotAnEvent: refused }),
    ),
  );
};

export const options: Options = {
  walks: 20,
  steps: 25,
};

export const driver: Driver & AsyncDisposable = {
  reset: disposeAll,
  dispatch: receive,
  receive,
  observe: (key) =>
    runtimeFor(key).runPromise(
      Effect.flatMap(
        Effect.flatMap(Effect.service(Instances), (shelf) => shelf.calendar(tablet)),
        (calendar) => calendar.get(),
      ),
    ),
  [Symbol.asyncDispose]: disposeAll,
};
