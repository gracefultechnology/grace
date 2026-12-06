import type { Driver, Options } from "../../gen/app__network.conformance.ts";
import { networkMachineLayer, readNetwork, receiveNetwork } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = {
  ...tabletWalks,
  receipts: {
    choose: ["join-wifi"],
    join: ["join-wifi"],
    retry: ["join-wifi"],
    forget: ["forget-wifi"],
  },
};

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: networkMachineLayer,
  actors: ["Person", "OperatingSystem"] as const,
  read: readNetwork,
  receive: receiveNetwork,
});
