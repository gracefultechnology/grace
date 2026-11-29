// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/todayDigest.md, "Story: Follow the senior's daily rhythm without clinical diagnoses"; spec/companion/sharedCalendar.md, "Story: Share events with Tell Senior announcements, transport inference and delivery receipts"; spec/companion/servicesHub.md, "Story: Enforce caregiver co-sign above spend thresholds and protect home-service addresses"; spec/companion/remoteHelp.md, "Story: Launch biometric-gated remote screen sharing with live task-state sideband"; spec/companion/vaultManager.md, "Story: Gate all vault operations on biometrics and device attestation while isolating raw secrets"; spec/companion/notifications.md, "Story: Route four alert tiers with zero marketing spam and zero PHI on push relays"
import { Effect } from "effect";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { App, createCompanionRuntime, createDemoCompanionStarts } from "../src/App.tsx";
import {
  CompanionShell,
  NotificationsMachine,
  RemoteHelpMachine,
  SharedCalendarMachine,
  VaultManagerMachine,
  type CompanionRuntime,
} from "../src/companion.vibe";
import { createCompanionCryptoBackend, createCompanionNativeBridge } from "../src/nativePlugins.ts";
import "../src/main.css";

function mountCompanion() {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const runtime = createCompanionRuntime({ starts: createDemoCompanionStarts() });
  const root = createRoot(container);
  root.render(<App runtime={runtime} />);
  onTestFinished(async () => {
    root.unmount();
    container.remove();
    await runtime.dispose();
  });
  return { container, runtime };
}

function runShell<A, E>(runtime: CompanionRuntime, fn: (shell: CompanionShell.Shape) => Effect.Effect<A, E>) {
  return runtime.runPromise(Effect.flatMap(CompanionShell, fn));
}

it('Exercises all 5 companion tabs end to end (spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent")', async () => {
  const { runtime } = mountCompanion();

  const header = page.getByRole("heading", { level: 1 });
  await expect.element(header).toHaveTextContent("Margaret");

  const navButtons = document.querySelectorAll<HTMLButtonElement>("nav[aria-label='Companion navigation'] button[data-route]");
  expect(Array.from(navButtons).map((btn) => btn.dataset.route)).toEqual([
    "today",
    "calendar",
    "services",
    "help-screen",
    "vault-circle",
  ]);

  await expect.element(page.getByText("Needs help")).toBeVisible();
  await runShell(runtime, (shell) => shell.recordMedicationOutcome("missed"));
  await expect.element(page.getByText("Missed-dose alert sent")).toBeVisible();

  await page.getByRole("button", { name: /^Services/ }).click();
  await expect.element(page.getByRole("radiogroup", { name: "Care Plan Mode" })).toBeVisible();
  const carePlanGroup = page.getByRole("radiogroup", { name: "Care Plan Mode" }).element();
  expect(carePlanGroup.scrollWidth).toBeLessThanOrEqual(carePlanGroup.clientWidth);
  const coSignApproveBtn = page.getByRole("button", { name: "Co-Sign & Approve" });
  await expect.element(coSignApproveBtn).toBeDisabled();
  await page.getByRole("button", { name: /^Review items/ }).click();
  await expect.element(page.getByText("Water & Sewer (Monthly)")).toBeVisible();
  await expect.element(coSignApproveBtn).toBeEnabled();
  await coSignApproveBtn.click();
  await expect.element(page.getByText("In progress · ETA 15 min")).toBeVisible();
  await runShell(runtime, (shell) => shell.completeActiveQuote());
  await expect.element(page.getByText("Completed")).toBeVisible();

  const quietSwitch = page.getByRole("switch", { name: "Quiet hours" });
  await quietSwitch.click();
  const notifyAfterQuiet = await runtime.runPromise(Effect.flatMap(NotificationsMachine, (m) => m.get()));
  expect(notifyAfterQuiet.quietHoursActive).toBe(true);
  await quietSwitch.click();

  const nameInput = page.getByLabelText(/Display name/);
  await userEvent.clear(nameInput);
  await userEvent.type(nameInput, "Arthur");
  await page.getByRole("button", { name: "Save Name" }).click();
  await expect.element(header).toHaveTextContent("Arthur");

  await page.getByRole("button", { name: /^Calendar/ }).click();
  await page.getByRole("button", { name: "Add Event" }).click();
  await expect.element(page.getByRole("checkbox", { name: "Tell Arthur" })).toBeVisible();
  await userEvent.type(page.getByLabelText("Event title"), "Dr. Patel Checkup");
  await page.getByRole("button", { name: "Save Shared Event" }).click();
  await expect.element(page.getByText("Dr. Patel Checkup")).toBeVisible();
  await runShell(runtime, (shell) => shell.confirmGraceCalendarDelivery());
  await expect.element(page.getByText("Grace told Arthur")).toBeVisible();

  await page.getByRole("button", { name: "Delete Event" }).click();
  await expect.element(page.getByText("Removed: Dr. Patel Checkup")).toBeVisible();

  await page.getByRole("button", { name: "Connect Google Calendar" }).click();
  await runShell(runtime, (shell) =>
    shell.syncExternalCalendarItem("ext-caregiver-personal", "CaregiverPersonal"),
  );
  await expect.element(page.getByText("Private Only").first()).toBeVisible();

  await page.getByRole("button", { name: /^Help & Screen/ }).click();
  await page.getByRole("button", { name: "Take Control" }).click();
  await expect.element(page.getByText("Waiting for Arthur to approve")).toBeVisible();
  await runShell(runtime, (shell) => shell.acceptRemoteScreen());
  await runShell(runtime, (shell) => shell.toggleProtectedSurface(true));
  await expect.element(page.getByText("Protected Screen")).toBeVisible();
  await page.getByRole("button", { name: "Stop Sharing" }).click();
  await expect.element(page.getByText("Not sharing right now")).toBeVisible();

  await expect.element(page.getByRole("button", { name: "End Call" })).not.toBeInTheDocument();
  await page.getByRole("button", { name: /Video Call Arthur/ }).click();
  await runShell(runtime, (shell) => shell.answerTrustedCall());
  const rttInput = page.getByLabelText("Live typing message");
  const sendBtn = page.getByRole("button", { name: "Send" });
  await expect.element(sendBtn).toBeDisabled();
  await userEvent.type(rttInput, "Ready to help");
  await expect.element(sendBtn).toBeEnabled();
  await sendBtn.click();
  await expect.element(page.getByText(/Ready to help/)).toBeVisible();
  await page.getByRole("button", { name: "End Call" }).click();
  await expect.element(page.getByRole("button", { name: "End Call" })).not.toBeInTheDocument();

  await runShell(runtime, (shell) => shell.triggerEmergencySos());
  await page.getByRole("button", { name: "View Medical Info (15 min)" }).click();
  await expect.element(page.getByText("Medical info only — passwords and billing stay locked.")).toBeVisible();
  const breakGlassSnap = await runShell(runtime, (shell) => shell.snapshot());
  expect(breakGlassSnap.breakGlass.readEmergencyMedical).toBe(true);
  expect(breakGlassSnap.breakGlass.accessPasswordVault).toBe(false);
  expect(breakGlassSnap.breakGlass.executeBillPay).toBe(false);
  const cancelEmergencyBtn = page.getByRole("button", { name: "Cancel Emergency" });
  await expect.element(cancelEmergencyBtn).toBeVisible();
  const pillRect = cancelEmergencyBtn.element().getBoundingClientRect();
  const navRect = document.querySelector("nav[aria-label='Companion navigation']")!.getBoundingClientRect();
  expect(pillRect.bottom).toBeLessThanOrEqual(navRect.top);
  const topHits = document.elementsFromPoint(pillRect.left + pillRect.width / 2, pillRect.top + pillRect.height / 2);
  expect(topHits[0]?.closest("[data-safe-zone='emergency-cancel']")).not.toBeNull();
  await cancelEmergencyBtn.click();
  await expect.element(page.getByText("Standby")).toBeVisible();

  await page.getByRole("button", { name: /^Vault & Circle/ }).click();
  await expect.element(page.getByRole("button", { name: "Unlock Vault" })).toBeVisible();
  await expect.element(page.getByRole("radio", { name: "Full Access" })).not.toBeInTheDocument();
  await page.getByRole("button", { name: "Unlock Vault" }).click();
  await expect.element(page.getByText("Unlocked")).toBeVisible();

  await page.getByRole("radio", { name: "Full Access" }).click();
  await page.getByRole("radio", { name: "Autofill Only" }).click();

  await userEvent.type(page.getByLabelText("Password"), "top-secret-password");
  await page.getByRole("button", { name: "Save Password" }).click();
  await expect.element(page.getByText("Utility Portal")).toBeVisible();

  await page.getByRole("button", { name: "Remove Access" }).click();
  const vaultAfterRevoke = await runtime.runPromise(Effect.flatMap(VaultManagerMachine, (m) => m.get()));
  expect(vaultAfterRevoke.item.needsRotation).toBe(true);
  await userEvent.type(page.getByLabelText("New password for Utility Portal"), "fresh-rotated-pass-99");
  await page.getByRole("button", { name: "Update Password" }).click();
  const vaultAfterRotate = await runtime.runPromise(Effect.flatMap(VaultManagerMachine, (m) => m.get()));
  expect(vaultAfterRotate.item.needsRotation).toBe(false);

  await page.getByRole("button", { name: "Account Recovery (72h)" }).click();
  await page.getByRole("button", { name: "Start 72-Hour Recovery" }).click();
  await runShell(runtime, (shell) => shell.advanceShamirClock(24));
  await page.getByRole("button", { name: "Cancel Recovery" }).click();
  await expect.element(page.getByText("Cancelled")).toBeVisible();

  await runShell(runtime, (shell) =>
    shell.scanVaultDocument("doc-leak-test", "Bank Password: BlueHorse99 PIN: 4829"),
  );
  await expect.element(page.getByText("Held-Back Document")).toBeVisible();
  const vaultAfterLeak = await runtime.runPromise(Effect.flatMap(VaultManagerMachine, (m) => m.get()));
  expect(vaultAfterLeak.doc.ocrStatus).toBe("QuarantinedSecret");

  await page.getByRole("button", { name: "View Activity Log" }).click();
  await expect.element(page.getByText("Verified", { exact: true })).toBeVisible();
});

it("Mounts owned runtime with >= 44px touch targets, requires reason when deleting another author's event, and blocks denied biometric step-up", async () => {
  const ownedContainer = document.createElement("div");
  document.body.appendChild(ownedContainer);
  const ownedRoot = createRoot(ownedContainer);
  ownedRoot.render(<App />);
  onTestFinished(() => {
    ownedRoot.unmount();
    ownedContainer.remove();
  });
  await expect.element(page.getByRole("heading", { level: 1 })).toHaveTextContent("Margaret");
  const switchLabel = page.getByText("Activity sharing").element().closest("label");
  expect(switchLabel).not.toBeNull();
  expect(switchLabel!.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  ownedRoot.unmount();
  ownedContainer.remove();

  const baseBridge = createCompanionNativeBridge(false);
  const deniedRuntime = createCompanionRuntime({
    starts: createDemoCompanionStarts(),
    bridge: {
      ...baseBridge,
      vault: {
        ...baseBridge.vault,
        authenticateBiometric: () => Promise.resolve({ verified: false, verifiedAtEpochSec: 0 }),
      },
    },
  });
  const deniedContainer = document.createElement("div");
  document.body.appendChild(deniedContainer);
  const deniedRoot = createRoot(deniedContainer);
  deniedRoot.render(<App runtime={deniedRuntime} initialTab="HelpScreenTab" />);
  onTestFinished(async () => {
    deniedRoot.unmount();
    deniedContainer.remove();
    await deniedRuntime.dispose();
  });
  await expect.element(page.getByRole("button", { name: "Take Control" })).toBeVisible();
  await page.getByRole("button", { name: "Take Control" }).click();
  await expect.element(page.getByText("Biometric verification was cancelled or failed")).toBeVisible();
  await expect.element(page.getByText("Not sharing right now")).toBeVisible();
  const helpState = await deniedRuntime.runPromise(Effect.flatMap(RemoteHelpMachine, (machine) => machine.get()));
  expect(helpState.biometricVerifiedAt).toBe(-1);
  expect(helpState.remotePhase).toBe("IdleHelp");

  await runShell(deniedRuntime, (shell) =>
    shell.createCalendarEvent({
      kind: "Appointment",
      title: "Eye Exam",
      knownPlace: "Riverside Clinic",
      tellSenior: true,
      by: "CaregiverEditor",
    }),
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
  const calState = await deniedRuntime.runPromise(Effect.flatMap(SharedCalendarMachine, (m) => m.get()));
  expect(calState.phase).toBe("DeletedEvent");
  expect(calState.deleteReason).toBe("Clinic moved visit to Friday");

  const missingNativeBackend = createCompanionCryptoBackend(createCompanionNativeBridge(true));
  await expect(missingNativeBackend.kdf("secret", new Uint8Array(16))).rejects.toThrow(
    /Native plugin GraceVault is unavailable/,
  );
});
