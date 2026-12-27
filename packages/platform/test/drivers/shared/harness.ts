import { Effect, type Layer } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Driver, Filed } from "../../../gen/_conformance.ts";

interface PlatformStep {
  readonly out?: unknown;
  readonly receipts: readonly Filed[];
}

export const platformWalks = { keys: ["enclave"], walks: 20, steps: 25 };

export function platformDriver<E, V, A extends string, R, LE>(cfg: {
  readonly layer: Layer.Layer<R, LE>;
  readonly actors: readonly A[];
  readonly read: () => Effect.Effect<V, unknown, R>;
  readonly receive: (raw: unknown, actor: A) => Effect.Effect<PlatformStep, { readonly _tag: string }, R>;
  readonly emitOutput?: boolean;
}): Driver<E, V> & AsyncDisposable {
  const lastByKey = new Map<string, PlatformStep>();
  const runStep = (key: string, raw: unknown, by?: unknown) => {
    lastByKey.set(key, { out: [], receipts: [] });
    const actor = cfg.actors.find((candidate) => candidate === by);
    if (actor === undefined) {
      return Effect.succeed("refused" as const);
    }
    return Effect.matchEffect(cfg.receive(raw, actor), {
      onFailure: (err) =>
        err._tag === "NotAnEvent" || err._tag === "Rejected"
          ? Effect.succeed("refused" as const)
          : Effect.fail(err),
      onSuccess: (res) => {
        lastByKey.set(key, res);
        return Effect.succeed("accepted" as const);
      },
    });
  };
  return effectDriver(cfg.layer, {
    dispatch: (key, event, by) => runStep(key, event, by),
    receive: (key, raw, by) => runStep(key, raw, by),
    observe: () => cfg.read(),
    ...(cfg.emitOutput ? { observeOutput: (key: string) => Effect.sync(() => lastByKey.get(key)?.out ?? []) } : {}),
    observeReceipts: (key) => Effect.sync(() => lastByKey.get(key)?.receipts ?? []),
  });
}
