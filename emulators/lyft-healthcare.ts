import type { RunningEmulator } from "vibestack/emulate";
import {
  createRideDispatchEmulator,
  type RideDispatchEmulatorOptions,
  type RideDispatchEmulatorState,
  type RideDispatchTrip,
} from "./shared.ts";

export type LyftHealthcareTrip = RideDispatchTrip;
export type LyftHealthcareEmulatorState = RideDispatchEmulatorState;
export type LyftHealthcareEmulatorOptions = RideDispatchEmulatorOptions;

export async function createLyftHealthcareEmulator(
  options: LyftHealthcareEmulatorOptions = {},
): Promise<RunningEmulator<LyftHealthcareEmulatorState>> {
  return createRideDispatchEmulator(
    { label: "Lyft Healthcare", tripPrefix: "lyft-trip", defaultProvider: "LyftConcierge" },
    options,
  );
}
