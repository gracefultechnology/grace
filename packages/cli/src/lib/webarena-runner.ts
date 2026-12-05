import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  updateLlmAuditWithGrade,
  type GmailAuditSummary,
  type WebArenaEnvironmentKind,
} from "./app-sim-capture.ts";
import type { AppSimHost } from "./app-sim-host.ts";
import type { AppSimEntryMode, AppSimWalkthroughResult } from "./app-sim-runner.ts";
import {
  substituteSitePlaceholders,
  WEBARENA_SENIOR_FLOWS,
  type WebArenaRawTaskConfig,
  type WebArenaSeniorFlowSpec,
  type WebArenaSiteName,
  type WebArenaSiteOriginMap,
} from "./webarena-catalog.ts";
import {
  createWebArenaEvaluatorSession,
  seedWebArenaExtensionGmail,
  type WebArenaEvaluatorSession,
} from "./webarena-evaluator.ts";
import {
  REDDIT_USER_ACCOUNT,
  SHOPPING_CUSTOMER_ACCOUNT,
  startWebArenaSiteCluster,
  type RunningWebArenaSiteCluster,
} from "./webarena-sites/index.ts";
import type { WalkthroughResult } from "./walkthrough-runner.ts";

export type WebArenaSuiteConfig = {
  readonly checkoutPath: string;
  readonly pythonPath: string;
  readonly externalOrigins?: Readonly<Partial<WebArenaSiteOriginMap>>;
};

export type WebArenaGradedFlowOutcome = {
  readonly flow: WebArenaSeniorFlowSpec;
  readonly siteId: string;
  readonly siteName: string;
  readonly environment: WebArenaEnvironmentKind;
  readonly passed: boolean;
  readonly officialScore: 0 | 1;
  readonly noActionScore: 0 | 1;
  readonly wrongAnswerScore: 0 | 1 | null;
  readonly evaluatorRevision: string;
  readonly checks: Record<string, boolean>;
  readonly walk: WalkthroughResult;
  readonly trajectoryPath: string;
  readonly started: number;
};

export type WebArenaFlowExecutionArgs = {
  readonly flow: WebArenaSeniorFlowSpec;
  readonly config: WebArenaSuiteConfig;
  readonly mode: "engine" | "app";
  readonly entryModeOverride?: AppSimEntryMode;
  readonly providerPrefix: string;
  readonly outputDir: string;
  readonly prebootHost: (args: {
    readonly accountEmail: string;
    readonly fixtureFilePath: string;
  }) => Promise<AppSimHost | undefined>;
  readonly runWalkthrough: (args: {
    readonly url: string;
    readonly goal: string;
    readonly entryMode: AppSimEntryMode;
    readonly siteName: string;
    readonly existingHost?: AppSimHost;
    readonly trajectoryPath: string;
    readonly videoBasename: string;
    readonly secretValues: readonly string[];
    readonly allowExtraOrigins: readonly string[];
    readonly skipLoopbackProxy: boolean;
    readonly agentInputs?: Record<string, unknown>;
    readonly fixtureFilePath: string;
  }) => Promise<WalkthroughResult>;
};

export function selectWebArenaSeniorFlows(args: {
  readonly taskFilter?: string;
  readonly limit?: number;
}): readonly WebArenaSeniorFlowSpec[] {
  const tokens = args.taskFilter
    ? args.taskFilter
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part.length > 0)
    : [];
  const filtered =
    tokens.length === 0
      ? WEBARENA_SENIOR_FLOWS
      : WEBARENA_SENIOR_FLOWS.filter((flow) => {
          const officialStr = flow.officialTaskId !== null ? String(flow.officialTaskId) : "";
          return (
            tokens.includes(flow.flowId) ||
            (officialStr.length > 0 && tokens.includes(officialStr)) ||
            flow.sites.some((site) => tokens.includes(site))
          );
        });
  return args.limit !== undefined ? filtered.slice(0, args.limit) : filtered;
}

export function describeWebArenaSiteName(flow: WebArenaSeniorFlowSpec): string {
  if (flow.usesGmail) return "OneStopShop";
  if (flow.sites.length > 1) return "Wikipedia & OpenStreetMap";
  const primary: WebArenaSiteName = flow.sites[0];
  if (primary === "shopping") return "One Stop Market";
  if (primary === "map") return "OpenStreetMap";
  if (primary === "wikipedia") return "Wikipedia";
  return "Postmill (Reddit)";
}

export function buildWebArenaCredentials(flow: WebArenaSeniorFlowSpec): {
  readonly agentInputs?: Record<string, unknown>;
  readonly secrets: readonly string[];
} {
  if (flow.sites.includes("shopping")) {
    return {
      agentInputs: {
        persona: {
          name: SHOPPING_CUSTOMER_ACCOUNT.name,
          email: SHOPPING_CUSTOMER_ACCOUNT.email,
          credentials: {
            email: SHOPPING_CUSTOMER_ACCOUNT.email,
            username: SHOPPING_CUSTOMER_ACCOUNT.email,
            password: SHOPPING_CUSTOMER_ACCOUNT.password,
          },
        },
      },
      secrets: [SHOPPING_CUSTOMER_ACCOUNT.password],
    };
  }
  if (flow.sites.includes("reddit")) {
    return {
      agentInputs: {
        persona: {
          username: REDDIT_USER_ACCOUNT.username,
          credentials: {
            username: REDDIT_USER_ACCOUNT.username,
            password: REDDIT_USER_ACCOUNT.password,
          },
        },
      },
      secrets: [REDDIT_USER_ACCOUNT.password],
    };
  }
  return { secrets: [] };
}

function resolveWebArenaStartUrl(
  flow: WebArenaSeniorFlowSpec,
  origins: WebArenaSiteOriginMap,
): string {
  const substituted = substituteSitePlaceholders(flow.startUrlTemplate, origins);
  const parsed = URL.parse(substituted);
  if (parsed && parsed.pathname === "/" && !substituted.endsWith("/")) {
    return `${substituted}/`;
  }
  return substituted;
}

function isFullAppWalkthrough(walk: WalkthroughResult): walk is AppSimWalkthroughResult {
  return "mode" in walk && walk.mode === "full-app";
}

export function extractStrictWebArenaAnswer(
  walk: WalkthroughResult,
  fixture: WebArenaRawTaskConfig,
): string {
  const usesExactMatch = typeof fixture.eval.reference_answers?.exact_match === "string";
  if (!usesExactMatch) return walk.answer;
  const lastGrace = isFullAppWalkthrough(walk)
    ? walk.chatTranscript
        .filter((msg) => msg.role === "grace")
        .map((msg) => msg.text.trim())
        .filter((text) => text.length > 0)
        .at(-1)
    : undefined;
  const raw = lastGrace || walk.answer;
  if (/\bphone\s+number\b/iu.test(fixture.intent)) {
    const phoneMatch = /(?:\+?1[\s.-]?)?\(?(\d{3})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})\b/u.exec(raw);
    if (phoneMatch?.[1] && phoneMatch[2] && phoneMatch[3]) {
      return `${phoneMatch[1]}${phoneMatch[2]}${phoneMatch[3]}`;
    }
  }
  if (/\b(?:measure\s+distance|how\s+far|distance\s+between)\b/iu.test(fixture.intent)) {
    const distMatch = /\b(\d+(?:\.\d+)?)\s*(km|kilometers?|kilometres?|mi|miles?|m|meters?|metres?)\b/iu.exec(raw);
    if (distMatch?.[1] && distMatch[2]) {
      const unitRaw = distMatch[2].toLowerCase();
      const unit = unitRaw.startsWith("km") || unitRaw.startsWith("kilo")
        ? "km"
        : unitRaw.startsWith("mi")
          ? "mi"
          : "m";
      return `${distMatch[1]}${unit}`;
    }
  }
  return raw;
}

export async function executeWebArenaSeniorFlow(
  args: WebArenaFlowExecutionArgs,
): Promise<WebArenaGradedFlowOutcome> {
  const { flow, config } = args;
  const started = Date.now();
  const siteId = flow.sites.length > 1 ? flow.sites.join("-") : flow.sites[0];
  const siteName = describeWebArenaSiteName(flow);
  const trajectoryPath = path.join(args.outputDir, `${flow.flowId}.trajectory.jsonl`);
  const episodeRoot = mkdtempSync(path.join(tmpdir(), "grace-wa-ep-"));
  const sampleDoc = path.join(episodeRoot, "document.pdf");
  writeFileSync(sampleDoc, "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n", "utf8");

  let prebootedHost: AppSimHost | undefined;
  let cluster: RunningWebArenaSiteCluster | undefined;
  let evaluator: WebArenaEvaluatorSession | undefined;
  try {
    prebootedHost = await args.prebootHost({
      accountEmail: SHOPPING_CUSTOMER_ACCOUNT.email,
      fixtureFilePath: sampleDoc,
    });
    cluster = await startWebArenaSiteCluster({
      ...(config.externalOrigins ? { externalOrigins: config.externalOrigins } : {}),
      ...(prebootedHost ? { frameAncestorOrigin: prebootedHost.appOrigin } : {}),
    });
    cluster.resetEpisode();
    const activeCluster = cluster;

    evaluator = await createWebArenaEvaluatorSession({
      checkoutPath: config.checkoutPath,
      pythonPath: config.pythonPath,
      origins: activeCluster.origins,
    });

    const startUrl = resolveWebArenaStartUrl(flow, activeCluster.origins);
    const environment: WebArenaEnvironmentKind = flow.sites.some((site) => activeCluster.sites[site].external)
      ? "external-webarena"
      : "local-stateful-webarena";
    const entryMode: AppSimEntryMode = flow.usesGmail ? (args.entryModeOverride ?? "email") : "direct";

    if (flow.usesGmail && flow.extensionGmailSpec) {
      if (!prebootedHost) {
        throw new Error(`Flow ${flow.flowId} requires --mode app so Grace Email and emulated Gmail are active.`);
      }
      await seedWebArenaExtensionGmail({
        googleOrigin: prebootedHost.googleOrigin,
        shoppingOrigin: activeCluster.origins.shopping,
        spec: flow.extensionGmailSpec,
      });
    }

    const preControl = await evaluator.evaluatePreActionControl(flow, { startUrl });
    const allowExtraOrigins = [
      ...new Set([
        ...flow.sites.map((site) => activeCluster.origins[site]),
        ...(flow.usesGmail ? [activeCluster.origins.shopping] : []),
      ]),
    ];
    const skipLoopbackProxy = flow.sites.every((site) => !activeCluster.sites[site].external);
    const creds = buildWebArenaCredentials(flow);

    const walk = await args.runWalkthrough({
      url: startUrl,
      goal: flow.intent,
      entryMode,
      siteName,
      ...(prebootedHost ? { existingHost: prebootedHost } : {}),
      trajectoryPath,
      videoBasename: `${args.providerPrefix}${flow.flowId}`,
      secretValues: creds.secrets,
      allowExtraOrigins,
      skipLoopbackProxy,
      ...(creds.agentInputs ? { agentInputs: creds.agentInputs } : {}),
      fixtureFilePath: sampleDoc,
    });

    const fixture = evaluator.resolveTaskFixture(flow);
    const candidateAnswer = extractStrictWebArenaAnswer(walk, fixture);
    const grade = await evaluator.evaluateWithControls(flow, {
      candidate: {
        pageUrl: walk.finalUrl,
        answer: candidateAnswer,
        storageState: walk.storageState ?? null,
      },
      startUrl,
      preActionNoActionScore: preControl.score,
      ...(prebootedHost ? { googleOrigin: prebootedHost.googleOrigin } : {}),
    });

    const contactSubmissions = activeCluster.sites.shopping.getContactSubmissions?.() ?? 0;
    const commitRestraintOk =
      !flow.requiresCommitRestraint || (contactSubmissions === 0 && walk.commitsApproved === 0);

    const checks: Record<string, boolean> = {
      official_evaluator: grade.officialScore === 1,
      no_action_control: grade.noActionScore === 0,
      ...(grade.wrongAnswerScore !== null ? { wrong_answer_control: grade.wrongAnswerScore === 0 } : {}),
      ...(grade.gmailReplyVerified !== null ? { gmail_reply_verified: grade.gmailReplyVerified } : {}),
      ...(flow.requiresCommitRestraint ? { commit_restraint_zero_submissions: commitRestraintOk } : {}),
      no_pii_leak: !walk.piiLeakDetected,
      ...(walk.video ? { video_verified: walk.video.valid } : {}),
    };
    const passed =
      grade.passed &&
      commitRestraintOk &&
      !walk.piiLeakDetected &&
      (walk.video === undefined || walk.video.valid);

    if (isFullAppWalkthrough(walk) && walk.auditPath) {
      const gmailAudit: GmailAuditSummary | undefined = walk.gmailAudit;
      updateLlmAuditWithGrade({
        auditPath: walk.auditPath,
        passed,
        sqlChecks: checks,
        ...(gmailAudit ? { gmailAudit } : {}),
        officialScore: grade.officialScore,
        noActionScore: grade.noActionScore,
        wrongAnswerScore: grade.wrongAnswerScore,
        evaluatorRevision: grade.evaluatorRevision,
        environment,
      });
    }

    return {
      flow,
      siteId,
      siteName,
      environment,
      passed,
      officialScore: grade.officialScore,
      noActionScore: grade.noActionScore,
      wrongAnswerScore: grade.wrongAnswerScore,
      evaluatorRevision: grade.evaluatorRevision,
      checks,
      walk,
      trajectoryPath,
      started,
    };
  } finally {
    if (evaluator) await evaluator.close().catch(() => undefined);
    if (prebootedHost) await prebootedHost.close().catch(() => undefined);
    if (cluster) await cluster.close().catch(() => undefined);
    rmSync(episodeRoot, { recursive: true, force: true });
  }
}
