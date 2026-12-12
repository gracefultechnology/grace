import type { Driver, Options } from "../../gen/app__surface.conformance.ts";
import { readSurface, receiveSurface, surfaceMachineLayer } from "../../src/receipts.vibe";
import { machineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = { ...tabletWalks };

export const driver: Driver & AsyncDisposable = machineDriver({
  layer: surfaceMachineLayer,
  observe: () => readSurface(),
  receive: (_key, raw) => receiveSurface(raw),
});
