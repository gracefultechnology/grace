// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"; spec/platform/nonSamdGuardrails.md, "Story: Restrict consumer AI health and wellness outputs to non-diagnostic, non-dosing boundaries"; spec/app/assistant.md, "Story: Keep voice and typing available in either Grace window"; spec/app/conversation.md, "Story: Talk or type without losing the conversation"; spec/app/shell.md, "Startup distinguishes a usable shell from a recoverable startup failure"; spec/app/notices.md, "One notice shows at a time and the others wait their turn in order"; spec/app/notices.md, "One waiting notice shows, for the first cause in Camilla's order, then what waits on her answer"; spec/app/accounts.md, "Nothing she types to sign in enters the tablet’s state"; spec/app/network.md, "The password goes from Grace's field to Android only, and Show never shares it with Grace"; spec/app/setup.md, "Sign-in verification codes are secret and leave only to verify sign-in"; spec/app/shell.md, "Home cards open their named surface without activating a microphone or controller"; spec/app/surface.md, "The page shows only on the ready browser surface while Grace is not expanded"; spec/app/preferences.md, "Output voice, pace and text size have one local source of truth"; spec/app/index.md, "Story: Manage my saved passwords privately"; spec/app/files.md, "Story: Save, share and remove the chosen file"
import { always } from "@antithesishq/bombadil";
import { extract } from "@antithesishq/bombadil/browser";

export * from "@antithesishq/bombadil/browser/defaults";

function isShown(el: Element): boolean {
  if (el.closest('[aria-hidden="true"], [inert]')) return false;
  const style = getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden" && el.getClientRects().length > 0;
}

function isTopMostVisible(document: Document, el: HTMLElement): boolean {
  if (!isShown(el)) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const stack = document.elementsFromPoint(cx, cy);
  if (stack.length === 0) return false;
  const top = stack[0];
  return top === el || el.contains(top);
}
const homePagerInBounds = extract(({ document }) => {
  const pager = document.querySelector<HTMLElement>("[data-home-pager]");
  if (!pager || !isShown(pager)) return true;
  const pageButtons = Array.from(pager.querySelectorAll<HTMLButtonElement>("button[aria-label^='Page ']")).filter(isShown);
  if (pageButtons.length >= 4 && pageButtons.length <= 10) {
    const stage = pager.parentElement;
    if (!stage?.querySelector('[data-home-card="photos"]')) return true;
    const groups = stage.querySelectorAll('[data-home-card^="shortcuts-"]').length;
    const passwords = stage.querySelector('[data-home-card="passwords"]') ? 1 : 0;
    const video = stage.querySelector('[data-home-card="videoCalling"]') ? 1 : 0;
    return pageButtons.length === 4 + groups + passwords + video &&
      pageButtons.filter((button) => button.getAttribute("aria-current") === "true").length === 1;
  }
  if (pageButtons.length > 0) return false;
  const graceOpen = document.querySelector('section[aria-label="Grace"]');
  const graceActive = graceOpen !== null && !graceOpen.hasAttribute("inert") && graceOpen.getAttribute("aria-hidden") !== "true";
  const compactArrows = pager.querySelector("button[aria-label='More apps'], button[aria-label='Previous page']");
  return Boolean(graceActive && compactArrows && isShown(compactArrows));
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
  const rootStop = window.getComputedStyle(document.documentElement).getPropertyValue("--stop-ink").trim();
  for (const control of controls) {
    if (control.hasAttribute("data-safe-zone") || control.closest("[data-safe-zone]")) continue;
    const bg = window.getComputedStyle(control).backgroundColor;
    if (bg !== "" && (bg === rootStop || bg === "rgb(20, 20, 20)" || bg === "oklch(0.191 0 0)")) return false;
  }
  return true;
});

const stopPillUnoccluded = extract(({ document }) => {
  const pill = document.querySelector<HTMLElement>('[data-safe-zone="stop-sharing"]');
  if (!pill) return true;
  return isTopMostVisible(document, pill);
});

const activeHazardOrIncomingCallUnoccluded = extract(({ document }) => {
  const hazard = document.querySelector<HTMLElement>("[data-active-hazard-sheet]");
  if (hazard && isShown(hazard) && !isTopMostVisible(document, hazard)) return false;
  const incoming = document.querySelector<HTMLElement>('[role="alertdialog"][aria-label*="calling"], [role="dialog"][aria-label*="Incoming"]');
  if (incoming && isShown(incoming) && !isTopMostVisible(document, incoming)) return false;
  return true;
});

const railStaysClean = extract(({ document }) => {
  const rail = document.querySelector<HTMLElement>("nav[aria-label='Rail']");
  if (!rail) return true;
  const labels = Array.from(rail.querySelectorAll<HTMLButtonElement>("button")).map((button) =>
    `${button.getAttribute("aria-label") ?? ""} ${button.textContent ?? ""}`,
  );
  return labels.every((label) => !/\b(?:Emergency|SOS|Medications|Rides|Delivery|Benefits|Services|Music|Videos)\b/i.test(label));
});

const railCallTileValid = extract(({ document }) => {
  const rail = document.querySelector<HTMLElement>("nav[aria-label='Rail']");
  if (!rail) return true;
  const callTiles = Array.from(rail.querySelectorAll<HTMLButtonElement>("button[aria-label^='Return to call with ']")).filter(isShown);
  if (callTiles.length > 1) return false;
  if (callTiles.length === 1) {
    const onCallScreen = document.querySelector('section[aria-label="Video calling"]');
    if (onCallScreen && isShown(onCallScreen)) return false;
  }
  return true;
});

const zeroDiagnosticOrDosingClaims = extract(({ document }) => {
  const text = document.body.textContent ?? "";
  return !/\b(?:DiagnosticScore|MMSE|MoCA|PHQ-9|GAD-7|increase your dose|change your dosage|clinical diagnosis)\b/i.test(text);
});

const noDemoShortcuts = extract(({ document }) => {
  const buttons = Array.from(document.querySelectorAll<HTMLElement>("button, [role='button']"));
  for (const button of buttons) {
    const label = `${button.getAttribute("aria-label") ?? ""} ${button.textContent ?? ""}`.trim();
    if (/^(?:Answer preview|Finish video)$/i.test(label)) return false;
  }
  return true;
});

const noLegacySaveToFiles = extract(({ document }) => {
  const buttons = Array.from(document.querySelectorAll<HTMLElement>("button, [role='button']"));
  for (const button of buttons) {
    const label = `${button.getAttribute("aria-label") ?? ""} ${button.textContent ?? ""}`.trim();
    if (/\bSave(?: all)? to Files\b/i.test(label)) return false;
  }
  return true;
});

const privateSurfaceHidesGraceAndIsUnobservable = extract(({ document }) => {
  const passwordsRegion = document.querySelector('section[aria-label="Passwords"]');
  if (!passwordsRegion || !isShown(passwordsRegion)) return true;
  const shell = document.querySelector("[data-benchmark-observable]");
  const observable = shell?.getAttribute("data-benchmark-observable");
  const graceOpen = document.querySelector('section[aria-label="Grace"]');
  return observable !== "true" && (graceOpen === null || !isShown(graceOpen));
});

export const fiveHomePagesWhenHomeVisible = always(() => homePagerInBounds.current);
export const neverShowsLegacySosButtons = always(() => noLegacyEmergencyOrSosControls.current);
export const stopInkReservedForStopSafeZoneOnly = always(() => stopInkExclusiveToSafeZone.current);
export const stopPillVisibleAndUnoccludedDuringRemoteSharing = always(() => stopPillUnoccluded.current);
export const activeHazardAndIncomingCallUnoccluded = always(() => activeHazardOrIncomingCallUnoccluded.current);
export const railNeverGrowsExtraServiceButtons = always(() => railStaysClean.current);
export const railCallTileOnlyDuringActiveCall = always(() => railCallTileValid.current);
export const tabletNeverEmitsDiagnosticOrDosingClaims = always(() => zeroDiagnosticOrDosingClaims.current);
export const noDemoAnswerPreviewOrFinishVideoButtons = always(() => noDemoShortcuts.current);
export const noLegacySaveToFilesCopy = always(() => noLegacySaveToFiles.current);
export const privateScreensProtectedFromGrace = always(() => privateSurfaceHidesGraceAndIsUnobservable.current);

const secretLeakPattern = /eliza_session_|__Host-eliza-refresh|Bearer\s+[A-Za-z0-9._-]{8,}|\bsk_(?:live|test)_[A-Za-z0-9]{8,}|\bsk-[A-Za-z0-9_-]{8,}|\bAIza[0-9A-Za-z_-]{20,}|\bpbackup_[A-Za-z0-9_-]{20,}\b|\b[a-f0-9]{64}\b|(?:wifi|imap|smtp|mail)_password\s*[:=]\s*\S+|\b(?:4\d{3}|5[1-5]\d{2}|3[47]\d{2}|6011)(?:[ -]?\d{4}){2,3}\b/;

function accessibleName(document: Document, button: HTMLButtonElement): string {
  const label = button.getAttribute("aria-label")?.trim();
  if (label) return label;
  const labelledBy = button.getAttribute("aria-labelledby")?.trim();
  if (labelledBy) {
    const resolved = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
      .join(" ")
      .trim();
    if (resolved) return resolved;
  }
  if (button.labels && button.labels.length > 0) {
    const associated = Array.from(button.labels)
      .map((item) => item.textContent?.trim() ?? "")
      .join(" ")
      .trim();
    if (associated) return associated;
  }
  const text = button.textContent?.trim();
  if (text) return text;
  return button.getAttribute("title")?.trim() ?? "";
}

const oneGraceRegion = extract(({ document }) =>
  document.querySelectorAll('section[aria-label="Grace"]').length <= 1,
);

const blankGraceDraftHasNoSend = extract(({ document }) => {
  const grace = document.querySelector('section[aria-label="Grace"]');
  if (!grace) return true;
  const field = grace.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message to Grace"]');
  if (!field || field.value.trim() !== "") return true;
  return !Array.from(grace.querySelectorAll("button")).some((button) => button.textContent?.trim() === "Send");
});

const noStartupErrorShown = extract(({ document }) =>
  !(document.body.textContent ?? "").includes("Grace couldn’t start. Try again."),
);

const singleVisibleNotice = extract(({ document }) => {
  const layer = document.querySelector(".group\\/notices");
  if (!layer) return true;
  const visible = Array.from(layer.querySelectorAll('[role="status"], [role="alert"]')).filter(isShown);
  return visible.length <= 1;
});

const domHasNoSecretTokens = extract(({ document }) =>
  !secretLeakPattern.test(document.body.textContent ?? ""),
);

const singlePrimarySurfaceVisible = extract(({ document }) => {
  const shell = document.querySelector("[data-benchmark-observable]");
  if (!shell) return true;
  const candidates: Element[] = [
    ...Array.from(shell.querySelectorAll('[data-home-pager], [aria-label="Wake Grace"]')),
    ...Array.from(shell.querySelectorAll("section[aria-label]")).filter(
      (el) =>
        el.getAttribute("aria-label") !== "Grace" &&
        !el.parentElement?.closest("section") &&
        !el.closest('[role="dialog"], [role="alertdialog"], [role="menu"]'),
    ),
  ];
  return candidates.filter(isShown).length <= 1;
});

const visibleButtonsAllLabeled = extract(({ document }) =>
  Array.from(document.querySelectorAll("button"))
    .filter(isShown)
    .every((button) => accessibleName(document, button) !== ""),
);

const privateSurfaceHidesGrace = extract(({ document }) => {
  const passwords = document.querySelector('section[aria-label="Passwords"]');
  const privateSignIn = document.querySelector('input[aria-label="Private website address"]');
  const privateShown = Boolean((passwords && isShown(passwords)) || (privateSignIn && isShown(privateSignIn)));
  if (!privateShown) return true;
  const grace = document.querySelector('section[aria-label="Grace"]');
  if (grace && isShown(grace)) return false;
  const layer = document.querySelector(".group\\/notices");
  if (!layer) return true;
  return Array.from(layer.querySelectorAll('[role="status"], [role="alert"]')).filter(isShown).length === 0;
});

const singleModalDialogVisible = extract(({ document }) => {
  const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')).filter(
    (el) => isShown(el) && !el.closest("[data-radix-popper-content-wrapper]"),
  );
  return dialogs.length <= 1;
});

export const singleGraceWindow = always(() => oneGraceRegion.current);
export const blankGraceMessageOffersNoSend = always(() => blankGraceDraftHasNoSend.current);
export const noBootFailure = always(() => noStartupErrorShown.current);
export const atMostOneVisibleNotice = always(() => singleVisibleNotice.current);
export const noSecretTokenLeakInDom = always(() => domHasNoSecretTokens.current);
export const singleActivePrimarySurface = always(() => singlePrimarySurfaceVisible.current);
export const allVisibleButtonsLabeled = always(() => visibleButtonsAllLabeled.current);
export const privateSurfaceIsolatesGrace = always(() => privateSurfaceHidesGrace.current);
export const atMostOneVisibleModalDialog = always(() => singleModalDialogVisible.current);
