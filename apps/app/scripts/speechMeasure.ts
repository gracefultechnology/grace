// spec/app/spokenEntry.md, "A measurement counts what happened and never says what she said"
import { boxCharacters, entryHolding, hearWords, nothingMeasured, rested, turnFrom, type EntryKind, type EntryMeasure, type SpokenEntry } from "../gen/app__spokenEntry.ts";
import { endTurn, hearTurn, quietTurn, spokenWords, typedCharacters, writtenCharacters } from "../src/spelling.ts";

export interface TimedWord { said: string; startMs: number; endMs: number }
export interface Recording { kind: EntryKind; length: number; start: string; box: string; synthetic: boolean; words: TimedWord[] }
export interface StreamEvent { type: "update" | "end"; atMs: number; transcript: string }
interface WrittenForms { joined: number; hyphenated: number; separate: number }

const quietAfterMs = 1500;
const steadiestShare = 0.2;
const overTheRoom = 3;
const faintest = 100;

const shows = (entry: SpokenEntry) => writtenCharacters(boxCharacters(entry, false));

const opened = (recording: Recording) => entryHolding(recording.kind, recording.length, typedCharacters(recording.start));

const heardByWord = (recording: Recording): SpokenEntry[] =>
  recording.words.reduce<SpokenEntry[]>((entries, word, i, all) => {
    const before = entries.at(-1) ?? opened(recording);
    const quiet = i > 0 && word.startMs - all[i - 1].endMs > quietAfterMs;
    return [...entries, hearWords(quiet ? rested(before) : before, spokenWords(word.said))];
  }, []);
export const boxSaid = (recording: Recording): string => writtenCharacters(boxCharacters(rested(heardByWord(recording).at(-1) ?? opened(recording)), true));

const strengthOf = (pcm: Buffer) => {
  let sum = 0;
  for (let at = 0; at + 1 < pcm.length; at += 2) sum += pcm.readInt16LE(at) ** 2;
  return Math.sqrt(sum / Math.max(1, Math.floor(pcm.length / 2)));
};
export function loudChunks(pcm: Buffer, chunkBytes: number): boolean[] {
  const strengths = Array.from({ length: Math.ceil(pcm.length / chunkBytes) }, (_, i) => strengthOf(pcm.subarray(i * chunkBytes, (i + 1) * chunkBytes)));
  const room = strengths.toSorted((a, b) => a - b).at(Math.floor(strengths.length * steadiestShare)) ?? 0;
  return strengths.map((strength) => strength > Math.max(faintest, room * overTheRoom));
}

export const missedEveryPause = (recording: Recording, askedAtMs: readonly number[], longerThanMs: number): boolean => {
  const pauses = recording.words.slice(1).map((word, i) => ({ from: recording.words[i].endMs, to: word.startMs })).filter(({ from, to }) => to - from > longerThanMs);
  return pauses.length > 0 && !pauses.some(({ from, to }) => askedAtMs.some((at) => at > from && at <= to));
};

function wrongCharacters(got: string, wanted: string): number {
  const across = [...wanted];
  return [...got].reduce(
    (above, c, row) => across.reduce((line, w, i) => [...line, Math.min(line[i] + 1, above[i + 1] + 1, above[i] + (c === w ? 0 : 1))], [row + 1]),
    [0, ...across.map((_, i) => i + 1)],
  )[across.length];
}

export function measured(recording: Recording, events: readonly StreamEvent[]): EntryMeasure {
  const entries = heardByWord(recording);
  const spoken = entries.map(shows);
  const box = shows(rested(entries.at(-1) ?? opened(recording)));
  const heard: { atMs: number; box: string }[] = [];
  let turn = turnFrom(opened(recording));
  let latest = turn.start;
  let changed = { atMs: 0, transcript: "" };
  for (const event of events) {
    if (event.atMs - changed.atMs > quietAfterMs) turn = quietTurn(turn, changed.transcript);
    latest = hearTurn(turn, event.transcript);
    heard.push({ atMs: event.atMs, box: shows(latest) });
    if (event.type === "end") {
      turn = endTurn(turn, event.transcript);
      changed = { atMs: event.atMs, transcript: "" };
    } else if (event.transcript !== changed.transcript) changed = event;
  }
  const timed = [...box].flatMap((_, i) => {
    if (i < recording.start.length) return [];
    const wanted = box.slice(0, i + 1);
    const word = spoken.findIndex((shown, at) => spoken.slice(at).every((later) => later.startsWith(wanted)) && shown.startsWith(wanted));
    const seen = heard.find((moment) => moment.box.startsWith(wanted));
    if (word < 0) return [];
    return [{ delay: seen && Math.round(seen.atMs - recording.words[word].endMs), following: recording.words.at(word + 1), atMs: seen?.atMs }];
  });
  const followed = timed.filter(({ following }) => following !== undefined);
  const lastWordEnds = recording.words.at(-1)?.endMs ?? 0;
  return {
    ...nothingMeasured,
    characters: recording.box.length,
    wrong: wrongCharacters(writtenCharacters(boxCharacters(rested(latest), true)), recording.box),
    delays: timed.flatMap(({ delay }) => (delay === undefined ? [] : [delay])),
    timed: followed.length,
    inTime: followed.filter(({ atMs, following }) => atMs !== undefined && following !== undefined && atMs <= following.startMs).length,
    endedEarly: events.filter((event) => event.type === "end" && event.atMs < lastWordEnds).length,
  };
}

const count = (text: string, form: RegExp) => text.match(form)?.length ?? 0;

export const formsIn = (events: readonly StreamEvent[]): WrittenForms => {
  const text = events.filter(({ type }, i) => type === "end" || i === events.length - 1).map(({ transcript }) => transcript).join(" ");
  return {
    joined: count(text, /\b[A-Z]{3,}\b/g),
    hyphenated: count(text, /\b[a-z](?:-[a-z]\b){2,}/gi),
    separate: count(text, /\b[a-z](?:[\s,.]+[a-z]\b){2,}/gi),
  };
};

export const delayAt = (delays: readonly number[], share: number): number | undefined =>
  delays.toSorted((a, b) => a - b).at(Math.max(0, Math.ceil(delays.length * share) - 1));
