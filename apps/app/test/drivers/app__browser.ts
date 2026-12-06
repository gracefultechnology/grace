import type { Driver, Options } from "../../gen/app__browser.conformance.ts";
import { browserMachineLayer, readBrowser, receiveBrowser } from "../../src/receipts.vibe";
import { machineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = { ...tabletWalks };

export const driver: Driver & AsyncDisposable = machineDriver({
  layer: browserMachineLayer,
  observe: () => readBrowser(),
  receive: (_key, raw) => receiveBrowser(raw),
});
