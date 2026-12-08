// spec/shared/benefits.md, "Story: Find help I may qualify for"; spec/shared/benefits.md, "Story: Apply only with my own tap"; spec/shared/benefits.md, "Story: Let my caregiver help with benefits"
import {
  allBenefitsFields,
  type Benefits as BenefitsState,
  type CasePhase,
  type Fact,
  type FactValue,
  type FieldKey,
  type Program,
  type Screening,
  nextBenefitsQuestion,
  screenBenefitOf,
} from "@repo/shared";
import { Alert, AppWindow, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, Input, ListRow, PageHeading, PageText, Panel, SignalBadge } from "@repo/ui";
import { Check, Coins, ExternalLink, FileCheck2, HelpCircle } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { householdBenefitsAgencyOffered } from "../gen/app__setup.ts";
import { isHouseholdFeatureAvailable, primaryHelperNameOf } from "./carePlatform.vibe";
import { HouseholdUnavailableWindow } from "./NoInternet.tsx";
import { useCarePlatform, useCarePlatformActions, useWorkspaceActions } from "./useApp.ts";

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;

type StateChoice = { readonly code: string; readonly name: string; readonly countyFips: string };

const usStates: readonly StateChoice[] = [
  { code: "AL", name: "Alabama", countyFips: "01073" },
  { code: "AK", name: "Alaska", countyFips: "02020" },
  { code: "AZ", name: "Arizona", countyFips: "04013" },
  { code: "AR", name: "Arkansas", countyFips: "05119" },
  { code: "CA", name: "California", countyFips: "06037" },
  { code: "CO", name: "Colorado", countyFips: "08031" },
  { code: "CT", name: "Connecticut", countyFips: "09003" },
  { code: "DE", name: "Delaware", countyFips: "10003" },
  { code: "DC", name: "District of Columbia", countyFips: "11001" },
  { code: "FL", name: "Florida", countyFips: "12086" },
  { code: "GA", name: "Georgia", countyFips: "13121" },
  { code: "HI", name: "Hawaii", countyFips: "15003" },
  { code: "ID", name: "Idaho", countyFips: "16001" },
  { code: "IL", name: "Illinois", countyFips: "17031" },
  { code: "IN", name: "Indiana", countyFips: "18097" },
  { code: "IA", name: "Iowa", countyFips: "19153" },
  { code: "KS", name: "Kansas", countyFips: "20173" },
  { code: "KY", name: "Kentucky", countyFips: "21111" },
  { code: "LA", name: "Louisiana", countyFips: "22071" },
  { code: "ME", name: "Maine", countyFips: "23005" },
  { code: "MD", name: "Maryland", countyFips: "24005" },
  { code: "MA", name: "Massachusetts", countyFips: "25025" },
  { code: "MI", name: "Michigan", countyFips: "26163" },
  { code: "MN", name: "Minnesota", countyFips: "27053" },
  { code: "MS", name: "Mississippi", countyFips: "28049" },
  { code: "MO", name: "Missouri", countyFips: "29189" },
  { code: "MT", name: "Montana", countyFips: "30111" },
  { code: "NE", name: "Nebraska", countyFips: "31055" },
  { code: "NV", name: "Nevada", countyFips: "32003" },
  { code: "NH", name: "New Hampshire", countyFips: "33011" },
  { code: "NJ", name: "New Jersey", countyFips: "34013" },
  { code: "NM", name: "New Mexico", countyFips: "35001" },
  { code: "NY", name: "New York", countyFips: "36061" },
  { code: "NC", name: "North Carolina", countyFips: "37119" },
  { code: "ND", name: "North Dakota", countyFips: "38017" },
  { code: "OH", name: "Ohio", countyFips: "39049" },
  { code: "OK", name: "Oklahoma", countyFips: "40109" },
  { code: "OR", name: "Oregon", countyFips: "41051" },
  { code: "PA", name: "Pennsylvania", countyFips: "42101" },
  { code: "RI", name: "Rhode Island", countyFips: "44007" },
  { code: "SC", name: "South Carolina", countyFips: "45079" },
  { code: "SD", name: "South Dakota", countyFips: "46099" },
  { code: "TN", name: "Tennessee", countyFips: "47037" },
  { code: "TX", name: "Texas", countyFips: "48201" },
  { code: "UT", name: "Utah", countyFips: "49035" },
  { code: "VT", name: "Vermont", countyFips: "50007" },
  { code: "VA", name: "Virginia", countyFips: "51059" },
  { code: "WA", name: "Washington", countyFips: "53033" },
  { code: "WV", name: "West Virginia", countyFips: "54039" },
  { code: "WI", name: "Wisconsin", countyFips: "55079" },
  { code: "WY", name: "Wyoming", countyFips: "56021" },
];

type QuestionMeta = {
  readonly label: string;
  readonly prompt: string;
  readonly hint: string;
  readonly choices: readonly { readonly label: string; readonly value: FactValue }[];
};

const questionCatalog: Readonly<Record<FieldKey, QuestionMeta>> = {
  Residence: {
    label: "State where you live",
    prompt: "Which state do you live in?",
    hint: "Programs like Medicare Savings and state help depend on where you live.",
    choices: usStates.map((s) => ({ label: s.name, value: { tag: "Place", stateCode: s.code, countyFips: s.countyFips } })),
  },
  BirthDay: {
    label: "Your age",
    prompt: "How old are you?",
    hint: "Many senior benefits start at age 60 or 65.",
    choices: [],
  },
  HouseholdSize: {
    label: "People in your home",
    prompt: "How many people live in your home, including you?",
    hint: "Count yourself and anyone you share living expenses with.",
    choices: [
      { label: "Just me (1)", value: { tag: "Count", n: 1 } },
      { label: "2 people", value: { tag: "Count", n: 2 } },
      { label: "3 or more", value: { tag: "Count", n: 3 } },
    ],
  },
  MonthlyIncome: {
    label: "Monthly income",
    prompt: "About how much is your monthly income before taxes?",
    hint: "Include Social Security, pensions, and regular monthly income.",
    choices: [
      { label: "Under $1,500", value: { tag: "Amount", lo: 100000, hi: 145000 } },
      { label: "$1,500 to $2,200", value: { tag: "Amount", lo: 150000, hi: 215000 } },
      { label: "Over $2,200", value: { tag: "Amount", lo: 230000, hi: 350000 } },
    ],
  },
  CountableAssets: {
    label: "Savings and checking",
    prompt: "About how much do you have in checking, savings, and investments?",
    hint: "Usually does not count your home or one car.",
    choices: [
      { label: "Under $10,000", value: { tag: "Amount", lo: 200000, hi: 950000 } },
      { label: "$10,000 to $17,000", value: { tag: "Amount", lo: 1000000, hi: 1650000 } },
      { label: "Over $17,000", value: { tag: "Amount", lo: 1800000, hi: 5000000 } },
    ],
  },
  MedicareA: {
    label: "Medicare Part A",
    prompt: "Do you have Medicare Part A (Hospital Insurance)?",
    hint: "Check the front of your red, white, and blue Medicare card.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  MedicareB: {
    label: "Medicare Part B",
    prompt: "Do you have Medicare Part B (Medical Insurance)?",
    hint: "Listed on your Medicare card under Medical (Part B).",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  MedicareD: {
    label: "Medicare Part D",
    prompt: "Do you have a Medicare prescription drug plan (Part D)?",
    hint: "Covers pharmacy prescriptions.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  Medicaid: {
    label: "Medicaid",
    prompt: "Do you currently receive Medicaid?",
    hint: "State health coverage for people with limited income.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  DisabilityBenefit: {
    label: "Social Security disability",
    prompt: "Do you receive Social Security disability benefits?",
    hint: "SSDI or SSI for a disability.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  DailyHelp: {
    label: "Daily help at home",
    prompt: "Do you need regular help with daily tasks at home?",
    hint: "Such as bathing, cooking, or getting around.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  CitizenOrQualified: {
    label: "U.S. citizen or qualified resident",
    prompt: "Are you a U.S. citizen or qualified resident?",
    hint: "Required for most federal and state benefit programs.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  Homeowner: {
    label: "Homeowner",
    prompt: "Do you own your home?",
    hint: "Helps check property tax and energy savings.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No, I rent", value: { tag: "YesNo", yes: false } }],
  },
  PaysHeating: {
    label: "Pays heating or utility bill",
    prompt: "Do you pay your own heating or utility bill?",
    hint: "Used to check energy bill assistance.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
  Veteran: {
    label: "Military veteran or surviving spouse",
    prompt: "Are you a U.S. military veteran or surviving spouse?",
    hint: "Checks VA support programs.",
    choices: [{ label: "Yes", value: { tag: "YesNo", yes: true } }, { label: "No", value: { tag: "YesNo", yes: false } }],
  },
};

const casePhaseLabel: Readonly<Record<CasePhase, string>> = {
  Ready: "Ready for you to apply",
  AtAgency: "Program website opened",
  SentUnconfirmed: "Submitted — waiting for confirmation",
  Submitted: "Application submitted",
  MoreAsked: "The program asked for more information",
  Approved: "Approved",
  Denied: "Not approved",
  Withdrawn: "Cancelled",
};

function formatDollars(cents: number): string {
  return `$${Math.round(cents / 100).toLocaleString("en-US")}`;
}

function formatFactValue(value: FactValue, today: number): string {
  switch (value.tag) {
    case "YesNo":
      return value.yes ? "Yes" : "No";
    case "Count":
      return value.n === 1 ? "1 person" : `${value.n} people`;
    case "Amount":
      return value.lo === value.hi ? formatDollars(value.lo) : `${formatDollars(value.lo)} to ${formatDollars(value.hi)}`;
    case "Place": {
      const state = usStates.find((s) => s.code === value.stateCode);
      return state ? state.name : value.stateCode;
    }
    case "OnDay": {
      const approxYears = Math.max(0, Math.floor(((today - value.day) * 100) / 36525));
      return `Age ${approxYears}`;
    }
  }
}

function papersForProgram(program: Program): readonly string[] {
  const items = new Set<string>(["Photo ID (driver’s license or state ID)", "Social Security card or number"]);
  const criteria = program.paths.flat();
  if (criteria.some((c) => c.tag === "HasMedicareA" || c.tag === "HasMedicareB" || c.tag === "HasMedicareD")) {
    items.add("Red, white, and blue Medicare card");
  }
  if (criteria.some((c) => c.tag === "IncomeAtMostFpl" || c.tag === "IncomeAtMostCents")) {
    items.add("Recent Social Security or pension benefit letter");
  }
  if (criteria.some((c) => c.tag === "AssetsAtMostCents")) {
    items.add("Most recent checking and savings statement");
  }
  if (criteria.some((c) => c.tag === "PaysOwnHeating") || program.id === "lifeline") {
    items.add("Recent phone or utility bill showing your address");
  }
  return [...items];
}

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
  helperName,
  agencyOffered,
  onBack,
  onClose,
}: {
  cover: Covered;
  benefits: BenefitsState;
  program: Program;
  helperName: string;
  agencyOffered: boolean;
  onBack: () => void;
  onClose: () => void;
}) {
  const { run } = useCarePlatformActions();
  const { send } = useWorkspaceActions();
  const [checkedPapers, setCheckedPapers] = useState<Readonly<Record<string, boolean>>>({});
  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(null);
  const screening = screenBenefitOf(benefits, program.id);
  const badge = screeningLabel(screening);
  const existingCase = benefits.cases.find((c) => c.program === program.id && c.phase !== "Withdrawn");
  const hostLabel = program.origin ? program.origin.replace(/^https?:\/\//, "") : "program site";
  const papers = papersForProgram(program);
  const showOpenSite = agencyOffered && existingCase?.phase === "Ready" && program.channel === "Online";

  const openAgencyWebsite = async (caseId: string) => {
    const updated = await run((care) => care.openBenefitAgencySite(caseId));
    if (updated.lastNotice !== null || !householdBenefitsAgencyOffered(updated.householdReach) || !program.origin) return;
    await send({ type: "visit", destination: "Browser" });
    await send({ type: "changePage", browserInput: { tag: "Navigate", url: program.origin } });
  };

  return (
    <AppWindow {...cover} title={program.plainName} backLabel="Benefits" closeLabel="Close Benefits" onBack={onBack} onClose={onClose}>
      <div className="flex max-w-[820px] flex-col gap-5 pb-6">
        <Panel className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <PageHeading level="section">About this program</PageHeading>
            <SignalBadge tone={badge.tone} size="sm">{badge.label}</SignalBadge>
          </div>
          <PageText>{program.sourceQuote}</PageText>
          <PageText tone="secondary">Source: {program.sourcePublisher}</PageText>
        </Panel>

        <Panel className="flex flex-col gap-3">
          <PageHeading level="section">Papers to have ready</PageHeading>
          <PageText tone="secondary">Check off what you have nearby before you start.</PageText>
          <div className="flex flex-col gap-3 pt-1">
            {papers.map((paper) => {
              const checked = checkedPapers[paper] === true;
              const checkboxId = `paper-${program.id}-${paper.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
              return (
                <label key={paper} htmlFor={checkboxId} className="flex cursor-pointer items-center gap-3.5 text-body-lg text-foreground">
                  <Checkbox
                    id={checkboxId}
                    checked={checked}
                    onCheckedChange={(next) => setCheckedPapers((prev) => ({ ...prev, [paper]: next === true }))}
                  />
                  <span>{paper}</span>
                </label>
              );
            })}
          </div>
        </Panel>

        {existingCase ? (
          <Panel className="flex flex-col gap-4">
            <PageHeading level="section">{agencyOffered ? "Review before sending" : "Practice draft"}</PageHeading>
            <PageText>{agencyOffered ? `Status: ${casePhaseLabel[existingCase.phase]}` : "This draft stays in Grace."}</PageText>
            <div className="flex flex-wrap gap-3">
              {showOpenSite ? (
                <Button variant="prominent" size="pill" onClick={() => void openAgencyWebsite(existingCase.caseId)}>
                  <ExternalLink size={22} aria-hidden />
                  Go to {hostLabel}
                </Button>
              ) : null}
              {agencyOffered && (existingCase.phase === "Ready" || existingCase.phase === "AtAgency") ? (
                <Button
                  variant={showOpenSite ? "tinted" : "prominent"}
                  size="pill"
                  onClick={() => void run((care) => care.recordBenefitTap(existingCase.caseId))}
                >
                  <Check size={22} aria-hidden />
                  {program.channel === "PaperForm" ? `Ask ${helperName} to mail it` : "I submitted it"}
                </Button>
              ) : null}
              <Button variant="tinted-warn" size="pill" onClick={() => setConfirmWithdrawId(existingCase.caseId)}>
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
                {agencyOffered ? "Start application" : "Prepare practice draft"}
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

        <Dialog open={confirmWithdrawId !== null} onOpenChange={(open) => { if (!open) setConfirmWithdrawId(null); }}>
          <DialogContent className="gap-4">
            <DialogTitle>Cancel this application?</DialogTitle>
            <PageText tone="secondary">
              This removes your in-progress application for {program.plainName}. You can start again at any time.
            </PageText>
            <DialogActions>
              <Button
                variant="tinted-warn"
                size="pill"
                onClick={() => {
                  if (confirmWithdrawId) void run((care) => care.withdrawBenefitCase(confirmWithdrawId));
                  setConfirmWithdrawId(null);
                }}
              >
                Cancel application
              </Button>
              <Button variant="tinted" size="pill" onClick={() => setConfirmWithdrawId(null)}>
                Keep application
              </Button>
            </DialogActions>
          </DialogContent>
        </Dialog>
      </div>
    </AppWindow>
  );
}

function BenefitsQuestionView({
  cover,
  askField,
  today,
  practice,
  onBack,
  onClose,
}: {
  cover: Covered;
  askField: FieldKey;
  today: number;
  practice: boolean;
  onBack: () => void;
  onClose: () => void;
}) {
  const { run } = useCarePlatformActions();
  const [showHint, setShowHint] = useState(false);
  const [stateQuery, setStateQuery] = useState("");
  const [selectedStateCode, setSelectedStateCode] = useState("");
  const [ageInput, setAgeInput] = useState("");
  const meta = questionCatalog[askField];

  const normalizedQuery = stateQuery.trim().toLowerCase();
  const filteredStates = normalizedQuery === ""
    ? usStates
    : usStates.filter((s) => s.name.toLowerCase().includes(normalizedQuery) || s.code.toLowerCase() === normalizedQuery);
  const chosenState = usStates.find((s) => s.code === selectedStateCode);
  const parsedAge = Number.parseInt(ageInput.trim(), 10);
  const validAge = Number.isFinite(parsedAge) && parsedAge >= 18 && parsedAge <= 120;

  return (
    <AppWindow {...cover} title="Benefits questions" backLabel="Benefits" closeLabel="Close Benefits" onBack={onBack} onClose={onClose}>
      <div className="flex max-w-[780px] flex-col gap-5 pb-6">
        {practice ? <Alert variant="info">Use made-up answers in this practice catalog.</Alert> : null}
        <Panel className="flex flex-col gap-4 p-6">
          <PageHeading level="title">{meta.prompt}</PageHeading>
          {showHint ? <PageText tone="secondary">{meta.hint}</PageText> : null}

          {askField === "Residence" ? (
            <div className="flex flex-col gap-4 pt-1">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="benefits-state-search" className="text-body font-bold text-foreground">
                  Find your state
                </label>
                <Input
                  id="benefits-state-search"
                  placeholder="Type your state name"
                  value={stateQuery}
                  onChange={(event) => setStateQuery(event.currentTarget.value)}
                />
              </div>
              <div
                className="flex max-h-[280px] flex-wrap gap-2.5 overflow-y-auto py-1"
                role="radiogroup"
                aria-label="States and Washington, DC"
              >
                {filteredStates.map((state) => {
                  const selected = selectedStateCode === state.code;
                  return (
                    <Button
                      key={state.code}
                      role="radio"
                      aria-checked={selected}
                      variant="tinted"
                      size="pill"
                      className={selected ? "ring-2 ring-primary" : undefined}
                      onClick={() => setSelectedStateCode(state.code)}
                    >
                      {state.name}
                    </Button>
                  );
                })}
              </div>
              <div>
                <Button
                  variant="prominent"
                  size="pill"
                  disabled={!chosenState}
                  onClick={() => {
                    if (!chosenState) return;
                    setShowHint(false);
                    setStateQuery("");
                    setSelectedStateCode("");
                    void run((care) => care.setBenefitFact("Residence", { tag: "Place", stateCode: chosenState.code, countyFips: chosenState.countyFips }));
                  }}
                >
                  Save state
                </Button>
              </div>
            </div>
          ) : askField === "BirthDay" ? (
            <div className="flex flex-col gap-4 pt-1">
              <div className="flex max-w-[260px] flex-col gap-1.5">
                <label htmlFor="benefits-age" className="text-body font-bold text-foreground">
                  Age in years
                </label>
                <Input
                  id="benefits-age"
                  type="number"
                  inputMode="numeric"
                  min={18}
                  max={120}
                  placeholder="For example: 74"
                  value={ageInput}
                  onChange={(event) => setAgeInput(event.currentTarget.value)}
                />
              </div>
              <div>
                <Button
                  variant="prominent"
                  size="pill"
                  disabled={!validAge}
                  onClick={() => {
                    if (!validAge) return;
                    const birthDay = today - Math.ceil((parsedAge * 36525) / 100);
                    setShowHint(false);
                    setAgeInput("");
                    void run((care) => care.setBenefitFact("BirthDay", { tag: "OnDay", day: birthDay }));
                  }}
                >
                  Save age
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3 pt-1">
              {meta.choices.map((choice) => (
                <Button
                  key={choice.label}
                  variant="tinted"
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
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Button variant="tinted" size="pill" onClick={() => setShowHint((prev) => !prev)}>
              <HelpCircle size={20} aria-hidden />
              What counts?
            </Button>
            <Button variant="plain" size="pill" onClick={onBack}>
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
  const { run } = useCarePlatformActions();
  const helperName = primaryHelperNameOf(snapshot.circle);
  const [answering, setAnswering] = useState(false);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);

  if (!isHouseholdFeatureAvailable(snapshot, "HouseholdBenefits")) {
    return (
      <HouseholdUnavailableWindow
        {...cover}
        snapshot={snapshot}
        title="Benefits"
        featureLabel="Benefits"
        icon={<Coins size={26} strokeWidth={2} aria-hidden />}
        onClose={onClose}
      />
    );
  }

  const { benefits } = snapshot;
  const agencyOffered = householdBenefitsAgencyOffered(snapshot.householdReach);
  const question = nextBenefitsQuestion(benefits.facts, benefits.alreadyHas, benefits.catalog, benefits.today);
  const askField = typeof question === "object" && question.tag === "Ask" ? question.askField : undefined;
  const factsCount = Object.keys(benefits.facts).length;
  const proposedFacts: readonly { readonly key: FieldKey; readonly fact: Fact }[] = allBenefitsFields
    .filter((key) => Object.prototype.hasOwnProperty.call(benefits.facts, key) && benefits.facts[key].status === "Proposed")
    .map((key) => ({ key, fact: benefits.facts[key] }));
  const programs = benefits.catalog.programs.filter((p) => !benefits.notForMe.includes(p.id));
  const selectedProgram = selectedProgramId ? programs.find((p) => p.id === selectedProgramId) : undefined;

  if (selectedProgram) {
    return (
      <ProgramDetailView
        cover={cover}
        benefits={benefits}
        program={selectedProgram}
        helperName={helperName}
        agencyOffered={agencyOffered}
        onBack={() => setSelectedProgramId(null)}
        onClose={onClose}
      />
    );
  }
  if (answering && askField) {
    return (
      <BenefitsQuestionView
        cover={cover}
        askField={askField}
        today={benefits.today}
        practice={!agencyOffered}
        onBack={() => setAnswering(false)}
        onClose={onClose}
      />
    );
  }

  const matchedPrograms = programs.filter((p) => isMatch(screenBenefitOf(benefits, p.id)));
  const waitingPrograms = programs.filter((p) => screenBenefitOf(benefits, p.id).tag === "NeedAnswers");
  const otherPrograms = programs.filter((p) => !matchedPrograms.includes(p) && !waitingPrograms.includes(p));

  return (
    <AppWindow
      {...cover}
      title="Benefits"
      icon={<Coins size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Benefits"
      onClose={onClose}
    >
      <div className="flex flex-col gap-6 pb-6">
        {!agencyOffered ? <Alert variant="info">Practice Benefits uses made-up answers. Drafts stay in Grace.</Alert> : null}
        {snapshot.remote.videoRedacted ? (
          <Alert variant="info">Benefits is hidden from screen sharing to protect your private details.</Alert>
        ) : null}

        {proposedFacts.length > 0 ? (
          <section aria-label="Details to confirm" className="flex flex-col gap-3">
            <PageHeading level="title">Please check these details</PageHeading>
            <div className="flex flex-col gap-3">
              {proposedFacts.map(({ key, fact }) => (
                <Panel key={key} className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-body-lg font-bold text-foreground">{questionCatalog[key].label}</div>
                    <PageText tone="secondary">
                      Suggested: {formatFactValue(fact.value, benefits.today)}
                      {fact.source.tag === "EnteredByCaregiver" ? ` · from ${helperName}` : fact.source.tag === "FromDocument" ? " · from a saved paper" : ""}
                    </PageText>
                  </div>
                  <Button
                    variant="tinted"
                    size="pill"
                    onClick={() => void run((care) => care.confirmBenefitFact(key))}
                  >
                    <Check size={22} aria-hidden />
                    Yes, that’s right
                  </Button>
                </Panel>
              ))}
            </div>
          </section>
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
