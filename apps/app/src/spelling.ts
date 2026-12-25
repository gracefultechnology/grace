// spec/app/spokenEntry.md, "Story: Say a password or code one character at a time"
import {
  afterQuiet, afterTurn, backslashCharacter, hearWords, heardIn, quotationCharacter, symbolCharacters, unknownCharacter, type HeardTurn, type SpokenEntry, type SpokenWord,
} from "../gen/app__spokenEntry.ts";

const named: Readonly<Record<string, string>> = { '"': quotationCharacter, "\\": backslashCharacter };
const written: Readonly<Record<string, string>> = { [quotationCharacter]: '"', [backslashCharacter]: "\\" };

const wordOf = (said: string): SpokenWord => ({ said, starts: /^[a-z]/.exec(said)?.[0] ?? "" });

function piecesOf(token: string, i: number, all: readonly string[]): string[] {
  if (i === 0 && (/^(?:OK|O\.K\.)[,.!?]$/.test(token) || (all.length === 1 && /^(?:OK|O\.K\.)$/.test(token)))) return ["okay"];
  if (/^(?:[a-z]\.){2,}$/i.test(token)) return token.toLowerCase().split(".").filter(Boolean);
  const bare = token.length > 1 ? token.replace(/^["']+|["',.;:?]+$/g, "") : token;
  const parted = bare
    .replace(/(\d)[,:](?=\d)/g, "$1")
    .replace(/^([a-z])-(?=[a-z]{2,}$)/i, "$1")
    .replace(/(?<=[a-z\d])-(?=[a-z\d])/gi, " ");
  return (parted.match(/[a-z\u00c0-\u024f]+(?:'[a-z]+)*|\d|[^\sa-z\d]/giu) ?? []).flatMap((piece) => {
    if (/^[A-Z]{2,}$/.test(piece)) return [...piece.toLowerCase()];
    if (/^[a-z\d\u00c0-\u024f]/i.test(piece)) return [piece.toLowerCase()];
    const symbol = named[piece] ?? piece;
    return [symbolCharacters.includes(symbol) ? symbol : unknownCharacter];
  });
}

export function spokenWords(transcript: string): SpokenWord[] {
  const plain = transcript.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2014\u2212]/g, "-").replace(/\u2026/g, "...");
  return plain.split(/\s+/).filter(Boolean).flatMap(piecesOf).map(wordOf);
}

// spec/app/spokenEntry.md, "Where a pause falls never changes the result"
export const hearTranscript = (entry: SpokenEntry, transcript: string): SpokenEntry => hearWords(entry, spokenWords(transcript));
export const hearTurn = (turn: HeardTurn, transcript: string): SpokenEntry => heardIn(turn, spokenWords(transcript));
export const quietTurn = (turn: HeardTurn, transcript: string): HeardTurn => afterQuiet(turn, spokenWords(transcript));
export const endTurn = (turn: HeardTurn, transcript: string): HeardTurn => afterTurn(turn, spokenWords(transcript));

export const typedCharacters = (text: string): string[] => [...text].map((c) => named[c] ?? c);

export const writtenCharacters = (characters: readonly string[]): string => characters.map((c) => written[c] ?? c).join("");
