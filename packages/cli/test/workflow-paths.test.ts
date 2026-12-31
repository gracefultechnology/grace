import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
type Manifest = { name: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
const manifest = (directory: string) => JSON.parse(read(`${directory}/package.json`)) as Manifest;

function directoriesByName(pattern: string) {
  return new Map(globSync(pattern, { cwd: root }).map((file) => {
    const directory = path.dirname(file);
    return [manifest(directory).name, directory] as const;
  }));
}

function reachable(start: readonly string[], known: ReadonlyMap<string, string>) {
  const found = new Set(start);
  for (const directory of found) {
    for (const name of Object.keys(manifest(directory).dependencies ?? {})) {
      const dependency = known.get(name);
      if (dependency !== undefined) found.add(dependency);
    }
  }
  return [...found].sort();
}

const uncovered = (files: readonly string[], globs: readonly string[]) =>
  files.filter((file) => !globs.some((glob) => path.matchesGlob(file, glob)));

function workflowPaths(name: string) {
  const list = /^ {4}paths:.*\n((?: {6}- .*\n)+)/m.exec(read(`.github/workflows/${name}.yml`))?.[1] ?? "";
  return [...list.matchAll(/- "?([^"\n]+)"?/g)].map((match) => match[1] ?? "");
}

test.each([
  ["deploy-cloud", ["apps/cloud", "apps/app"]],
  ["android", ["apps/app"]],
])("%s runs when anything its applications are built from changes", (workflow, applications) => {
  const directories = reachable(applications, directoriesByName("{apps,packages}/*/package.json"));
  expect(directories).toContain("packages/concierge");
  const files = [
    ...directories.map((directory) => `${directory}/src/index.ts`),
    "spec/index.md", "package.json", "tsconfig.base.json", ".nvmrc", ".github/actions/setup/action.yml",
  ];
  expect(uncovered(files, workflowPaths(workflow))).toEqual([]);
});

test("the application's cached checks are renewed when any Eliza package it uses changes", () => {
  const known = directoriesByName("vendor/eliza/packages/{agent,cloud,core,os}*/package.json");
  const sources = globSync("apps/app/{agent,scripts,src,test}/**/*.{ts,tsx,vibe}", { cwd: root, withFileTypes: true })
    .filter((entry) => entry.isFile()).map((entry) => readFileSync(path.join(entry.parentPath, entry.name), "utf8")).join("\n");
  const imported = [...sources.matchAll(/vendor\/eliza\/packages\/[a-z-]+/g)].map((match) => match[0]);
  const linked = Object.keys(manifest("apps/app").dependencies ?? {}).flatMap((name) => known.get(name) ?? []);
  const used = reachable([...linked, ...imported], known);
  expect(used).toContain("vendor/eliza/packages/core-node");
  const { tasks } = JSON.parse(read("turbo.json")) as { tasks: Record<string, { inputs: string[] }> };
  const inputs = ["@repo/app#gen", "//#gen:eliza"].flatMap((task) => tasks[task]?.inputs ?? [])
    .map((input) => input.replace("$TURBO_ROOT$/", ""));
  expect(uncovered(used.flatMap((directory) => [`${directory}/package.json`, `${directory}/src/index.vibe`]), inputs)).toEqual([]);
});
