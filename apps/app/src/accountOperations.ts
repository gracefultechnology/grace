// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/app/setup.md, "An enrolled tablet offers one sign-in to update mail and calendar access"; spec/app/setup.md, "Google sign-in stays with the surface that started it"; spec/app/setup.md, "Google mail and calendar access requires separate consent for the Grace account"
import { Effect, Exit } from "effect";
import { useState, useTransition } from "react";
import { useMachine } from "../gen/app__setup.react.ts";
import { AccountActions, type Operation } from "./graceAccount.vibe";
import { useRuntime } from "./useApp.ts";

export function useAccountOperations() {
  const runtime = useRuntime();
  const setup = useMachine(runtime).state;
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState<Operation["kind"]>();
  const run = (operation: Operation, onSuccess?: () => void) => startTransition(async () => {
    setFailed(undefined);
    const result = await runtime.runPromiseExit(Effect.flatMap(AccountActions, (actions) => actions.run(operation)));
    if (Exit.isSuccess(result) && result.value) onSuccess?.();
    else setFailed(operation.kind);
  });
  return { setup, pending, failed, run };
}
