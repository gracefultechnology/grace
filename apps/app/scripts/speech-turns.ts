// spec/app/spokenEntry.md, "A measurement counts what happened and never says what she said"
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { Effect } from "effect";
import { mostArriveInTime, nothingMeasured, withMeasure, type EntryKind } from "../gen/app__spokenEntry.ts";
import { spokenWords } from "../src/spelling.ts";
import phrases from "../test/fixtures/spokenEntry.json" with { type: "json" };
import { boxSaid, delayAt, formsIn, loudChunks, measured, missedEveryPause, type Recording, type StreamEvent, type TimedWord } from "./speechMeasure.ts";

interface VendorMessage { type: string; transcript?: string; text?: string; is_final?: boolean; title?: string; status_code?: number }

const sampleRate = 16_000;
const chunkMs = 80;
const bytesPerMs = sampleRate * 2 / 1000;
const loudEnough = 500;
const sttVersion = "2026-08-14";
const voice = { mode: "id", id: "273f9ef7-9fc2-4def-88bb-ab108c6249ca" };
const symbolTerms = ["capital", "uppercase", "lowercase", "underscore", "hyphen", "ampersand", "asterisk", "backslash", "exclamation point", "dollar sign", "pound sign", "caret", "tilde", "parenthesis"];
const live = { turn_start_threshold: "0.5", turn_eager_end_threshold: "0.3", turn_end_threshold: "0.1", turn_end_timeout_ms: "8000" };
const patient = { ...live, turn_end_threshold: "0.05", turn_end_timeout_ms: "11200" };
const setups: Readonly<Record<string, { turns: Record<string, string>; terms: string[]; quietMs: number }>> = {
  live: { turns: live, terms: [], quietMs: 0 },
  patient: { turns: patient, terms: [], quietMs: 0 },
  terms: { turns: patient, terms: symbolTerms, quietMs: 0 },
  "quiet-160": { turns: {}, terms: [], quietMs: 160 },
  "quiet-240": { turns: {}, terms: [], quietMs: 240 },
  "quiet-480": { turns: {}, terms: [], quietMs: 480 },
};

const kinds: Readonly<Record<string, EntryKind>> = { PasswordEntry: "PasswordEntry", NumberCode: "NumberCode", PhoneNumber: "PhoneNumber", MembershipCode: "MembershipCode" };

const stop = (message: string): never => {
  process.stderr.write(`${message}\n`);
  process.exit(2);
};
const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { make: { type: "boolean", default: false }, setup: { type: "string", multiple: true }, events: { type: "string" }, out: { type: "string" } },
});
const repository = path.resolve(import.meta.dirname, "../../..");
const outside = (folder: string) => {
  const full = path.resolve(folder);
  return path.relative(repository, full).startsWith("..") ? full : stop("Keep recordings outside the repository, and name that folder.");
};
const folder = outside(positionals[0] ?? stop("Name the folder of recordings. See apps/app/README.md, “Measuring spelled speech”."));
const chosen = options.setup ?? Object.keys(setups);
const unknown = chosen.find((name) => !Object.hasOwn(setups, name));
if (unknown !== undefined) stop(`There is no setup called ${unknown}. Choose from ${Object.keys(setups).join(", ")}.`);
const key = process.env.CARTESIA_API_KEY?.trim() ?? "";
if (key === "") stop("CARTESIA_API_KEY is not set in this shell. See apps/app/README.md, “Measuring spelled speech”.");
const baseUrl = process.env.CARTESIA_BASE_URL ?? "https://api.cartesia.ai";
const wait = (ms: number) => Effect.runPromise(Effect.sleep(Math.max(0, ms)));

const cartesia = async (route: string, version: string, body: unknown) => {
  const response = await fetch(baseUrl + route, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "cartesia-version": version, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Cartesia ${route} answered ${response.status}.`);
  return response;
};

const isLoud = (pcm: Buffer) => {
  for (let at = 0; at + 1 < pcm.length; at += 2) if (Math.abs(pcm.readInt16LE(at)) >= loudEnough) return true;
  return false;
};
const trimmed = (pcm: Buffer) => {
  const step = 10 * bytesPerMs;
  let from = 0;
  let to = pcm.length - pcm.length % 2;
  while (from + step < to && !isLoud(pcm.subarray(from, from + step))) from += step;
  while (to - step > from && !isLoud(pcm.subarray(to - step, to))) to -= step;
  return pcm.subarray(from, to);
};
const silence = (ms: number) => Buffer.alloc(ms * bytesPerMs);

const wav = (pcm: Buffer) => {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
};
const pcmOf = (file: string) => {
  const bytes = readFileSync(file);
  const format = bytes.indexOf("fmt ");
  const data = bytes.indexOf("data");
  if (format < 0 || data < 0 || bytes.readUInt16LE(format + 8) !== 1 || bytes.readUInt16LE(format + 10) !== 1 || bytes.readUInt32LE(format + 12) !== sampleRate || bytes.readUInt16LE(format + 22) !== 16)
    throw new Error(`${path.basename(file)} is not 16 kHz mono 16-bit PCM. Convert it with ffmpeg -ar 16000 -ac 1 -c:a pcm_s16le.`);
  return bytes.subarray(data + 8, data + 8 + bytes.readUInt32LE(data + 4));
};

const spokenClips = new Map<string, Buffer>();
const clipOf = async (said: string) => {
  const known = spokenClips.get(said);
  if (known) return known;
  const response = await cartesia("/tts/bytes", "2025-04-16", {
    model_id: "sonic-3.6", transcript: /^[a-z]$/.test(said) ? `${said.toUpperCase()}.` : said, voice, language: "en",
    output_format: { container: "raw", encoding: "pcm_s16le", sample_rate: sampleRate },
  });
  const clip = trimmed(Buffer.from(await response.arrayBuffer()));
  spokenClips.set(said, clip);
  return clip;
};
const make = async () => {
  mkdirSync(folder, { recursive: true });
  const pauses = [1000, 2000, 4000, 8000];
  for (const [i, phrase] of phrases.entries()) {
    const said = spokenWords(phrase.heard).map((word) => word.said).filter((word) => /^[a-z\d]/.test(word));
    for (const pauseMs of said.length > 1 ? [0, pauses[i % pauses.length]] : [0]) {
      const pieces: Buffer[] = [silence(400)];
      const words: TimedWord[] = [];
      for (const [at, word] of said.entries()) {
        if (at > 0) pieces.push(silence(pauseMs > 0 && at === Math.floor(said.length / 2) ? pauseMs : 250));
        const startMs = Buffer.concat(pieces).length / bytesPerMs;
        const clip = await clipOf(word);
        pieces.push(clip);
        words.push({ said: word, startMs, endMs: startMs + clip.length / bytesPerMs });
      }
      const name = path.join(folder, `${phrase.id}-pause-${pauseMs}`);
      writeFileSync(`${name}.wav`, wav(Buffer.concat(pieces)));
      const recording: Recording = { kind: kinds[phrase.kind], length: phrase.length, start: phrase.start, box: phrase.box, synthetic: true, words };
      writeFileSync(`${name}.json`, JSON.stringify(pauseMs > 0 ? { ...recording, box: boxSaid(recording) } : recording));
    }
  }
};

const eventOf = (message: VendorMessage, atMs: number, sofar: string): StreamEvent | undefined => {
  if (message.type === "turn.update" || message.type === "turn.eager_end") return { type: "update", atMs, transcript: message.transcript ?? "" };
  if (message.type === "turn.end") return { type: "end", atMs, transcript: message.transcript ?? "" };
  if (message.type === "transcript" && message.is_final === true) return { type: "update", atMs, transcript: sofar + (message.text ?? "") };
  return undefined;
};
const listen = async (pcm: Buffer, name: string): Promise<{ events: StreamEvent[]; askedAtMs: number[] }> => {
  const setup = setups[name];
  const { token } = await (await cartesia("/access-token", sttVersion, { grants: { stt: true }, expires_in: 300 })).json() as { token: string };
  const query = new URLSearchParams({ model: "ink-2", encoding: "pcm_s16le", sample_rate: String(sampleRate), cartesia_version: sttVersion, ...setup.turns, access_token: token });
  for (const term of setup.terms) query.append("keyterm", term);
  const socket = new WebSocket(`${baseUrl.replace(/^http/, "ws")}${setup.quietMs > 0 ? "/stt/websocket" : "/stt/turns/websocket"}?${query.toString()}`);
  const events: StreamEvent[] = [];
  let began = performance.now();
  let refused = "";
  const closed = new Promise<void>((resolve) => { socket.addEventListener("close", () => { resolve(); }); });
  const ready = new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => { resolve(); });
    socket.addEventListener("error", () => { reject(new Error("Cartesia closed the speech connection.")); });
  });
  socket.addEventListener("message", (message) => {
    const said = JSON.parse(String(message.data)) as VendorMessage;
    if (said.type === "error") refused = `${said.status_code ?? ""} ${said.title ?? ""}`.trim();
    const event = eventOf(said, performance.now() - began, events.at(-1)?.transcript ?? "");
    if (event) events.push(event);
  });
  await ready;
  began = performance.now();
  const sound = Buffer.concat([pcm, silence(2000)]);
  const loud = loudChunks(pcm, chunkMs * bytesPerMs);
  const askedAtMs: number[] = [];
  let quietMs = 0;
  let asked = true;
  for (let at = 0; at < sound.length && socket.readyState === WebSocket.OPEN; at += chunkMs * bytesPerMs) {
    const chunk = sound.subarray(at, at + chunkMs * bytesPerMs);
    await wait(at / bytesPerMs + chunk.length / bytesPerMs - (performance.now() - began));
    socket.send(new Uint8Array(chunk));
    quietMs = loud.at(at / (chunkMs * bytesPerMs)) === true ? 0 : quietMs + chunkMs;
    if (quietMs === 0) asked = false;
    if (setup.quietMs > 0 && !asked && quietMs >= setup.quietMs) {
      asked = true;
      askedAtMs.push((at + chunk.length) / bytesPerMs);
      socket.send("finalize");
    }
  }
  if (socket.readyState === WebSocket.OPEN) socket.send(setup.quietMs > 0 ? "close" : JSON.stringify({ type: "close" }));
  await closed;
  if (refused !== "") throw new Error(`Cartesia refused the ${name} setup: ${refused}.`);
  return { events, askedAtMs };
};

const within = (delays: readonly number[], share: number) => {
  const ms = delayAt(delays, share);
  return ms === undefined ? "not seen" : `${ms} ms`;
};
const percent = (part: number, whole: number) => (whole === 0 ? "none" : `${Math.round(100 * part / whole)}%`);
const run = async () => {
  const names = readdirSync(folder).filter((file) => file.endsWith(".wav")).map((file) => file.slice(0, -4)).filter((name) => existsSync(path.join(folder, `${name}.json`))).sort();
  if (names.length === 0) stop("That folder has no recordings with their word times beside them.");
  const report = [];
  for (const setup of chosen) {
    let total = nothingMeasured;
    const forms = { joined: 0, hyphenated: 0, separate: 0 };
    const each = [];
    let asks = 0;
    for (const name of names) {
      const recording = JSON.parse(readFileSync(path.join(folder, `${name}.json`), "utf8")) as Recording;
      const { events, askedAtMs } = await listen(pcmOf(path.join(folder, `${name}.wav`)), setup);
      if (setups[setup].quietMs > 0 && missedEveryPause(recording, askedAtMs, setups[setup].quietMs + 2 * chunkMs))
        stop(`${setup} heard no pause in ${name}, though its words have one. The room may be too loud. Nothing was measured for this setup.`);
      asks += askedAtMs.length;
      const measure = measured(recording, events);
      const seen = formsIn(events);
      total = withMeasure(total, measure);
      forms.joined += seen.joined;
      forms.hyphenated += seen.hyphenated;
      forms.separate += seen.separate;
      each.push({ recording: name, askedForText: askedAtMs.length, ...measure });
      if (options.events !== undefined && recording.synthetic) {
        mkdirSync(path.join(options.events, setup), { recursive: true });
        writeFileSync(path.join(options.events, setup, `${name}.json`), `${JSON.stringify(events, undefined, 2)}\n`);
      }
    }
    const verdict = mostArriveInTime(total) ? "Most characters appear before the next word is spoken." : "Most characters do NOT appear before the next word is spoken.";
    process.stdout.write([
      `${setup}: ${names.length} recordings`,
      `  ${verdict} In time: ${percent(total.inTime, total.timed)} of ${total.timed}.`,
      `  Delay after the word ends: half within ${within(total.delays, 0.5)}, nine in ten within ${within(total.delays, 0.9)}.`,
      `  Wrong characters: ${total.wrong} of ${total.characters}. Turns ended early: ${total.endedEarly}.`,
      ...(setups[setup].quietMs > 0 ? [`  Asked for text ${asks} times.`] : []),
      `  Letters written joined ${forms.joined}, with hyphens ${forms.hyphenated}, apart ${forms.separate}.`,
      "",
    ].join("\n"));
    report.push({ setup, mostArriveInTime: mostArriveInTime(total), askedForText: asks, total, forms, recordings: each });
  }
  if (options.out !== undefined) writeFileSync(options.out, `${JSON.stringify(report, undefined, 2)}\n`);
};

await (options.make ? make() : run());
