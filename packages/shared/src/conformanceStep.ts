// spec/shared/auditLog.md, "Story: Append tamper-evident audit records for every sensitive event"
import { Effect } from "effect"

export interface DriverStepOutcome<FiledReceipt = unknown> {
  readonly out?: unknown
  readonly receipts: readonly FiledReceipt[]
}

export interface EffectDriverConfig<V, A extends string, R, FiledReceipt> {
  readonly actors: readonly A[]
  readonly read: () => Effect.Effect<V, unknown, R>
  readonly receive: (raw: unknown, actor: A) => Effect.Effect<DriverStepOutcome<FiledReceipt>, { readonly _tag: string }, R>
  readonly withOutput?: boolean
}

export function createEffectDriverApp<E, V, A extends string, R, FiledReceipt>(
  config: EffectDriverConfig<V, A, R, FiledReceipt>,
): {
  dispatch(key: string, event: E, by?: unknown): Effect.Effect<"accepted" | "refused", unknown, R>
  receive(key: string, raw: unknown, by?: unknown): Effect.Effect<"accepted" | "refused", unknown, R>
  observe(key: string): Effect.Effect<V, unknown, R>
  observeOutput?: (key: string) => Effect.Effect<unknown, unknown, R>
  observeReceipts(key: string): Effect.Effect<readonly FiledReceipt[], unknown, R>
} {
  const history = new Map<string, DriverStepOutcome<FiledReceipt>>()
  const execute = (key: string, payload: unknown, by?: unknown): Effect.Effect<"accepted" | "refused", unknown, R> => {
    history.set(key, { out: [], receipts: [] })
    const matched = config.actors.find((role) => role === by)
    if (matched === undefined) return Effect.succeed("refused")
    return Effect.matchEffect(config.receive(payload, matched), {
      onFailure: (failure) =>
        failure._tag === "NotAnEvent" || failure._tag === "Rejected"
          ? Effect.succeed("refused")
          : Effect.fail(failure),
      onSuccess: (outcome) => {
        history.set(key, outcome)
        return Effect.succeed("accepted")
      },
    })
  }
  const base = {
    dispatch: (key: string, event: E, by?: unknown) => execute(key, event, by),
    receive: (key: string, raw: unknown, by?: unknown) => execute(key, raw, by),
    observe: () => config.read(),
    observeReceipts: (key: string) => Effect.sync(() => history.get(key)?.receipts ?? []),
  }
  return config.withOutput === true
    ? { ...base, observeOutput: (key: string) => Effect.sync(() => history.get(key)?.out ?? []) }
    : base
}
