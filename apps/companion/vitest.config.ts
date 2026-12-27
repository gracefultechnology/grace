import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";
import { project } from "vibestack/testing/vitest";

const OPTIMIZED_EFFECT_SUBPATHS = [
  "effect/Deferred",
  "effect/Duration",
  "effect/FiberHandle",
  "effect/Option",
  "effect/Schema",
  "effect/http/FetchHttpClient",
  "effect/http/HttpClient",
  "effect/http/HttpClientRequest",
];

const companionProject = project({
  root: import.meta.dirname,
  plugins: [tailwindcss()],
});

export default defineConfig(async (modeEnv) => {
  const resolved = typeof companionProject === "function" ? await companionProject(modeEnv) : await companionProject;
  const existingProjects = resolved.test?.projects ?? [];
  const projects = existingProjects.map((projectItem) => {
    if (typeof projectItem !== "object" || !("test" in projectItem) || !projectItem.test?.browser) {
      return projectItem;
    }
    const existingInclude = projectItem.optimizeDeps?.include ?? [];
    return {
      ...projectItem,
      optimizeDeps: {
        ...projectItem.optimizeDeps,
        include: [...existingInclude, ...OPTIMIZED_EFFECT_SUBPATHS, "uqr"],
      },
    };
  });
  return {
    ...resolved,
    resolve: {
      ...resolved.resolve,
      dedupe: [...(resolved.resolve?.dedupe ?? []), "effect", "vibelang-runtime", "react", "react-dom"],
    },
    test: { ...resolved.test, projects },
  };
});
