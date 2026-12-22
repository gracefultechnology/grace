// spec/app/workspace.md, "Grace's agent on the tablet is told every action the tablet can offer, and no other"; spec/app/agentActions.md, "Only Margaret's own current turn makes Grace act, on any screen"
import { Schema } from "effect"
import { Action, GraceScreen, ReadPlanStep, tapOnlyCareActions } from "./reply.schema.ts"

type ActionKind = (typeof Action.Type)["kind"]
type TabletWording = {
  readonly [Each in ActionKind]?: {
    readonly [Name in Exclude<keyof Extract<typeof Action.Type, { readonly kind: Each }>, "kind">]?: string | false
  }
}
type Spelled = Readonly<Record<string, string | false>>
type StepName<Step> = Step extends string ? Step : Step extends { readonly kind: infer Kind extends string } ? Kind : never

const olderNames = [
  "draftMessage", "deleteAppointment", "confirmAppointment", "cancelAppointment", "fill",
] as const satisfies readonly ActionKind[]

export const kindsWithoutTabletControl = [
  "showInbox", "addressEmail", "fillDraft", "forwardMessage", "saveDraft", "restoreMessage", "undoTrash", "markUnread",
  "proposeFromMessage", "proposeChange",
] as const satisfies readonly ActionKind[]
export type KindWithoutTabletControl = (typeof kindsWithoutTabletControl)[number]

export const tabletReadSteps: ReadonlySet<string> = new Set([
  "ReadBrowser", "ReadChangedBrowser", "ReadStatement", "ReachNamedPage", "SortPublicListing", "SearchPublicSite", "ReadLatestRecord",
] satisfies readonly StepName<typeof ReadPlanStep.Type>[])

const Field = Schema.Struct({
  type: Schema.optionalKey(Schema.String),
  enum: Schema.optionalKey(Schema.Array(Schema.String)),
  description: Schema.optionalKey(Schema.String),
})
const Kind = Schema.Struct({ properties: Schema.Record(Schema.String, Field), required: Schema.Array(Schema.String) })
type Kind = typeof Kind.Type
const Names = Schema.Struct({ enum: Schema.Array(Schema.String) })

const decodeKinds = Schema.decodeUnknownSync(Schema.Struct({ anyOf: Schema.Array(Kind) }))
const decodeSteps = Schema.decodeUnknownSync(Schema.Struct({ anyOf: Schema.Array(Schema.Union([Names, Kind])) }))
const kinds = decodeKinds(Schema.toJsonSchemaDocument(Action).schema).anyOf
const steps = decodeSteps(Schema.toJsonSchemaDocument(ReadPlanStep).schema).anyOf
const nameOf = (kind: Kind) => kind.properties.kind?.enum?.[0] ?? ""
const shape = (field: typeof Field.Type) =>
  field.enum?.join(" | ") ?? field.description ?? (field.type === "string" ? "words" : field.type ?? "words")

const described = (kind: Kind, spelled: Spelled = {}) =>
  `{${Object.entries(kind.properties).filter(([name]) => spelled[name] !== false).map(([name, field]) => name === "kind" ? `"kind": "${shape(field)}"` : `"${name}${kind.required.includes(name) ? "" : "?"}": ${spelled[name] || shape(field)}`).join(", ")}}`

const written = (omitted: ReadonlySet<string>, wording: Readonly<Record<string, Spelled>> = {}) =>
  `Each action is one object in "actions": ${kinds.filter((kind) => !omitted.has(nameOf(kind))).map((kind) => described(kind, wording[nameOf(kind)])).join("; ")}. A field marked ? may be left out. An action written any other way is not done.`

const tabletSteps = steps
  .flatMap((step) => "enum" in step ? step.enum.filter((name) => tabletReadSteps.has(name)) : tabletReadSteps.has(nameOf(step)) ? [described(step)] : [])
  .join(" | ")

export const actionKinds: ReadonlySet<string> = new Set(kinds.map(nameOf))

export const vocabulary = written(new Set([...tapOnlyCareActions, ...olderNames]))

const tabletWording = {
  setVolume: { volume: "a whole number from 0 to 100" },
  setBrightness: { brightness: "a whole number from 20 to 100" },
  chooseFolder: { folder: "InboxFolder" },
  guide: { target: `${GraceScreen.literals.join(" | ")} | one target on the website that is on the screen` },
  proposeAppointment: { until: false, who: false, remind: false, important: false },
  proposeReadPlan: { steps: `a list of one or more of ${tabletSteps}` },
} as const satisfies TabletWording

export const tabletVocabulary = [
  written(new Set([...kindsWithoutTabletControl, ...olderNames]), tabletWording),
  "The tablet can do only these, even when a guide names another. It shows at most three with a reply, and nothing happens until the person chooses one.",
  "The guide action offers one of Grace’s own screens as a button. On a website it puts your ring on one control or fact instead: use a target the tablet lists, or the exact id of a visible control. Use one guide in a reply, for the thing your words are about. A ring taps nothing.",
  "Only the person’s own tap submits a payment, a booking or an order. Never ask for or type a password, PIN or code.",
].join(" ")
