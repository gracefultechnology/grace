import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { promisify } from "node:util";
import { devices, type Device } from "./scenes.ts";

const exec = promisify(execFile);
const COMMAND_TIMEOUT_MS = 900_000;
const compiledPackages = ["shared", "platform", "concierge"] as const;

const contentTypes: Readonly<Record<string, string>> = {
  ".css": "text/css",
  ".html": "text/html",
  ".jpg": "image/jpeg",
  ".js": "text/javascript",
  ".json": "application/json",
  ".mjs": "text/javascript",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

interface Source {
  readonly commit: string;
  readonly branch: string;
  readonly dirty: boolean;
  readonly changes: readonly string[];
  readonly sha256: string;
}

interface Build {
  readonly sha256: string;
  readonly files: number;
}

export interface Provenance {
  readonly source: Source;
  readonly builds: Readonly<Record<Device, Build>>;
  readonly packagesMatchSource: readonly string[];
  readonly notChecked: readonly string[];
}

export interface Site {
  readonly origin: string;
  readonly blocked: Set<string>;
  readonly unserved: Set<string>;
  readonly close: () => Promise<void>;
}

export type Sites = Readonly<Record<Device, Site>>;

interface Workspace {
  readonly rootDir: string;
  readonly outDir: string;
  readonly workDir: string;
  readonly signal: AbortSignal;
}

async function run(cwd: string, command: string, args: readonly string[], signal?: AbortSignal): Promise<string> {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("VITE_") && name !== "VIBELANG_BINARY" && name !== "NODE_OPTIONS"));
  const running = exec(command, args, {
    cwd,
    env: { ...env, NODE_ENV: "production", PATH: `${path.dirname(process.execPath)}${path.delimiter}${env.PATH ?? ""}` },
    maxBuffer: 256 * 1024 * 1024,
    timeout: COMMAND_TIMEOUT_MS,
    ...(signal ? { signal } : {}),
  });
  const closed = new Promise<void>((resolve) => {
    running.child.once("close", () => {
      resolve();
    });
  });
  let output = "";
  running.child.stdout?.on("data", (text: string) => {
    output = (output + text).slice(-4_000);
  });
  try {
    return (await running).stdout;
  } catch (error: unknown) {
    if (running.child.pid !== undefined) await closed;
    throw new Error([error instanceof Error ? error.message : String(error), output.trim()].join("\n"), { cause: error });
  }
}

async function readRepository(dir: string, paths: readonly string[]): Promise<Source> {
  const git = async (...args: readonly string[]) => run(dir, "git", ["--no-optional-locks", ...args]);
  const split = (output: string) => output.split("\0").filter((part) => part !== "");
  const commit = (await git("rev-parse", "HEAD")).trim();
  const status = await git("status", "--porcelain=v1", "-z", "--untracked-files=all", "--ignore-submodules=none", ...paths);
  const hash = createHash("sha256").update(commit).update(status).update(await git("diff", "HEAD", "--no-ext-diff", "--no-textconv", "--full-index", ...paths));
  for (const name of split(await git("ls-files", "-z", "--others", "--exclude-standard", ...paths))) {
    const file = path.join(dir, name);
    try {
      hash.update(fs.readlinkSync(file));
      continue;
    } catch (error: unknown) {
      if (!(error instanceof Error) || !("code" in error) || error.code !== "EINVAL") continue;
    }
    let fd: number;
    try {
      fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    } catch {
      continue;
    }
    try {
      if (fs.fstatSync(fd).isFile()) hash.update(fs.readFileSync(fd));
    } finally {
      fs.closeSync(fd);
    }
  }
  const changes = [...split(status)];
  for (const entry of split(await git("ls-files", "-z", "--stage"))) {
    if (!entry.startsWith("160000 ")) continue;
    const name = entry.slice(entry.indexOf("\t") + 1);
    if (!fs.existsSync(path.join(dir, name, ".git"))) continue;
    const inner = await readRepository(path.join(dir, name), []);
    hash.update(inner.sha256);
    changes.push(...inner.changes.map((change) => `${name}: ${change}`));
  }
  return {
    commit,
    branch: (await git("rev-parse", "--abbrev-ref", "HEAD")).trim(),
    dirty: changes.length > 0,
    changes,
    sha256: hash.digest("hex"),
  };
}

export async function readSource(rootDir: string, outDir: string): Promise<Source> {
  const inside = path.relative(rootDir, outDir);
  const outside = inside === ".." || inside.startsWith(`..${path.sep}`) || path.isAbsolute(inside);
  return readRepository(rootDir, outside ? [] : ["--", ".", `:(exclude,literal)${inside}`]);
}

function listFiles(dir: string): readonly string[] {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)))
    .sort();
}

const generatedInputs = [
  ...compiledPackages.flatMap((name) => [`packages/${name}/dist`, `packages/${name}/gen`]),
  "packages/design-system/generated",
  "apps/app/gen",
  "apps/companion/gen",
];

function readGenerated(rootDir: string): string {
  const hash = createHash("sha256");
  for (const name of generatedInputs) {
    const dir = path.join(rootDir, name);
    const files = fs.existsSync(dir) ? listFiles(dir) : [];
    if (files.length === 0) throw new Error(`${name} is missing, but the apps are built from it; run "pnpm install" and "pnpm --filter @repo/app build" first`);
    for (const file of files) hash.update(`${name}/${file}\0`).update(fs.readFileSync(path.join(dir, file)));
  }
  return hash.digest("hex");
}

async function requireCurrentPackage(name: (typeof compiledPackages)[number], { rootDir, workDir, signal }: Workspace): Promise<void> {
  const dir = path.join(rootDir, "packages", name);
  const fresh = path.join(workDir, "packages", name);
  await run(dir, path.join(dir, "node_modules/.bin/vibelang"), ["-p", "tsconfig.build.json", "--outDir", fresh], signal);
  const stale = listFiles(fresh).find((file) => {
    const built = path.join(dir, "dist", file);
    return !fs.existsSync(built) || !fs.readFileSync(built).equals(fs.readFileSync(path.join(fresh, file)));
  });
  if (stale !== undefined) {
    throw new Error(`packages/${name}/dist is out of date (${stale}); rebuild it with "pnpm --filter @repo/${name} build"`);
  }
}

async function buildApp(device: Device, { rootDir, workDir, signal }: Workspace): Promise<ReadonlyMap<string, Buffer>> {
  const dir = path.join(rootDir, devices[device].app);
  const settings = fs.readdirSync(dir).find((name) => name.startsWith(".env"));
  if (settings !== undefined) throw new Error(`${devices[device].app}/${settings} would change the recorded build; move it aside first`);
  const built = path.join(workDir, device);
  await run(dir, process.execPath, [path.join(dir, "node_modules/vite/bin/vite.js"), "build", "--configLoader", "native", "--outDir", built, "--emptyOutDir"], signal);
  return new Map(listFiles(built).map((file) => [`/${file.split(path.sep).join("/")}`, fs.readFileSync(path.join(built, file))]));
}

function digest(files: ReadonlyMap<string, Buffer>): Build {
  const hash = createHash("sha256");
  for (const [name, bytes] of files) hash.update(`${name}\0${String(bytes.length)}\0`).update(bytes);
  return { sha256: hash.digest("hex"), files: files.size };
}

export async function serve(files: ReadonlyMap<string, Buffer>): Promise<Site> {
  const blocked = new Set<string>();
  const unserved = new Set<string>();
  let origin = "";
  const server = http.createServer((request, response) => {
    const url = URL.parse(request.url ?? "");
    const name = url?.pathname === "/" ? "/index.html" : url?.pathname;
    const bytes = url?.origin === origin && name !== undefined ? files.get(name) : undefined;
    if (bytes && name !== undefined) {
      response.writeHead(200, { "content-type": contentTypes[path.extname(name)] ?? "application/octet-stream" }).end(bytes);
      return;
    }
    if (url) (url.origin === origin ? unserved : blocked).add(`${request.method ?? "GET"} ${url.href}`);
    response.writeHead(404).end();
  });
  server.on("connect", (request, socket) => {
    blocked.add(`a connection to ${request.url ?? "an unknown address"}`);
    socket.destroy();
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject).listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("the tour server has no port");
  origin = `http://127.0.0.1:${String(address.port)}`;
  return {
    origin,
    blocked,
    unserved,
    close: () => new Promise((resolve) => {
      server.close(() => {
        resolve();
      });
      server.closeAllConnections();
    }),
  };
}

export async function buildApps(workspace: Workspace, report: (line: string) => void): Promise<{
  readonly provenance: Provenance;
  readonly serveAll: () => Promise<Sites>;
}> {
  const { rootDir, outDir } = workspace;
  const source = await readSource(rootDir, outDir);
  const generated = readGenerated(rootDir);
  for (const name of compiledPackages) {
    report(`Checking packages/${name}/dist against its source`);
    await requireCurrentPackage(name, workspace);
  }
  report("Building the tablet app");
  const tablet = await buildApp("tablet", workspace);
  report("Building the Companion app");
  const companion = await buildApp("companion", workspace);
  if (readGenerated(rootDir) !== generated || (await readSource(rootDir, outDir)).sha256 !== source.sha256) {
    throw new Error("the checkout changed while the apps were being built; run the tour again");
  }
  return {
    provenance: {
      source,
      builds: { tablet: digest(tablet), companion: digest(companion) },
      packagesMatchSource: compiledPackages.map((name) => `packages/${name}`),
      notChecked: ["gen/ against spec/", "packages/design-system generated files against their sources", "vendor/eliza generated and built files", "installed dependencies against pnpm-lock.yaml"],
    },
    serveAll: async () => {
      const served = await serve(tablet);
      try {
        return { tablet: served, companion: await serve(companion) };
      } catch (error: unknown) {
        await served.close();
        throw error;
      }
    },
  };
}
