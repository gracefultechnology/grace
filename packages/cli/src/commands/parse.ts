import fs from "node:fs";
import path from "node:path";
import type { CliContext, CommandResult } from "../runner.ts";

export type ParsedValue<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly failure: CommandResult<never> };

export function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function fetchEnclaveText(
  endpoint: URL,
  init: Omit<RequestInit, "signal">,
  timeoutMs = 15_000,
): Promise<
  | { readonly ok: true; readonly response: Response; readonly text: string }
  | { readonly ok: false; readonly timedOut: boolean; readonly message: string }
> {
  const signal = AbortSignal.timeout(timeoutMs);
  const timedOut = { ok: false, timedOut: true, message: `Zone-1 HIPAA enclave at ${endpoint.toString()} did not answer in time.` } as const;
  let response: Response;
  try {
    response = await fetch(endpoint, { ...init, signal });
  } catch (error: unknown) {
    if (signal.aborted) return timedOut;
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, timedOut: false, message: `Failed to reach Zone-1 HIPAA enclave at ${endpoint.toString()}: ${detail}` };
  }
  const text = await response.text().catch(() => undefined);
  if (text === undefined && signal.aborted) return timedOut;
  return { ok: true, response, text: text ?? "" };
}

export function parseEnclaveTargetUrl(raw: string | undefined): URL | undefined {
  const trimmed = raw?.trim() ?? "";
  if (trimmed.length === 0) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (parsed.protocol === "https:") return parsed;
  if (parsed.protocol === "http:" && (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")) {
    return parsed;
  }
  return undefined;
}

export function requireSubcommand(
  positionals: readonly string[],
  expected: string,
  usage: string,
): CommandResult<never> | undefined {
  if (positionals.length === 1 && positionals[0] === expected) return undefined;
  return { ok: false, message: `Usage: ${usage}`, exitCode: 2 };
}

export function requireNonEmptyFlag(
  raw: string | undefined,
  flagName: string,
  usage: string,
): ParsedValue<string> {
  const trimmed = raw?.trim() ?? "";
  if (trimmed.length === 0) {
    return { ok: false, failure: { ok: false, message: `Missing required --${flagName}. Usage: ${usage}`, exitCode: 2 } };
  }
  return { ok: true, value: trimmed };
}

export function parseNonNegativeNumberFlag(
  raw: string | undefined,
  defaultValue: number,
  flagName: string,
): ParsedValue<number> {
  if (raw === undefined) return { ok: true, value: defaultValue };
  const trimmed = raw.trim();
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return {
      ok: false,
      failure: { ok: false, message: `Invalid --${flagName} "${raw}": expected a non-negative number.`, exitCode: 2 },
    };
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0) {
    return {
      ok: false,
      failure: { ok: false, message: `Invalid --${flagName} "${raw}": expected a finite non-negative number.`, exitCode: 2 },
    };
  }
  return { ok: true, value };
}

export interface ParsedHouseholdId {
  readonly reportId: number | string;
  readonly confirmHouseholdId: string;
  readonly numericOwnerHousehold: number;
}

export function parseHouseholdFlag(
  raw: string | undefined,
  flagName: string,
  usage: string,
  deriveNumericId: (householdId: string) => number,
): ParsedValue<ParsedHouseholdId> {
  const required = requireNonEmptyFlag(raw, flagName, usage);
  if (!required.ok) return required;
  const trimmed = required.value;
  if (/^\d+$/.test(trimmed)) {
    if (!/^[1-9]\d*$/.test(trimmed)) {
      return {
        ok: false,
        failure: {
          ok: false,
          message: `Invalid --${flagName} "${trimmed}": numeric household IDs must be positive integers.`,
          exitCode: 2,
        },
      };
    }
    const value = Number(trimmed);
    if (!Number.isSafeInteger(value) || value < 1) {
      return {
        ok: false,
        failure: {
          ok: false,
          message: `Invalid --${flagName} "${trimmed}": exceeds safe integer range.`,
          exitCode: 2,
        },
      };
    }
    return {
      ok: true,
      value: {
        reportId: value,
        confirmHouseholdId: `hh_${String(value)}`,
        numericOwnerHousehold: value,
      },
    };
  }
  if (!/^[A-Za-z][A-Za-z0-9._:-]{1,127}$/.test(trimmed)) {
    return {
      ok: false,
      failure: {
        ok: false,
        message: `Invalid --${flagName} "${trimmed}": expected a positive integer or opaque household identifier (e.g. hh_custom).`,
        exitCode: 2,
      },
    };
  }
  return {
    ok: true,
    value: {
      reportId: trimmed,
      confirmHouseholdId: trimmed,
      numericOwnerHousehold: deriveNumericId(trimmed),
    },
  };
}

export function readUtf8File(
  cwd: string,
  filePath: string,
): ParsedValue<{ readonly resolvedPath: string; readonly content: string }> {
  const resolvedPath = path.resolve(cwd, filePath);
  let fd: number;
  try {
    fd = fs.openSync(resolvedPath, fs.constants.O_RDONLY);
  } catch {
    return { ok: false, failure: { ok: false, message: `File not found: ${resolvedPath}`, exitCode: 1 } };
  }
  try {
    if (!fs.fstatSync(fd).isFile()) {
      return { ok: false, failure: { ok: false, message: `Path is not a file: ${resolvedPath}`, exitCode: 1 } };
    }
    return { ok: true, value: { resolvedPath, content: fs.readFileSync(fd, "utf8") } };
  } finally {
    fs.closeSync(fd);
  }
}

export function isLowerSha256Hex(value: string): boolean {
  return /^[0-9a-f]{64}$/.test(value);
}

export function writeHumanLines(ctx: CliContext, lines: readonly string[]): void {
  if (!ctx.json && lines.length > 0) {
    ctx.io.writeOut(`${lines.join("\n")}\n`);
  }
}
