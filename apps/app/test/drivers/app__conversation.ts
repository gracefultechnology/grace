import type { Driver, Options } from "../../gen/app__conversation.conformance.ts";
import { conversationMachineLayer, readConversation, receiveConversation } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = { ...tabletWalks };

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: conversationMachineLayer,
  actors: ["ConversationUser", "ConversationRuntime"] as const,
  read: readConversation,
  receive: receiveConversation,
});
