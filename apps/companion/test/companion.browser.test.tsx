// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/todayDigest.md, "Story: See at a glance whether Margaret is OK"; spec/companion/todayDigest.md, "Story: See first what needs me, and what is happening now"; spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/vaultManager.md, "Story: Choose who sees each of Margaret's documents and whether Grace may use it"; spec/companion/vaultManager.md, "Story: Read what happened in the household"
import { Effect, Layer } from "effect";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { App, createCompanionRuntime, primeCompanion } from "../src/App.tsx";
import { SharedCalendarMachine, TodayDigestMachine, VaultManagerMachine, type CompanionOptions } from "../src/companion.vibe";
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
        actionCode: "doc_switches_changed",
        timestampIso: "2026-11-29T12:00:00Z",
        prevHashHex: "",
        entryHashHex: "",
      },
    ]),
  changeCarePlan: () => Effect.void,
});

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

it(`A fresh launch invents nothing (spec/companion/index.md, "Every screen names her as this caregiver calls her, or by her first name, and never by a fixed word")`, async () => {
  const runtime = await mountCompanion();

  const shown: string[] = [];
  for (const tab of [/^Home/, /^Calendar/, /^People/]) {
    await page.getByRole("button", { name: tab }).click();
    await expect.element(page.getByText(NOT_CONNECTED).first()).toBeVisible();
    shown.push(document.body.textContent ?? "");
  }
  expect(shown.join(" ")).not.toMatch(/Margaret|Care recipient|Mum|\$\d|Cardiology|Lisinopril|Utility|Online|Riverside|\d+%/);

  await page.getByRole("button", { name: "Unlock with Face ID" }).click();
  await expect.element(page.getByText(NOT_CONNECTED).nth(1)).toBeVisible();
  const vault = await runtime.runPromise(Effect.flatMap(VaultManagerMachine, (m) => m.get()));
  expect(vault).toMatchObject({ attestation: "AttestationPending", biometricUnlocked: false, vaultSessionActive: false });
});

it('A browser build refuses (spec/companion/vaultManager.md, "Face ID on a verified phone opens the switches, and a failed attestation closes them at once")', async () => {
  await mountCompanion({ session: connectedAs("PrimaryCaregiver") });
  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "Unlock with Face ID" }).click();
  await expect.element(page.getByText("This isn't available on this device.")).toBeVisible();
});

it('Exercises all 3 companion tabs end to end (spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent")', async () => {
  const runtime = await mountCompanion({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: acceptingEnclave,
  });

  const navButtons = document.querySelectorAll<HTMLButtonElement>("nav[aria-label='Companion navigation'] button[data-route]");
  expect(Array.from(navButtons).map((btn) => btn.dataset.route)).toEqual(["home", "calendar", "people"]);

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
  await expect.element(page.getByRole("heading", { name: "Margaret" })).toBeVisible();
  await expect.element(page.getByText("Stuck on a sign-in page")).toBeVisible();
  await expect.element(page.getByText(/Battery low/)).toBeVisible();
  await expect.element(page.getByText("Nothing needs you")).not.toBeInTheDocument();
  await runtime.runPromise(Effect.flatMap(TodayDigestMachine, (m) => m.send({ type: "tabletWentOffline" }, sentBy("CloudRelay"))));
  await expect.element(page.getByText(/Offline since 9:05 AM · nothing after that is known/)).toBeVisible();
  expect(document.body.textContent).not.toMatch(/Battery low/);

  await page.getByRole("button", { name: /^Calendar/ }).click();
  await page.getByRole("button", { name: "Add Event" }).click();
  await expect.element(page.getByRole("checkbox", { name: "Grace tells Margaret" })).toBeVisible();
  await userEvent.type(page.getByLabelText("Event title"), "Dr. Patel Checkup");
  await page.getByRole("button", { name: "Save Shared Event" }).click();
  await expect.element(page.getByText("Dr. Patel Checkup")).toBeVisible();
  await expect.element(page.getByText("Grace will tell Margaret")).toBeVisible();
  await runtime.runPromise(Effect.flatMap(SharedCalendarMachine, (m) => m.send({ type: "sheSawIt", atMin: 610 }, sentBy("SeniorOwner"))));
  await expect.element(page.getByText("Margaret saw it")).toBeVisible();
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

  await runtime.runPromise(
    Effect.flatMap(VaultManagerMachine, (m) =>
      Effect.all([
        m.send({ type: "documentListed", docId: "insurance-card", status: "ExtractedUnverified" }, sentBy("EnclaveRelay")),
        m.send({ type: "documentChecked", docId: "insurance-card" }, sentBy("EnclaveRelay")),
      ]),
    ),
  );
  await page.getByRole("button", { name: /^People/ }).click();
  await page.getByRole("button", { name: "View Activity Log" }).click();
  await expect.element(page.getByText("Document sharing changed")).toBeVisible();
  await page.getByRole("button", { name: "Unlock with Face ID" }).click();
  await expect.element(page.getByText("Unlocked")).toBeVisible();
  await expect.element(page.getByText(/password/i)).not.toBeInTheDocument();
  const graceCanUse = page.getByRole("checkbox", { name: "Grace can use it to help Margaret" });
  await graceCanUse.click();
  await expect.element(graceCanUse).toBeChecked();
  const vault = await runtime.runPromise(Effect.flatMap(VaultManagerMachine, (m) => m.get()));
  expect(vault.docs).toEqual([{ docId: "insurance-card", familyCanSee: true, graceCanUse: true, status: "VerifiedDoc" }]);
});

it(`Reasoned deletes and a missing native vault (spec/companion/sharedCalendar.md, "Story: Let Margaret take anything off, and give a reason when deleting someone else's entry")`, async () => {
  const runtime = await mountCompanion({ session: connectedAs("PrimaryCaregiver"), bridge: permissiveNativeBridge() });

  await runtime.runPromise(
    Effect.flatMap(SharedCalendarMachine, (m) =>
      m.send(
        { type: "createSharedEvent", kind: "Appointment", title: "Eye Exam", place: "Main St Clinic", way: "NotChosen", graceTells: true },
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
