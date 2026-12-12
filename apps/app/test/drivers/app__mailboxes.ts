import type { Driver, Options } from "../../gen/app__mailboxes.conformance.ts";
import { mailboxesMachineLayer, readMailboxes, receiveMailboxes } from "../../src/receipts.vibe";
import { machineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = { ...tabletWalks };

export const driver: Driver & AsyncDisposable = machineDriver({
  layer: mailboxesMachineLayer,
  observe: () => readMailboxes(),
  receive: (_key, raw) => receiveMailboxes(raw),
});
