// spec/app/setup.md, "Set-up is written, and spoken once she is connected and cloud speech is available"; spec/app/setup.md, "Set-up listens only after saying where her voice goes"; spec/app/setup.md, "Get connected says what went wrong with the Wi-Fi in Grace's words"
import { type Setup, type SetupStage, type SkipCost, type WifiLine, canHearNotNow, canToldWhereVoiceGoes, readsAloud } from "../gen/app__setup.ts";

export type Provider = "Google" | "Apple";
export type SetupVoice = { readonly provider?: Provider; readonly nameHeard?: string; readonly toldOn?: SetupStage };
export type SetupLine = { readonly key: string; readonly text: string; readonly answers: readonly string[]; readonly freeAnswer: boolean };

export const firstQuestion = "What’s on my calendar today?";
export const voiceLine = "While the microphone is on, your voice goes to Grace’s cloud to be understood.";
export const notNow = "Not now";
export const appleLine = "Apple sign-in isn’t here yet. Someone can add your Apple email in Settings later.";

export const stepCopy: Record<SetupStage, { readonly line: string; readonly actionLabel?: string }> = {
  MeetStep: { line: "Hello. I’m Grace. I’m going to help you set up your tablet. I help with everyday things: your email, your appointments, your bills, and your family.", actionLabel: "Let’s start" },
  ComfortStep: { line: "Is the writing easy to read?", actionLabel: "Yes, it’s easy to read" },
  WifiStep: { line: "Next, let’s get you online. Which one is your Wi‑Fi?" },
  AccountStep: { line: "Now, your Grace account. Sign in with your mobile number or email, and I’ll send you a code." },
  EmailStep: { line: "Next, your email and calendar. Do you use Google or Apple for them? I can bring them in, so I can read your email to you and keep track of your appointments." },
  NameStep: { line: "Now, a little about you. What should I call you?" },
  TogetherStep: { line: "Next, how to ask me for help, any time. Just say, Hey Grace. Try it now." },
  FirstTryStep: { line: `Let’s practice a task together. Ask me, “${firstQuestion}”` },
  HandOverStep: { line: "You’re all set. I’m here whenever you need a hand." },
};

export const wifiLines: Record<WifiLine, (network: string) => string> = {
  WifiAsk: () => stepCopy.WifiStep.line,
  WifiPassword: (network) => `What’s the password for ${network}? It’s often on a sticker on your internet box.`,
  WifiJoining: (network) => `Connecting to ${network}…`,
  WifiWrong: (network) => `That password didn’t work for ${network}. It’s often on a sticker on your internet box. Shall we try again?`,
  WifiFar: (network) => `I couldn’t reach ${network}. It may be too far from the tablet. Shall we try another network?`,
};

export const skipCostCopy: Record<SkipCost, string> = {
  NeedsInternet: "We’ll get you online later.",
  GraceCannotHelp: "I can’t help with email and tasks until your Grace account is set up.",
  NoEmailYet: "You can add your email and calendar any time in Settings.",
  GreetsWithoutName: "I’ll greet you without a name. You can add it later in Settings.",
  KeepsCurrentSetting: "Your current setting stays. You can change it later in Settings.",
  LearnsLater: "You can try this later in my window.",
  NotSkippable: "",
};

export const nameCheck = (name: string) => `I heard “${name}”. Did I get that right?`;

function stepLine(setup: Setup, voice: SetupVoice): Omit<SetupLine, "answers"> & { readonly offered: readonly string[] } {
  const step = setup.progress.step;
  const line = stepCopy[step].line;
  if (step === "EmailStep" && voice.provider === "Apple") return { key: "EmailStep:Apple", text: appleLine, offered: [], freeAnswer: false };
  if (step === "EmailStep" && voice.provider === "Google") return { key: "EmailStep:Google", text: line, offered: [], freeAnswer: false };
  if (step === "EmailStep") return { key: step, text: line, offered: ["Google", "Apple"], freeAnswer: false };
  if (step === "NameStep" && voice.nameHeard !== undefined) return { key: `NameStep:${voice.nameHeard}`, text: nameCheck(voice.nameHeard), offered: ["Yes", "No"], freeAnswer: false };
  if (step === "NameStep" || step === "TogetherStep") return { key: step, text: line, offered: [], freeAnswer: true };
  if (step === "FirstTryStep") return { key: step, text: line, offered: [firstQuestion], freeAnswer: false };
  return { key: step, text: line, offered: [], freeAnswer: false };
}

export function shownLine(setup: Setup, voice: SetupVoice): SetupLine {
  const { offered, ...line } = stepLine(setup, voice);
  const told = canToldWhereVoiceGoes(setup) || (voice.toldOn === setup.progress.step && readsAloud(setup));
  const answers = canHearNotNow({ ...setup, voiceTold: true }, setup.progress.step) ? [...offered, notNow] : offered;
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
