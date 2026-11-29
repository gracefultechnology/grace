export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function parseBoundedInt(
  raw: string | undefined,
  opts: { readonly flag: string; readonly min: number; readonly max: number; readonly defaultValue?: number },
): { readonly ok: true; readonly value: number | undefined } | { readonly ok: false; readonly message: string } {
  if (raw === undefined || raw === "") {
    return { ok: true, value: opts.defaultValue };
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < opts.min || value > opts.max) {
    return { ok: false, message: `${opts.flag} must be an integer between ${String(opts.min)} and ${String(opts.max)}.` };
  }
  return { ok: true, value };
}
