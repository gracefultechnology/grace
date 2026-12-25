// spec/app/workspace.md, "Her yes to Grace's help on a website lets Grace read it until that task ends or she closes Grace"; spec/app/execution.md, "The website Grace offers to open comes from the bill, else her saved login, else Grace asks her for it"
import { activeTab, tabUrl } from "../gen/app__browser.ts";
import { graceMayOperate } from "../gen/app__execution.ts";
import type { Workspace } from "../gen/app__workspace.ts";
import { termsBarAutomation } from "./knownSites.ts";
import { isLoopbackHost, sameLoadedSite, websiteAddress } from "./origin.ts";
import type { Action } from "./reply.schema.ts";
import { addressesIn } from "./siteAddress.ts";

type ReplyAction = typeof Action.Type;
export type OpeningAction = Extract<ReplyAction, { kind: "beginTask" }>;
export type WebsiteAction = OpeningAction | Extract<ReplyAction, { kind: "navigate" }>;

const inPageActionKinds: ReadonlySet<ReplyAction["kind"]> = new Set([
  "walkthroughStep", "dismissBlocker", "fill", "stageCommitment", "guide",
]);

function keepsCurrentPage(
  action: OpeningAction,
  actions: readonly ReplyAction[],
  loadedUrl: string | undefined,
): boolean {
  if (loadedUrl === undefined || action.site === undefined) return false;
  const shown = URL.parse(loadedUrl);
  const target = websiteAddress(action.site);
  if (!shown || !target || (shown.protocol !== "https:" && shown.protocol !== "http:")) return false;
  if (sameLoadedSite(shown, target)) return true;
  if (actions.some((item) => inPageActionKinds.has(item.kind))) return true;
  return isLoopbackHost(shown.hostname) && !isLoopbackHost(target.hostname);
}

/** @throws {never} */
export function resolveOpeningActions(
  actions: readonly ReplyAction[],
  loadedUrl: string | undefined,
): readonly ReplyAction[] {
  if (loadedUrl === undefined) return actions;
  return actions.map((action) => {
    if (!opensWebsite(action) || !keepsCurrentPage(action, actions, loadedUrl)) return action;
    const { site: _site, ...rest } = action;
    return rest;
  });
}

/** @throws {never} */
export function resolveWorkspaceOpeningActions(
  actions: readonly ReplyAction[],
  workspace: Workspace,
): readonly ReplyAction[] {
  if (workspace.device.surface !== "Browser") return actions;
  const tab = activeTab(workspace.browser);
  return tab.load === "Loaded" ? resolveOpeningActions(actions, tabUrl(tab)) : actions;
}

/** @throws {never} */
export function isBlockedLoopbackNavigation(target: string, workspace: Workspace): boolean {
  if (workspace.device.surface !== "Browser") return false;
  const tab = activeTab(workspace.browser);
  if (tab.load !== "Loaded") return false;
  const shown = URL.parse(tabUrl(tab));
  const dest = websiteAddress(target);
  if (!shown || !dest || !isLoopbackHost(shown.hostname)) return false;
  if (!isLoopbackHost(dest.hostname)) return true;
  return dest.port === "" && shown.port !== "";
}

/** @throws {never} */
export function isLoadedSite(target: string, workspace: Workspace): boolean {
  const tab = activeTab(workspace.browser);
  const shown = URL.parse(tabUrl(tab));
  const dest = websiteAddress(target);
  return workspace.device.surface === "Browser" && tab.load === "Loaded" && shown !== null && dest !== undefined && sameLoadedSite(shown, dest);
}

/** @throws {never} */
export const addressOf = (action: ReplyAction): string | undefined =>
  action.kind === "navigate" ? action.url : action.kind === "beginTask" ? action.site : undefined;

/** @throws {never} */
export function needsHerYes(action: ReplyAction, workspace: Workspace): action is WebsiteAction {
  const target = addressOf(action);
  return target !== undefined && websiteAddress(target) !== undefined && !isLoadedSite(target, workspace) &&
    (action.kind === "beginTask" || !isBlockedLoopbackNavigation(target, workspace));
}

// spec/app/execution.md, "On a website whose terms bar automation, Grace only speaks and points"
/** @throws {never} */
export function personOpensPages(action: ReplyAction, workspace: Workspace): boolean {
  const opens = action.kind === "browse" ? workspace.device.surface === "Browser" && action.control !== "NewTab"
    : action.kind === "navigate" && isLoadedSite(action.url, workspace);
  return opens && !graceMayOperate(termsBarAutomation(tabUrl(activeTab(workspace.browser))), "Navigate");
}

/** @throws {never} */
export const websiteToOffer = (actions: readonly ReplyAction[], workspace: Workspace): WebsiteAction | undefined =>
  actions.find((action): action is WebsiteAction => needsHerYes(action, workspace));

export type HeldOffer = { readonly stage: "open"; readonly action: WebsiteAction } | { readonly stage: "watch"; readonly action: OpeningAction };

export type OfferStep =
  | { readonly kind: "ask"; readonly text: string; readonly answers: readonly string[]; readonly held: HeldOffer }
  | { readonly kind: "open"; readonly text: string; readonly action: WebsiteAction; readonly skipWatch: boolean };

export type OfferScreen = { readonly expanded: boolean; readonly skipWatch: boolean; readonly agreed?: string | undefined };

export const watchAnswers = ["Yes, show me", "No, go ahead"] as const;

const cancelOffer = /\b(?:not now|cancel|never ?mind|stop)\b/iu;
const negativeOffer = /\b(?:no|nope|not|don[’']?t|cancel|never ?mind|stop)\b/iu;
const openYes = /\b(?:yes|yeah|yep|sure|ok|okay|please|go ahead)\b/iu;
const unsure = /\?|^\W*(?:are you|is (?:it|that|this))\b|\b(?:wait|hold on|hang on|changed my mind)\b/iu;
const refusesToOpen = /\b(?:don[’']?t|do not) (?:want (?:you )?to )?(?:open|go|do)\b/iu;
const thatIsRight = /^\W*(?:right|correct|that(?:[’']?s| is) (?:right|correct|it))\W*(?:(?:thanks|thank you|please|grace)\W*)*$/iu;
const watchNo = /\b(?:no|nope|go ahead|just do it|don[’']?t need|no need|not necessary)\b/iu;
const watchYes = /\b(?:yes|yeah|yep|sure|ok|okay|please|show|watch)\b/iu;

export const opensWebsite = (action: ReplyAction): action is OpeningAction =>
  action.kind === "beginTask" && action.site !== undefined && websiteAddress(action.site) !== undefined;

const companyOf = (action: OpeningAction) =>
  action.name?.trim() || (URL.parse(action.site ?? "")?.hostname.replace(/^www\./u, "") ?? "the company");

const shownHost = (address: string) => (URL.parse(address)?.hostname ?? "").replace(/^www\./u, "");
const hostOf = (action: WebsiteAction) => shownHost(addressOf(action) ?? "");
/** @throws {never} */
export const originOf = (action: WebsiteAction): string | undefined => URL.parse(addressOf(action) ?? "")?.origin;
const openQuestion = /^Shall I open (\S+)\?$/u;

// spec/app/execution.md, "The website Grace offers to open comes from the bill, else her saved login, else Grace asks her for it"
/** @throws {never} */
export const herWords = (messages: readonly { readonly author: string; readonly text: string }[]): readonly string[] =>
  messages.flatMap(({ author, text }, index) => {
    if (author !== "HumanMessage") return [];
    const offered = openQuestion.exec(messages.slice(0, index).findLast((before) => before.author !== "HumanMessage")?.text ?? "")?.[1];
    const named = addressesIn(text);
    return offered !== undefined && named.length > 0 && named.every((address) => shownHost(address) === offered) ? [] : [text];
  });

const openAnswers = (action: WebsiteAction) => [`Yes, open ${hostOf(action)}`, "Not now"] as const;

function afterYes(action: WebsiteAction, screen: OfferScreen): OfferStep {
  if (action.kind === "navigate") return { kind: "open", text: `Okay, I’m opening ${hostOf(action)}.`, action, skipWatch: screen.skipWatch };
  if (screen.expanded && action.watch === undefined && !screen.skipWatch) {
    return { kind: "ask", text: `I’ll open ${companyOf(action)}’s website. Would you like to watch me do it?`, answers: watchAnswers, held: { stage: "watch", action } };
  }
  return { kind: "open", text: `Okay, I’m opening ${companyOf(action)}’s website.`, action: { ...action, watch: action.watch ?? (screen.skipWatch ? false : undefined) }, skipWatch: screen.skipWatch };
}

// spec/app/execution.md, "The website Grace offers to open comes from the bill, else her saved login, else Grace asks her for it"
/** @throws {never} */
export function offerOpening(action: WebsiteAction, screen: OfferScreen): OfferStep {
  if (screen.agreed !== undefined && originOf(action) === screen.agreed) return afterYes(action, screen);
  return { kind: "ask", text: `Shall I open ${hostOf(action)}?`, answers: openAnswers(action), held: { stage: "open", action } };
}

const openNow = (action: OpeningAction, watch: boolean, skipWatch: boolean): OfferStep => ({
  kind: "open", text: `Okay, I’m opening ${companyOf(action)}’s website.`, action: { ...action, watch }, skipWatch,
});

// spec/app/execution.md, "The website Grace offers to open comes from the bill, else her saved login, else Grace asks her for it"
/** @throws {never} */
export function answerOffer(held: HeldOffer, words: string, screen: OfferScreen): OfferStep | undefined {
  const agrees = thatIsRight.test(words);
  if (held.stage === "open") {
    return words === openAnswers(held.action)[0] || (!unsure.test(words) && (agrees || (openYes.test(words) && !negativeOffer.test(words))))
      ? afterYes(held.action, screen)
      : undefined;
  }
  if (words === watchAnswers[0]) return openNow(held.action, true, screen.skipWatch);
  if (words === watchAnswers[1]) return openNow(held.action, false, true);
  if (cancelOffer.test(words) || unsure.test(words) || refusesToOpen.test(words)) return undefined;
  if (watchNo.test(words)) return openNow(held.action, false, true);
  if (agrees || (watchYes.test(words) && !negativeOffer.test(words))) return openNow(held.action, true, screen.skipWatch);
  return undefined;
}
