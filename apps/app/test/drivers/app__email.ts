import { Effect } from "effect";
import type { Driver, Options } from "../../gen/app__email.conformance.ts";
import type { MailActor } from "../../gen/app__email.ts";
import { MailboxDriver, mailboxDriver } from "../../src/receipts.vibe";
import { machineDriver } from "./shared/harness.ts";

const mailActors = new Set<string>(["MailUser", "MailAssistant", "MailConnector", "MailHost"]);
const isMailActor = (value: unknown): value is MailActor => typeof value === "string" && mailActors.has(value);

export const options: Options = {
  walks: 20,
  steps: 25,
  receipts: {
    sendDraft: ["send-mail"],
    dispatchQueued: ["send-mail"],
  },
};

export const driver: Driver & AsyncDisposable = machineDriver({
  layer: mailboxDriver,
  observe: (key) => Effect.flatMap(Effect.service(MailboxDriver), (mailboxes) => mailboxes.read(key)),
  receive: (key, raw, by) =>
    isMailActor(by)
      ? Effect.flatMap(Effect.service(MailboxDriver), (mailboxes) => mailboxes.receive(key, raw, by))
      : undefined,
});
