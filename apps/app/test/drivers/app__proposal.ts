import type { Driver, Options } from "../../gen/app__proposal.conformance.ts";
import { proposalMachineLayer, readProposal, receiveProposal } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = { ...tabletWalks };

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: proposalMachineLayer,
  actors: ["Grace", "Person", "Host"] as const,
  read: readProposal,
  receive: receiveProposal,
});
