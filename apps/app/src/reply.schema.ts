// spec/app/conversation.md, "Responses have a written equivalent and only current callbacks change the turn"; spec/app/conversation.md, "A tapped answer is one of the offered answers and preserves whether the microphone was active"
import { Option, Schema, SchemaGetter } from "effect"
import type { SettingsPage, Surface } from "../gen/app__shell.effect.vibe"
import type { Pace, TextSize } from "../gen/app__preferences.effect.vibe"
import type { BrowserInput } from "../gen/app__browserControls.effect.vibe"
import type { Recurrence } from "../gen/app__calendar.effect.vibe"
import type { DeleteScope } from "../gen/app__calendarView.effect.vibe"
import type { Folder } from "../gen/app__emailItem.effect.vibe"
import type { GuidedStep } from "../gen/app__workspace.effect.vibe"
import type { LibraryApp } from "../gen/app__files.effect.vibe"
import type { FactKind } from "../gen/app__memory.effect.vibe"

export const WalkthroughTaskKind = Schema.Literals(["PayBill", "BookAppointment", "WebWalkthrough"])
export type WalkthroughTaskKind = typeof WalkthroughTaskKind.Type

export const WalkthroughStepOperation = Schema.Literals([
  "click",
  "fill",
  "select",
  "scroll",
  "follow",
  "dismissBlocker",
])
export type WalkthroughStepOperation = typeof WalkthroughStepOperation.Type

const Words = Schema.Trimmed.check(Schema.isMinLength(1))
const Day = Schema.String.annotate({ description: "a date written YYYY-MM-DD" }).check(
  Schema.isPattern(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/),
  Schema.makeFilter((day: string) => Number(day.slice(0, 4)) >= 1970 && String(new Date(`${day}T00:00:00Z`).toJSON()).startsWith(day)),
)
const Clock = Schema.String.annotate({ description: "a time written HH:MM on a 24-hour clock" }).check(Schema.isPattern(/^([01]\d|2[0-3]):[0-5]\d$/))
const of = <T extends string>() => <const L extends readonly [T, ...T[]]>(literals: L) => Schema.Literals(literals)
const Repeat = of<Recurrence>()(["Once", "Weekly", "Monthly"])
// spec/app/savedDetails.md, "Grace is told which kinds of detail are saved, not what they say"
const SavedKind = of<FactKind>()(["Name", "ContactEmail", "Phone", "Address", "Preference", "ProviderAssociation", "SignInIdentifier"])
export const Remind = Schema.Literals(["NoReminder", "HourBefore", "DayBefore"])
const appointment = {
  title: Words, day: Day, time: Clock, until: Schema.optionalKey(Clock), place: Schema.optionalKey(Words), who: Schema.optionalKey(Words), remind: Schema.optionalKey(Remind),
  important: Schema.optionalKey(Schema.Boolean),
}
const action = <const Kind extends string, const Fields extends Schema.Struct.Fields>(kind: Kind, fields: Fields) =>
  Schema.Struct({ kind: Schema.Literal(kind), ...fields })

const Weekdays = Schema.Array(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 6 }))).annotate({ description: "weekdays for OnDays, Sunday 0 through Saturday 6" })

const careActions = [
  action("morningCheckIn", { mood: Schema.Literals(["Feeling Well", "A Little Tired", "Need Check-In"]) }),
  action("approveRemoteHelp", {}),
  action("stopRemoteSharing", {}),
  action("playMusic", { station: Schema.optionalKey(Words), stationId: Schema.optionalKey(Words) }),
  action("pauseMusic", {}),
  action("removeStation", { station: Words }),
  action("placeCall", { callee: Words }),
  action("callFamily", { who: Words }),
  action("reportHomeHazard", { hazard: Schema.Literals(["GasSmell", "WaterWontStop", "SmokeOrSparks"]) }),
  action("askSusanForHelp", {}),
  action("askFamilyForHelp", {}),
  action("addReminder", {
    title: Words,
    timeLabel: Schema.optionalKey(Words),
    startDate: Schema.optionalKey(Day),
    days: Schema.optionalKey(Weekdays),
    notes: Schema.optionalKey(Words),
    recurrence: Schema.optionalKey(Schema.Literals(["Daily", "OnDays", "Once"])),
    tellFamily: Schema.optionalKey(Schema.Boolean),
  }),
  action("changeReminder", {
    reminder: Words,
    timeLabel: Schema.optionalKey(Words),
    startDate: Schema.optionalKey(Day),
    days: Schema.optionalKey(Weekdays),
    recurrence: Schema.optionalKey(Schema.Literals(["Daily", "OnDays", "Once"])),
  }),
  action("deleteReminder", { reminder: Words }),
] as const

export type CareAction = (typeof careActions)[number]["Type"]

export const tapOnlyCareActions = [
  "approveRemoteHelp",
  "removeStation",
  "placeCall",
  "callFamily",
  "reportHomeHazard",
  "askSusanForHelp",
  "askFamilyForHelp",
  "changeReminder",
  "deleteReminder",
] as const satisfies readonly CareAction["kind"][]
export const tapOnlyActions = [...tapOnlyCareActions, "keepForLater"] as const

export const ReadPlanStep = Schema.Union([
  of<GuidedStep["tag"]>()(["ReadMail", "ReadBrowser", "ReadChangedBrowser", "ReadStatement", "ReadCalendar", "SaveMailAppointment"]),
  action("ReachNamedPage", { target: Words.check(Schema.isMaxLength(128)) }),
  action("SortPublicListing", {
    target: Words.check(Schema.isMaxLength(128)),
    direction: Schema.Literals(["PriceAscending", "PriceDescending"])
  }),
  action("SearchPublicSite", { query: Words.check(Schema.isMaxLength(128)) }),
  action("ReadLatestRecord", {
    collection: Words.check(Schema.isMaxLength(40), Schema.isPattern(/^[\p{L}]+(?: [\p{L}]+){0,2}$/u)),
    status: Words.check(Schema.isMaxLength(40), Schema.isPattern(/^[\p{L}]+(?: [\p{L}]+){0,2}$/u)),
  }),
])

export const GraceScreen = of<Surface>()([
  "Home", "Calendar", "Email", "Browser", "Photos", "Documents", "DeviceSettings",
  "VideoCalling", "Reminders", "Music", "Videos", "Rides", "Delivery", "Services", "Passwords",
])

export const Action = Schema.Union([
  action("open", { surface: GraceScreen }),
  action("showSetting", {
    page: of<SettingsPage>()([
      "TextSizeSettings", "BrightnessSettings", "VoiceSettings", "NetworkSettings", "AccountSettings",
      "EmailCalendarSettings", "PeopleWhoHelpSettings", "ShortcutsSettings", "RememberedSettings", "AboutSettings",
    ]),
  }),
  action("setTextSize", { size: of<TextSize>()(["Smaller", "StandardText", "Larger", "Largest"]) }),
  action("setPace", { pace: of<Pace>()(["Slower", "Normal", "Faster"]) }),
  action("setVolume", { volume: Schema.Int }),
  action("setMuted", { muted: Schema.Boolean }),
  action("setBrightness", { brightness: Schema.Int }),
  action("setVoiceOutput", { on: Schema.Boolean }),
  action("undoSetting", {}),
  action("navigate", { url: Words }),
  action("browse", { control: of<BrowserInput["tag"]>()(["Back", "Forward", "Reload", "NewTab"]) }),
  action("guide", { target: Words, emphasis: Schema.Literals(["point", "instruction", "confirm"]), title: Words, detail: Schema.optionalKey(Words) }),
  action("searchMail", { query: Words }),
  action("openMessage", { message: Words }),
  action("showInbox", { account: Schema.optionalKey(Words) }),
  action("chooseFolder", { folder: of<Folder>()(["InboxFolder", "SentFolder", "DraftsFolder", "TrashFolder"]) }),
  action("draftMessage", { to: Words, subject: Schema.optionalKey(Words), body: Words }),
  action("newEmail", { to: Words, subject: Schema.optionalKey(Words), body: Schema.optionalKey(Words) }),
  action("addressEmail", { to: Words }),
  action("draftReply", { body: Words }),
  action("fillDraft", { body: Words }),
  action("forwardMessage", {}),
  action("saveDraft", {}),
  action("trashMessage", {}),
  action("restoreMessage", {}),
  action("undoTrash", {}),
  action("markUnread", {}),
  action("proposeAppointment", { ...appointment, entry: Schema.optionalKey(Words), repeat: Repeat }),
  action("proposeFromMessage", appointment),
  action("proposeChange", {
    entry: Words, title: Schema.optionalKey(Words), day: Schema.optionalKey(Day), time: Schema.optionalKey(Clock), until: Schema.optionalKey(Clock),
    place: Schema.optionalKey(Words), repeat: Schema.optionalKey(Repeat), remind: Schema.optionalKey(Remind), important: Schema.optionalKey(Schema.Boolean),
  }),
  action("proposeDeletion", { entry: Words, scope: of<DeleteScope>()(["ThisOccurrence", "EntireSeries"]) }),
  action("deleteAppointment", { entry: Words, scope: of<DeleteScope>()(["ThisOccurrence", "EntireSeries"]) }),
  action("confirmAppointment", {}),
  action("cancelAppointment", {}),
  action("dismissReminder", { entry: Words }),
  action("confirmProposal", {}),
  action("cancelProposal", {}),
  action("findFile", {
    tab: of<LibraryApp>()(["Photos", "Documents"]), query: Words, person: Schema.optionalKey(Words), since: Schema.optionalKey(Day), until: Schema.optionalKey(Day),
    fileKind: Schema.optionalKey(Schema.Literals(["Photo", "Video", "Paper"])),
  }),
  action("keepForLater", { task: WalkthroughTaskKind, title: Words, site: Schema.optionalKey(Words), startDate: Schema.optionalKey(Day), timeLabel: Schema.optionalKey(Words) }),
  action("beginTask", { task: WalkthroughTaskKind, goal: Schema.optionalKey(Words), site: Schema.optionalKey(Words), name: Schema.optionalKey(Words), watch: Schema.optionalKey(Schema.Boolean) }),
  action("walkthroughStep", {
    operation: WalkthroughStepOperation,
    target: Words,
    value: Schema.optionalKey(Words),
    saved: Schema.optionalKey(SavedKind),
    option: Schema.optionalKey(Words),
    direction: Schema.optionalKey(Schema.Literals(["up", "down"])),
  }),
  action("dismissBlocker", { target: Words }),
  action("stageCommitment", {
    summary: Words,
    target: Words,
    amountCents: Schema.optionalKey(Schema.Int),
    currency: Schema.optionalKey(Words),
    recurring: Schema.optionalKey(Schema.Boolean),
  }),
  action("approveCommitment", {}),
  action("declineCommitment", {}),
  action("proposeReadPlan", { steps: Schema.NonEmptyArray(ReadPlanStep) }),
  action("fill", { target: Schema.optionalKey(Words), value: Schema.optionalKey(Words) }),
  ...careActions,
])

const [fewest, most] = [2, 3]
const distinct = (answers: readonly string[]) => answers.filter((answer, at) => answers.findIndex((other) => other.toLowerCase() === answer.toLowerCase()) === at)
const Said = { text: Words, working: Schema.optionalKey(Words), actions: Schema.Array(Action) }
const Statement = Schema.Struct({ ...Said, isQuestion: Schema.Literal(false), answers: Schema.Tuple([]) })
const Question = Schema.Struct({
  ...Said,
  isQuestion: Schema.Literal(true),
  answers: Schema.Union([Schema.Tuple([]), Schema.Array(Words).check(Schema.isBetweenLength(fewest, most), Schema.makeFilter((answers: readonly string[]) => distinct(answers).length === answers.length))]),
})

const decodeJson = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))
const decodeAction = Schema.decodeUnknownOption(Action)
const trimmed = (value: unknown) => typeof value === "string" ? value.trim() : value
const given = (value: unknown) => value !== null && value !== ""
const list = (value: unknown): readonly unknown[] => Array.isArray(value) ? value : []
const whole = (value: unknown) => typeof value === "string" && /^-?\d+$/.test(value) ? Number(value) : value
const flag = (value: unknown) => value === "true" ? true : value === "false" ? false : value
const padded = (value: unknown) => typeof value === "string" ? value.replace(/^(\d):/, "0$1:") : value
const normal: ReadonlyMap<string, (value: unknown) => unknown> = new Map([
  ["volume", whole],
  ["brightness", whole],
  ["amountCents", whole],
  ["recurring", flag],
  ["time", padded],
  ["until", padded],
])
const isFields = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === "object" && value !== null && !Array.isArray(value)
const present = (value: unknown) => isFields(value)
  ? Object.fromEntries(Object.entries(value).map(([key, field]): [string, unknown] => [key, (normal.get(key) ?? trimmed)(trimmed(field))]).filter(([, field]) => given(field)))
  : value

const fields = (raw: string): Readonly<Record<string, unknown>> => {
  const said = raw.trim()
  const unfenced = /^```\w*\s*([\s\S]*?)\s*(?:```)?$/.exec(said)?.[1] ?? said
  const object = unfenced.slice(unfenced.indexOf("{"), unfenced.lastIndexOf("}") + 1)
  const parsed = Option.filter(decodeJson(object), isFields)
  if (Option.isSome(parsed) && typeof parsed.value.text === "string") return parsed.value
  return /^(```|\{|\[)/.test(said) || Option.isSome(parsed) || Option.isSome(decodeJson(said)) ? { text: "" } : { text: said }
}

const isBareStep = (item: unknown) => isFields(item) &&
  (item.kind === "ReachNamedPage" || item.kind === "SortPublicListing" || item.kind === "ReadLatestRecord" || item.kind === "SearchPublicSite")

const normalizedActions = (rawActions: unknown): { readonly actions: readonly unknown[]; readonly bareMulti: boolean } => {
  const supplied = list(rawActions).map(present)
  if (!supplied.some(isBareStep)) return { actions: supplied, bareMulti: false }
  return supplied.length === 1
    ? { actions: [{ kind: "proposeReadPlan", steps: supplied }], bareMulti: false }
    : { actions: supplied, bareMulti: true }
}

const read = (raw: string) => {
  const said = fields(raw)
  const text = String(said.text).trim()
  const answers = distinct(list(said.answers).map(trimmed).filter((answer): answer is string => typeof answer === "string" && answer !== "")).slice(0, most)
  const working = trimmed(said.working)
  const asked = said.isQuestion == null ? text.endsWith("?") : said.isQuestion === true || said.isQuestion === "true"
  const { actions, bareMulti } = normalizedActions(said.actions)
  const reply = {
    text,
    ...(typeof working === "string" && working !== "" ? { working } : {}),
    actions: bareMulti ? [] : actions.flatMap((each) => Option.toArray(decodeAction(each))),
  }
  return asked
    ? { ...reply, isQuestion: true as const, answers: answers.length >= fewest ? answers : [] }
    : { ...reply, isQuestion: false as const, answers: [] as const }
}

export const unreadable = (raw: string): readonly string[] =>
  normalizedActions(fields(raw).actions).actions
    .filter((each) => Option.isNone(decodeAction(each)))
    .map((each) => isFields(each) && typeof each.kind === "string" && /^\w{1,40}$/.test(each.kind) ? each.kind : "an action")

export const Reply = Schema.String.pipe(Schema.decodeTo(Schema.Union([Statement, Question]), {
  decode: SchemaGetter.transform(read),
  encode: SchemaGetter.transform((reply) => JSON.stringify(reply)),
}))
