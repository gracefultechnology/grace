// spec/shared/benefits.md, "Story: Find help I may qualify for"; spec/shared/benefits.md, "Story: Apply only with my own tap"; spec/shared/benefits.md, "Story: Let my caregiver help with benefits"
import {
  type Benefits as BenefitsState,
  type FactValue,
  type FieldKey,
  type Program,
  type Screening,
  nextBenefitsQuestion,
  screenBenefitOf,
} from "@repo/shared";
import { Alert, AppWindow, Button, EmptyState, ListRow, PageHeading, PageText, Panel, SignalBadge } from "@repo/ui";
import { Check, ExternalLink, FileCheck2, HelpCircle, ShieldCheck } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { useCarePlatform, useCarePlatformActions, useWorkspaceActions } from "./useApp.ts";

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;

type QuestionMeta = {
  readonly prompt: string;
  readonly hint: string;
  readonly choices: readonly { readonly label: string; readonly value: FactValue }[];
};

const questionCatalog: Readonly<Record<FieldKey, QuestionMeta>> = {
  Residence: {
    prompt: "Which state do you live in?",
    hint: "Programs like Medicare Savings and state help depend on where you live.",
    choices: [
      { label: "Ohio", value: { tag: "Place", stateCode: "OH", countyFips: "39049" } },
      { label: "Florida", value: { tag: "Place", stateCode: "FL", countyFips: "12086" } },
      { label: "Texas", value: { tag: "Place", stateCode: "TX", countyFips: "48201" } },
      { label: "California", value: { tag: "Place", stateCode: "CA", countyFips: "06037" } },
    ],
  },
  BirthDay: {
    prompt: "Are you 65 or older?",
    hint: "Many senior benefits start at age 65.",
    choices: [
      { label: "Yes, 65 or older", value: { tag: "OnDay", day: -10000 } },
      { label: "Under 65", value: { tag: "OnDay", day: -2000 } },
    ],
  },
  HouseholdSize: {
    prompt: "How many people live in your home, including you?",
    hint: "Count yourself and anyone you share living expenses with.",
    choices: [
      { label: "Just me (1)", value: { tag: "Count", n: 1 } },
      { label: "2 people", value: { tag: "Count", n: 2 } },
      { label: "3 or more", value: { tag: "Count", n: 3 } },
    ],
  },
  MonthlyIncome: {
    prompt: "About how much is your monthly income before taxes?",
    hint: "Include Social Security, pensions, and regular monthly income.",
    choices: [
      { label: "Under $1,500", value: { tag: "Amount", lo: 100000, hi: 145000 } },
      { label: "$1,500 to $2,200", value: { tag: "Amount", lo: 150000, hi: 215000 } },
      { label: "Over $2,200", value: { tag: "Amount", lo: 230000, hi: 350000 } },
    ],
  },
  CountableAssets: {
    prompt: "About how much do you have in checking, savings, and investments?",
    hint: "Usually does not count your home or one car.",
    choices: [
      { label: "Under $10,000", value: { tag: "Amount", lo: 200000, hi: 950000 } },
      { label: "$10,000 to $17,000", value: { tag: "Amount", lo: 1000000, hi: 1650000 } },
      { label: "Over $17,000", value: { tag: "Amount", lo: 1800000, hi: 5000000 } },
    ],
  },
  MedicareA: {
    prompt: "Do you have Medicare Part A (Hospital Insurance)?",
    hint: "Check the front of your red, white, and blue Medicare card.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  MedicareB: {
    prompt: "Do you have Medicare Part B (Medical Insurance)?",
    hint: "Listed on your Medicare card under Medical (Part B).",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  MedicareD: {
    prompt: "Do you have a Medicare prescription drug plan (Part D)?",
    hint: "Covers pharmacy prescriptions.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  Medicaid: {
    prompt: "Do you currently receive Medicaid?",
    hint: "State health coverage for people with limited income.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  DisabilityBenefit: {
    prompt: "Do you receive Social Security disability benefits?",
    hint: "SSDI or SSI for a disability.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  DailyHelp: {
    prompt: "Do you need regular help with daily tasks at home?",
    hint: "Such as bathing, cooking, or getting around.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  CitizenOrQualified: {
    prompt: "Are you a U.S. citizen or qualified resident?",
    hint: "Required for most federal and state benefit programs.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  Homeowner: {
    prompt: "Do you own your home?",
    hint: "Helps check property tax and energy savings.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No, I rent", value: { tag: "YesNo", yes: false } }],
  },
  PaysHeating: {
    prompt: "Do you pay your own heating or utility bill?",
    hint: "Used to check energy bill assistance.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  Veteran: {
    prompt: "Are you a U.S. military veteran or surviving spouse?",
    hint: "Checks VA support programs.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
};

function isMatch(screening: Screening): boolean {
  return screening.tag === "Deemed" || screening.tag === "MayQualify";
}

function screeningLabel(screening: Screening): { readonly label: string; readonly tone: "ok" | "info" | "neutral" | "warn" } {
  switch (screening.tag) {
    case "AlreadyHas": return { label: "Already have", tone: "ok" };
    case "Deemed": return { label: "May help you", tone: "ok" };
    case "Unlikely": return { label: "Not a match", tone: "neutral" };
    case "ReferOnlyResult": return { label: "Local referral", tone: "info" };
    case "NotSetUp": return { label: "Not set up", tone: "neutral" };
    case "MayQualify": return { label: "May help you", tone: "ok" };
    case "NeedAnswers": return { label: "Needs an answer", tone: "warn" };
  }
}

function ProgramDetailView({
  cover,
  benefits,
  program,
  onBack,
  onClose,
}: {
  cover: Covered;
  benefits: BenefitsState;
  program: Program;
  onBack: () => void;
  onClose: () => void;
}) {
  const { run } = useCarePlatformActions();
  const { send } = useWorkspaceActions();
  const screening = screenBenefitOf(benefits, program.id);
  const badge = screeningLabel(screening);
  const existingCase = benefits.cases.find((c) => c.program === program.id && c.phase !== "Withdrawn");
  const hostLabel = program.origin ? program.origin.replace(/^https?:\/\//, "") : "program site";

  return (
    <AppWindow {...cover} title={program.plainName} backLabel="Benefits" closeLabel="Close Benefits" onBack={onBack} onClose={onClose}>
      <div className="flex max-w-[820px] flex-col gap-5 pb-6">
        <Panel className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <PageHeading level="title">{program.plainName}</PageHeading>
            <SignalBadge tone={badge.tone} size="sm">{badge.label}</SignalBadge>
          </div>
          <PageText>{program.sourceQuote}</PageText>
          <PageText tone="secondary">Source: {program.sourcePublisher}</PageText>
        </Panel>

        {existingCase ? (
          <Panel className="flex flex-col gap-4">
            <PageHeading level="section">Review before sending</PageHeading>
            <PageText>
              Status: {existingCase.phase === "Ready" ? "Ready for your tap" : existingCase.phase === "AtAgency" ? "Program website opened" : existingCase.phase}
            </PageText>
            <div className="flex flex-wrap gap-3">
              {existingCase.phase === "Ready" && program.channel === "Online" ? (
                <Button
                  variant="prominent"
                  size="pill"
                  onClick={() => {
                    void run((care) => care.openBenefitAgencySite(existingCase.caseId));
                    if (program.origin) {
                      void send({ type: "visit", destination: "Browser" }).then(() =>
                        send({ type: "changePage", browserInput: { tag: "Navigate", url: program.origin } }),
                      );
                    }
                  }}
                >
                  <ExternalLink size={22} aria-hidden />
                  Go to {hostLabel}
                </Button>
              ) : null}
              {(existingCase.phase === "Ready" || existingCase.phase === "AtAgency") ? (
                <Button variant="prominent" size="pill" onClick={() => void run((care) => care.recordBenefitTap(existingCase.caseId))}>
                  <Check size={22} aria-hidden />
                  {program.channel === "PaperForm" ? "Ask Susan to mail it" : "I submitted it"}
                </Button>
              ) : null}
              <Button variant="tinted" size="pill" onClick={() => void run((care) => care.withdrawBenefitCase(existingCase.caseId))}>
                Cancel application
              </Button>
            </div>
          </Panel>
        ) : (
          <div className="flex flex-wrap gap-3">
            {isMatch(screening) && program.channel !== "ReferOnly" ? (
              <Button
                variant="prominent"
                size="pill"
                onClick={() => void run((care) => care.prepareBenefitCase(`case-${program.id}-${benefits.cases.length + 1}`, program.id))}
              >
                <FileCheck2 size={22} aria-hidden />
                Start application
              </Button>
            ) : null}
            <Button variant="tinted" size="pill" onClick={() => void run((care) => care.markBenefitAlreadyHas(program.id))}>
              I already have this
            </Button>
            <Button
              variant="plain"
              size="pill"
              onClick={() => {
                void run((care) => care.sayBenefitNotForMe(program.id));
                onBack();
              }}
            >
              Not for me
            </Button>
          </div>
        )}
      </div>
    </AppWindow>
  );
}

function BenefitsQuestionView({
  cover,
  askField,
  onBack,
  onClose,
}: {
  cover: Covered;
  askField: FieldKey;
  onBack: () => void;
  onClose: () => void;
}) {
  const { run } = useCarePlatformActions();
  const [showHint, setShowHint] = useState(false);
  const meta = questionCatalog[askField];

  return (
    <AppWindow {...cover} title="Benefits questions" backLabel="Benefits" closeLabel="Close Benefits" onBack={onBack} onClose={onClose}>
      <div className="flex max-w-[780px] flex-col gap-5">
        <Panel className="flex flex-col gap-4 p-6">
          <PageHeading level="title">{meta.prompt}</PageHeading>
          {showHint ? <PageText tone="secondary">{meta.hint}</PageText> : null}
          <div className="flex flex-wrap gap-3 pt-1">
            {meta.choices.map((choice) => (
              <Button
                key={choice.label}
                variant="prominent"
                size="pill"
                onClick={() => {
                  setShowHint(false);
                  void run((care) => care.setBenefitFact(askField, choice.value));
                }}
              >
                {choice.label}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button variant="tinted" size="compact" onClick={() => setShowHint((prev) => !prev)}>
              <HelpCircle size={20} aria-hidden />
              What counts?
            </Button>
            <Button variant="plain" size="compact" onClick={onBack}>
              Not sure right now
            </Button>
          </div>
        </Panel>
      </div>
    </AppWindow>
  );
}

export function Benefits({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const snapshot = useCarePlatform();
  const [answering, setAnswering] = useState(false);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);

  const { benefits } = snapshot;
  const question = nextBenefitsQuestion(benefits.facts, benefits.alreadyHas, benefits.catalog, benefits.today);
  const askField = typeof question === "object" && question.tag === "Ask" ? question.askField : undefined;
  const factsCount = Object.keys(benefits.facts).length;
  const programs = benefits.catalog.programs.filter((p) => !benefits.notForMe.includes(p.id));
  const selectedProgram = selectedProgramId ? programs.find((p) => p.id === selectedProgramId) : undefined;

  if (selectedProgram) {
    return <ProgramDetailView cover={cover} benefits={benefits} program={selectedProgram} onBack={() => setSelectedProgramId(null)} onClose={onClose} />;
  }
  if (answering && askField) {
    return <BenefitsQuestionView cover={cover} askField={askField} onBack={() => setAnswering(false)} onClose={onClose} />;
  }

  const matchedPrograms = programs.filter((p) => isMatch(screenBenefitOf(benefits, p.id)));
  const waitingPrograms = programs.filter((p) => screenBenefitOf(benefits, p.id).tag === "NeedAnswers");
  const otherPrograms = programs.filter((p) => !matchedPrograms.includes(p) && !waitingPrograms.includes(p));

  return (
    <AppWindow
      {...cover}
      title="Benefits"
      icon={<ShieldCheck size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Benefits"
      onClose={onClose}
    >
      <div className="flex flex-col gap-6 pb-6">
        {snapshot.remote.videoRedacted ? (
          <Alert variant="info">Benefits is hidden from screen sharing to protect your private details.</Alert>
        ) : null}

        {factsCount === 0 ? (
          <Panel className="flex flex-col items-start gap-4 p-6">
            <PageHeading level="title">Nothing checked yet</PageHeading>
            <PageText tone="secondary">
              Answer a few simple questions to see programs that may help pay for medicines, Medicare, or phone service.
            </PageText>
            {askField ? (
              <Button variant="prominent" size="pill" onClick={() => setAnswering(true)}>
                Start the questions
              </Button>
            ) : null}
          </Panel>
        ) : askField ? (
          <Panel className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <PageHeading level="section">More questions can find more help</PageHeading>
              <PageText tone="secondary">You’ve answered {factsCount} question{factsCount === 1 ? "" : "s"} so far.</PageText>
            </div>
            <Button variant="prominent" size="pill" onClick={() => setAnswering(true)}>
              Continue questions
            </Button>
          </Panel>
        ) : null}

        {matchedPrograms.length > 0 ? (
          <section aria-label="May help you" className="flex flex-col gap-3">
            <PageHeading level="title">May help you</PageHeading>
            <div className="flex flex-col gap-2.5">
              {matchedPrograms.map((program) => (
                <ListRow
                  key={program.id}
                  title={program.plainName}
                  subtitle={program.sourceQuote}
                  chevron
                  trailing={<SignalBadge tone="ok" size="sm">May help you</SignalBadge>}
                  onClick={() => setSelectedProgramId(program.id)}
                />
              ))}
            </div>
          </section>
        ) : null}

        {waitingPrograms.length > 0 ? (
          <section aria-label="Waiting" className="flex flex-col gap-3">
            <PageHeading level="title">Waiting</PageHeading>
            <div className="flex flex-col gap-2.5">
              {waitingPrograms.map((program) => (
                <ListRow
                  key={program.id}
                  title={program.plainName}
                  subtitle={program.sourceQuote}
                  chevron
                  trailing={<SignalBadge tone="warn" size="sm">Needs an answer</SignalBadge>}
                  onClick={() => setSelectedProgramId(program.id)}
                />
              ))}
            </div>
          </section>
        ) : null}

        {otherPrograms.length > 0 ? (
          <section aria-label="Other programs" className="flex flex-col gap-3">
            <PageHeading level="title">Not a match or already enrolled</PageHeading>
            <div className="flex flex-col gap-2.5">
              {otherPrograms.map((program) => {
                const badge = screeningLabel(screenBenefitOf(benefits, program.id));
                return (
                  <ListRow
                    key={program.id}
                    title={program.plainName}
                    subtitle={program.sourcePublisher}
                    chevron
                    trailing={<SignalBadge tone={badge.tone} size="sm">{badge.label}</SignalBadge>}
                    onClick={() => setSelectedProgramId(program.id)}
                  />
                );
              })}
            </div>
          </section>
        ) : null}

        {programs.length === 0 ? <EmptyState title="No programs to show right now" /> : null}
      </div>
    </AppWindow>
  );
}
