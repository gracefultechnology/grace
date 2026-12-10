import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

type Group = "beforeWifi" | "wifi" | "anyTime" | "account" | "afterWifiSkip" | "characters";
type Kind = "literal" | "split" | "composed" | "spelled";
type Line = { key: string; text: string; kind?: Kind };
type Clip = { id: string; file: string; text: string; sha256: string; durationMs: number; heard: string; match: boolean; check: "transcript" | "listen" };

const appRoot = path.resolve(import.meta.dirname, "..");
const out = path.join(appRoot, "public/onboarding-voice");
const copiedFrom = { file: "packages/ui/src/flows/VoiceOnboarding.tsx", branch: "grace/onboarding-design, local only", sha256: "f0e333fa9b4fbc2c5530e15468e577537a24f0f8a965a0453d0d1ea31312d0ff" };
const options = parseArgs({ options: { force: { type: "boolean", default: false }, prototype: { type: "string" } } }).values;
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
  const variants = (["louder", "softer", undefined] as const).flatMap((sound) =>
    (["bigger", "smaller", undefined] as const).flatMap((writing): Line[] => {
      const did = sound && writing ? `made me ${sound} and the writing ${writing}` : sound ? `made me ${sound}` : writing ? `made the writing ${writing}` : undefined;
      return did ? [{ key: `lesson.${sound ?? "same"}-${writing ?? "same"}`, kind: "composed", text: `You just ${did}. You can do that any time. If anything is too quiet, too small or too fast, just tell me, and I’ll change it.` }] : [];
    }),
  );
  return [
    { key: "lesson.soundOff", text: "Whenever you’d like to hear me, just say “talk to me”. And if anything is too small or too fast, just tell me." },
    ...variants,
    { key: "lesson.unchanged", text: "If anything is ever too quiet, too small or too fast, just tell me, and I’ll change it." },
  ];
};

const symbolNames: Record<string, string> = { " ": "space", ".": "dot", ",": "comma", "!": "exclamation mark", "?": "question mark", "@": "at", "-": "dash", "_": "underscore", "#": "hash", "*": "star", "&": "and", $: "dollar", "%": "percent", "/": "slash", "+": "plus", "=": "equals", "'": "apostrophe" };

const fallbacks: { key: string; prototype: string; offline: string }[] = [
  { key: "wifi.again", prototype: "Is it Smith family? Sunrise Community Center? Or Riverside Library?", offline: "wifi.again.offline" },
  { key: "password.back", prototype: "What’s the password for {network}?", offline: "password.offline" },
  { key: "password.show", prototype: "The password for {network}", offline: "password.offline" },
  { key: "wifiWrong.say", prototype: "That password didn’t work for {network}. It’s often on a sticker on your internet box. Shall we try again?", offline: "wifiWrong.say.offline" },
  { key: "wifiFar.say", prototype: "I couldn’t reach {network}. It may be too far from the tablet. Shall we try another network?", offline: "wifiFar.say.offline" },
  { key: "wifiFar.show", prototype: "I couldn’t reach {network}", offline: "wifiFar.show.offline" },
  { key: "wifiFar.reply.stillFar", prototype: "I still can’t reach {network}. Moving the tablet closer to your internet box can help.", offline: "wifiFar.reply.stillFar.offline" },
  { key: "passwordCheck.aloud", prototype: "I have {each character, with capital before a capital}.", offline: "passwordCheck.aloud.lead" },
  { key: "nameCheck.aloud", prototype: "{her name}. Did I get that right?", offline: "nameCheck.say.offline" },
  { key: "nameCheck.reply.yes", prototype: "Nice to meet you, {first name}.", offline: "nameCheck.reply.yes.offline" },
  { key: "firstAddCheck.aloud", prototype: "{what she asked to add}. Shall I add that?", offline: "firstAddCheck.say.offline" },
  { key: "done.say.withName", prototype: "This is your Home, {first name}. Whenever you want me, just say Hey Grace.", offline: "done.say" },
  { key: "done.say.withName.skipped", prototype: "This is your Home, {first name}. Whenever you want me, just say Hey Grace. What we skipped is waiting in Settings.", offline: "done.say.skipped" },
];

const notOffline = [{ key: "signedIn.withName", prototype: "Your email and calendar are here. Nice to meet you, {first name}.", why: "comes only after a sign-in, which needs the internet" }];


const groups: Record<Group, Line[]> = {
  beforeWifi: [
    { key: "meet.intro", text: "Hello. I’m Grace. I’m going to help you set up your tablet." },
    { key: "meet.say", text: "First, can you hear me all right?" },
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
    { key: "soundOff.say", text: "My sound is off. Let’s turn it on, so we can find a volume that’s comfortable for you." },
    { key: "soundOff.show", text: "Let’s turn my sound on" },
    { key: "soundOff.again", text: "Shall I turn my sound on?" },
    { key: "soundOff.reply.keepOff", text: "All right. I’ll show my words on the screen." },
    { key: "reading.say", text: "Is the writing easy to read?" },
    { key: "readingAgain.say.atLargest", text: "Is this easier to read?" },
    { key: "readingAgain.say.atSmallest", text: "Is this comfortable to read?" },
    { key: "reading.reply.alreadyLargest", text: "This is already the largest size." },
    { key: "reading.reply.alreadySmallest", text: "This is already the smallest size." },
    { key: "reading.reply.nowLargest", text: "This is the largest size." },
    { key: "reading.reply.nowSmallest", text: "This is the smallest size." },
    { key: "reading.reply.stillHard", text: "That’s all right. I can always read things out loud for you." },
    ...lessons(),
  ],
  wifi: [
    { key: "wifi.intro", text: "Next, let’s get you online." },
    { key: "wifi.say", text: "Which one is your Wi‑Fi?" },
    { key: "wifiHelp.say", text: "That’s all right. Look for a sticker on your internet box. Is one of these names on it?" },
    { key: "wifiHelp.show", text: "Is it one of these?" },
    { key: "password.say", text: "What’s the password? It’s on the sticker too. Read it to me one letter at a time. Say done at the end." },
    { key: "password.help", text: "Say each letter or number, like capital S, m, i, t, h. Say delete to take one off, or done when you’ve finished." },
    { key: "spell.reply.startOver", text: "Let’s start again. Go ahead." },
    { key: "spell.reply.takenOff", text: "Taken off." },
    { key: "spell.reply.noLetters", text: "I haven’t got any letters yet. Go ahead." },
    { key: "passwordCheck.aloud.lead", kind: "split", text: "I have" },
    { key: "passwordCheck.say", text: "Is that right?" },
    { key: "passwordCheck.show", text: "Is this right?" },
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
    { key: "wifi.skip.after", text: "We’ll get you online later." },
  ],
  anyTime: [
    { key: "any.repeat", text: "Of course." },
    { key: "any.pace.alreadySlowest", text: "This is already my slowest." },
    { key: "any.pace.alreadyQuickest", text: "This is already my quickest." },
    { key: "any.pace.slower", text: "I’ll slow down." },
    { key: "any.pace.quicker", text: "All right, a little quicker." },
    { key: "any.hushed", text: "I’ll stay quiet. Tap Sound off at the top to hear me again." },
    { key: "any.unhushed", text: "I’m back." },
    { key: "any.stuck", text: "That’s all right, take your time. You can also tap an answer on the screen." },
    { key: "any.notCaught.lead", kind: "split", text: "Sorry, I didn’t catch that." },
    { key: "any.nudge1.lead", kind: "split", text: "Take your time." },
    { key: "any.nudge2.lead", kind: "split", text: "You can also tap an answer." },
  ],
  account: [
    { key: "connected.say", text: "Now, your Grace account. What’s your mobile number?" },
    { key: "connected.show", text: "What’s your mobile phone number?" },
    { key: "connected.again", text: "What’s your mobile number?" },
    { key: "connected.reply.noMobile", text: "That’s all right. Someone can help with that later." },
    { key: "digits.reply.noNumbers", text: "I haven’t got any numbers yet. Go ahead." },
    { key: "phoneCheck.show", text: "Is this your number?" },
    { key: "phoneCheck.reply.no", text: "Let’s try again." },
    { key: "code.say", text: "I’ve sent you a text. What are the six numbers in it?" },
    { key: "code.say.failed", text: "That code didn’t work. Codes run out after a few minutes, so I’ve sent you a new one. What are the six numbers in it?" },
    { key: "code.show", text: "What are the 6 numbers in the text?" },
    { key: "code.show.failed", text: "What are the 6 numbers in the new text?" },
    { key: "code.reply.resent", text: "I’ve sent it again. It can take a minute." },
    ...[1, 2, 3, 4, 5].map((n): Line => ({ key: `code.reply.soFar${n}`, kind: "composed", text: `I have ${n} so far. The code has 6 numbers.` })),
    { key: "account.skip.after", text: "We can make your account later." },
  ],
  afterWifiSkip: [
    { key: "email.intro", text: "Next, your email and calendar." },
    { key: "email.say", text: "Do you use Google or Apple for them? I can bring both in, so I can read your email to you and keep track of your appointments." },
    { key: "email.show", text: "Do you use Google or Apple?" },
    { key: "email.reply.somethingElse", text: "That’s all right. Someone can help you add that later." },
    { key: "email.reply.notNow", text: "That’s fine. You can add it any time in Settings." },
    { key: "email.skip.after", text: "You can add your email and calendar any time in Settings." },
    ...(["Google", "Apple"] as const).flatMap((provider): Line[] => [
      { key: `emailPhone.say.${provider}`, kind: "composed", text: `I’ve opened the ${provider} sign-in. I’ll show you where to tap. First, type your email address in the box.` },
      { key: `signForgot.say.${provider}`, kind: "composed", text: `That’s all right. ${provider} can help you make a new one. Tap Forgot password.` },
      { key: `signCode.say.${provider}`, kind: "composed", text: `${provider} sent a text to your phone. Type the six numbers from it, then tap Next.` },
    ]),
    { key: "emailPhone.show", text: "Type your email, then tap Next" },
    { key: "emailPhone.back", text: "Type your email, then tap Next." },
    { key: "emailPhone.help", text: "Tap the box, type your email address, then tap Next." },
    { key: "emailPhone.again", text: "Take your time. Type your email, then tap Next." },
    { key: "emailPhone.reply.noEmail", text: "That’s all right. Someone can help you find it later." },
    { key: "sign.reply.later", text: "All right. We can do this later, or someone can help you." },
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
    { key: "name.say", text: "What should I call you?" },
    { key: "name.again", text: "What’s your name?" },
    { key: "nameCheck.say", text: "Did I get that right?" },
    { key: "nameCheck.say.offline", text: "Here’s what I have. Is that right?" },
    { key: "nameCheck.reply.yes.offline", text: "Nice to meet you." },
    { key: "nameSpell.say", text: "Sorry. Could you spell it for me? One letter at a time. Say done at the end." },
    { key: "nameSpell.show", text: "Spell your name, one letter at a time" },
    { key: "together.intro", text: "Next, how to ask me for help, any time." },
    { key: "together.say", text: "Just say, Hey Grace. Try it now." },
    { key: "together.show", text: "Say “Hey Grace”" },
    { key: "together.again", text: "Say, Hey Grace." },
    { key: "together.reply.heard", text: "I heard you! Say Hey Grace any time, from anywhere. One more thing. I’ll always ask before I do anything. Nothing happens unless you say yes." },
    { key: "together.skip.after", text: "I’ll always ask before I do anything, and nothing happens unless you say yes." },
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
    { key: "done.show", text: "Welcome to your Home" },
  ],
  characters: [
    { key: "char.capital", text: "capital" },
    ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".split("").map((c) => ({ key: `char.${c}`, text: c })),
    ...Object.values(symbolNames).map((name) => ({ key: `char.${name.replace(/ /g, "-")}`, text: name })),
  ].map((line): Line => ({ ...line, kind: "spelled" })),
};

const lines = (Object.entries(groups) as [Group, Line[]][]).flatMap(([group, list]) => list.map((line) => ({ group, kind: line.kind ?? "literal", key: line.key, text: line.text })));
const sentences = (text: string) => text.match(/[^.!?]+[.!?]*/g)?.map((part) => part.trim()).filter(Boolean) ?? [text];
const spoken = (text: string) => text.replace(/[’]/g, "'").replace(/“|”/g, "");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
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

const key = process.env.CARTESIA_API_KEY?.trim();
if (!key) {
  process.stderr.write("CARTESIA_API_KEY is not set in this shell. See apps/app/README.md, “Recording the offline onboarding voice”.\n");
  process.exit(2);
}
const redact = (text: string) => text.split(key).join("[redacted]");
const baseUrl = process.env.CARTESIA_BASE_URL ?? "https://api.cartesia.ai";

if (options.prototype) {
  const source = readFileSync(options.prototype, "utf8");
  if (sha(source) !== copiedFrom.sha256) process.stdout.write(`The prototype has changed since these lines were copied (sha256 ${sha(source)}, copied from ${copiedFrom.sha256}).\n`);
  const drifted = lines.filter((line) => (line.kind === "literal" || line.kind === "split") && !source.includes(line.text));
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
if (unrecorded.length) {
  process.stderr.write(`A fallback names a line that is not recorded: ${unrecorded.map((fallback) => fallback.offline).join(", ")}\n`);
  process.exit(1);
}

const manifestPath = path.join(out, "manifest.json");
const previous: Record<string, Clip> = existsSync(manifestPath) ? (JSON.parse(readFileSync(manifestPath, "utf8")) as { clips: Record<string, Clip> }).clips : {};
mkdirSync(path.join(out, "clips"), { recursive: true });
const work = mkdtempSync(path.join(tmpdir(), "grace-voice-"));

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
  const file = `clips/${clip.id}.ogg`;
  const target = path.join(out, file);
  const hash = sha(clip.text);
  const kept = previous[clip.id];
  if (!options.force && kept?.sha256 === hash && existsSync(target)) return kept;
  const wav = path.join(work, `${clip.id}.wav`);
  writeFileSync(wav, await synthesize(clip.text));
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", wav, "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", "-application", "voip", target]);
  const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", target]).toString().trim());
  const heard = await transcribe(readFileSync(target));
  return { id: clip.id, file, text: clip.text, sha256: hash, durationMs: Math.round(seconds * 1000), heard, match: words(heard) === words(clip.text), check: clip.spelled ? "listen" : "transcript" };
};

const queue = [...clips.values()];
const done = new Map<string, Clip>();
let failure: string | undefined;
try {
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let clip = queue.shift(); clip; clip = queue.shift()) {
        const made = await record(clip);
        done.set(clip.id, made);
        process.stdout.write(`${made.match ? "✓" : "✗"} ${clip.id}\n`);
      }
    }),
  );
} catch (error) {
  failure = error instanceof Error ? error.message : String(error);
} finally {
  rmSync(work, { recursive: true, force: true });
}

const ordered = Object.fromEntries([...clips.keys()].flatMap((id) => {
  const kept = previous[id];
  const clip = done.get(id) ?? (kept?.sha256 === sha(clips.get(id)?.text ?? "") && existsSync(path.join(out, kept.file)) ? kept : undefined);
  return clip ? [[id, clip] as const] : [];
}));
const linesOut = Object.fromEntries(
  Object.entries(lineEntries).map(([lineKey, entry]) => [lineKey, { ...entry, files: entry.clips.map((id) => ordered[id]?.file), durationMs: entry.clips.reduce((sum, id) => sum + (ordered[id]?.durationMs ?? 0), 0) }]),
);
writeFileSync(
  manifestPath,
  `${JSON.stringify({ version: 1, voice, format: "Ogg Opus, mono, 48 kHz, 32 kbit/s", sentenceGapMs: 650, copiedFrom, fallbacks, notOffline, lines: linesOut, clips: ordered }, null, 2)}\n`,
);

const all = Object.values(ordered);
const misses = all.filter((clip) => !clip.match);
process.stdout.write(`\n${all.length} clips for ${lines.length} lines, ${(all.reduce((sum, clip) => sum + clip.durationMs, 0) / 1000).toFixed(1)} s in all.\n`);
process.stdout.write(`${misses.length} transcripts differ from the text${misses.length ? ":" : "."}\n`);
for (const clip of misses) process.stdout.write(`  [${clip.check}] ${clip.id}: expected “${clip.text}”, heard “${clip.heard}”\n`);
if (failure) {
  process.stderr.write(`\nStopped: ${redact(failure)}\n`);
  process.exit(1);
}
