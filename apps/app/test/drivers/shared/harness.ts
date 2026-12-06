import { Effect, type Context, type Layer } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Driver, Filed } from "../../../gen/_conformance.ts";

interface StepResult {
  readonly out?: unknown;
  readonly receipts: readonly Filed[];
}

export const defaultWalks = { walks: 20, steps: 25 } as const;
export const tabletWalks = { keys: ["tablet"], walks: 20, steps: 25 };

function actorGuard<A extends string>(actors: readonly A[]): (value: unknown) => value is A {
  const allowed = new Set<string>(actors);
  return (value: unknown): value is A => typeof value === "string" && allowed.has(value);
}

export function machineDriver<E, V, R, LE>(spec: {
  readonly layer: Layer.Layer<R, LE>;
  readonly observe: (key: string) => Effect.Effect<V, unknown, R>;
  readonly receive: (key: string, raw: unknown, by?: unknown) => Effect.Effect<StepResult, { readonly _tag: string }, R> | undefined;
  readonly hasOutput?: boolean;
}): Driver<E, V> & AsyncDisposable {
  const outputs = new Map<string, unknown>();
  const receipts = new Map<string, readonly Filed[]>();
  const step = (key: string, raw: unknown, by?: unknown) => {
    outputs.set(key, []);
    receipts.set(key, []);
    const attempted = spec.receive(key, raw, by);
    if (attempted === undefined) return Effect.succeed("refused" as const);
    return attempted.pipe(
      Effect.map((done) => {
        if (spec.hasOutput) outputs.set(key, done.out ?? []);
        receipts.set(key, done.receipts);
        return "accepted" as const;
      }),
      Effect.catchIf(
        (error) => error._tag === "NotAnEvent" || error._tag === "Rejected",
        () => Effect.succeed("refused" as const),
      ),
    );
  };
  return effectDriver(spec.layer, {
    dispatch: (key, event, by) => step(key, event, by),
    receive: (key, raw, by) => step(key, raw, by),
    observe: (key) => spec.observe(key),
    ...(spec.hasOutput ? { observeOutput: (key: string) => Effect.sync(() => outputs.get(key) ?? []) } : {}),
    observeReceipts: (key) => Effect.sync(() => receipts.get(key) ?? []),
  });
}

export function singleMachineDriver<E, V, A extends string, R, LE>(spec: {
  readonly layer: Layer.Layer<R, LE>;
  readonly actors: readonly A[];
  readonly read: () => Effect.Effect<V, unknown, R>;
  readonly receive: (raw: unknown, actor: A) => Effect.Effect<StepResult, { readonly _tag: string }, R>;
  readonly hasOutput?: boolean;
}): Driver<E, V> & AsyncDisposable {
  const isActor = actorGuard(spec.actors);
  return machineDriver({
    layer: spec.layer,
    observe: () => spec.read(),
    receive: (_key, raw, by) => (isActor(by) ? spec.receive(raw, by) : undefined),
    hasOutput: spec.hasOutput,
  });
}

export function keyedMachineDriver<
  E,
  V,
  A extends string,
  I,
  S extends {
    readonly read: (key: string) => Effect.Effect<V, unknown>;
    readonly receive: (key: string, raw: unknown, actor: A) => Effect.Effect<StepResult, { readonly _tag: string }>;
  },
  LE,
>(spec: {
  readonly service: Context.Service<I, S>;
  readonly layer: Layer.Layer<I, LE>;
  readonly actors: readonly A[];
  readonly hasOutput?: boolean;
}): Driver<E, V> & AsyncDisposable {
  const isActor = actorGuard(spec.actors);
  return machineDriver({
    layer: spec.layer,
    observe: (key) => Effect.flatMap(Effect.service(spec.service), (store) => store.read(key)),
    receive: (key, raw, by) =>
      isActor(by) ? Effect.flatMap(Effect.service(spec.service), (store) => store.receive(key, raw, by)) : undefined,
    hasOutput: spec.hasOutput,
  });
}
