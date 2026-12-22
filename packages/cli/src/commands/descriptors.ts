import type { CommandMeta } from "../runner.ts";

const AUDIT_USAGE = "pnpm cli audit verify-chain (--file <jsonl> | --enclave-url <url> --token <token>) [--expected-root <hex>] [--json]";
const DR_USAGE = "pnpm cli dr verify-restore --manifest <json> --trusted-key <pem> [--max-rpo-minutes <n>] [--max-rto-minutes <n>] [--json]";
const PRIVACY_USAGE = "pnpm cli privacy crypto-shred --household <id> [--actor <PrivacyOfficer|EnclaveSystem>] [--dry-run | --simulate | --enclave-url <url> --token <token>] [--json]";
const ENCLAVE_USAGE = "pnpm cli enclave (check [--strict] [--enclave-url <url>] | migrate --task <json> [--dry-run]) [--json]";
const COMPANION_USAGE = "pnpm cli companion native --platform <ios|android> [--build] [--json]";
const TOUR_USAGE = "pnpm cli tour --out <empty dir> [--scenes <id,id>] [--json]";
const PROTO_USAGE = "pnpm cli proto (build | check [--shots <dir>]) [--json]";

export const statusMeta = {
  name: "status",
  summary: "Inspect workspace packages, specs, and generated outputs",
  usage: "pnpm cli status [--package <name|path>] [--json]",
  flags: {
    package: {
      kind: "string",
      short: "p",
      description: "Filter to one workspace package by name or relative path",
    },
  },
} as const satisfies CommandMeta;

export const auditMeta = {
  name: "audit",
  summary: "Verify hash-chained HIPAA and SOC 2 WORM audit logs",
  usage: AUDIT_USAGE,
  flags: {
    file: {
      kind: "string",
      short: "f",
      description: "Path to hash-chained audit JSONL file",
    },
    "enclave-url": {
      kind: "string",
      description: "Zone-1 HIPAA enclave HTTPS origin for live audit chain verification",
    },
    token: {
      kind: "string",
      description: "Authenticated enclave bearer token (or GRACE_ENCLAVE_TOKEN env var)",
    },
    "expected-root": {
      kind: "string",
      description: "Expected 64-char SHA-256 Merkle root hex digest",
    },
  },
} as const satisfies CommandMeta;

export const drMeta = {
  name: "dr",
  summary: "Verify signed disaster-recovery restore drill manifests",
  usage: DR_USAGE,
  flags: {
    manifest: {
      kind: "string",
      short: "m",
      description: "Path to signed DR restore drill manifest JSON",
    },
    "trusted-key": {
      kind: "string",
      short: "k",
      description: "Path to external trusted Ed25519 signer public key PEM",
    },
    "max-rpo-minutes": {
      kind: "string",
      description: "Maximum allowed RPO in minutes (default: 15)",
    },
    "max-rto-minutes": {
      kind: "string",
      description: "Maximum allowed RTO in minutes (default: 60)",
    },
  },
} as const satisfies CommandMeta;

export const privacyMeta = {
  name: "privacy",
  summary: "Execute, simulate, or dry-run per-household H-DEK cryptographic shredding",
  usage: PRIVACY_USAGE,
  flags: {
    household: {
      kind: "string",
      description: "Household identifier (positive integer such as 42 or opaque ID such as hh_custom)",
    },
    actor: {
      kind: "string",
      description: "Authorized shredding actor: PrivacyOfficer or EnclaveSystem",
    },
    "dry-run": {
      kind: "boolean",
      description: "Inspect household enclave readiness without destroying H-DEK",
    },
    simulate: {
      kind: "boolean",
      description: "Run an explicit in-memory state-machine simulation without touching live RDS/KMS",
    },
    "enclave-url": {
      kind: "string",
      description: "Zone-1 HIPAA enclave HTTPS origin (or GRACE_ENCLAVE_URL env var)",
    },
    token: {
      kind: "string",
      description: "Authenticated enclave bearer token (or GRACE_ENCLAVE_TOKEN env var)",
    },
  },
} as const satisfies CommandMeta;

export const enclaveMeta = {
  name: "enclave",
  summary: "Check the Zone-1 enclave configuration, or run its schema migration",
  usage: ENCLAVE_USAGE,
  flags: {
    strict: {
      kind: "boolean",
      description: "Exit non-zero if any compliance check fails or any warning is present",
    },
    task: {
      kind: "string",
      description: "File holding `tofu output -json enclave_migrate_run_task`",
    },
    "dry-run": {
      kind: "boolean",
      description: "Validate --task and print what migrate would run, without calling AWS",
    },
    "enclave-url": {
      kind: "string",
      description: "Optional live Zone-1 HIPAA enclave origin to probe /health and verify non-Cloudflare headers",
    },
  },
} as const satisfies CommandMeta;

export const tourMeta = {
  name: "tour",
  summary: "Record asserted video walkthroughs of the tablet and Companion apps built from this checkout",
  usage: TOUR_USAGE,
  flags: {
    out: {
      kind: "string",
      description: "Directory for videos, stills and manifest.json; must be new or empty",
    },
    scenes: {
      kind: "string",
      description: "Comma-separated scene ids to record (default: every scene)",
    },
  },
} as const satisfies CommandMeta;

export const companionMeta = {
  name: "companion",
  summary: "Build the Companion web app, sync it into its iOS or Android project, and optionally compile the native app",
  usage: COMPANION_USAGE,
  flags: {
    platform: {
      kind: "string",
      description: "Native platform to sync: ios or android",
    },
    build: {
      kind: "boolean",
      description: "Also compile the native app (iOS Simulator without signing, or an Android debug APK)",
    },
  },
} as const satisfies CommandMeta;

export const protoMeta = {
  name: "proto",
  summary: "Build the redesign prototype on Camilla's pinned file, or check that it reduces to her bytes and that its Home and journeys work",
  usage: PROTO_USAGE,
  flags: {
    shots: {
      kind: "string",
      description: "check only: save screenshots of Home stops 1 to 7 (8 with ?calling=1) and her Calendar, with the layer on and off, into this directory",
    },
  },
} as const satisfies CommandMeta;
