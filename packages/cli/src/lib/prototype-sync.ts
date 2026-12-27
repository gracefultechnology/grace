import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseTokens, type Tokens } from "vibestack/design/tokens";

export type PrototypeSyncMode = "sync" | "check";

export type FileSyncStatus = "created" | "updated" | "unchanged" | "ok" | "invalid";

export interface FontFaceSpec {
  readonly family: string;
  readonly style: string;
  readonly display: string;
  readonly weight: string;
  readonly filename: string;
  readonly sourcePath: string;
  readonly unicodeRange: string;
}

export interface GeneratedPrototypeTokens {
  readonly css: string;
  readonly variableNames: readonly string[];
  readonly keyframeNames: readonly string[];
  readonly fontFaces: readonly FontFaceSpec[];
}

export interface SyncedCssSummary {
  readonly path: string;
  readonly status: FileSyncStatus;
  readonly bytes: number;
  readonly variableCount: number;
  readonly keyframeCount: number;
  readonly fontFaceCount: number;
}

export interface SyncedFontSummary {
  readonly path: string;
  readonly status: FileSyncStatus;
  readonly bytes: number;
}

export type PrototypeViolation =
  | { readonly kind: "missing_file"; readonly file: string; readonly detail: string }
  | { readonly kind: "drift"; readonly file: string; readonly detail: string }
  | { readonly kind: "unexpected_font"; readonly file: string; readonly detail: string }
  | { readonly kind: "symlink"; readonly file: string; readonly detail: string }
  | { readonly kind: "external_cdn"; readonly file: string; readonly line: number; readonly match: string; readonly detail: string }
  | { readonly kind: "opaque_origin_api"; readonly file: string; readonly line: number; readonly match: string; readonly detail: string };

export interface PrototypeSyncReport {
  readonly mode: PrototypeSyncMode;
  readonly tokensSource: string;
  readonly fontPackage: string;
  readonly tokensCss: SyncedCssSummary;
  readonly fonts: readonly SyncedFontSummary[];
  readonly removedFonts: readonly string[];
  readonly scannedFiles: readonly string[];
  readonly violations: readonly PrototypeViolation[];
}

const FONT_PACKAGE_NAME = "@fontsource-variable/figtree";
const FONT_STYLESHEETS = ["wght.css", "wght-italic.css"] as const;
const TOKENS_REL_PATH = "packages/design-system/tokens.json";
const PROTOTYPE_TOKENS_REL_PATH = "prototype/tokens.css";
const PROTOTYPE_FONTS_REL_PREFIX = "prototype/fonts/";

const DEFAULT_SAFE_INSETS = {
  top: "max(env(safe-area-inset-top, 0px), var(--native-inset-top, 0px))",
  bottom: "max(env(safe-area-inset-bottom, 0px), var(--native-inset-bottom, 0px))",
  left: "max(env(safe-area-inset-left, 0px), var(--native-inset-left, 0px))",
  right: "max(env(safe-area-inset-right, 0px), var(--native-inset-right, 0px))",
} as const;

const EXTERNAL_CDN_PATTERN = /(?:^|[^\w.-])(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)(?=$|[^\w.-])/gi;
const EXTERNAL_RESOURCE_PATTERNS: readonly RegExp[] = [
  /<link\b[^>]*\bhref\s*=\s*["']?(https?:\/\/[^"'\s>]+)/gi,
  /<script\b[^>]*\bsrc\s*=\s*["']?(https?:\/\/[^"'\s>]+)/gi,
  /@import\s+(?:url\(\s*)?["']?(https?:\/\/[^"'\s);]+)/gi,
];
const OPAQUE_ORIGIN_API_PATTERN = /\b(localStorage|sessionStorage|history\s*\.\s*pushState|history\s*\.\s*replaceState)\b/g;
const SCANNABLE_EXTENSIONS = new Set([".html", ".htm", ".css", ".js", ".mjs"]);
const EXEMPT_REFERENCE_HTML_FILES: ReadonlySet<string> = new Set([
  "prototype/Grace Prototype.html",
  "prototype/Grace Redesign Prototype.html",
  "prototype/Grace Full Platform Prototype.html",
]);

function toPosix(relPath: string): string {
  return relPath.split(path.sep).join("/");
}

function unquoteCssString(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function extractCssProperty(body: string, property: string): string | undefined {
  const pattern = new RegExp(`(?:^|;|\\s)${property}\\s*:\\s*([^;]+)`, "i");
  const match = pattern.exec(body);
  return match?.[1]?.trim();
}

export function resolveFontPackageDir(rootDir: string): string {
  const directCandidates = [
    path.join(rootDir, "packages", "ui", "node_modules", "@fontsource-variable", "figtree"),
    path.join(rootDir, "node_modules", "@fontsource-variable", "figtree"),
  ];
  for (const candidate of directCandidates) {
    if (fs.existsSync(path.join(candidate, "wght.css"))) {
      return candidate;
    }
  }

  const anchorManifests = [
    path.join(rootDir, "packages", "ui", "package.json"),
    path.join(rootDir, "package.json"),
  ];
  const manifestSpecifier = ["@fontsource-variable", "figtree", "package.json"].join("/");
  for (const manifestPath of anchorManifests) {
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const req = createRequire(manifestPath);
      return path.dirname(req.resolve(manifestSpecifier));
    } catch {
      continue;
    }
  }

  throw new Error(`Could not locate ${FONT_PACKAGE_NAME}. Run pnpm install first.`);
}

export function parseFontsourceFaces(fontPackageDir: string): readonly FontFaceSpec[] {
  const faces: FontFaceSpec[] = [];
  const blockPattern = /@font-face\s*\{([^}]*)\}/g;

  for (const sheet of FONT_STYLESHEETS) {
    const sheetPath = path.join(fontPackageDir, sheet);
    if (!fs.existsSync(sheetPath)) {
      throw new Error(`Missing font stylesheet: ${sheetPath}`);
    }
    const content = fs.readFileSync(sheetPath, "utf8");
    let matchedCount = 0;

    for (const blockMatch of content.matchAll(blockPattern)) {
      const body = blockMatch[1] ?? "";
      const rawFamily = extractCssProperty(body, "font-family");
      const style = extractCssProperty(body, "font-style");
      const display = extractCssProperty(body, "font-display");
      const weight = extractCssProperty(body, "font-weight");
      const src = extractCssProperty(body, "src");
      const unicodeRange = extractCssProperty(body, "unicode-range");

      if (!rawFamily || !style || !display || !weight || !src || !unicodeRange) {
        throw new Error(`Incomplete @font-face block in ${sheetPath}`);
      }

      const fileMatch = /url\(\s*['"]?\.\/files\/([^'")\s]+\.woff2)['"]?\s*\)\s*format\(\s*['"]woff2-variations['"]\s*\)/i.exec(src);
      const filename = fileMatch?.[1];
      if (!filename) {
        throw new Error(`Unexpected font src "${src}" in ${sheetPath}`);
      }

      const sourcePath = path.join(fontPackageDir, "files", filename);
      if (!fs.existsSync(sourcePath)) {
        throw new Error(`Missing font file referenced by ${sheet}: ${sourcePath}`);
      }

      faces.push({
        family: unquoteCssString(rawFamily),
        style,
        display,
        weight,
        filename,
        sourcePath,
        unicodeRange,
      });
      matchedCount += 1;
    }

    if (matchedCount === 0) {
      throw new Error(`No @font-face declarations found in ${sheetPath}`);
    }
  }

  return faces;
}

function formatBlock(selector: string, declarations: readonly string[], indent = ""): string {
  const body = declarations.map((line) => `${indent}  ${line}\n`).join("");
  return `${indent}${selector} {\n${body}${indent}}\n`;
}

function formatFontFace(face: FontFaceSpec): string {
  return formatBlock("@font-face", [
    `font-family: "${face.family}";`,
    `font-style: ${face.style};`,
    `font-display: ${face.display};`,
    `font-weight: ${face.weight};`,
    `src: url("./fonts/${face.filename}") format("woff2-variations");`,
    `unicode-range: ${face.unicodeRange};`,
  ]);
}

function formatPrefixedEntries(prefix: string, record: Readonly<Record<string, string>>): readonly [string, string][] {
  return Object.entries(record).map(([key, value]) => [`--${prefix}${key}`, value]);
}

function formatTextEntries(textTokens: Tokens["text"]): readonly [string, string][] {
  const entries: [string, string][] = [];
  for (const [key, value] of Object.entries(textTokens)) {
    if (typeof value === "string") {
      entries.push([`--text-${key}`, value]);
      continue;
    }
    entries.push([`--text-${key}`, value.size]);
    if (value.leading !== undefined) {
      entries.push([`--text-${key}--line-height`, value.leading]);
    }
    if (value.tracking !== undefined) {
      entries.push([`--text-${key}--letter-spacing`, value.tracking]);
    }
  }
  return entries;
}

function formatSchemeDeclarations(tokens: Tokens, theme: "light" | "dark"): readonly string[] {
  const palette = tokens.color[theme];
  const colorLines = Object.keys(tokens.color.light)
    .filter((name) => Object.hasOwn(palette, name))
    .map((name) => `--${name}: ${palette[name]};`);
  return [`color-scheme: ${theme};`, ...colorLines];
}

export function generatePrototypeTokensCss(tokens: Tokens, fontFaces: readonly FontFaceSpec[]): GeneratedPrototypeTokens {
  const safeInsets: Record<string, string> = {
    ...DEFAULT_SAFE_INSETS,
    ...tokens.safe,
  };

  const rootCustomProps: [string, string][] = [
    ...Object.entries(tokens.color.light).map(([name, value]): [string, string] => [`--${name}`, value]),
    ["--radius", tokens.radius],
    ["--radius-sm", "calc(var(--radius) - 4px)"],
    ["--radius-md", "calc(var(--radius) - 2px)"],
    ["--radius-lg", "var(--radius)"],
    ["--radius-xl", "calc(var(--radius) + 4px)"],
    ...formatPrefixedEntries("radius-", tokens.rounded),
    ...formatPrefixedEntries("font-", tokens.font),
    ...formatTextEntries(tokens.text),
    ...formatPrefixedEntries("font-weight-", tokens.weight),
    ...formatPrefixedEntries("leading-", tokens.leading),
    ...formatPrefixedEntries("tracking-", tokens.tracking),
    ...formatPrefixedEntries("z-index-", tokens.z),
    ...formatPrefixedEntries("shadow-", tokens.shadow),
    ...formatPrefixedEntries("drop-shadow-", tokens.dropShadow),
    ...formatPrefixedEntries("blur-", tokens.blur),
    ...formatPrefixedEntries("duration-", tokens.motion.duration),
    ...formatPrefixedEntries("ease-", tokens.motion.ease),
    ...formatPrefixedEntries("gradient-", tokens.gradient),
    ...formatPrefixedEntries("safe-", safeInsets),
    ...formatPrefixedEntries("breakpoint-", tokens.breakpoint),
    ...formatPrefixedEntries("animate-", tokens.animate),
    ...(tokens.focus?.width !== undefined ? [["--outline-width-focus", tokens.focus.width] as [string, string]] : []),
    ...(tokens.focus?.offset !== undefined ? [["--outline-offset-focus", tokens.focus.offset] as [string, string]] : []),
  ];

  const rootDeclarations = [
    "color-scheme: light;",
    ...rootCustomProps.map(([name, value]) => `${name}: ${value};`),
  ];

  const schemeRebindDeclarations = [
    ...formatPrefixedEntries("shadow-", tokens.shadow),
    ...formatPrefixedEntries("drop-shadow-", tokens.dropShadow),
    ...formatPrefixedEntries("gradient-", tokens.gradient),
  ].map(([name, value]) => `${name}: ${value};`);

  const keyframeEntries: [string, string][] = Object.entries(tokens.keyframes);
  if (!Object.hasOwn(tokens.keyframes, "spin")) {
    keyframeEntries.push(["spin", "to { transform: rotate(360deg); }"]);
  }

  const sections = [
    ...fontFaces.map(formatFontFace),
    formatBlock(":root", rootDeclarations),
    formatBlock(".light", formatSchemeDeclarations(tokens, "light")),
    formatBlock(".dark", formatSchemeDeclarations(tokens, "dark")),
    `@media (prefers-color-scheme: dark) {\n${formatBlock(":root:not(.light)", formatSchemeDeclarations(tokens, "dark"), "  ")}}\n`,
    ...(schemeRebindDeclarations.length > 0
      ? [
          formatBlock(".light", schemeRebindDeclarations),
          formatBlock(".dark", schemeRebindDeclarations),
        ]
      : []),
    ...keyframeEntries.map(([name, stops]) => `@keyframes ${name} { ${stops} }\n`),
  ];

  return {
    css: sections.join(""),
    variableNames: rootCustomProps.map(([name]) => name),
    keyframeNames: keyframeEntries.map(([name]) => name),
    fontFaces,
  };
}

function lstatSafe(filePath: string): fs.Stats | undefined {
  try {
    return fs.lstatSync(filePath);
  } catch {
    return undefined;
  }
}

function writeRealFile(filePath: string, expectedBytes: Buffer): "created" | "updated" | "unchanged" {
  const existing = lstatSafe(filePath);
  if (existing) {
    if (existing.isSymbolicLink()) {
      fs.unlinkSync(filePath);
      fs.writeFileSync(filePath, expectedBytes);
      return "updated";
    }
    if (existing.isFile()) {
      const current = fs.readFileSync(filePath);
      if (current.equals(expectedBytes)) {
        return "unchanged";
      }
      fs.writeFileSync(filePath, expectedBytes);
      return "updated";
    }
    throw new Error(`Expected regular file at ${filePath}, found non-file entry.`);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, expectedBytes);
  return "created";
}

function ensureRealDirectory(dirPath: string): void {
  const existing = lstatSafe(dirPath);
  if (existing?.isSymbolicLink()) {
    fs.unlinkSync(dirPath);
  }
  fs.mkdirSync(dirPath, { recursive: true });
}

interface WalkedPrototype {
  readonly symlinks: readonly string[];
  readonly regularFiles: readonly string[];
  readonly directories: readonly string[];
}

function walkPrototypeTree(rootDir: string, prototypeDir: string): WalkedPrototype {
  const symlinks: string[] = [];
  const regularFiles: string[] = [];
  const directories: string[] = [];

  const rootStat = lstatSafe(prototypeDir);
  if (!rootStat) {
    return { symlinks, regularFiles, directories };
  }
  if (rootStat.isSymbolicLink()) {
    symlinks.push("prototype");
    return { symlinks, regularFiles, directories };
  }
  if (!rootStat.isDirectory()) {
    return { symlinks, regularFiles, directories };
  }

  const visit = (dirPath: string): void => {
    const entries = fs
      .readdirSync(dirPath, { withFileTypes: true })
      .sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const absPath = path.join(dirPath, entry.name);
      const relPath = toPosix(path.relative(rootDir, absPath));
      if (entry.isSymbolicLink()) {
        symlinks.push(relPath);
        continue;
      }
      if (entry.isDirectory()) {
        directories.push(relPath);
        visit(absPath);
        continue;
      }
      if (entry.isFile()) {
        regularFiles.push(relPath);
      }
    }
  };

  visit(prototypeDir);
  return { symlinks, regularFiles, directories };
}

function extractUrlHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function isGuardedByTryCatch(lines: readonly string[], targetIndex: number): boolean {
  const targetLine = lines[targetIndex] ?? "";
  if (/\btry\s*\{.*\}\s*catch\b/.test(targetLine)) {
    return true;
  }
  let depth = 0;
  const tryDepths: number[] = [];
  for (let i = 0; i <= targetIndex; i += 1) {
    const line = lines[i] ?? "";
    if (/\btry\s*\{/.test(line)) {
      tryDepths.push(depth + 1);
    }
    for (const ch of line) {
      if (ch === "{") depth += 1;
      else if (ch === "}") {
        while (tryDepths.length > 0 && (tryDepths[tryDepths.length - 1] ?? 0) >= depth) {
          tryDepths.pop();
        }
        depth = Math.max(0, depth - 1);
      }
    }
  }
  const enclosingTryDepth = tryDepths[tryDepths.length - 1];
  if (enclosingTryDepth === undefined) {
    return false;
  }
  let scanDepth = depth;
  for (let i = targetIndex + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    for (const ch of line) {
      if (ch === "{") scanDepth += 1;
      else if (ch === "}") {
        if (scanDepth === enclosingTryDepth) {
          return /\}\s*catch\b/.test(line) || /^\s*catch\b/.test(lines[i + 1] ?? "");
        }
        scanDepth = Math.max(0, scanDepth - 1);
      }
    }
  }
  return false;
}

function scanPrototypeFileContent(relPath: string, content: string): readonly PrototypeViolation[] {
  const violations: PrototypeViolation[] = [];
  const lines = content.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const lineText = lines[index] ?? "";
    const lineNumber = index + 1;
    const matchedCdnHosts = new Set<string>();

    EXTERNAL_CDN_PATTERN.lastIndex = 0;
    for (const match of lineText.matchAll(EXTERNAL_CDN_PATTERN)) {
      const host = (match[1] ?? "").toLowerCase();
      matchedCdnHosts.add(host);
      violations.push({
        kind: "external_cdn",
        file: relPath,
        line: lineNumber,
        match: host,
        detail: `External font/CDN host "${host}" is blocked by Studio CSP and offline previews.`,
      });
    }

    for (const pattern of EXTERNAL_RESOURCE_PATTERNS) {
      pattern.lastIndex = 0;
      for (const match of lineText.matchAll(pattern)) {
        const rawUrl = match[1] ?? "";
        const host = extractUrlHost(rawUrl);
        if (host && matchedCdnHosts.has(host)) {
          continue;
        }
        violations.push({
          kind: "external_cdn",
          file: relPath,
          line: lineNumber,
          match: rawUrl,
          detail: `External resource "${rawUrl}" is blocked by Studio CSP and offline previews.`,
        });
      }
    }

    OPAQUE_ORIGIN_API_PATTERN.lastIndex = 0;
    if (!isGuardedByTryCatch(lines, index)) {
      for (const match of lineText.matchAll(OPAQUE_ORIGIN_API_PATTERN)) {
        const api = (match[1] ?? "").replace(/\s+/g, "");
        violations.push({
          kind: "opaque_origin_api",
          file: relPath,
          line: lineNumber,
          match: api,
          detail: `Browser API "${api}" fails in Studio's opaque-origin sandbox.`,
        });
      }
    }
  }

  return violations;
}

export function loadWorkspaceTokens(rootDir: string): Tokens {
  const tokensPath = path.join(rootDir, TOKENS_REL_PATH);
  if (!fs.existsSync(tokensPath)) {
    throw new Error(`Missing design tokens source: ${tokensPath}`);
  }
  const raw: unknown = JSON.parse(fs.readFileSync(tokensPath, "utf8"));
  return parseTokens(raw);
}

export function runPrototypeSync(options: { readonly rootDir: string; readonly check: boolean }): PrototypeSyncReport {
  const { rootDir, check } = options;
  const tokens = loadWorkspaceTokens(rootDir);
  const fontPackageDir = resolveFontPackageDir(rootDir);
  const fontFaces = parseFontsourceFaces(fontPackageDir);
  const generated = generatePrototypeTokensCss(tokens, fontFaces);

  const uniqueFonts = new Map<string, FontFaceSpec>();
  for (const face of fontFaces) {
    if (!uniqueFonts.has(face.filename)) {
      uniqueFonts.set(face.filename, face);
    }
  }
  const expectedFonts = [...uniqueFonts.values()];
  const expectedCssBytes = Buffer.from(generated.css, "utf8");
  const prototypeDir = path.join(rootDir, "prototype");
  const fontsDir = path.join(prototypeDir, "fonts");
  const tokensCssPath = path.join(rootDir, PROTOTYPE_TOKENS_REL_PATH);

  if (!check) {
    ensureRealDirectory(prototypeDir);
    ensureRealDirectory(fontsDir);

    const cssStatus = writeRealFile(tokensCssPath, expectedCssBytes);
    const fontSummaries: SyncedFontSummary[] = expectedFonts.map((face) => {
      const targetPath = path.join(fontsDir, face.filename);
      const sourceBytes = fs.readFileSync(face.sourcePath);
      const status = writeRealFile(targetPath, sourceBytes);
      return {
        path: `${PROTOTYPE_FONTS_REL_PREFIX}${face.filename}`,
        status,
        bytes: sourceBytes.byteLength,
      };
    });

    const expectedNames = new Set(expectedFonts.map((face) => face.filename));
    const removedFonts: string[] = [];
    for (const entry of fs.readdirSync(fontsDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (expectedNames.has(entry.name)) continue;
      fs.rmSync(path.join(fontsDir, entry.name), { recursive: true, force: true });
      removedFonts.push(`${PROTOTYPE_FONTS_REL_PREFIX}${entry.name}`);
    }

    return {
      mode: "sync",
      tokensSource: TOKENS_REL_PATH,
      fontPackage: FONT_PACKAGE_NAME,
      tokensCss: {
        path: PROTOTYPE_TOKENS_REL_PATH,
        status: cssStatus,
        bytes: expectedCssBytes.byteLength,
        variableCount: generated.variableNames.length,
        keyframeCount: generated.keyframeNames.length,
        fontFaceCount: generated.fontFaces.length,
      },
      fonts: fontSummaries,
      removedFonts,
      scannedFiles: [],
      violations: [],
    };
  }

  const violations: PrototypeViolation[] = [];
  const walked = walkPrototypeTree(rootDir, prototypeDir);
  const symlinkSet = new Set(walked.symlinks);

  for (const symlinkPath of walked.symlinks) {
    violations.push({
      kind: "symlink",
      file: symlinkPath,
      detail: "Symlinks inside prototype/ are rejected by Vibestack Studio (403).",
    });
  }

  const checkExactFile = (relPath: string, expectedBytes: Buffer): FileSyncStatus => {
    if (symlinkSet.has(relPath) || symlinkSet.has("prototype") || symlinkSet.has("prototype/fonts")) {
      return "invalid";
    }
    const absPath = path.join(rootDir, relPath);
    const stat = lstatSafe(absPath);
    if (!stat) {
      violations.push({
        kind: "missing_file",
        file: relPath,
        detail: `Missing synced file "${relPath}"; run \`pnpm cli prototype-sync\`.`,
      });
      return "invalid";
    }
    if (stat.isSymbolicLink()) {
      return "invalid";
    }
    if (!stat.isFile()) {
      violations.push({
        kind: "drift",
        file: relPath,
        detail: `Expected regular file at "${relPath}".`,
      });
      return "invalid";
    }
    const actualBytes = fs.readFileSync(absPath);
    if (!actualBytes.equals(expectedBytes)) {
      violations.push({
        kind: "drift",
        file: relPath,
        detail: `File "${relPath}" drifted from source tokens/fonts; run \`pnpm cli prototype-sync\`.`,
      });
      return "invalid";
    }
    return "ok";
  };

  const cssCheckStatus = checkExactFile(PROTOTYPE_TOKENS_REL_PATH, expectedCssBytes);
  const fontSummaries: SyncedFontSummary[] = expectedFonts.map((face) => {
    const relPath = `${PROTOTYPE_FONTS_REL_PREFIX}${face.filename}`;
    const expectedBytes = fs.readFileSync(face.sourcePath);
    const status = checkExactFile(relPath, expectedBytes);
    return {
      path: relPath,
      status,
      bytes: expectedBytes.byteLength,
    };
  });

  const expectedFontRelPaths = new Set(fontSummaries.map((font) => font.path));
  const reportedUnexpectedFiles: string[] = [];
  for (const relPath of walked.regularFiles) {
    if (relPath.startsWith(PROTOTYPE_FONTS_REL_PREFIX) && !expectedFontRelPaths.has(relPath)) {
      reportedUnexpectedFiles.push(relPath);
      violations.push({
        kind: "unexpected_font",
        file: relPath,
        detail: `Unexpected file "${relPath}" in prototype/fonts/; run \`pnpm cli prototype-sync\`.`,
      });
    }
  }
  for (const dirRelPath of walked.directories) {
    if (!dirRelPath.startsWith(PROTOTYPE_FONTS_REL_PREFIX)) continue;
    const prefix = `${dirRelPath}/`;
    if (reportedUnexpectedFiles.some((filePath) => filePath.startsWith(prefix))) continue;
    violations.push({
      kind: "unexpected_font",
      file: dirRelPath,
      detail: `Unexpected directory "${dirRelPath}" in prototype/fonts/; run \`pnpm cli prototype-sync\`.`,
    });
  }

  const scannedFiles: string[] = [];
  for (const relPath of walked.regularFiles) {
    if (
      relPath === PROTOTYPE_TOKENS_REL_PATH ||
      relPath.startsWith(PROTOTYPE_FONTS_REL_PREFIX) ||
      EXEMPT_REFERENCE_HTML_FILES.has(relPath)
    ) {
      continue;
    }
    const ext = path.extname(relPath).toLowerCase();
    if (!SCANNABLE_EXTENSIONS.has(ext)) {
      continue;
    }
    scannedFiles.push(relPath);
    const content = fs.readFileSync(path.join(rootDir, relPath), "utf8");
    violations.push(...scanPrototypeFileContent(relPath, content));
  }

  return {
    mode: "check",
    tokensSource: TOKENS_REL_PATH,
    fontPackage: FONT_PACKAGE_NAME,
    tokensCss: {
      path: PROTOTYPE_TOKENS_REL_PATH,
      status: cssCheckStatus,
      bytes: expectedCssBytes.byteLength,
      variableCount: generated.variableNames.length,
      keyframeCount: generated.keyframeNames.length,
      fontFaceCount: generated.fontFaces.length,
    },
    fonts: fontSummaries,
    removedFonts: [],
    scannedFiles,
    violations,
  };
}
