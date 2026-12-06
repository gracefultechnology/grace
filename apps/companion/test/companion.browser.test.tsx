// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/index.md, "Story: Join Margaret's circle"; spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"; spec/companion/todayDigest.md, "Story: See at a glance whether Margaret is OK"; spec/companion/todayDigest.md, "Story: See first what needs me, and what is happening now"; spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/sharedCalendar.md, "Story: See how Margaret gets to an appointment"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"; spec/companion/servicesHub.md, "Story: See Margaret's services and my spending limits on My page"; spec/companion/vaultManager.md, "Story: Choose who sees each of Margaret's documents and whether Grace may use it"; spec/companion/vaultManager.md, "Story: Read what happened in the household"; spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"
import { Effect, Layer, Schema } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Schemas as CompanionSchemas } from "../gen/companion.effect.vibe";
import { Schemas as GrocerySchemas } from "../gen/concierge__groceryAndErrands.effect.vibe";
import { Schemas as NotificationSchemas } from "../gen/companion__notifications.effect.vibe";
import { App } from "../src/App.tsx";
import { testSender } from "../src/actors.auth.vibe";
import {
  BenefitsMachine,
  BillPayMachine,
  CallingMachine,
  CareCircleMachine,
  CompanionShell,
  createCompanionRuntime,
  DeliveriesMachine,
  NotificationsMachine,
  PairingMachine,
  RidesMachine,
  SharedCalendarMachine,
  TodayDigestMachine,
  VaultManagerMachine,
  type CompanionOptions,
} from "../src/companion.vibe";
import { primeCompanion } from "../src/useCompanion.ts";
import { NOT_CONNECTED } from "../src/companionTypes.ts";
import { EnclaveClient } from "../src/enclaveClient.vibe";
import { createCompanionCryptoBackend, createCompanionNativeBridge } from "../src/nativePlugins.ts";
import { connectedAs, permissiveNativeBridge } from "./nativeBridge.fixture.ts";
import "../src/main.css";

const acceptingEnclave = Layer.succeed(EnclaveClient, {
  appendAudit: () => Effect.void,
  fetchAuditChain: () =>
    Effect.succeed([
      {
        seq: 1,
        householdId: "household-1",
        category: "Vault",
        resultKind: "AllowAudit",
        actor: "AuditPrimaryCaregiver",
        actionCode: "doc_switches_changed",
        timestampIso: "2026-11-29T12:00:00Z",
        prevHashHex: "",
        entryHashHex: "",
      },
    ]),
  changeCarePlan: () => Effect.void,
  fetchCircle: () => Effect.succeed({ householdId: "household-1", carePlan: "Independent", members: [] }),
  syncCircleAction: () => Effect.void,
  lookupInvite: (code) =>
    Effect.succeed({
      code,
      invitedBy: "Susan",
      firstName: "Margaret",
      memberId: "primary",
      role: "PrimaryCaregiver",
      grants: Schema.decodeUnknownSync(CompanionSchemas.ValidGrants)({
        call: true,
        screen: true,
        help: true,
        calendar: true,
        alerts: true,
      }),
    }),
  syncPairing: () => Effect.void,
  fetchDigest: () => Effect.succeed({ seniorName: "Margaret", online: true, batteryPct: 88 }),
  syncCalendar: () => Effect.void,
  syncCalling: () => Effect.void,
  syncDocumentSwitches: () => Effect.void,
  fetchBenefits: () => Effect.succeed({ connected: true, activeCases: 1 }),
  syncBenefits: () => Effect.void,
  syncNotifications: () => Effect.void,
  syncMedia: (payload) => Effect.succeed({ id: payload.data.id, tabletReported: false }),
  syncRide: () => Effect.void,
  syncDelivery: () => Effect.void,
  syncHomeService: () => Effect.void,
  syncBillDecision: () => Effect.void,
});

async function mountCompanion(options: CompanionOptions = {}) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const runtime = createCompanionRuntime(options);
  const primed = await primeCompanion(runtime);
  const root = createRoot(container);
  await act(() => {
    root.render(<App companion={primed} />);
    return Promise.resolve();
  });
  onTestFinished(async () => {
    await act(() => {
      root.unmount();
      return Promise.resolve();
    });
    container.remove();
    await runtime.dispose();
  });
  return runtime;
}

// spec/companion/index.md, "Every screen names her as this caregiver calls her, or by her first name, and never by a fixed word"
it("A fresh launch invents nothing", async () => {
  const runtime = await mountCompanion();

  const shown: string[] = [];
  for (const tab of [/^Home/, /^Calendar/, /^People/]) {
    await page.getByRole("button", { name: tab }).click();
    await expect.element(page.getByText(NOT_CONNECTED).first()).toBeVisible();
    shown.push(document.body.textContent ?? "");
  }
  expect(shown.join(" ")).not.toMatch(/Margaret|Care recipient|Mum|\$\d|Cardiology|Lisinopril|Utility|Online|Riverside|\d+%/);

  await expect.element(page.getByRole("button", { name: "Unlock with Face ID" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Join a circle" })).toBeVisible();
  const vault = await runtime.runPromise(Effect.flatMap(VaultManagerMachine, (m) => m.get()));
  expect(vault).toMatchObject({ attestation: "AttestationPending", biometricUnlocked: false, vaultSessionActive: false });
});

// spec/companion/vaultManager.md, "Face ID on a verified phone opens the switches, and a failed attestation closes them at once"
it("A browser build refuses Face ID", async () => {
  await mountCompanion({ session: connectedAs("PrimaryCaregiver") });
  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "Unlock with Face ID" }).click();
  await expect.element(page.getByText("This isn't available on this device.")).toBeVisible();
});

// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"
it("Exercises all 3 companion tabs end to end", async () => {
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: acceptingEnclave,
  });

  await expect
    .poll(() =>
      Array.from(document.querySelectorAll<HTMLButtonElement>("nav[aria-label='Companion navigation'] button[data-route]")).map(
        (btn) => btn.dataset.route,
      ),
    )
    .toEqual(["home", "calendar", "people"]);

  await expect.element(page.getByText("No report from her tablet yet")).toBeVisible();
  expect(document.body.textContent).not.toMatch(/\d%|Offline|Battery/);
  await runtime.runPromise(
    Effect.flatMap(TodayDigestMachine, (m) =>
      Effect.all([
        m.send({ type: "renameSeniorProfile", nextName: "Margaret" }, testSender("SeniorOwner")),
        m.send(
          { type: "updateTabletHealth", batteryPct: 15, lastSeenMin: 545, graceTalkMin: 540, onCall: false, stuckTask: "StuckSignIn" },
          testSender("TabletHost"),
        ),
      ]),
    ),
  );
  await expect.element(page.getByRole("heading", { name: "Margaret" })).toBeVisible();
  await expect.element(page.getByText("Stuck on a sign-in page")).toBeVisible();
  await expect.element(page.getByText(/Battery low/)).toBeVisible();
  await expect.element(page.getByText("Nothing needs you")).not.toBeInTheDocument();
  await runtime.runPromise(Effect.flatMap(TodayDigestMachine, (m) => m.send({ type: "tabletWentOffline" }, testSender("CloudRelay"))));
  await expect.element(page.getByText(/Offline since 9:05 AM · nothing after that is known/)).toBeVisible();
  expect(document.body.textContent).not.toMatch(/Battery low/);

  await page.getByRole("button", { name: /^Calendar/ }).click();
  await page.getByRole("button", { name: "Add Event" }).click();
  await expect.element(page.getByRole("checkbox", { name: "Grace tells Margaret" })).toBeVisible();
  await userEvent.type(page.getByLabelText("Event title"), "Dr. Patel Checkup");
  await page.getByRole("button", { name: "Save Shared Event" }).click();
  await expect.element(page.getByText("Dr. Patel Checkup")).toBeVisible();
  await expect.element(page.getByText(/Added by/)).toBeVisible();
  await expect.element(page.getByText("Grace will tell Margaret")).toBeVisible();
  await runtime.runPromise(Effect.flatMap(SharedCalendarMachine, (m) => m.send({ type: "sheSawIt", atMin: 610 }, testSender("SeniorOwner"))));
  await expect.element(page.getByText("Margaret saw it · 10:10 AM")).toBeVisible();
  await page.getByRole("button", { name: "Delete Event" }).click();
  await expect.element(page.getByText("Removed: Dr. Patel Checkup")).toBeVisible();
  await page.getByRole("button", { name: /History/ }).click();
  await expect.element(page.getByText(/added the event/)).toBeVisible();

  await runtime.runPromise(
    Effect.flatMap(VaultManagerMachine, (m) =>
      Effect.all([
        m.send({ type: "documentListed", docId: "insurance-card", status: "ExtractedUnverified" }, testSender("EnclaveRelay")),
        m.send({ type: "documentChecked", docId: "insurance-card" }, testSender("EnclaveRelay")),
        m.send({ type: "documentListed", docId: "secret-note", status: "QuarantinedSecret" }, testSender("EnclaveRelay")),
      ]),
    ),
  );
  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "View Activity Log" }).click();
  await expect.element(page.getByText("Document sharing changed")).toBeVisible();
  await page.getByRole("button", { name: "Unlock with Face ID" }).click();
  await expect.element(page.getByText("Unlocked")).toBeVisible();
  await expect.element(page.getByText("Verified")).toBeVisible();
  await expect.element(page.getByText("Quarantined")).toBeVisible();
  await expect.element(page.getByText(/password/i)).not.toBeInTheDocument();
  const graceCanUse = page.getByRole("checkbox", { name: "Grace can use it to help Margaret" }).first();
  await graceCanUse.click();
  await expect.element(graceCanUse).toBeChecked();
  const vault = await runtime.runPromise(Effect.flatMap(VaultManagerMachine, (m) => m.get()));
  expect(vault.docs[0]).toEqual({ docId: "insurance-card", familyCanSee: true, graceCanUse: true, status: "VerifiedDoc" });

  await page.getByRole("button", { name: "You — My page" }).click();
  await page.getByRole("button", { name: "Connect Google Calendar" }).click();
  await userEvent.type(page.getByLabelText("Calendar item ID"), "ext-caregiver-personal");
  await page.getByRole("button", { name: "Sync item" }).click();
  await expect.element(page.getByText("Private Only").first()).toBeVisible();

  await page.getByRole("button", { name: /Margaret's page/ }).click();
  await expect.element(page.getByText("Document sharing changed")).toBeVisible();
});

it(`Reasoned deletes and a missing native vault (spec/companion/sharedCalendar.md, "Story: Let Margaret take anything off, and give a reason when deleting someone else's entry")`, async () => {
  const runtime = await mountCompanion({
    session: connectedAs("PrimaryCaregiver"),
    bridge: permissiveNativeBridge(),
    enclaveLayer: acceptingEnclave,
  });

  await runtime.runPromise(
    Effect.flatMap(SharedCalendarMachine, (m) =>
      m.send(
        { type: "createSharedEvent", kind: "Appointment", title: "Eye Exam", place: "Main St Clinic", way: "NotChosen", graceTells: true },
        testSender("CaregiverEditor"),
      ),
    ),
  );
  await page.getByRole("button", { name: /^Calendar/ }).click();
  await expect.element(page.getByText("Eye Exam")).toBeVisible();
  await page.getByRole("button", { name: "Delete Event" }).click();
  const confirmDelete = page.getByRole("button", { name: "Confirm Delete" });
  await expect.element(confirmDelete).toBeDisabled();
  await userEvent.type(page.getByLabelText("Reason for removal"), "Clinic moved visit to Friday");
  await expect.element(confirmDelete).toBeEnabled();
  await confirmDelete.click();
  await expect.element(page.getByText("Reason: Clinic moved visit to Friday")).toBeVisible();
  const calState = await runtime.runPromise(Effect.flatMap(SharedCalendarMachine, (m) => m.get()));
  expect(calState.phase).toBe("DeletedEvent");
  expect(calState.deleteReason).toBe("Clinic moved visit to Friday");

  const missingNativeBackend = createCompanionCryptoBackend(createCompanionNativeBridge(true));
  await expect(missingNativeBackend.kdf("secret", new Uint8Array(16))).rejects.toThrow(
    /Native plugin GraceVault is unavailable/,
  );
});

// spec/companion/index.md, "Story: Join Margaret's circle"
it("Unpaired phone joins reactively and removes cleanly", async () => {
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    enclaveLayer: acceptingEnclave,
  });

  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "Join a circle" }).click();
  await userEvent.type(page.getByLabelText("Invite code"), "JOIN42");
  await page.getByRole("button", { name: "Open invite" }).click();
  await expect.element(page.getByText("Susan invited you to Margaret's circle")).toBeVisible();
  await expect.element(page.getByText("Can see Margaret's screen")).toBeVisible();
  await page.getByRole("button", { name: "Join" }).click();
  await page.getByRole("button", { name: "Choose photo" }).click();
  await page.getByRole("button", { name: "Save photo" }).click();
  await expect.element(page.getByRole("heading", { name: "Waiting for Margaret" })).toBeVisible();
  await runtime.runPromise(
    Effect.flatMap(PairingMachine, (m) => m.send({ type: "seniorAnswerJoin", yes: false }, testSender("SeniorTablet"))),
  );
  await expect.element(page.getByText("Margaret said not now")).toBeVisible();
  await page.getByRole("button", { name: "Ask again" }).click();
  await runtime.runPromise(
    Effect.flatMap(PairingMachine, (m) => m.send({ type: "seniorAnswerJoin", yes: true }, testSender("SeniorTablet"))),
  );
  await page.getByRole("button", { name: "Mom", exact: true }).click();
  await page.getByRole("button", { name: "Turn on notifications" }).click();
  const pairingState = await runtime.runPromise(Effect.flatMap(PairingMachine, (m) => m.get()));
  expect(pairingState.stage).toBe("Paired");
  expect(pairingState.notificationsOn).toBe(true);

  await expect.element(page.getByRole("button", { name: "You — My page" })).toBeVisible();
  await page.getByRole("button", { name: "You — My page" }).click();
  await page.getByRole("button", { name: "Remove this phone" }).click();
  await expect.element(page.getByText(NOT_CONNECTED).first()).toBeVisible();
});

// spec/companion/todayDigest.md, "Story: See first what needs me, and what is happening now"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"
it("Home handles hazards, co-sign, bills, benefits, and missed reminders", async () => {
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: acceptingEnclave,
  });

  await runtime.runPromise(
    Effect.all([
      Effect.flatMap(TodayDigestMachine, (m) =>
        Effect.all([
          m.send({ type: "changeCarePlanMode", nextMode: "Collaborative" }, testSender("SeniorOwner")),
          m.send({ type: "renameSeniorProfile", nextName: "Margaret" }, testSender("SeniorOwner")),
          m.send({ type: "updateTabletHealth", batteryPct: 80, lastSeenMin: 580, graceTalkMin: 575, onCall: false, stuckTask: "NoStuckTask" }, testSender("TabletHost")),
          m.send({ type: "recordToday", kind: "ReminderItem", level: "DetailedTimeline", minuteOfDay: 480 }, testSender("TabletHost")),
          m.send({ type: "recordOutcome", seq: 1, went: "Missed", caregiverMarked: false }, testSender("TabletHost")),
          m.send({ type: "raiseMissedReminder", seq: 1, atMin: 540 }, testSender("CloudRelay")),
          m.send({ type: "raiseNeed", kind: "HazardNeed", refId: "haz-1", atMin: 581 }, testSender("CloudRelay")),
          m.send({ type: "raiseNeed", kind: "CoSignNeed", refId: "order-1", atMin: 582 }, testSender("CloudRelay")),
        ]),
      ),
      Effect.flatMap(CareCircleMachine, (m) => m.send({ type: "reportHomeHazard", kind: "GasSmell" }, testSender("SeniorOwner"))),
      Effect.flatMap(DeliveriesMachine, (m) =>
        Effect.all([
          m.send({ type: "setUpStore", kind: "Groceries" }, testSender("PrimaryCaregiver")),
          m.send(
            {
              type: "buildReviewableCart",
              id: "order-1",
              kind: "Groceries",
              channel: "KrogerCart",
              itemCount: 6,
              totalCents: 14500,
              totalKnown: true,
              restricted: false,
              deliveryNote: "Porch",
              clinicalNote: Schema.decodeUnknownSync(GrocerySchemas.SecretClinicalNote)("low-sodium"),
            },
            testSender("GroceryAgent"),
          ),
          m.send({ type: "requestCoSign", id: "order-1" }, testSender("SeniorOwner")),
        ]),
      ),
      Effect.flatMap(BillPayMachine, (m) =>
        m.send(
          {
            type: "evaluateBill",
            payeeRef: "city-water",
            amountCents: 9500,
            rollingAvgCents: 5000,
            payeeVerified: false,
            portalSupported: true,
            preferDigitalCheck: false,
            fundingTokenRef: "tok-1",
          },
          testSender("BillSystem"),
        ),
      ),
      Effect.flatMap(BenefitsMachine, (m) =>
        Effect.all([
          m.send({ type: "setFact", key: "HouseholdSize", value: { tag: "Count", n: 1 } }, testSender("PrimaryInCompanion")),
          m.send({ type: "setFact", key: "MedicareA", value: { tag: "YesNo", yes: true } }, testSender("PrimaryInCompanion")),
          m.send({ type: "setFact", key: "MonthlyIncome", value: { tag: "Amount", lo: 120000, hi: 120000 } }, testSender("PrimaryInCompanion")),
          m.send({ type: "prepareCase", caseId: "case-eh", programId: "extraHelp" }, testSender("PrimaryInCompanion")),
        ]),
      ),
    ]),
  );

  await expect.element(page.getByText("Margaret reported a gas smell")).toBeVisible();
  await page.getByRole("button", { name: "It’s dealt with" }).click();
  await expect.element(page.getByText("Margaret reported a gas smell")).not.toBeInTheDocument();

  await page.getByRole("button", { name: "Open reminder" }).click();
  await page.getByRole("button", { name: "Mark done" }).click();
  await expect.element(page.getByText("Done · you marked it")).toBeVisible();

  await page.getByRole("button", { name: "Approve or decline" }).click();
  await expect.element(page.getByRole("dialog").getByText("Needs your OK")).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect.element(page.getByText("Waiting for Margaret to check out")).toBeVisible();
  await page.getByRole("button", { name: "Close request sheet" }).click();
  const deliveries = await runtime.runPromise(Effect.flatMap(DeliveriesMachine, (m) => m.get()));
  expect(deliveries.orders[0]?.coSignedBy).toBe("CaregiverInCompanion");

  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "Review application" }).click();
  await expect.element(page.getByRole("dialog").getByText("Help paying for medicines")).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).click();
  const benefitsState = await runtime.runPromise(Effect.flatMap(BenefitsMachine, (m) => m.get()));
  expect(benefitsState.cases[0]?.phase).toBe("AtAgency");
});

async function mountAsMargaret() {
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: acceptingEnclave,
  });
  await runtime.runPromise(
    Effect.flatMap(TodayDigestMachine, (m) => m.send({ type: "renameSeniorProfile", nextName: "Margaret" }, testSender("SeniorOwner"))),
  );
  return runtime;
}

// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"
it("Video call and screen help flow", async () => {
  const runtime = await mountAsMargaret();
  await page.getByRole("button", { name: "Video call Margaret" }).click();
  await runtime.runPromise(
    Effect.flatMap(CallingMachine, (m) =>
      Effect.all([
        m.send({ type: "answerCall" }, testSender("Tablet")),
        m.send({ type: "sfuJoined", who: "senior" }, testSender("CallServer")),
        m.send({ type: "sfuJoined", who: "susan" }, testSender("CallServer")),
        m.send({ type: "startSharing", viewerIds: ["susan"] }, testSender("Tablet")),
      ]),
    ),
  );

  await page.getByRole("radio", { name: "Screen" }).click();
  await page.getByRole("button", { name: "Take control" }).click();
  await expect.element(page.getByRole("button", { name: "Give back control" })).toBeVisible();
  await page.getByRole("button", { name: "Give back control" }).click();
  await expect.element(page.getByRole("button", { name: "Take control" })).toBeVisible();

  await page.getByRole("button", { name: /^Calendar/ }).click();
  await expect.element(page.getByRole("button", { name: /Live Call with Margaret/ })).toBeVisible();
  await page.getByRole("button", { name: /Live Call with Margaret/ }).click();

  await page.getByRole("button", { name: "Stop sharing" }).click();
  const call = await runtime.runPromise(Effect.flatMap(CallingMachine, (m) => m.get()));
  expect(call.sharePhase).toBe("NotSharing");
  expect(call.phase).toBe("Live");
});

// spec/companion/servicesHub.md, "Story: See Margaret's services and my spending limits on My page"; spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"; spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"
it("People My page manages Circle, Services, Notifications and Media", async () => {
  const runtime = await mountAsMargaret();
  await page.getByRole("button", { name: "Send to Margaret" }).click();
  await userEvent.type(page.getByLabelText("Photo or clip caption"), "Garden roses");
  await page.getByRole("button", { name: "Send to Margaret" }).last().click();
  await expect.element(page.getByText("Sending…")).toBeVisible();
  await page.getByRole("radio", { name: "Radio" }).click();
  await userEvent.type(page.getByLabelText("Station name"), "Jazz FM");
  await userEvent.type(page.getByLabelText("Stream link"), "https://radio.example/jazz");
  await page.getByRole("button", { name: "Add station" }).click();
  await expect.element(page.getByText("Jazz FM")).toBeVisible();
  await page.getByRole("radio", { name: "Shows" }).click();
  await userEvent.type(page.getByLabelText("Show title"), "Gardening Hour");
  await userEvent.type(page.getByLabelText("YouTube link"), "https://youtu.be/garden1");
  await page.getByRole("button", { name: "Send to Margaret" }).last().click();
  await page.getByRole("button", { name: "Close send sheet" }).click();

  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "Invite someone" }).click();
  await userEvent.type(page.getByLabelText("Name"), "David");
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect.element(page.getByText("David")).toBeVisible();

  await runtime.runPromise(
    Effect.flatMap(NotificationsMachine, (m) =>
      m.send(
        {
          type: "sendAlertPush",
          eventId: "ev-home-1",
          source: "HomeHazard",
          atMin: 581,
          alertNumber: 1,
          phiSnippet: Schema.decodeUnknownSync(NotificationSchemas.SecretPhiSnippet)("Lisinopril"),
        },
        testSender("EnclaveNotifier"),
      ),
    ),
  );

  await page.getByRole("button", { name: "You — My page" }).click();
  await expect.element(page.getByText("Grace: something at home needs you")).toBeVisible();
  expect(document.body.textContent).not.toMatch(/Lisinopril/);
  await page.getByRole("button", { name: "Connect ride service" }).click();
  await page.getByRole("button", { name: "Save spending limits" }).click();
  await page.getByRole("switch", { name: "Quiet hours" }).click();

  const rides = await runtime.runPromise(Effect.flatMap(RidesMachine, (m) => m.get()));
  const notifications = await runtime.runPromise(Effect.flatMap(NotificationsMachine, (m) => m.get()));
  expect(rides.vendors).toContain("UberHealth");
  expect(notifications.quietHoursActive).toBe(true);

  await page.getByRole("button", { name: /^Calendar/ }).click();
  await page.getByRole("button", { name: "Add Event" }).click();
  await userEvent.type(page.getByLabelText("Event title"), "Dr. Patel");
  await page.getByRole("button", { name: "Save Shared Event" }).click();
  await page.getByRole("button", { name: "Book a ride" }).click();
  await expect.element(page.getByText("Booking…")).toBeVisible();
  await page.getByRole("button", { name: "Cancel ride" }).click();
  await runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.setGettingThere("FamilyDrives", "Dr. Patel")));
  await expect.element(page.getByText("Someone's driving")).toBeVisible();
});

it(`CaregiverEditor sees document switches as plain text rather than checkboxes (spec/companion/vaultManager.md, "Story: Choose who sees each of Margaret's documents and whether Grace may use it")`, async () => {
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("CaregiverEditor"),
    enclaveLayer: acceptingEnclave,
  });
  await runtime.runPromise(
    Effect.all([
      Effect.flatMap(TodayDigestMachine, (m) => m.send({ type: "renameSeniorProfile", nextName: "Margaret" }, testSender("SeniorOwner"))),
      Effect.flatMap(VaultManagerMachine, (m) =>
        Effect.all([
          m.send({ type: "documentListed", docId: "medicare-card", status: "ExtractedUnverified" }, testSender("EnclaveRelay")),
          m.send({ type: "documentChecked", docId: "medicare-card" }, testSender("EnclaveRelay")),
        ]),
      ),
    ]),
  );

  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "Unlock with Face ID" }).click();
  await expect.element(page.getByText("Family can see it: Yes")).toBeVisible();
  await expect.element(page.getByText("Grace can use it to help Margaret: No")).toBeVisible();
  await expect.element(page.getByRole("checkbox", { name: "Family can see it" })).not.toBeInTheDocument();
});
