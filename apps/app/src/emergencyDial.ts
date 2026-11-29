// spec/shared/emergencyResponse.md, "Story: Trigger unstoppable SOS with direct 911 fallback and BAA-gated dispatch"
import { Capacitor, registerPlugin } from "@capacitor/core";

export type EmergencyDialStatus = "opened" | "unavailable";

type EmergencyDialPlugin = {
  dialEmergency(): Promise<{ readonly status: EmergencyDialStatus }>;
};

const emergencyDialPlugin = Capacitor.isNativePlatform()
  ? registerPlugin<EmergencyDialPlugin>("GracePrivateView")
  : undefined;

export const dialEmergency911 = async (): Promise<EmergencyDialStatus> =>
  (await emergencyDialPlugin?.dialEmergency())?.status ?? "unavailable";
