// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/todayDigest.md, "Story: Follow the senior's daily rhythm without clinical diagnoses"; spec/companion/sharedCalendar.md, "Story: Share events with Tell Senior announcements, transport inference and delivery receipts"; spec/companion/servicesHub.md, "Story: Enforce caregiver co-sign above spend thresholds and protect home-service addresses"; spec/companion/remoteHelp.md, "Story: Help on her screen from my phone only as far as I am allowed"; spec/companion/vaultManager.md, "Story: Gate all vault operations on biometrics and device attestation while isolating raw secrets"; spec/companion/notifications.md, "Story: Route four alert tiers with zero marketing spam and zero PHI on push relays"
import { Effect, Layer } from "effect";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { App, createCompanionRuntime, primeCompanion } from "../src/App.tsx";
import {
  NotificationsMachine,
  RemoteHelpMachine,
  ServicesHubMachine,
  SharedCalendarMachine,
  TodayDigestMachine,
  VaultManagerMachine,
  type CompanionOptions,
} from "../src/companion.vibe";
import { sentBy } from "../src/actors.auth.vibe";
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
        actionCode: "vault_password_sealed",
        timestampIso: "2026-11-29T12:00:00Z",
        prevHashHex: "",
        entryHashHex: "",
      },
    ]),
  changeCarePlan: () => Effect.void,
  resolveEmergency: () => Effect.void,
  openBreakGlass: () => Effect.void,
});

function shareScreenWithHelp(runtime: Awaited<ReturnType<typeof mountCompanion>>) {
  return runtime.runPromise(
    Effect.flatMap(RemoteHelpMachine, (m) =>
      Effect.all([
        m.send({ type: "syncMyAccess", role: "PrimaryCaregiver", level: "HelpOnScreen" }, sentBy("CompanionHost")),
        m.send({ type: "observeShare", phase: "LiveScreenSession" }, sentBy("CompanionHost")),
      ]),
    ),
  );
}

async function mountCompanion(options: CompanionOptions = {}) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const runtime = createCompanionRuntime(options);
  const root = createRoot(container);
  root.render(<App companion={await primeCompanion(runtime)} />);
  onTestFinished(async () => {
    root.unmount();
    container.remove();
    await runtime.dispose();
  });
  return runtime;
}

it(`A fresh launch invents nothing (spec/companion/index.md, "Headers display the senior's chosen name and never hardcode Mum")`, async () => {
  const runtime = await mountCompanion();
  await expect.element(page.getByRole("heading", { level: 1 })).toHaveTextContent("Care recipient");

  const shown: string[] = [];
  for (const tab of [/^Home/, /^Calendar/, /^People/]) {
    await page.getByRole("button", { name: tab }).click();
    await expect.element(page.getByText(NOT_CONNECTED).first()).toBeVisible();
    shown.push(document.body.textContent ?? "");
  }
  expect(shown.join(" ")).not.toMatch(/Margaret|\$\d|Cardiology|Lisinopril|Needs help|Utility|Online|Standby|Riverside|\d+%/);

  await page.getByRole("button", { name: "Unlock Vault" }).click();
  await expect.element(page.getByText(NOT_CONNECTED).nth(1)).toBeVisible();
  const vault = await runtime.runPromise(Effect.flatMap(VaultManagerMachine, (m) => m.get()));
  expect(vault).toMatchObject({ attestation: "AttestationPending", biometricUnlocked: false, vaultSessionActive: false });
});

it('A browser build refuses (spec/companion/vaultManager.md, "Biometric unlock and verified attestation gate every vault session and password mutation")', async () => {
  const runtime = await mountCompanion({ session: connectedAs("PrimaryCaregiver") });
  const unavailable = page.getByText("This isn't available on this device.");
  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "Unlock Vault" }).click();
  await expect.element(unavailable).toBeVisible();
  await shareScreenWithHelp(runtime);
  await page.getByRole("button", { name: /^Home/ }).click();
  await page.getByRole("button", { name: "Take Control" }).click();
  await expect.element(unavailable).toBeVisible();
  await page.getByRole("switch", { name: "Quiet hours" }).click();
  await expect.element(unavailable.nth(1)).toBeVisible();
});

it('Exercises all 3 companion tabs end to end (spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent")', async () => {
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: acceptingEnclave,
  });
  const header = page.getByRole("heading", { level: 1 });
  await expect.element(header).toHaveTextContent("Care recipient");

  const navButtons = document.querySelectorAll<HTMLButtonElement>("nav[aria-label='Companion navigation'] button[data-route]");
  expect(Array.from(navButtons).map((btn) => btn.dataset.route)).toEqual(["home", "calendar", "people"]);

  await expect.element(page.getByText("No report from this tablet yet.")).toBeVisible();
  expect(document.body.textContent).not.toMatch(/\d%|Offline|ago/);
  await runtime.runPromise(
    Effect.flatMap(TodayDigestMachine, (m) =>
      Effect.all([
        m.send({ type: "renameSeniorProfile", nextName: "Arthur" }, sentBy("SeniorOwner")),
        m.send({ type: "changeCarePlanMode", nextMode: "Collaborative" }, sentBy("SeniorOwner")),
        m.send(
          { type: "updateTabletHealth", batteryPct: 62, wifi: "WifiConnected", lastSeenMin: 5, graceTalkMin: 0, stuckTask: "StuckWebsitePrompt" },
          sentBy("TabletHost"),
        ),
      ]),
    ),
  );
  await expect.element(header).toHaveTextContent("Arthur");
  await expect.element(page.getByText("Needs help")).toBeVisible();
  await expect.element(page.getByText("62%")).toBeVisible();
  await expect.element(page.getByRole("switch", { name: "Activity sharing" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Dismiss" })).not.toBeInTheDocument();

  await runtime.runPromise(
    Effect.flatMap(ServicesHubMachine, (m) => m.send({ type: "setVendorConfigured", domain: "BillPayment", on: true }, sentBy("ConciergeEngine"))),
  );
  const carePlanGroup = page.getByRole("radiogroup", { name: "Care Plan Mode" });
  await expect.element(carePlanGroup).toBeVisible();
  expect(carePlanGroup.element().scrollWidth).toBeLessThanOrEqual(carePlanGroup.element().clientWidth);
  await page.getByRole("button", { name: "Bill Pay" }).click();
  await expect.element(page.getByText("Requested")).toBeVisible();
  await runtime.runPromise(
    Effect.flatMap(ServicesHubMachine, (m) => m.send({ type: "presentQuote", quotedCents: 14500, itemCount: 2 }, sentBy("ConciergeEngine"))),
  );
  await expect.element(page.getByText("$145.00")).toBeVisible();
  await page.getByRole("button", { name: "Decline" }).click();
  await expect.element(page.getByText("Declined")).toBeVisible();

  const quietSwitch = page.getByRole("switch", { name: "Quiet hours" });
  expect(quietSwitch.element().closest("label")!.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  await quietSwitch.click();
  await expect.element(quietSwitch).toBeChecked();
  const notifyAfterQuiet = await runtime.runPromise(Effect.flatMap(NotificationsMachine, (m) => m.get()));
  expect(notifyAfterQuiet.quietHoursActive).toBe(true);

  await page.getByRole("radio", { name: "Independent" }).click();
  await expect.element(page.getByRole("radio", { name: "Managed Care" })).toBeDisabled();

  await page.getByRole("button", { name: /^Calendar/ }).click();
  await page.getByRole("button", { name: "Add Event" }).click();
  await expect.element(page.getByRole("checkbox", { name: "Tell Arthur" })).toBeVisible();
  expect(document.body.textContent).not.toMatch(/Riverside|Downtown Lab|Community Center|At home/);
  await userEvent.type(page.getByLabelText("Event title"), "Dr. Patel Checkup");
  await page.getByRole("button", { name: "Save Shared Event" }).click();
  await expect.element(page.getByText("Dr. Patel Checkup")).toBeVisible();
  expect(document.body.textContent).not.toMatch(/At home|Family driver|Home ·/);
  await runtime.runPromise(Effect.flatMap(SharedCalendarMachine, (m) => m.send({ type: "recordGraceDelivery" }, sentBy("GraceAssistant"))));
  await expect.element(page.getByText("Grace told Arthur")).toBeVisible();
  await page.getByRole("button", { name: "Delete Event" }).click();
  await expect.element(page.getByText("Removed: Dr. Patel Checkup")).toBeVisible();
  await runtime.runPromise(
    Effect.flatMap(SharedCalendarMachine, (m) =>
      Effect.all([
        m.send({ type: "connectExternalSync", provider: "GoogleCal", direction: "BothWays" }, sentBy("PrimaryCaregiver")),
        m.send({ type: "syncExternalItem", extId: "ext-caregiver-personal", visibility: "CaregiverPersonal" }, sentBy("PrimaryCaregiver")),
      ]),
    ),
  );
  await expect.element(page.getByText("Private Only").first()).toBeVisible();

  await page.getByRole("button", { name: /^Home/ }).click();
  await expect.element(page.getByRole("button", { name: "Take Control" })).not.toBeInTheDocument();
  await shareScreenWithHelp(runtime);
  await page.getByRole("button", { name: "Take Control" }).click();
  await expect.element(page.getByRole("button", { name: "Stop Sharing" })).toBeVisible();
  const controlling = await runtime.runPromise(Effect.flatMap(RemoteHelpMachine, (m) => m.get()));
  expect(controlling.helpMode).toBe("ActiveTakeover");
  await page.getByRole("button", { name: "Stop Sharing" }).click();
  await expect.element(page.getByRole("button", { name: "Stop Sharing" })).not.toBeInTheDocument();

  await expect.element(page.getByRole("switch", { name: "Allow Drop-In" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "End Call" })).not.toBeInTheDocument();
  await page.getByRole("button", { name: /Video Call Arthur/ }).click();
  await expect.element(page.getByText("Ringing")).toBeVisible();
  await expect.element(page.getByLabelText("Live typing message")).not.toBeInTheDocument();
  await runtime.runPromise(Effect.flatMap(RemoteHelpMachine, (m) => m.send({ type: "answerFamilyCall" }, sentBy("SeniorTablet"))));
  const sendBtn = page.getByRole("button", { name: "Send" });
  await expect.element(sendBtn).toBeDisabled();
  await userEvent.type(page.getByLabelText("Live typing message"), "Ready to help");
  await expect.element(sendBtn).toBeEnabled();
  await sendBtn.click();
  await expect.element(page.getByText(/Ready to help/)).toBeVisible();
  await page.getByRole("button", { name: /^Calendar/ }).click();
  await page.getByRole("button", { name: /^Home/ }).click();
  await expect.element(page.getByText(/Ready to help/)).toBeVisible();
  await page.getByRole("button", { name: "End Call" }).click();
  await expect.element(page.getByRole("button", { name: "End Call" })).not.toBeInTheDocument();

  await runtime.runPromise(Effect.flatMap(RemoteHelpMachine, (m) => m.send({ type: "triggerEmergencyResponse" }, sentBy("SeniorTablet"))));
  await page.getByRole("button", { name: "Request Medical Access (15 min)" }).click();
  await expect.element(page.getByText("Medical access was granted for 15 minutes. Viewing it in this app isn’t set up yet.")).toBeVisible();
  const cancelEmergencyBtn = page.getByRole("button", { name: "Cancel Emergency" });
  await expect.element(cancelEmergencyBtn).toBeVisible();
  const pillRect = cancelEmergencyBtn.element().getBoundingClientRect();
  const navRect = document.querySelector("nav[aria-label='Companion navigation']")!.getBoundingClientRect();
  expect(pillRect.bottom).toBeLessThanOrEqual(navRect.top);
  const topHits = document.elementsFromPoint(pillRect.left + pillRect.width / 2, pillRect.top + pillRect.height / 2);
  expect(topHits[0]?.closest("[data-safe-zone='emergency-cancel']")).not.toBeNull();
  await cancelEmergencyBtn.click();
  await expect.element(page.getByText("Emergency Active")).not.toBeInTheDocument();
  await expect.element(page.getByText("Standby")).not.toBeInTheDocument();

  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "Unlock Vault" }).click();
  await expect.element(page.getByText("Unlocked")).toBeVisible();

  await expect.element(page.getByText("Sharing passwords isn’t set up yet.")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Save Password" })).not.toBeInTheDocument();
  await expect.element(page.getByText("Shared with caregiver")).not.toBeInTheDocument();

  await page.getByRole("button", { name: "Scan Document" }).click();
  await expect.element(page.getByText("Scanned Document")).toBeVisible();
  await runtime.runPromise(
    Effect.flatMap(VaultManagerMachine, (m) =>
      m.send({ type: "scanDocument", docId: "doc-leak-test", ocrResult: "QuarantinedSecret" }, sentBy("PrimaryCaregiver")),
    ),
  );
  await expect.element(page.getByText("Held-Back Document")).toBeVisible();

  await page.getByRole("button", { name: "View Activity Log" }).click();
  await expect.element(page.getByText("Password saved to vault")).toBeVisible();
  await page.getByRole("button", { name: /^Home/ }).click();
  await page.getByRole("button", { name: /^People/ }).click();
  await expect.element(page.getByRole("region", { name: "Activity log" })).toBeVisible();
  await expect.element(page.getByText("No activity recorded.")).not.toBeInTheDocument();
  await page.getByRole("button", { name: "View Activity Log" }).click();
  await expect.element(page.getByText("Password saved to vault")).toBeVisible();
});

it(`Denied biometrics and reasoned deletes (spec/companion/sharedCalendar.md, "Story: Honor senior Take it off veto and require reasons when deleting another author's event")`, async () => {
  const baseBridge = permissiveNativeBridge();
  const runtime = await mountCompanion({
    session: connectedAs("PrimaryCaregiver"),
    bridge: {
      ...baseBridge,
      vault: {
        ...baseBridge.vault,
        authenticateBiometric: () => Promise.resolve({ verified: false, verifiedAtEpochSec: 0 }),
      },
    },
  });
  await shareScreenWithHelp(runtime);
  await page.getByRole("button", { name: "Take Control" }).click();
  await expect.element(page.getByText("Biometric verification was cancelled or failed")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Stop Sharing" })).not.toBeInTheDocument();
  const helpState = await runtime.runPromise(Effect.flatMap(RemoteHelpMachine, (machine) => machine.get()));
  expect(helpState.biometricVerifiedAt).toBe(-1);
  expect(helpState.helpMode).toBe("NoRemoteMode");

  await runtime.runPromise(
    Effect.flatMap(SharedCalendarMachine, (m) =>
      m.send(
        { type: "createSharedEvent", kind: "Appointment", title: "Eye Exam", knownPlace: "Riverside Clinic", tellSenior: true },
        sentBy("CaregiverEditor"),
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
