// spec/app/setup.md, "Set-up is written, and spoken once she is connected and cloud speech is available"; spec/app/setup.md, "Google's sign-in opens over Email and calendar, and Back or Not now leaves it"; spec/app/setup.md, "Set-up listens only after saying where her voice goes"; spec/app/setup.md, "Get connected says what went wrong with the Wi-Fi in Grace's words"
import type { NetworkJoin } from "../gen/app__network.ts";
import { type Setup, type SetupStage, type SkipCost, type WifiLine, canHearNotNow, canToldWhereVoiceGoes, googleSettings, outcomeOf, readsAloud, wifiLine } from "../gen/app__setup.ts";
import { ssidOf } from "./wifi.vibe";

export type Provider = "Google" | "Apple";
export type GoogleEnd = "SignedIn" | "Left" | "Failed" | "Offline";
export type AccountScreen = "phone" | "phoneCheck" | "code" | "codeFailed" | "plan";
export type Said = { readonly on: SetupStage; readonly text: string };
export type SetupVoice = {
  readonly provider?: Provider; readonly nameHeard?: string; readonly toldOn?: SetupStage; readonly google?: { readonly end: GoogleEnd; readonly on?: SetupStage };
  readonly saying?: string; readonly said?: string; readonly tune?: { readonly on: SetupStage; readonly question: string; readonly note?: string; readonly answers: readonly string[] };
  readonly more?: boolean; readonly wifiHelp?: boolean; readonly spell?: string; readonly account?: { readonly screen: AccountScreen; readonly phone?: string };
  readonly before?: Said; readonly after?: Said; readonly listening?: boolean; readonly sentence?: { readonly key: string; readonly index: number }; readonly spelled?: { readonly count: number; readonly checking: boolean }; readonly soundOff?: boolean; readonly startedAt?: { readonly volume: number; readonly textPercent: number };
};
export type SetupLine = { readonly key: string; readonly text: string; readonly show: string; readonly value?: string; readonly answers: readonly string[]; readonly freeAnswer: boolean };

export const sentences = (text: string): readonly string[] => text.match(/[^.!?…]+[.!?…]*["”’]?/gu)?.map((part) => part.trim()).filter(Boolean) ?? [text];
export const firstQuestion = "What’s on my calendar today?";
export const voiceLine = "While the microphone is on, your voice goes to Grace’s cloud to be understood.";
export const notNow = "Not now";
export const tryAgain = "Try again";
export const openGoogleLabel = "Open Google sign-in";
export const googleOpening = "I’ll open Google’s sign-in now. Follow the steps on the screen, and tell me if you get stuck, or if you’d like to do it later.";
export const googleReplies: Record<GoogleEnd, string> = {
  SignedIn: "That worked. Your email and calendar are connected.",
  Left: "All right. We can do this later, or someone can help you.",
  Failed: "Something went wrong with Google’s sign-in, and nothing was connected. Would you like to try again, or do this later?",
  Offline: "Google needs the internet, and the tablet isn’t online right now. We can do this later.",
};
export const leavingGoogle = ["Not now", "Skip this", "Do it later"];
export const googleHelpContext = [
  "She is in Android's Google sign-in, which is open on top of Grace during set-up. Grace cannot see that screen.",
  "Ask what she sees rather than assume, and answer with one short step at a time. She does every tap and all the typing.",
  "Never ask for her password or a code, never repeat one she says aloud, and never say what Grace can or cannot see of what she types.",
  "If she wants to stop, tell her to tap the back arrow near the bottom right of the screen, or to say Not now, and that she can do it later.",
  "Known about Google's screens: the first asks for her email or phone, with Forgot email? under the box, Create account at the bottom left and a blue Next button at the bottom right.",
  "Google's help pages say a sign-in code has 6 digits and comes by text, Resend it sends it again, and Try another way offers other ways to prove it is her, including I don't have my phone. Nothing else about the screens is confirmed.",
  "Reply with words only and no actions.",
].join("\n");
export const appleLine = "Apple sign-in isn’t here yet. Someone can add your Apple email in Settings later.";

export const stepCopy: Record<SetupStage, { readonly line: string; readonly show: string }> = {
  MeetStep: { line: "Hello. I’m Grace. I’m going to help you set up your tablet. First, can you hear me all right?", show: "Can you hear me all right?" },
  ComfortStep: { line: "Is the writing easy to read?", show: "Is the writing easy to read?" },
  WifiStep: { line: "Next, let’s get you online. Which one is your Wi‑Fi?", show: "Which one is your Wi‑Fi?" },
  AccountStep: { line: "Now, your Grace account. What’s your mobile number?", show: "What’s your mobile phone number?" },
  EmailStep: { line: "Next, your email and calendar. Do you use Google or Apple for them? I can bring both in, so I can read your email to you and keep track of your appointments.", show: "Do you use Google or Apple?" },
  NameStep: { line: "Now, a little about you. What should I call you?", show: "What should I call you?" },
  TogetherStep: { line: "Next, how to ask me for help, any time. Just say, Hey Grace. Try it now.", show: "Say “Hey Grace”" },
  FirstTryStep: { line: "Let’s practice a task together. Ask me, what’s on my calendar today?", show: `Ask me “${firstQuestion}”` },
  HandOverStep: { line: "This is your Home. Whenever you want me, just say Hey Grace.", show: "Welcome to your Home" },
};

export const good = "Good.";
export const meetMore = "I help with everyday things. Your email, your appointments, your bills, and your family. Can you hear me all right?";
export const skippedWaiting = "What we skipped is waiting in Settings.";
export const somethingElse = "Something else";
export const emailReplies = { elsewhere: "That’s all right. Someone can help you add that later.", notNow: "That’s fine. You can add it any time in Settings." };
export const promise = "I heard you! Say Hey Grace any time, from anywhere. One more thing. I’ll always ask before I do anything. Nothing happens unless you say yes.";
export const niceToMeet = (name: string) => `Nice to meet you, ${name.split(" ")[0] ?? name}.`;
export const spellLine = { text: "Sorry. Could you spell it for me? One letter at a time. Say done at the end.", show: "Spell your name, one letter at a time", label: "Spell your name" };
export const boxLabels = { name: "Type your name", password: "Type the password", phone: "Type your mobile number", code: "Type the 6 numbers", plan: "Type the code" };
export const noMobile = "I don’t have a mobile";
export const noText = "I didn’t get a text";
export const noCard = "I can’t find the card";
export const dontKnowWifi = "I don’t know";

const textSizeCount = 4;
export const hearQuestion = (volume: number) => (volume >= 100 ? "Can you hear me all right now?" : volume <= 20 ? "Is this comfortable?" : "How’s this?");
export const readQuestion = (at: number) => (at >= textSizeCount - 1 ? "Is this easier to read?" : at <= 0 ? "Is this comfortable to read?" : "How’s this?");
export const hearAnswers = (volume: number, first: boolean): readonly string[] => [
  first || volume >= 100 || volume <= 20 ? "Yes" : "That’s good",
  ...(volume >= 100 ? [] : ["Louder"]),
  ...(volume <= 20 ? [] : ["Softer"]),
  ...(!first && volume >= 100 ? ["Still hard to hear"] : []),
];
export const readAnswers = (at: number, first: boolean): readonly string[] => [
  first || at >= textSizeCount - 1 || at <= 0 ? "Yes" : "That’s good",
  ...(at >= textSizeCount - 1 ? [] : [first ? "Make it bigger" : "Bigger"]),
  ...(first || at <= 0 ? [] : ["Smaller"]),
  ...(!first && at >= textSizeCount - 1 ? ["Still hard to read"] : []),
];
export const volumeNote = (volume: number, by: number, moved: boolean): string | undefined =>
  !moved ? (by > 0 ? "I’m already as loud as I can go. My words will always be on the screen too." : "I’m already as quiet as I go.")
  : volume >= 100 ? "This is as loud as I can go. My words will always be on the screen too." : volume <= 20 ? "This is as quiet as I go." : undefined;
export const sizeNote = (at: number, by: number, moved: boolean): string | undefined =>
  !moved ? (by > 0 ? "This is already the largest size." : "This is already the smallest size.")
  : at >= textSizeCount - 1 ? "This is the largest size." : at <= 0 ? "This is the smallest size." : undefined;
export const stillHard = { hear: "That’s all right. My words will always be on the screen, so you can read along.", read: "That’s all right. I can always read things out loud for you." };

export function lesson(voiceOn: boolean, volume: number, textPercent: number, startedAt: { readonly volume: number; readonly textPercent: number } | undefined): string {
  if (!voiceOn) return "Whenever you’d like to hear me, just say “talk to me”. And if anything is too small or too fast, just tell me.";
  const start = startedAt ?? { volume, textPercent };
  const louder = volume > start.volume ? "louder" : volume < start.volume ? "softer" : undefined;
  const text = textPercent > start.textPercent ? "bigger" : textPercent < start.textPercent ? "smaller" : undefined;
  const did = louder && text ? `made me ${louder} and the writing ${text}` : louder ? `made me ${louder}` : text ? `made the writing ${text}` : undefined;
  return did
    ? `You just ${did}. You can do that any time. If anything is too quiet, too small or too fast, just tell me, and I’ll change it.`
    : "If anything is ever too quiet, too small or too fast, just tell me, and I’ll change it.";
}

export const wifiLines: Record<WifiLine, (network: string) => string> = {
  WifiAsk: () => stepCopy.WifiStep.line,
  WifiTurningOn: () => "Your Wi‑Fi was switched off, so I’m turning it on.",
  WifiLooking: () => "Let me look for your Wi‑Fi.",
  WifiNone: () => "I can’t find any Wi‑Fi nearby. Is your internet box switched on? Its lights should be on.",
  WifiPassword: () => "What’s the password? It’s on the sticker too. Read it to me one letter at a time. Say done at the end.",
  WifiJoining: (network) => `Connecting to ${network}…`,
  WifiWrong: (network) => `That password didn’t work for ${network}. It’s often on a sticker on your internet box. Shall we try again?`,
  WifiFar: (network) => `I couldn’t reach ${network}. It may be too far from the tablet. Shall we try another network?`,
};
export const wifiShows: Record<WifiLine, (network: string) => string> = {
  WifiAsk: () => stepCopy.WifiStep.show,
  WifiTurningOn: () => "Turning on Wi‑Fi",
  WifiLooking: () => "Looking for Wi‑Fi",
  WifiNone: () => "I can’t find any Wi‑Fi",
  WifiPassword: (network) => `The password for ${network}`,
  WifiJoining: (network) => `Connecting to ${network}…`,
  WifiWrong: () => "That password didn’t work",
  WifiFar: (network) => `I couldn’t reach ${network}`,
};
export const wifiHelpLine = { text: "That’s all right. Look for a sticker on your internet box. Is one of these names on it?", show: "Is it one of these?" };
export const wifiRetry = { again: "Try again", another: "Choose another network" };
export const spokenPassword = { check: "Is that right?", show: "Is this right?", yes: "Yes", again: "No, start again", takenOff: "Taken off.", startOver: "Let’s start again. Go ahead.", nothingYet: "I haven’t got any letters yet. Go ahead." };
export const wifiNoneAnswers = { look: "Look again", none: "I don’t have Wi‑Fi", skipped: "That’s all right. We’ll get you online later." };

export function wifiStepLine(base: SetupLine, voice: SetupVoice, n: NetworkJoin): SetupLine {
  const which = wifiLine(n);
  const name = ssidOf(n);
  if ((which === "WifiPassword" || which === "WifiWrong") && voice.spelled?.checking === true) {
    return { ...base, key: `WifiStep:passwordCheck:${String(n.version)}`, text: spokenPassword.check, show: spokenPassword.show, answers: [spokenPassword.yes, spokenPassword.again], freeAnswer: false };
  }
  if (which === "WifiAsk") return voice.wifiHelp ? { ...base, key: "WifiStep:help", text: wifiHelpLine.text, show: wifiHelpLine.show } : base;
  const answers = which === "WifiWrong" ? [wifiRetry.again, wifiRetry.another] : which === "WifiFar" ? [wifiRetry.another, wifiRetry.again] : which === "WifiNone" ? [wifiNoneAnswers.look, wifiNoneAnswers.none] : [];
  const keyed = which === "WifiTurningOn" || which === "WifiLooking" || which === "WifiNone" ? `WifiStep:${which}` : `WifiStep:${which}:${name}:${String(n.version)}`;
  return { ...base, key: keyed, text: wifiLines[which](name), show: wifiShows[which](name), answers, freeAnswer: false };
}

export const grouped = (number: string) => (number.length === 10 ? `(${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6)}` : number.split("").join(" "));
const spokenDigits = (number: string) => (number.length === 10 ? [number.slice(0, 3), number.slice(3, 6), number.slice(6)] : [number]).map((group) => group.split("").join(" ")).join(", ");
export const accountLines: Record<AccountScreen, (phone: string) => { readonly text: string; readonly show: string; readonly answers: readonly string[] }> = {
  phone: () => ({ text: stepCopy.AccountStep.line, show: stepCopy.AccountStep.show, answers: [noMobile] }),
  phoneCheck: (phone) => ({ text: `${spokenDigits(phone)}. Is that right?`, show: "Is this your number?", answers: ["Yes", "No"] }),
  code: () => ({ text: "I’ve sent you a text. What are the six numbers in it?", show: "What are the 6 numbers in the text?", answers: [noText] }),
  codeFailed: () => ({ text: "That code didn’t work. Codes run out after a few minutes, so I’ve sent you a new one. What are the six numbers in it?", show: "What are the 6 numbers in the new text?", answers: [noText] }),
  plan: () => ({ text: "You’re signed in. There’s a card in your Grace box with a code on it. Can you read it to me? Say done at the end.", show: "Read me the code on the card", answers: [noCard] }),
};
export const accountReplies = { noMobile: "That’s all right. Someone can help with that later.", resent: "I’ve sent it again. It can take a minute.", tryAgain: "Let’s try again.", ready: "Your Grace account is ready.", noCard: "That’s all right. We can add the code later." };

export const skipCostCopy: Record<SkipCost, string> = {
  NeedsInternet: "We’ll get you online later.",
  GraceCannotHelp: "We can make your account later.",
  NoEmailYet: "You can add your email and calendar any time in Settings.",
  GreetsWithoutName: "I’ll greet you without a name. You can add it later in Settings.",
  KeepsCurrentSetting: "Your current setting stays. You can change it later in Settings.",
  LearnsLater: "I’ll always ask before I do anything, and nothing happens unless you say yes.",
  NotSkippable: "",
};

export const nameCheck = (name: string) => `${name}. Did I get that right?`;

const puttable: readonly SetupStage[] = ["ComfortStep", "WifiStep", "AccountStep", "EmailStep", "NameStep", "TogetherStep", "FirstTryStep"];

type Stated = Omit<SetupLine, "answers"> & { readonly offered: readonly string[] };

function stepLine(setup: Setup, voice: SetupVoice): Stated {
  const step = setup.progress.step;
  const { line, show } = stepCopy[step];
  const plain = (key: string, text: string, shown: string, offered: readonly string[], freeAnswer = false): Stated => ({ key, text, show: shown, offered, freeAnswer });
  if (voice.tune?.on === step) return plain(`${step}:tune:${voice.tune.question}:${voice.tune.note ?? ""}`, [voice.tune.note, voice.tune.question].filter(Boolean).join(" "), voice.tune.question, voice.tune.answers);
  if (step === "MeetStep" && voice.soundOff === true && !voice.more) return plain("MeetStep:soundOff", soundOffLine.text, soundOffLine.show, [soundOffLine.on, soundOffLine.off]);
  if (step === "MeetStep") return voice.more ? plain("MeetStep:more", meetMore, show, ["Yes", "Louder", "Softer"]) : plain(step, line, show, ["Yes", "Louder", "Softer"]);
  if (step === "ComfortStep") return plain(step, line, show, ["Yes", "Make it bigger"]);
  if (step === "WifiStep" && voice.wifiHelp) return plain("WifiStep:help", wifiHelpLine.text, wifiHelpLine.show, [dontKnowWifi]);
  if (step === "WifiStep") return plain(step, line, show, [dontKnowWifi]);
  if (step === "AccountStep") {
    const screen = voice.account?.screen ?? "phone";
    const phone = voice.account?.phone ?? "";
    const stated = accountLines[screen](phone);
    return { key: `AccountStep:${screen}:${phone}`, text: stated.text, show: stated.show, value: screen === "phoneCheck" ? grouped(phone) : undefined, offered: stated.answers, freeAnswer: false };
  }
  if (step === "EmailStep" && voice.provider === "Apple") return plain("EmailStep:Apple", appleLine, appleLine, []);
  if (step === "EmailStep" && voice.google?.on === step) {
    const end = voice.google.end;
    return plain(`EmailStep:${end}`, googleReplies[end], googleReplies[end], end === "Failed" ? [tryAgain] : []);
  }
  if (step === "EmailStep" && voice.provider === "Google" && googleOpensDirectly(setup)) return plain("EmailStep:Google", googleOpening, googleOpening, [openGoogleLabel]);
  if (step === "EmailStep") return plain(step, line, show, ["Google", "Apple", somethingElse, notNow]);
  if (step === "NameStep" && voice.nameHeard !== undefined) return { key: `NameStep:${voice.nameHeard}`, text: nameCheck(voice.nameHeard), show: "Did I get that right?", value: voice.nameHeard, offered: ["Yes", "No"], freeAnswer: false };
  if (step === "NameStep" && voice.spell !== undefined) return { key: "NameStep:spell", text: spellLine.text, show: spellLine.show, value: voice.spell === "" ? undefined : voice.spell, offered: [], freeAnswer: true };
  if (step === "NameStep" || step === "TogetherStep") return plain(step, line, show, [], true);
  if (step === "FirstTryStep") return plain(step, line, show, [firstQuestion]);
  if (step === "HandOverStep") {
    const skipped = puttable.some((st) => outcomeOf(setup.progress, st) === "PutOff");
    return plain(step, skipped ? `${line} ${skippedWaiting}` : line, show, []);
  }
  return plain(step, line, show, []);
}

export function googleOpensDirectly(setup: Setup): boolean {
  const shown = googleSettings(setup.graceAccount, setup.googleLink, "EmailCalendarSettings");
  return shown.tag === "ConnectGoogle" && !shown.asksAddress;
}

const firstSentence = (text: string) => {
  const at = text.search(/[.!?]\s/u);
  return at < 0 ? [text, ""] : [text.slice(0, at + 1), text.slice(at + 2)];
};

export function shownLine(setup: Setup, voice: SetupVoice): SetupLine {
  const { offered, ...stated } = stepLine(setup, voice);
  const step = setup.progress.step;
  const google = voice.google;
  const fresh = stated.key === step;
  const withAfter = voice.after?.on === step && fresh
    ? (() => { const [intro, rest] = firstSentence(stated.text); return { ...stated, key: `after:${stated.key}`, text: [intro, voice.after.text, rest].filter(Boolean).join(" ") }; })()
    : stated;
  const withGoogle = google !== undefined && google.on === step && step !== "EmailStep"
    ? { ...withAfter, key: `${google.end}:${withAfter.key}`, text: `${googleReplies[google.end]} ${withAfter.text}` }
    : withAfter;
  const line = voice.before?.on === step && fresh
    ? { ...withGoogle, key: `before:${withGoogle.key}`, text: `${voice.before.text} ${withGoogle.text}` }
    : withGoogle;
  const told = canToldWhereVoiceGoes(setup) || (voice.toldOn === setup.progress.step && readsAloud(setup));
  const kept = setup.googleOpen ? offered.filter((answer) => answer !== notNow) : offered;
  const answers = canHearNotNow({ ...setup, voiceTold: true }, setup.progress.step) && !kept.includes(notNow) ? [...kept, notNow] : kept;
  return told ? { ...line, key: `told:${line.key}`, text: `${voiceLine} ${line.text}`, answers } : { ...line, answers };
}

const namePrefixes = ["my name is", "my name’s", "my name's", "you can call me", "please call me", "call me", "it’s", "it's", "it is", "i’m", "i'm", "i am", "just"];

export function heardName(words: string): string {
  let rest = words.trim().replace(/[.!?,]+$/u, "").trim();
  let lower = rest.toLowerCase();
  for (const prefix of namePrefixes) {
    if (lower.startsWith(prefix + " ")) {
      rest = rest.slice(prefix.length).trim();
      lower = rest.toLowerCase();
    }
  }
  return rest.split(/\s+/u).filter(Boolean).slice(0, 3).map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

const digitWords: Record<string, string> = { zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" };
const letterWords: Record<string, string> = { cee: "c", si: "c", aye: "a", ay: "a", be: "b", bee: "b", see: "c", sea: "c", dee: "d", gee: "g", eye: "i", jay: "j", kay: "k", el: "l", ell: "l", em: "m", en: "n", pee: "p", queue: "q", cue: "q", are: "r", ess: "s", tea: "t", tee: "t", you: "u", vee: "v", ex: "x", why: "y", zed: "z", zee: "z", dash: "-", hyphen: "-", space: " " };
const finishedSpelling = /\b(done|finished|that'?s it|that'?s all)\b/iu;
const startOver = /\b(start (over|again)|clear( it)?|erase( it| all)?)\b/iu;
const takeOff = /\b(that'?s wrong|wrong|delete|oops|remove|undo|backspace|take (that|it) off|not that)\b/iu;

function spelledLetters(said: string): string {
  const words = said.replace(/\b(i'?m|i am|ok(ay)?|all)?\s*\b(done|finished|that'?s it|that'?s all)\b.*$/iu, "").replace(/[,.]/gu, " ").split(/\s+/u).filter(Boolean);
  let out = "";
  let upper = false;
  for (let i = 0; i < words.length; i++) {
    const raw = words[i] ?? "";
    const word = raw.toLowerCase();
    if (/^(capital|big|uppercase|upper)$/u.test(word)) {
      upper = true;
      continue;
    }
    if (word === "double" && words[i + 1]?.toLowerCase() === "you") {
      out += upper ? "W" : "w";
      upper = false;
      i++;
      continue;
    }
    let piece = /^\d+$/u.test(word) ? word : digitWords[word] ?? letterWords[word] ?? (/^[a-z]$/iu.test(raw) ? word : "");
    if (upper) piece = piece.charAt(0).toUpperCase() + piece.slice(1);
    upper = false;
    out += piece;
  }
  return out;
}

export type Spelled = { readonly kind: "Letters"; readonly letters: string } | { readonly kind: "Done"; readonly name: string };
export function spellName(said: string, sofar: string): Spelled {
  if (startOver.test(said)) return { kind: "Letters", letters: "" };
  if (takeOff.test(said)) return { kind: "Letters", letters: sofar.slice(0, -1) };
  const letters = (sofar + spelledLetters(said)).replace(/^./u, (c) => c.toUpperCase());
  return finishedSpelling.test(said) && letters !== "" ? { kind: "Done", name: letters } : { kind: "Letters", letters };
}

const comfortWords: Readonly<Record<string, RegExp>> = {
  "Yes": /\b(yes|yeah|yep|yup|sure|ok|okay|correct|right|good|great|fine|perfect|that'?s it|i can(?!'?t| ?not)|uh huh)\b/u,
  "That’s good": /good|better|fine|perfect|yes|right|great|ok/u,
  "Louder": /\b(louder|loud|can'?t hear|cannot hear|too quiet|speak up|turn it up)\b/u,
  "Softer": /\b(softer|quieter|too loud|turn it down|lower)\b/u,
  "Still hard to hear": /\b(still|hard to hear|can'?t hear|no)\b/u,
  "Make it bigger": /\b(bigger|larger|can'?t read|hard to read|too small|more)\b/u,
  "Bigger": /\b(bigger|larger|can'?t read|hard to read|too small|more)\b/u,
  "Turn sound on": /turn (it|sound|the sound)? ?on|sound on|yes|ok|okay|sure|talk to me/u,
  "Keep it off for now": /keep it off|off|not now|no|later|rather not/u,
  "Smaller": /\b(smaller|too big|less|littler)\b/u,
  "Still hard to read": /\b(still|hard to read|can'?t read|no)\b/u,
};
export const whoAreYou = "Who are you?";
export const soundOffLine = { text: "My sound is off. Let’s turn it on, so we can find a volume that’s comfortable for you.", show: "Let’s turn my sound on", on: "Turn sound on", off: "Keep it off for now", kept: "All right. I’ll show my words on the screen." };
export const commandReplies = { repeat: "Of course.", slower: "I’ll slow down.", faster: "All right, a little quicker.", slowest: "This is already my slowest.", fastest: "This is already my quickest.", back: "I’m back.", stuck: "That’s all right, take your time. You can also tap an answer on the screen." };
export type SpokenCommand = "repeat" | "slower" | "faster" | "hush" | "unhush" | "stuck";
const commandWords: readonly (readonly [SpokenCommand, RegExp])[] = [
  ["repeat", /\b(say that again|repeat|what did you say|come again|pardon|didn'?t catch|one more time)\b/u],
  ["faster", /\b(faster|speed up|too slow)\b/u],
  ["slower", /\b(slower|slow down|too fast)\b/u],
  ["hush", /\b(stop talking|be quiet|stop speaking|mute|no sound|sound off|turn (your|the) voice off)\b/u],
  ["unhush", /\b(talk to me|speak again|unmute|sound on|turn (your|the) voice on|i can'?t hear you)\b/u],
  ["stuck", /\b(i'?m stuck|help|don'?t understand|confused|what do i do)\b/u],
];
export const spokenCommand = (said: string): SpokenCommand | undefined => commandWords.find(([, words]) => words.test(said.toLowerCase().replace(/’/gu, "'")))?.[0];
export const comfortAnswer = (said: string, answers: readonly string[], meet: boolean): string | undefined => {
  const heard = said.toLowerCase();
  return answers.find((label) => comfortWords[label]?.test(heard) === true) ?? (meet && /who are you|what can you|what do you do|what are you/u.test(heard) ? whoAreYou : undefined);
};
