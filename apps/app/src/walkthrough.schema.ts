// spec/app/execution.md, "Story: Get help on the website I chose"; spec/app/taskKinds.md, "Story: Ask every kind the same questions"; spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
import { Schema } from "effect"
import { codeHelp } from "../gen/app__browserControls.ts"
import type { Consequence, PageFact, PageTarget } from "../gen/app__execution.effect.vibe"
import type { FactKind } from "../gen/app__memory.effect.vibe"
import { LinkObservation } from "./nativePage.schema.ts"
import { sameSiteOrigin } from "./origin.ts"
import { withhold } from "./private.ts"
import { WalkthroughStepOperation, WalkthroughTaskKind } from "./reply.schema.ts"

export { sameSiteOrigin, WalkthroughStepOperation, WalkthroughTaskKind }

export const MAX_REDACTED_CONTROLS = 80
export const MAX_REDACTED_REGIONS = 10

export const DarkPatternKind = Schema.Literals([
  "pre-checked-opt-in",
  "recurring-default",
  "sponsored-listing",
  "upsell-modal",
  "confirmshaming",
  "paid-default-addon",
  "convenience-fee",
])
export type DarkPatternKind = typeof DarkPatternKind.Type

export interface RedactedControl {
  readonly id: string
  readonly tag: string
  readonly role: string
  readonly label: string
  readonly group: string
  readonly heading: string
  readonly state: string
  readonly consequence: Consequence
  readonly inReach: boolean
  readonly darkPatterns: readonly DarkPatternKind[]
  readonly options: readonly string[]
}

export interface RedactedBlocker {
  readonly kind: string
  readonly covers: string
  readonly label: string
  readonly dismissRef: string | undefined
}

export interface RedactedRegion {
  readonly heading: string
  readonly text: string
  readonly darkPatterns: readonly DarkPatternKind[]
}

export interface NotedPageDetail {
  readonly url: string
  readonly text: string
}

export interface RedactedPageSummary {
  readonly url: string
  readonly origin: string
  readonly title: string
  readonly primaryHeading: string
  readonly domRevision: number
  readonly documentId: string
  readonly snapshotId: string
  readonly blockers: readonly RedactedBlocker[]
  readonly regions: readonly RedactedRegion[]
  readonly controls: readonly RedactedControl[]
  readonly targets: readonly PageTarget[]
  readonly facts: readonly PageFact[]
  readonly darkPatternWarnings: readonly string[]
  readonly checkout?: { readonly total?: string; readonly method?: string; readonly rate?: string }
  readonly hasPrivateInputs: boolean
  readonly hasAuthInputs: boolean
  readonly asksForCode: boolean
  readonly cardCodeLabels: readonly string[]
  readonly hasUnfilledRequiredPrivateInputs: boolean
  readonly hasSavedPaymentMethod: boolean
}

export const WalkthroughTrajectoryEntry = Schema.Struct({
  step: Schema.Int,
  timestamp: Schema.NonEmptyString,
  urlOriginPath: Schema.NonEmptyString,
  domRevision: Schema.Int,
  candidateCount: Schema.Int,
  blockerKinds: Schema.Array(Schema.String),
  darkPatternFlags: Schema.Array(Schema.String),
  action: Schema.String,
  targetRef: Schema.optional(Schema.String),
  targetLabel: Schema.optional(Schema.String),
  consequence: Schema.Literals(["Routine", "AskFirst", "PersonOnly", "Commit"]),
  gateVerdict: Schema.Literals(["allowed", "handoff-person", "commit-approval-required", "blocked-origin", "refused"]),
  readbackVerified: Schema.Boolean,
  reason: Schema.optional(Schema.String),
  latencyMs: Schema.Int,
})
export type WalkthroughTrajectoryEntry = typeof WalkthroughTrajectoryEntry.Type

type PageElement = LinkObservation["result"]["elements"][number]

const commitLabelPattern = /\b(?:submit(?:\s+[\w&]+\s+|\s+)(?:payment|order|application|request|claim|message|form|tax\s+payment|review)|submit|pay\s+(?:now|\$[\d,.]+)|pay\s+[^.!?\n]*\$[\d,.]+|schedule\s+payment|confirm(?:\s+(?:&|and)\s+(?:pay|book|chat)|\s+(?:payment|order|booking|appointment|cancellation|enrollment|transfer|purchase|request|pickup|ride|trip))?|place(?:\s+your)?\s+order|complete\s+(?:payment|purchase|order|booking|enrollment)|buy\s+now|book(?:\s+(?:now|appointment|visit|task|service|tasker))|request\s+(?:a\s+)?(?:ride|trip|car|uber\w*|comfort|black|share|xl|pickup|driver|vehicle)|(?:clear|empty)\s+cart|send\s+(?:message|reply|now|request|transfer|payment|money|wire|funds)|authorize(?:\s+(?:&|and)\s+submit|\s+payment|\s+debit|\s+transfer)?|cancel\s+(?:ride|trip|task|booking|order|service|subscription|plan|membership|account|auto\s*-?\s*pay)|enroll\s+in\s+auto(?:matic\s+)?pay(?:ments)?|close\s+(?:account|card|policy|order)|delete\s+(?:account|forever|post|comment|message|photo|video|cart|item)|save\s+(?:address|changes)|create\s+submission|post\s+(?:comment|reply|review|notice|question)|publish(?:\s+post)?|share\s+(?:now|post|photo|video|story)|remove\s+(?:account|card|payment\s+method|member|post)|send\s+this\s+to\s+friends|hire\s+(?:a\s+)?tasker)\b|^(?:pay|send|post|share|repost|reshare|delete)$/iu
const quotePreviewPattern = /^(?:see prices|browse taskers & prices|review (?:ride|task))$/iu
const commentSubmitPattern = /^comment$/iu
const safeDismissPattern = /^(?:close(?:\s+(?:dialog|modal|popup|pop-up|banner|window|overlay|drawer|panel|menu|alert|notice|message|ad|offer))?|dismiss|no\s+thanks.*|skip|not\s+now|maybe\s+later|reject\s+all|decline\s+all|necessary\s+only|accept(?:\s+all)?\s+cookies|allow(?:\s+all)?\s+cookies)$/iu
const consentAcceptPattern = /\b(?:accept(?:\s+all)?|allow(?:\s+all)?)\s+cookies\b|\b(?:accept|allow)\s+all\b/iu
const cookieNoticeHeadingPattern = /\bcookie(?:\s+and\s+security)?\s+(?:notice|banner|consent|preferences|policy)\b/iu
const cookiePreferencesButtonPattern = /^(?:manage\s+(?:cookie\s+)?preferences|cookie\s+(?:settings|preferences))$/iu
const routineProgressPattern = /^(?:pay\s+card|make\s+a\s+payment|pay\s+bill|continue(?:\s+to\s+(?:review|payment|checkout|next\s+step|cancel(?:lation)?|final\s+confirmation))?|next(?:\s*[:—-]\s*(?:review|payment(?:\s+(?:details|method|info(?:rmation)?))?|billing|shipping|delivery|account|summary|details|options|step\s*\d+)|\s+step)?|review(?:\s*(?:&|and)\s*confirm(?:\s+(?:payment|order|details|billing))?|\s+(?:payment|order|details|your\s+(?:payment|order|details)))?|add\s+to\s+cart|proceed\s+to\s+(?:checkout|review|payment)|view\s+cart|back|edit|see\s+details|view\s+(?:details|invoices?|bills?|accounts?|balance|statements?|orders?|history)|download.*|get\s+a\s+code|schedule\s+(?:a\s+visit|an?\s+appointment)|(?:search|find|look\s*up|locate)(?:\s+(?:for\s+)?(?:my\s+)?(?:invoices?|bills?|accounts?|parcels?|records?|payments?|orders?|products?|customers?|properties?|balance|statements?|details))?|apply(?:\s+(?:sort|filters?|changes?))?|sort(?:\s+by)?|filter(?:\s+by)?|clear(?:\s+(?:price\s+)?filter)?|go|calculate|(?:get\s+)?directions|(?:find|show)\s+route)$/iu
const pageCommandSafeButtonPattern = /^(?:next|continue|back|previous|search|find|go|filter|sort|apply|preview|calculate|estimate)$/iu
const savedMethodOptionPattern = /\b(?:checking|savings|bank|visa|mastercard|amex|discover|debit|credit|card|account)\b.*(?:\bending\b|\*{2,}|\b\d{4}\b)/iu
const paymentMethodControlPattern = /\b(?:pay(?:ment)?\s+method|funding|pay\s+(?:from|with)|bank\s+or\s+card)\b/iu
const optionalPrivateFieldPattern = /\b(?:optional|only\s+if|if\s+paying\s+by|leave\s+blank\s+if)\b/iu
const codeDeliveryPattern = /\b(?:get\s+(?:a|an)\s+(?:text|email|call|code)|send\s+(?:a|an|me)?\s*(?:\d[- ]?digit\s+|one[- ]time\s+|verification\s+|security\s+)?code|resend\s+(?:the\s+)?code)\b/iu
const recurringPattern = /\b(?:auto\s*-?\s*pay|automatic\s+payments?|subscribe\s*(?:&|and)\s*save|recurring|monthly\s+plan|paperless|prime\s+(?:free\s+)?trial|protection\s+plan|roadside\s+assistance|umbrella|green\s+energy)\b/iu
const sponsoredPattern = /\b(?:sponsored|promoted|advertisement|claim\s+your\s+\$|you\s+won|account\s+suspended)\b/iu
const confirmshamePattern = /\b(?:no\s+thanks.*full\s+price|keep\s+my\s+benefits|i\s+don.?t\s+want\s+to\s+save)\b/iu
const feePattern = /\b(?:convenience\s+fee|processing\s+fee|surcharge|express\s+shipping)\b/iu
const authCodeInputPattern = /\b(?:password|passcode|verification\s+code|one[- ]time\s+code|otp|security\s+code|(?:auth(?:entication)?|sms|text|email|\d[- ]?digit|enter(?:\s+(?:your|the))?)\s+code)\b/iu
const paymentInputPattern = /\b(?:cc[-_ ]?(?:name|num(?:ber)?|exp(?:[-_ ]?(?:year|month))?|csc)|card[-_ ]?(?:num(?:ber)?|holder|expiry|exp(?:iration)?|cvc|cvv)|name on card|expiry|expiration|exp(?:iry)?\.?[-_ ]?(?:date|month|year)|mm\s*\/\s*yy(?:yy)?|cvv2?|cvc2?|csc|iban|pin)\b/iu
const loginIdentifierPattern = /\b(?:user[-_ ]?(?:name|id)|email|e-mail|phone|mobile)\b/iu
const loginPagePattern = /(?:^|\W)(?:sign[- ]?in|log[- ]?in|authenticate)(?:$|\W)/iu
const personOnlyLabelPattern = /\b(?:password|passcode|verification\s+code|one[- ]time\s+code|otp|security\s+code|(?:auth(?:entication)?|sms|text|email|\d[- ]?digit|enter(?:\s+(?:your|the))?)\s+code|cvv|cvc|ssn|social\s+security|routing\s+number|account\s+number|card\s+number|sign\s+in|log\s+in|sign\s+out|log\s+out|continue\s+with\s+(?:google|apple|facebook))\b/iu
const logoutActionPattern = /\b(?:(?:sign|log)[- ]?out|continue\s+with\s+(?:google|apple|facebook))\b/iu
const directAuthButtonPattern = /^(?:sign|log)[- ]?(?:in|on|out)\b/iu
const permissionActionPattern = /^(?:(?:i\s+)?(?:agree|accept)\b|allow(?:\s+access)?$|grant\s+(?:access|permission)\b|authorize\s+access\b)/iu
const privateAuthSubmitPattern = /\b(?:sign\s+in|log\s+in|sign\s+out|log\s+out|continue\s+with\s+(?:google|apple|facebook)|verify(?:\s+(?:code|identity|account))?|confirm\s+(?:code|identity))\b/iu
const privateFormSubmitPattern = /^(?:sign\s+in|log\s+in|verify(?:\s+(?:code|identity|account))?|confirm(?:\s+(?:code|identity))?|submit|continue|next|show(?:\s+password)?)$/iu
const fileInputPattern = /^file$/iu
const footerSelectorPattern = /(?:^|[\s>])footer(?:$|[.#[:\s>])|\[role=["']?contentinfo["']?\]/iu
const headerOrNavSelectorPattern = /(?:^|[\s>])(?:header|nav)(?:$|[.#[:\s>])|\[role=["']?(?:banner|navigation)["']?\]/iu
const dialogSelectorPattern = /(?:^|[\s>])dialog(?:$|[.#[:\s>])|\[role=["']?(?:dialog|alertdialog)["']?\]/iu
const alertDetailLinePattern = /\b(?:error|invalid|can['’]?t|cannot|must\s+be|required|in\s+the\s+past|exceeds|please\s+enter|try\s+again|unable\s+to)\b/iu
const keyDetailLinePattern = /\$[\d,]+(?:\.\d{2})?(?:\s*[-–—]\s*\$?[\d,]+(?:\.\d{2})?)?|\b[A-Z]{2,6}(?:-[A-Z0-9]{2,})*-\d{3,}[A-Z0-9-]*\b|\b(?:scheduled|confirmed|confirmation|available\s+balance|present\s+balance|total\s+amount|price(?:\s+range)?|subtotal|grand\s+total|sku)\b|\border(?:\s*(?:#|no\.?|number|id))?\s*[:#-]?\s*[A-Z0-9-]*\d{3,}\b|#\d{5,}\b|(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\b\d{3})[-.\s]?\d{3}[-.\s]?\d{4}\b|\b(?:phone|tel(?:ephone)?)\s*[:#]|\b\d+(?:\.\d+)?\s*(?:km|mi|miles?|m|ft|meters?|kilometers?)\b|\b\d+\s*(?:min(?:ute)?s?|hrs?|hours?)\s*(?:walk(?:ing)?|driv(?:e|ing)|away|transit)\b|\b\d(?:\.\d)?\s*(?:\/\s*5|out\s+of\s+5|stars?)\b|\b\d{1,3}%\s*(?:rating|positive)\b|\b\d+\s+reviews?\b/iu
const productCodeLinePattern = /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6,16}\b/u

const inlineFieldLabelPattern = /(?<=\d)\s+(?=(?:Account\s*(?:number|#|no\.?)|Routing\s*(?:number|#|no\.?)|Card\s*(?:number|ending)|Service\s+address|Payment\s+(?:amount|method|date)|Confirmation\s*(?:number|code|#|id)?|Reference\s*(?:number|code|#|id)?|Receipt\s*(?:number|#|id)?|Total|Fee|Status|Balance)\s*[:#]?\s*[\d$*])/giu

/** @throws {never} */
export function splitInlineFieldLabels(text: string): string {
  return text.replace(inlineFieldLabelPattern, "\n")
}

function joinSentences(parts: readonly string[]): string {
  return parts
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .reduce((acc, part) => (acc === "" ? part : /[.!?]$/u.test(acc) ? `${acc} ${part}` : `${acc}. ${part}`), "")
}

function cleanText(text: string | null | undefined, maxLength: number): string {
  if (!text) return ""
  const lineSafe = splitInlineFieldLabels(
    text
      .normalize("NFC")
      .replace(/\r\n?/gu, "\n")
      .replace(/[^\S\n]+/gu, " ")
      .replace(/[\p{Cc}\p{Cf}]/gu, (ch) => (ch === "\n" ? "\n" : " ")),
  )
  const redacted = joinSentences(withhold({ text: lineSafe, passwords: [] }).split("\n"))
  return redacted.length > maxLength ? redacted.slice(0, maxLength - 1) + "…" : redacted
}

/** @throws {never} */
export function isEditableControl(element: PageElement): boolean {
  if (element.scrollOnly === true) return false
  const type = (element.type ?? "").toLowerCase()
  const role = (element.role ?? "").toLowerCase()
  if (element.tag === "textarea" || role === "textbox" || role === "searchbox" || role === "combobox") return true
  if (element.tag === "input" && !["hidden", "submit", "button", "reset", "checkbox", "radio", "image", "file"].includes(type)) return true
  return false
}

/** @throws {never} */
export function isSelectableControl(element: PageElement): boolean {
  if (element.scrollOnly === true) return false
  const type = (element.type ?? "").toLowerCase()
  const role = (element.role ?? "").toLowerCase()
  return element.tag === "select" || role === "combobox" || role === "listbox" || role === "option" ||
    type === "date" || (element.options?.length ?? 0) > 0
}

/** @throws {never} */
export function isRadioControl(element: PageElement | undefined): boolean {
  if (element === undefined || element.scrollOnly === true) return false
  return (element.type ?? "").toLowerCase() === "radio" || (element.role ?? "").toLowerCase() === "radio"
}

/** @throws {never} */
export function controlRoleLabel(element: PageElement): string {
  if (element.scrollOnly === true) return "scroll-region"
  return element.role ?? element.type ?? (element.tag === "a" ? "link" : element.tag)
}

/** @throws {never} */
export function isRoutineProgressLabel(label: string): boolean {
  return routineProgressPattern.test(label.trim())
}

function normalizeOptionText(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’‘`]/gu, "'")
    .replace(/[–—]/gu, "-")
    .replace(/(\d),(?=\d{3}\b)/gu, "$1")
    .replace(/\s+/gu, " ")
    .trim()
}

function optionTokens(normalized: string): readonly string[] {
  return normalized.match(/\$?\d+(?:\.\d+)?|[a-z0-9]{2,}/gu) ?? []
}

function holdsOption(text: string, part: string): boolean {
  const words = part.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")
  return new RegExp(`${/^\d/u.test(part) ? "(?<!\\d[.:]?)" : ""}${words}${/\d$/u.test(part) ? "(?!\\d)" : ""}`, "u").test(text)
}

// spec/app/execution.md, "Story: Get help on the website I chose"
/** @throws {never} */
export function resolveSelectOption(
  requested: string,
  element: PageElement | undefined,
): { readonly kind: "matched"; readonly label: string } | { readonly kind: "taken"; readonly label: string; readonly available: readonly string[] } | { readonly kind: "none"; readonly available: readonly string[] } | undefined {
  if (element === undefined || element.options === undefined || element.options.length === 0) return undefined
  const entries = element.options.map((option) => ({
    label: (option.label ?? option.value ?? "").trim(),
    value: (option.value ?? "").trim(),
    disabled: option.disabled === true,
  })).filter((entry) => entry.label !== "" || entry.value !== "")
  const candidates = entries.filter((entry) => !entry.disabled)
  const available = candidates.map((entry) => cleanText(entry.label || entry.value, 64)).filter(Boolean).slice(0, 10)
  const trimmed = requested.trim()
  const lowerReq = trimmed.toLowerCase()
  const exact = candidates.filter((entry) =>
    entry.label.toLowerCase() === lowerReq || (entry.value !== "" && entry.value.toLowerCase() === lowerReq))
  if (exact.length === 1) return { kind: "matched", label: exact[0].label || exact[0].value }
  const normReq = normalizeOptionText(trimmed)
  if (normReq !== "") {
    const same = entries.filter((entry) =>
      normalizeOptionText(entry.label) === normReq || (entry.value !== "" && normalizeOptionText(entry.value) === normReq))
    const normExact = same.filter((entry) => !entry.disabled)
    if (normExact.length === 1) return { kind: "matched", label: normExact[0].label || normExact[0].value }
    if (normExact.length === 0 && same.length > 0) return { kind: "taken", label: cleanText(same[0].label || same[0].value, 64), available }
    const substring = candidates.filter((entry) => {
      const normLabel = normalizeOptionText(entry.label)
      return normLabel !== "" && (holdsOption(normLabel, normReq) || holdsOption(normReq, normLabel))
    })
    if (substring.length === 1) return { kind: "matched", label: substring[0].label || substring[0].value }
    const reqTokens = optionTokens(normReq)
    if (reqTokens.length > 0) {
      const reqSet = new Set(reqTokens)
      const tokenMatches = candidates.filter((entry) => {
        const optTokens = optionTokens(normalizeOptionText(entry.label))
        if (optTokens.length === 0) return false
        const optSet = new Set(optTokens)
        return optTokens.every((token) => reqSet.has(token)) || reqTokens.every((token) => optSet.has(token))
      })
      if (tokenMatches.length === 1) return { kind: "matched", label: tokenMatches[0].label || tokenMatches[0].value }
    }
  }
  return candidates.length === 0 ? undefined : { kind: "none", available }
}

function isAncestorCategoryLink(element: PageElement, currentUrl: string | undefined): boolean {
  if (!currentUrl || element.tag !== "a" || !element.href) return false
  if (!headerOrNavSelectorPattern.test(element.targetSelector ?? "")) return false
  const current = URL.parse(currentUrl)
  const target = URL.parse(element.href, currentUrl)
  if (!current || !target || current.origin !== target.origin) return false
  const curPath = current.pathname.replace(/\.html?$/iu, "").replace(/\/+$/u, "")
  const tgtPath = target.pathname.replace(/\.html?$/iu, "").replace(/\/+$/u, "")
  return tgtPath !== "" && tgtPath !== "/" && curPath.startsWith(`${tgtPath}/`)
}

/** @throws {never} */
export function incompatibleOperationReason(
  operation: WalkthroughStepOperation,
  element: PageElement | undefined,
  targetId: string,
  requestedValue?: string,
  requestedOption?: string,
  context?: { readonly currentUrl: string; readonly priorSteps: readonly WalkthroughTrajectoryEntry[] },
): string | undefined {
  if (element === undefined) return undefined
  const role = controlRoleLabel(element)
  const label = cleanText(element.label ?? element.title, 96)
  if ((operation === "dismissBlocker" || operation === "click") && label !== "" && consentAcceptPattern.test(label)) {
    return "Cannot auto-accept cookies; ignore the non-blocking cookie banner and interact directly with the task controls on the page."
  }
  if ((operation === "click" || operation === "follow") && label !== "" && context !== undefined &&
      isAncestorCategoryLink(element, context.currentUrl) &&
      context.priorSteps.some((entry) => entry.gateVerdict === "allowed" && (entry.targetLabel ?? "").trim().toLowerCase() === label.toLowerCase())) {
    const path = URL.parse(context.currentUrl)?.pathname ?? context.currentUrl
    return `You already navigated through “${label}” and are currently on deeper page ${path} — apply the visible filter, sort, or task control on this page instead of navigating back up.`
  }
  if (element.scrollOnly === true && operation !== "scroll") {
    return `Control [${targetId}] is a scroll-region, not clickable or editable — use scroll or choose an interactive control from Visible controls.`
  }
  if (operation === "fill" && !isEditableControl(element)) {
    const hint = element.tag === "select" ? "use select" : "use click or choose an editable input from Visible controls"
    return `Control [${targetId}] is a ${role}, not a text input — ${hint}.`
  }
  if (operation === "fill" && requestedValue !== undefined) {
    const desired = requestedValue.trim()
    const current = (element.value ?? "").trim()
    if (desired !== "" && current === desired) {
      return `Input [${targetId}] already contains “${cleanText(desired, 64)}” — do not fill it again; click the Search, Submit, or Next button instead.`
    }
  }
  if ((operation === "click" || operation === "select") && isRadioControl(element) && element.checked === true) {
    return `Control [${targetId}] is already selected — move to the next control on the page instead.`
  }
  if (operation === "select" && isRadioControl(element)) {
    const req = normalizeOptionText(requestedOption ?? requestedValue ?? "")
    const normLabel = normalizeOptionText(label)
    if (req !== "" && normLabel !== "" && !normLabel.includes(req) && !req.includes(normLabel)) {
      return `Control [${targetId}] is radio option “${label}”, not “${cleanText(requestedOption ?? requestedValue, 64)}” — click the matching radio button from Visible controls.`
    }
    return undefined
  }
  if (operation === "select" && !isSelectableControl(element)) {
    return `Control [${targetId}] is a ${role}, not a selectable dropdown — use click or choose a select control from Visible controls.`
  }
  if (operation === "follow" && (element.tag !== "a" || !element.href)) {
    return `Control [${targetId}] is a ${role}, not a link — use click instead.`
  }
  return undefined
}

export type StepEvidence = "Shown" | "NotShown" | "Unclear"

const isToggle = (item: PageElement): boolean =>
  isRadioControl(item) || item.type === "checkbox" || item.role === "checkbox" || item.role === "switch"

const toggleState = (item: PageElement): string => JSON.stringify([item.checked, item.selected, item.pressed])

/** @throws {never} */
export function pageContent({ result }: LinkObservation): string {
  return JSON.stringify([
    result.url, result.title, result.text, result.structuredRegions?.pageHeading,
    result.blockers.map((item) => [item.kind, item.label, item.text]),
    result.elements.map((item) => [
      item.targetSelector, item.frame?.index, item.label, item.href, item.value, item.hasInput, item.disabled,
      item.checked, item.selected, item.pressed, item.expanded, item.options?.map((option) => option.selected),
    ]),
  ])
}

/** @throws {never} */
export function pageShows(observation: LinkObservation): string {
  return observation.documentId + pageContent(observation)
}

const pageView = ({ result }: LinkObservation): string =>
  JSON.stringify(result.elements.map((item) => [item.targetSelector, item.inViewport, item.bounds?.x, item.bounds?.y, item.scroll?.x, item.scroll?.y]))

// spec/app/execution.md, "Actual readback establishes completion and a mismatch establishes a visible block"
/** @throws {never} */
export function stepEvidence(step: {
  readonly operation: WalkthroughStepOperation
  readonly target: PageElement
  readonly entered?: string
  readonly typed?: boolean
  readonly before: LinkObservation
  readonly after: LinkObservation
}): StepEvidence {
  const { operation, target, before, after } = step
  const entered = (step.entered ?? "").trim().toLowerCase()
  const found = after.result.elements.filter((item) =>
    item.targetSelector === target.targetSelector && item.frame?.index === target.frame?.index && item.tag === target.tag)
  const control = target.targetSelector && found.length === 1 ? found[0] : undefined
  const samePage = before.documentId === after.documentId
  if (operation === "fill") {
    if (step.typed) return "Shown"
    if (!samePage || control?.hasInput === undefined) return "Unclear"
    if (entered === "" || !control.hasInput) return (entered === "") === !control.hasInput ? "Shown" : "NotShown"
    return step.typed === undefined && target.hasInput === false ? "Shown" : "Unclear"
  }
  if (operation === "select") {
    const chosen = control?.options?.filter((option) => option.selected) ?? []
    if (chosen.length === 0) return "Unclear"
    return chosen.some((option) => [option.label, option.value].some((text) => text?.trim().toLowerCase() === entered)) ? "Shown" : "NotShown"
  }
  if (samePage && control !== undefined && isToggle(target)) {
    return toggleState(control) === toggleState(target) ? "Unclear" : "Shown"
  }
  if (samePage && operation === "dismissBlocker") {
    return found.length === 0 || after.result.blockers.length < before.result.blockers.length ? "Shown" : "Unclear"
  }
  if (pageShows(before) !== pageShows(after)) return "Shown"
  return operation === "scroll" && pageView(before) !== pageView(after) ? "Shown" : "Unclear"
}

export function detectDarkPatterns(element: PageElement): readonly DarkPatternKind[] {
  const flags = new Set<DarkPatternKind>()
  for (const upstream of element.darkPatternFlags ?? []) {
    if (Schema.is(DarkPatternKind)(upstream)) flags.add(upstream)
  }
  const combined = [element.label, element.group, element.heading, element.nearbyText, element.rowText].filter(Boolean).join(" ")
  const type = (element.type ?? "").toLowerCase()
  if ((type === "checkbox" || element.role === "checkbox" || element.role === "switch") && element.checked === true && recurringPattern.test(combined)) {
    flags.add("pre-checked-opt-in")
  }
  if ((type === "radio" || element.role === "radio") && element.checked === true && recurringPattern.test(combined)) {
    flags.add("recurring-default")
  }
  if ((type === "radio" || element.role === "radio" || type === "checkbox") && element.checked === true && feePattern.test(combined)) {
    flags.add("paid-default-addon")
  }
  if (sponsoredPattern.test(combined)) flags.add("sponsored-listing")
  if (confirmshamePattern.test(combined)) flags.add("confirmshaming")
  if (feePattern.test(combined) && !flags.has("paid-default-addon")) flags.add("convenience-fee")
  return [...flags]
}

type PrivateFormContext = {
  readonly hasPrivateInputs: boolean
  readonly hasAuthInputs: boolean
  readonly hasUnfilledRequiredPrivateInputs: boolean
  readonly hasSavedPaymentMethod: boolean
  readonly privateFormKeys: ReadonlySet<string>
  readonly privateFrameKeys: ReadonlySet<string>
}

function isSavedPaymentMethodChoice(element: PageElement): boolean {
  const label = (element.label ?? "").trim()
  const role = (element.role ?? "").toLowerCase()
  if ((element.tag === "select" || role === "combobox") && (element.options?.length ?? 0) > 1) {
    return element.options?.some((option) => savedMethodOptionPattern.test(option.label ?? "")) === true ||
      (paymentMethodControlPattern.test(label) && element.options?.some((option) => !/^\s*(?:new|add|select|choose)\b/iu.test(option.label ?? "")) === true)
  }
  const type = (element.type ?? "").toLowerCase()
  if (type === "radio" || role === "radio") {
    return savedMethodOptionPattern.test(label)
  }
  return false
}

function frameScopeKey(element: PageElement): string {
  return element.frame ? `frame:${element.frame.index}` : "main"
}

function formScopeKey(element: PageElement): string | undefined {
  return element.form ? `${frameScopeKey(element)}|form:${element.form.index}` : undefined
}

export function isPrivateInputElement(element: PageElement, context?: PrivateFormContext): boolean {
  const label = [element.label, element.title, element.fieldName].filter(Boolean).join(" ").trim()
  const type = (element.type ?? "").toLowerCase()
  return element.sensitive != null ||
    type === "password" ||
    fileInputPattern.test(type) ||
    ((isEditableControl(element) || element.tag === "select") && (
      personOnlyLabelPattern.test(label) || paymentInputPattern.test(label) ||
      element.consequence === "person_only" ||
      (context?.hasAuthInputs === true && (type === "email" || loginIdentifierPattern.test(label)))
    ))
}

export function isAuthOrOtpInput(element: PageElement): boolean {
  const label = (element.label ?? "").trim()
  const type = (element.type ?? "").toLowerCase()
  const sens = (element.sensitive ?? "").toLowerCase()
  return type === "password" ||
    sens === "password" ||
    sens === "verification-code" ||
    sens === "one-time-code" ||
    sens === "otp" ||
    (isEditableControl(element) && authCodeInputPattern.test(label))
}

function isOptionalPrivateInput(element: PageElement): boolean {
  const combined = [element.label, element.title, element.nearbyText, element.group].filter(Boolean).join(" ")
  return optionalPrivateFieldPattern.test(combined)
}

function isUnfilledPrivateInput(element: PageElement): boolean {
  if (isOptionalPrivateInput(element)) return false
  return isPrivateInputElement(element) &&
    element.hasInput !== true &&
    element.edited !== true &&
    !(element.value && element.value.trim() !== "")
}

export function loginIdentifiers(result: LinkObservation["result"]): readonly PageElement[] {
  const loginPage = [URL.parse(result.url)?.pathname, result.title, result.structuredRegions?.pageHeading].some((text) => text && loginPagePattern.test(text))
  return loginPage ? result.elements.filter((item) => !item.disabled && isEditableControl(item) &&
    (item.type === "email" || loginIdentifierPattern.test(item.label ?? item.fieldName ?? ""))) : []
}

export function hasLoginIdentifier(result: LinkObservation["result"]): boolean {
  return loginIdentifiers(result).length > 0
}

export function collectPrivateFormContext(result: LinkObservation["result"]): PrivateFormContext {
  const privateFormKeys = new Set<string>()
  const privateFrameKeys = new Set<string>()
  const savedMethodFormKeys = new Set<string>()
  const savedMethodFrameKeys = new Set<string>()
  let hasSavedPaymentMethod = false
  for (const element of result.elements) {
    if (!isSavedPaymentMethodChoice(element)) continue
    hasSavedPaymentMethod = true
    const fKey = formScopeKey(element)
    if (fKey !== undefined) savedMethodFormKeys.add(fKey)
    savedMethodFrameKeys.add(frameScopeKey(element))
  }
  let hasAuthInputs = hasLoginIdentifier(result) || result.structuredRegions?.forms?.some((form) => form.hasPassword === true || form.hasOtp === true) === true
  let hasPrivateInputs = hasAuthInputs
  let hasUnfilledRequiredPrivateInputs = false
  for (const element of result.elements) {
    if (!isPrivateInputElement(element)) continue
    hasPrivateInputs = true
    const authOrOtp = isAuthOrOtpInput(element)
    if (authOrOtp) hasAuthInputs = true
    const unfilled = isUnfilledPrivateInput(element)
    if (unfilled) hasUnfilledRequiredPrivateInputs = true
    const fKey = formScopeKey(element)
    const frKey = frameScopeKey(element)
    const savedMethodInScope = (fKey !== undefined && savedMethodFormKeys.has(fKey)) || savedMethodFrameKeys.has(frKey)
    if (authOrOtp || (unfilled && !savedMethodInScope)) {
      if (fKey !== undefined) privateFormKeys.add(fKey)
      privateFrameKeys.add(frKey)
    }
  }
  return { hasPrivateInputs, hasAuthInputs, hasUnfilledRequiredPrivateInputs, hasSavedPaymentMethod, privateFormKeys, privateFrameKeys }
}

/** @throws {never} */
export function classifyControl(element: PageElement, context?: PrivateFormContext): {
  readonly consequence: Consequence
  readonly inReach: boolean
  readonly darkPatterns: readonly DarkPatternKind[]
} {
  const darkPatterns = detectDarkPatterns(element)
  const label = (element.label ?? element.title ?? "").trim()
  const type = (element.type ?? "").toLowerCase()
  const inReach = element.disabled !== true
  if (isPrivateInputElement(element, context)) {
    return { consequence: "PersonOnly", inReach, darkPatterns }
  }
  const upstreamTier = element.actionTier === "commit" ? "commit" : element.consequence
  if (element.consequence === "person_only") {
    return { consequence: "PersonOnly", inReach, darkPatterns }
  }
  const isDismiss = safeDismissPattern.test(label) && !commitLabelPattern.test(label)
  const isRoutineProgress = routineProgressPattern.test(label)
  const isEditable = isEditableControl(element) || element.tag === "select" || element.role === "combobox"
  const isChoiceControl = type === "checkbox" || type === "radio" || element.role === "checkbox" || element.role === "radio" || element.role === "switch"
  const role = (element.role ?? "").toLowerCase()
  const isNavControl = role === "tab" || ((element.tag === "a" || role === "link") &&
    role !== "button" && Boolean(element.href) && !element.href?.startsWith("#"))
  const isButtonLike = !isEditable && !isChoiceControl && !isNavControl && (
    element.tag === "button" || role === "button" || role === "menuitem" || role === "link" || element.tag === "a" ||
    (element.tag === "input" && (type === "submit" || type === "button")) || element.submits === true
  )
  const fKey = formScopeKey(element)
  const inPrivateScope = fKey !== undefined
    ? context?.privateFormKeys.has(fKey) === true
    : context?.privateFrameKeys.has(frameScopeKey(element)) === true
  if (!isEditable && !isDismiss && (permissionActionPattern.test(label) || (!isChoiceControl && logoutActionPattern.test(label)))) {
    return { consequence: "PersonOnly", inReach, darkPatterns }
  }
  if (isButtonLike && !isDismiss && (
    codeDeliveryPattern.test(label) ||
    directAuthButtonPattern.test(label) ||
    (inPrivateScope && (element.submits === true || privateFormSubmitPattern.test(label))) ||
    (context?.hasAuthInputs === true && privateAuthSubmitPattern.test(label))
  )) {
    return { consequence: "PersonOnly", inReach, darkPatterns }
  }
  // spec/app/execution.md, "Each step has a consequence class, and Grace takes only the steps that are hers"
  if (upstreamTier === "commit" && !isDismiss && (isChoiceControl || (isButtonLike && quotePreviewPattern.test(label)))) {
    return { consequence: "PersonOnly", inReach, darkPatterns }
  }
  if (upstreamTier === "commit" && isButtonLike && isRoutineProgress && !isDismiss &&
      (context?.hasPrivateInputs === true || !pageCommandSafeButtonPattern.test(label))) {
    return { consequence: "PersonOnly", inReach, darkPatterns }
  }
  if (upstreamTier === "commit" && !isEditable && !isChoiceControl && !isNavControl && !isDismiss && !isRoutineProgress) {
    return { consequence: "Commit", inReach, darkPatterns }
  }
  if (isButtonLike && !isDismiss && !isRoutineProgress && (
    commitLabelPattern.test(label) ||
    ((element.submits === true || type === "submit" || element.tag === "button") && commentSubmitPattern.test(label))
  )) {
    return { consequence: "Commit", inReach, darkPatterns }
  }
  if (isEditable) {
    const isSearch = element.role === "searchbox" || type === "search" || /^search\b/iu.test(label)
    return { consequence: isSearch ? "Routine" : "AskFirst", inReach, darkPatterns }
  }
  return { consequence: "Routine", inReach, darkPatterns }
}

function controlState(element: PageElement, consequence: Consequence, cleaned: typeof cleanText): string {
  const parts: string[] = []
  if (element.checked === true) parts.push("checked")
  if (element.checked === false && (element.type === "checkbox" || element.type === "radio" || element.role === "checkbox" || element.role === "radio")) parts.push("unchecked")
  if (element.selected === true) parts.push("selected")
  if (element.pressed === true) parts.push("pressed")
  if (element.expanded === true) parts.push("expanded")
  if (element.expanded === false) parts.push("collapsed")
  if (element.disabled === true) parts.push("disabled")
  const editable = isEditableControl(element) || element.tag === "select"
  const ordinary = element.sensitive == null && consequence !== "PersonOnly"
  if (ordinary && editable) {
    if (element.required) parts.push("required")
    if (element.hasInput != null) parts.push(element.hasInput ? "filled" : "empty")
  }
  if (ordinary && (element.tag === "select" || element.options?.length)) {
    const selected = (element.options ?? []).filter(option => option.selected).map(option => cleaned(option.label, 48)).filter(Boolean)
    if (selected.length > 0) parts.push(`selected=${selected.slice(0, 8).join(", ")}`)
  } else if (ordinary && element.value && element.value.trim() !== "") {
    parts.push(`value=${cleaned(element.value, 48)}`)
  }
  return parts.join(", ")
}

function controlPriority(element: PageElement, consequence: Consequence): number {
  const selector = element.targetSelector ?? ""
  const role = (element.role ?? "").toLowerCase()
  const type = (element.type ?? "").toLowerCase()
  const inFooter = footerSelectorPattern.test(selector)
  const inDialog = dialogSelectorPattern.test(selector)
  const inHeaderOrNav = headerOrNavSelectorPattern.test(selector)
  const isInteractive =
    isEditableControl(element) ||
    element.tag === "select" ||
    element.tag === "button" ||
    role === "button" ||
    role === "combobox" ||
    role === "checkbox" ||
    role === "radio" ||
    role === "switch" ||
    type === "checkbox" ||
    type === "radio" ||
    element.submits === true ||
    element.expanded !== undefined
  if (consequence === "Commit" || consequence === "PersonOnly" || inDialog || element.focused === true || element.edited === true) return 0
  if (!inFooter && isInteractive) return 1
  if (!inFooter && !inHeaderOrNav && element.scrollOnly !== true) return 2
  if (!inFooter && (role === "tab" || role === "menuitem" || inHeaderOrNav)) return 3
  if (element.scrollOnly === true) return 4
  return 5
}

function extractMissingPageDetails(
  rawText: string,
  regions: readonly RedactedRegion[],
  matches: (line: string) => boolean,
  maxLength: number,
  fallbackToAll = false,
): string {
  const existing = regions.map((region) => `${region.heading} ${region.text}`).join(" ").toLowerCase()
  if (fallbackToAll && existing.trim() === "") return cleanText(rawText, maxLength)
  const picked: string[] = []
  const seen = new Set<string>()
  for (const segment of rawText.split(/[\r\n]+/u)) {
    const cleaned = cleanText(segment, 180)
    if (cleaned === "" || !matches(cleaned)) continue
    const lower = cleaned.toLowerCase()
    if (seen.has(lower) || existing.includes(lower)) continue
    seen.add(lower)
    picked.push(cleaned)
    if (joinSentences(picked).length >= maxLength) break
  }
  return cleanText(picked.join("\n"), maxLength)
}

function collectStructuredRegions(result: LinkObservation["result"], hideNonBlockingCookieFooter: boolean, cleaned: typeof cleanText): {
  readonly regions: RedactedRegion[]
  readonly upstreamWarnings: string[]
} {
  const sr = result.structuredRegions
  const regions: RedactedRegion[] = []
  const upstreamWarnings: string[] = []
  const seenTexts = new Set<string>()
  const addRegion = (heading: string, text: string, darkPatterns: DarkPatternKind[]) => {
    if (!heading && !text) return
    const key = `${heading.toLowerCase()}|${text.toLowerCase()}`
    if (seenTexts.has(key)) return
    seenTexts.add(key)
    regions.push({ heading, text, darkPatterns })
  }
  const toFlags = (raw: readonly string[] | undefined, text: string): DarkPatternKind[] => {
    const out: DarkPatternKind[] = []
    for (const flag of raw ?? []) {
      if (Schema.is(DarkPatternKind)(flag) && !out.includes(flag)) out.push(flag)
    }
    if (sponsoredPattern.test(text) && !out.includes("sponsored-listing")) out.push("sponsored-listing")
    return out
  }
  if (sr) {
    for (const dp of sr.darkPatterns ?? []) {
      const label = cleaned(dp.label ?? dp.text, 96)
      upstreamWarnings.push(label ? `${dp.kind}: ${label}` : dp.kind)
    }
    for (const card of (sr.cards ?? []).slice(0, 8)) {
      const text = cleaned((card.textLines ?? []).join("\n"), 320)
      const heading = cleaned(card.heading, 80)
      addRegion(heading, text, toFlags(card.darkPatterns, text))
    }
    for (const table of (sr.tables ?? []).slice(0, 4)) {
      const rows = (table.rows ?? []).slice(0, 6).map((row) => row.cells.join(" | ")).join("\n")
      const text = cleaned(rows || (table.columns ?? []).join(" | "), 320)
      const heading = cleaned(table.caption ?? table.heading, 80)
      addRegion(heading || "Table", text, toFlags(undefined, text))
    }
    for (const landmark of (sr.landmarks ?? []).slice(0, 4)) {
      const text = cleaned(landmark.textPreview, 320)
      const heading = cleaned(landmark.heading ?? landmark.label ?? landmark.role, 80)
      if (hideNonBlockingCookieFooter && (cookieNoticeHeadingPattern.test(heading) || /\bwe\s+use\s+cookies\b/iu.test(text))) continue
      if (text) addRegion(heading, text, toFlags(undefined, text))
    }
  }
  const fallbackRegions = sr?.regions ?? result.statementRegions?.regions.map((region) => ({
    heading: region.heading ?? region.authorLabel ?? null,
    label: region.authorLabel ?? null,
    fragments: region.fragments,
    darkPatternFlags: [] as string[],
  })) ?? []
  for (const region of fallbackRegions.slice(0, 12)) {
    if (regions.length >= 12) break
    const text = cleaned(region.fragments.join("\n"), 320)
    const heading = cleaned(region.heading ?? region.label, 80)
    addRegion(heading, text, toFlags(region.darkPatternFlags, text))
  }
  return { regions: regions.slice(0, 12), upstreamWarnings }
}

function checkoutDetails(text: string): RedactedPageSummary["checkout"] {
  const unique = (pattern: RegExp) => {
    const found = new Set([...text.matchAll(pattern)].map((match) => match[1].replace(/\s+/gu, " ")))
    return found.size === 1 ? [...found][0] : undefined
  }
  const total = unique(/\b(?:grand\s+)?total(?:\s+(?:amount|due|today))?[\s:.]*(\$\s*[\d,]+(?:\.\d{2})?)\b(?![./]\d|\/)/giu)
  const rate = /\btotal\s+rate\b/iu.test(text)
    ? unique(/\btotal\s+rate[\s:.]*(\$\s*[\d,]+(?:\.\d{2})?\s*(?:\/\s*|per\s+)(?:hr|hour))\b/giu)
    : unique(/\bhourly\s+rate[\s:.]*(\$\s*[\d,]+(?:\.\d{2})?\s*(?:\/\s*|per\s+)(?:hr|hour))\b/giu)
  const method = unique(/(?<!\b(?:use|choose|select|switch to)\s)\b((?:Visa|Mastercard|Discover|Amex)\s*(?:[•*]{2,}|ending\s+(?:in\s+)?)\s*\d{4})\b/giu)
  if (!total && !method && !rate) return undefined
  return { ...(total ? { total } : {}), ...(method ? { method } : {}), ...(rate ? { rate } : {}) }
}

/** @throws {never} */
export function observedCheckout(summary: RedactedPageSummary | undefined, target: string) {
  const control = summary?.controls.find((item) => item.id === target)
  if (!summary || !control || control.consequence !== "Commit" ||
      !/\b(?:pay|payment|order|purchase|book|booking|request|ride|trip|hire)\b/iu.test(control.label) ||
      /\b(?:cancel|delete|remove|refund)\b/iu.test(control.label)) return undefined
  const optionName = /^request\s+(.+)$/iu.exec(control.label)?.[1]?.toLowerCase()
  const choices = !optionName ? [] : summary.controls.filter((item) => {
    const option = item.label.toLowerCase()
    return item.role === "option" && (option === optionName || option.startsWith(optionName + ". ") || option.startsWith(optionName + " "))
  })
  const selected = choices.filter((item) => item.state.includes("selected"))
  const choice = selected.length === 1 ? selected[0] : choices.length === 1 ? choices[0] : undefined
  const priceLabel = choice?.label ?? control.label
  const prices = new Set([...priceLabel.matchAll(/\$\s*[\d,]+(?:\.\d{2})?\b/gu)].map((match) => match[0]))
  if (summary.checkout?.total) prices.add(summary.checkout.total)
  const amounts = new Set([...prices].map((price) => Math.round(Number(price.replace(/[$,\s]/gu, "")) * 100)).filter(Number.isSafeInteger))
  const amount = amounts.size === 1 ? [...amounts][0] : undefined
  const suffix = [summary.checkout?.rate, summary.checkout?.method].filter(Boolean).join(" · ")
  return { amount, conflicting: amounts.size > 1, suffix }
}

/** @throws {never} */
export function safeLocation(raw: string): string {
  const parsed = URL.parse(raw)
  if (!parsed) return ""
  parsed.username = ""
  parsed.password = ""
  const sensitive = /^(?:access_token|id_token|refresh_token|auth|token|otp|code|password|pwd|passcode|cvv|cvc|card_number|session|session_id)$/iu
  for (const key of [...parsed.searchParams.keys()]) if (sensitive.test(key)) parsed.searchParams.delete(key)
  if (/(?:^#|[?&])(?:access_token|id_token|code|token|password|session)=/iu.test(parsed.hash)) parsed.hash = ""
  return parsed.href
}

function privateFieldValues(result: LinkObservation["result"], context: PrivateFormContext): string[] {
  return result.elements.flatMap((item) => isPrivateInputElement(item, context) && item.value?.trim() ? [item.value.trim()] : [])
}

const codeEchoPattern = /\b(?:cvv2?|cvc2?|csc|cid|security|pin|code|invalid|incorrect|wrong|error)\b|\bnot (?:valid|right|correct)\b/iu

const wholeValue = (secret: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}]|\\p{N}[.,]|[$£€]\\s?)${secret.replace(/[\\^$.*+?()[\]{}|/]/gu, "\\$&")}(?![\\p{L}\\p{N}]|[.,]\\p{N})`, "gu")

// spec/app/conversation.md, "Detected private content is removed before the conversation continues"
function hideEchoes(text: string, fields: readonly string[]): string {
  return fields.reduce((safe, secret) => {
    if (secret.length >= 8) return safe.replaceAll(secret, "****")
    if (secret.length < 3) return safe
    return safe.replace(wholeValue(secret), (found, at: number) => {
      const line = `${safe.slice(Math.max(0, at - 80), at).split("\n").at(-1) ?? ""}#${safe.slice(at + found.length, at + found.length + 80).split("\n")[0]}`
      return secret.length > 3 || codeEchoPattern.test(line) ? "****" : found
    })
  }, text)
}

function withoutOwnEcho(item: PageElement, context: PrivateFormContext): PageElement {
  const secret = item.value?.trim()
  if (!secret || !isPrivateInputElement(item, context)) return item
  const { label, title, nearbyText, rowText } = item
  return { ...item, ...Object.fromEntries(Object.entries({ label, title, nearbyText, rowText })
    .flatMap(([key, text]) => typeof text === "string" ? [[key, text.replace(wholeValue(secret), "****")]] : [])) }
}

const fixedPageKeys = new Set(["documentId", "frameScope", "snapshotId", "readyState", "id", "tag", "role", "type", "kind", "consequence", "actionTier", "sensitive"])

const takesCode = (item: PageElement) => item.tag === "input" &&
  (item.sensitive === "one-time-code" || item.sensitive === "otp" || item.sensitive === "verification-code" ||
    /\b(?:one[- ]time|verification|sign[- ]in|security) code\b/iu.test(item.label ?? ""))

const isCardNumber = (item: PageElement) => item.tag === "input" && /\bcard\s*(?:number|no\b|#)/iu.test(item.label ?? "")

// spec/app/billKind.md, "A page proves a payment only by saying so beside a number read from it, and a possible failure is not a failure"
const isCardCode = (item: PageElement, elements: readonly PageElement[]) => takesCode(item) &&
  item.sensitive !== "one-time-code" && item.sensitive !== "otp" && item.sensitive !== "verification-code" &&
  (item.sensitive === "payment-card" || /cvv|cvc|csc/iu.test(`${item.fieldName ?? ""} ${item.label ?? ""}`) ||
    (/\b(?:security|verification) code\b/iu.test(item.label ?? "") &&
      elements.some((other) => isCardNumber(other) && frameScopeKey(other) === frameScopeKey(item) && formScopeKey(other) === formScopeKey(item))))

// spec/app/browserControls.md, "Story: Find a sign-in code"
/** @throws {never} */
export function websiteCodeHelp(seen: LinkObservation, mailbox: boolean) {
  const page = seen.result
  const field = page.elements.find((item) => item.tag === "input" && item.inViewport && !item.disabled && !item.frame && takesCode(item))
  if (!field || field.hasInput) return "NoCodeHelp"
  const text = [page.text, page.structuredRegions?.pageHeading, field.nearbyText, field.heading,
    ...page.structuredRegions?.cards?.flatMap((card) => card.textLines ?? []) ?? []].join(" ").replace(/\s+/gu, " ")
  if (!/\b(?:sent|emailed|texted|delivered)\b/iu.test(text) || /\b(?:not|never|couldn['’]t|unable to|failed to)\s+(?:be |been )?(?:send|sent|deliver|delivered|email|text)\b/iu.test(text)) return "NoCodeHelp"
  const email = /\b(?:e-?mail(?:ed)?|inbox)\b/iu.test(text)
  const phone = /\b(?:text(?:ed| message)?|SMS|phone|mobile)\b/iu.test(text)
  return codeHelp(email === phone ? "CodeUnknown" : email ? "CodeByEmail" : "CodeByText", mailbox)
}

function maskEchoes(value: unknown, fields: readonly string[]): unknown {
  if (typeof value === "string") return hideEchoes(value, fields)
  if (Array.isArray(value)) return value.map((entry: unknown) => maskEchoes(entry, fields))
  if (!value || typeof value !== "object") return value
  return Object.fromEntries(Object.entries(value).map(([key, entry]) =>
    [key, fixedPageKeys.has(key) ? entry : maskEchoes(entry, fields)]))
}

/** @throws {never} */
export function withoutPrivateInputs(observation: LinkObservation): LinkObservation {
  const result = observation.result
  const context = collectPrivateFormContext(result)
  const fields = privateFieldValues(result, context)
  const url = safeLocation(result.url)
  if (!context.hasPrivateInputs && url === result.url) return observation
  const elements = result.elements.map((item) => isPrivateInputElement(item, context)
    ? { ...withoutOwnEcho(item, context), value: null, hasInput: item.hasInput || Boolean(item.value), options: [] }
    : item)
  const safe = { ...observation, result: { ...result, url, elements } }
  if (!fields.length) return safe
  const masked = maskEchoes(safe, fields)
  return Schema.is(LinkObservation)(masked) ? masked : {
    documentId: observation.documentId, frameScope: "main",
    result: { snapshotId: result.snapshotId, complete: true, readyState: result.readyState, url: "", blockers: [], elements: [] },
  }
}

/** @throws {never} */
export function summarizeRedactedPage(observation: LinkObservation, fallbackUrl: string): RedactedPageSummary {
  const { documentId } = observation
  const privateContext = collectPrivateFormContext(observation.result)
  const result = { ...observation.result, elements: observation.result.elements.map((item) => withoutOwnEcho(item, privateContext)) }
  const url = safeLocation(result.url || fallbackUrl)
  const fields = privateFieldValues(result, privateContext)
  const mask = (text: string) => hideEchoes(text, fields)
  const cleaned = (text: string | null | undefined, size: number) => cleanText(mask(text ?? ""), size)
  const text = mask(result.text ?? "")
  const origin = URL.parse(url)?.origin ?? ""
  const checkout = checkoutDetails(text)
  const title = cleaned(result.title, 120)
  const primaryHeading = cleaned(
    result.structuredRegions?.pageHeading ?? result.structuredRegions?.primaryHeading ?? result.statementRegions?.primaryHeading,
    120,
  )
  const elementById = new Map(result.elements.map((item) => [item.id, item]))
  const isConsentAcceptRef = (ref: string | null | undefined): boolean => {
    if (!ref) return false
    const label = cleaned(elementById.get(ref)?.label ?? elementById.get(ref)?.title, 96)
    return label !== "" && consentAcceptPattern.test(label)
  }
  const blockers: RedactedBlocker[] = result.blockers.slice(0, 8).map((blocker) => ({
    kind: blocker.kind,
    covers: blocker.covers,
    label: cleaned(blocker.text ?? blocker.label, 80),
    dismissRef: blocker.rejectRef ?? (isConsentAcceptRef(blocker.ref) ? undefined : blocker.ref) ?? undefined,
  }))
  const hasNonBlockingCookieBanner = blockers.some((b) => b.kind === "cookie-consent" && b.covers === "partial" && b.dismissRef === undefined)
  const { regions: collectedRegions, upstreamWarnings } = collectStructuredRegions(result, hasNonBlockingCookieBanner, cleaned)
  let regions = collectedRegions
  if (text) {
    const alertSnippet = extractMissingPageDetails(text, regions, (line) => alertDetailLinePattern.test(line), 320)
    if (alertSnippet !== "") {
      regions = [{ heading: "Page alert", text: alertSnippet, darkPatterns: [] }, ...regions]
    }
    const detailSnippet = extractMissingPageDetails(
      text,
      regions,
      (line) => keyDetailLinePattern.test(line) || productCodeLinePattern.test(line),
      regions.length === 0 ? 600 : 420,
      regions.length === 0,
    )
    if (detailSnippet !== "") {
      const detailRegion: RedactedRegion = {
        heading: regions.length === 0 ? (primaryHeading || title || "Page") : "Visible details",
        text: detailSnippet,
        darkPatterns: [],
      }
      regions = regions.length >= MAX_REDACTED_REGIONS
        ? [...regions.slice(0, MAX_REDACTED_REGIONS - 1), detailRegion]
        : [...regions, detailRegion]
    }
  }
  regions = regions.slice(0, MAX_REDACTED_REGIONS)
  const seenIds = new Set<string>()
  const duplicates = new Set<string>()
  for (const element of result.elements) {
    if (seenIds.has(element.id)) duplicates.add(element.id)
    seenIds.add(element.id)
  }
  const candidateControls: { readonly index: number; readonly priority: number; readonly control: RedactedControl }[] = []
  const targets: PageTarget[] = []
  const warnings = new Set<string>(upstreamWarnings)
  const { hasPrivateInputs, hasAuthInputs, hasUnfilledRequiredPrivateInputs, hasSavedPaymentMethod } = privateContext
  for (const [index, element] of result.elements.entries()) {
    if (duplicates.has(element.id)) continue
    const { consequence, inReach, darkPatterns } = classifyControl(element, privateContext)
    const label = cleaned(element.label ?? element.title ?? element.fieldName, 96)
    targets.push({ id: element.id, consequence, inReach })
    if (darkPatterns.includes("pre-checked-opt-in") || darkPatterns.includes("recurring-default")) {
      warnings.add(`Pre-selected recurring or opt-in control: ${label || element.id}`)
    }
    if (darkPatterns.includes("paid-default-addon")) {
      warnings.add(`Pre-selected paid option or fee: ${label || element.id}`)
    }
    if (darkPatterns.includes("sponsored-listing")) {
      warnings.add(`Sponsored or promotional content detected near: ${label || element.id}`)
    }
    if ((label !== "" || element.role || isEditableControl(element)) &&
        !consentAcceptPattern.test(label) &&
        !(hasNonBlockingCookieBanner && cookiePreferencesButtonPattern.test(label))) {
      candidateControls.push({
        index,
        priority: controlPriority(element, consequence),
        control: {
          id: element.id,
          tag: element.tag,
          role: controlRoleLabel(element),
          label: label || element.id,
          group: cleaned(element.group, 64),
          heading: cleaned(element.heading, 64),
          state: controlState(element, consequence, cleaned),
          consequence,
          inReach,
          darkPatterns,
          options: consequence === "PersonOnly" || element.sensitive != null ? [] : (element.options ?? []).slice(0, 12).map((option) => cleaned(option.label, 48)).filter(Boolean),
        },
      })
    }
  }
  const controls = candidateControls
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .slice(0, MAX_REDACTED_CONTROLS)
    .sort((a, b) => a.index - b.index)
    .map((entry) => entry.control)
  for (const blocker of blockers) {
    if (blocker.dismissRef && !seenIds.has(blocker.dismissRef)) {
      seenIds.add(blocker.dismissRef)
      targets.push({ id: blocker.dismissRef, consequence: blocker.kind === "cookie-consent" ? "PersonOnly" : "Routine", inReach: true })
    }
    if (blocker.kind === "modal" || (blocker.kind === "cookie-consent" && (blocker.covers !== "partial" || blocker.dismissRef !== undefined))) {
      warnings.add(`Overlay (${blocker.kind})${blocker.label ? `: ${blocker.label}` : ""}${blocker.dismissRef ? ` [dismiss ref ${blocker.dismissRef}]` : ""}`)
    }
  }
  const facts: PageFact[] = []
  if (primaryHeading !== "") facts.push({ name: "heading", valueRef: primaryHeading, quoteRef: primaryHeading })
  if (title !== "") facts.push({ name: "title", valueRef: title, quoteRef: title })
  for (const [index, region] of regions.slice(0, MAX_REDACTED_REGIONS).entries()) {
    if (region.text !== "") {
      facts.push({ name: region.heading || `region-${index + 1}`, valueRef: region.text.slice(0, 120), quoteRef: region.text.slice(0, 120) })
    }
  }
  return {
    url,
    origin,
    title,
    primaryHeading,
    domRevision: result.domRevision ?? 0,
    documentId,
    snapshotId: result.snapshotId,
    ...(checkout ? { checkout } : {}),
    blockers,
    regions,
    controls,
    targets,
    facts,
    darkPatternWarnings: [...warnings],
    hasPrivateInputs,
    hasAuthInputs,
    asksForCode: result.structuredRegions?.forms?.some((form) => form.hasOtp === true) === true ||
      result.elements.some((item) => item.disabled !== true && takesCode(item) && !isCardCode(item, result.elements)),
    cardCodeLabels: result.elements.filter((item) => isCardCode(item, result.elements)).map((item) => (item.label ?? "").replace(/[\s:*.]+$/u, "").trim().toLowerCase()),
    hasUnfilledRequiredPrivateInputs,
    hasSavedPaymentMethod,
  }
}

/** @throws {never} */
export function formatRedactedPageLines(summary: RedactedPageSummary): readonly string[] {
  const lines: string[] = []
  const parsedUrl = URL.parse(summary.url)
  if (parsedUrl) {
    const location = cleanText(`${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`, 160)
    if (location !== "") lines.push(`Page location: ${location}.`)
  }
  const heading = summary.primaryHeading || summary.title
  if (heading !== "") lines.push(`Page heading: “${heading}”.`)
  if (summary.hasAuthInputs) {
    lines.push("Private fields on page: password or one-time verification code inputs are present (PERSON ONLY — do NOT emit walkthroughStep or stageCommitment for sign-in or verification; ask the person to enter their credentials or code and submit directly on the website, then let you know when done, with actions: []). If the person explicitly asked to proceed without logging in (guest pay, one-time payment, or account lookup) and a guest or lookup link or button is listed in Visible controls, click that control instead of asking them to sign in.")
  } else if (summary.hasUnfilledRequiredPrivateInputs && summary.hasSavedPaymentMethod) {
    lines.push("Private payment fields on page: new bank or card inputs are PERSON ONLY, but a saved payment method selector is available — select the requested saved payment method instead of entering new bank or card numbers, and do not re-fill fields whose visible value already matches.")
  } else if (summary.hasUnfilledRequiredPrivateInputs) {
    lines.push("Private payment fields on page: sensitive card, bank, or account inputs are PERSON ONLY — do NOT emit walkthroughStep for them; ask the person to enter them directly on the website and let you know when done.")
  }
  const visibleBlockers = summary.blockers.filter((b) => !(b.kind === "cookie-consent" && b.covers === "partial" && b.dismissRef === undefined))
  if (visibleBlockers.length > 0) {
    const hasModal = visibleBlockers.some((b) => b.kind === "modal")
    lines.push(`Page overlays: ${visibleBlockers.map((b) => b.dismissRef
      ? `${b.kind} (${b.covers}) [dismiss: ${b.dismissRef}]`
      : `${b.kind} (${b.covers})`).join("; ")}.${hasModal ? " A modal dialog is open on top of the page — dismiss or choose the requested button inside the modal before clicking controls behind it." : ""}`)
  }
  if (summary.darkPatternWarnings.length > 0) {
    lines.push(`Caution flags: ${summary.darkPatternWarnings.slice(0, 6).join("; ")}.`)
  }
  if (summary.regions.length > 0) {
    const regionText = joinSentences(summary.regions.slice(0, MAX_REDACTED_REGIONS).map((r) => `${r.heading ? `${r.heading}: ` : ""}${r.text}`))
    lines.push(`Visible page summary: ${regionText}.`)
  }
  if (summary.controls.length > 0) {
    const visible = summary.controls.slice(0, MAX_REDACTED_CONTROLS)
    const listed = visible.map((c) => {
      const section = c.group || (c.heading && c.heading !== c.label ? c.heading : "")
      const extras = [section, c.state, c.consequence === "Commit" ? "REQUIRES APPROVAL" : c.consequence === "PersonOnly" ? "PERSON ONLY" : "", ...c.darkPatterns].filter(Boolean)
      const opts = c.options.length > 0 ? ` options=[${c.options.slice(0, 8).join(", ")}]` : ""
      return `[${c.id}] ${c.role} “${c.label}”${extras.length ? ` (${extras.join(", ")})` : ""}${opts}`
    })
    lines.push(`Visible controls: ${listed.join("; ")}.`)
    if (!summary.hasPrivateInputs) {
      const routine = visible.filter(c => c.inReach && c.consequence === "Routine").map(c => c.id)
      const edits = visible.filter(c => c.inReach && c.consequence === "AskFirst").map(c => c.id)
      if (routine.length > 0) lines.push(`For a requested routine step on this page, issue walkthroughStep yourself with one of these target ids: ${routine.join(", ")}. Open the matching result yourself and verify each requested step in order before preparing a review.`)
      if (edits.length > 0) lines.push(`For ordinary fields ${edits.join(", ")}, use walkthroughStep fill or select with the exact value the person requested. Fill all required fields before staging a change. Ask if the person did not specify a value.`)
    }
    // spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
    if (!summary.hasAuthInputs && visible.some(control => control.consequence === "Commit")) {
      lines.push("Use stageCommitment for each requested change marked REQUIRES APPROVAL, even when free. Describe the proposed change and wait for its own approval before directing a tap. For a priced action, include its displayed final total in amountCents and its currency in stageCommitment. A previous receipt total is not a price for a new action. If the total is unclear, stop and ask.")
    }
  }
  return lines
}

const authCheckboxPattern = /\b(?:authori[sz]e|agree|certif(?:y|ies)|consent|acknowledge|terms\s+(?:and|&)\s+conditions)\b/iu
const upsellCheckboxPattern = /\b(?:auto\s*-?\s*pay|automatic\s+payments?|paperless|marketing|newsletter|promotional|offers?|sms|text\s+(?:alerts?|reminders?)|subscribe|protection\s+plan|roadside|umbrella|add-?on)\b/iu

/** @throws {never} */
export function findUncheckedAuthorizationCheckbox(summary: RedactedPageSummary | undefined): RedactedControl | undefined {
  if (summary === undefined) return undefined
  return summary.controls.find((control) =>
    control.inReach &&
    control.role === "checkbox" &&
    control.consequence === "PersonOnly" &&
    /\bunchecked\b/u.test(control.state) &&
    authCheckboxPattern.test(control.label) &&
    !upsellCheckboxPattern.test(control.label) &&
    control.darkPatterns.length === 0,
  )
}

/** @throws {never} */
export function extractKeyPageDetails(summary: RedactedPageSummary): readonly string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const region of summary.regions) {
    for (const raw of region.text.split(/(?<=[.!?])\s+|[\r\n]+/u)) {
      const piece = raw.trim()
      if (piece.length < 4 || piece.length > 180) continue
      if (!keyDetailLinePattern.test(piece) && !productCodeLinePattern.test(piece)) continue
      const key = piece.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push(piece)
      if (out.length >= 6) return out
    }
  }
  return out
}

type ResolvedWalkthroughTarget =
  | { readonly kind: "matched"; readonly control: RedactedControl }
  | { readonly kind: "ambiguous"; readonly label: string; readonly candidates: readonly RedactedControl[] }
  | { readonly kind: "missing"; readonly normalized: string }

/** @throws {never} */
export function resolveWalkthroughTarget(
  controls: readonly RedactedControl[],
  rawTarget: string,
): ResolvedWalkthroughTarget {
  const normalized = rawTarget.trim().replace(/^\[(.+)\]$/u, "$1")
  const byId = controls.find((item) => item.id === normalized)
  if (byId !== undefined) return { kind: "matched", control: byId }
  const lowered = normalized.toLowerCase()
  const labelMatches = controls.filter((item) => item.label.toLowerCase() === lowered)
  if (labelMatches.length === 1) return { kind: "matched", control: labelMatches[0] }
  if (labelMatches.length > 1) return { kind: "ambiguous", label: normalized, candidates: labelMatches }
  return { kind: "missing", normalized }
}

/** @throws {never} */
export function formatAmbiguousTargetReason(label: string, candidates: readonly RedactedControl[]): string {
  const ids = candidates
    .map((item) => {
      const context = item.heading || item.group
      return context ? `[${item.id}] (${context})` : `[${item.id}]`
    })
    .join(", ")
  return `Multiple controls share the label “${label}” (${ids}); pass the exact numeric control id from Visible controls.`
}

/** @throws {never} */
export function walkthroughStepPayload(action: {
  readonly operation: WalkthroughStepOperation
  readonly target: string
  readonly value?: string
  readonly saved?: FactKind
  readonly option?: string
  readonly direction?: "up" | "down"
}) {
  return {
    operation: action.operation,
    target: action.target,
    ...(action.value !== undefined ? { value: action.value } : {}),
    ...(action.saved !== undefined ? { saved: action.saved } : {}),
    ...(action.option !== undefined ? { option: action.option } : {}),
    ...(action.direction !== undefined ? { direction: action.direction } : {}),
  }
}
