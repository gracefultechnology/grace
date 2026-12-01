// spec/shared/emergencyResponse.md, "SOS and direct 911 can never be blocked and Tier 1 medical profiles require an executed BAA"
import type { EmergencyDialStatus } from "../surfacePlugin.ts";
import type { SosDelivery, SosEnd } from "./model.vibe";

export const deliveryWords: Readonly<Record<SosDelivery, string>> = {
  Idle: "Call 911 for help",
  Pending: "Sending your alert",
  Recorded: "Alert recorded. No one has answered yet.",
  Unreachable: "Couldn’t reach help. Call 911.",
};

export const endWords: Readonly<Record<SosEnd, string>> = {
  Retrying: "Ended on this tablet. Your caregivers may still see the alert as active. Grace will keep trying to tell them.",
  Unknown: "Ended on this tablet. Your caregivers may still see the alert as active. Let them know you’re OK.",
};

export const dialWords: Readonly<Record<EmergencyDialStatus, string>> = {
  opened: "911 dialer opened. Tap its call button to talk to 911.",
  unconfirmed: "The 911 dialer may not have opened. Tap Call 911 again or call from any phone.",
  unavailable: "This tablet can’t open a phone dialer. Call 911 from any phone.",
};
