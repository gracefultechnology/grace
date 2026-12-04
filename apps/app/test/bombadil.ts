// spec/app/assistant.md, "Story: Keep voice and typing available in either Grace window"; spec/app/conversation.md, "Story: Talk or type without losing the conversation"; spec/app/shell.md, "Startup distinguishes a usable shell from a recoverable startup failure"
import { always } from "@antithesishq/bombadil";
import { extract } from "@antithesishq/bombadil/browser";
export * from "@antithesishq/bombadil/browser/defaults";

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

export const singleGraceWindow = always(() => oneGraceRegion.current);
export const blankGraceMessageOffersNoSend = always(() => blankGraceDraftHasNoSend.current);
export const noBootFailure = always(() => noStartupErrorShown.current);
