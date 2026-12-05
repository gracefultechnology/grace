import type { Driver, Options } from "../../gen/app__setup.conformance.ts";
import { readSetup, receiveSetup, setupMachineLayer } from "../../src/receipts.vibe";
import { machineDriver } from "./shared/harness.ts";

export const options: Options = {
  keys: ["tablet"],
  walks: 20,
  steps: 25,
  receipts: {
    confirmTabletSignIn: ["confirm-tablet-sign-in"],
  },
};

export const driver: Driver & AsyncDisposable = machineDriver({
  layer: setupMachineLayer,
  observe: () => readSetup(),
  receive: (_key, raw) => receiveSetup(raw),
  hasOutput: true,
});
