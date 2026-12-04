import type { RunningEmulator } from "vibestack/emulate";
import {
  createRideDispatchEmulator,
  type RideDispatchEmulatorOptions,
  type RideDispatchEmulatorState,
  type RideDispatchTrip,
} from "./shared.ts";

export type UberHealthTrip = RideDispatchTrip;
export type UberHealthEmulatorState = RideDispatchEmulatorState;
export type UberHealthEmulatorOptions = RideDispatchEmulatorOptions;

export async function createUberHealthEmulator(
  options: UberHealthEmulatorOptions = {},
): Promise<RunningEmulator<UberHealthEmulatorState>> {
  return createRideDispatchEmulator(
    { label: "Uber Health", tripPrefix: "uber-trip", defaultProvider: "UberHealth" },
    options,
  );
}
