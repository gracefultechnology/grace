// spec/app/shell.md, "Story: Reach everyday tasks from Home"
export type CareServiceSurface = "CallFamily" | "Medications" | "RidesAndGroceries" | "EmergencyHelp" | "Music" | "HomeAndConcierge";

export type ServiceAvailability = "NotSetUp" | "Ready";

export const serviceAvailability: Readonly<Record<CareServiceSurface, ServiceAvailability>> = {
  CallFamily: "NotSetUp",
  Medications: "NotSetUp",
  RidesAndGroceries: "NotSetUp",
  EmergencyHelp: "Ready",
  Music: "NotSetUp",
  HomeAndConcierge: "NotSetUp",
};
