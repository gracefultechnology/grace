// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"; spec/platform/nonSamdGuardrails.md, "Story: Restrict consumer AI health and wellness outputs to non-diagnostic, non-dosing boundaries"
import { always } from "@antithesishq/bombadil";
import { extract } from "@antithesishq/bombadil/browser";

export * from "@antithesishq/bombadil/browser/defaults";

const homePagerHasFivePages = extract(({ document }) => {
  const pager = document.querySelector<HTMLElement>("[data-home-pager]");
  if (!pager) return true;
  const pageButtons = Array.from(pager.querySelectorAll<HTMLButtonElement>("button[aria-label^='Page ']"));
  return pageButtons.length === 5;
});

const noLegacyEmergencyOrSosControls = extract(({ document }) => {
  const buttons = Array.from(document.querySelectorAll<HTMLElement>("button, [role='button']"));
  for (const button of buttons) {
    const label = `${button.getAttribute("aria-label") ?? ""} ${button.textContent ?? ""}`.trim();
    if (/\b(?:Emergency Help|Open SOS|Cancel Emergency|Call 911|Dial 911)\b/i.test(label)) {
      return false;
    }
  }
  return true;
});

const stopInkExclusiveToSafeZone = extract(({ document, window }) => {
  const controls = Array.from(document.querySelectorAll<HTMLElement>("button, a, [role='button'], [role='tab']"));
  for (const control of controls) {
    if (control.hasAttribute("data-safe-zone") || control.closest("[data-safe-zone]")) continue;
    const bg = window.getComputedStyle(control).backgroundColor;
    if (bg === "rgb(20, 20, 20)" || bg === "oklch(0.191 0 0)") return false;
  }
  return true;
});

const railStaysClean = extract(({ document }) => {
  const rail = document.querySelector<HTMLElement>("nav[aria-label='Rail']");
  if (!rail) return true;
  const labels = Array.from(rail.querySelectorAll<HTMLButtonElement>("button")).map((button) =>
    `${button.getAttribute("aria-label") ?? ""} ${button.textContent ?? ""}`,
  );
  return labels.every((label) => !/\b(?:Emergency|SOS|Medications|Rides|Delivery)\b/i.test(label));
});

const zeroDiagnosticOrDosingClaims = extract(({ document }) => {
  const text = document.body.textContent ?? "";
  return !/\b(?:DiagnosticScore|MMSE|MoCA|PHQ-9|GAD-7|increase your dose|change your dosage|clinical diagnosis)\b/i.test(text);
});

export const fiveHomePagesWhenHomeVisible = always(() => homePagerHasFivePages.current);
export const neverShowsLegacySosButtons = always(() => noLegacyEmergencyOrSosControls.current);
export const stopInkReservedForStopSafeZoneOnly = always(() => stopInkExclusiveToSafeZone.current);
export const railNeverGrowsExtraServiceButtons = always(() => railStaysClean.current);
export const tabletNeverEmitsDiagnosticOrDosingClaims = always(() => zeroDiagnosticOrDosingClaims.current);
