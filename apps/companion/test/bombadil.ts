// spec/companion/index.md, "The companion app exposes three primary tabs on distinct routes"; spec/companion/index.md, "Every screen names her as this caregiver calls her, or by her first name, and never by a fixed word"; spec/companion/index.md, "Stop ink colours only the Stop sharing pill, and every control colours itself by a named token role"; spec/companion/index.md, "The join page names who invited and lists, in words, exactly the access she chose"; spec/companion/todayDigest.md, "Only her reminders and appointments enter Today, each within the care plan's detail, and a health score never does"; spec/companion/todayDigest.md, "The care plan reads Independent, Together or Managed, each with its one-line meaning, only on her page"; spec/companion/vaultManager.md, "Story: Choose who sees each of Margaret's documents and whether Grace may use it"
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

const peopleTabShowsNoPasswords = extract(({ document }) => {
  const peopleRoot = document.querySelector<HTMLElement>("[data-companion-tab='vault-circle']");
  if (!peopleRoot) return true;
  const text = peopleRoot.textContent ?? "";
  return !/\bpassword\b/i.test(text);
});

const joinPageNeverSaysWhenYouNeedHelp = extract(({ document }) => {
  const text = document.body.textContent ?? "";
  return !/when you need help/i.test(text);
});

const carePlanOnlyOnHerPage = extract(({ document }) => {
  const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-care-plan-section]"));
  return sections.every((section) => section.dataset.carePlanSection === "her-page" && section.closest("[data-companion-tab='vault-circle']") !== null);
});

export const threeTabsHaveDistinctRoutes = always(() => threeTabsDistinct.current);
export const herNameIsNeverAFixedWord = always(() => namesHerWithoutAFixedWord.current);
export const stopInkReservedForStopSafeZoneOnly = always(() => stopInkExclusiveToSafeZone.current);
export const todayDigestNeverShowsDiagnosticScores = always(() => todayHasZeroDiagnosticScores.current);
export const peopleTabNeverShowsPasswords = always(() => peopleTabShowsNoPasswords.current);
export const joinNeverSaysWhenYouNeedHelp = always(() => joinPageNeverSaysWhenYouNeedHelp.current);
export const carePlanAppearsOnlyOnHerPage = always(() => carePlanOnlyOnHerPage.current);
