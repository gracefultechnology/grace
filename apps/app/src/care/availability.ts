// spec/app/shell.md, "Story: Reach everyday tasks from Home"
import type { Surface } from "../../gen/app__shell.ts";

export type CareServiceSurface = "CallFamily" | "Medications" | "RidesAndGroceries" | "Music" | "HomeAndConcierge";

export type ServiceAvailability = "NotSetUp" | "Ready";

export const serviceAvailability: Readonly<Record<CareServiceSurface, ServiceAvailability>> = {
  CallFamily: "Ready",
  Medications: "Ready",
  RidesAndGroceries: "Ready",
  Music: "Ready",
  HomeAndConcierge: "Ready",
};

export const surfaceForCareService: Readonly<Record<CareServiceSurface, Surface>> = {
  CallFamily: "VideoCalling",
  Medications: "Reminders",
  RidesAndGroceries: "Rides",
  Music: "Music",
  HomeAndConcierge: "Services",
};
