// spec/app/setup.md, "Set-up is written, and spoken once she is connected and cloud speech is available"; spec/app/setup.md, "Google's sign-in opens over Email and calendar, and Back or Not now leaves it"; spec/app/setup.md, "Set-up listens only after saying where her voice goes"; spec/app/setup.md, "Get connected says what went wrong with the Wi-Fi in Grace's words"
import { type Setup, type SetupStage, type SkipCost, type WifiLine, canHearNotNow, canToldWhereVoiceGoes, googleSettings, readsAloud } from "../gen/app__setup.ts";

export type Provider = "Google" | "Apple";
export type GoogleEnd = "SignedIn" | "Left" | "Failed" | "Offline";
export type SetupVoice = { readonly provider?: Provider; readonly nameHeard?: string; readonly toldOn?: SetupStage; readonly google?: { readonly end: GoogleEnd; readonly on?: SetupStage } };
export type SetupLine = { readonly key: string; readonly text: string; readonly answers: readonly string[]; readonly freeAnswer: boolean };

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
  if (step === "EmailStep" && voice.google?.on === step) {
    const end = voice.google.end;
    return { key: `EmailStep:${end}`, text: googleReplies[end], offered: end === "Failed" ? [tryAgain] : [], freeAnswer: false };
  }
  if (step === "EmailStep" && voice.provider === "Google" && googleOpensDirectly(setup)) return { key: "EmailStep:Google", text: googleOpening, offered: [openGoogleLabel], freeAnswer: false };
  if (step === "EmailStep") return { key: step, text: line, offered: ["Google", "Apple"], freeAnswer: false };
  if (step === "NameStep" && voice.nameHeard !== undefined) return { key: `NameStep:${voice.nameHeard}`, text: nameCheck(voice.nameHeard), offered: ["Yes", "No"], freeAnswer: false };
  if (step === "NameStep" || step === "TogetherStep") return { key: step, text: line, offered: [], freeAnswer: true };
  if (step === "FirstTryStep") return { key: step, text: line, offered: [firstQuestion], freeAnswer: false };
  return { key: step, text: line, offered: [], freeAnswer: false };
}

export function googleOpensDirectly(setup: Setup): boolean {
  const shown = googleSettings(setup.graceAccount, setup.googleLink, "EmailCalendarSettings");
  return shown.tag === "ConnectGoogle" && !shown.asksAddress;
}

export function shownLine(setup: Setup, voice: SetupVoice): SetupLine {
  const { offered, ...stated } = stepLine(setup, voice);
  const step = setup.progress.step;
  const google = voice.google;
  const line = google !== undefined && google.on === step && step !== "EmailStep"
    ? { ...stated, key: `${google.end}:${stated.key}`, text: `${googleReplies[google.end]} ${stated.text}` }
    : stated;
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
