import { Effect, type Layer } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Driver, Filed } from "../../../gen/_conformance.ts";

export const companionWalks = { keys: ["phone"], walks: 20, steps: 25 };

interface CompanionDriverConfig<V, A extends string, R, LE> {
  readonly layer: Layer.Layer<R, LE>;
  readonly actors: readonly A[];
  readonly read: () => Effect.Effect<V, unknown, R>;
  readonly receive: (
    raw: unknown,
    actor: A,
  ) => Effect.Effect<{ readonly out?: unknown; readonly receipts: readonly Filed[] }, { readonly _tag: string }, R>;
  readonly trackOutput?: boolean;
}

export function companionMachineDriver<E, V, A extends string, R, LE>(
  cfg: CompanionDriverConfig<V, A, R, LE>,
): Driver<E, V> & AsyncDisposable {
  const actorSet = new Set<string>(cfg.actors);
  const lastOut = new Map<string, unknown>();
  const lastReceipts = new Map<string, readonly Filed[]>();

  const applyStep = (key: string, payload: unknown, sender?: unknown) => {
    lastOut.set(key, []);
    lastReceipts.set(key, []);
    if (typeof sender !== "string" || !actorSet.has(sender)) return Effect.succeed("refused" as const);
    return Effect.matchEffect(cfg.receive(payload, sender as A), {
      onFailure: (err) =>
        err._tag === "NotAnEvent" || err._tag === "Rejected"
          ? Effect.succeed("refused" as const)
          : Effect.fail(err),
      onSuccess: (res) =>
        Effect.sync(() => {
          if (cfg.trackOutput) lastOut.set(key, res.out ?? []);
          lastReceipts.set(key, res.receipts);
          return "accepted" as const;
        }),
    });
  };

  return effectDriver(cfg.layer, {
    dispatch: (key, event, by) => applyStep(key, event, by),
    receive: (key, raw, by) => applyStep(key, raw, by),
    observe: () => cfg.read(),
    ...(cfg.trackOutput ? { observeOutput: (key: string) => Effect.sync(() => lastOut.get(key) ?? []) } : {}),
    observeReceipts: (key) => Effect.sync(() => lastReceipts.get(key) ?? []),
  });
}
