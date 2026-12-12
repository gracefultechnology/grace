import type { Driver, Options } from "../../gen/companion__notifications.conformance.ts";
import { notificationsMachineLayer, readNotifications, receiveNotifications } from "../../src/receipts.vibe";
import { companionMachineDriver, companionWalks } from "./shared/companionHarness.ts";

export const options: Options = {
  ...companionWalks,
  receipts: {
    sendAlertPush: ["dispatch-alert-push"],
    sendVoipCallPush: ["dispatch-voip-push"],
    alertPushArrived: ["confirm-alert-arrival"],
  },
};

export const driver: Driver & AsyncDisposable = companionMachineDriver({
  layer: notificationsMachineLayer,
  actors: [
    "EnclaveNotifier",
    "ServerClock",
    "TabletReporter",
    "CallSignaler",
    "CompanionUser",
    "DeviceLockHost",
    "PushArrival",
  ] as const,
  read: readNotifications,
  receive: receiveNotifications,
  trackOutput: true,
});
