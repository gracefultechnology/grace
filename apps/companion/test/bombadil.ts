// spec/companion/index.md, "The companion app exposes three primary tabs on distinct routes"; spec/companion/index.md, "Every screen names her as this caregiver calls her, or by her first name, and never by a fixed word"; spec/companion/index.md, "Stop ink colours only the Stop sharing pill, and every control colours itself by a named token role"; spec/companion/todayDigest.md, "Only her reminders and appointments enter Today, each within the care plan's detail, and a health score never does"
import { always } from "@antithesishq/bombadil";
import { extract } from "@antithesishq/bombadil/browser";

export * from "@antithesishq/bombadil/browser/defaults";

const EXPECTED_ROUTES = ["home", "calendar", "people"];

const threeTabsDistinct = extract(({ document }) => {
  const buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("nav[aria-label='Companion navigation'] button[data-route]"),
  );
  if (buttons.length !== EXPECTED_ROUTES.length) return false;
  const routes = buttons.map((button) => button.dataset.route ?? "");
  return routes.every((route, idx) => route === EXPECTED_ROUTES[idx]) && new Set(routes).size === EXPECTED_ROUTES.length;
});

const namesHerWithoutAFixedWord = extract(({ document }) => {
  const text = document.body.textContent ?? "";
  return !/\bMum\b|Care recipient/i.test(text);
});

const stopInkExclusiveToSafeZone = extract(({ document, window }) => {
  const controls = Array.from(
    document.querySelectorAll<HTMLElement>("button, a, [role='button'], [role='tab']"),
  );
  for (const control of controls) {
    if (control.hasAttribute("data-safe-zone") || control.closest("[data-safe-zone]")) continue;
    const bg = window.getComputedStyle(control).backgroundColor;
    if (bg === "rgb(20, 20, 20)" || bg === "oklch(0.191 0 0)") return false;
  }
  return true;
});

const todayHasZeroDiagnosticScores = extract(({ document }) => {
  const todayRoot = document.querySelector<HTMLElement>("[data-companion-tab='today']");
  if (!todayRoot) return true;
  const text = todayRoot.textContent ?? "";
  return !/\b(?:DiagnosticScore|MMSE|MoCA|PHQ-9|GAD-7|diagnosis score|clinical score)\b/i.test(text);
});

export const threeTabsHaveDistinctRoutes = always(() => threeTabsDistinct.current);
export const herNameIsNeverAFixedWord = always(() => namesHerWithoutAFixedWord.current);
export const stopInkReservedForStopSafeZoneOnly = always(() => stopInkExclusiveToSafeZone.current);
export const todayDigestNeverShowsDiagnosticScores = always(() => todayHasZeroDiagnosticScores.current);
