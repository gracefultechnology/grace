// Knip reads .vibe files through VibeLang's own compiler, which gives it a module's imports and exports without bodies.
// Each exception below names something Knip cannot follow:
//   ignore vendor/**                        git submodules, built and checked upstream
//   tailwindcss (ui, design-system, apps)   resolved by @tailwindcss/vite and the lint plugin from CSS
//   entry *.schema, *.contract              imported by the tests Vibestack writes under .cache/
//   entry test/bombadil.ts                  loaded by Vibestack's explore stage (SPEC.md, "Exploring the page")
//   entry fleet.fixture.ts, webarena.ts     imported by CI workflow scripts and Vitest globalSetup
//   cloud entry worker.vibe, migrate.vibe, enclaveMigrate.vibe  the Worker and migrations that wrangler.jsonc, the migrate script and bundle:enclave name as dist/src/*.js
//   apps @capacitor/android                 the Android host module scripts/android.ts resolves
//   apps openssl                            the system binary test/tls.ts runs for a local TLS certificate
//   apps ffmpeg, ffprobe                    system media binaries scripts/onboarding-voice.ts runs to encode and time the offline voice
//   cli ffmpeg, ffprobe                     system media binaries packages/cli/src/lib/video-media.ts invokes for H.264 showcase recordings
//   cli entry test/{service,mediawiki}-*.ts standalone verification scripts invoked directly by node and Python Browser Use runners
//   site entry public/signup.js           the script the /pilot and /waitlist pages load by its address
import vibelang from "vibelang/knip"

export default {
  compilers: { vibe: vibelang, vibex: vibelang },
  "ignore": [
    "vendor/**"
  ],
  "ignoreExportsUsedInFile": true,
  "workspaces": {
    ".": {
      "entry": [
        "emulators/index.ts",
        "emulators/test/*.test.ts"
      ],
      "project": [
        "emulators/**/*.{ts,tsx,vibe,vibex}"
      ],
      "ignoreDependencies": [
        "jscpd",
        "madge"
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
      "entry": [
        "test/mediawiki-app.ts",
        "test/mediawiki-planner.ts",
        "test/service-episodes.ts",
        "test/service-guide.ts",
        "test/service-listener.ts",
        "test/service-preview.ts",
        "test/service-repeat.ts"
      ],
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
    "apps/app": {
      "entry": [
        "agent/entry.vibe",
        "agent/graceProductPlugin.vibe",
        "test/bombadil.ts",
        "test/drivers/*.ts",
        "test/**/*.test.{ts,tsx,vibe}",
        "src/**/*.{schema,contract}.{ts,vibe}"
      ],
      "project": [
        "agent/**/*.{ts,vibe}",
        "src/**/*.{ts,tsx,vibe,vibex,css}",
        "test/**/*.{ts,tsx,vibe,vibex}"
      ],
      "ignoreDependencies": [
        "tailwindcss",
        "@capacitor/android"
      ],
      "ignoreBinaries": [
        "openssl",
        "ffmpeg",
        "ffprobe"
      ]
    },
    "apps/benchmark": {
      "entry": [
        "test/fleet.fixture.ts",
        "test/webarena.ts",
        "test/**/*.test.ts"
      ]
    },
    "apps/companion": {
      "entry": [
        "test/bombadil.ts",
        "test/drivers/*.ts",
        "test/**/*.test.{ts,tsx,vibe}"
      ],
      "project": [
        "src/**/*.{ts,tsx,vibe,vibex,css}",
        "test/**/*.{ts,tsx,vibe,vibex}"
      ],
      "ignoreDependencies": [
        "tailwindcss"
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
    },
    "apps/site": {
      "entry": [
        "public/signup.js",
        "scripts/*.mjs",
        "test/*.test.mjs"
      ],
      "project": [
        "public/*.js",
        "scripts/**/*.mjs",
        "src/**/*.js",
        "test/**/*.mjs"
      ]
    }
  }
}
