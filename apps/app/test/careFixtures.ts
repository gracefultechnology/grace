// spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/app/music.md, "Story: Listen to the radio"; spec/app/videos.md, "Story: Watch what my family sent"
import {
  groceryInitial,
  homeServicesInitial,
  medicationsInitial,
  ridePlanningInitial,
  type Deliveries,
  type Medicines,
  type Rides,
  type Services,
} from "@repo/concierge";
import { initialCareCircle as careCircleInitial, type CareCircle } from "@repo/shared";
import { Effect, type ManagedRuntime } from "effect";
import { act } from "react";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { Instances } from "../src/instances.vibe";
import { initial as musicInitial, type Music } from "../gen/app__music.ts";
import { initial as videosInitial, type Videos } from "../gen/app__videos.ts";
import type { TabletReminder } from "../src/care/reminders.ts";
import type { CareBoundary, VideoClipInfo } from "../src/carePlatform.vibe";
import type { EnclaveSyncClient } from "../src/enclaveClient.vibe";

export const builtInCalendar = Effect.flatMap(Instances, (instances) => instances.calendar(0));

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

export const testClipsMetaFixture: Readonly<Record<string, VideoClipInfo>> = {
  "clip-leo-recital": {
    title: "Leo’s piano recital",
    sender: "Susan",
    senderId: "primary",
    duration: "2 min",
  },
  "clip-garden-tour": {
    title: "Backyard roses",
    sender: "David",
    senderId: "david",
    duration: "1 min",
  },
};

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

export function testMusicFixture(): Music {
  return {
    ...musicInitial,
    radioList: "Reached",
  };
}

export function testVideosFixture(): Videos {
  return {
    ...videosInitial,
    configured: true,
    clips: ["clip-leo-recital", "clip-garden-tour"],
    shows: [
      { id: "show-welk", title: "Lawrence Welk Show", addedBy: "Susan" },
      { id: "show-nature", title: "Garden Birds in Spring", addedBy: "David" },
    ],
  };
}

export function testRidesFixture(): Rides {
  return {
    ...ridePlanningInitial,
    vendors: ["UberHealth"],
    fareCapCents: 5000,
    askEveryTime: false,
    mobility: "Standard",
    riderPhone: "MobilePhone",
  };
}

export function testDeliveriesFixture(): Deliveries {
  return {
    ...groceryInitial,
    storesSetUp: ["Groceries", "Meals"],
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

export function testServicesFixture(): Services {
  return {
    ...homeServicesInitial,
    setUp: true,
    serviceCapCents: 20000,
    askEveryTime: false,
    trustedPros: ["Mike's Plumbing"],
    proPhones: [{ proId: "Mike's Plumbing", phone: "+15135550111" }],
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
    music: testMusicFixture(),
    videos: testVideosFixture(),
    clipsMeta: testClipsMetaFixture,
    rides: testRidesFixture(),
    deliveries: testDeliveriesFixture(),
    medicines: testMedicinesFixture(),
    services: testServicesFixture(),
    reminders: testRemindersFixture,
    ...overrides,
  };
}
