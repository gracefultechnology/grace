// spec/app/billCues.md, "A cue rings one target on the page now, as a ring, a labelled ring, a green check or Grace's working ring"; spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"; spec/app/prep.md, "The person's answer to the fill offer decides whether Grace may fill the task's form"
import { buttonForTheStep, goOnWords, personPresses, type BillTarget, type CueKind, type GraceGuide, type SiteControlKind, type NamedButton, type SiteElement, type SiteGuideRequest } from "../gen/app__billCues.ts"
import type { FillBy } from "../gen/app__prep.ts"
import type { LinkObservation } from "./nativePage.schema.ts"
import { classifyControl, collectPrivateFormContext, hasLoginIdentifier, isAuthOrOtpInput, isEditableControl, loginIdentifiers } from "./walkthrough.schema.ts"
import { foldApostrophes } from "./words.ts"

type PageElement = LinkObservation["result"]["elements"][number]

export type FoundTarget = { readonly nodeId: string; readonly done: boolean }
export type FoundTargets = ReadonlyMap<BillTarget, FoundTarget>

export const targetNames: Readonly<Record<BillTarget, string>> = {
  UsernameBox: "username", PasswordBox: "password", SignInButton: "signin", Balance: "balance", PayCard: "paycard",
  AmountChoice: "amount", PayDate: "date", PayFrom: "from", ContinueButton: "continue", Summary: "summary",
  SubmitPayment: "submit", ConfirmationNumber: "confirmation",
}

const byName = new Map(Object.entries(targetNames).map(([target, name]) => [name, target as BillTarget]))

const wordsOf = (element: PageElement) => (element.label ?? element.title ?? "").normalize("NFC").replace(/\s+/gu, " ").trim()
const typeOf = (element: PageElement) => (element.type ?? "").toLowerCase()
const pressable = (element: PageElement) => element.tag === "button" || element.tag === "a" || element.role === "button" || element.role === "link" ||
  (element.tag === "input" && ["submit", "button", "image"].includes(typeOf(element)))
const typedField = (element: PageElement) => element.tag === "textarea" ||
  (element.tag === "input" && !["hidden", "submit", "button", "reset", "checkbox", "radio", "image", "file"].includes(typeOf(element)))
const secret = (element: PageElement) => element.sensitive === "password" || typeOf(element) === "password"
const entered = (element: PageElement) => element.hasInput === true || element.edited === true ||
  (!secret(element) && (element.value ?? "").trim() !== "")

const identityOf = (element: PageElement) => JSON.stringify([
  element.tag, typeOf(element), element.role, element.fieldName, wordsOf(element), element.href, element.group, element.form?.index, element.frame?.index,
])

/** @throws {never} */
export function controlIdentity(observation: LinkObservation, nodeId: string): string {
  const element = observation.result.elements.find((item) => item.id === nodeId)
  return element === undefined ? "" : identityOf(element)
}

/** @throws {never} */
export function sameControl(observation: LinkObservation, identity: string): string {
  const same = observation.result.elements.filter((element) => element.disabled !== true && identityOf(element) === identity)
  return same.length === 1 ? same[0].id : ""
}

/** @throws {never} */
export function boxIsFilled(observation: LinkObservation, nodeId: string): boolean {
  const element = observation.result.elements.find((item) => item.id === nodeId)
  return element !== undefined && !pressable(element) && (element.checked === true || entered(element))
}

const amountWords = /\b(?:amount|balance|minimum)\b/iu

const sendsPaymentWords = /^(?:submit(?: payment)?|(?:make|send|complete|schedule|authorize) payment|confirm(?: payment)?|pay (?:now|\$\s?\d[\d,]*(?:\.\d{2})?(?: now)?)|(?:confirm|submit|agree) (?:and|&) pay(?: now| \$\s?\d[\d,]*(?:\.\d{2})?)?)$/iu

const pressed: readonly (readonly [BillTarget, RegExp])[] = [
  ["SignInButton", /^(?:sign|log)[ -]?(?:in|on)$/iu],
  ["PayCard", /^(?:pay (?:card|bill|(?:your|my|this) bill)|make a payment)$/iu],
  ["ContinueButton", /^(?:continue|next|review(?: payment)?)$/iu],
  ["SubmitPayment", sendsPaymentWords],
]

function targetOf(element: PageElement, signsIn: boolean, submits: boolean): BillTarget | undefined {
  if (secret(element)) return "PasswordBox"
  const words = wordsOf(element)
  if (pressable(element)) return pressed.find(([, pattern]) => pattern.test(words))?.[0]
  const type = typeOf(element)
  if (type === "date" || (typedField(element) && /\bdate\b/iu.test(words))) return "PayDate"
  if (element.tag === "select" || type === "radio") {
    if (/\b(?:pay from|from account|checking|savings)\b/iu.test(`${words} ${element.group ?? ""}`)) return "PayFrom"
    if (type === "radio" && (amountWords.test(words) || /amount/iu.test(element.fieldName ?? ""))) return submits ? "Summary" : "AmountChoice"
    return undefined
  }
  if (typedField(element) && amountWords.test(words)) return submits ? "Summary" : "AmountChoice"
  if (typedField(element) && signsIn) return "UsernameBox"
  return undefined
}

type ShownTarget = { readonly target: BillTarget; readonly element: PageElement; readonly done: boolean }

function targetsShown(observation: LinkObservation): readonly ShownTarget[] {
  const elements = observation.result.elements.filter((element) => element.disabled !== true)
  const passwordForms = new Set(elements.filter(secret).map((element) => element.form?.index))
  const nameAlone = passwordForms.size === 0 ? loginIdentifiers(observation.result) : []
  const submits = hasSubmitButton(elements)
  return elements.flatMap((element) => {
    const target = targetOf(element, nameAlone.includes(element) || (element.form != null && passwordForms.has(element.form.index)), submits)
    if (target === undefined) return []
    return [{ target, element, done: target === "AmountChoice" || target === "PayFrom" ? element.checked === true || entered(element) : entered(element) }]
  })
}

export function shownBillTargets(observation: LinkObservation, nodeId?: string): ReadonlySet<BillTarget> {
  return new Set(targetsShown(observation).flatMap(({ target, element }) => nodeId === undefined || element.id === nodeId ? [target] : []))
}

// spec/app/billCues.md, "Of two buttons with the same name, the ring goes to the one in the form she is filling in, or to neither"
const spokenWords = (text: string) => foldApostrophes(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()

function nameToldToTap(names: readonly string[], words: string): string | undefined {
  const said = ` ${spokenWords(words)} `.replace(/ tap (?:on |the )+/gu, " tap ")
  const told = names.map((name) => ({ name, at: said.indexOf(` tap ${spokenWords(name)} `) })).filter(({ at }) => at >= 0)
  return told.toSorted((a, b) => a.at - b.at || b.name.length - a.name.length)[0]?.name
}

function oneOfTheButtons(buttons: readonly PageElement[], herForms: ReadonlySet<number>, address: string, words: string): string {
  const nameOf = (element: PageElement) => wordsOf(element).toLowerCase()
  const told = nameToldToTap(buttons.map(nameOf), words)
  const ways = new Set<string>()
  const named = buttons.flatMap((element): NamedButton[] => {
    const way = element.href == null ? undefined : URL.parse(element.href, address)?.href
    const link = way === undefined ? undefined : `${nameOf(element)} ${way}`
    if (link !== undefined && ways.has(link)) return []
    if (link !== undefined) ways.add(link)
    return [{ nodeId: element.id, name: nameOf(element), toldToTap: nameOf(element) === told, inHerForm: element.form != null && herForms.has(element.form.index), onScreen: element.inViewport }]
  })
  return buttonForTheStep(named)
}

export function billTargets(observation: LinkObservation, words = ""): FoundTargets {
  const targets = targetsShown(observation)
  const herForms = new Set(targets.flatMap(({ element }) => pressable(element) || element.form == null ? [] : [element.form.index]))
  const found = new Map<BillTarget, FoundTarget>()
  for (const { target, element, done } of targets) {
    const earlier = found.get(target)
    if (pressable(element)) {
      if (earlier !== undefined) continue
      const same = targets.filter((other) => other.target === target).map((other) => other.element)
      const nodeId = oneOfTheButtons(same, herForms, observation.result.url, words)
      if (nodeId !== "") found.set(target, { nodeId, done })
    } else if (earlier === undefined || (!earlier.done && done && target === "AmountChoice")) found.set(target, { nodeId: element.id, done: (earlier?.done ?? false) || done })
    else if (done) found.set(target, { ...earlier, done: true })
  }
  return found
}

export function mentionedTargets(words: string): BillTarget[] {
  const said = foldApostrophes(words)
  return [
    ...(/\$\s?\d|\bdue\b|\bbalance\b/iu.test(said) ? ["Balance" as const] : []),
    ...(/\bpay card\b|\btap pay\b|\bpay it\b|\bpaying\b/iu.test(said) ? ["PayCard" as const] : []),
    ...(/\bsubmit\b|\bpay now\b/iu.test(said) ? ["SubmitPayment" as const] : []),
  ]
}

const labelWords = 5
const fewWords = (title: string) => title.trim().split(/\s+/u).length <= labelWords ? title.trim() : ""

const kinds: Readonly<Record<"point" | "instruction" | "confirm", CueKind>> = { point: "Point", instruction: "Instruction", confirm: "Confirm" }

export function graceGuide(guide: { readonly target: string; readonly emphasis: "point" | "instruction" | "confirm"; readonly title: string; readonly detail?: string } | undefined): GraceGuide {
  const named = guide === undefined ? undefined : byName.get(guide.target.trim().toLowerCase())
  return guide === undefined || named === undefined ? { tag: "NoGuide" }
    : { tag: "GuideAt", named, asked: kinds[guide.emphasis], words: fewWords(guide.title), figure: guide.detail ?? "" }
}

const fillAnswers: ReadonlyMap<string, Exclude<FillBy, "NotAsked">> = new Map([["yes, fill it in", "GraceFills"], ["no, i'll do it", "PersonFills"]])

export function fillAnswerOf(answer: string): Exclude<FillBy, "NotAsked"> | undefined {
  return fillAnswers.get(foldApostrophes(answer).trim().replace(/\s+/gu, " ").toLowerCase())
}

// spec/app/billCues.md, "Continue, said or tapped, puts the task back to work and gets the one next step"
/** @throws {never} */
export function saysOnlyGoOn(words: string): boolean {
  return goOnWords.includes(foldApostrophes(words).toLowerCase().replace(/[^\p{L}\p{N}']+/gu, " ").trim())
}

function hasPasswordForm(elements: readonly PageElement[], element: PageElement): boolean {
  return element.form != null && elements.some((item) => item.disabled !== true && secret(item) && item.form?.index === element.form?.index)
}

const sendsPayment = (element: PageElement) => element.disabled !== true && pressable(element) && sendsPaymentWords.test(wordsOf(element))

function hasSubmitButton(elements: readonly PageElement[]): boolean {
  return elements.some(sendsPayment)
}

// spec/app/billCues.md, "Only the person presses the bill page's buttons"
export function finalPaymentButtons(observation: LinkObservation): readonly string[] {
  const elements = observation.result.elements
  return elements.filter((element) => sendsPayment(element) && !hasPasswordForm(elements, element)).map((element) => element.id)
}

// spec/app/billCues.md, "Only the person presses the bill page's buttons"
export function personOnlyPress(observation: LinkObservation, nodeId: string): boolean {
  const elements = observation.result.elements
  const element = elements.find((item) => item.id === nodeId)
  if (element === undefined) return false
  const target = targetOf(element, hasPasswordForm(elements, element), hasSubmitButton(elements))
  return target !== undefined && personPresses(target)
}

const authButtonWords = /\b(?:sign\s+in|log\s+in|sign\s+out|log\s+out|continue\s+with\s+(?:google|apple|facebook))\b/iu

function siteControlKindOf(element: PageElement, context: ReturnType<typeof collectPrivateFormContext>): SiteControlKind {
  const words = wordsOf(element)
  const type = typeOf(element)
  const classified = classifyControl(element, context)
  if (classified.consequence === "Commit") return "SiteCommitAction"
  if (classified.consequence === "PersonOnly") {
    if (isEditableControl(element) || element.tag === "select") return "SiteSignInField"
    if (authButtonWords.test(words) || context.hasAuthInputs) return "SiteAuthAction"
    return "SiteCommitAction"
  }
  if (isEditableControl(element) || element.tag === "select" || element.role === "combobox") {
    return "SiteInput"
  }
  if (pressable(element) || type === "checkbox" || type === "radio" || element.role === "checkbox" || element.role === "radio" || element.role === "switch" || element.role === "tab" || element.role === "menuitem" || element.role === "option" || element.role === "listbox") {
    return "SiteOrdinaryAction"
  }
  return "SiteRead"
}

// spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"
/** @throws {never} */
export function siteElementsOf(observation: LinkObservation): SiteElement[] {
  const elements = observation.result.elements
  const context = collectPrivateFormContext(observation.result)
  return elements
    .filter((element) => element.disabled !== true)
    .map((element): SiteElement => {
      return {
        nodeId: element.id,
        kind: siteControlKindOf(element, context),
        label: wordsOf(element),
        visible: true,
        inViewport: element.inViewport,
      }
    })
}

/** @throws {never} */
export function siteNodeIdFor(observation: LinkObservation, target: string): string {
  const normalized = target.trim().replace(/^\[(.+)\]$/u, "$1")
  if (!normalized) return ""
  const elements = observation.result.elements
  const byId = elements.filter((item) => item.id === normalized)
  const matches = byId.length > 0 ? byId : elements.filter((item) => !item.disabled && wordsOf(item).toLowerCase() === normalized.toLowerCase())
  return matches.length === 1 && !matches[0].disabled ? matches[0].id : ""
}

export function siteGuideRequest(
  observation: LinkObservation,
  guide: { readonly target: string; readonly emphasis: "point" | "instruction" | "confirm"; readonly title: string; readonly detail?: string } | undefined,
): SiteGuideRequest {
  if (guide === undefined) return { tag: "NoSiteGuide" }
  const nodeId = siteNodeIdFor(observation, guide.target)
  if (!nodeId) return { tag: "NoSiteGuide" }
  return {
    tag: "PointSiteNode",
    nodeId,
    asked: kinds[guide.emphasis],
    words: fewWords(guide.title),
  }
}

/** @throws {never} */
export function hasObservedLoginForm(observation: LinkObservation | undefined): boolean {
  if (observation === undefined) return false
  if (observation.result.structuredRegions?.forms?.some((form) => form.hasPassword === true || form.hasOtp === true)) {
    return true
  }
  return hasLoginIdentifier(observation.result) ||
    observation.result.elements.some((el) => !el.disabled && isAuthOrOtpInput(el))
}
