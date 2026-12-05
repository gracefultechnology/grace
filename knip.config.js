// Knip reads .vibe files through VibeLang's own compiler, which gives it a module's imports and exports without bodies.
// Each exception below names something Knip cannot follow:
//   ignore vibestack/examples/**            standalone projects with their own install, outside the workspace
//   ignore vendor/**                        git submodules, built and checked upstream
//   ignore **/test/fixtures/**              inputs the tools' tests read as text, never imported
//   ignoreIssues server.vibe exports        AGENTS is used in its own file, in a body ignoreExportsUsedInFile cannot see
//   root @informalsystems/quint, lemmascript  run as executables by vibestack/units.ts and vibestack/prove.ts
//   root @vitest/browser                    loaded by Vitest's browser mode, beside @vitest/browser-playwright
//   root @repo/design-system                read as files by vibestack/design/test/design.test.ts
//   tailwindcss (ui, design-system, studio, apps)  resolved by @tailwindcss/vite and the lint plugin from CSS
//   entry *.schema, *.contract              imported by the tests vibestack/testing/generate.ts writes under .cache/
//   cloud entry worker.vibe, migrate.vibe, enclaveMigrate.vibe  the Worker and migrations that wrangler.jsonc, the migrate script and bundle:enclave name as dist/src/*.js
//   apps @capacitor/android                 the Android host module scripts/android.ts resolves
//   companion @capacitor/camera             the native module `cap sync` links into apps/companion/android and apps/companion/ios
//   apps openssl                            the system binary test/tls.ts runs for a local TLS certificate
//   cli ffmpeg, ffprobe                     system media binaries packages/cli/src/lib/video-media.ts invokes for H.264 showcase recordings
//   design-system eslint, eslint-plugin-better-tailwindcss, typescript-eslint  loaded by name in vibestack/design/test/design.test.ts
import vibelang from "vibelang/knip"

export default {
  compilers: { vibe: vibelang, vibex: vibelang },
  "ignore": [
    "vibestack/examples/**",
    "vendor/**",
    "**/test/fixtures/**"
  ],
  "ignoreExportsUsedInFile": true,
  "ignoreIssues": {
    "vibestack/config.ts": ["exports"],
    "vibestack/studio/src/server.vibe": ["exports"]
  },
  "workspaces": {
    ".": {
      "entry": [
        "vibestack/machine.ts",
        "vibestack/lsc-worker.ts",
        "vibestack/conform-worker.ts",
        "vibestack/memory-preload.ts",
        "vibestack/remote/box.ts",
        "vibestack/design/cli.ts",
        "vibestack/stories/cli.ts",
        "vibestack/{emulate,qa}/index.ts",
        "emulators/index.ts",
        "emulators/test/*.test.ts",
        "vibestack/remote-cache.ts",
        "vibestack/*/test/*.test.ts",
        "vibestack/testing/test/fixture/*/src/*.{schema,contract}.{ts,vibe}"
      ],
      "project": [
        "vibestack/**/*.{ts,tsx,vibe,vibex}",
        "emulators/**/*.{ts,tsx}",
        "!vibestack/studio/**"
      ],
      "ignoreDependencies": [
        "@repo/design-system",
        "@vitest/browser",
        "jscpd",
        "madge"
      ],
      "ignoreBinaries": [
        "boat",
        "forge",
        "ruff",
        "semgrep",
        "systemd-run",
        "xz"
      ]
    },
    "packages/ui": {
      "entry": [
        "src/**/*.{meta,stories}.tsx"
      ],
      "project": [
        "**/*.{ts,tsx,vibe,vibex,css}"
      ],
      "ignoreDependencies": [
        "tailwindcss"
      ]
    },
    "packages/design-system": {
      "ignoreDependencies": [
        "eslint",
        "eslint-plugin-better-tailwindcss",
        "tailwindcss",
        "typescript-eslint"
      ]
    },
    "packages/cli": {
      "project": [
        "src/**/*.{ts,vibe,vibex}",
        "test/**/*.{ts,vibe,vibex}"
      ],
      "ignoreBinaries": [
        "ffmpeg",
        "ffprobe"
      ]
    },
    "packages/shared": {
      "entry": [
        "src/index.vibe",
        "src/browser.vibe",
        "test/drivers/*.ts",
        "test/**/*.test.{ts,vibe}"
      ],
      "project": [
        "src/**/*.{ts,vibe,vibex}",
        "test/**/*.{ts,vibe,vibex}"
      ]
    },
    "packages/platform": {
      "entry": [
        "src/index.vibe",
        "test/drivers/*.ts",
        "test/**/*.test.{ts,vibe}"
      ],
      "project": [
        "src/**/*.{ts,vibe,vibex}",
        "test/**/*.{ts,vibe,vibex}"
      ]
    },
    "packages/concierge": {
      "entry": [
        "src/index.vibe",
        "test/drivers/*.ts",
        "test/**/*.test.{ts,vibe}"
      ],
      "project": [
        "src/**/*.{ts,vibe,vibex}",
        "test/**/*.{ts,vibe,vibex}"
      ]
    },
    "vibestack/studio": {
      "entry": [
        "src/main.vibe",
        "src/project.ts",
        "src/doc.ts"
      ],
      "project": [
        "src/**/*.{ts,tsx,vibe,vibex,css}",
        "test/**/*.{ts,tsx,vibe,vibex}"
      ],
      "ignoreDependencies": [
        "tailwindcss",
        "vibestack"
      ]
    },
    "apps/app": {
      "entry": [
        "test/drivers/*.ts",
        "test/**/*.test.{ts,tsx,vibe}",
        "src/**/*.{schema,contract}.{ts,vibe}"
      ],
      "project": [
        "src/**/*.{ts,tsx,vibe,vibex,css}",
        "test/**/*.{ts,tsx,vibe,vibex}"
      ],
      "ignoreDependencies": [
        "tailwindcss",
        "@capacitor/android"
      ],
      "ignoreBinaries": [
        "openssl"
      ]
    },
    "apps/benchmark": {
      "entry": [
        "test/**/*.test.ts"
      ]
    },
    "apps/companion": {
      "entry": [
        "test/drivers/*.ts",
        "test/**/*.test.{ts,tsx,vibe}"
      ],
      "project": [
        "src/**/*.{ts,tsx,vibe,vibex,css}",
        "test/**/*.{ts,tsx,vibe,vibex}"
      ],
      "ignoreDependencies": [
        "tailwindcss",
        "@capacitor/camera"
      ]
    },
    "apps/cloud": {
      "entry": [
        "alchemy.run.ts",
        "deploy/**/*.test.{ts,vibe}",
        "src/{worker,migrate,enclaveMigrate}.vibe",
        "test/drivers/*.ts",
        "test/**/*.test.{ts,vibe}"
      ],
      "project": [
        "deploy/**/*.{ts,vibe}",
        "src/**/*.{ts,vibe,vibex}",
        "test/**/*.{ts,vibe,vibex}"
      ],
      "ignoreBinaries": [
        "pg_config",
        "redis-cli",
        "redis-server"
      ]
    }
  }
}
