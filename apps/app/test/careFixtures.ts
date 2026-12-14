// spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"
import { medicationsInitial, type Medicines } from "@repo/concierge";
import { initialCareCircle as careCircleInitial, type CareCircle } from "@repo/shared";
import { Effect, type ManagedRuntime } from "effect";
import { act } from "react";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import type { TabletReminder } from "../src/care/reminders.ts";
import type { CareBoundary } from "../src/carePlatform.vibe";
import type { EnclaveSyncClient } from "../src/enclaveClient.vibe";

export const testRemindersFixture: readonly TabletReminder[] = [
  {
    id: "rem-morning-stretch",
    planId: "plan-morning-stretch",
    title: "Morning walk",
    timeLabel: "8:00 am",
    recurrence: "Daily",
    days: [],
    tellFamily: false,
    outcome: "Reminded",
    snoozes: 0,
    snoozedUntilLabel: "",
    doneAtLabel: "",
    markedByCaregiver: false,
  },
  {
    id: "rem-water",
    planId: "plan-water",
    title: "Glass of water",
    timeLabel: "11:00 am",
    recurrence: "Daily",
    days: [],
    tellFamily: false,
    outcome: "Upcoming",
    snoozes: 0,
    snoozedUntilLabel: "",
    doneAtLabel: "",
    markedByCaregiver: false,
  },
];

export function testCircleFixture(): CareCircle {
  return {
    ...careCircleInitial,
    knownIds: ["senior", "primary", "david", "lily"],
    roles: {
      ...careCircleInitial.roles,
      david: "CaregiverEditor",
      lily: "FamilyMember",
    },
    statuses: {
      ...careCircleInitial.statuses,
      david: "ActiveMember",
      lily: "ActiveMember",
    },
    people: {
      ...careCircleInitial.people,
      primary: { ...careCircleInitial.people.primary, hasCompanion: true, canViewScreen: true, canControlScreen: true },
      david: { name: "David", photo: { tag: "NoPhoto" }, hasCompanion: true, canViewScreen: true, canControlScreen: false, callsHer: "" },
      lily: { name: "Lily", photo: { tag: "NoPhoto" }, hasCompanion: true, canViewScreen: false, canControlScreen: false, callsHer: "" },
    },
  };
}

export function testMedicinesFixture(): Medicines {
  return {
    ...medicationsInitial,
    meds: [
      {
        medId: "lisinopril-10mg",
        name: "Lisinopril 10mg",
        rxCui: "314076",
        daysSupplyRemaining: 5,
        refillsRemaining: 2,
        isControlledSubstance: false,
        inPersonIdPickupRequired: false,
        expectedCopayCents: 1000,
        observedCopayCents: 0,
        refillStatus: "RefillIdle",
        fulfilment: "Delivery",
        escalationReason: "NoEscalation",
        requestedBy: "NoTap",
        pharmacyConfirmationRef: "",
      },
      {
        medId: "atorvastatin-20mg",
        name: "Atorvastatin 20mg",
        rxCui: "617310",
        daysSupplyRemaining: 18,
        refillsRemaining: 3,
        isControlledSubstance: false,
        inPersonIdPickupRequired: false,
        expectedCopayCents: 1200,
        observedCopayCents: 0,
        refillStatus: "RefillIdle",
        fulfilment: "Delivery",
        escalationReason: "NoEscalation",
        requestedBy: "NoTap",
        pharmacyConfirmationRef: "",
      },
    ],
  };
}

export async function setTabletOnline(runtime: ManagedRuntime.ManagedRuntime<Workspaces, never>, online = true) {
  await act(() =>
    runtime.runPromise(
      Effect.gen(function* () {
        const ws = yield* Workspaces;
        const current = yield* ws.get();
        const target = online ? "Online" : "Offline";
        if (current.device.connectivity === target) return;
        yield* ws.send(
          {
            type: "setAvailability",
            availability: {
              connection: target,
              reasoning: online,
              microphone: current.device.microphoneAllowed,
              observation: current.device.observationAllowed,
            },
          },
          sentBy("Host"),
        );
      }),
    ),
  );
}

export function seededCareBoundary(enclave?: EnclaveSyncClient, overrides: Partial<CareBoundary> = {}): CareBoundary {
  return {
    ...(enclave ? { enclave } : {}),
    householdId: "test-household-1",
    pollIntervalMs: 0,
    circle: testCircleFixture(),
    medicines: testMedicinesFixture(),
    reminders: testRemindersFixture,
    ...overrides,
  };
}
