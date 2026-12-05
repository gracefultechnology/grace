import type { Driver, Options } from "../../gen/app__websiteRequests.conformance.ts";
import { readWebsiteRequests, receiveWebsiteRequests, websiteRequestsMachineLayer } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = {
  ...tabletWalks,
  receipts: {
    answer: ["answer-website-request"],
    answerClearBrowsingData: ["clear-browsing-data"],
  },
};

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: websiteRequestsMachineLayer,
  actors: ["WebsitePerson", "WebsiteHost"] as const,
  read: readWebsiteRequests,
  receive: receiveWebsiteRequests,
  hasOutput: true,
});
