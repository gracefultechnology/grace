import { Effect, type Layer } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Driver, Filed } from "../../../gen/_conformance.ts";

interface StepResult {
  readonly out?: unknown;
  readonly receipts: readonly Filed[];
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
