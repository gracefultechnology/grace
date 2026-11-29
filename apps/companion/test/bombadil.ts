// spec/companion/index.md, "The companion app exposes the five locked primary tabs on distinct routes"; spec/companion/index.md, "Headers display the senior's chosen name and never hardcode Mum"; spec/companion/index.md, "Ink black #141414 is reserved exclusively for Stop and Emergency Cancel"; spec/companion/todayDigest.md, "Only non-diagnostic wellness rhythm entries enter the Today timeline"
import { always } from "@antithesishq/bombadil";
import { extract } from "@antithesishq/bombadil/browser";

export * from "@antithesishq/bombadil/browser/defaults";

const EXPECTED_ROUTES = ["today", "calendar", "services", "help-screen", "vault-circle"];

const fiveTabsDistinct = extract(({ document }) => {
  const buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("nav[aria-label='Companion navigation'] button[data-route]"),
  );
  if (buttons.length !== EXPECTED_ROUTES.length) return false;
  const routes = buttons.map((button) => button.dataset.route ?? "");
  return routes.every((route, idx) => route === EXPECTED_ROUTES[idx]) && new Set(routes).size === 5;
});

const headerUsesDynamicName = extract(({ document }) => {
  const heading = document.querySelector<HTMLElement>("[data-companion-header] h1");
  if (!heading) return false;
  const text = (heading.textContent ?? "").trim();
  return text.length > 0 && !/\bMum\b/i.test(text);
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

export const fiveLockedTabsHaveDistinctRoutes = always(() => fiveTabsDistinct.current);
export const headerNeverHardcodesMum = always(() => headerUsesDynamicName.current);
export const stopInkReservedForStopSafeZoneOnly = always(() => stopInkExclusiveToSafeZone.current);
export const todayDigestNeverShowsDiagnosticScores = always(() => todayHasZeroDiagnosticScores.current);
