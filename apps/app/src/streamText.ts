// spec/app/conversation.md, "A streamed reply arrives in order and ends the turn once"; spec/app/conversation.md, "Detected private content is removed before the conversation continues"; spec/platform/nonSamdGuardrails.md, "Forbidden clinical outputs are blocked and clinical queries trigger mandatory escalation"
import { claimsContact, classifyProposedOutput, namesEmergencyNumber } from "@repo/platform";
import { withhold } from "./private.ts";

export type StreamingReply = {
  readonly token: number;
  readonly text: string;
  readonly activity?: string;
  readonly interrupted?: boolean;
  readonly afterMessages?: number;
} | undefined;

function decodeJsonPrefix(source: string, start: number): string {
  let out = "";
  let index = start;
  while (index < source.length) {
    const ch = source[index];
    if (ch === '"') break;
    if (ch !== "\\") {
      out += ch;
      index += 1;
      continue;
    }
    if (index + 1 >= source.length) break;
    const esc = source[index + 1];
    if (esc === '"') { out += '"'; index += 2; continue; }
    if (esc === "\\") { out += "\\"; index += 2; continue; }
    if (esc === "/") { out += "/"; index += 2; continue; }
    if (esc === "b") { out += "\b"; index += 2; continue; }
    if (esc === "f") { out += "\f"; index += 2; continue; }
    if (esc === "n") { out += "\n"; index += 2; continue; }
    if (esc === "r") { out += "\r"; index += 2; continue; }
    if (esc === "t") { out += "\t"; index += 2; continue; }
    if (esc === "u") {
      if (index + 6 > source.length) break;
      const hex = source.slice(index + 2, index + 6);
      if (!/^[0-9a-fA-F]{4}$/.test(hex)) break;
      out += String.fromCharCode(Number.parseInt(hex, 16));
      index += 6;
      continue;
    }
    break;
  }
  return out;
}

function skipJsonString(source: string, start: number): number {
  let index = start;
  while (index < source.length) {
    const ch = source[index];
    if (ch === '"') return index + 1;
    if (ch === "\\") {
      index += 2;
      continue;
    }
    index += 1;
  }
  return source.length;
}

export function extractStreamingReplyText(raw: string): string | undefined {
  const trimmed = raw.trimStart();
  if (trimmed === "") return undefined;
  const unfenced = trimmed.startsWith("```")
    ? trimmed.replace(/^```[a-zA-Z0-9_-]*\s*/, "")
    : trimmed;
  if (unfenced === "") return undefined;
  if (!unfenced.startsWith("{")) {
    if (unfenced.startsWith("[") || unfenced.startsWith("`")) return undefined;
    const plain = unfenced.trim();
    return plain === "" ? undefined : plain;
  }
  let depth = 0;
  let index = 0;
  while (index < unfenced.length) {
    const ch = unfenced[index];
    if (ch === "{") {
      depth += 1;
      index += 1;
      continue;
    }
    if (ch === "}") {
      depth = Math.max(0, depth - 1);
      index += 1;
      continue;
    }
    if (ch === '"') {
      if (depth === 1) {
        const keyEnd = skipJsonString(unfenced, index + 1);
        const key = decodeJsonPrefix(unfenced, index + 1);
        let cursor = keyEnd;
        while (cursor < unfenced.length && /\s/.test(unfenced[cursor] ?? "")) cursor += 1;
        if (unfenced[cursor] === ":") {
          cursor += 1;
          while (cursor < unfenced.length && /\s/.test(unfenced[cursor] ?? "")) cursor += 1;
          if (key === "text") {
            if (unfenced[cursor] !== '"') return undefined;
            const extracted = decodeJsonPrefix(unfenced, cursor + 1).trim();
            return extracted === "" ? undefined : extracted;
          }
          index = cursor;
          continue;
        }
        index = keyEnd;
        continue;
      }
      index = skipJsonString(unfenced, index + 1);
      continue;
    }
    index += 1;
  }
  return undefined;
}

// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
export function claimsPersonalSubmission(text: string): boolean {
  return /\b(?:I|we)(?:['’]ve|\s+have)?\s+(?:(?:already|just|now|successfully)\s+)*(?:saved|booked|ordered|purchased|paid|submitted|subscribed|posted|liked|hired|cancelled|canceled|sent|placed\s+(?:(?:the|your|an?)\s+)?order|requested\s+(?:(?:your|the|a)\s+)?ride)\b/iu.test(text);
}

export function screenStreamingText(extracted: string, walkthrough = false): string | undefined {
  const trimmed = extracted.trim();
  if (trimmed === "") return undefined;
  if (withhold({ text: trimmed, passwords: [] }) !== trimmed) return undefined;
  if (claimsContact(trimmed) || namesEmergencyNumber(trimmed)) return undefined;
  if (walkthrough && claimsPersonalSubmission(trimmed)) return undefined;
  if (!classifyProposedOutput("WellnessJournalEntry", trimmed).allowed) return undefined;
  return trimmed;
}

export interface StreamingScreener {
  screen(extracted: string): string | undefined;
}

const STREAM_SCREEN_OVERLAP = 240;

function findSafeWindowStart(text: string, target: number): number {
  if (target <= 0) return 0;
  let index = Math.min(target, text.length - 1);
  while (index > 0) {
    const prev = text.charCodeAt(index - 1);
    const curr = text.charCodeAt(index);
    if ((prev === 46 || prev === 33 || prev === 63 || prev === 10) && (curr === 32 || curr === 10 || curr === 9)) {
      return index + 1;
    }
    index -= 1;
  }
  let space = Math.min(target, text.length - 1);
  while (space > 0 && text.charCodeAt(space) !== 32 && text.charCodeAt(space) !== 10) {
    space -= 1;
  }
  return space > 0 ? space + 1 : 0;
}

export function createStreamingScreener(walkthrough = false): StreamingScreener {
  let safeOffset = 0;
  let verifiedPrefix = "";
  let lastInput: string | undefined;
  let lastOutput: string | undefined;

  return {
    screen(extracted: string): string | undefined {
      const trimmed = extracted.trim();
      if (trimmed === "") return undefined;
      if (trimmed === lastInput) return lastOutput;
      let passed: boolean;
      if (safeOffset > 0 && trimmed.length >= safeOffset && trimmed.startsWith(verifiedPrefix)) {
        passed = screenStreamingText(trimmed.slice(safeOffset), walkthrough) !== undefined;
      } else {
        safeOffset = 0;
        verifiedPrefix = "";
        passed = screenStreamingText(trimmed, walkthrough) !== undefined;
      }
      lastInput = trimmed;
      if (!passed) {
        lastOutput = undefined;
        return undefined;
      }
      if (trimmed.length > safeOffset + STREAM_SCREEN_OVERLAP * 2) {
        const nextOffset = findSafeWindowStart(trimmed, trimmed.length - STREAM_SCREEN_OVERLAP);
        if (nextOffset > safeOffset) {
          safeOffset = nextOffset;
          verifiedPrefix = trimmed.slice(0, safeOffset);
        }
      }
      lastOutput = trimmed;
      return trimmed;
    },
  };
}

export function safeStreamingText(raw: string): string | undefined {
  const extracted = extractStreamingReplyText(raw);
  if (extracted === undefined) return undefined;
  return screenStreamingText(extracted);
}
