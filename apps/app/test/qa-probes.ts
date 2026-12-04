import {
  attachQaProbes,
  defineStoryFlow,
  OVERFLOW_CHECK_SCRIPT,
  slugifyStory,
  writeEvidenceBundle,
  type QaCollectOptions,
  type QaEvidenceBundle,
  type QaPageLike,
  type QaProbeHandle,
  type QaProbeOptions,
  type StoryFlow,
  type WrittenEvidenceBundle,
} from "vibestack/qa";

export interface GraceQaSessionOptions extends QaProbeOptions {
  readonly rootDir: string;
  readonly storyId: string;
  readonly specFile: string;
  readonly storyTitle: string;
  readonly emulatorOrigins?: readonly string[];
  readonly emulatorNamespace?: string;
}

export interface GraceQaSession {
  readonly storySlug: string;
  readonly probe: QaProbeHandle;
  readonly collectAndWrite: (
    status: "pass" | "fail",
    extra?: Omit<QaCollectOptions, "storyId" | "status" | "emulatorOrigins" | "emulatorNamespace">,
  ) => Promise<WrittenEvidenceBundle>;
  readonly collect: (
    status: "pass" | "fail",
    extra?: Omit<QaCollectOptions, "storyId" | "status" | "emulatorOrigins" | "emulatorNamespace">,
  ) => Promise<QaEvidenceBundle>;
  readonly dispose: () => void;
}

export const GRACE_OVERFLOW_CHECK_SCRIPT = OVERFLOW_CHECK_SCRIPT;

export function createGraceQaSession(page: QaPageLike, options: GraceQaSessionOptions): GraceQaSession {
  const storySlug = slugifyStory(options.specFile, options.storyTitle);
  const probe = attachQaProbes(page, options);

  const collect = (
    status: "pass" | "fail",
    extra?: Omit<QaCollectOptions, "storyId" | "status" | "emulatorOrigins" | "emulatorNamespace">,
  ): Promise<QaEvidenceBundle> =>
    probe.collect({
      storyId: options.storyId,
      status,
      checkOverflow: true,
      ...(options.emulatorOrigins ? { emulatorOrigins: options.emulatorOrigins } : {}),
      ...(options.emulatorNamespace ? { emulatorNamespace: options.emulatorNamespace } : {}),
      ...extra,
    });

  return {
    storySlug,
    probe,
    collect,
    collectAndWrite: async (status, extra) => {
      const bundle = await collect(status, extra);
      return writeEvidenceBundle(options.rootDir, storySlug, bundle);
    },
    dispose: () => {
      probe.detach();
    },
  };
}

export function defineGraceStoryFlow<TContext>(flow: StoryFlow<TContext>): StoryFlow<TContext> {
  return defineStoryFlow(flow);
}
