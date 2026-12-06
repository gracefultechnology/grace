import js from "@eslint/js"
import react from "@eslint-react/eslint-plugin"
import tailwind from "eslint-plugin-better-tailwindcss"
import boundaries from "eslint-plugin-boundaries"
import reactHooks from "eslint-plugin-react-hooks"
import refresh from "eslint-plugin-react-refresh"
import tseslint from "typescript-eslint"
import vibelang from "vibelang/eslint"
import { STACK_IMPORT_PATTERNS, vibestackConfig } from "./vibestack/eslint.ts"

const monorepo = 'CONTRIBUTING.md, "The monorepo"'
const noReact = { patterns: [...STACK_IMPORT_PATTERNS, { regex: "^react(?:-dom)?(?:/|$)", message: `Tool and domain code does not import React: ${monorepo}.` }] }
const untyped = ["*.{js,ts}", "**/.storybook/**", "**/deploy/**", "**/alchemy.run.ts", "packages/design-system/**", "vibestack/design/test/**", "vibestack/stories/test/**"]
const tsx = ["packages/ui/**/*.{ts,tsx}", "apps/**/*.{ts,tsx}", "vibestack/studio/src/page/**/*.{ts,tsx}"]
const own = ["apps/**", "packages/**"]
const commented = {
  "apps/app/src/app.vibe": 8,
  "apps/app/src/google.vibe": 1,
  "apps/app/src/providers.vibe": 1,
  "apps/app/src/surfacePlugin.ts": 6,
  "apps/app/test/app.browser.test.tsx": 50,
  "packages/ui/src/icons.tsx": 12,
  "packages/ui/src/lib/facts.tsx": 1,
  "packages/ui/vite.config.ts": 1,
  "packages/ui/vitest.config.ts": 1,
}
const scheduled = {
  "apps/app/scripts/android.ts": 1,
  "apps/app/src/page.vibe": 1,
  "apps/app/test/speech.browser.test.tsx": 3,
}
const loose = Object.fromEntries(["no-explicit-any", "no-unsafe-argument", "no-unsafe-assignment", "no-unsafe-call", "no-unsafe-member-access", "no-unsafe-return"].map((rule) => [`@typescript-eslint/${rule}`, "off"]))

export default vibestackConfig({
  root: import.meta.dirname,
  design: "packages/design-system",
  uiPackage: "packages/ui",
  tsx,
  own,
  untyped,
  ignores: ["!vibestack/gen/", "**/test/fixture/", "**/test/fixtures/", "prototype/", "vendor/", "apps/app/artifacts/", "apps/companion/ios/", "apps/companion/android/", "vibestack/examples/", "vibestack/fixtures/", ".worktrees/"],
  commented,
  scheduled,
  plugins: { js, tseslint, vibelang, react, reactHooks, refresh, tailwind },
  extra: [
    {
      plugins: { boundaries },
      settings: {
        "boundaries/elements": [
          { type: "upstream", pattern: "vendor/eliza/**", partialMatch: false },
          { type: "package", pattern: ["packages/*", "apps/*"], capture: ["name"] },
          { type: "studio", pattern: "vibestack/studio" },
          { type: "tool", pattern: "vibestack" },
          { type: "emulators", pattern: "emulators/**", partialMatch: false },
        ],
      },
      rules: {
        "boundaries/dependencies": ["error", {
          default: "disallow",
          policies: [
            { from: { element: { type: "package" } }, allow: { to: { element: { type: "package", captured: { name: "{{ from.element.captured.name }}" } } } } },
            { from: { element: { type: "package", captured: { name: "app" } } }, allow: { to: { element: { type: "upstream" } } } },
            { from: { element: { types: ["tool", "studio"] } }, allow: { to: { element: { types: ["tool", "studio"] } } } },
            { from: { element: { type: "emulators" } }, allow: { to: { element: { types: ["emulators", "tool"] } } } },
          ],
        }],
        "boundaries/no-unknown-dependencies": "error",
      },
    },
    { files: ["vibestack/selftest.ts", "vibestack/selftests/**"], rules: { "max-lines-per-function": "off" } },
    {
      files: ["vibestack/**"],
      ignores: ["**/*.tsx"],
      rules: {
        ...loose,
        "@typescript-eslint/no-unnecessary-type-assertion": "off",
        "@typescript-eslint/no-redundant-type-constituents": "off",
        "@typescript-eslint/no-unsafe-enum-comparison": "off",
        "@typescript-eslint/prefer-promise-reject-errors": "off",
        "@typescript-eslint/unbound-method": "off",
        "@typescript-eslint/no-base-to-string": "off",
      },
    },
    {
      files: ["vibestack/**"],
      ignores: ["vibestack/studio/src/page/**"],
      rules: { "no-restricted-imports": ["error", noReact] },
    },
    ...(Array.isArray(refresh.configs.vite) ? refresh.configs.vite : [refresh.configs.vite]).map((entry) => ({
      ...entry,
      files: ["vibestack/studio/src/page/**/*.tsx"],
    })),
    {
      files: ["apps/app/src/**/*.{vibe,ts}"],
      rules: { "no-restricted-syntax": ["error", ...["Literal[value=/\\bMargaret\\b/]", "TemplateElement[value.raw=/\\bMargaret\\b/]"].map((selector) => ({ selector, message: "What Grace is told names the person, never a fixed name." }))] },
    },
  ],
})
