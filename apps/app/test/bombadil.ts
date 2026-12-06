// spec/app/assistant.md, "Story: Keep voice and typing available in either Grace window"; spec/app/conversation.md, "Story: Talk or type without losing the conversation"; spec/app/shell.md, "Startup distinguishes a usable shell from a recoverable startup failure"; spec/app/notices.md, "One toast shows at a time and the others wait their turn in order"; spec/app/notices.md, "One notice says what needs her: a reminder, no internet, a signed-out account, then no email"; spec/app/accounts.md, "Nothing she types to sign in enters the tablet’s state"; spec/app/network.md, "The password goes from Grace's field to Android only, and Show never shares it with Grace"; spec/app/setup.md, "Sign-in verification codes are secret and leave only to verify sign-in"; spec/app/shell.md, "Home cards open their named surface without activating a microphone or controller"; spec/app/surface.md, "The page shows only on the ready browser surface while Grace is not expanded"; spec/app/preferences.md, "Output voice, pace and text size have one local source of truth"
import { always } from "@antithesishq/bombadil";
import { extract } from "@antithesishq/bombadil/browser";
export * from "@antithesishq/bombadil/browser/defaults";

const secretLeakPattern = /eliza_session_|__Host-eliza-refresh|Bearer\s+[A-Za-z0-9._-]{8,}|\bsk_(?:live|test)_[A-Za-z0-9]{8,}|\bsk-[A-Za-z0-9_-]{8,}|\bAIza[0-9A-Za-z_-]{20,}|\bpbackup_[A-Za-z0-9_-]{20,}\b|\b[a-f0-9]{64}\b|(?:wifi|imap|smtp|mail)_password\s*[:=]\s*\S+/;

function isShown(el: Element): boolean {
  if (el.closest('[aria-hidden="true"], [inert]')) return false;
  const style = getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden" && el.getClientRects().length > 0;
}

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
