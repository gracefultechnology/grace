// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/shared/benefits.md, "Story: Let my caregiver help with benefits"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"
import { Button, SignalBadge } from "@repo/ui";
import { HeartHandshake } from "lucide-react";
import {
  benefitsGlance,
  programOf,
  type BenefitCase,
  type Benefits,
  type BenefitsGlance,
} from "../../gen/shared__benefits.ts";
import type { CoSignTarget } from "../companionTypes.ts";
import {
  useBenefitsSelector,
  useBenefitsState,
  useBillCoSignState,
  useUiMetaState,
} from "../useCompanion.ts";

const selectBenefits = (benefits: Benefits) => benefits;

function glanceLine(glance: BenefitsGlance, seniorLabel: string): string {
  const who = seniorLabel || "She";
  switch (glance.tag) {
    case "BenefitsNotSetUp":
      return "Not set up yet.";
    case "NothingCheckedYet":
      return "Nothing checked yet.";
    case "WaitsOnHer":
      return `${glance.waitingProgram} is ready to send.`;
    case "QuestionsToAnswer":
      return `${glance.questions} question${glance.questions === 1 ? "" : "s"} left to check.`;
    case "MayQualifyFor":
      return `${who} may qualify for ${glance.mayCount} program${glance.mayCount === 1 ? "" : "s"}.`;
    case "WaitingToHear":
      return `Waiting to hear back on ${glance.sentCount} application${glance.sentCount === 1 ? "" : "s"}.`;
    case "CheckedOn":
      return "Checked and up to date.";
  }
}

function casePhaseLabel(phase: BenefitCase["phase"]): string {
  switch (phase) {
    case "Ready":
      return "Ready to send";
    case "AtAgency":
      return "At agency site";
    case "SentUnconfirmed":
      return "Sent · unconfirmed";
    case "Submitted":
      return "Sent";
    case "MoreAsked":
      return "More info asked";
    case "Approved":
      return "Approved";
    case "Denied":
      return "Denied";
    case "Withdrawn":
      return "Withdrawn";
  }
}

export function BenefitsSection({
  seniorLabel,
  hasAccess = false,
  onOpenCoSign,
}: {
  readonly seniorLabel: string;
  readonly hasAccess?: boolean;
  readonly onOpenCoSign: (target: CoSignTarget) => void;
}) {
  const benefits = useBenefitsSelector(selectBenefits);
  const benefitsSummary = useBenefitsState();
  const billState = useBillCoSignState();
  const uiMeta = useUiMetaState();
  const glance = benefitsGlance(benefits);
  const connected = hasAccess || benefitsSummary.connected || uiMeta.benefitsConnected || benefits.cases.length > 0;
  const pendingApps = billState.applications.filter(
    (item) => item.status === "NeedsYourOk" && !benefits.cases.some((c) => c.caseId === item.caseId),
  );

  return (
    <section aria-label="Benefits" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 flex items-center gap-2 text-control font-bold text-foreground">
          <HeartHandshake aria-hidden size={18} />
          Benefits
        </h3>
        <SignalBadge tone={connected ? "ok" : "neutral"} size="sm">
          {connected ? "Connected" : "Not set up"}
        </SignalBadge>
      </div>

      <p className="m-0 text-detail text-muted-foreground">
        {benefitsSummary.syntheticPilot ? "Practice Benefits drafts stay in Grace." : glanceLine(glance, seniorLabel)}
      </p>

      {benefitsSummary.nextQuestion ? (
        <p className="m-0 text-detail font-semibold text-foreground">Next question: {benefitsSummary.nextQuestion}</p>
      ) : null}

      {!benefitsSummary.syntheticPilot && benefits.cases.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {benefits.cases.map((item) => {
            const program = programOf(benefits, item.program);
            const needsOk = item.phase === "Ready" || item.phase === "AtAgency";
            return (
              <li
                key={item.caseId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-row border border-border bg-panel px-4 py-3"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-control font-bold text-foreground">
                    {program.plainName || item.program}
                  </span>
                  <span className="text-detail text-muted-foreground">{casePhaseLabel(item.phase)}</span>
                </div>
                {needsOk ? (
                  <Button
                    variant="prominent"
                    size="sm"
                    className="min-h-11 rounded-full font-bold"
                    onClick={() => onOpenCoSign({ kind: "application", caseId: item.caseId })}
                  >
                    Review application
                  </Button>
                ) : (
                  <SignalBadge tone={item.phase === "Approved" || item.phase === "Submitted" ? "ok" : "info"} size="sm">
                    {casePhaseLabel(item.phase)}
                  </SignalBadge>
                )}
              </li>
            );
          })}
        </ul>
      ) : benefitsSummary.programs.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {benefitsSummary.programs.map((program) => (
            <li
              key={program.id}
              className="flex items-center justify-between gap-2 rounded-tile bg-surface-subtle px-3 py-2 text-detail"
            >
              <span className="font-semibold text-foreground">{program.name}</span>
              <SignalBadge tone="info" size="sm">
                {benefitsSummary.syntheticPilot && program.status === "Ready" ? "Practice draft" : program.status}
              </SignalBadge>
            </li>
          ))}
        </ul>
      ) : null}

      {!benefitsSummary.syntheticPilot && pendingApps.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {pendingApps.map((app) => (
            <Button
              key={app.caseId}
              variant="outline"
              size="sm"
              className="min-h-11 rounded-full"
              onClick={() => onOpenCoSign({ kind: "application", caseId: app.caseId })}
            >
              Review {app.programName}
            </Button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
