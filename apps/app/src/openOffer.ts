// spec/app/workspace.md, "Her yes to Grace's help on a website lets Grace read it until that task ends or she closes Grace"
// Grace opening a company's website, as the prototype runs it: she asks before opening it, then, while her window is
// expanded and the page hidden, whether the person wants to watch. The action is stored with each question, so the
// person's yes runs exactly what was offered and never depends on another model turn.
import type { Action } from "./reply.schema.ts";

type ReplyAction = typeof Action.Type;
export type OpeningAction = Extract<ReplyAction, { kind: "beginTask" }>;

/** What Grace has offered and is waiting on: whether to open the website, then whether the person wants to watch. */
export type HeldOffer = { readonly stage: "open" | "watch"; readonly action: OpeningAction };

/** Grace's next words, and either the offer she now waits on or the action to run now. */
export type OfferStep =
  | { readonly kind: "ask"; readonly text: string; readonly answers: readonly string[]; readonly held: HeldOffer }
  | { readonly kind: "open"; readonly text: string; readonly action: OpeningAction; readonly skipWatch: boolean };

export type OfferScreen = { readonly onInternet: boolean; readonly expanded: boolean; readonly skipWatch: boolean };

export const watchAnswers = ["Yes, show me", "No, go ahead"] as const;

/** A reply action that opens a company's website to start a task on it. */
export const opensWebsite = (action: ReplyAction): action is OpeningAction => action.kind === "beginTask" && action.site !== undefined;

const companyOf = (action: OpeningAction) =>
  action.name?.trim() || (URL.parse(action.site ?? "")?.hostname.replace(/^www\./u, "") ?? "the company");

const openAnswers = (action: OpeningAction) => [`Yes, open ${companyOf(action)}`, "Not now"] as const;

function afterYes(action: OpeningAction, screen: OfferScreen): OfferStep {
  if (screen.expanded && action.watch === undefined && !screen.skipWatch) {
    return { kind: "ask", text: `I’ll open ${companyOf(action)}’s website. Would you like to watch me do it?`, answers: watchAnswers, held: { stage: "watch", action } };
  }
  return { kind: "open", text: `Okay, I’m opening ${companyOf(action)}’s website.`, action: { ...action, watch: action.watch ?? (screen.skipWatch ? false : undefined) }, skipWatch: screen.skipWatch };
}

/** Grace's reply proposes opening a website: away from the internet she asks first; on it she goes on as after a yes. @throws {never} */
export function offerOpening(action: OpeningAction, screen: OfferScreen): OfferStep {
  return screen.onInternet ? afterYes(action, screen)
    : { kind: "ask", text: `Shall I open the internet and go to ${companyOf(action)}?`, answers: openAnswers(action), held: { stage: "open", action } };
}

/** The person's words answer the offer Grace holds: her yes moves it on; anything else lets the conversation carry on. @throws {never} */
export function answerOffer(held: HeldOffer, words: string, screen: OfferScreen): OfferStep | undefined {
  if (held.stage === "open") return words === openAnswers(held.action)[0] ? afterYes(held.action, screen) : undefined;
  if (words !== watchAnswers[0] && words !== watchAnswers[1]) return undefined;
  const skipWatch = screen.skipWatch || words === watchAnswers[1];
  return { kind: "open", text: `Okay, I’m opening ${companyOf(held.action)}’s website.`, action: { ...held.action, watch: words === watchAnswers[0] }, skipWatch };
}
