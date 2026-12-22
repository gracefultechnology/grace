// spec/app/spokenEntry.md, "A measurement counts what happened and never says what she said"
import { boxCharacters, entryHolding, hearWords, nothingMeasured, rested, type EntryKind, type EntryMeasure, type SpokenEntry } from "../gen/app__spokenEntry.ts";
import { hearTranscript, spokenWords, typedCharacters, writtenCharacters } from "../src/spelling.ts";

export interface TimedWord { said: string; startMs: number; endMs: number }
export interface Recording { kind: EntryKind; length: number; start: string; box: string; synthetic: boolean; words: TimedWord[] }
export interface StreamEvent { type: "update" | "end"; atMs: number; transcript: string }
interface WrittenForms { joined: number; hyphenated: number; separate: number }

const shows = (entry: SpokenEntry) => writtenCharacters(boxCharacters(entry, false));

const opened = (recording: Recording) => entryHolding(recording.kind, recording.length, typedCharacters(recording.start));

function wrongCharacters(got: string, wanted: string): number {
  const across = [...wanted];
  return [...got].reduce(
    (above, c, row) => across.reduce((line, w, i) => [...line, Math.min(line[i] + 1, above[i + 1] + 1, above[i] + (c === w ? 0 : 1))], [row + 1]),
    [0, ...across.map((_, i) => i + 1)],
  )[across.length];
}

export function measured(recording: Recording, events: readonly StreamEvent[]): EntryMeasure {
  const spoken = recording.words.map((_, i, all) => shows(hearWords(opened(recording), all.slice(0, i + 1).flatMap(({ said }) => spokenWords(said)))));
  const box = shows(rested(hearWords(opened(recording), recording.words.flatMap(({ said }) => spokenWords(said)))));
  const heard: { atMs: number; box: string }[] = [];
  let turn = opened(recording);
  let latest = turn;
  for (const event of events) {
    latest = hearTranscript(turn, event.transcript);
    heard.push({ atMs: event.atMs, box: shows(latest) });
    if (event.type === "end") turn = latest;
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
