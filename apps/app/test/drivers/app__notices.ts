import type { Driver, Options } from "../../gen/app__notices.conformance.ts";
import { noticesMachineLayer, readNotices, receiveNotices } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = { ...tabletWalks };

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: noticesMachineLayer,
  actors: ["Person", "App", "Host"] as const,
  read: readNotices,
  receive: receiveNotices,
});
