// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/index.md, "Story: Join Margaret's circle"; spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"; spec/companion/todayDigest.md, "Story: See at a glance whether Margaret is OK"; spec/companion/todayDigest.md, "Story: See first what needs me, and what is happening now"; spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/sharedCalendar.md, "Story: See how Margaret gets to an appointment"; spec/companion/sharedCalendar.md, "Story: Let Margaret take anything off, and give a reason when deleting someone else's entry"; spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"; spec/companion/servicesHub.md, "Story: See Margaret's services and my spending limits on My page"; spec/companion/vaultManager.md, "Story: Choose who sees each of Margaret's documents and whether Grace may use it"; spec/companion/vaultManager.md, "Story: Read what happened in the household"; spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"; spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"
import { Effect, Layer, Schema } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Schemas as CompanionSchemas } from "../gen/companion.effect.vibe";
import { Schemas as GrocerySchemas } from "../gen/concierge__groceryAndErrands.effect.vibe";
import { Schemas as CallingSchemas } from "../gen/shared__calling.effect.vibe";
import { App } from "../src/App.tsx";
import { sentBy } from "../src/actors.auth.vibe";
import {
  CallMediaStore,
  CallingMachine,
  CareCircleMachine,
  CompanionShell,
  createCompanionRuntime,
  DeliveriesMachine,
  NotificationPrefsStore,
  NotificationsMachine,
  PairingMachine,
  RidesMachine,
  SharedCalendarMachine,
  TodayDigestMachine,
  VaultManagerMachine,
  type CompanionOptions,
} from "../src/companion.vibe";
import { NOT_CONNECTED } from "../src/companionTypes.ts";
import { EnclaveClient, type EnclaveAuditChainRecord } from "../src/enclaveClient.vibe";
import { createCompanionCryptoBackend, createCompanionNativeBridge } from "../src/nativePlugins.ts";
import { primeCompanion } from "../src/useCompanion.ts";
import { connectedAs, permissiveNativeBridge } from "./nativeBridge.fixture.ts";
import "../src/main.css";

const EIGHT_AUDIT_RECORDS: readonly EnclaveAuditChainRecord[] = Array.from({ length: 8 }, (_, idx) => ({
  seq: idx + 1,
  householdId: "household-1",
  category: idx % 2 === 0 ? "Vault" : "VoiceCall",
  resultKind: "AllowAudit",
  actor: "AuditPrimaryCaregiver",
  actionCode: idx === 0 ? "doc_switches_changed" : `circle.event_${idx + 1}`,
  timestampIso: `2026-11-29T1${idx}:00:00Z`,
  prevHashHex: idx === 0 ? "0000000000000000" : `hash${idx}`,
  entryHashHex: `hash${idx + 1}`,
}));

const acceptingEnclave = Layer.succeed(EnclaveClient, {
  appendAudit: () => Effect.void,
  fetchAuditChain: () => Effect.succeed(EIGHT_AUDIT_RECORDS),
  fetchAuditChainDetails: () =>
    Effect.succeed({
      records: EIGHT_AUDIT_RECORDS,
      verified: true,
      retentionMinDays: 2190,
      headHashHex: "hash8",
    }),
  changeCarePlan: () => Effect.void,
  fetchCircle: () => Effect.succeed({ householdId: "household-1", carePlan: "Independent", members: [] }),
  syncCircleAction: () => Effect.void,
  lookupInvite: (code) =>
    Effect.succeed({
      code,
      inviteToken: `tok-${code}`,
      inviteId: `inv-${code}`,
      householdId: "household-1",
      invitedBy: "Susan",
      firstName: "Margaret",
      grants: Schema.decodeUnknownSync(CompanionSchemas.ValidGrants)({
        call: true,
        screen: true,
        help: true,
        calendar: true,
        alerts: true,
      }),
    }),
  syncPairing: () => Effect.void,
  fetchDigest: () =>
    Effect.succeed({
      householdId: "household-1",
      revision: 1,
      seniorName: "",
      online: true,
      batteryPct: 88,
      data: {},
    }),
  fetchCalendar: () => Effect.succeed({ householdId: "household-1", revision: 1, data: {} }),
  syncCalendar: () => Effect.void,
  fetchCalling: () => Effect.succeed({ householdId: "household-1", state: undefined }),
  syncCalling: () =>
    Effect.succeed({
      householdId: "household-1",
      state: undefined,
      livekit: { url: "wss://livekit.grace.example", roomName: "room-margaret", token: "lk-test-tok" },
    }),
  fetchDocuments: () => Effect.succeed([]),
  syncDocumentSwitches: () => Effect.void,
  fetchBenefits: () =>
    Effect.succeed({
      connected: true,
      activeCases: 1,
      eligibleCount: 2,
      nextQuestion: "Does Margaret pay heating bills?",
      programs: [{ id: "liheap", name: "LIHEAP Heating Help", status: "Preparing" }],
    }),
  syncNotifications: () => Effect.void,
  registerPushToken: () => Effect.void,
  syncMedia: (payload) => Effect.succeed({ id: payload.id, tabletReported: false }),
  syncRide: () => Effect.void,
  syncDelivery: () => Effect.void,
  syncHomeService: () => Effect.void,
  syncBillDecision: () => Effect.void,
  syncMedications: () => Effect.void,
  fetchEnclaveHealth: () =>
    Effect.succeed({ status: "ok", zoneMode: "two-zone-hipaa", rlsEnforced: true }),
  fetchB2bQuestionnaire: () =>
    Effect.succeed({
      product: "Grace Caregiver Platform",
      nonSamd: true,
      zoneMode: "two-zone-hipaa",
      wormRetentionDays: 2190,
      items: [{ id: "Q-1", question: "Does Grace diagnose conditions?", answer: "No. Strict Non-SaMD guardrails enforced." }],
    }),
  fetchConciergeVoice: () => Effect.succeed({ phase: "Idle" }),
  syncConciergeVoice: () => Effect.succeed({ ok: true }),
  simulateCarrierInbound: () => Effect.succeed({ ok: true, rejected: true, coldInboundRejected: 1 }),
  fetchHumanDesk: () => Effect.succeed({ householdId: "household-1", state: { fido2Verified: true, vdiVerified: true, jitGranted: true } }),
  syncHumanDesk: () => Effect.succeed({ ok: true }),
  shredHousehold: () => Effect.succeed({ hdekStatus: "HdekDestroyed", wormAuditPreserved: true }),
});

async function mountCompanion(options: CompanionOptions = {}, initialPath = "/") {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const runtime = createCompanionRuntime(options);
  const primed = await primeCompanion(runtime);
  const root = createRoot(container);
  await act(() => {
    root.render(<App companion={primed} initialPath={initialPath} />);
    return Promise.resolve();
  });
  onTestFinished(async () => {
    await act(() => {
      root.unmount();
      return Promise.resolve();
    });
    container.remove();
    await runtime.dispose();
    if (typeof window !== "undefined" && typeof window.history?.replaceState === "function") {
      window.history.replaceState(null, "", "/");
    }
  });
  return runtime;
}

// spec/companion/index.md, "Every screen names her as this caregiver calls her, or by her first name, and never by a fixed word"
it("A fresh launch invents nothing and hides Her things while unpaired", async () => {
  await mountCompanion();

  const shown: string[] = [];
  for (const tab of [/^Home/, /^Calendar/, /^People/]) {
    await page.getByRole("button", { name: tab }).click();
    await expect.element(page.getByText(NOT_CONNECTED).first()).toBeVisible();
    shown.push(document.body.textContent ?? "");
  }
  expect(shown.join(" ")).not.toMatch(/Margaret|Care recipient|Mum|\$\d|Cardiology|Lisinopril|Utility|Online|Riverside|\d+%/);
  await expect.element(page.getByRole("button", { name: "Unlock with Face ID" })).not.toBeInTheDocument();
  await expect.element(page.getByText("Her things")).not.toBeInTheDocument();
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
        m.send({ type: "renameSeniorProfile", nextName: "Margaret" }, sentBy("SeniorOwner")),
        m.send(
          { type: "updateTabletHealth", batteryPct: 15, lastSeenMin: 545, graceTalkMin: 540, onCall: false, stuckTask: "StuckSignIn" },
          sentBy("TabletHost"),
        ),
      ]),
    ),
  );
  await expect.element(page.getByRole("heading", { level: 1, name: "Margaret" })).toBeVisible();
  await expect.element(page.getByText("Stuck on a sign-in page")).toBeVisible();
  await expect.element(page.getByText(/Battery low/)).toBeVisible();
  await expect.element(page.getByText("Nothing needs you")).not.toBeInTheDocument();
  await runtime.runPromise(Effect.flatMap(TodayDigestMachine, (m) => m.send({ type: "tabletWentOffline" }, sentBy("CloudRelay"))));
  await expect.element(page.getByText(/Offline since 9:05 AM · nothing after that is known/)).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Video call Margaret" })).toBeDisabled();
  await expect.element(page.getByRole("link", { name: "Call her phone" })).toBeVisible();
  expect(document.body.textContent).not.toMatch(/Battery low/);

  await page.getByRole("button", { name: /^Calendar/ }).click();
  await expect.element(page.getByRole("heading", { level: 1, name: "Shared Schedule" })).toBeVisible();
  await page.getByRole("button", { name: "Add Event" }).click();
  await expect.element(page.getByRole("checkbox", { name: "Grace tells Margaret" })).toBeVisible();
  await userEvent.type(page.getByLabelText("Event title"), "Dr. Patel Checkup");
  await page.getByRole("button", { name: "Save Shared Event" }).click();
  await expect.element(page.getByText("Dr. Patel Checkup")).toBeVisible();
  await expect.element(page.getByText("Grace will tell Margaret")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Add Event" })).toBeVisible();
  await runtime.runPromise(Effect.flatMap(SharedCalendarMachine, (m) => m.send({ type: "sheSawIt", atMin: 610 }, sentBy("SeniorOwner"))));
  await expect.element(page.getByText("Margaret saw it · 10:10 AM")).toBeVisible();
  await page.getByRole("button", { name: "Delete Event" }).click();
  await expect.element(page.getByText("Removed: Dr. Patel Checkup")).toBeVisible();

  await runtime.runPromise(
    Effect.flatMap(VaultManagerMachine, (m) =>
      Effect.all([
        m.send({ type: "documentListed", docId: "insurance-card", status: "ExtractedUnverified" }, sentBy("EnclaveRelay")),
        m.send({ type: "documentListed", docId: "secret-note", status: "QuarantinedSecret" }, sentBy("EnclaveRelay")),
        m.send({ type: "documentChecked", docId: "insurance-card" }, sentBy("EnclaveRelay")),
      ]),
    ),
  );
  await page.getByRole("button", { name: /^People/ }).click();
  await expect.element(page.getByRole("heading", { level: 1, name: "People" })).toBeVisible();
  await expect.element(page.getByText(/She sets this/).first()).toBeVisible();
  await expect.element(page.getByText("LIHEAP Heating Help")).toBeVisible();
  await page.getByRole("button", { name: "View Activity Log" }).click();
  await expect.element(page.getByText("Document sharing changed")).toBeVisible();
  await expect.element(page.getByText("circle · event 8")).toBeVisible();
  await page.getByRole("button", { name: "Unlock with Face ID" }).click();
  await expect.element(page.getByText("Unlocked")).toBeVisible();
  await expect.element(page.getByText("Insurance Card")).toBeVisible();
  await expect.element(page.getByText("Quarantined · holds secret")).toBeVisible();
  await expect.element(page.getByText(/password/i)).not.toBeInTheDocument();
  const graceCanUse = page.getByRole("checkbox", { name: "Grace can use it to help Margaret" }).first();
  await graceCanUse.click();
  await expect.element(graceCanUse).toBeChecked();

  await page.getByRole("radio", { name: "My page" }).click();
  await runtime.runPromise(
    Effect.flatMap(SharedCalendarMachine, (m) =>
      Effect.all([
        m.send({ type: "connectExternalSync", provider: "GoogleCal", direction: "BothWays" }, sentBy("PrimaryCaregiver")),
        m.send({ type: "syncExternalItem", extId: "ext-caregiver-personal", visibility: "CaregiverPersonal" }, sentBy("PrimaryCaregiver")),
      ]),
    ),
  );
  await expect.element(page.getByText("Private Only").first()).toBeVisible();
});

// spec/companion/sharedCalendar.md, "Story: Let Margaret take anything off, and give a reason when deleting someone else's entry"
it("Reasoned deletes use preset radios and missing native vault refuses", async () => {
  const runtime = await mountCompanion({
    session: connectedAs("PrimaryCaregiver"),
    bridge: permissiveNativeBridge(),
    enclaveLayer: acceptingEnclave,
  });

  await runtime.runPromise(
    Effect.flatMap(SharedCalendarMachine, (m) =>
      m.send(
        { type: "createSharedEvent", kind: "Appointment", title: "Eye Exam", place: "Main St Clinic", way: "CarService", graceTells: true },
        sentBy("CaregiverEditor"),
      ),
    ),
  );
  await page.getByRole("button", { name: /^Calendar/ }).click();
  await expect.element(page.getByText("Eye Exam")).toBeVisible();
  await page.getByRole("button", { name: "Delete Event" }).click();
  const confirmDelete = page.getByRole("button", { name: "Confirm Delete" });
  await expect.element(confirmDelete).toBeDisabled();
  await page.getByRole("radio", { name: "Rescheduled with clinic" }).click();
  await expect.element(confirmDelete).toBeEnabled();
  await confirmDelete.click();
  await expect.element(page.getByText("Reason: Rescheduled with clinic")).toBeVisible();
  const calState = await runtime.runPromise(Effect.flatMap(SharedCalendarMachine, (m) => m.get()));
  expect(calState.phase).toBe("DeletedEvent");
  expect(calState.deleteReason).toBe("Rescheduled with clinic");

  const missingNativeBackend = createCompanionCryptoBackend(createCompanionNativeBridge(true));
  await expect(missingNativeBackend.kdf("secret", new Uint8Array(16))).rejects.toThrow(
    /Native plugin GraceVault is unavailable/,
  );
});

// spec/companion/index.md, "Story: Join Margaret's circle"
it("Pairing from NotConnected transitions live and persists session", async () => {
  localStorage.clear();
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    enclaveLayer: acceptingEnclave,
  });

  await expect.element(page.getByText(NOT_CONNECTED)).toBeVisible();
  await page.getByRole("button", { name: "Join a circle" }).click();
  await userEvent.type(page.getByLabelText("Invite code"), "JOIN42");
  await page.getByRole("button", { name: "Open invite" }).click();
  await expect.element(page.getByText("Susan invited you to Margaret's circle")).toBeVisible();
  await expect.element(page.getByText("Can see Margaret's screen")).toBeVisible();
  await page.getByRole("button", { name: "Join" }).click();
  await page.getByRole("button", { name: "Later" }).click();
  await runtime.runPromise(
    Effect.flatMap(PairingMachine, (m) => m.send({ type: "seniorAnswerJoin", yes: true }, sentBy("SeniorTablet"))),
  );
  await page.getByRole("button", { name: "Mom", exact: true }).click();
  await page.getByRole("button", { name: "Turn on notifications" }).click();

  await expect.element(page.getByRole("heading", { level: 1, name: "Mom" })).toBeVisible();
  const pairingState = await runtime.runPromise(Effect.flatMap(PairingMachine, (m) => m.get()));
  expect(pairingState.stage).toBe("Paired");
  expect(pairingState.notificationsOn).toBe(true);
  expect(localStorage.getItem("grace.companion.session.v1")).toContain("PrimaryCaregiver");
  localStorage.clear();
});

// spec/companion/todayDigest.md, "Story: See first what needs me, and what is happening now"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"
it("CoSignSheet stays open across Waiting and supports AnApplication", async () => {
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: acceptingEnclave,
  });

  await runtime.runPromise(
    Effect.all([
      Effect.flatMap(TodayDigestMachine, (m) =>
        Effect.all([
          m.send({ type: "renameSeniorProfile", nextName: "Margaret" }, sentBy("SeniorOwner")),
          m.send({ type: "updateTabletHealth", batteryPct: 80, lastSeenMin: 580, graceTalkMin: 575, onCall: false, stuckTask: "NoStuckTask" }, sentBy("TabletHost")),
          m.send({ type: "raiseNeed", kind: "HazardNeed", refId: "haz-1", atMin: 581 }, sentBy("CloudRelay")),
          m.send({ type: "raiseNeed", kind: "CoSignNeed", refId: "order-1", atMin: 582 }, sentBy("CloudRelay")),
        ]),
      ),
      Effect.flatMap(CareCircleMachine, (m) => m.send({ type: "reportHomeHazard", kind: "GasSmell" }, sentBy("SeniorOwner"))),
      Effect.flatMap(DeliveriesMachine, (m) =>
        Effect.all([
          m.send({ type: "setUpStore", kind: "Groceries" }, sentBy("PrimaryCaregiver")),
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
            sentBy("GroceryAgent"),
          ),
          m.send({ type: "requestCoSign", id: "order-1" }, sentBy("SeniorOwner")),
        ]),
      ),
      Effect.flatMap(CompanionShell, (shell) =>
        shell.stageApplicationForCoSign({
          caseId: "app-1",
          programId: "liheap",
          programName: "LIHEAP Heating Help",
          agencyName: "State Energy Office",
          summary: "Annual winter heating assistance",
          status: "NeedsYourOk",
        }),
      ),
    ]),
  );

  await expect.element(page.getByText("Margaret reported a gas smell")).toBeVisible();
  await page.getByRole("button", { name: "It’s dealt with" }).click();
  await expect.element(page.getByText("Margaret reported a gas smell")).not.toBeInTheDocument();

  await page.getByRole("button", { name: "Approve or decline" }).click();
  await expect.element(page.getByRole("dialog").getByText("Needs your OK")).toBeVisible();
  await expect.element(page.getByText("Kroger")).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect.element(page.getByText("Waiting for Margaret to check out").first()).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  const deliveries = await runtime.runPromise(Effect.flatMap(DeliveriesMachine, (m) => m.get()));
  expect(deliveries.orders[0]?.coSignedBy).toBe("CaregiverInCompanion");

  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "Review LIHEAP Heating Help" }).click();
  await expect.element(page.getByText("Application for Margaret")).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect.element(page.getByText("Waiting for Margaret to tap Go to agency site").first()).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
});

async function mountAsMargaret() {
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: acceptingEnclave,
  });
  await runtime.runPromise(
    Effect.flatMap(TodayDigestMachine, (m) => m.send({ type: "renameSeniorProfile", nextName: "Margaret" }, sentBy("SeniorOwner"))),
  );
  return runtime;
}

// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"
it("CallOverlay answers incoming calls and keeps StopSafeZonePill persistent", async () => {
  const runtime = await mountAsMargaret();
  await runtime.runPromise(
    Effect.flatMap(CallingMachine, (m) =>
      m.send(
        { type: "placeCall", callee: "susan", wantsScreen: false, privateContext: Schema.decodeUnknownSync(CallingSchemas.SecretCallContext)("hi") },
        sentBy("Tablet"),
      ),
    ),
  );

  await expect.element(page.getByRole("button", { name: "Answer" })).toBeVisible();
  await page.getByRole("button", { name: "Answer" }).click();

  await runtime.runPromise(
    Effect.flatMap(CallingMachine, (m) => m.send({ type: "startSharing", viewerIds: ["susan"] }, sentBy("Tablet"))),
  );

  await expect.element(page.getByRole("button", { name: "Stop sharing" })).toBeVisible();
  await page.getByRole("radio", { name: "Screen" }).click();
  await page.getByRole("button", { name: "Take control" }).click();
  await expect.element(page.getByRole("button", { name: "Give back control" })).toBeVisible();
  await page.getByRole("button", { name: /Tap Margaret's screen/ }).click();
  const callMedia = await runtime.runPromise(Effect.map(CallMediaStore, (s) => s.store.get()));
  expect(callMedia.lastCoords).not.toBeNull();

  await page.getByRole("radio", { name: "Faces" }).click();
  await expect.element(page.getByRole("button", { name: "Stop sharing" })).toBeVisible();
  const afterFaces = await runtime.runPromise(Effect.flatMap(CallingMachine, (m) => m.get()));
  expect(afterFaces.controller).toBe("senior");

  await page.getByRole("button", { name: "Stop sharing" }).click();
  const call = await runtime.runPromise(Effect.flatMap(CallingMachine, (m) => m.get()));
  expect(call.sharePhase).toBe("NotSharing");
  expect(call.phase).toBe("Live");
});

// spec/companion/servicesHub.md, "Story: See Margaret's services and my spending limits on My page"; spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"; spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"
it("My page manages Care Circle, Services, Bills limits and Quiet Hours", async () => {
  const runtime = await mountAsMargaret();
  await page.getByRole("button", { name: "Send to Margaret" }).click();
  await userEvent.type(page.getByLabelText("Photo or clip caption"), "Garden roses");
  await page.getByRole("button", { name: "Send to Margaret" }).last().click();
  await expect.element(page.getByText("Sending…")).toBeVisible();
  await page.getByRole("button", { name: "Close send sheet" }).click();

  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "Invite someone" }).click();
  await userEvent.type(page.getByLabelText("Name"), "David");
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect.element(page.getByText("Invite QR for David")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect.element(page.getByText("David")).toBeVisible();

  await page.getByRole("button", { name: "Revoke" }).last().click();
  await expect.element(page.getByText("Remove David from circle?")).toBeVisible();
  await page.getByRole("button", { name: "Confirm Revoke" }).click();

  await page.getByRole("radio", { name: "My page" }).click();
  await page.getByRole("button", { name: "Connect ride service" }).click();
  await expect.element(page.getByLabelText("Bills ($)")).toBeVisible();
  await expect.element(page.getByRole("switch", { name: "Ask before paying a new payee" })).toBeVisible();
  await page.getByRole("button", { name: "Save spending limits" }).click();
  await page.getByRole("switch", { name: "Quiet hours" }).click();
  await page.getByRole("button", { name: "Save quiet hours" }).click();

  const rides = await runtime.runPromise(Effect.flatMap(RidesMachine, (m) => m.get()));
  const notifications = await runtime.runPromise(Effect.flatMap(NotificationsMachine, (m) => m.get()));
  const prefs = await runtime.runPromise(Effect.map(NotificationPrefsStore, (s) => s.store.get()));
  expect(rides.vendors).toContain("UberHealth");
  expect(notifications.quietHoursActive).toBe(true);
  expect(prefs.quietFrom).toBe("22:00");
  expect(prefs.quietTo).toBe("07:00");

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

// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"
it("Concierge operator console mounts only at /concierge with 4 panels", async () => {
  await mountCompanion(
    {
      bridge: permissiveNativeBridge(),
      session: connectedAs("PrimaryCaregiver"),
      enclaveLayer: acceptingEnclave,
    },
    "/concierge",
  );

  await expect.element(page.getByRole("heading", { level: 1, name: /Concierge & HIPAA Enclave Operator Console/ })).toBeVisible();
  expect(document.querySelector("nav[aria-label='Companion navigation']")).toBeNull();

  await page.getByRole("button", { name: "Export B2B Non-SaMD Questionnaire" }).click();
  await expect.element(page.getByText(/Does Grace diagnose conditions\?/)).toBeVisible();

  await page.getByRole("button", { name: "1. Lease DID" }).click();
  await page.getByRole("button", { name: "2. 3s FCC" }).click();
  await page.getByRole("button", { name: "Sim Cold Inbound" }).click();
  await expect.element(page.getByText("Cold Inbound Rejected: 1")).toBeVisible();

  await page.getByRole("button", { name: "Verify FIDO2 + VDI" }).click();
  await page.getByRole("button", { name: "Test Vault → DENY" }).first().click();
  await expect.element(page.getByText("Vault Denies: 1")).toBeVisible();

  await page.getByRole("button", { name: "Verify Chain" }).click();
  await expect.element(page.getByText("Hash Chain Verified · 2190d WORM · 0 Secrets")).toBeVisible();

  await page.getByRole("button", { name: "Execute H-DEK Crypto-Shred" }).click();
  await page.getByRole("button", { name: "Confirm Destroy H-DEK" }).click();
  await expect.element(page.getByText("H-DEK Destroyed")).toBeVisible();
});
