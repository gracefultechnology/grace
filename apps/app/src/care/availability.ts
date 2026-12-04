// spec/app/shell.md, "Story: Reach everyday tasks from Home"
export type CareServiceSurface = "CallFamily" | "Medications" | "RidesAndGroceries" | "Music" | "HomeAndConcierge";

export type ServiceAvailability = "NotSetUp" | "Ready";

export const serviceAvailability: Readonly<Record<CareServiceSurface, ServiceAvailability>> = {
  CallFamily: "NotSetUp",
  Medications: "NotSetUp",
  RidesAndGroceries: "NotSetUp",
  Music: "NotSetUp",
  HomeAndConcierge: "NotSetUp",
};
