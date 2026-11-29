// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/todayDigest.md, "Story: Follow the senior's daily rhythm without clinical diagnoses"; spec/companion/sharedCalendar.md, "Story: Share events with Tell Senior announcements, transport inference and delivery receipts"; spec/companion/servicesHub.md, "Story: Enforce caregiver co-sign above spend thresholds and protect home-service addresses"; spec/companion/remoteHelp.md, "Story: Launch biometric-gated remote screen sharing with live task-state sideband"; spec/companion/vaultManager.md, "Story: Gate all vault operations on biometrics and device attestation while isolating raw secrets"; spec/companion/notifications.md, "Story: Route four alert tiers with zero marketing spam and zero PHI on push relays"
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { App, createCompanionRuntime, createDemoCompanionStarts } from "../src/App.tsx";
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

it('Exercises all 5 companion tabs end to end (spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent")', async () => {
  mountCompanion();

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

  await expect.element(page.getByText("Stuck Alert")).toBeVisible();
  await expect.element(page.getByText("Zero PHI Relay")).toBeVisible();
  await page.getByRole("button", { name: "Trigger Missed-Dose Alert" }).click();
  await expect.element(page.getByText("Missed-Dose Alert Sent")).toBeVisible();

  await page.getByRole("button", { name: /^Services/ }).click();
  const coSignApproveBtn = page.getByRole("button", { name: "Co-Sign & Approve" });
  await expect.element(coSignApproveBtn).toBeDisabled();
  await page.getByRole("button", { name: "Inspect Quote" }).click();
  await expect.element(coSignApproveBtn).toBeEnabled();
  await coSignApproveBtn.click();
  await expect.element(page.getByText("ApprovedExecution")).toBeVisible();
  await page.getByRole("button", { name: "Dispatch Concierge" }).click();
  await page.getByRole("button", { name: "Complete Service" }).click();
  await expect.element(page.getByText("CompletedService")).toBeVisible();

  const nameInput = page.getByLabelText(/Senior display name/);
  await userEvent.clear(nameInput);
  await userEvent.type(nameInput, "Arthur");
  await page.getByRole("button", { name: "Save Name" }).click();
  await expect.element(header).toHaveTextContent("Arthur");

  await page.getByRole("button", { name: /^Calendar/ }).click();
  await expect.element(page.getByRole("checkbox", { name: "Tell Arthur" })).toBeVisible();
  await userEvent.type(page.getByLabelText("Event title"), "Dr. Patel Checkup");
  await page.getByRole("button", { name: "Add Shared Event" }).click();
  await expect.element(page.getByText("Dr. Patel Checkup")).toBeVisible();
  await page.getByRole("button", { name: "Confirm Grace Told Arthur" }).click();
  await expect.element(page.getByText("Receipt: ReceiptToldConfirmed")).toBeVisible();

  await page.getByRole("button", { name: "Delete Event" }).click();
  const confirmDelete = page.getByRole("button", { name: "Confirm Delete" });
  await expect.element(confirmDelete).toBeDisabled();
  await userEvent.type(page.getByLabelText("Reason for removal"), "Clinic moved visit to Friday");
  await expect.element(confirmDelete).toBeEnabled();
  await confirmDelete.click();
  await expect.element(page.getByText("Reason: Clinic moved visit to Friday")).toBeVisible();

  await page.getByRole("button", { name: "Connect Google Calendar" }).click();
  await page.getByRole("button", { name: "Test Personal Caregiver Event" }).click();
  await expect.element(page.getByText("Private Only")).toBeVisible();

  await page.getByRole("button", { name: /^Help & Screen/ }).click();
  await page.getByRole("button", { name: "Active Takeover" }).click();
  await expect.element(page.getByText("Biometric Step-Up Required")).toBeVisible();
  await page.getByRole("button", { name: "Verify Biometrics & Continue" }).click();
  await page.getByRole("button", { name: /Approve on Arthur/ }).click();
  await expect.element(page.getByText("Simulate FLAG_SECURE")).toBeVisible();
  await page.getByRole("button", { name: "Simulate FLAG_SECURE" }).click();
  await expect.element(page.getByText("Protected Screen")).toBeVisible();
  await page.getByRole("button", { name: "Stop Sharing" }).click();
  await expect.element(page.getByText("No active screen share")).toBeVisible();

  await userEvent.type(page.getByLabelText("Real-time text message"), "Ready to help");
  await page.getByRole("button", { name: "Send RTT" }).click();
  await expect.element(page.getByText(/Ready to help/)).toBeVisible();

  await page.getByRole("button", { name: "Trigger Emergency SOS" }).click();
  await page.getByRole("button", { name: "Open 15m Medical Break-Glass" }).click();
  await expect.element(page.getByText("Password Vault: HARD DENIED")).toBeVisible();
  await expect.element(page.getByText("Bill Pay / Finance: HARD DENIED")).toBeVisible();
  await page.getByRole("button", { name: "Cancel Emergency" }).click();
  await expect.element(page.getByText("SosIdle")).toBeVisible();

  await page.getByRole("button", { name: /^Vault & Circle/ }).click();
  await page.getByRole("button", { name: "Biometric Unlock" }).click();
  await expect.element(page.getByText("Unlocked")).toBeVisible();

  await page.getByRole("radio", { name: "Senior Full" }).click();
  await page.getByRole("radio", { name: "Autofill Only" }).click();

  await userEvent.type(page.getByLabelText("Credential secret"), "top-secret-password");
  await page.getByRole("button", { name: "Seal Credential" }).click();
  await expect.element(page.getByText("Utility Portal")).toBeVisible();

  await page.getByRole("button", { name: "Revoke & Rotate KEK" }).click();
  await expect.element(page.getByText("Needs rotation")).toBeVisible();
  await page.getByRole("button", { name: "Rotate Utility Portal" }).click();

  await page.getByRole("button", { name: "Initiate 72h Recovery" }).click();
  await page.getByRole("button", { name: "Instant Veto Recovery" }).click();
  await expect.element(page.getByText(/RecoveryVetoed/)).toBeVisible();

  await page.getByRole("button", { name: "Test Secret-Leak Quarantine" }).click();
  await expect.element(page.getByText("Quarantined secret")).toBeVisible();

  await page.getByRole("button", { name: /Inspect Audit Log/ }).click();
  await expect.element(page.getByText("SHA-256 Chain Verified")).toBeVisible();
});
