// spec/app/setup.md, "Inside a step, Grace follows the voice onboarding script"; spec/app/setup.md, "Every step but Meet Grace can be put off, at a stated cost, and is offered again in one place"; spec/app/setup.md, "Get connected says what went wrong with the Wi-Fi in Grace's words"
import { type DisplayPreferences, type Pace, textScalePercent } from "../gen/app__preferences.ts";
import type { NetworkJoin } from "../gen/app__network.ts";
import type { Setup } from "../gen/app__setup.ts";
import { type SetupNode, accountDetails, accountName, choiceAfter, googleSettings, quietestVolume, volumeAfter, wifiStart } from "../gen/app__setup.ts";

export type Network = { readonly name: string; readonly locked: boolean; readonly signal: number };
export type WifiNow = "off" | "looking" | "none" | "list";
export type Act =
  | { readonly kind: "choose"; readonly network: string } | { readonly kind: "join"; readonly password: string } | { readonly kind: "joinSpoken" } | { readonly kind: "turnOn" } | { readonly kind: "lookAgain" }
  | { readonly kind: "sendCode"; readonly phone: string } | { readonly kind: "verify"; readonly code: string } | { readonly kind: "redeem"; readonly plan: string }
  | { readonly kind: "google" } | { readonly kind: "name"; readonly name: string };
export type Outcome = "done" | "joined" | "wrong" | "far" | "failed" | "signedIn" | "left" | "closed" | "offline";

export type Ctx = {
  scale: number;
  pace: Pace;
  volume: number;
  voice: boolean;
  start: { readonly volume: number; readonly scale: number };
  password: string;
  spokenPasswordCount: number;
  phone: string;
  code: string;
  plan: string;
  name?: string;
  network?: string;
  provider?: string;
  codeFailed?: boolean;
  codeResent?: boolean;
  online: boolean;
  account: boolean;
  skipped: string[];
  heard: boolean;
  woke?: boolean;
  given?: string;
  email?: string;
  resumeAt?: NodeId;
  resumeSay?: string;
  resumeOffline?: string;
  lookedAgain?: boolean;
  wifi: WifiNow;
  networks: readonly Network[];
};

export type NodeId = "meet" | "meetMore" | "hear" | "hearAgain" | "reading" | "readingAgain" | "name" | "wifi" | "wifiOff" | "wifiLooking" | "wifiNone" | "wifiHelp" | "password" | "connected" | "code" | "plan" | "email" | "emailSignIn" | "googleAgain" | "wifiWrong" | "wifiFar" | "together" | "heard" | "soundOff" | "hearLater" | "done";
export type Step = { to: NodeId; patch?: Partial<Ctx>; say?: string; offline?: string; after?: string; voice?: boolean; brief?: boolean; act?: Act; skips?: boolean };
export type Option = { label: string; match: RegExp; go: (ctx: Ctx) => Step; hidden?: boolean };
type Mode = "choice" | "name" | "spell" | "digits" | "password" | "code" | "wake";

export type Node = {
  step: number;
  say: (ctx: Ctx) => string;
  show: (ctx: Ctx) => string;
  value?: (ctx: Ctx) => string | undefined;
  back?: (ctx: Ctx) => string;
  intro?: (ctx: Ctx) => string;
  aloud?: (ctx: Ctx) => string;
  label?: (ctx: Ctx) => string;
  field?: "name" | "phone" | "code" | "plan" | "password";
  options?: (ctx: Ctx) => Option[];
  mode?: Mode;
  free?: (said: string, ctx: Ctx) => Step | undefined;
  skip?: (ctx: Ctx) => Step;
  again?: (ctx: Ctx) => string;
  help?: (ctx: Ctx) => string;
  home?: boolean;
  hearing?: boolean;
  detour?: boolean;
  auto?: (ctx: Ctx) => Step;
  quietAuto?: (ctx: Ctx) => Step;
  offline?: Partial<Record<Said, (ctx: Ctx) => string>>;
};
type Said = "say" | "again" | "back" | "show" | "aloud";
const nameless = (node: Node, key: Exclude<Said, "aloud">, ctx: Ctx) => node.offline?.[key]?.(ctx) ?? node[key]?.(ctx);

export const steps = ["Meet Grace", "Get comfortable", "Get connected", "Email and calendar", "About you", "Working together"];

export const nodeOf: Record<NodeId, SetupNode> = {
  meet: "AtMeet", meetMore: "AtMeetMore", hear: "AtHear", hearAgain: "AtHearAgain", soundOff: "AtSoundOff", hearLater: "AtHearLater", reading: "AtReading", readingAgain: "AtReadingAgain",
  wifi: "AtWifi", wifiOff: "AtWifiOff", wifiLooking: "AtWifiLooking", wifiNone: "AtWifiNone", wifiHelp: "AtWifiHelp", password: "AtPassword", wifiWrong: "AtWifiWrong", wifiFar: "AtWifiFar",
  connected: "AtPhone", code: "AtCode", plan: "AtPlan", email: "AtEmail", emailSignIn: "AtEmailSignIn", googleAgain: "AtEmail",
  name: "AtName", together: "AtTogether", heard: "AtTogether", done: "AtHome",
};

const yes = /\b(yes|yeah|yep|yup|sure|ok|okay|correct|right|good|great|fine|perfect|that'?s it|i can(?!'?t| ?not)|uh huh)\b/u;
const no = /\b(no|nope|wrong|not right|that'?s not)\b/u;

const digitWords: Record<string, string> = { zero: "0", oh: "0", o: "0", one: "1", won: "1", two: "2", to: "2", too: "2", three: "3", four: "4", for: "4", five: "5", six: "6", seven: "7", eight: "8", ate: "8", nine: "9" };
const digits = (said: string) => {
  const words = said.toLowerCase().replace(/[-,.]/gu, " ").split(/\s+/u).filter(Boolean);
  let out = "";
  for (let i = 0; i < words.length; i++) {
    const word = words[i] ?? "";
    const times = word === "double" ? 2 : word === "triple" ? 3 : 0;
    if (times) {
      const next = words[i + 1] ?? "";
      const d = /^\d$/u.test(next) ? next : digitWords[next];
      if (d) {
        out += d.repeat(times);
        i++;
        continue;
      }
    }
    if (/^\d+$/u.test(word)) out += word;
    else if (digitWords[word]) out += digitWords[word];
  }
  return out;
};

export const finished = /\b(done|finished|that'?s it|that'?s all)\b/iu;
export type Spoken = { readonly kind: "Letters" | "Done" | "TakeOff" | "StartOver" | "Noise"; readonly letters: string };
const startOverWords = new Set(["start", "over", "again", "clear", "erase", "it", "all"]);
const takeOffWords = new Set(["delete", "back", "backspace", "oops", "undo", "remove", "wrong", "that's", "take", "that", "it", "off", "not"]);
const finishTail = /(?:^|\s)(?:(?:i'm|i am|i've|i have|we're|ok|okay|all)\s+)?(?:done|finished|that's it|that's all)$/u;
const letterWords: Record<string, string> = { cee: "c", si: "c", aye: "a", ay: "a", be: "b", bee: "b", see: "c", sea: "c", dee: "d", gee: "g", eye: "i", jay: "j", kay: "k", el: "l", ell: "l", em: "m", en: "n", pee: "p", queue: "q", cue: "q", are: "r", ess: "s", tea: "t", tee: "t", you: "u", vee: "v", ex: "x", why: "y", zed: "z", zee: "z", dash: "-", hyphen: "-", underscore: "_", at: "@", dot: ".", period: ".", space: " ", exclamation: "!", hash: "#", star: "*" };
const pieceOf = (word: string): string | undefined =>
  /^\d+$/u.test(word) ? word : word.length >= 2 && digitWords[word] ? digitWords[word] : letterWords[word] ?? (/^[a-z]$/u.test(word) ? word : undefined);
export function spokenSpelling(said: string): Spoken {
  const words = said.toLowerCase().replace(/[’]/gu, "'").replace(/[,.!?;:]/gu, " ").split(/\s+/u).filter(Boolean);
  const text = words.join(" ");
  if (words.length > 0 && words.every((w) => startOverWords.has(w)) && /^(start (over|again)|clear( it)?|erase( it| all)?)$/u.test(text)) return { kind: "StartOver", letters: "" };
  if (words.length > 0 && words.every((w) => takeOffWords.has(w)) && /\b(delete|back|backspace|oops|undo|remove|wrong)\b|take (that|it) off/u.test(text)) return { kind: "TakeOff", letters: "" };
  const tail = finishTail.exec(text);
  const rest = (tail ? text.slice(0, tail.index) : text).split(" ").filter(Boolean);
  let out = "";
  let upper: boolean | undefined;
  for (let i = 0; i < rest.length; i++) {
    const word = rest[i] ?? "";
    if (/^(capital|big|uppercase|upper)$/u.test(word)) { upper = true; continue; }
    if (/^(small|lowercase|lower)$/u.test(word)) { upper = false; continue; }
    if (word === "letter" || word === "number") continue;
    if (word === "as" && rest[i + 1] === "in" && rest[i + 2] !== undefined && out !== "") { i += 2; continue; }
    if (word === "double" && (rest[i + 1] === "you" || rest[i + 1] === "u")) { out += upper ? "W" : "w"; upper = undefined; i++; continue; }
    const piece = pieceOf(word);
    if (piece === undefined) return { kind: "Noise", letters: "" };
    out += upper ? piece.toUpperCase() : piece;
    upper = undefined;
  }
  return { kind: tail ? "Done" : "Letters", letters: out };
}
const digitStep = (said: string, sofar: string, here: NodeId, field: "phone" | "code", max: number, finish: (value: string) => Step, whole: string): Step | undefined => {
  if (/\b(start over|start again|clear it|erase it)\b/iu.test(said)) return { to: here, patch: { [field]: "" }, say: "Let’s start again. Go ahead.", brief: true };
  if (/\b(delete|take (that|one|it) off|that'?s wrong|backspace)\b/iu.test(said)) return { to: here, patch: { [field]: sofar.slice(0, -1) }, say: "Taken off.", brief: true };
  const value = (sofar + digits(said)).slice(0, max);
  if (finished.test(said)) return value.length === max ? finish(value) : { to: here, patch: { [field]: value }, say: value ? `That’s not all of it yet. ${whole}` : "I haven’t got any numbers yet. Go ahead.", brief: true };
  return value === sofar ? undefined : { to: here, patch: { [field]: value }, brief: true };
};
const spellStep = (said: string, sofar: string, here: NodeId, field: "name" | "plan" | "password", finish: (value: string) => Step, tidy: (value: string) => string): Step | undefined => {
  const heard = spokenSpelling(said);
  if (heard.kind === "StartOver") return { to: here, patch: { [field]: "" }, say: "Let’s start again. Go ahead.", brief: true };
  if (heard.kind === "TakeOff") return { to: here, patch: { [field]: sofar.slice(0, -1) }, say: "Taken off.", brief: true };
  if (heard.kind === "Noise") return undefined;
  const value = tidy(sofar + heard.letters);
  if (heard.kind === "Done") return value ? finish(value) : { to: here, say: "I haven’t got any letters yet. Go ahead.", brief: true };
  return value === sofar ? undefined : { to: here, patch: { [field]: value }, brief: true };
};

const notAName = /\b(yes|yeah|no|nope|ok|okay|maybe|um+|uh+|hmm+|er+|what|why|don'?t know|not sure|hey|grace|tell me|calendar|google|apple|help|stuck|again|skip|on|at|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|tonight|appointment|o'?clock|louder|softer|quieter|bigger|smaller|faster|slower|\d+)\b/iu;
const namePrefix = /^(you can |please )?(call me|my name is|my name's|i'm|i am|it's|it is|just)\s+/iu;
const nameFrom = (said: string) =>
  notAName.test(said) || said.replace(namePrefix, "").trim().split(/\s+/u).length > 3 ? "" : said
    .replace(/^(you can |please )?(call me|my name is|my name's|i'm|i am|it's|it is|just)\s+/iu, "")
    .replace(/[.!?]/gu, "")
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");

export const textSizes = [
  { name: "Smaller", percent: 90 },
  { name: "Normal", percent: 100 },
  { name: "Larger", percent: 115 },
  { name: "Largest", percent: 130 },
] as const;
export const sizeAt = (ctx: Ctx) => Math.max(0, textSizes.findIndex((size) => size.percent === ctx.scale));
export const paces: readonly Pace[] = ["Slower", "Normal", "Faster"];
export const pacePercentOf: Record<Pace, number> = { Slower: 80, Normal: 100, Faster: 115 };

const louder = /\b(louder|loud|can'?t hear|cannot hear|too quiet|speak up|turn it up)\b/u;
const softer = /\b(softer|quieter|too loud|turn it down|lower)\b/u;
const good = /good|better|fine|perfect|yes|right|great|ok/u;
const volumeStep = (ctx: Ctx, by: number, to: NodeId = "hearAgain"): Step => {
  const volume = volumeAfter(ctx.volume, by);
  if (volume === ctx.volume) return { to, say: by > 0 ? "I’m already as loud as I can go. My words will always be on the screen too." : "I’m already as quiet as I go." };
  return { to, patch: { volume }, say: volume === 100 ? "This is as loud as I can go. My words will always be on the screen too." : volume === quietestVolume ? "This is as quiet as I go." : undefined };
};
const hearQuestion = (ctx: Ctx) => (ctx.volume >= 100 ? "Can you hear me all right now?" : ctx.volume <= quietestVolume ? "Is this comfortable?" : "How’s this?");
const readQuestion = (ctx: Ctx) => (sizeAt(ctx) >= textSizes.length - 1 ? "Is this easier to read?" : sizeAt(ctx) <= 0 ? "Is this comfortable to read?" : "How’s this?");

const loudest = (now: Ctx, next: (ctx: Ctx, say?: string) => Step): Step => {
  const said = now.volume >= 100 ? "I’m already as loud as I can go. My words will always be on the screen too." : "This is as loud as I can go. My words will always be on the screen too.";
  const step = next({ ...now, volume: 100 }, said);
  return { ...step, patch: { ...step.patch, volume: 100 } };
};
const louderOrNo = new RegExp(`${louder.source}|${no.source}`, "u");
const hearOptions = (ctx: Ctx, asked: boolean, next: (ctx: Ctx, say?: string) => Step = (_, say) => ({ to: "reading", say: say ?? "Good.", patch: { heard: true } }), again: NodeId = "hearAgain"): Option[] => {
  const first = asked && ctx.volume === ctx.start.volume;
  const yesOrNo = first || ctx.volume >= 100 || ctx.volume <= quietestVolume;
  return [
  yesOrNo ? { label: "Yes", match: yes, go: (now) => next(now) } : { label: "That’s good", match: good, go: (now) => next(now) },
  { label: "Louder", match: yesOrNo ? louderOrNo : louder, hidden: ctx.volume >= 100, go: (now) => (now.volume + 20 >= 100 ? loudest(now, next) : volumeStep(now, 20, again)) },
  { label: "Softer", match: softer, hidden: ctx.volume <= quietestVolume, go: (now) => volumeStep(now, -20, again) },
  ...(!first && ctx.volume >= 100 ? [{ label: "Still hard to hear", match: /still|hard to hear|can'?t hear|no\b/u, go: (now: Ctx): Step => next(now, "That’s all right. My words will always be on the screen, so you can read along.") }] : []),
  ];
};

export const lesson = (ctx: Ctx) => {
  if (!ctx.voice) return "Any time, just ask me to make the writing bigger or smaller.";
  return sizeAt(ctx) >= textSizes.length - 1 ? "Any time, just tell me to speak louder or slower, or to make the writing smaller." : "Any time, just tell me to speak louder or slower, or to make the writing bigger.";
};
const wifiNodes: Partial<Record<SetupNode, NodeId>> = { AtWifiLooking: "wifiLooking", AtWifiOff: "wifiOff", AtWifi: "wifi" };
const connectFrom = (ctx: Ctx): NodeId => wifiNodes[wifiStart(ctx.online, ctx.wifi !== "off", ctx.wifi === "list")] ?? "wifiLooking";
const toName = (ctx: Ctx, say?: string, ask = lesson(ctx)): Step => ({ to: connectFrom(ctx), say: [say, ask].filter(Boolean).join(" "), act: ctx.wifi === "off" && !ctx.online ? { kind: "turnOn" } : undefined });

const bigger = /\b(bigger|larger|can'?t read|hard to read|too small)\b/u;
const smaller = /\b(smaller|too big|less|littler)\b/u;
const sizeStep = (ctx: Ctx, by: number): Step => {
  const index = choiceAfter(sizeAt(ctx), by, textSizes.length);
  const size = textSizes[index] ?? textSizes[1];
  if (index === sizeAt(ctx)) return { to: "readingAgain", say: by > 0 ? "This is already the largest size." : "This is already the smallest size." };
  return { to: "readingAgain", patch: { scale: size.percent }, say: index === textSizes.length - 1 ? "This is the largest size." : index === 0 ? "This is the smallest size." : undefined };
};
const largest = (now: Ctx): Step => {
  const top = textSizes[textSizes.length - 1] ?? textSizes[1];
  const said = sizeAt(now) >= textSizes.length - 1 ? "This is already the largest size." : "This is the largest size.";
  const step = toName({ ...now, scale: top.percent }, said, now.voice ? "Any time, I can read things out loud for you, or speak louder or slower." : undefined);
  return { ...step, patch: { ...step.patch, scale: top.percent } };
};
const biggerOrNo = new RegExp(`${bigger.source}|${no.source}`, "u");
const sizeOptions = (ctx: Ctx, asked: boolean): Option[] => {
  const first = asked && ctx.scale === ctx.start.scale;
  const yesOrNo = first || sizeAt(ctx) >= textSizes.length - 1 || sizeAt(ctx) <= 0;
  return [
  { label: "That’s good", match: yesOrNo ? new RegExp(`${good.source}|${yes.source}`, "u") : good, go: (now) => toName(now) },
  { label: "Bigger", match: yesOrNo ? biggerOrNo : bigger, go: (now) => (sizeAt(now) + 1 >= textSizes.length - 1 ? largest(now) : sizeStep(now, 1)) },
  { label: "Smaller", match: smaller, go: (now) => sizeStep(now, -1) },
  ...(!first && sizeAt(ctx) >= textSizes.length - 1 ? [{ label: "Still hard to read", match: /still|hard to read|can'?t read|no\b/u, go: (now: Ctx): Step => toName(now, "That’s all right. I can always read things out loud for you.") }] : []),
  ];
};

export const paceStep = (ctx: Ctx, by: number, here: NodeId): Step => {
  const pace = paces[choiceAfter(paces.indexOf(ctx.pace), by, paces.length)] ?? "Normal";
  if (pace === ctx.pace) return { to: here, say: by < 0 ? "This is already my slowest." : "This is already my quickest." };
  return { to: here, patch: { pace }, say: by < 0 ? "I’ll slow down." : "All right, a little quicker." };
};

const escaped = (text: string) => text.toLowerCase().replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
export const spokenName = (name: string) => new RegExp(`\\b${[...name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")].map(escaped).join("[\\s\\p{P}_]*")}\\b`, "u");
const plainWords = (text: string) => text.toLowerCase().split(/\s+/u).map((word) => word.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
const skeleton = (text: string) => text.replace(/[aeiouy]/gu, "").replace(/(.)\1+/gu, "$1");
const editDistance = (a: string, b: string) => {
  let row = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (const [i, ca] of [...a].entries()) row = [...b].reduce((next, cb, j) => [...next, Math.min((row[j + 1] ?? 0) + 1, (next[j] ?? 0) + 1, (row[j] ?? 0) + (ca === cb ? 0 : 1))], [i + 1]);
  return row[b.length] ?? 0;
};
const similar = (a: string, b: string) => (a && b ? 1 - editDistance(a, b) / Math.max(a.length, b.length) : 0);
const soundsLike = (heard: string, name: string) => Math.max(similar(heard, name), similar(skeleton(heard), skeleton(name)));
export const closestNetwork = (said: string, networks: readonly { readonly name: string }[]): string | undefined => {
  const words = plainWords(said);
  const scored = networks.map((network) => {
    const name = plainWords(network.name);
    const runs = [words.join(""), ...words.flatMap((_, at) => (at + name.length <= words.length ? [words.slice(at, at + name.length).join("")] : []))];
    return { name: network.name, score: Math.max(...runs.map((run) => soundsLike(run, name.join("")))) };
  }).sort((a, b) => b.score - a.score);
  const [best, next] = scored;
  return best && best.score >= 0.6 && best.score - (next?.score ?? 0) >= 0.15 ? best.name : undefined;
};
const chosen = (network: Network): Step => (network.locked ? { to: "password", patch: { network: network.name, password: "" }, act: { kind: "choose", network: network.name } } : { to: "email", patch: { network: network.name }, act: { kind: "choose", network: network.name } });
const heardNetwork = (said: string, ctx: Ctx): Step | undefined => {
  const name = closestNetwork(said, ctx.networks);
  const network = ctx.networks.find((one) => one.name === name);
  return network && chosen(network);
};
const wifiOptions = (ctx: Ctx): Option[] => [
  ...ctx.networks.map((network) => ({ label: network.name, match: spokenName(network.name), go: (): Step => chosen(network) })),
  { label: "I don’t know", match: /don'?t know|not sure|no idea|which/u, go: () => ({ to: "wifiHelp" }) },
];
const offlineSkip = (ctx: Ctx): Step => ({ to: "name", patch: { skipped: [...ctx.skipped, "wifi", "account", "email"] }, after: "Without Wi‑Fi, I can’t make your account, and you can’t use me yet. We can get you online later.", skips: true });

const afterAccount = (_ctx: Ctx, say?: string): Step => ({ to: "name", say });
export const clearGiven = (given: string | undefined, email: string | undefined): string | undefined => {
  const name = given?.trim() ?? "";
  const start = email?.split("@")[0]?.toLowerCase() ?? "";
  return /^\p{L}[\p{L}'’-]+$/u.test(name) && name.toLowerCase() !== start ? name.charAt(0).toUpperCase() + name.slice(1) : undefined;
};
const signedIn = (ctx: Ctx): Step => {
  const name = clearGiven(ctx.given, ctx.email);
  return name
    ? { to: "together", patch: { name }, say: `Your email and calendar are here. Nice to meet you, ${name}.`, offline: "Your email and calendar are here. Nice to meet you.", act: { kind: "name", name } }
    : { to: "name", say: "Your email and calendar are here." };
};
const signLater = (ctx: Ctx): Step => ({ to: "name", patch: { skipped: [...ctx.skipped, "email", "account"] }, say: "All right. You can add your email and calendar any time in Settings." });
const skipComfortable = (ctx: Ctx): Step => ({ ...toName(ctx), patch: { scale: ctx.start.scale }, skips: true });
const skipHearing = (ctx: Ctx): Step => ({ ...toName(ctx), patch: { heard: true, volume: ctx.start.volume, scale: ctx.start.scale }, skips: true });
const skipAboutYou = (): Step => ({ to: "together", skips: true });
const skipConnected = (ctx: Ctx, passed: string[], after: string): Step => ({ to: "email", patch: { skipped: [...ctx.skipped, ...passed] }, after, skips: true });
const promise = (): Step => ({ to: "heard", patch: { woke: true } });
const skipTogether = (): Step => ({ to: "done", skips: true });

export const answerKey = (node: Node): Node["field"] => node.field ?? (node === nodes.name ? "name" : undefined);
const firstNames = (ctx: Ctx) => ctx.networks.slice(0, 3).map((network) => network.name);

export const nodes: Record<NodeId, Node> = {
  meet: {
    step: 0,
    intro: () => "Hello. I’m Grace. I’m going to help you set up your tablet.",
    say: () => "Can you hear me all right?",
    show: () => "Can you hear me all right?",
    options: (ctx) => [...hearOptions(ctx, true), { label: "Who are you?", hidden: true, match: /who are you|what can you|what do you do|what are you/u, go: () => ({ to: "meetMore" }) }],
    again: () => "Can you hear me? Just say yes.",
    skip: skipHearing,
    hearing: true,
  },
  meetMore: {
    step: 0,
    intro: () => "I help with everyday things. Your email, your appointments, your bills, and your family.",
    say: () => "Can you hear me all right?",
    show: () => "Can you hear me all right?",
    options: (ctx) => hearOptions(ctx, true),
    skip: skipHearing,
    hearing: true,
  },
  hear: {
    step: 0,
    say: () => "Can you hear me all right?",
    show: () => "Can you hear me all right?",
    options: (ctx) => hearOptions(ctx, true),
    again: () => "Can you hear me? Just say yes.",
    skip: skipHearing,
    hearing: true,
  },
  hearAgain: {
    step: 0,
    say: (ctx) => hearQuestion(ctx),
    show: (ctx) => hearQuestion(ctx),
    options: (ctx) => hearOptions(ctx, false),
    skip: skipHearing,
    hearing: true,
  },
  soundOff: {
    step: 0,
    say: () => "My voice is off. Let’s turn it on, so we can find a volume that’s comfortable for you.",
    show: () => "Let’s turn my voice on, so we can set the volume",
    options: () => [
      { label: "Turn voice on", match: /turn (it|sound|the sound|voice|your voice)? ?on|sound on|voice on|yes|ok|okay|sure|talk to me/u, go: () => ({ to: "hear", voice: true }) },
      { label: "Keep it off for now", match: /keep it off|off|not now|no|later|rather not/u, go: () => ({ to: "reading", patch: { heard: true }, say: "All right. I’ll show my words on the screen." }) },
    ],
    again: () => "Shall I turn my voice on?",
    skip: skipHearing,
  },
  hearLater: {
    step: 1,
    detour: true,
    say: (ctx) => (ctx.volume === ctx.start.volume ? "Can you hear me all right?" : hearQuestion(ctx)),
    show: (ctx) => (ctx.volume === ctx.start.volume ? "Can you hear me all right?" : hearQuestion(ctx)),
    options: (ctx) => {
      const back = (now: Ctx, say?: string): Step => ({ to: now.resumeAt ?? "name", patch: { heard: true, resumeAt: undefined, resumeSay: undefined, resumeOffline: undefined }, say: [say ?? "Good.", now.resumeSay].filter(Boolean).join(" "), ...(now.resumeOffline === undefined ? {} : { offline: [say ?? "Good.", now.resumeOffline].filter(Boolean).join(" ") }) });
      return hearOptions(ctx, true, back, "hearLater");
    },
    skip: (ctx) => ({ to: ctx.resumeAt ?? "name", patch: { heard: true, resumeAt: undefined, resumeSay: undefined, resumeOffline: undefined }, say: ctx.resumeSay, offline: ctx.resumeOffline }),
  },
  reading: {
    step: 1,
    say: () => "Here’s how writing looks on your tablet. Is this easy to read?",
    show: () => "Is this easy to read?",
    options: (ctx) => sizeOptions(ctx, true),
    skip: skipComfortable,
  },
  readingAgain: {
    step: 1,
    say: (ctx) => readQuestion(ctx),
    show: (ctx) => readQuestion(ctx),
    options: (ctx) => sizeOptions(ctx, false),
    skip: skipComfortable,
  },
  name: {
    step: 4,
    mode: "name",
    intro: () => "Now, a little about you.",
    say: () => "What should I call you?",
    show: () => "What should I call you?",
    free: (said) => {
      const name = nameFrom(said);
      return name ? { to: "together", patch: { name }, say: `Nice to meet you, ${name.split(" ")[0] ?? ""}.`, offline: "Nice to meet you.", act: { kind: "name", name } } : undefined;
    },
    skip: skipAboutYou,
    again: () => "What’s your name?",
    label: () => "Your name",
  },
  wifi: {
    step: 2,
    intro: () => "Next, let’s get you online.",
    say: () => "Which one is your Wi‑Fi?",
    show: () => "Which one is your Wi‑Fi?",
    options: (ctx) => wifiOptions(ctx),
    free: heardNetwork,
    skip: (ctx) => offlineSkip(ctx),
    again: (ctx) => {
      const names = firstNames(ctx);
      return names.length > 1 ? `Is it ${names.slice(0, -1).join("? ")}? Or ${names.at(-1) ?? ""}?` : `Is it ${names[0] ?? "one of these"}?`;
    },
    offline: { again: () => "Your Wi‑Fi networks are on the screen. Which one is yours?" },
  },
  wifiOff: {
    step: 2,
    intro: () => "Next, let’s get you online.",
    say: () => "Your Wi‑Fi was switched off, so I’m turning it on.",
    show: () => "Turning on Wi‑Fi",
    auto: () => ({ to: "wifiLooking", say: "Let me look for your Wi‑Fi.", brief: true }),
    skip: (ctx) => offlineSkip(ctx),
  },
  wifiLooking: {
    step: 2,
    intro: () => "Next, let’s get you online.",
    say: () => "Let me look for your Wi‑Fi.",
    show: () => "Looking for Wi‑Fi",
    auto: (ctx) => (ctx.online ? { to: "email", say: "You’re connected!" } : ctx.wifi === "none" ? { to: "wifiNone" } : { to: "wifi", say: "Which one is your Wi‑Fi?", brief: true }),
    skip: (ctx) => offlineSkip(ctx),
  },
  wifiNone: {
    step: 2,
    say: () => "I can’t find any Wi‑Fi nearby. Is your internet box switched on? Its lights should be on.",
    show: () => "I can’t find any Wi‑Fi",
    back: () => "Shall I look again?",
    options: (ctx) => [
      { label: "Look again", match: /look again|again|try again|yes|ok|okay|sure|it'?s on/u, go: () => ({ to: "wifiLooking", patch: { lookedAgain: true }, say: "Let me look again.", brief: true, act: { kind: "lookAgain" } }) },
      { label: "I don’t have Wi‑Fi", match: /don'?t have|no wi-?fi|no internet|haven'?t got/u, go: () => offlineSkip(ctx) },
    ],
    skip: (ctx) => offlineSkip(ctx),
  },
  wifiHelp: {
    step: 2,
    say: () => "That’s all right. Look for a sticker on your internet box. Is one of these names on it?",
    show: () => "Is it one of these?",
    options: (ctx) => wifiOptions(ctx),
    free: heardNetwork,
    skip: (ctx) => offlineSkip(ctx),
  },
  password: {
    step: 2,
    mode: "password",
    say: () => "What’s the Wi‑Fi password?",
    again: () => "Say it one letter at a time, then say done.",
    show: (ctx) => `The password for ${ctx.network ?? "your Wi‑Fi"}`,
    back: (ctx) => (ctx.network ? `What’s the password for ${ctx.network}?` : "What’s the Wi‑Fi password?"),
    offline: { back: () => "What’s the Wi‑Fi password?", show: () => "What’s the Wi‑Fi password?" },
    label: () => "Wi‑Fi password",
    field: "password",
    free: (said, ctx) => spellStep(said, ctx.password, "password", "password", (password) => ({ to: "email", say: "You’re connected!", act: { kind: "join", password } }), (value) => value),
    options: () => [{ label: "I don’t know it", match: /don'?t know|no idea|where is it|can'?t find/u, go: () => ({ to: "password", say: "That’s all right. It’s often on a sticker on your internet box. When you find it, say it one letter at a time, or tap Skip.", brief: true }) }],
    help: () => "Say each letter or number, like capital S, m, i, t, h. Say delete to take one off, or done when you’ve finished.",
    skip: (ctx) => offlineSkip(ctx),
  },
  wifiWrong: {
    step: 2,
    say: (ctx) => (ctx.network ? `That password didn’t work for ${ctx.network}. It’s often on a sticker on your internet box. Shall we try again?` : "That password didn’t work. It’s often on a sticker on your internet box. Shall we try again?"),
    show: () => "That password didn’t work",
    offline: { say: () => "That password didn’t work. It’s often on a sticker on your internet box. Shall we try again?" },
    back: () => "That password didn’t work. Shall we try again?",
    again: () => "Shall we try again?",
    options: () => [
      { label: "Try again", match: /try again|again|yes|ok|okay|sure/u, go: () => ({ to: "password", say: "Go ahead. Say delete to take a letter off, or done when it’s right.", brief: true }) },
      { label: "Choose another network", match: /another|different|other|wrong network|choose/u, go: () => ({ to: "wifi", patch: { network: undefined, password: "", spokenPasswordCount: 0 }, say: "All right. Which one is your Wi‑Fi?", brief: true }) },
    ],
    skip: (ctx) => offlineSkip(ctx),
  },
  wifiFar: {
    step: 2,
    say: (ctx) => `I couldn’t reach ${ctx.network ?? "that network"}. It may be too far from the tablet. Shall we try another network?`,
    show: (ctx) => `I couldn’t reach ${ctx.network ?? "that network"}`,
    offline: { say: () => "I couldn’t reach that network. It may be too far from the tablet. Shall we try another network?", show: () => "I couldn’t reach that network." },
    back: () => "Shall we try another network?",
    again: () => "Shall we try another network?",
    options: () => [
      { label: "Choose another network", match: /another|different|other|yes|ok|okay|sure|choose/u, go: () => ({ to: "wifi", patch: { network: undefined, password: "", spokenPasswordCount: 0 }, say: "All right. Which one is your Wi‑Fi?", brief: true }) },
      { label: "Try again", match: /try again|again/u, go: (ctx) => ({ to: "email", act: { kind: "choose", network: ctx.network ?? "" } }) },
    ],
    skip: (ctx) => offlineSkip(ctx),
  },
  connected: {
    step: 3,
    mode: "digits",
    say: () => "Now, your Grace account. What’s your mobile number?",
    show: () => "What’s your mobile phone number?",
    label: () => "Mobile number",
    field: "phone",
    options: () => [{ label: "I don’t have a mobile", match: /don'?t have|no mobile|no cell|landline/u, go: (ctx) => ({ to: "name", patch: { skipped: [...ctx.skipped, "account"] }, say: "That’s all right. Someone can help with that later.", skips: true }) }],
    free: (said, ctx) => digitStep(said, ctx.phone, "connected", "phone", 10, (phone) => ({ to: "code", patch: { phone, code: "", codeResent: false }, act: { kind: "sendCode", phone } }), "A mobile number has 10 numbers."),
    again: (ctx) => (ctx.phone ? "When it’s right, say done." : "What’s your mobile number?"),
    skip: (ctx) => ({ to: "name", patch: { skipped: [...ctx.skipped, "account"] }, after: "We can make your account later.", skips: true }),
  },
  code: {
    step: 3,
    mode: "digits",
    say: (ctx) => (ctx.codeFailed ? "That code didn’t work. Codes run out after a few minutes, so I’ve sent you a new one. What are the six numbers in it?" : "I’ve sent you a text. What are the six numbers in it?"),
    show: (ctx) => (ctx.codeFailed ? "What are the 6 numbers in the new text?" : "What are the 6 numbers in the text?"),
    label: () => "The 6 numbers",
    field: "code",
    options: () => [{ label: "I didn’t get a text", match: /didn'?t get|no text|nothing came|haven'?t got/u, go: (ctx) => (ctx.codeResent ? { to: "connected", patch: { code: "" }, say: "Let’s check your number.", brief: true } : { to: "code", patch: { code: "", codeResent: true }, say: "I’ve sent it again. It can take a minute.", brief: true, act: { kind: "sendCode", phone: ctx.phone } }) }],
    free: (said, ctx) => digitStep(said, ctx.code, "code", "code", 6, (code) => ({ ...afterAccount({ ...ctx, code }, "Your Grace account is ready."), patch: { code, codeFailed: false }, act: { kind: "verify", code } }), "The code has 6 numbers."),
    again: (ctx) => (ctx.code ? "When it’s right, say done." : "What are the six numbers in the text?"),
    skip: (ctx) => ({ to: "name", patch: { skipped: [...ctx.skipped, "account"] }, after: "We can make your account later.", skips: true }),
  },
  plan: {
    step: 2,
    mode: "code",
    say: () => "You’re signed in. There’s a card in your Grace box with a code on it. Can you read it to me?",
    again: () => "Read it one letter or number at a time, then say done.",
    show: () => "Read me the code on the card",
    label: () => "The code on the card",
    field: "plan",
    free: (said, ctx) => spellStep(said, ctx.plan, "plan", "plan", (plan) => ({ ...afterAccount({ ...ctx, plan }, "Your Grace account is ready."), patch: { plan }, act: { kind: "redeem", plan } }), (plan) => plan.replace(/\s/gu, "").toUpperCase()),
    options: () => [{ label: "I can’t find the card", match: /can'?t find|no card|lost/u, go: (ctx) => ({ ...afterAccount({ ...ctx, skipped: [...ctx.skipped, "plan"] }, "That’s all right. We can add the code later."), patch: { skipped: [...ctx.skipped, "plan"] } }) }],
    skip: (ctx) => skipConnected(ctx, ["plan"], "We can add the code later."),
  },
  email: {
    step: 3,
    intro: () => "Let’s bring your calendar and email in.",
    say: () => "Do you use Google or Apple?",
    show: () => "Do you use Google or Apple?",
    options: () => [
      { label: "Google", match: /google|gmail|android/u, go: (): Step => ({ to: "emailSignIn", patch: { provider: "Google" }, act: { kind: "google" } }) },
      { label: "Apple", match: /apple|icloud|iphone|mac/u, go: (ctx): Step => ({ to: "name", patch: { skipped: [...ctx.skipped, "email"] }, say: "Apple sign-in isn’t here yet. Someone can add your Apple email in Settings later.", skips: true }) },
      { label: "Something else", match: /something else|other|yahoo|outlook|hotmail|aol|comcast|neither/u, go: (ctx) => ({ to: "connected", patch: { skipped: [...ctx.skipped, "email"] }, say: "That’s all right. Someone can help you add that later.", skips: true }) },
      { label: "Not now", match: /not now|no\b|later|skip/u, go: (ctx) => ({ to: "name", patch: { skipped: [...ctx.skipped, "email", "account"] }, say: "That’s fine. You can add it any time in Settings.", skips: true }) },
    ],
    skip: (ctx) => ({ to: "name", patch: { skipped: [...ctx.skipped, "email", "account"] }, after: "You can add your email and calendar any time in Settings.", skips: true }),
  },
  emailSignIn: {
    step: 3,
    say: () => "I’ll open Google’s sign-in now.",
    show: () => "Type your email, then tap Next",
    options: () => [{ label: "Do this later", match: /later|not now/u, hidden: true, go: (ctx) => ({ ...signLater(ctx), skips: true }) }],
    skip: (ctx) => ({ to: "name", patch: { skipped: [...ctx.skipped, "email", "account"] }, after: "You can add your email and calendar any time in Settings.", skips: true }),
  },
  googleAgain: {
    step: 3,
    say: () => "Would you like to try again, or do this later?",
    show: () => "Would you like to try again, or do this later?",
    options: () => [
      { label: "Try again", match: /try again|again|yes|google/u, go: (): Step => ({ to: "emailSignIn", act: { kind: "google" } }) },
      { label: "Do this later", match: /later|not now|no\b|skip/u, go: (ctx) => ({ ...signLater(ctx), skips: true }) },
    ],
    skip: (ctx) => ({ to: "name", patch: { skipped: [...ctx.skipped, "email", "account"] }, after: "You can add your email and calendar any time in Settings.", skips: true }),
  },
  together: {
    step: 5,
    mode: "wake",
    intro: () => "Next, how to ask me for help, any time.",
    say: (ctx) => (ctx.voice ? "Just say, Hey Grace. Try it now." : "Whenever you want to talk to me, just say Hey Grace."),
    show: (ctx) => (ctx.voice ? "Say “Hey Grace”" : "Say “Hey Grace” whenever you want to talk to me"),
    quietAuto: () => ({ to: "done", patch: { woke: true } }),
    free: (said) => (/\b(hey|hay|hi|a|okay|ok)?\s*grace\b/iu.test(said) ? promise() : undefined),
    options: () => [{ label: "Hey Grace", hidden: true, match: /^hey grace$/u, go: promise }],
    again: () => "Say, Hey Grace.",
    skip: skipTogether,
  },
  heard: {
    step: 5,
    say: () => "I heard you! Say Hey Grace any time, from anywhere.",
    show: () => "I heard you!",
    auto: () => ({ to: "done" }),
  },
  done: {
    step: 6,
    home: true,
    say: (ctx) => `This is your Home${ctx.name ? `, ${ctx.name.split(" ")[0] ?? ""}` : ""}.${ctx.woke ? "" : " Whenever you want me, just say Hey Grace."}${ctx.skipped.length ? " What we skipped is waiting in Settings." : ""}`,
    show: () => "Welcome to your Home",
    offline: { say: (ctx) => nodes.done.say({ ...ctx, name: undefined }) },
  },
};

const repeat = /\b(say that again|repeat|what did you say|come again|pardon|didn'?t catch|one more time)\b/u;
const slower = /\b(slower|slow down|too fast)\b/u;
const faster = /\b(faster|speed up|too slow)\b/u;
const back = /\b(back|go back|previous|undo that)\b/u;
const notNow = /\b(not now|skip|later|rather not|don'?t want to)\b/u;
const hushed = /\b(stop talking|be quiet|stop speaking|mute|no sound|sound off|voice off|turn (your|the) voice off|turn off (your|the) voice)\b/u;
const unhushed = /\b(talk to me|speak again|unmute|sound on|voice on|turn (your|the) voice on|turn on (your|the) voice|i can'?t hear you)\b/u;
const lastAt = (pattern: RegExp, text: string) => {
  let at = -1;
  for (const found of text.matchAll(new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`))) at = found.index + found[0].length;
  return at;
};
export const chatter = (node: Node, ctx: Ctx, said: string) => {
  const words = said.trim().split(/\s+/u);
  if (boxed(node) || words.length < 12) return false;
  const lead = words.slice(0, 4).join(" ").toLowerCase().replace(/[’]/gu, "'");
  return ![repeat, back, notNow, hushed, unhushed, faster, slower, stuck, ...(node.options?.(ctx) ?? []).map((option) => option.match)].some((pattern) => pattern.test(lead));
};
const stuck = /\b(i'?m stuck|help|don'?t understand|confused|what do i do)\b/u;

export const shownNode = (id: NodeId, voiceOn: boolean): Node => {
  const base = nodes[id];
  if (!voiceOn && base.hearing) return { ...nodes.soundOff, step: base.step, intro: base.intro, skip: base.skip };
  return !voiceOn && base.quietAuto ? { ...base, auto: base.quietAuto } : base;
};
export const boxed = (node: Node) => Boolean(node.mode && node.mode !== "choice" && node.mode !== "wake");

export type Decision = { readonly step: Step | "back"; readonly chip?: string; readonly quiet: boolean } | undefined;

export function decide(node: Node, here: NodeId, ctx: Ctx, words: string, fromTap: boolean, canGoBack: boolean): Decision {
  const text = words.toLowerCase().replace(/[’]/gu, "'").trim();
  if (!text) return undefined;
  const thenAsk = (step: Step): Step => {
    const question = shortAsk(node, ctx, false);
    const nameless = shortAsk(node, ctx, true);
    return { ...step, say: `${step.say ?? ""} ${question}`, ...(nameless === question ? {} : { offline: `${step.offline ?? step.say ?? ""} ${nameless}` }), brief: true };
  };
  if (!fromTap && repeat.test(text)) return { step: thenAsk({ to: here, say: "Of course." }), chip: undefined, quiet: boxed(node) };
  const options = node.options?.(ctx) ?? [];
  const latest = (from: Option[]) => from.map((option) => ({ option, at: lastAt(option.match, text) })).filter((found) => found.at >= 0).sort((a, b) => b.at - a.at)[0];
  const hit = fromTap ? undefined : (latest(options.filter((option) => !option.hidden)) ?? latest(options));
  const picked = fromTap ? options.find((option) => option.label === words) : hit?.option;
  const shown = picked && !picked.hidden ? picked.label : undefined;
  const say = (step: Step | "back", quiet = !shown && boxed(node)): Decision => ({ step, chip: shown, quiet });
  const command = (step: Step | "back", quiet = boxed(node)): Decision => ({ step, chip: undefined, quiet });
  if (fromTap && picked) return say(picked.go(ctx));
  const commands: readonly { readonly match: RegExp; readonly when: boolean; readonly then: () => Decision }[] = [
    { match: back, when: canGoBack, then: () => command("back", true) },
    { match: notNow, when: Boolean(node.skip), then: () => command(node.skip?.(ctx) ?? { to: here }, true) },
    { match: hushed, when: true, then: () => command(node.hearing ? { to: "reading", patch: { heard: true }, voice: false, say: "All right, I’ll stay quiet. My words will always be on the screen." } : { to: here, voice: false, say: "All right, I’ll stay quiet. Tap Voice at the top when you’d like to talk again.", brief: true }) },
    { match: unhushed, when: !ctx.voice, then: () => command({ to: here, voice: true, say: "I’m back." }) },
    { match: faster, when: true, then: () => command(thenAsk(paceStep(ctx, 1, here))) },
    { match: slower, when: true, then: () => command(thenAsk(paceStep(ctx, -1, here))) },
    { match: stuck, when: true, then: () => command(thenAsk({ to: here, say: node.help?.(ctx) ?? `That’s all right, take your time.${orTap(node, ctx) ? ` ${orTap(node, ctx)}` : ""}` })) },
  ];
  const said = fromTap ? undefined : commands.filter((one) => one.when).map((one) => ({ one, at: lastAt(one.match, text) })).filter((found) => found.at >= 0).sort((a, b) => b.at - a.at)[0];
  if (node.auto && !fromTap) return said?.one.then();
  if (said && (!hit || said.at > hit.at)) return said.one.then();
  if (picked) return say(picked.go(ctx));
  const free = node.free?.(words, ctx);
  if (free) return say(free);
  const missed = node.again ? "again" : node.back ? "back" : "show";
  return say({ to: here, say: `Sorry, I didn’t catch that. ${(node.again ?? node.back ?? node.show)(ctx)}`, offline: `Sorry, I didn’t catch that. ${nameless(node, missed, ctx) ?? ""}`, brief: true });
}

export const emptyDone = (here: NodeId): Step => ({ to: here, say: "Type it in the box first, then tap Done.", brief: true });

export function submitted(node: Node, ctx: Ctx, typed: string): Step | undefined {
  const field = node.field;
  if (node.mode === "password") return { to: "email", say: "You’re connected!", act: { kind: "join", password: typed } };
  return field
    ? node.mode === "digits"
      ? node.free?.(`${typed} done`, { ...ctx, [field]: "" })
      : node.free?.("done", { ...ctx, [field]: typed })
    : node.free?.(typed, ctx);
}

export type Chip = { readonly label: string; readonly skip: boolean };
export function chipsOf(node: Node, ctx: Ctx): { readonly networks: readonly Network[]; readonly chips: readonly Chip[] } {
  const offered = (node.options?.(ctx) ?? []).filter((option) => !option.hidden);
  const found = offered.flatMap((option) => ctx.networks.filter((network) => network.name === option.label));
  const visible = offered.filter((option) => !ctx.networks.some((network) => network.name === option.label) && !(node.skip && option.label === "Not now"));
  const skipChip = Boolean(node.skip) && !visible.some((option) => option.match.test("skip"));
  return { networks: found, chips: [...visible.map((option) => ({ label: option.label, skip: false })), ...(skipChip ? [{ label: "Skip", skip: true }] : [])] };
}

export const sentences = (text: string): readonly string[] => text.match(/[^.!?]+[.!?]*[”"]?/gu)?.map((part) => part.trim()).filter(Boolean) ?? [text];
export const spokenText = (text: string) => text.replace(/[’]/gu, "'").replace(/“|”/gu, "");
export const wordCount = (text: string) => text.split(/\s+/u).length;
export const orTap = (node: Node, ctx: Ctx) => (boxed(node) ? "You can also type it." : (node.options?.(ctx) ?? []).some((option) => !option.hidden) ? "You can also tap an answer." : "");
const shortAsk = (node: Node, ctx: Ctx, offline: boolean) => (offline ? (nameless(node, "back", ctx) ?? nameless(node, "say", ctx)) : (node.back ?? node.say)(ctx)) ?? "";
export const nudgeLine = (node: Node, ctx: Ctx, nudge: number, offline = false) => {
  const again = offline ? nameless(node, "again", ctx) : node.again?.(ctx);
  const ask = again ?? shortAsk(node, ctx, offline);
  const tap = orTap(node, ctx);
  return nudge === 0 ? (again ?? `Take your time. ${ask}`) : tap ? `${tap} ${ask}` : ask;
};
export const heardInPlace = (talk: Talk, words: string): Talk | undefined => {
  const last = lastOf(talk);
  const node = nodeNow(talk);
  const field = node.field;
  const decision = decide(node, last.id, ctxOf(talk), words, false, talk.trail.length > 1);
  const step = decision?.step;
  if (field === undefined || step === undefined || step === "back" || step.to !== last.id) return undefined;
  if (step.say !== undefined || step.after !== undefined || step.act !== undefined || step.voice !== undefined || step.skips === true) return undefined;
  const patch = step.patch ?? {};
  if (Object.keys(patch).some((key) => key !== field)) return undefined;
  const ctx = { ...last.ctx, ...patch };
  return { ...talk, trail: [...talk.trail.slice(0, -1), { ...last, ctx }], partial: String(ctx[field] ?? "") };
};
export const googleOpensDirectly = (setup: Setup): boolean => {
  const shown = googleSettings(setup.graceAccount, setup.googleLink, "EmailCalendarSettings");
  return shown.tag === "ConnectGoogle" && !shown.asksAddress;
};
export const keepsPassword = (id: NodeId) => id === "password" || id === "wifiWrong" || id === "wifiFar";
export const spellsAloud = (node: Node, id: NodeId) => node.mode === "spell" || node.mode === "password" || id === "plan";

export type Entry = { readonly id: NodeId; readonly ctx: Ctx };
export type Live = Pick<Ctx, "scale" | "pace" | "volume" | "voice" | "online" | "account" | "wifi" | "networks" | "given" | "email">;
export type Reply = { readonly words: string; readonly chip?: string; readonly phase: "fill" | "fly" | "leave"; readonly quiet?: boolean; readonly held?: boolean };
export type Status = "idle" | "talking" | "listening";
export type Talk = {
  readonly started: boolean;
  readonly waiting?: "account" | "slow";
  readonly trail: readonly Entry[];
  readonly live: Live;
  readonly status: Status;
  readonly line?: string;
  readonly asked?: boolean;
  readonly alone?: boolean;
  readonly reply?: Reply;
  readonly nudge: number;
  readonly lead?: string;
  readonly leadOffline?: string;
  readonly after?: string;
  readonly brief: boolean;
  readonly returning: boolean;
  readonly epoch: number;
  readonly partial?: string;
  readonly busy?: boolean;
};

const blank = { password: "", spokenPasswordCount: 0, phone: "", code: "", plan: "", skipped: [], heard: false };
export const startTalk = (live: Live, at: NodeId = "meet"): Talk => ({
  started: false,
  trail: [{ id: at, ctx: { ...live, ...blank, start: { volume: live.volume, scale: live.scale } } }],
  live, status: "idle", nudge: 0, brief: false, returning: false, epoch: 0,
});
export const lastOf = (talk: Talk): Entry => talk.trail[talk.trail.length - 1] ?? { id: "meet", ctx: { ...talk.live, ...blank, start: { volume: talk.live.volume, scale: talk.live.scale } } };
export const ctxOf = (talk: Talk): Ctx => ({ ...lastOf(talk).ctx, ...talk.live });
export const nodeNow = (talk: Talk): Node => shownNode(lastOf(talk).id, talk.live.voice);
export const progressAt = (talk: Talk) => nodes[[...talk.trail].reverse().find((entry) => !nodes[entry.id].detour)?.id ?? "meet"].step;
export const freshTurn = (talk: Talk, patch: Partial<Talk>): Talk => ({ ...talk, leadOffline: undefined, partial: undefined, ...patch, epoch: talk.epoch + 1 });
export const heardSoFar = (talk: Talk, words: string): Talk => {
  const node = nodeNow(talk);
  const field = node.field;
  if (node.mode !== "digits" || (field !== "phone" && field !== "code")) return talk;
  return { ...talk, partial: (ctxOf(talk)[field] + digits(words)).slice(0, field === "code" ? 6 : 10) };
};

export function moved(talk: Talk, chosen: Step, checksVolume: (target: NodeId, here: NodeId, heard: boolean) => boolean): Talk {
  const here = lastOf(talk);
  const next = { ...here.ctx, ...talk.live, ...chosen.patch };
  const step: Step = chosen.voice === undefined && checksVolume(chosen.to, here.id, next.heard)
    ? { ...chosen, to: "hearLater", patch: { ...chosen.patch, resumeAt: chosen.to, resumeSay: chosen.say, resumeOffline: chosen.offline }, say: undefined, offline: undefined, after: undefined, brief: undefined }
    : chosen;
  const kept = keepsPassword(step.to) ? talk.trail : talk.trail.map((entry) => ({ ...entry, ctx: { ...entry.ctx, password: "", spokenPasswordCount: 0 } }));
  return freshTurn(talk, {
    trail: [...kept, { id: step.to, ctx: { ...here.ctx, ...step.patch, ...(keepsPassword(step.to) ? {} : { password: "", spokenPasswordCount: 0 }) } }],
    lead: step.say, leadOffline: step.offline, after: step.after, returning: false, brief: Boolean(step.brief), nudge: 0,
  });
}

export const canGoBack = (talk: Talk) => talk.trail.length > 1;
export function wentBack(talk: Talk): Talk {
  const now = talk.trail[talk.trail.length - 1];
  const before = talk.trail[talk.trail.length - 2];
  if (!now || !before) return talk;
  const key = answerKey(nodes[before.id]);
  const keepPw = keepsPassword(before.id);
  const trail = keepPw ? talk.trail.slice(0, -2) : talk.trail.slice(0, -2).map((entry) => ({ ...entry, ctx: { ...entry.ctx, password: "", spokenPasswordCount: 0 } }));
  const kept: Entry = { ...before, ctx: { ...before.ctx, ...(key ? { [key]: now.ctx[key] } : {}), ...(keepPw ? { spokenPasswordCount: now.ctx.spokenPasswordCount } : { password: "", spokenPasswordCount: 0 }) } };
  return freshTurn(talk, { trail: [...trail, kept], returning: true, lead: undefined, after: undefined, brief: false, nudge: 0 });
}

export type Toggled = { readonly talk: Talk; readonly then: "resume" | "turn" | "listen" | "hush" | "nothing" };
export function toggled(talk: Talk, speaks: boolean, resumable: boolean, asking: boolean): Toggled {
  const last = lastOf(talk);
  const base = nodes[last.id];
  if (base.home) return { talk, then: "nothing" };
  const again = (returning: boolean): Partial<Talk> => ({ returning, lead: undefined, after: undefined, brief: false, nudge: 0 });
  if (base.hearing) {
    if (resumable && !asking) return { talk, then: "resume" };
    if (speaks) return { talk: freshTurn(talk, again(true)), then: "turn" };
    return { talk: freshTurn(talk, { lead: nodes.soundOff.say(ctxOf(talk)), returning: false, brief: true, nudge: 0 }), then: "turn" };
  }
  if (last.id === "hearLater" && !speaks) return { talk: freshTurn(talk, { ...again(true), trail: talk.trail.slice(0, -1) }), then: "turn" };
  if (resumable) return { talk, then: "resume" };
  if (!speaks) return { talk, then: "hush" };
  if (talk.asked === true) return { talk, then: "listen" };
  return { talk: freshTurn(talk, again(true)), then: "turn" };
}

export type Piece = { readonly text: string; readonly offline?: string; readonly shown: boolean; readonly question: boolean };
type Line = { readonly text?: string; readonly offline?: string; readonly shown: boolean; readonly question?: boolean };
export function piecesOf(talk: Talk): readonly Line[] {
  const node = nodeNow(talk);
  const ctx = ctxOf(talk);
  if (talk.returning) return [{ text: (node.back ?? node.show)(ctx), offline: node.back ? node.offline?.back?.(ctx) : node.offline?.show?.(ctx), shown: true, question: true }];
  if (talk.brief) return talk.lead ? [{ text: talk.lead, offline: talk.leadOffline, shown: true, question: true }] : [];
  return [{ text: talk.lead, offline: talk.leadOffline, shown: true }, { text: node.intro?.(ctx), shown: true }, { text: talk.after, shown: true }, { text: node.aloud?.(ctx), offline: node.offline?.aloud?.(ctx), shown: false }];
}
const paired = (text: string, offline: string | undefined): readonly { readonly text: string; readonly offline?: string }[] => {
  const shown = sentences(text);
  if (offline === undefined) return shown.map((one) => ({ text: one }));
  const said = sentences(offline);
  const head = shown.findIndex((one, index) => one !== said[index]);
  const from = head === -1 ? shown.length : head;
  const differs = shown.length - from === said.length - from;
  return shown.map((one, index) => ({ text: one, offline: index < from || differs ? said[index] : index === from ? said.slice(from).join(" ") : "" }));
};
export const replyAlone = (step: Step, here: NodeId): readonly Piece[] =>
  step.say === undefined || step.say === "" || step.brief === true || step.voice !== undefined || step.to === here ? [] : paired(step.say, step.offline).map((one) => ({ ...one, shown: true, question: false }));
const askingFrom = (parts: readonly { readonly text: string }[]) => Math.max(0, parts.findIndex((part) => part.text.trim().endsWith("?")));
const asked = (text: string, offline: string | undefined, shown: boolean, question: boolean): Piece[] => {
  const parts = paired(text, offline);
  const from = askingFrom(parts);
  return parts.map((one, at) => ({ ...one, shown, question: question && at >= from }));
};
export const questionOf = (talk: Talk): Piece[] => asked(nodeNow(talk).say(ctxOf(talk)), nodeNow(talk).offline?.say?.(ctxOf(talk)), true, true);
export const expand = (pieces: readonly Line[]): Piece[] => pieces.flatMap((piece) => (piece.text ? asked(piece.text, piece.offline, piece.shown, Boolean(piece.question)) : []));
export const asksLate = (talk: Talk) => !talk.returning && !talk.brief;
export const nudged = (talk: Talk): Talk => freshTurn(talk, { nudge: talk.nudge + 1, lead: nudgeLine(nodeNow(talk), ctxOf(talk), talk.nudge), leadOffline: nudgeLine(nodeNow(talk), ctxOf(talk), talk.nudge, true), returning: false, brief: true });
export const typedInPlace = (talk: Talk, value: string): Talk => {
  const field = nodeNow(talk).field;
  if (field === undefined) return talk;
  if (field === "password") return { ...talk, trail: [...talk.trail.slice(0, -1), { ...lastOf(talk), ctx: { ...lastOf(talk).ctx, password: "", spokenPasswordCount: 0 } }] };
  return { ...talk, trail: [...talk.trail.slice(0, -1), { ...lastOf(talk), ctx: { ...lastOf(talk).ctx, [field]: value } }] };
};
export const spelledCountInPlace = (talk: Talk, count: number): Talk => ({
  ...talk,
  trail: [...talk.trail.slice(0, -1), { ...lastOf(talk), ctx: { ...lastOf(talk).ctx, password: "", spokenPasswordCount: Math.max(0, count) } }],
});
export const entryOf = (stage: string, ctx: Ctx): NodeId =>
  stage === "MeetStep" ? "meet" : stage === "ComfortStep" ? "reading" : stage === "WifiStep" || stage === "AccountStep" ? connectFrom(ctx)
  : stage === "EmailStep" ? "email" : stage === "NameStep" ? "name" : stage === "TogetherStep" ? "together" : "done";

export const wifiNowOf = (network: NetworkJoin | undefined): WifiNow =>
  network === undefined ? "none" : network.discovery.tag === "WifiOff" ? "off" : network.discovery.tag === "Scanning" ? "looking" : network.discovery.tag === "NoNetworks" ? "none" : "list";
const emailOf = (setup: Setup) => {
  const details = accountDetails(setup.graceAccount);
  return details.tag === "TabletAccountKnown" ? details.email : "";
};
export const liveOf = (prefs: DisplayPreferences, setup: Setup, network: NetworkJoin | undefined, networks: readonly Network[]): Live => ({
  scale: textScalePercent(prefs), pace: prefs.pace, volume: prefs.volume, voice: prefs.voiceOutput,
  online: setup.facts.online, account: setup.facts.cloudUsable, given: accountName(setup.graceAccount), email: emailOf(setup), wifi: wifiNowOf(network), networks: [...networks].sort((a, b) => b.signal - a.signal),
});
export const joinOutcome = (network: NetworkJoin | undefined): Outcome | undefined =>
  network === undefined ? "failed" : network.phase === "JoinComplete" || network.phase === "JoinUnconfirmed" || network.phase === "PortalEntry" ? "joined"
  : network.phase === "JoinFailed" ? "far" : network.phase === "PrivateEntry" && network.errors > 0 ? "wrong" : undefined;
export const textSizeOf = (scale: number): DisplayPreferences["textSize"] => (scale <= 90 ? "Smaller" : scale <= 100 ? "StandardText" : scale <= 115 ? "Larger" : "Largest");

export function afterOutcome(step: Step, outcome: Outcome, ctx: Ctx, here: NodeId): Step {
  const act = step.act;
  if (act === undefined || outcome === "done") return step;
  if (act.kind === "choose" || act.kind === "join" || act.kind === "joinSpoken") {
    if (outcome === "joined") return { to: "email", say: "You’re connected!" };
    if (outcome === "wrong") return { to: "wifiWrong" };
    return here === "wifiFar" ? { to: "wifiFar", say: `I still can’t reach ${ctx.network ?? "it"}. Moving the tablet closer to your internet box can help.`, offline: "I still can’t reach it. Moving the tablet closer to your internet box can help.", brief: true } : { to: "wifiFar" };
  }
  if (act.kind === "sendCode") return outcome === "failed" ? { to: "name", patch: { skipped: [...ctx.skipped, "account"] }, say: "I can’t send texts yet, so let’s make your account later.", skips: true } : step;
  if (act.kind === "verify") return outcome === "failed" ? { to: "code", patch: { code: "", codeFailed: true }, act: { kind: "sendCode", phone: ctx.phone } } : { ...step, patch: { ...step.patch, codeFailed: false } };
  if (act.kind === "redeem") return outcome === "failed" ? { to: "plan", patch: { plan: "" }, say: "That code didn’t work. Let’s try again." } : step;
  if (act.kind === "google") {
    if (outcome === "signedIn") return signedIn(ctx);
    if (outcome === "offline") return { to: "name", patch: { skipped: [...ctx.skipped, "email", "account"] }, say: "Google needs the internet, and the tablet isn’t online right now. We can do this later.", skips: true };
    if (outcome === "failed") return { to: "googleAgain", say: "Something went wrong with Google’s sign-in, and nothing was connected. Would you like to try again, or do this later?", brief: true };
    if (outcome === "closed") return { to: "googleAgain" };
    return { ...signLater(ctx), skips: true };
  }
  return step;
}
