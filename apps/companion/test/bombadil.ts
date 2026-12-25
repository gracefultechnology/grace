// spec/companion/index.md, "The companion app exposes three primary tabs on distinct routes"; spec/companion/index.md, "Every screen names her as this caregiver calls her, or by her first name, and never by a fixed word"; spec/companion/index.md, "Stop ink colours only the Stop sharing pill, and every control colours itself by a named token role"; spec/companion/index.md, "The join page names who invited and lists, in words, exactly the access she chose"; spec/companion/todayDigest.md, "Only her reminders and appointments enter Today, each within the care plan's detail, and a health score never does"; spec/companion/todayDigest.md, "The care plan reads On her own, With her OK or Without waiting, each with its one-line meaning, only on her page"; spec/companion/vaultManager.md, "Story: Choose who sees each of Margaret's documents and whether Grace may use it"; spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"; spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"
import { always } from "@antithesishq/bombadil";
import { extract } from "@antithesishq/bombadil/browser";

export * from "@antithesishq/bombadil/browser/defaults";

const EXPECTED_ROUTES = ["home", "calendar", "people"];
const SECRET_LEAK_PATTERN = /eliza_session_|Bearer\s+[A-Za-z0-9._-]{8,}|\bsk-[A-Za-z0-9_-]{8,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const LOCK_SCREEN_PHI_PATTERN = /\b(?:Lisinopril|Metformin|Atorvastatin|Warfarin|Insulin|SSN|\d{3}-\d{2}-\d{4}|\$\d+(?:\.\d{2})?|clinical diagnosis|MMSE|MoCA)\b/i;

function isVisible(node: Element): boolean {
  if (node.closest('[aria-hidden="true"], [inert]') !== null) return false;
  const computed = getComputedStyle(node);
  return computed.display !== "none" && computed.visibility !== "hidden" && node.getClientRects().length > 0;
}

function buttonLabelText(doc: Document, btn: HTMLButtonElement): string {
  const direct = btn.getAttribute("aria-label")?.trim() || btn.getAttribute("title")?.trim();
  if (direct) return direct;
  const refIds = btn.getAttribute("aria-labelledby")?.trim();
  if (refIds) {
    const joined = refIds
      .split(/\s+/)
      .map((ref) => doc.getElementById(ref)?.textContent?.trim() ?? "")
      .filter(Boolean)
      .join(" ");
    if (joined) return joined;
  }
  const fromLabels = btn.labels ? Array.from(btn.labels, (l) => l.textContent?.trim() ?? "").filter(Boolean).join(" ") : "";
  return fromLabels || (btn.textContent?.trim() ?? "");
}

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

const stopInkExclusiveToSafeZone = extract(({ document, window }) =>
  [...document.querySelectorAll<HTMLElement>("button, a, [role='button'], [role='tab']")]
    .filter((el) => !el.hasAttribute("data-safe-zone") && !el.closest("[data-safe-zone]"))
    .every((el) => {
      const color = window.getComputedStyle(el).backgroundColor;
      return color !== "rgb(20, 20, 20)" && color !== "oklch(0.191 0 0)";
    }),
);

const todayHasZeroDiagnosticScores = extract(({ document }) => {
  const todayRoot = document.querySelector<HTMLElement>("[data-companion-tab='today']");
  if (!todayRoot) return true;
  const text = todayRoot.textContent ?? "";
  return !/\b(?:DiagnosticScore|MMSE|MoCA|PHQ-9|GAD-7|diagnosis score|clinical score)\b/i.test(text);
});

const peopleTabShowsNoPasswords = extract(({ document }) => {
  if (document.querySelector("[data-concierge-console='true']")) return true;
  const text = document.body.textContent ?? "";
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

const domHasNoSecretTokens = extract(({ document }) =>
  !SECRET_LEAK_PATTERN.test(document.body.textContent ?? ""),
);

const visibleButtonsAllLabeled = extract(({ document }) =>
  Array.from(document.querySelectorAll("button"))
    .filter(isVisible)
    .every((button) => buttonLabelText(document, button) !== ""),
);

const noStartupErrorShown = extract(({ document }) => {
  const text = document.body.textContent ?? "";
  return !text.includes("Grace Companion ran into a problem. Try again.") && !text.includes("Grace Companion couldn’t start. Try again.");
});

const noGraceChatComposer = extract(({ document }) => {
  if (document.querySelector('section[aria-label="Grace"], textarea[aria-label="Message to Grace"]')) return false;
  return !Array.from(document.querySelectorAll("button"))
    .filter(isVisible)
    .some((button) => /\bAsk Grace\b/i.test(buttonLabelText(document, button)));
});

const singleTabRendered = extract(({ document }) => {
  const tabs = Array.from(document.querySelectorAll("[data-companion-tab]")).filter(isVisible);
  return tabs.length <= 1;
});

const lockScreenPreviewZeroPhi = extract(({ document }) => {
  const previews = Array.from(document.querySelectorAll<HTMLElement>('[data-lock-screen-preview="true"]'));
  return previews.every((el) => !LOCK_SCREEN_PHI_PATTERN.test(el.textContent ?? ""));
});

const vaultSwitchesHiddenWhileLocked = extract(({ document }) => {
  const peopleRoot = document.querySelector<HTMLElement>("[data-companion-tab='vault-circle']");
  if (!peopleRoot) return true;
  const unlocked = (peopleRoot.textContent ?? "").includes("Unlocked");
  if (unlocked) return true;
  const docSwitches = Array.from(peopleRoot.querySelectorAll<HTMLElement>('[role="checkbox"], input[type="checkbox"]')).filter((el) => {
    const label = el.getAttribute("aria-label") ?? "";
    return label === "Family can see it" || label.startsWith("Grace can use it to help");
  });
  return docSwitches.length === 0;
});

const calendarNeverShowsRawEnums = extract(({ document }) => {
  const calRoot = document.querySelector<HTMLElement>("[data-companion-tab='calendar']");
  if (!calRoot) return true;
  const text = calRoot.textContent ?? "";
  return !/\b(?:FamilyDrives|CarService|OnMyOwn|NotChosen|GraceWillTell|SheSawIt)\b/.test(text);
});

const coSignNeverShowsRawVendorEnums = extract(({ document }) => {
  const dialogs = Array.from(document.querySelectorAll<HTMLElement>("[role='dialog']"));
  return dialogs.every((dialog) => {
    const text = dialog.textContent ?? "";
    return !/\b(?:KrogerCart|InstacartList|MealSite|YardWork)\b/.test(text);
  });
});

const callOverlayIsFullScreenWhenExpanded = extract(({ document, window }) => {
  const overlay = document.querySelector<HTMLElement>("[data-call-overlay='fullscreen']");
  if (!overlay) return true;
  return window.getComputedStyle(overlay).position === "fixed";
});

const sendMediaUsesUsSpelling = extract(({ document }) => {
  const text = document.body.textContent ?? "";
  return !/\bfavourite\b/i.test(text);
});

export const threeTabsHaveDistinctRoutes = always(() => threeTabsDistinct.current);
export const herNameIsNeverAFixedWord = always(() => namesHerWithoutAFixedWord.current);
export const stopInkReservedForStopSafeZoneOnly = always(() => stopInkExclusiveToSafeZone.current);
export const todayDigestNeverShowsDiagnosticScores = always(() => todayHasZeroDiagnosticScores.current);
export const peopleTabNeverShowsPasswords = always(() => peopleTabShowsNoPasswords.current);
export const joinNeverSaysWhenYouNeedHelp = always(() => joinPageNeverSaysWhenYouNeedHelp.current);
export const carePlanAppearsOnlyOnHerPage = always(() => carePlanOnlyOnHerPage.current);
export const noSecretTokenLeakInDom = always(() => domHasNoSecretTokens.current);
export const allVisibleButtonsLabeled = always(() => visibleButtonsAllLabeled.current);
export const noBootFailure = always(() => noStartupErrorShown.current);
export const noGraceChatEntryOnCompanion = always(() => noGraceChatComposer.current);
export const singleActiveCompanionTab = always(() => singleTabRendered.current);
export const lockScreenAndPushZeroPhi = always(() => lockScreenPreviewZeroPhi.current);
export const vaultSwitchesLockedWhenAttestationFails = always(() => vaultSwitchesHiddenWhileLocked.current);
export const calendarUsesPlainLanguage = always(() => calendarNeverShowsRawEnums.current);
export const coSignUsesPlainVendorLabels = always(() => coSignNeverShowsRawVendorEnums.current);
export const callOverlayRendersFullScreen = always(() => callOverlayIsFullScreenWhenExpanded.current);
export const sendMediaUsesAmericanSpelling = always(() => sendMediaUsesUsSpelling.current);
