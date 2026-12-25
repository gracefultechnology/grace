// spec/app/intents.md, "Story: Come back to something I asked for"
import { Effect } from "effect";
import { useState } from "react";
import { useMachine } from "../gen/app__intents.react.ts";
import { LaterThings } from "./laterThings.vibe";
import { useRuntime } from "./useApp.ts";

export function useLaterThings() {
  const runtime = useRuntime();
  const { state } = useMachine(runtime);
  const [failed, setFailed] = useState("");
  const tell = (done: Promise<boolean>, notice: string) => {
    setFailed("");
    void done.then((ok) => { if (!ok) setFailed(notice); });
  };
  return {
    state,
    failed,
    open: (id: number) => tell(runtime.runPromise(Effect.flatMap(LaterThings, (later) => later.open(id))), "Grace couldn’t open that website now. It stays on your list."),
    remove: (id: number) => tell(runtime.runPromise(Effect.flatMap(LaterThings, (later) => later.remove(id))), "That didn’t save. Please tap Remove again."),
  };
}
