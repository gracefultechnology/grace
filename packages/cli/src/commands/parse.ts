import fs from "node:fs";
import path from "node:path";
import type { CliContext, CommandResult } from "../runner.ts";

export type ParsedValue<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly failure: CommandResult<never> };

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

export function parsePositiveIntFlag(
  raw: string | undefined,
  flagName: string,
  usage: string,
): ParsedValue<number> {
  const required = requireNonEmptyFlag(raw, flagName, usage);
  if (!required.ok) return required;
  if (!/^[1-9]\d*$/.test(required.value)) {
    return {
      ok: false,
      failure: {
        ok: false,
        message: `Invalid --${flagName} "${required.value}": expected a positive integer.`,
        exitCode: 2,
      },
    };
  }
  const value = Number(required.value);
  if (!Number.isSafeInteger(value) || value < 1) {
    return {
      ok: false,
      failure: {
        ok: false,
        message: `Invalid --${flagName} "${required.value}": exceeds safe integer range.`,
        exitCode: 2,
      },
    };
  }
  return { ok: true, value };
}

export function readUtf8File(
  cwd: string,
  filePath: string,
): ParsedValue<{ readonly resolvedPath: string; readonly content: string }> {
  const resolvedPath = path.resolve(cwd, filePath);
  if (!fs.existsSync(resolvedPath)) {
    return { ok: false, failure: { ok: false, message: `File not found: ${resolvedPath}`, exitCode: 1 } };
  }
  const stat = fs.statSync(resolvedPath);
  if (!stat.isFile()) {
    return { ok: false, failure: { ok: false, message: `Path is not a file: ${resolvedPath}`, exitCode: 1 } };
  }
  return { ok: true, value: { resolvedPath, content: fs.readFileSync(resolvedPath, "utf8") } };
}

export function isLowerSha256Hex(value: string): boolean {
  return /^[0-9a-f]{64}$/.test(value);
}

export function writeHumanLines(ctx: CliContext, lines: readonly string[]): void {
  if (!ctx.json && lines.length > 0) {
    ctx.io.writeOut(`${lines.join("\n")}\n`);
  }
}
