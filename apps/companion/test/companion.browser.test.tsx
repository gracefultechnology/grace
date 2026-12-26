// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/index.md, "Story: Join Margaret's circle"; spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"; spec/companion/todayDigest.md, "Story: See at a glance whether Margaret is OK"; spec/companion/todayDigest.md, "Story: See first what needs me, and what is happening now"; spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/sharedCalendar.md, "Story: See how Margaret gets to an appointment"; spec/companion/sharedCalendar.md, "Story: Let Margaret take anything off, and give a reason when deleting someone else's entry"; spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"; spec/companion/servicesHub.md, "Story: See Margaret's services and my spending limits on My page"; spec/companion/vaultManager.md, "Story: Choose who sees each of Margaret's documents and whether Grace may use it"; spec/companion/vaultManager.md, "Story: Read what happened in the household"; spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"; spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"
import { Effect, Layer, Schema } from "effect";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { initial as initialBill } from "../gen/concierge__billPayGuardrails.ts";
import { Schemas as NotificationSchemas } from "../gen/companion__notifications.effect.vibe";
import { testSender } from "../src/actors.auth.vibe";
import {
  CallMediaStore,
  CallingMachine,
  CareCircleMachine,
  CompanionIdentityClient,
  CompanionShell,
  DeliveriesMachine,
  NotificationPrefsStore,
  NotificationsMachine,
  PairingMachine,
  RidesMachine,
  SharedCalendarMachine,
  TodayDigestMachine,
  VaultManagerMachine,
} from "../src/companion.vibe";
import { NOT_CONNECTED, formatDateIso } from "../src/companionTypes.ts";
import type { VoiceCallPhase } from "../src/enclaveWireSchemas.ts";
import type { EnclaveAuditChainRecord, EnclaveReminderItem, EnclaveRemindersSnapshot } from "../src/enclaveClient.vibe";
import { createCompanionCryptoBackend, createCompanionNativeBridge } from "../src/nativePlugins.ts";
import {
  makeCompanionTestEnclave,
  mountCompanionApp as mountCompanion,
  placeAndAnswerIncomingCall,
  takeScreenControlAndTap,
} from "./companionBrowserHelpers.tsx";
import { billWaiting, connectedAs, orderWaiting, permissiveNativeBridge, rosesCircle } from "./nativeBridge.fixture.ts";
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

const B2B_ITEMS = [{ id: "Q-1", question: "Does Grace diagnose conditions?", answer: "No. Strict Non-SaMD guardrails enforced." }];

const acceptingEnclave = makeCompanionTestEnclave({
  auditRecords: EIGHT_AUDIT_RECORDS,
  b2bProduct: "Grace Caregiver Platform",
  b2bItems: B2B_ITEMS,
});

// spec/companion/index.md, "Every screen names her as this caregiver calls her, or by her first name, and never by a fixed word"
it("A fresh launch invents nothing and hides Her things while unpaired", async () => {
  const runtime = await mountCompanion();

  const shown: string[] = [];
  for (const tab of [/^Home/, /^Calendar/, /^People/]) {
    await page.getByRole("button", { name: tab }).click();
    await expect.element(page.getByText(NOT_CONNECTED).first()).toBeVisible();
    shown.push(document.body.textContent ?? "");
  }
  expect(shown.join(" ")).not.toMatch(/Margaret|Care recipient|Mum|\$\d|Cardiology|Lisinopril|Utility|Online|Riverside|\d+%/);

  await expect.element(page.getByRole("button", { name: "Unlock with Face ID" })).not.toBeInTheDocument();
  await expect.element(page.getByText("Her things")).not.toBeInTheDocument();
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
    videoCallingEnabled: true,
    remoteControlEnabled: true,
  });

  await expect
    .poll(() =>
      Array.from(document.querySelectorAll<HTMLButtonElement>("nav[aria-label='Companion navigation'] button[data-route]")).map(
        (btn) => btn.dataset.route,
      ),
    )
    .toEqual(["home", "calendar", "people"]);

  await expect.element(page.getByText("No report from her tablet yet")).toBeVisible();
  await expect.element(page.getByText("Waiting for her tablet’s first report.")).toBeVisible();
  expect(document.body.textContent).not.toMatch(/\d%|Offline|Battery|Tablet online|Nothing needs you/);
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
  await expect.element(page.getByRole("heading", { level: 1, name: "Margaret" })).toBeVisible();
  await expect.element(page.getByText("Stuck on a sign-in page")).toBeVisible();
  await expect.element(page.getByText(/Battery low/)).toBeVisible();
  await expect.element(page.getByText("Nothing needs you")).not.toBeInTheDocument();
  await runtime.runPromise(Effect.flatMap(TodayDigestMachine, (m) => m.send({ type: "tabletWentOffline" }, testSender("CloudRelay"))));
  await expect.element(page.getByText(/Offline since 9:05 AM · nothing after that is known/)).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Video call Margaret" })).toBeDisabled();
  expect(document.body.textContent).not.toMatch(/Battery low/);
  await expect.element(page.getByRole("link", { name: "Call her phone" })).not.toBeInTheDocument();
  await page.getByRole("button", { name: "Add her phone number" }).click();
  await page.getByRole("button", { name: "Edit details" }).click();
  await userEvent.type(page.getByLabelText("Phone number"), "+1 555 0100");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect.element(page.getByLabelText("Phone number")).not.toBeInTheDocument();
  await page.getByRole("button", { name: /^Home/ }).click();
  await expect.element(page.getByRole("link", { name: "Call her phone" })).toHaveAttribute("href", "tel:+1 555 0100");
  await expect.element(page.getByRole("button", { name: "Add her phone number" })).not.toBeInTheDocument();

  await page.getByRole("button", { name: /^Calendar/ }).click();
  await expect.element(page.getByRole("heading", { level: 1, name: "Shared Schedule" })).toBeVisible();
  await page.getByRole("button", { name: "Add Event" }).click();
  await page.getByRole("radio", { name: "Reminder" }).click();
  await expect.element(page.getByRole("checkbox", { name: "Tell family if missed" })).toBeVisible();
  await expect.element(page.getByRole("checkbox", { name: "Grace tells Margaret" })).not.toBeInTheDocument();
  await page.getByRole("radio", { name: "Appointment" }).click();
  await expect.element(page.getByRole("checkbox", { name: "Grace tells Margaret" })).toBeVisible();
  await userEvent.type(page.getByLabelText("Event title"), "Dr. Patel Checkup");
  await page.getByRole("button", { name: "Save Shared Event" }).click();
  await expect.element(page.getByText("Dr. Patel Checkup")).toBeVisible();
  await expect.element(page.getByText(/Added by/)).toBeVisible();
  await expect.element(page.getByText("Grace will tell Margaret")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Add Event" })).toBeVisible();
  await runtime.runPromise(Effect.flatMap(SharedCalendarMachine, (m) => m.send({ type: "sheSawIt", atMin: 610 }, testSender("SeniorOwner"))));
  await expect.element(page.getByText("Margaret saw it · 10:10 AM")).toBeVisible();
  await page.getByRole("button", { name: "Delete Event" }).click();
  await expect.element(page.getByText("Removed: Dr. Patel Checkup")).toBeVisible();
  await page.getByRole("button", { name: /History/ }).click();
  await expect.element(page.getByText(/added the event/)).toBeVisible();

  await runtime.runPromise(
    Effect.flatMap(VaultManagerMachine, (m) =>
      Effect.all([
        m.send({ type: "documentListed", docId: "insurance-card", status: "ExtractedUnverified", familyCanSee: true, graceCanUse: false }, testSender("EnclaveRelay")),
        m.send({ type: "documentListed", docId: "secret-note", status: "QuarantinedSecret", familyCanSee: true, graceCanUse: false }, testSender("EnclaveRelay")),
        m.send({ type: "documentChecked", docId: "insurance-card" }, testSender("EnclaveRelay")),
      ]),
    ),
  );
  await page.getByRole("button", { name: /^People/ }).click();
  await expect.element(page.getByRole("heading", { level: 1, name: "People" })).toBeVisible();
  await expect.element(page.getByText(/she sets this/i).first()).toBeVisible();
  await page.getByRole("button", { name: "View Activity Log" }).click();
  await expect.element(page.getByText("Document sharing changed")).toBeVisible();
  await expect.element(page.getByText("circle · event 8")).toBeVisible();
  await page.getByRole("button", { name: "Unlock with Face ID" }).click();
  await expect.element(page.getByText("Unlocked")).toBeVisible();
  await expect.element(page.getByText("Insurance Card")).toBeVisible();
  await expect.element(page.getByText("Quarantined · holds secret")).toBeVisible();
  const graceCanUse = page.getByRole("checkbox", { name: "Grace can use it to help Margaret" }).first();
  await graceCanUse.click();
  await expect.element(graceCanUse).toBeChecked();
  const vault = await runtime.runPromise(Effect.flatMap(VaultManagerMachine, (m) => m.get()));
  expect(vault.docs[0]).toEqual({ docId: "insurance-card", familyCanSee: true, graceCanUse: true, status: "VerifiedDoc" });

  await page.getByRole("button", { name: "You — My page" }).click();
  await expect.element(page.getByRole("region", { name: "This phone" })).toBeVisible();
  for (const provider of [/Google/, /iCloud/, /Outlook/, /feed/i]) {
    await expect.element(page.getByRole("button", { name: provider })).not.toBeInTheDocument();
  }
  await expect.element(page.getByLabelText("Calendar item ID")).not.toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/calendar sync|Google Calendar/i);

  await page.getByRole("button", { name: /Margaret's page/ }).click();
  await expect.element(page.getByText("Document sharing changed")).toBeVisible();
});

// spec/companion/sharedCalendar.md, "Story: Let Margaret take anything off, and give a reason when deleting someone else's entry"
it("Reasoned deletes use preset radios and missing native vault refuses", async () => {
  const runtime = await mountCompanion({
    session: connectedAs("PrimaryCaregiver"),
    bridge: permissiveNativeBridge(),
    enclaveLayer: makeCompanionTestEnclave({
      calendarData: {
        events: [{
          id: "haircut", title: "Haircut", kind: "OtherEvent", author: "CaregiverEditor", place: "Salon",
          date: formatDateIso(new Date()), time: "11:00", graceTells: false, way: "NotChosen",
        }],
      },
    }),
  });

  // spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"
  await runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.hydrateFromEnclave()));
  await page.getByRole("button", { name: /^Calendar/ }).click();
  const stored = page.getByRole("group", { name: "Haircut" });
  const edit = stored.getByRole("button", { name: "Edit Appointment" });
  await expect.element(edit).toHaveAttribute("data-quint", "editAppointment");
  await edit.click();
  const save = stored.getByRole("button", { name: "Save appointment" });
  await expect.element(save).toBeEnabled();
  await userEvent.clear(stored.getByLabelText("Time"));
  await expect.element(save).toBeDisabled();
  await userEvent.fill(stored.getByLabelText("Time"), "15:30");
  await save.click();
  await expect.element(stored.getByText(/15:30/)).toBeVisible();
  await stored.getByRole("button", { name: "I'm driving" }).click();
  await expect.element(stored.getByText("Someone's driving")).toBeVisible();
  await stored.getByRole("checkbox", { name: /^Grace tells/ }).click();
  await expect.element(stored.getByText(/^Grace will tell/)).toBeVisible();
  await stored.getByRole("button", { name: "Delete Event" }).click();
  await expect.element(page.getByRole("button", { name: "Confirm Delete" })).toBeDisabled();
  await page.getByRole("radio", { name: "Added by mistake" }).click();
  await page.getByRole("button", { name: "Confirm Delete" }).click();
  await expect.element(stored).not.toBeInTheDocument();

  await runtime.runPromise(
    Effect.flatMap(SharedCalendarMachine, (m) =>
      m.send(
        { type: "createSharedEvent", kind: "Appointment", title: "Eye Exam", place: "Main St Clinic", way: "CarService", graceTells: true },
        testSender("CaregiverEditor"),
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
it("Pairing from NotConnected transitions live, persists session, and removes cleanly", async () => {
  localStorage.clear();
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    identity: {
      auth: { tag: "IdentitySignedIn", accountId: "acc_susan_browser" },
      email: "susan@example.com",
      providers: { google: true, email: true },
      accessToken: "eliza_session_test_token_12345",
    },
    enclaveLayer: acceptingEnclave,
  });

  await expect.element(page.getByText(NOT_CONNECTED)).toBeVisible();
  await page.getByRole("button", { name: "Join a circle" }).click();
  await userEvent.type(page.getByLabelText("Invite code"), "JOIN42");
  await page.getByRole("button", { name: "Open invite" }).click();
  await expect.element(page.getByText("Susan invited you to Margaret's circle")).toBeVisible();
  await expect.element(page.getByText("Can see Margaret's calendar")).toBeVisible();
  await expect.element(page.getByText("Can see Margaret's screen")).not.toBeInTheDocument();
  await page.getByRole("button", { name: "Join" }).click();
  await expect.element(page.getByText("Margaret sees your initials when you ask to join and when you call. Adding a photo isn’t offered yet.")).toBeVisible();
  await expect.element(page.getByRole("button", { name: /photo/i })).not.toBeInTheDocument();
  await expect.element(page.getByLabelText(/photo/i)).not.toBeInTheDocument();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect.element(page.getByRole("heading", { name: "Waiting for Margaret" })).toBeVisible();
  await runtime.runPromise(
    Effect.flatMap(PairingMachine, (m) => m.send({ type: "seniorAnswerJoin", yes: false }, testSender("SeniorTablet"))),
  );
  await expect.element(page.getByText("Margaret said not now")).toBeVisible();
  await expect.element(page.getByText("You can ask her tablet once more.")).toBeVisible();
  await expect.element(page.getByRole("link", { name: "Call her phone" })).not.toBeInTheDocument();
  await page.getByRole("button", { name: "Ask again" }).click();
  await runtime.runPromise(
    Effect.flatMap(PairingMachine, (m) => m.send({ type: "seniorAnswerJoin", yes: true }, testSender("SeniorTablet"))),
  );
  await page.getByRole("button", { name: "Mom", exact: true }).click();
  await page.getByRole("button", { name: "Turn on notifications" }).click();

  await expect.element(page.getByRole("heading", { level: 1, name: "Mom" })).toBeVisible();
  const pairingState = await runtime.runPromise(Effect.flatMap(PairingMachine, (m) => m.get()));
  expect(pairingState.stage).toBe("Paired");
  expect(pairingState.notificationsOn).toBe(true);
  const persistedV2 = localStorage.getItem("grace.companion.session.v2");
  expect(persistedV2).toContain("PrimaryCaregiver");
  expect(persistedV2).not.toContain("eliza_session_test_token_12345");
  expect(localStorage.getItem("grace.companion.session.v1")).toBeNull();

  await page.getByRole("button", { name: /^People/ }).click();
  await expect.element(page.getByRole("button", { name: "You — My page" })).toBeVisible();
  await page.getByRole("button", { name: "You — My page" }).click();
  await page.getByRole("button", { name: "Remove this phone" }).click();
  await page.getByRole("button", { name: "Confirm Remove Phone" }).click();
  await expect.element(page.getByText(NOT_CONNECTED).first()).toBeVisible();
  localStorage.clear();
});

// spec/concierge/billPayGuardrails.md, "Story: A bill that needs Susan's OK pauses at the review"; spec/concierge/billPayGuardrails.md, "Story: Dispatch portal or Checkbook.io payments with zero server PAN storage"
it.each([true, false])("Home reviews a website bill without submitting the payment (approve %s)", async (approve) => {
  const state = {
    ...initialBill, phase: "AwaitingCaregiverCoSign" as const, coSignRequired: true,
    serverRecord: { ...initialBill.serverRecord, payeeRef: "https://water.example", amountCents: 8420, fundingTokenRef: "website:water-1" },
  };
  const review = { householdId: "household-1", requestId: "water-1", expiresAt: Date.now() + 900000, state };
  const decisions: { requestId: string; approve: boolean }[] = [];
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs(approve ? "PrimaryCaregiver" : "CaregiverEditor"),
    enclaveLayer: makeCompanionTestEnclave({
      websiteBill: review,
      onWebsiteBill: (requestId, accepted) => {
        decisions.push({ requestId, approve: accepted });
        return { ...review, state: { ...state, phase: accepted ? "BillReadyToDispatch" : "BillHalted", caregiverCoSigned: accepted } };
      },
    }),
  });
  await runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.hydrateFromEnclave()));
  const open = page.getByRole("button", { name: "Review bill", exact: true });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Review this bill" });
  await expect.element(dialog.getByText("https://water.example")).toBeVisible();
  await expect.element(dialog.getByText("$84.20 including fees")).toBeVisible();
  await expect.element(dialog.getByText(/can submit the payment on the website/)).toBeVisible();
  const button = dialog.getByRole("button", { name: approve ? "Approve" : "Not now", exact: true });
  await expect.element(button).toHaveAttribute("data-story", 'spec/concierge/billPayGuardrails.md, "Story: Dispatch portal or Checkbook.io payments with zero server PAN storage"');
  await expect.element(button).toHaveAttribute("data-quint", approve ? "caregiverCoSignBill" : "haltBillPayment");
  await button.click();
  await expect.element(dialog).not.toBeInTheDocument();
  await expect.element(open).not.toBeInTheDocument();
  expect(decisions).toEqual([{ requestId: "water-1", approve }]);
});

const MORNING_WALK: EnclaveReminderItem = {
  id: "walk",
  title: "Morning walk",
  timeIso: "8:00 am",
  recurrence: "Daily",
  startDate: "2026-12-01",
  tellFamily: true,
};

const herDay = (revision: number, reminders: readonly EnclaveReminderItem[]): EnclaveRemindersSnapshot => ({
  householdId: "household-1",
  revision,
  serverNowMs: Date.parse("2026-12-07T14:05:00Z"),
  tabletDay: "2026-12-07",
  tabletZone: "America/New_York",
  reminders,
});

// spec/companion/todayDigest.md, "Story: See Margaret's day: her reminders and appointments, and how each went"; spec/companion/todayDigest.md, "Tightening the care plan or pausing sharing clears what is out of scope"
it("Home shows her tablet's reminder, then Done, then missed with a row, and nothing while she pauses sharing", async () => {
  let revision = 0;
  let sharingEnabled = true;
  let readable = true;
  let reminder = MORNING_WALK;
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: makeCompanionTestEnclave({
      seniorName: "Margaret",
      digestData: () => ({ sharingEnabled }),
      reminders: () => (readable ? herDay(revision, [reminder]) : undefined),
    }),
  });
  const refresh = async (next: Partial<EnclaveReminderItem>) => {
    revision += 1;
    reminder = { ...MORNING_WALK, ...next };
    await runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.hydrateFromEnclave()));
  };
  const today = page.getByRole("region", { name: "Today" });

  await refresh({});
  await expect.element(today.getByRole("button", { name: /Morning walk.*8:00 AM/ })).toBeVisible();
  await refresh({ timeIso: "7 am" });
  await expect.element(today.getByRole("button", { name: /Morning walk.*7:00 AM/ })).toBeVisible();
  await refresh({ startDate: "2026-12-07", countsFrom: Date.parse("2026-12-07T14:00:00Z") });
  await expect.element(today.getByText("Nothing on today")).toBeVisible();
  await refresh({ outcomeDate: "2026-12-07", snoozes: 1, snoozedUntilIso: "2026-12-07T14:20:00Z" });
  await expect.element(today.getByText("Asks again · 9:20 AM")).toBeVisible();
  await refresh({ outcomeDate: "2026-12-07", done: true, outcome: "Done" });
  await expect.element(today.getByText("Done", { exact: true })).toBeVisible();
  readable = false;
  await refresh({});
  await expect.element(today.getByText(/^Couldn’t check again just now/)).toBeVisible();
  await expect.element(today.getByText("Done", { exact: true })).toBeVisible();
  readable = true;
  await refresh({ outcomeDate: "2026-12-07", outcome: "Missed" });
  await expect.element(today.getByText("Not marked done")).toBeVisible();
  await expect.element(page.getByText("Margaret missed a reminder")).toBeVisible();
  await expect.element(today.getByText(/^Couldn’t check/)).not.toBeInTheDocument();

  await page.getByRole("button", { name: "Open reminder" }).click();
  await expect.element(page.getByRole("dialog").getByText("Status: Not marked done")).toBeVisible();
  sharingEnabled = false;
  await refresh({ outcomeDate: "2026-12-07", outcome: "Missed" });
  await expect.element(page.getByText("Margaret paused sharing her day.")).toBeVisible();
  await expect.element(page.getByText("Morning walk")).not.toBeInTheDocument();
  await expect.element(page.getByText("Margaret missed a reminder")).not.toBeInTheDocument();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
});

// spec/companion/todayDigest.md, "Home says nothing is on today only after her day was read"
it("Home says why her day is empty, and nothing is on only after reading it", async () => {
  let readable = false;
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: makeCompanionTestEnclave({
      seniorName: "Margaret",
      reminders: () => (readable ? herDay(1, []) : undefined),
    }),
  });
  const refresh = () => runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.hydrateFromEnclave()));
  const today = page.getByRole("region", { name: "Today" });

  await refresh();
  await expect.element(today.getByText("Couldn’t check today")).toBeVisible();
  await expect.element(today.getByText("Nothing on today")).not.toBeInTheDocument();
  readable = true;
  await refresh();
  await expect.element(today.getByText("Nothing on today")).toBeVisible();
});

// spec/companion/todayDigest.md, "Home says nothing is on today only after her day was read"
it("Home never tells someone without Calendar access that nothing is on", async () => {
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: { ...connectedAs("FamilyMember"), kind: "Connected", role: "FamilyMember", areas: ["today", "circle", "calling", "media"] },
    enclaveLayer: makeCompanionTestEnclave({
      seniorName: "Margaret",
      reminders: () => herDay(1, [{ ...MORNING_WALK, outcomeDate: "2026-12-07", outcome: "Missed" }]),
    }),
  });
  await runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.hydrateFromEnclave()));
  await expect.element(page.getByText("You can’t see Margaret’s calendar, so her day isn’t shown here.")).toBeVisible();
  await expect.element(page.getByText("Nothing on today")).not.toBeInTheDocument();
  await expect.element(page.getByText("Morning walk")).not.toBeInTheDocument();
});

// spec/companion/todayDigest.md, "A reminder's outcome comes only from the tablet, and Home says it in the calendar's Companion words"
it("A care helper marks her reminder done from Home", async () => {
  let reminders: readonly EnclaveReminderItem[] = [MORNING_WALK];
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("CareHelper"),
    enclaveLayer: makeCompanionTestEnclave({
      seniorName: "Margaret",
      reminders: () => herDay(1, reminders),
      onSyncReminders: () => {
        reminders = [{ ...MORNING_WALK, outcomeDate: "2026-12-07", done: true, outcome: "Done", markedByCaregiver: true }];
        return { householdId: "household-1", revision: 2, reminders };
      },
    }),
  });
  await runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.hydrateFromEnclave()));
  await page.getByRole("button", { name: /Morning walk/ }).click();
  await page.getByRole("button", { name: "Mark done" }).click();
  await expect.element(page.getByText("Done · you marked it")).toBeVisible();
});

// spec/companion/sharedCalendar.md, "A calendar an earlier version called connected is corrected once"
it("A calendar an earlier version called connected is corrected once on the Calendar tab", async () => {
  localStorage.clear();
  const open = async () => {
    const runtime = await mountCompanion({
      bridge: permissiveNativeBridge(),
      session: connectedAs("PrimaryCaregiver"),
      enclaveLayer: makeCompanionTestEnclave({ seniorName: "Margaret", calendarData: { provider: "GoogleCal", direction: "BothWays" } }),
    });
    await runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.hydrateFromEnclave()));
    await page.getByRole("button", { name: /^Calendar/ }).last().click();
    await expect.element(page.getByRole("heading", { level: 1, name: "Shared Schedule" }).last()).toBeVisible();
    return runtime;
  };
  const runtime = await open();
  const notice = page.getByRole("region", { name: "Calendar connection" });
  await expect.element(notice.getByText("Google Calendar was never connected. Nothing was copied between it and Margaret’s calendar.")).toBeVisible();
  const heard = notice.getByRole("button", { name: "OK" });
  await expect.element(heard).toHaveAttribute("data-story", 'spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"');
  await expect.element(heard).toHaveAttribute("data-quint", "tellsNeverConnected");
  await heard.click();
  await expect.element(notice).not.toBeInTheDocument();
  await runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.hydrateFromEnclave()));
  await expect.element(notice).not.toBeInTheDocument();

  await open();
  await expect.element(notice).not.toBeInTheDocument();
  localStorage.clear();
});

// spec/companion/todayDigest.md, "Story: See first what needs me, and what is happening now"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"
it("Home handles hazards, co-sign, bills, and missed reminders", async () => {
  let reminders: readonly EnclaveReminderItem[] = [{ ...MORNING_WALK, outcomeDate: "2026-12-07", outcome: "Missed" }];
  const answered: unknown[] = [];
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: makeCompanionTestEnclave({
      circle: rosesCircle,
      deliveries: orderWaiting,
      bills: billWaiting,
      reminders: () => herDay(1, reminders),
      onSyncReminders: (payload) => {
        answered.push(payload);
        reminders = reminders.map((item) => ({ ...item, done: true, outcome: "Done", markedByCaregiver: true }));
        return { householdId: "household-1", revision: 1, reminders };
      },
    }),
  });

  await runtime.runPromise(
    Effect.all([
      Effect.flatMap(TodayDigestMachine, (m) =>
        Effect.all([
          m.send({ type: "renameSeniorProfile", nextName: "Margaret" }, testSender("SeniorOwner")),
          m.send({ type: "updateTabletHealth", batteryPct: 80, lastSeenMin: 580, graceTalkMin: 575, onCall: false, stuckTask: "NoStuckTask" }, testSender("TabletHost")),
        ]),
      ),
    ]),
  );

  await runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.hydrateFromEnclave()));

  await expect.element(page.getByText("Margaret reported a gas smell")).toBeVisible();
  await page.getByRole("button", { name: "It’s dealt with" }).click();
  await expect.element(page.getByText("Margaret reported a gas smell")).not.toBeInTheDocument();

  await page.getByRole("button", { name: "Open reminder" }).click();
  await expect.element(page.getByRole("dialog").getByText("Morning walk · 8:00 AM")).toBeVisible();
  const markDone = page.getByRole("button", { name: "Mark done" });
  await expect.element(markDone).toHaveAttribute("data-story", 'spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"');
  await expect.element(markDone).toHaveAttribute("data-quint", "markReminderDone");
  await markDone.click();
  await expect.element(page.getByText("Done · you marked it")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Open reminder" })).not.toBeInTheDocument();
  expect(answered).toEqual([{ action: "complete", id: "walk", outcomeDate: "2026-12-07", expectedRevision: 1 }]);

  await page.getByRole("button", { name: "Approve or decline" }).first().click();
  await expect.element(page.getByRole("dialog").getByText("Needs your OK")).toBeVisible();
  await expect.element(page.getByText("Kroger")).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect.element(page.getByText("Waiting for Margaret to check out").first()).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  const deliveries = await runtime.runPromise(Effect.flatMap(DeliveriesMachine, (m) => m.get()));
  expect(deliveries.orders[0]?.coSignedBy).toBe("CaregiverInCompanion");
  await expect.element(page.getByRole("button", { name: "Approve or decline" })).toBeVisible();

  await page.getByRole("button", { name: /^People/ }).click();
  const circle = page.getByRole("region", { name: "Care Circle" });
  await expect.element(circle.getByText("Rose")).toBeVisible();
  await expect.element(circle.getByText("Dana")).toBeVisible();
  await expect.element(circle.getByText("Susan")).not.toBeInTheDocument();
  await expect.element(circle.getByRole("listitem").filter({ hasText: "David" }).getByRole("button", { name: "Revoke" })).toBeVisible();
});

async function mountAsMargaret(videoCallingEnabled = false, remoteControlEnabled = false, enclaveLayer = acceptingEnclave) {
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver", videoCallingEnabled ? "susan" : undefined),
    enclaveLayer,
    videoCallingEnabled,
    remoteControlEnabled,
  });
  await runtime.runPromise(
    Effect.flatMap(TodayDigestMachine, (m) => m.send({ type: "renameSeniorProfile", nextName: "Margaret" }, testSender("SeniorOwner"))),
  );
  return runtime;
}

// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"
it("CallOverlay answers incoming calls, supports screen control and keeps StopSafeZonePill persistent", async () => {
  const runtime = await mountAsMargaret(true, true);
  await placeAndAnswerIncomingCall(runtime);

  await runtime.runPromise(
    Effect.flatMap(CallingMachine, (m) => m.send({ type: "startSharing", viewerIds: ["susan"] }, testSender("Tablet"))),
  );

  await expect.element(page.getByRole("button", { name: "Stop sharing" })).toBeVisible();
  await page.getByRole("radio", { name: "Screen" }).click();
  await takeScreenControlAndTap();
  const callMedia = await runtime.runPromise(Effect.map(CallMediaStore, (s) => s.store.get()));
  expect(callMedia.lastCoords).not.toBeNull();

  await page.getByRole("radio", { name: "Faces" }).click();
  await expect.element(page.getByRole("button", { name: "Stop sharing" })).toBeVisible();
  const afterFaces = await runtime.runPromise(Effect.flatMap(CallingMachine, (m) => m.get()));
  expect(afterFaces.controller).toBe("senior");

  await page.getByRole("button", { name: "Back to tabs" }).click();
  await expect.element(page.getByRole("button", { name: /Live Call with Margaret/ })).toBeVisible();
  await page.getByRole("button", { name: /Live Call with Margaret/ }).click();

  await page.getByRole("button", { name: "Stop sharing" }).click();
  const call = await runtime.runPromise(Effect.flatMap(CallingMachine, (m) => m.get()));
  expect(call.sharePhase).toBe("NotSharing");
  expect(call.phase).toBe("Live");
});

// spec/companion/servicesHub.md, "Story: See Margaret's services and my spending limits on My page"; spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"; spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"
it("My page manages Care Circle, Services, Bills limits, Quiet Hours and Media", async () => {
  let billsDown = true;
  const runtime = await mountAsMargaret(false, false, makeCompanionTestEnclave({ billsDown: () => billsDown }));
  await page.getByRole("button", { name: "Send to Margaret" }).click();
  await expect.element(page.getByRole("radio", { name: "Radio" })).toBeVisible();
  await expect.element(page.getByRole("radio", { name: /photo|clip/i })).not.toBeInTheDocument();
  await expect.element(page.getByLabelText(/photo/i)).not.toBeInTheDocument();
  await userEvent.type(page.getByLabelText("Station name"), "Jazz FM");
  await userEvent.type(page.getByLabelText("Stream link"), "https://radio.example/jazz");
  await page.getByRole("button", { name: "Add station" }).click();
  await expect.element(page.getByText("Jazz FM")).toBeVisible();
  await expect.element(page.getByText("Added by Susan")).toBeVisible();
  await expect.element(page.getByText("WQXR New York")).toBeVisible();
  await page.getByRole("radio", { name: "Shows" }).click();
  await userEvent.type(page.getByLabelText("Show title"), "Gardening Hour");
  await userEvent.type(page.getByLabelText("YouTube link"), "https://youtu.be/garden1");
  await page.getByRole("button", { name: "Send to Margaret" }).last().click();
  await expect.element(page.getByText("Gardening Hour")).toBeVisible();
  await expect.element(page.getByText("Sending…")).toBeVisible();
  await page.getByRole("button", { name: "Close send sheet" }).click();

  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "Invite someone" }).click();
  await userEvent.type(page.getByLabelText("Name"), "David");
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect.element(page.getByText("Invite QR for David")).toBeVisible();
  await expect.element(page.getByText("tok-real", { exact: true })).toBeVisible();
  await expect.element(page.getByRole("img", { name: "QR code of the invite" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Copy code" })).toBeVisible();
  expect(document.body.textContent).not.toContain("JOIN-");
  await page.getByRole("button", { name: "Done" }).click();
  await expect.element(page.getByText("David")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Invite QR" })).not.toBeInTheDocument();

  await page.getByRole("button", { name: "Revoke" }).last().click();
  await expect.element(page.getByText("Remove David from circle?")).toBeVisible();
  await page.getByRole("button", { name: "Confirm Revoke" }).click();
  await expect.element(page.getByText("Remove David from circle?")).not.toBeInTheDocument();
  await page.getByRole("button", { name: "Invite someone" }).click();
  await userEvent.type(page.getByLabelText("Name"), "David");
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect.element(page.getByText("tok-real", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();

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

  await expect.element(page.getByLabelText(/photo/i)).not.toBeInTheDocument();
  await page.getByRole("button", { name: "You — My page" }).click();
  await expect.element(page.getByText("What my phone calls her")).toBeVisible();
  await expect.element(page.getByLabelText(/photo/i)).not.toBeInTheDocument();
  await expect.element(page.getByText("Grace: something at home needs you")).toBeVisible();
  expect(document.body.textContent).not.toMatch(/Lisinopril/);
  await expect.element(page.getByText("The current services and limits aren’t loaded yet.")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Save spending limits" })).not.toBeInTheDocument();
  billsDown = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await userEvent.fill(page.getByLabelText("Rides ($)"), "40");
  await page.getByRole("button", { name: "Save spending limits" }).click();
  await expect.element(page.getByText("Rides aren’t set up yet, so your choices for rides weren’t saved.")).toBeVisible();
  await page.getByRole("button", { name: "Connect ride service" }).click();
  await expect.element(page.getByLabelText("Bills ($)")).toBeVisible();
  await expect.element(page.getByText("Grace always asks you before paying someone new.")).toBeVisible();
  await expect.element(page.getByRole("switch", { name: "Ask before paying a new payee" })).not.toBeInTheDocument();
  for (const label of ["Rides ($)", "Delivery ($)", "Services ($)", "Bills ($)"]) {
    const limit = page.getByLabelText(label);
    await userEvent.clear(limit);
    await userEvent.type(limit, "120");
    await expect.element(limit).toHaveValue(120);
  }
  await page.getByRole("button", { name: "Save spending limits" }).click();
  await expect.element(page.getByText(/more than \$120 on rides, \$120 on delivery, \$120 on services, or \$120 on bills/)).toBeVisible();
  await page.getByRole("switch", { name: "Quiet hours" }).click();
  await page.getByRole("button", { name: "Save quiet hours" }).click();

  // spec/companion/index.md, "Notifications are on only when the phone's own system granted them"
  await expect.element(page.getByText("This phone isn’t getting alerts.")).toBeVisible();
  const turnOn = page.getByRole("button", { name: "Turn on notifications" });
  await expect.element(turnOn).toHaveAttribute("data-story", 'spec/companion/index.md, "Story: Join Margaret\'s circle"');
  await turnOn.click();
  await expect.element(turnOn).not.toBeInTheDocument();

  const rides = await runtime.runPromise(Effect.flatMap(RidesMachine, (m) => m.get()));
  const prefs = await runtime.runPromise(Effect.map(NotificationPrefsStore, (s) => s.store.get()));
  expect(rides.vendors).toContain("UberHealth");
  expect(prefs.quietOn).toBe(true);
  expect(prefs.quietFrom).toBe("22:00");
  expect(prefs.quietTo).toBe("07:00");

  await page.getByRole("button", { name: /^Calendar/ }).click();
  await page.getByRole("button", { name: "Next week" }).click();
  await page.getByRole("group", { name: "Week days" }).getByRole("button").nth((new Date().getDay() + 6) % 7).click();
  await page.getByRole("button", { name: "Add Event" }).click();
  await userEvent.type(page.getByLabelText("Event title"), "Dr. Patel");
  await page.getByRole("button", { name: "Save Shared Event" }).click();
  await page.getByRole("button", { name: "Book a ride" }).click();
  await expect.element(page.getByText("Booking…")).toBeVisible();
  const booked = (await runtime.runPromise(Effect.flatMap(RidesMachine, (m) => m.get()))).rides[0];
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  expect(booked?.whenMin).toBe(Date.UTC(nextWeek.getFullYear(), nextWeek.getMonth(), nextWeek.getDate(), 10) / 60_000);
  await runtime.runPromise(Effect.flatMap(RidesMachine, (m) => Effect.gen(function* () {
    const id = booked?.id ?? "";
    yield* m.send(
      { type: "quoteRide", id, provider: "UberHealth", fareCents: 2500, fareMaxCents: 2800, returnFareCents: 2000, pickupEtaMin: 5, quoteRef: "q1", expiresAt: 500 },
      testSender("RideOrchestrator"),
    );
    yield* m.send({ type: "bookRide", id, homeId: `${id}-home` }, testSender("PrimaryCaregiver"));
    yield* m.send({ type: "acceptRequest", id, vendorRef: "uh-1" }, testSender("DriverWebhook"));
  })));
  await page.getByRole("button", { name: "Edit Appointment" }).click();
  await userEvent.fill(page.getByLabelText("Appointment title"), "Dr. Patel follow-up");
  await page.getByRole("button", { name: "Save appointment" }).click();
  const pickupDay = nextWeek.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  await expect.element(page.getByRole("group", { name: "Dr. Patel follow-up" }).getByText(`Ride at 9:20 am, ${pickupDay} · #uh-1`)).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Book a ride" })).not.toBeInTheDocument();
  await page.getByRole("button", { name: "Cancel ride" }).click();
  await runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.setGettingThere("FamilyDrives")));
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
          m.send({ type: "documentListed", docId: "medicare-card", status: "ExtractedUnverified", familyCanSee: true, graceCanUse: false }, testSender("EnclaveRelay")),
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
  // spec/companion/vaultManager.md, "Story: Read what happened in the household"
  await expect.element(page.getByText("Saved details")).toBeVisible();
  await expect.element(page.getByRole("region", { name: "Activity log" })).not.toBeInTheDocument();

  // spec/companion/servicesHub.md, "Story: See Margaret's services and my spending limits on My page"
  await page.getByRole("button", { name: "You — My page" }).click();
  await userEvent.fill(page.getByLabelText("Services ($)"), "160");
  await page.getByRole("switch", { name: "Ask me every time" }).click();
  await expect.element(page.getByLabelText("Bills ($)")).not.toBeInTheDocument();
  await page.getByRole("button", { name: "Save spending limits" }).click();
  await expect.element(page.getByText(/\$160 on services, or \$200 on bills/)).toBeVisible();
});

// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/concierge/outboundVoice.md, "Hold-Monitor pauses LLM inference, warm conference bridges only after disclosure and voicemails exclude all PHI"
it("Concierge operator console mounts only at /concierge with 4 panels", async () => {
  const voiceSent: string[] = [];
  let voiceReply: VoiceCallPhase = "Dialing";
  await mountCompanion(
    {
      bridge: permissiveNativeBridge(),
      session: connectedAs("PrimaryCaregiver"),
      enclaveLayer: makeCompanionTestEnclave({
        auditRecords: EIGHT_AUDIT_RECORDS,
        b2bItems: B2B_ITEMS,
        onVoice: (payload) => {
          voiceSent.push(payload.action);
          if (payload.action === "consent") return "ActiveConversation";
          return payload.action === "enterHoldMonitor" ? "HoldMonitor" : voiceReply;
        },
      }),
    },
    "/concierge",
  );

  await expect.element(page.getByRole("heading", { level: 1, name: /Concierge & HIPAA Enclave Operator Console/ })).toBeVisible();
  expect(document.querySelector("nav[aria-label='Companion navigation']")).toBeNull();

  await page.getByRole("button", { name: "Export B2B Non-SaMD Questionnaire" }).click();
  await expect.element(page.getByText(/Does Grace diagnose conditions\?/)).toBeVisible();

  await page.getByRole("button", { name: "1. Lease DID" }).click();
  voiceReply = "Disclosing";
  await page.getByRole("button", { name: "2. 3s FCC" }).click();
  await expect.element(page.getByRole("button", { name: /bridge/i })).not.toBeInTheDocument();
  await page.getByRole("button", { name: "5. Leave voicemail" }).click();
  await expect.poll(() => voiceSent).toEqual(["dial", "disclose", "voicemail"]);
  await expect.element(page.getByText(/Left a voicemail|bridged/)).not.toBeInTheDocument();
  await page.getByRole("button", { name: "3. Hold Monitor" }).click();
  await expect.element(page.getByText(/Hold-Monitor Mode/)).toBeVisible();
  expect(voiceSent.slice(3)).toEqual(["consent", "enterHoldMonitor"]);
  voiceReply = "Dialing";
  await page.getByRole("button", { name: "1. Lease DID" }).click();
  await expect.poll(() => voiceSent.at(-1)).toBe("dial");
  voiceReply = "LeavingVoicemail";
  await page.getByRole("button", { name: "5. Leave voicemail" }).click();
  await expect.element(page.getByText(/Left a voicemail with only the callback number/)).toBeVisible();

  await page.getByRole("button", { name: "Verify FIDO2 + VDI" }).click();
  await page.getByRole("button", { name: "Test Vault → DENY" }).first().click();
  await expect.element(page.getByText("Vault Denies: 1")).toBeVisible();

  await page.getByRole("button", { name: "Verify Chain" }).click();
  await expect.element(page.getByText("Hash Chain Verified · 2192d WORM · 0 Secrets")).toBeVisible();

  await page.getByRole("button", { name: "Execute H-DEK Crypto-Shred" }).click();
  await page.getByRole("button", { name: "Confirm Destroy H-DEK" }).click();
  await expect.element(page.getByText("H-DEK Destroyed")).toBeVisible();
});

// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
it("Default-OFF videoCallingEnabled hides all video calling and screen control UI", async () => {
  const runtime = await mountAsMargaret();
  await runtime.runPromise(
    Effect.all([
      Effect.flatMap(CareCircleMachine, (m) =>
        Effect.all([
          m.send({ type: "inviteMember", memberId: "editor1", name: "David", role: "CaregiverEditor" }, testSender("PrimaryCaregiver")),
          m.send({ type: "changeCarePlanMode", targetPlan: "Collaborative" }, testSender("SeniorOwner")),
          m.send({ type: "requestManagedPlan" }, testSender("PrimaryCaregiver")),
          m.send({ type: "changeCarePlanMode", targetPlan: "ManagedMemorySupport" }, testSender("SeniorOwner")),
        ]),
      ),
      Effect.flatMap(TodayDigestMachine, (m) =>
        m.send(
          { type: "updateTabletHealth", batteryPct: 85, lastSeenMin: 560, graceTalkMin: 550, onCall: false, stuckTask: "StuckSignIn" },
          testSender("TabletHost"),
        ),
      ),
    ]),
  );

  await expect.element(page.getByRole("button", { name: /Video call/i })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: /See screen|See her screen/i })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: /Take control/i })).not.toBeInTheDocument();

  await page.getByRole("button", { name: /^People/ }).click();
  await expect.element(page.getByRole("radio", { name: "On her own" })).toBeVisible();
  await expect.element(page.getByRole("radio", { name: "With her OK" })).toBeVisible();
  await expect.element(page.getByRole("radio", { name: "Without waiting" })).toBeVisible();
  await expect.element(page.getByRole("switch", { name: "Can see screen" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("switch", { name: "Can control screen" })).not.toBeInTheDocument();
});

// spec/app/calendar.md, "Telling the family is offered only while an alert can reach them"; spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"
it("Tell family is offered only while an alert can reach a phone, and one already on can be turned off", async () => {
  let revision = 1;
  let familyAlerts: EnclaveRemindersSnapshot["familyAlerts"] = "AlertsNotOpen";
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: makeCompanionTestEnclave({ seniorName: "Margaret", reminders: () => ({
      ...herDay(revision, [{ ...MORNING_WALK, outcomeDate: "2026-12-07", snoozes: 1, snoozedUntilIso: "2026-12-07T14:20:00Z" }]),
      tabletZone: "Pacific/Honolulu",
      familyAlerts,
    }) }),
  });
  const refresh = () => {
    revision += 1;
    return runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.hydrateFromEnclave()));
  };
  await refresh();
  await page.getByRole("button", { name: /^Calendar/ }).click();
  const tell = page.getByRole("checkbox", { name: "Tell family if missed" });
  await expect.element(page.getByText(/· Until 4:20 AM/)).toBeVisible();
  await expect.element(page.getByText(/Can’t tell family right now/)).toBeVisible();
  await page.getByRole("button", { name: "Add reminder" }).click();
  await expect.element(tell).toBeDisabled();
  await expect.element(tell).toHaveAttribute("data-quint", "mayChooseTellFamily");
  await expect.element(page.getByText("Grace can’t send these alerts yet.")).toBeVisible();
  familyAlerts = "AlertsOn";
  await refresh();
  await expect.element(tell).toBeEnabled();
  await expect.element(page.getByText(/Tells family if missed/)).toBeVisible();
  familyAlerts = "AlertsTurnedOff";
  await refresh();
  await expect.element(tell).toBeDisabled();
  await page.getByRole("button", { name: "Edit Morning walk" }).click();
  await expect.element(tell).toBeEnabled();
  await tell.click();
  await expect.element(tell).toBeDisabled();
});

// spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"
it("Nurse caregiver (CareHelper) cannot see or open the admin-only Passwords section", async () => {
  await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: {
      kind: "Connected",
      role: "CareHelper",
      areas: ["today", "circle", "calling", "media"],
      accountId: "acc_nurse",
      memberId: "nurse1",
      householdId: "household-1",
    },
    identity: { auth: { tag: "IdentitySignedIn", accountId: "acc_nurse" }, email: "nurse@example.com", providers: { google: true, email: true } },
    enclaveLayer: acceptingEnclave,
  });
  await page.getByRole("button", { name: /^People/ }).click();
  await expect.element(page.getByRole("region", { name: "How her gets help" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Join a circle" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("region", { name: "Passwords" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Unlock passwords" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Unlock with Face ID" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("region", { name: /^About/ })).not.toBeInTheDocument();
  await expect.element(page.getByRole("region", { name: "Activity log" })).not.toBeInTheDocument();
  await expect.element(page.getByText("Saved details")).not.toBeInTheDocument();

  // spec/companion/index.md, "Story: Join Margaret's circle"
  await page.getByRole("button", { name: "You — My page" }).click();
  await expect.element(page.getByRole("button", { name: "Turn on notifications" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Sign out" })).toBeVisible();
});

// spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"; spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"
it("Admin manages reminders, appointment edits, and household parity controls, and is offered no password section", async () => {
  await mountAsMargaret();
  await page.getByRole("button", { name: /^Calendar/ }).click();
  await page.getByRole("button", { name: "Add Event" }).click();
  await userEvent.type(page.getByLabelText("Event title"), "Dental Visit");
  await page.getByRole("button", { name: "Save Shared Event" }).click();
  await page.getByRole("button", { name: "Edit Appointment" }).click();
  const titleInput = page.getByLabelText("Appointment title");
  await userEvent.clear(titleInput);
  await userEvent.type(titleInput, "Dental Cleaning");
  await page.getByRole("button", { name: "Save appointment" }).click();
  await expect.element(page.getByText("Dental Cleaning")).toBeVisible();

  await page.getByRole("button", { name: "Add reminder" }).click();
  await userEvent.type(page.getByLabelText("Reminder title"), "Water the plants");
  const reminderAction = async (name: string, action: string) => {
    const button = page.getByRole("button", { name, exact: true });
    await expect.element(button).toHaveAttribute("data-story", 'spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"');
    await expect.element(button).toHaveAttribute("data-quint", action);
    await button.click();
  };
  await reminderAction("Save reminder", "createReminder");
  await expect.element(page.getByText("Water the plants").first()).toBeVisible();
  await reminderAction("Snooze", "snoozeReminder");
  await expect.element(page.getByText("Snoozed", { exact: true })).toBeVisible();
  await expect.element(page.getByText(/· Until /)).toBeVisible();
  await reminderAction("Not today", "skipReminder");
  await expect.element(page.getByText("Not today").first()).toBeVisible();
  await expect.element(page.getByText(/· Until /)).not.toBeInTheDocument();
  await reminderAction("Done", "markReminderDone");
  await expect.element(page.getByText("Done").first()).toBeVisible();
  await page.getByRole("button", { name: "Edit Water the plants" }).click();
  await userEvent.type(page.getByLabelText("Reminder title"), " today");
  await reminderAction("Save changes", "editReminder");
  await expect.element(page.getByText("Water the plants today").first()).toBeVisible();
  await reminderAction("Delete Water the plants today", "deleteReminder");
  await expect.element(page.getByText("Water the plants today")).not.toBeInTheDocument();

  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "Unlock with Face ID" }).click();
  await expect.element(page.getByRole("button", { name: "Unlock with Face ID" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("region", { name: "Passwords" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: /password/i })).not.toBeInTheDocument();

  await page.getByRole("button", { name: "Edit details" }).click();
  await userEvent.type(page.getByLabelText("Allergies"), "Penicillin");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect.element(page.getByText("Penicillin", { exact: true })).toBeVisible();
  await expect.element(page.getByLabelText("Allergies")).not.toBeInTheDocument();

  await page.getByRole("button", { name: "Add saved detail" }).click();
  await userEvent.type(page.getByLabelText("Topic"), "Favorite tea");
  await userEvent.type(page.getByLabelText("Detail"), "Chamomile");
  await page.getByRole("button", { name: "Save detail" }).click();
  await expect.element(page.getByText("Favorite tea")).toBeVisible();
  await expect.element(page.getByText("Kept for the family. Grace on her tablet does not use them yet.")).toBeVisible();
  await expect.element(page.getByText(/Tablet settings|Text size|Speech pace|What Grace remembers/)).not.toBeInTheDocument();

  await expect.element(page.getByRole("region", { name: "Documents" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /upload/i })).not.toBeInTheDocument();
});

// spec/companion/index.md, "Story: Sign Companion in before accepting a household invite"
it("PairingFlow requires signing in with a Grace account before accepting an invite and My page allows signing out", async () => {
  localStorage.clear();
  const providers = { google: true, email: true };
  const testIdentityLayer = Layer.succeed(CompanionIdentityClient, {
    fetchProviders: () => Effect.succeed(providers),
    fetchSession: () => Effect.succeed({ auth: { tag: "IdentitySignedOut" as const }, providers }),
    sendEmailCode: () => Effect.void,
    verifyEmailCode: (email) =>
      Effect.succeed({
        auth: { tag: "IdentitySignedIn" as const, accountId: "acc_susan_signin" },
        email,
        providers,
        accessToken: "eliza_session_browser_signin_token",
      }),
    googleSignInUrl: () => "https://api-staging.graceforseniors.com/api/auth/google/start",
    logout: () => Effect.void,
  });

  await mountCompanion({
    bridge: permissiveNativeBridge(),
    identityLayer: testIdentityLayer,
    enclaveLayer: acceptingEnclave,
  });

  await page.getByRole("button", { name: "Join a circle" }).click();
  await userEvent.type(page.getByLabelText("Invite code"), "JOIN42");
  await page.getByRole("button", { name: "Open invite" }).click();
  await page.getByRole("button", { name: "Join" }).click();
  await expect.element(page.getByText("Sign in to your Grace account before accepting this invite.")).toBeVisible();

  await userEvent.type(page.getByLabelText("Email address"), "susan@example.com");
  await page.getByRole("button", { name: "Send code" }).click();
  await userEvent.type(page.getByLabelText("6-digit code"), "654321");
  await page.getByRole("button", { name: "Verify code" }).click();

  await expect.element(page.getByRole("heading", { level: 1, name: "Margaret" })).toBeVisible();
  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "You — My page" }).click();
  await expect.element(page.getByText("Account: susan@example.com")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect.element(page.getByText(NOT_CONNECTED).first()).toBeVisible();
  localStorage.clear();
});
