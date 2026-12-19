import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import setupPrompts from "../src/setupPrompts.json" with { type: "json" };

type Group = "beforeWifi" | "wifi" | "anyTime" | "account" | "afterWifiSkip" | "setup";
// "spec": said only on a real tablet (Google sign-in, Apple, a failed text), so it is not in the prototype.
type Kind = "literal" | "split" | "composed" | "spelled" | "spec";
type Line = { key: string; text: string; kind?: Kind };
type Clip = { id: string; file: string; text: string; sha256: string; audioSha256: string; durationMs: number; leadMs: number; tailMs: number; heard: string; match: boolean; check: "transcript" | "listen" };

const appRoot = path.resolve(import.meta.dirname, "..");
const out = path.join(appRoot, "public/onboarding-voice");
const copiedFrom = { file: "packages/ui/src/flows/VoiceOnboarding.tsx", branch: "grace/onboarding-design, local only", sha256: "3d076e5eaf22c9c43c5363c45a753e6f991d34b58f0da87d8e2f04de1a618a1e" };
const options = parseArgs({ options: { check: { type: "boolean", default: false }, measure: { type: "boolean", default: false }, force: { type: "boolean", default: false }, prototype: { type: "string" }, retake: { type: "string" } } }).values;
const voice = {
  provider: "cartesia",
  name: "Julia – Gentle Guide",
  voiceId: "273f9ef7-9fc2-4def-88bb-ab108c6249ca",
  modelId: "sonic-3.6",
  language: "en",
  sampleRate: 16_000,
  speed: "not sent, as online; the tablet sets pace by playback rate",
  emotion: "not sent, as online",
  cartesiaVersion: "2025-04-16",
  sttModel: "ink-whisper",
} as const;

const lessons = (): Line[] => {
  // Grace never recaps a change she can see has just happened, so there is no "You just…" line.
  return [
    { key: "lesson.soundOff", text: "Any time, just ask me to make the writing bigger or smaller." },
    { key: "lesson.unchanged", text: "Any time, just tell me to speak louder or slower, or to make the writing bigger." },
    { key: "lesson.unchanged.atLargest", text: "Any time, just tell me to speak louder or slower, or to make the writing smaller." },
  ];
};


const fallbacks: { key: string; prototype: string; offline: string }[] = [
  { key: "wifi.again", prototype: "Is it Smith family? Sunrise Community Center? Or Riverside Library?", offline: "wifi.again.offline" },
  { key: "password.back", prototype: "What’s the password for {network}?", offline: "password.offline" },
  { key: "password.show", prototype: "The password for {network}", offline: "password.offline" },
  { key: "wifiWrong.say", prototype: "That password didn’t work for {network}. It’s often on a sticker on your internet box. Shall we try again?", offline: "wifiWrong.say.offline" },
  { key: "wifiFar.say", prototype: "I couldn’t reach {network}. It may be too far from the tablet. Shall we try another network?", offline: "wifiFar.say.offline" },
  { key: "wifiFar.show", prototype: "I couldn’t reach {network}", offline: "wifiFar.show.offline" },
  { key: "wifiFar.reply.stillFar", prototype: "I still can’t reach {network}. Moving the tablet closer to your internet box can help.", offline: "wifiFar.reply.stillFar.offline" },
  { key: "name.reply", prototype: "Nice to meet you, {first name}.", offline: "name.reply.offline" },
  { key: "firstAddCheck.aloud", prototype: "{what she asked to add}. Shall I add that?", offline: "firstAddCheck.say.offline" },
  { key: "done.say.withName", prototype: "This is your Home, {first name}. Whenever you want me, just say Hey Grace.", offline: "done.say" },
  { key: "done.say.withName.skipped", prototype: "This is your Home, {first name}. Whenever you want me, just say Hey Grace. What we skipped is waiting in Settings.", offline: "done.say.skipped" },
  { key: "done.say.withName.woke", prototype: "This is your Home, {first name}.", offline: "done.say.woke" },
  { key: "done.say.withName.woke.skipped", prototype: "This is your Home, {first name}. What we skipped is waiting in Settings.", offline: "done.say.woke.skipped" },
];

const notOffline = [{ key: "signedIn.withName", prototype: "Your email and calendar are here. Nice to meet you, {first name}.", why: "comes only after a sign-in, which needs the internet" }];


const groups: Record<Group, Line[]> = {
  setup: Object.entries(setupPrompts).filter(([stage]) => stage !== "NameStep").map(([stage, text]) => ({ key: `setup.${stage}`, text })),
  beforeWifi: [
    { key: "meet.intro", text: "Hello. I’m Grace. I’m going to help you set up your tablet." },
    { key: "meet.say", text: "Can you hear me all right?" },
    { key: "meet.again", text: "Can you hear me? Just say yes." },
    { key: "meetMore.intro", text: "I help with everyday things. Your email, your appointments, your bills, and your family." },
    { key: "hear.say", text: "Can you hear me all right?" },
    { key: "hearAgain.say.atLoudest", text: "Can you hear me all right now?" },
    { key: "hearAgain.say.atQuietest", text: "Is this comfortable?" },
    { key: "hearAgain.say", text: "How’s this?" },
    { key: "hear.reply.yes", text: "Good." },
    { key: "hear.reply.alreadyLoudest", text: "I’m already as loud as I can go. My words will always be on the screen too." },
    { key: "hear.reply.alreadyQuietest", text: "I’m already as quiet as I go." },
    { key: "hear.reply.nowLoudest", text: "This is as loud as I can go. My words will always be on the screen too." },
    { key: "hear.reply.nowQuietest", text: "This is as quiet as I go." },
    { key: "hear.reply.stillHard", text: "That’s all right. My words will always be on the screen, so you can read along." },
    { key: "soundOff.say", text: "My voice is off. Let’s turn it on, so we can find a volume that’s comfortable for you." },
    { key: "soundOff.show", text: "Let’s turn my voice on" },
    { key: "soundOff.again", text: "Shall I turn my voice on?" },
    { key: "soundOff.reply.keepOff", text: "All right. I’ll show my words on the screen." },
    { key: "reading.say", text: "Here’s how writing looks on your tablet. Is this easy to read?" },
    { key: "reading.show", text: "Is this easy to read?" },
    { key: "readingAgain.say.atLargest", text: "Is this easier to read?" },
    { key: "readingAgain.say.atSmallest", text: "Is this comfortable to read?" },
    { key: "reading.reply.alreadyLargest", kind: "composed", text: "This is already the largest size. Any time, I can read things out loud for you, or speak louder or slower." },
    { key: "reading.reply.alreadySmallest", text: "This is already the smallest size." },
    { key: "reading.reply.nowLargest", kind: "composed", text: "This is the largest size. Any time, I can read things out loud for you, or speak louder or slower." },
    { key: "reading.reply.nowSmallest", text: "This is the smallest size." },
    { key: "reading.reply.stillHard", text: "That’s all right. I can always read things out loud for you." },
    ...lessons(),
  ],
  wifi: [
    { key: "wifi.intro", text: "Next, let’s get you online." },
    { key: "wifi.say", text: "Which one is your Wi‑Fi?" },
    { key: "wifiOff.say", text: "Your Wi‑Fi was switched off, so I’m turning it on." },
    { key: "wifiOff.show", text: "Turning on Wi‑Fi" },
    { key: "wifiLooking.say", text: "Let me look for your Wi‑Fi." },
    { key: "wifiLooking.show", text: "Looking for Wi‑Fi" },
    { key: "wifiNone.say", text: "I can’t find any Wi‑Fi nearby. Is your internet box switched on? Its lights should be on." },
    { key: "wifiNone.show", text: "I can’t find any Wi‑Fi" },
    { key: "wifiNone.back", text: "Shall I look again?" },
    { key: "wifiNone.reply.lookAgain", text: "Let me look again." },
    { key: "wifiHelp.say", text: "That’s all right. Look for a sticker on your internet box. Is one of these names on it?" },
    { key: "wifiHelp.show", text: "Is it one of these?" },
    { key: "password.say", text: "What’s the Wi‑Fi password?" },
    { key: "password.again", text: "Say it one letter at a time, then say done." },
    { key: "password.reply.dontKnow", text: "That’s all right. It’s often on a sticker on your internet box. When you find it, say it one letter at a time, or tap Skip." },
    { key: "password.help", text: "Say each letter or number, like capital S, m, i, t, h. Say delete to take one off, or done when you’ve finished." },
    { key: "spell.reply.startOver", text: "Let’s start again. Go ahead." },
    { key: "spell.reply.takenOff", text: "Taken off." },
    { key: "spell.reply.noLetters", text: "I haven’t got any letters yet. Go ahead." },
    { key: "wifiWrong.back", text: "That password didn’t work. Shall we try again?" },
    { key: "wifiWrong.say.offline", text: "That password didn’t work. It’s often on a sticker on your internet box. Shall we try again?" },
    { key: "wifiWrong.show", text: "That password didn’t work" },
    { key: "wifiWrong.reply.tryAgain", text: "Go ahead. Say delete to take a letter off, or done when it’s right." },
    { key: "wifi.reply.chooseAnother", text: "All right. Which one is your Wi‑Fi?" },
    { key: "wifiFar.say.offline", text: "I couldn’t reach that network. It may be too far from the tablet. Shall we try another network?" },
    { key: "wifiFar.show.offline", text: "I couldn’t reach that network." },
    { key: "wifiFar.back", text: "Shall we try another network?" },
    { key: "wifiFar.reply.stillFar.offline", text: "I still can’t reach it. Moving the tablet closer to your internet box can help." },
    { key: "wifi.again.offline", text: "Your Wi‑Fi networks are on the screen. Which one is yours?" },
    { key: "password.offline", text: "What’s the Wi‑Fi password?" },
    { key: "wifi.reply.connected", text: "You’re connected!" },
    { key: "wifi.skip.after", text: "Without Wi‑Fi, I can’t make your account, and you can’t use me yet. We can get you online later." },
  ],
  anyTime: [
    { key: "any.repeat", text: "Of course." },
    { key: "any.pace.alreadySlowest", text: "This is already my slowest." },
    { key: "any.pace.alreadyQuickest", text: "This is already my quickest." },
    { key: "any.pace.slower", text: "I’ll slow down." },
    { key: "any.pace.quicker", text: "All right, a little quicker." },
    { key: "any.hushed", text: "All right, I’ll stay quiet. Tap Voice at the top when you’d like to talk again." },
    { key: "any.hushed.onVolume", text: "All right, I’ll stay quiet. My words will always be on the screen." },
    { key: "any.unhushed", text: "I’m back." },
    { key: "any.stuck", kind: "composed", text: "That’s all right, take your time. You can also tap an answer." },
    { key: "any.stuck.box", kind: "composed", text: "That’s all right, take your time. You can also type it." },
    { key: "any.notCaught.lead", kind: "split", text: "Sorry, I didn’t catch that." },
    { key: "any.emptyDone", text: "Type it in the box first, then tap Done." },
    { key: "any.nudge1.lead", kind: "split", text: "Take your time." },
    { key: "any.nudge2.lead", kind: "split", text: "You can also tap an answer." },
  ],
  account: [
    { key: "connected.say", text: "Now, your Grace account. What’s your mobile number?" },
    { key: "connected.show", text: "What’s your mobile phone number?" },
    { key: "connected.again", text: "What’s your mobile number?" },
    { key: "connected.reply.noMobile", text: "That’s all right. Someone can help with that later." },
    { key: "digits.reply.noNumbers", text: "I haven’t got any numbers yet. Go ahead." },
    { key: "code.reply.checkNumber", text: "Let’s check your number." },
    { key: "code.say", text: "I’ve sent you a text. What are the six numbers in it?" },
    { key: "code.say.failed", text: "That code didn’t work. Codes run out after a few minutes, so I’ve sent you a new one. What are the six numbers in it?" },
    { key: "code.show", text: "What are the 6 numbers in the text?" },
    { key: "code.show.failed", text: "What are the 6 numbers in the new text?" },
    { key: "code.reply.resent", text: "I’ve sent it again. It can take a minute." },
    { key: "digits.again.done", text: "When it’s right, say done." },
    { key: "connected.reply.notAll", kind: "composed", text: "That’s not all of it yet. A mobile number has 10 numbers." },
    { key: "code.reply.notAll", kind: "composed", text: "That’s not all of it yet. The code has 6 numbers." },
    { key: "code.again", text: "What are the six numbers in the text?" },
    { key: "code.reply.accountReady", text: "Your Grace account is ready." },
    { key: "code.reply.sendFailed", kind: "spec", text: "I couldn’t send a text to that number. Let’s try again." },
    { key: "code.reply.noTexts", kind: "spec", text: "I can’t send texts yet, so let’s make your account later." },
    { key: "setup.reply.worked", kind: "spec", text: "That worked." },
    { key: "email.reply.connected", kind: "spec", text: "Your email and calendar are connected." },
    { key: "plan.say", text: "You’re signed in. There’s a card in your Grace box with a code on it. Can you read it to me?" },
    { key: "plan.again", text: "Read it one letter or number at a time, then say done." },
    { key: "plan.show", text: "Read me the code on the card" },
    { key: "plan.reply.noCard", text: "That’s all right. We can add the code later." },
    { key: "plan.skip.after", text: "We can add the code later." },
    { key: "account.skip.after", text: "We can make your account later." },
  ],
  afterWifiSkip: [
    { key: "email.intro", text: "Let’s bring your calendar and email in." },
    { key: "email.say", text: "Do you use Google or Apple?" },
    { key: "email.show", text: "Do you use Google or Apple?" },
    { key: "email.reply.somethingElse", text: "That’s all right. Someone can help you add that later." },
    { key: "email.reply.notNow", text: "That’s fine. You can add it any time in Settings." },
    { key: "email.skip.after", text: "You can add your email and calendar any time in Settings." },
    ...(["Google", "Apple"] as const).flatMap((provider): Line[] => [
      { key: `emailPhone.say.${provider}`, kind: "composed", text: `I’ve opened the ${provider} sign-in. I’ll show you where to tap. First, type your email address in the box.` },
      { key: `signForgot.say.${provider}`, kind: "composed", text: `That’s all right. ${provider} can help you make a new one. Tap Forgot password.` },
      { key: `signCode.say.${provider}`, kind: "composed", text: `${provider} sent a text to your phone. Type the six numbers from it, then tap Next.` },
    ]),
    { key: "google.say", kind: "spec", text: "I’ll open Google’s sign-in now. Follow the steps on the screen, and tell me if you get stuck, or if you’d like to do it later." },
    { key: "google.show", kind: "spec", text: "Sign in to Google" },
    { key: "google.reply.failed", kind: "spec", text: "Something went wrong with Google’s sign-in, and nothing was connected. Would you like to try again, or do this later?" },
    { key: "google.reply.offline", kind: "spec", text: "Google needs the internet, and the tablet isn’t online right now. We can do this later." },
    { key: "apple.reply", kind: "spec", text: "Apple sign-in isn’t here yet. Someone can add your Apple email in Settings later." },
    { key: "emailPhone.show", text: "Type your email, then tap Next" },
    { key: "emailPhone.back", text: "Type your email, then tap Next." },
    { key: "emailPhone.help", text: "Tap the box, type your email address, then tap Next." },
    { key: "emailPhone.again", text: "Take your time. Type your email, then tap Next." },
    { key: "emailPhone.reply.noEmail", text: "That’s all right. Someone can help you find it later." },
    { key: "sign.reply.later", text: "All right. You can add your email and calendar any time in Settings." },
    { key: "signPassword.say", text: "Now your password. Type it in the box, then tap Next." },
    { key: "signPassword.show", text: "Type your password, then tap Next" },
    { key: "signPassword.help", text: "Tap the box and type your password. When it’s in, tap Next." },
    { key: "signPassword.again", text: "Take your time. Type your password, then tap Next." },
    { key: "signWrong.say", text: "That password didn’t work. Try typing it again, or tell me if you’ve forgotten it." },
    { key: "signWrong.show", text: "That password didn’t work" },
    { key: "signForgot.show", text: "Tap “Forgot password?”" },
    { key: "signCode.show", text: "Type the code from the text, then tap Next" },
    { key: "signCode.reply.noText", text: "It can take a minute. If nothing comes, tap Resend." },
    { key: "signNew.say", text: "Now make a new password. Type it in the box, then tap Save." },
    { key: "signNew.show", text: "Type a new password, then tap Save" },
    { key: "signedIn.say", text: "Your email and calendar are here." },
    { key: "signNew.reply.saved", kind: "split", text: "Your new password is saved." },
    { key: "sign.reply.closed", text: "All right. You can sign in later." },
    { key: "name.intro", text: "Now, a little about you." },
    { key: "name.say", text: setupPrompts.NameStep },
    { key: "name.again", text: "What’s your name?" },
    { key: "name.reply.offline", text: "Nice to meet you." },
    { key: "together.intro", text: "Next, how to ask me for help, any time." },
    { key: "together.say", text: "Just say, Hey Grace. Try it now." },
    { key: "together.show", text: "Say “Hey Grace”" },
    { key: "together.say.quiet", text: "Whenever you want to talk to me, just say Hey Grace." },
    { key: "together.show.quiet", text: "Say “Hey Grace” whenever you want to talk to me" },
    { key: "together.again", text: "Say, Hey Grace." },
    { key: "together.reply.heard", text: "I heard you! Say Hey Grace any time, from anywhere." },
    { key: "firstTry.intro", text: "Let’s practice a task together." },
    { key: "firstTry.say", text: "Ask me, what’s on my calendar today?" },
    { key: "firstTry.show", text: "Ask me “What’s on my calendar today?”" },
    { key: "firstTry.again", text: "Try saying, what’s on my calendar today?" },
    { key: "firstAnswer.say", text: "Nothing is planned today. Shall we add something?" },
    { key: "firstAnswer.show", text: "Nothing planned today" },
    { key: "firstAnswer.back", text: "Shall we add something to your calendar?" },
    { key: "firstAdd.say", text: "What should I add? You could say, doctor on Tuesday at ten." },
    { key: "firstAdd.show", text: "What should I add?" },
    { key: "firstAddCheck.say", text: "Shall I add that?" },
    { key: "firstAddCheck.say.offline", text: "Here’s what I have. Is that right?" },
    { key: "firstAddCheck.show", text: "Shall I add this?" },
    { key: "firstAddCheck.reply.yes", text: "Done. It’s on your calendar." },
    { key: "done.say", kind: "composed", text: "This is your Home. Whenever you want me, just say Hey Grace." },
    { key: "done.say.skipped", kind: "composed", text: "This is your Home. Whenever you want me, just say Hey Grace. What we skipped is waiting in Settings." },
    { key: "done.say.woke", kind: "composed", text: "This is your Home." },
    { key: "done.say.woke.skipped", kind: "composed", text: "This is your Home. What we skipped is waiting in Settings." },
    { key: "done.show", text: "Welcome to your Home" },
  ],
};

const lines = (Object.entries(groups) as [Group, Line[]][]).flatMap(([group, list]) => list.map((line) => ({ group, kind: line.kind ?? "literal", key: line.key, text: line.text })));
const sentences = (text: string) => text.match(/[^.!?]+[.!?]*[”"]*/g)?.map((part) => part.trim()).filter(Boolean) ?? [text];
const spoken = (text: string) => text.replace(/[’]/g, "'").replace(/“|”/g, "");
const sha = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const slug = (text: string) => spoken(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "clip";

const missingTool = ["ffmpeg", "ffprobe"].find((tool) => {
  try {
    execFileSync(tool, ["-hide_banner", "-version"], { stdio: "ignore" });
    return false;
  } catch {
    return true;
  }
});
const encoders = missingTool ? "" : execFileSync("ffmpeg", ["-hide_banner", "-encoders"]).toString();
if (missingTool || !encoders.includes("libopus")) {
  process.stderr.write(`${missingTool ? `${missingTool} is not installed` : "ffmpeg has no libopus encoder"}. Install ffmpeg with Opus (macOS: brew install ffmpeg; Debian or Ubuntu: sudo apt install ffmpeg), then run again.\n`);
  process.exit(3);
}

if (options.prototype) {
  const source = readFileSync(options.prototype, "utf8");
  if (sha(source) !== copiedFrom.sha256) process.stdout.write(`The prototype has changed since these lines were copied (sha256 ${sha(source)}, copied from ${copiedFrom.sha256}).\n`);
  const drifted = lines.filter((line) => line.group !== "setup" && (line.kind === "literal" || line.kind === "split") && !source.includes(line.text));
  if (drifted.length) {
    process.stderr.write(`These lines no longer appear word for word in the prototype:\n${drifted.map((line) => `  ${line.key}: ${line.text}`).join("\n")}\n`);
    process.exit(1);
  }
  process.stdout.write("Every line appears word for word in the prototype.\n");
}

const clips = new Map<string, { id: string; text: string; spelled: boolean }>();
const byText = new Map<string, string>();
const lineEntries = Object.fromEntries(
  lines.map((line) => {
    const ids = (line.kind === "spelled" ? [line.text] : sentences(line.text)).map((text) => {
      const known = byText.get(text);
      if (known) return known;
      let id = slug(text);
      while (clips.has(id)) id += "-2";
      clips.set(id, { id, text, spelled: line.kind === "spelled" });
      byText.set(text, id);
      return id;
    });
    return [line.key, { group: line.group, kind: line.kind, text: line.text, sha256: sha(line.text), clips: ids }];
  }),
);

const unrecorded = fallbacks.filter((fallback) => !(fallback.offline in lineEntries));
if (options.retake && !clips.has(options.retake)) throw new Error(`Unknown clip to retake: ${options.retake}`);
if (unrecorded.length) {
  process.stderr.write(`A fallback names a line that is not recorded: ${unrecorded.map((fallback) => fallback.offline).join(", ")}\n`);
  process.exit(1);
}

const manifestPath = path.join(out, "manifest.json");
const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) as { voice: typeof voice; clips: Record<string, Clip> } : undefined;
const existing = isDeepStrictEqual(previous?.voice, voice) ? previous?.clips ?? {} : {};
const cache = path.join(appRoot, ".cache/onboarding-voice", sha(JSON.stringify(voice)));
const fileFor = (id: string) => `clips/${id}.ogg`;
const reusable = (entry: Clip | undefined, text: string, file: string) =>
  entry?.sha256 === sha(text) && entry.text === text && entry.audioSha256 !== undefined && existsSync(file) && sha(readFileSync(file)) === entry.audioSha256;

const paddingOf = (file: string) => {
  const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());
  const report = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "silencedetect=noise=-45dB:duration=0.02", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const starts = [...report.matchAll(/silence_start: ([\d.]+)/g)].map((match) => Number(match[1]));
  const ends = [...report.matchAll(/silence_end: ([\d.]+)/g)].map((match) => Number(match[1]));
  const lead = starts[0] === 0 ? ends[0] ?? 0 : 0;
  const last = starts.at(-1);
  const tail = last !== undefined && last > lead && (ends.length < starts.length || (ends.at(-1) ?? 0) >= seconds - 0.03) ? seconds - last : 0;
  return { leadMs: Math.round(lead * 1000), tailMs: Math.max(0, Math.round(tail * 1000)) };
};

const manifestFor = (recorded: Record<string, Clip>) => {
  const entries = Object.fromEntries(Object.entries(lineEntries).map(([key, line]) => [key, {
    ...line,
    files: line.clips.map((id) => recorded[id].file),
    durationMs: line.clips.reduce((sum, id) => sum + recorded[id].durationMs, 0),
  }]));
  return { version: 1, voice, format: "Ogg Opus, mono, 48 kHz, 32 kbit/s", sentenceGapMs: 650, copiedFrom, fallbacks, notOffline, lines: entries, clips: recorded };
};

if (options.measure) {
  const measured = Object.fromEntries(Object.entries(existing).map(([id, clip]) => [id, { ...clip, ...paddingOf(path.join(out, clip.file)) }]));
  writeFileSync(manifestPath, `${JSON.stringify(manifestFor(measured), null, 2)}\n`);
  process.stdout.write(`Measured the silence at each end of ${Object.keys(measured).length} recordings.\n`);
  process.exit(0);
}

if (options.check) {
  for (const { id, text } of clips.values()) {
    const clip = existing[id];
    const target = path.join(out, fileFor(id));
    if (clip?.id !== id || clip.file !== fileFor(id) || !reusable(clip, text, target) || !(clip.durationMs > 0)) throw new Error(`Missing, changed or stale clip: ${id}`);
    if (!isDeepStrictEqual({ leadMs: clip.leadMs, tailMs: clip.tailMs }, paddingOf(target))) throw new Error(`The silence measured at the ends of ${id} is missing or stale: run node scripts/onboarding-voice.ts --measure`);
    execFileSync("ffmpeg", ["-v", "error", "-xerror", "-i", target, "-f", "null", "-"]);
  }
  if (Object.keys(existing).length !== clips.size || !isDeepStrictEqual(previous, manifestFor(existing)) || readdirSync(path.join(out, "clips")).length !== clips.size) throw new Error("The offline voice manifest or assets are out of date.");
  process.stdout.write(`Verified ${clips.size} recordings for ${lines.length} lines.\n`);
  process.exit(0);
}

const key = process.env.CARTESIA_API_KEY?.trim();
if (!key) {
  process.stderr.write("CARTESIA_API_KEY is not set in this shell. See apps/app/README.md, “Recording the offline onboarding voice”.\n");
  process.exit(2);
}
const redact = (text: string) => text.split(key).join("[redacted]");
const baseUrl = process.env.CARTESIA_BASE_URL ?? "https://api.cartesia.ai";
mkdirSync(cache, { recursive: true });
const work = mkdtempSync(path.join(cache, "record-"));

const cartesia = async (route: string, init: { method: "POST"; headers?: Record<string, string>; body: string | FormData }) => {
  const response = await fetch(baseUrl + route, { ...init, headers: { ...init.headers, "x-api-key": key, "cartesia-version": voice.cartesiaVersion } });
  if (!response.ok) {
    const refused = response.status === 401 || response.status === 403 ? " Check the CARTESIA_API_KEY set in this shell." : " Run again to carry on: finished clips are kept.";
    throw new Error(`Cartesia ${route} answered ${response.status}: ${redact((await response.text()).trim().slice(0, 200))}${refused}`);
  }
  return response;
};

const synthesize = async (text: string) =>
  Buffer.from(
    await (
      await cartesia("/tts/bytes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model_id: voice.modelId, transcript: spoken(text), voice: { mode: "id", id: voice.voiceId }, language: voice.language, output_format: { container: "wav", encoding: "pcm_s16le", sample_rate: voice.sampleRate } }),
      })
    ).arrayBuffer(),
  );

const transcribe = async (audio: Buffer) => {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audio)], { type: "audio/ogg" }), "clip.ogg");
  form.append("model", voice.sttModel);
  form.append("language", voice.language);
  const body: unknown = await (await cartesia("/stt", { method: "POST", body: form })).json();
  return typeof body === "object" && body !== null && "text" in body && typeof body.text === "string" ? body.text : "";
};

const numberWords = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const words = (text: string) =>
  spoken(text)
    .toLowerCase()
    .replace(/wi[‑-]?fi/g, "wifi")
    .replace(/\d/g, (d) => ` ${numberWords[Number(d)] ?? d} `)
    .replace(/[^a-z' ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");

const record = async (clip: { id: string; text: string; spelled: boolean }): Promise<Clip> => {
  const file = fileFor(clip.id);
  const reuse = !options.force && options.retake !== clip.id;
  const kept = existing[clip.id];
  if (reuse && kept && reusable(kept, clip.text, path.join(out, file))) return { ...kept, ...paddingOf(path.join(out, file)) };
  const target = path.join(cache, `${clip.id}.ogg`);
  const checkpoint = path.join(cache, `${clip.id}.json`);
  if (reuse && existsSync(checkpoint)) {
    const saved = JSON.parse(readFileSync(checkpoint, "utf8")) as Clip;
    if (reusable(saved, clip.text, target)) return saved;
  }
  const wav = path.join(work, `${clip.id}.wav`);
  const ogg = path.join(work, `${clip.id}.ogg`);
  writeFileSync(wav, await synthesize(clip.text));
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", wav, "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", "-application", "voip", ogg]);
  const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", ogg]).toString().trim());
  if (!(seconds > 0)) throw new Error(`Empty audio for ${clip.id}`);
  const audio = readFileSync(ogg);
  const heard = await transcribe(audio);
  const result: Clip = { id: clip.id, file, text: clip.text, sha256: sha(clip.text), audioSha256: sha(audio), durationMs: Math.round(seconds * 1000), ...paddingOf(ogg), heard, match: words(heard) === words(clip.text), check: clip.spelled ? "listen" : "transcript" };
  renameSync(ogg, target);
  const metadata = path.join(work, `${clip.id}.json`);
  writeFileSync(metadata, JSON.stringify(result));
  renameSync(metadata, checkpoint);
  return result;
};

const queue = [...clips.values()];
const done = new Map<string, Clip>();
let failure: string | undefined;
try {
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let clip = queue.shift(); clip && !failure; clip = queue.shift()) {
      try {
        const made = await record(clip);
        done.set(clip.id, made);
        process.stdout.write(`${made.match ? "✓" : "✗"} ${clip.id}\n`);
      } catch (error) {
        failure ??= error instanceof Error ? error.message : String(error);
      }
    }
  }));
  if (failure) throw new Error(redact(failure));
  mkdirSync(path.join(out, "clips"), { recursive: true });
  const ordered = Object.fromEntries([...done].sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0));
  for (const clip of Object.values(ordered)) {
    const target = path.join(out, clip.file);
    if (reusable(clip, clip.text, target)) continue;
    const tempFile = path.join(work, `${clip.id}.ogg`);
    copyFileSync(path.join(cache, `${clip.id}.ogg`), tempFile);
    renameSync(tempFile, target);
  }
  const manifest = path.join(work, "manifest.json");
  writeFileSync(manifest, `${JSON.stringify(manifestFor(ordered), null, 2)}\n`);
  renameSync(manifest, manifestPath);
  for (const id of Object.keys(previous?.clips ?? {})) {
    if (!clips.has(id)) rmSync(path.join(out, fileFor(id)), { force: true });
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

const all = [...done.values()];
const misses = all.filter((clip) => !clip.match);
process.stdout.write(`\n${all.length} clips for ${lines.length} lines, ${(all.reduce((sum, clip) => sum + clip.durationMs, 0) / 1000).toFixed(1)} s in all.\n`);
process.stdout.write(`${misses.length} transcripts differ from the text${misses.length ? ":" : "."}\n`);
for (const clip of misses) process.stdout.write(`  [${clip.check}] ${clip.id}: expected “${clip.text}”, heard “${clip.heard}”\n`);
