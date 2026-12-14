// spec/app/localPii.md, "Story: Enable or disable local PII redaction and load or unload its model"; spec/app/localPii.md, "Disabled state never keeps the PII model loaded or scanning, and secret protection stays active"

export interface LocalPiiSession {
  redact(text: string): string;
  restore(text: string): string;
}

export interface KnownSecretRedactionResult {
  readonly redacted: string;
  readonly replacementCount: number;
}

export interface LocalPiiPort {
  warmPii(): Promise<void>;
  unloadPii(): Promise<void>;
  createSession?(): LocalPiiSession;
  redactKnownSecrets?(text: string): Promise<KnownSecretRedactionResult>;
}

export interface KnownSecretRedactor {
  redact(text: string): KnownSecretRedactionResult;
}

export const KNOWN_SECRET_PLACEHOLDER = "[redacted credential]";

interface Span {
  readonly start: number;
  readonly end: number;
  readonly kind: string;
  readonly value: string;
}

const MIN_SECRET_LENGTH = 4;
const SHORT_SECRET_MAX = 7;
const MIN_DIGIT_SECRET_LENGTH = 8;
const elizaPlaceholderPattern = /__ELIZA_(?:SECRET|CONTACT)_(?:[0-9a-f]{8,}_)?\d+__/g;

const dsnPattern = /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp|amqps|mssql|sqlserver):\/\/[^\s"'<>/@:]+:[^\s"'<>]+@[A-Za-z0-9.-]+(?::\d{1,5})?(?:\/[^\s"'<>]*)?/g;
const jwtPattern = /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const secretTokenPattern = /\b(?:sk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{16,}|(?:pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{16,})\b/g;
const bearerPattern = /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/g;
const ssnPattern = /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g;
const emailPattern = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const cardPattern = /(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g;
const phonePattern = /(?<!\w)(?:\+1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}\b/g;
const ipv4Pattern = /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g;
const dobPattern = /\b(?:dob|date of birth|born(?: on)?|birthday)\s*[:=-]?\s*(?:\d{1,2}[/-]\d{1,2}[/-](?:\d{2}|\d{4})|\d{4}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi;
const streetPattern = /\b\d{1,6}\s+(?:[NESW]\.?\s+)?[A-Z][A-Za-z0-9'.-]+(?:\s+[A-Z][A-Za-z0-9'.-]+){0,3}\s+(?:Street|St|Avenue|Ave|Boulevard|Blvd|Road|Rd|Drive|Dr|Lane|Ln|Court|Ct|Way|Place|Pl|Parkway|Pkwy|Circle|Cir|Terrace|Ter)\.?\b/g;
const cuedAccountPattern = /\b(?:account|routing|policy|member|patient|mrn)\s*(?:number|no\.?|#|id)?\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9-]{5,20})\b/gi;

function isLuhnValid(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19 || /^0+$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let n = digits.charCodeAt(digits.length - 1 - i) - 48;
    if (i % 2 === 1) n *= 2;
    sum += n > 9 ? n - 9 : n;
  }
  return sum % 10 === 0;
}

function collectPattern(text: string, pattern: RegExp, kind: string, out: Span[], filter?: (match: string) => boolean): void {
  pattern.lastIndex = 0;
  let match: RegExpExecArray | null = pattern.exec(text);
  while (match !== null) {
    const value = match[0];
    if (value.length > 0 && (filter === undefined || filter(value))) {
      out.push({ start: match.index, end: match.index + value.length, kind, value });
    }
    if (match.index === pattern.lastIndex) pattern.lastIndex += 1;
    match = pattern.exec(text);
  }
}

function collectCuedAccount(text: string, out: Span[]): void {
  cuedAccountPattern.lastIndex = 0;
  let match: RegExpExecArray | null = cuedAccountPattern.exec(text);
  while (match !== null) {
    const full = match[0];
    const id = match[1];
    if (id !== undefined && /\d/.test(id)) {
      const offset = full.lastIndexOf(id);
      const start = match.index + offset;
      const lower = full.toLowerCase();
      const kind = lower.startsWith("mrn") || lower.startsWith("patient") || lower.startsWith("member") ? "MEDICAL_ID" : "ACCOUNT";
      out.push({ start, end: start + id.length, kind, value: id });
    }
    if (match.index === cuedAccountPattern.lastIndex) cuedAccountPattern.lastIndex += 1;
    match = cuedAccountPattern.exec(text);
  }
}

function scanStructuredSpans(text: string): Span[] {
  const spans: Span[] = [];
  collectPattern(text, dsnPattern, "SECRET", spans);
  collectPattern(text, jwtPattern, "SECRET", spans);
  collectPattern(text, secretTokenPattern, "SECRET", spans);
  collectPattern(text, bearerPattern, "SECRET", spans);
  collectPattern(text, ssnPattern, "SSN", spans);
  collectPattern(text, emailPattern, "EMAIL", spans);
  collectPattern(text, cardPattern, "CARD", spans, (candidate) => {
    const digits = candidate.replace(/[ -]/g, "");
    return isLuhnValid(digits);
  });
  collectPattern(text, phonePattern, "PHONE", spans);
  collectPattern(text, ipv4Pattern, "IP", spans);
  collectPattern(text, dobPattern, "DOB", spans);
  collectPattern(text, streetPattern, "ADDRESS", spans);
  collectCuedAccount(text, spans);
  spans.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const accepted: Span[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start < cursor) continue;
    accepted.push(span);
    cursor = span.end;
  }
  return accepted;
}

export function createLocalPiiSession(): LocalPiiSession {
  const valueToToken = new Map<string, string>();
  const tokenToValue = new Map<string, string>();
  const counters = new Map<string, number>();

  function tokenFor(kind: string, value: string): string {
    const key = `${kind}:${value}`;
    const existing = valueToToken.get(key);
    if (existing !== undefined) return existing;
    const nextCount = (counters.get(kind) ?? 0) + 1;
    counters.set(kind, nextCount);
    const token = `[${kind}_${nextCount}]`;
    valueToToken.set(key, token);
    tokenToValue.set(token, value);
    return token;
  }

  return {
    redact(text: string): string {
      if (text.length < 4) return text;
      const spans = scanStructuredSpans(text);
      if (spans.length === 0) return text;
      let out = "";
      let cursor = 0;
      for (const span of spans) {
        out += text.slice(cursor, span.start);
        out += tokenFor(span.kind, span.value);
        cursor = span.end;
      }
      out += text.slice(cursor);
      return out;
    },
    restore(text: string): string {
      if (tokenToValue.size === 0 || !text.includes("[")) return text;
      let out = text;
      for (const [token, value] of tokenToValue) {
        if (out.includes(token)) out = out.replaceAll(token, value);
      }
      return out;
    },
  };
}

export function createBrowserLocalPiiPort(): LocalPiiPort {
  return {
    warmPii: () => Promise.resolve(),
    unloadPii: () => Promise.resolve(),
    createSession: () => createLocalPiiSession(),
  };
}

interface AcNode {
  readonly ascii: Int32Array;
  extra: Map<number, number> | undefined;
  fail: number;
  matchLength: number;
}

function makeAcNode(): AcNode {
  return { ascii: new Int32Array(128).fill(-1), extra: undefined, fail: 0, matchLength: 0 };
}

function acTransition(nodes: readonly AcNode[], startState: number, code: number): number {
  let state = startState;
  for (;;) {
    const node = nodes[state];
    if (code < 128) {
      const next = node.ascii[code];
      if (next !== -1) return next;
    } else if (node.extra !== undefined) {
      const next = node.extra.get(code);
      if (next !== undefined) return next;
    }
    if (state === 0) return 0;
    state = node.fail;
  }
}

function isWordChar(code: number): boolean {
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95;
}

function isDigitCode(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isDigitSeparatorCode(code: number): boolean {
  return code === 32 || code === 45 || code === 46 || code === 47 || code === 160;
}

function normalizeDigitSecret(value: string): string | undefined {
  let digits = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (isDigitCode(code)) digits += value[i];
    else if (!isDigitSeparatorCode(code)) return undefined;
  }
  return digits.length >= MIN_DIGIT_SECRET_LENGTH ? digits : undefined;
}

export function createKnownSecretRedactor(secrets: readonly string[]): KnownSecretRedactor {
  const nodes: AcNode[] = [makeAcNode()];
  const seen = new Set<string>();
  const digitSecrets = new Set<string>();
  let minDigitLen = Number.POSITIVE_INFINITY;
  let maxDigitLen = 0;

  for (const raw of secrets) {
    const secret = raw.trim();
    if (secret.length < MIN_SECRET_LENGTH) continue;
    const digits = normalizeDigitSecret(secret);
    if (digits !== undefined) {
      digitSecrets.add(digits);
      if (digits.length < minDigitLen) minDigitLen = digits.length;
      if (digits.length > maxDigitLen) maxDigitLen = digits.length;
      continue;
    }
    if (!seen.has(secret)) {
      seen.add(secret);
      let state = 0;
      for (let i = 0; i < secret.length; i += 1) {
        const code = secret.charCodeAt(i);
        const node = nodes[state];
        let next: number;
        if (code < 128) {
          next = node.ascii[code];
          if (next === -1) {
            next = nodes.length;
            nodes.push(makeAcNode());
            node.ascii[code] = next;
          }
        } else {
          node.extra ??= new Map<number, number>();
          const existing = node.extra.get(code);
          if (existing === undefined) {
            next = nodes.length;
            nodes.push(makeAcNode());
            node.extra.set(code, next);
          } else {
            next = existing;
          }
        }
        state = next;
      }
      if (secret.length > nodes[state].matchLength) nodes[state].matchLength = secret.length;
    }
  }

  const queue: number[] = [];
  const root = nodes[0];
  for (let code = 0; code < 128; code += 1) {
    const next = root.ascii[code];
    if (next !== -1) {
      nodes[next].fail = 0;
      queue.push(next);
    } else {
      root.ascii[code] = 0;
    }
  }
  if (root.extra !== undefined) {
    for (const next of root.extra.values()) {
      nodes[next].fail = 0;
      queue.push(next);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const state = queue[head];
    head += 1;
    const current = nodes[state];
    for (let code = 0; code < 128; code += 1) {
      const next = current.ascii[code];
      if (next !== -1) {
        const failState = acTransition(nodes, current.fail, code);
        nodes[next].fail = failState;
        if (nodes[failState].matchLength > nodes[next].matchLength) {
          nodes[next].matchLength = nodes[failState].matchLength;
        }
        queue.push(next);
      }
    }
    if (current.extra !== undefined) {
      for (const [code, next] of current.extra) {
        const failState = acTransition(nodes, current.fail, code);
        nodes[next].fail = failState;
        if (nodes[failState].matchLength > nodes[next].matchLength) {
          nodes[next].matchLength = nodes[failState].matchLength;
        }
        queue.push(next);
      }
    }
  }

  return {
    redact(text: string): KnownSecretRedactionResult {
      if (text.length < MIN_SECRET_LENGTH || (nodes.length <= 1 && digitSecrets.size === 0)) {
        return { redacted: text, replacementCount: 0 };
      }
      const protectedRanges: Array<{ readonly start: number; readonly end: number }> = [];
      if (text.includes("__ELIZA_")) {
        elizaPlaceholderPattern.lastIndex = 0;
        let match: RegExpExecArray | null = elizaPlaceholderPattern.exec(text);
        while (match !== null) {
          protectedRanges.push({ start: match.index, end: match.index + match[0].length });
          match = elizaPlaceholderPattern.exec(text);
        }
      }
      const overlapsProtected = (start: number, end: number) =>
        protectedRanges.some((range) => start < range.end && end > range.start);
      const spans: Array<{ readonly start: number; readonly end: number }> = [];
      let state = 0;
      for (let i = 0; i < text.length; i += 1) {
        state = acTransition(nodes, state, text.charCodeAt(i));
        const matchLen = nodes[state].matchLength;
        if (matchLen > 0) {
          const start = i - matchLen + 1;
          const end = i + 1;
          const boundaryOk = matchLen > SHORT_SECRET_MAX || (
            (start === 0 || !isWordChar(text.charCodeAt(start - 1))) &&
            (end === text.length || !isWordChar(text.charCodeAt(end)))
          );
          if (boundaryOk && !overlapsProtected(start, end)) spans.push({ start, end });
        }
      }
      if (digitSecrets.size > 0) {
        let runStart = 0;
        while (runStart < text.length) {
          if (!isDigitCode(text.charCodeAt(runStart))) {
            runStart += 1;
            continue;
          }
          const positions: number[] = [];
          let digits = "";
          let cursor = runStart;
          while (cursor < text.length) {
            const code = text.charCodeAt(cursor);
            if (isDigitCode(code)) {
              positions.push(cursor);
              digits += text[cursor];
              cursor += 1;
            } else if (isDigitSeparatorCode(code) && cursor + 1 < text.length && isDigitCode(text.charCodeAt(cursor + 1))) {
              cursor += 1;
            } else {
              break;
            }
          }
          if (digits.length >= minDigitLen && digits.length <= maxDigitLen && digitSecrets.has(digits)) {
            const start = positions[0];
            const end = positions[positions.length - 1] + 1;
            const leftOk = start === 0 || !isDigitCode(text.charCodeAt(start - 1));
            const rightOk = end === text.length || !isDigitCode(text.charCodeAt(end));
            if (leftOk && rightOk && !overlapsProtected(start, end)) {
              spans.push({ start, end });
            }
          }
          runStart = cursor;
        }
      }
      if (spans.length === 0) return { redacted: text, replacementCount: 0 };
      spans.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
      let out = "";
      let cursor = 0;
      let replacementCount = 0;
      for (const span of spans) {
        if (span.start < cursor) continue;
        out += text.slice(cursor, span.start);
        out += KNOWN_SECRET_PLACEHOLDER;
        cursor = span.end;
        replacementCount += 1;
      }
      out += text.slice(cursor);
      return { redacted: out, replacementCount };
    },
  };
}
