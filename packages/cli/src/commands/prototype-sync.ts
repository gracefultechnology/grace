import { runPrototypeSync, type PrototypeSyncReport, type PrototypeViolation } from "../lib/prototype-sync.ts";
import { defineCommand } from "../runner.ts";

function formatViolation(violation: PrototypeViolation): string {
  switch (violation.kind) {
    case "external_cdn":
    case "opaque_origin_api":
      return `${violation.file}:${String(violation.line)} [${violation.kind}] ${violation.detail}`;
    case "missing_file":
    case "drift":
    case "unexpected_font":
    case "symlink":
      return `${violation.file} [${violation.kind}] ${violation.detail}`;
    default: {
      const _exhaustive: never = violation;
      return String(_exhaustive);
    }
  }
}

function formatSuccessLines(report: PrototypeSyncReport): readonly string[] {
  const header =
    report.mode === "check"
      ? `prototype-sync check ok: ${report.tokensCss.path} (${String(report.tokensCss.variableCount)} vars, ${String(report.tokensCss.keyframeCount)} keyframes, ${String(report.fonts.length)} fonts, ${String(report.scannedFiles.length)} scanned files)`
      : `prototype-sync ok: ${report.tokensCss.path} [${report.tokensCss.status}] (${String(report.tokensCss.variableCount)} vars, ${String(report.tokensCss.keyframeCount)} keyframes, ${String(report.fonts.length)} fonts)`;
  const fontLines = report.fonts.map((font) => `  ${font.path} [${font.status}] (${String(font.bytes)} bytes)`);
  const removedLines = report.removedFonts.map((removed) => `  ${removed} [removed]`);
  return [header, ...fontLines, ...removedLines];
}

export const prototypeSyncCommand = defineCommand({
  name: "prototype-sync",
  summary: "Sync design tokens and local Figtree fonts into prototype/ or verify zero drift and Studio safety",
  usage: "pnpm cli prototype-sync [--check] [--json]",
  flags: {
    check: {
      kind: "boolean",
      description: "Verify prototype/tokens.css, prototype/fonts/, and Studio safety rules without writing files",
    },
  },
  run: ({ flags }, ctx) => {
    const report = runPrototypeSync({
      rootDir: ctx.rootDir,
      check: flags.check,
    });

    if (report.violations.length > 0) {
      const details = report.violations.map((item) => `  - ${formatViolation(item)}`).join("\n");
      return {
        ok: false,
        message: `prototype-sync check found ${String(report.violations.length)} violation(s):\n${details}`,
        exitCode: 1,
        data: report,
      };
    }

    return {
      ok: true,
      data: report,
      lines: formatSuccessLines(report),
    };
  },
});
