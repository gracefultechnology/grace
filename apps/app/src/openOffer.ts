// spec/app/workspace.md, "Her yes to Grace's help on a website lets Grace read it until that task ends or she closes Grace"
import { websiteAddress } from "./origin.ts";
import type { Action } from "./reply.schema.ts";

type ReplyAction = typeof Action.Type;
export type OpeningAction = Extract<ReplyAction, { kind: "beginTask" }>;

export type HeldOffer = { readonly stage: "open" | "watch"; readonly action: OpeningAction };

export type OfferStep =
  | { readonly kind: "ask"; readonly text: string; readonly answers: readonly string[]; readonly held: HeldOffer }
  | { readonly kind: "open"; readonly text: string; readonly action: OpeningAction; readonly skipWatch: boolean };

export type OfferScreen = { readonly onInternet: boolean; readonly expanded: boolean; readonly skipWatch: boolean };

export const watchAnswers = ["Yes, show me", "No, go ahead"] as const;

const cancelOffer = /\b(?:not now|cancel|never ?mind|stop)\b/iu;
const negativeOffer = /\b(?:no|nope|not|don[’']?t|cancel|never ?mind|stop)\b/iu;
const openYes = /\b(?:yes|yeah|yep|sure|ok|okay|please|go ahead)\b/iu;
const watchNo = /\b(?:no|nope|go ahead|just do it|don[’']?t need|no need|not necessary)\b/iu;
const watchYes = /\b(?:yes|yeah|yep|sure|ok|okay|please|show|watch)\b/iu;

export const opensWebsite = (action: ReplyAction): action is OpeningAction =>
  action.kind === "beginTask" && action.site !== undefined && websiteAddress(action.site) !== undefined;

const companyOf = (action: OpeningAction) =>
  action.name?.trim() || (URL.parse(action.site ?? "")?.hostname.replace(/^www\./u, "") ?? "the company");

const openAnswers = (action: OpeningAction) => [`Yes, open ${companyOf(action)}`, "Not now"] as const;

function afterYes(action: OpeningAction, screen: OfferScreen): OfferStep {
  if (screen.expanded && action.watch === undefined && !screen.skipWatch) {
    return { kind: "ask", text: `I’ll open ${companyOf(action)}’s website. Would you like to watch me do it?`, answers: watchAnswers, held: { stage: "watch", action } };
  }
  return { kind: "open", text: `Okay, I’m opening ${companyOf(action)}’s website.`, action: { ...action, watch: action.watch ?? (screen.skipWatch ? false : undefined) }, skipWatch: screen.skipWatch };
}

/** @throws {never} */
export function offerOpening(action: OpeningAction, screen: OfferScreen): OfferStep {
  return screen.onInternet ? afterYes(action, screen)
    : { kind: "ask", text: `Shall I open the internet and go to ${companyOf(action)}?`, answers: openAnswers(action), held: { stage: "open", action } };
}

const openNow = (action: OpeningAction, watch: boolean, skipWatch: boolean): OfferStep => ({
  kind: "open", text: `Okay, I’m opening ${companyOf(action)}’s website.`, action: { ...action, watch }, skipWatch,
});

/** @throws {never} */
export function answerOffer(held: HeldOffer, words: string, screen: OfferScreen): OfferStep | undefined {
  if (held.stage === "open") {
    return words === openAnswers(held.action)[0] || (openYes.test(words) && !negativeOffer.test(words))
      ? afterYes(held.action, screen)
      : undefined;
  }
  if (words === watchAnswers[0]) return openNow(held.action, true, screen.skipWatch);
  if (words === watchAnswers[1]) return openNow(held.action, false, true);
  if (cancelOffer.test(words)) return undefined;
  if (watchNo.test(words)) return openNow(held.action, false, true);
  if (watchYes.test(words) && !negativeOffer.test(words)) return openNow(held.action, true, screen.skipWatch);
  return undefined;
}
