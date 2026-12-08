# Benefits

Grace helps the senior find state and federal programs she may qualify for, prepares each application, and follows it by what really happened. The engine is pure: it screens her confirmed facts against a catalog of public rules kept as data, each program written as alternative paths of criteria that meet, fail or are not known yet. Missing data is never a yes and never a no, a fact read from a document counts only after a person confirms it, a stale rule or an uncovered state says "not set up", and Grace asks only the question that unblocks the most programs. Only the senior's own tap on the tablet, or a caregiver's in the Companion, sends an application; Grace prepares and points, never submits, and never fills a Social Security number, Medicare number or bank detail. Status moves only on evidence: a confirmation page or agency email for "sent", and a letter a person confirmed for a decision. Benefits are as private as the vault: the senior, the primary caregiver, and an editor the senior chose are the only people who see or change them. While the senior shares her screen, Benefits hides itself from the helper like Passwords and Documents do ([video calls with screen help](./calling.md)), and Grace reads its facts only while Benefits is open. The screening runs in the enclave; the tablet and the Companion read its results.

The access that lets an editor manage benefits is set in the [Care Circle](./careCircle.md).

## Story: Find help I may qualify for

> As an older adult, I want Grace to tell me which programs may help me, with
> the rule each answer rests on, asking me as few questions as she can and never
> guessing.

### Facts carry where they came from, and a fact read from a document counts only once a person confirms it

Each fact holds its value, where it came from (said by the senior, entered by a caregiver, read from a document, or a saved detail) and whether it is proposed or confirmed. A fact read from a document names that document, which stays in Documents and opens from there ("Medicare summary · Open in Documents"); Benefits keeps no copy of it. The senior and caregivers who manage benefits enter confirmed facts in their own name; the enclave proposes facts it read from a document, which count for nothing until the senior or such a caregiver confirms them. A value must fit its field: amounts are ranges in cents, a household has at least one person, and a residence names a state.

A tablet in the synthetic pilot displays a validated state from the enclave.
If a reply arrives with an earlier revision than the state in view, the tablet
keeps the newer state.

```quint
type BenefitsActor = SeniorOnTablet | PrimaryInCompanion | EditorInCompanion | BenefitsEnclave | GraceAgent | ConciergeDesk
type Tapper = NoTap | PersonOnTablet | CaregiverInCompanion
type FieldKey =
  Residence
  | BirthDay
  | HouseholdSize
  | MonthlyIncome
  | CountableAssets
  | MedicareA
  | MedicareB
  | MedicareD
  | Medicaid
  | DisabilityBenefit
  | DailyHelp
  | CitizenOrQualified
  | Homeowner
  | PaysHeating
  | Veteran
type FactValue =
  Amount({ lo: int, hi: int })
  | YesNo({ yes: bool })
  | OnDay({ day: int })
  | Count({ n: int })
  | Place({ stateCode: str, countyFips: str })
type Provenance = SaidByPerson | EnteredByCaregiver | FromDocument({ doc: str }) | FromSavedDetail
type Confirmation = Proposed | Confirmed
type Fact = { value: FactValue, source: Provenance, status: Confirmation, confirmedBy: Tapper }
type Criterion =
  AgeAtLeast({ years: int })
  | IncomeAtMostFpl({ basisPoints: int, disregardCents: int })
  | IncomeAtMostCents({ cents: int })
  | AssetsAtMostCents({ assetCents: int })
  | HasMedicareA
  | HasMedicareB
  | HasMedicareD
  | GetsMedicaid
  | GetsDisabilityBenefit
  | IsCitizenOrQualified
  | IsHomeowner
  | PaysOwnHeating
  | ResidesInState({ inState: str })
  | ResidesInCounty({ fips: str })
  | EnrolledInAny({ programs: Set[str] })
type ChannelKind = Online | PaperForm | ByPhone | InPerson | ReferOnly
type Program = {
  id: str,
  plainName: str,
  channel: ChannelKind,
  origin: str,
  stateLevel: bool,
  paths: List[List[Criterion]],
  reviewBy: int,
  deemedBy: Set[str],
  sourcePublisher: str,
  sourceUrl: str,
  sourceQuote: str,
  effective: int
}
type Fpl = { baseCents: int, perExtraCents: int, expires: int }
type Catalog = { version: int, fpl: Fpl, coveredStates: Set[str], programs: List[Program] }
type CasePhase = Ready | AtAgency | SentUnconfirmed | Submitted | MoreAsked | Approved | Denied | Withdrawn
type Evidence = NoEvidence | ConfirmationPage | AgencyEmail | LetterConfirmed
type LetterSays = SaysApproved | SaysDenied | AsksForMore
type BenefitCase = {
  caseId: str,
  program: str,
  channel: ChannelKind,
  listedOrigin: str,
  openedOrigin: str,
  phase: CasePhase,
  packetRevision: int,
  tappedBy: Tapper,
  evidence: Evidence,
  letterBy: Tapper,
  deadline: int,
  deadlineOnCalendar: bool,
  scamFlagged: bool,
  moreAnswered: bool
}
type Benefits = {
  catalog: Catalog,
  facts: FieldKey -> Fact,
  alreadyHas: Set[str],
  notForMe: Set[str],
  cases: List[BenefitCase],
  editorAccess: bool,
  today: int,
  revision: int
}

pure val noFact: Fact = { value: YesNo({ yes: false }), source: FromSavedDetail, status: Proposed, confirmedBy: NoTap }

pure val extraHelp: Program = {
  id: "extraHelp",
  plainName: "Help paying for medicines",
  channel: Online,
  origin: "https://www.ssa.gov",
  stateLevel: false,
  paths: List(List(HasMedicareA, IncomeAtMostFpl({ basisPoints: 15000, disregardCents: 0 }))),
  reviewBy: 400,
  deemedBy: Set("msp"),
  sourcePublisher: "SSA",
  sourceUrl: "https://www.ssa.gov/extrahelp",
  sourceQuote: "Extra Help with Medicare prescription drug costs",
  effective: 1
}
pure val msp: Program = {
  id: "msp",
  plainName: "Help paying for Medicare",
  channel: PaperForm,
  origin: "https://medicaid.ohio.gov",
  stateLevel: true,
  paths: List(List(ResidesInState({ inState: "OH" }), HasMedicareA, IncomeAtMostFpl({ basisPoints: 13500, disregardCents: 2000 }))),
  reviewBy: 400,
  deemedBy: Set(),
  sourcePublisher: "Ohio Medicaid",
  sourceUrl: "https://medicaid.ohio.gov/msp",
  sourceQuote: "Medicare Savings Programs pay Medicare premiums",
  effective: 1
}
pure val lifeline: Program = {
  id: "lifeline",
  plainName: "Help paying for phone service",
  channel: Online,
  origin: "https://www.lifelinesupport.org",
  stateLevel: false,
  paths: List(List(EnrolledInAny({ programs: Set("snap", "medicaid") })), List(IncomeAtMostFpl({ basisPoints: 13500, disregardCents: 0 }))),
  reviewBy: 400,
  deemedBy: Set(),
  sourcePublisher: "FCC",
  sourceUrl: "https://www.fcc.gov/lifeline",
  sourceQuote: "Lifeline lowers the monthly cost of phone service",
  effective: 1
}
pure val homeCare: Program = {
  id: "homeCare",
  plainName: "Care at home",
  channel: ReferOnly,
  origin: "",
  stateLevel: true,
  paths: List(),
  reviewBy: 400,
  deemedBy: Set(),
  sourcePublisher: "Ohio Department of Aging",
  sourceUrl: "https://aging.ohio.gov",
  sourceQuote: "Home and community based services",
  effective: 1
}
pure val firstCatalog: Catalog = {
  version: 1,
  fpl: { baseCents: 1565000, perExtraCents: 550000, expires: 400 },
  coveredStates: Set("OH"),
  programs: List(extraHelp, msp, lifeline, homeCare)
}
pure val initial: Benefits = {
  catalog: firstCatalog,
  facts: Map(),
  alreadyHas: Set(),
  notForMe: Set(),
  cases: List(),
  editorAccess: false,
  today: 100,
  revision: 0
}

pure def newerBenefitsSnapshot(current: Benefits, reply: Benefits): Benefits =
  if (reply.revision >= current.revision) reply else current

pure val allFields: List[FieldKey] = List(
  Residence, BirthDay, HouseholdSize, MonthlyIncome, CountableAssets, MedicareA, MedicareB, MedicareD,
  Medicaid, DisabilityBenefit, DailyHelp, CitizenOrQualified, Homeowner, PaysHeating, Veteran
)

pure def mayManage(s: Benefits, by: BenefitsActor): bool =
  by == SeniorOnTablet or by == PrimaryInCompanion or (by == EditorInCompanion and s.editorAccess)

pure def tapperOf(by: BenefitsActor): Tapper =
  if (by == SeniorOnTablet) PersonOnTablet else CaregiverInCompanion

pure def factOf(facts: FieldKey -> Fact, key: FieldKey): Fact =
  if (facts.keys().contains(key)) facts.get(key) else noFact

pure def factCounts(facts: FieldKey -> Fact, key: FieldKey): bool =
  facts.keys().contains(key) and factOf(facts, key).status == Confirmed

pure def fits(key: FieldKey, value: FactValue): bool =
  match value {
    | Amount(x) => (key == MonthlyIncome or key == CountableAssets) and x.lo >= 0 and x.lo <= x.hi
    | YesNo(x) =>
      key == MedicareA or key == MedicareB or key == MedicareD or key == Medicaid or
        key == DisabilityBenefit or key == DailyHelp or key == CitizenOrQualified or
        key == Homeowner or key == PaysHeating or key == Veteran
    | OnDay(x) => key == BirthDay
    | Count(x) => key == HouseholdSize and x.n >= 1
    | Place(x) => key == Residence and x.stateCode != ""
  }

pure def proposedFact(value: FactValue, doc: str): Fact =
  { value: value, source: FromDocument({ doc: doc }), status: Proposed, confirmedBy: NoTap }

pure def proposedInto(facts: FieldKey -> Fact, key: FieldKey, value: FactValue, doc: str): FieldKey -> Fact =
  facts.put(key, proposedFact(value, doc))

pure def canSetFact(s: Benefits, key: FieldKey, value: FactValue, by: BenefitsActor): bool =
  mayManage(s, by) and fits(key, value)

pure def setFact(s: Benefits, key: FieldKey, value: FactValue, by: BenefitsActor): Benefits = {
  ...s,
  facts: s.facts.put(key, {
    value: value,
    source: if (by == SeniorOnTablet) SaidByPerson else EnteredByCaregiver,
    status: Confirmed,
    confirmedBy: tapperOf(by)
  }),
  revision: s.revision + 1
}

pure def canProposeFact(s: Benefits, key: FieldKey, value: FactValue, doc: str, by: BenefitsActor): bool =
  by == BenefitsEnclave and fits(key, value) and doc != ""

pure def proposeFact(s: Benefits, key: FieldKey, value: FactValue, doc: str, by: BenefitsActor): Benefits = {
  ...s,
  facts: proposedInto(s.facts, key, value, doc),
  revision: s.revision + 1
}

pure def canConfirmFact(s: Benefits, key: FieldKey, by: BenefitsActor): bool =
  mayManage(s, by) and s.facts.keys().contains(key) and factOf(s.facts, key).status == Proposed

pure def confirmFact(s: Benefits, key: FieldKey, by: BenefitsActor): Benefits = {
  ...s,
  facts: s.facts.put(key, { ...factOf(s.facts, key), status: Confirmed, confirmedBy: tapperOf(by) }),
  revision: s.revision + 1
}

pure def alwaysConfirmedFactsNameWhoConfirmed(s: Benefits): bool =
  allFields.every(f =>
    not(s.facts.keys().contains(f)) or
      ((factOf(s.facts, f).status == Confirmed implies factOf(s.facts, f).confirmedBy != NoTap) and
        (factOf(s.facts, f).status == Proposed implies factOf(s.facts, f).confirmedBy == NoTap) and
        fits(f, factOf(s.facts, f).value)))

pure def lawProposedFactNeverCounts(facts: FieldKey -> Fact, key: FieldKey, value: FactValue, doc: str): bool =
  not(factCounts(proposedInto(facts, key, value, doc), key))

pure val eval_witness_canConfirmFact = (
  ("proposeFact", MedicareA, YesNo({ yes: true }), "card1", BenefitsEnclave),
  ("confirmFact", MedicareA, SeniorOnTablet)
)
```

### Each criterion meets, fails or is not known, and a program may qualify only when one path fully meets

A criterion reads only confirmed facts: with the fact missing or only proposed it is not known, and it names that field. Income and savings are ranges: a range wholly under the limit meets it, one wholly over fails it, and one that straddles the limit is not known. An income limit set as a share of the federal poverty level is sized by her household. A path fails when any criterion fails, meets when every criterion meets, and otherwise is not known. A program may qualify only when one of its paths fully meets.

```quint
type Verdict = Meets | Fails | Unknown({ unknownField: FieldKey })
type PathVerdict = PathMeets | PathFails | PathUnknown({ pathField: FieldKey })
type MaybeField = NoField | SomeField({ someField: FieldKey })
type Screening =
  AlreadyHas
  | Deemed
  | MayQualify({ path: int })
  | NeedAnswers({ neededField: FieldKey })
  | Unlikely
  | ReferOnlyResult
  | NotSetUp
type PathScan = { at: int, found: int }

pure def yesNoVerdict(facts: FieldKey -> Fact, key: FieldKey): Verdict = {
  val v = factOf(facts, key).value
  if (not(factCounts(facts, key))) Unknown({ unknownField: key })
  else match v {
    | YesNo(x) => if (x.yes) Meets else Fails
    | _ => Unknown({ unknownField: key })
  }
}

pure def amountVerdict(facts: FieldKey -> Fact, key: FieldKey, limit: int): Verdict = {
  val v = factOf(facts, key).value
  if (not(factCounts(facts, key))) Unknown({ unknownField: key })
  else match v {
    | Amount(x) => if (x.hi <= limit) Meets else if (x.lo > limit) Fails else Unknown({ unknownField: key })
    | _ => Unknown({ unknownField: key })
  }
}

pure def householdSizeOf(facts: FieldKey -> Fact): int = {
  val v = factOf(facts, HouseholdSize).value
  if (not(factCounts(facts, HouseholdSize))) 0
  else match v {
    | Count(x) => x.n
    | _ => 0
  }
}

pure def stateOf(facts: FieldKey -> Fact): str = {
  val v = factOf(facts, Residence).value
  if (not(factCounts(facts, Residence))) ""
  else match v {
    | Place(x) => x.stateCode
    | _ => ""
  }
}

pure def countyOf(facts: FieldKey -> Fact): str = {
  val v = factOf(facts, Residence).value
  if (not(factCounts(facts, Residence))) ""
  else match v {
    | Place(x) => x.countyFips
    | _ => ""
  }
}

pure def ageVerdict(facts: FieldKey -> Fact, years: int, today: int): Verdict = {
  val v = factOf(facts, BirthDay).value
  if (not(factCounts(facts, BirthDay))) Unknown({ unknownField: BirthDay })
  else match v {
    | OnDay(x) => if (today - x.day >= years * 36525 / 100) Meets else Fails
    | _ => Unknown({ unknownField: BirthDay })
  }
}

pure def fplMonthlyCents(fpl: Fpl, householdSize: int, basisPoints: int): int =
  (fpl.baseCents + fpl.perExtraCents * (householdSize - 1)) * basisPoints / 10000 / 12

pure def placeVerdict(found: str, wanted: str): Verdict =
  if (found == "") Unknown({ unknownField: Residence }) else if (found == wanted) Meets else Fails

pure def verdict(facts: FieldKey -> Fact, has: Set[str], crit: Criterion, cat: Catalog, today: int): Verdict = {
  val householdN = householdSizeOf(facts)
  match crit {
    | AgeAtLeast(x) => ageVerdict(facts, x.years, today)
    | IncomeAtMostFpl(x) =>
      if (householdN < 1) Unknown({ unknownField: HouseholdSize })
      else amountVerdict(facts, MonthlyIncome, fplMonthlyCents(cat.fpl, householdN, x.basisPoints) + x.disregardCents)
    | IncomeAtMostCents(x) => amountVerdict(facts, MonthlyIncome, x.cents)
    | AssetsAtMostCents(x) => amountVerdict(facts, CountableAssets, x.assetCents)
    | HasMedicareA => yesNoVerdict(facts, MedicareA)
    | HasMedicareB => yesNoVerdict(facts, MedicareB)
    | HasMedicareD => yesNoVerdict(facts, MedicareD)
    | GetsMedicaid => yesNoVerdict(facts, Medicaid)
    | GetsDisabilityBenefit => yesNoVerdict(facts, DisabilityBenefit)
    | IsCitizenOrQualified => yesNoVerdict(facts, CitizenOrQualified)
    | IsHomeowner => yesNoVerdict(facts, Homeowner)
    | PaysOwnHeating => yesNoVerdict(facts, PaysHeating)
    | ResidesInState(x) => placeVerdict(stateOf(facts), x.inState)
    | ResidesInCounty(x) => placeVerdict(countyOf(facts), x.fips)
    | EnrolledInAny(x) => if (x.programs.exists(p => has.contains(p))) Meets else Fails
  }
}

pure def keepFirstUnknown(found: MaybeField, v: Verdict): MaybeField =
  match v {
    | Unknown(x) => if (found == NoField) SomeField({ someField: x.unknownField }) else found
    | _ => found
  }

pure def fieldOr(found: MaybeField, fallback: FieldKey): FieldKey =
  match found {
    | SomeField(x) => x.someField
    | NoField => fallback
  }

pure def pathVerdict(facts: FieldKey -> Fact, has: Set[str], path: List[Criterion], cat: Catalog, today: int): PathVerdict =
  if (path.some(cr => verdict(facts, has, cr, cat, today) == Fails)) PathFails
  else if (path.every(cr => verdict(facts, has, cr, cat, today) == Meets)) PathMeets
  else PathUnknown({
    pathField: fieldOr(path.foldl(NoField, (found, cr) => keepFirstUnknown(found, verdict(facts, has, cr, cat, today))), Residence)
  })

pure def nextFromPath(found: MaybeField, pv: PathVerdict): MaybeField =
  match pv {
    | PathUnknown(x) => if (found == NoField) SomeField({ someField: x.pathField }) else found
    | _ => found
  }

pure def scanPath(scan: PathScan, pv: PathVerdict): PathScan =
  { at: scan.at + 1, found: if (scan.found < 0 and pv == PathMeets) scan.at else scan.found }

pure def isFplCriterion(crit: Criterion): bool =
  match crit {
    | IncomeAtMostFpl(x) => true
    | _ => false
  }
```

### A stale rule or a state Grace does not cover says "not set up", and a program that needs an assessment is only referred

A program whose rule is past its review date, or that leans on a poverty table that has expired, is "not set up" rather than a guess. So is a state program when the senior's confirmed state has no rules in the catalog. A program that needs a functional assessment is only referred, never "may qualify". A program she already gets, or one another program she has makes her eligible for, needs no screening.

```quint
pure def screen(facts: FieldKey -> Fact, has: Set[str], prog: Program, cat: Catalog, today: int): Screening = {
  val stale = today > prog.reviewBy or (prog.paths.some(path => path.some(cr => isFplCriterion(cr))) and today > cat.fpl.expires)
  val uncovered = prog.stateLevel and stateOf(facts) != "" and not(cat.coveredStates.contains(stateOf(facts)))
  val scan = prog.paths.foldl({ at: 0, found: -1 }, (sc, path) => scanPath(sc, pathVerdict(facts, has, path, cat, today)))
  val firstOpen = prog.paths.foldl(NoField, (found, path) => nextFromPath(found, pathVerdict(facts, has, path, cat, today)))
  if (stale or uncovered) NotSetUp
  else if (prog.channel == ReferOnly) ReferOnlyResult
  else if (has.contains(prog.id)) AlreadyHas
  else if (prog.deemedBy.exists(d => has.contains(d))) Deemed
  else if (scan.found >= 0 and pathVerdict(facts, has, prog.paths.nthOr(scan.found, List()), cat, today) == PathMeets)
    MayQualify({ path: scan.found })
  else if (prog.paths.length() > 0 and prog.paths.every(path => pathVerdict(facts, has, path, cat, today) == PathFails))
    Unlikely
  else NeedAnswers({ neededField: fieldOr(firstOpen, Residence) })
}

pure def lawStaleRuleOrUncoveredStateIsNotSetUp(facts: FieldKey -> Fact, has: Set[str], prog: Program, cat: Catalog, today: int): bool =
  (today > prog.reviewBy or (prog.stateLevel and stateOf(facts) != "" and not(cat.coveredStates.contains(stateOf(facts))))) implies
    screen(facts, has, prog, cat, today) == NotSetUp

pure def isMayQualify(sc: Screening): bool =
  match sc {
    | MayQualify(x) => true
    | _ => false
  }

pure def lawReferOnlyNeverMayQualify(facts: FieldKey -> Fact, has: Set[str], prog: Program, cat: Catalog, today: int): bool =
  prog.channel == ReferOnly implies not(isMayQualify(screen(facts, has, prog, cat, today)))

pure def lawMayQualifyOnlyWhenAPathFullyMeets(facts: FieldKey -> Fact, has: Set[str], prog: Program, cat: Catalog, today: int): bool = {
  val sc = screen(facts, has, prog, cat, today)
  match sc {
    | MayQualify(x) =>
      prog.paths.nthOr(x.path, List()).every(cr => verdict(facts, has, cr, cat, today) == Meets)
    | _ => true
  }
}

pure def lawUnlikelyOnlyWhenEveryPathFails(facts: FieldKey -> Fact, has: Set[str], prog: Program, cat: Catalog, today: int): bool =
  screen(facts, has, prog, cat, today) == Unlikely implies
    prog.paths.length() > 0 and prog.paths.every(path => path.some(cr => verdict(facts, has, cr, cat, today) == Fails))

pure def lawUnknownNeverUnlikely(facts: FieldKey -> Fact, has: Set[str], prog: Program, cat: Catalog, today: int): bool =
  prog.paths.some(path => not(path.some(cr => verdict(facts, has, cr, cat, today) == Fails))) implies
    screen(facts, has, prog, cat, today) != Unlikely
```

### Grace asks only the question that unblocks the most programs, and stops when nothing is blocked

The next question is the field that the most programs still waiting on an answer need; it is asked only when at least one program needs it, so no question is ever wasted.

```quint
type Question = NoQuestion | Ask({ askField: FieldKey })
type BestField = { bestField: FieldKey, bestCount: int }

pure def needsField(sc: Screening, key: FieldKey): bool =
  match sc {
    | NeedAnswers(x) => x.neededField == key
    | _ => false
  }

pure def blockedCount(facts: FieldKey -> Fact, has: Set[str], cat: Catalog, today: int, key: FieldKey): int =
  cat.programs.foldl(0, (n, prog) => if (needsField(screen(facts, has, prog, cat, today), key)) n + 1 else n)

pure def pickBetter(best: BestField, key: FieldKey, count: int): BestField =
  if (count > best.bestCount) { bestField: key, bestCount: count } else best

pure def nextQuestion(facts: FieldKey -> Fact, has: Set[str], cat: Catalog, today: int): Question = {
  val best = allFields.foldl({ bestField: Residence, bestCount: 0 }, (b, f) => pickBetter(b, f, blockedCount(facts, has, cat, today, f)))
  if (blockedCount(facts, has, cat, today, best.bestField) > 0) Ask({ askField: best.bestField }) else NoQuestion
}

pure def lawNextQuestionUnblocksAProgram(facts: FieldKey -> Fact, has: Set[str], cat: Catalog, today: int): bool = {
  val q = nextQuestion(facts, has, cat, today)
  match q {
    | Ask(x) => blockedCount(facts, has, cat, today, x.askField) > 0
    | NoQuestion => true
  }
}

pure def screenOf(s: Benefits, programId: str): Screening =
  s.catalog.programs.foldl(NotSetUp, (found, prog) => if (prog.id == programId) screen(s.facts, s.alreadyHas, prog, s.catalog, s.today) else found)

pure def sometimesFirstCheckMayQualify(s: Benefits): bool = isMayQualify(screenOf(s, "extraHelp"))

pure def sometimesUncoveredStateNotSetUp(s: Benefits): bool =
  stateOf(s.facts) == "NV" and screenOf(s, "msp") == NotSetUp

pure val eval_witness_sometimesFirstCheckMayQualify = (
  ("setFact", MedicareA, YesNo({ yes: true }), SeniorOnTablet),
  ("setFact", HouseholdSize, Count({ n: 1 }), SeniorOnTablet),
  ("setFact", MonthlyIncome, Amount({ lo: 100000, hi: 120000 }), SeniorOnTablet)
)
pure val eval_witness_sometimesUncoveredStateNotSetUp =
  ("setFact", Residence, Place({ stateCode: "NV", countyFips: "32003" }), SeniorOnTablet)
```

### The catalog is versioned public data, and every program cites its source

The enclave loads a newer catalog only when every program in it names its publisher, link, quoted rule and effective date, every screened program has at least one path, and every online program lists the one origin Grace may open. The clock the screening uses only moves forward.

```quint
pure def programWellFormed(prog: Program): bool =
  prog.id != "" and prog.sourcePublisher != "" and prog.sourceUrl != "" and prog.sourceQuote != "" and prog.effective > 0 and
    (prog.channel != ReferOnly implies prog.paths.length() > 0) and
    (prog.channel == Online or prog.channel == PaperForm implies prog.origin != "")

pure def canLoadCatalog(s: Benefits, cat: Catalog, by: BenefitsActor): bool =
  by == BenefitsEnclave and cat.version > s.catalog.version and cat.programs.every(prog => programWellFormed(prog))

pure def loadCatalog(s: Benefits, cat: Catalog, by: BenefitsActor): Benefits = { ...s, catalog: cat }

pure def canObserveDay(s: Benefits, day: int, by: BenefitsActor): bool =
  by == BenefitsEnclave and day > s.today

pure def observeDay(s: Benefits, day: int, by: BenefitsActor): Benefits = { ...s, today: day }

pure def alwaysCatalogProgramsCiteASource(s: Benefits): bool =
  s.catalog.programs.every(prog => programWellFormed(prog))

pure def stepClockAndCatalogOnlyMoveForward(before: Benefits, after: Benefits): bool =
  after.today >= before.today and after.catalog.version >= before.catalog.version and after.revision >= before.revision

pure val catValues = Set(
  firstCatalog,
  { ...firstCatalog, version: 2, fpl: { baseCents: 1596000, perExtraCents: 560000, expires: 800 } },
  { ...firstCatalog, version: 3, programs: List(extraHelp, { ...msp, sourceQuote: "" }) }
)
pure val eval_witness_canLoadCatalog =
  ("loadCatalog", { ...firstCatalog, version: 2, fpl: { baseCents: 1596000, perExtraCents: 560000, expires: 800 } }, BenefitsEnclave)
```

## Story: See benefits on Home

> As an older adult, I want the Benefits card to tell me the one thing that
> matters: "Nothing checked yet" with "Ask Grace what help you can get." before
> we start, then "Heating help · send by Dec 7" when an application waits on
> me, "2 questions to answer", "You may qualify for 3", "Waiting to hear on 2"
> or "Checked Dec 1", and "Not set up" when Grace has no programs to check. It
> never says I qualify, only that I may. A program I said "Not for me" to stops
> being counted.

### The Benefits card shows one state, the most pressing first

The card's state is, in order: not set up when the catalog holds no programs; the application that waits on her, with its date, which warns when it is three days away or less; nothing checked yet before she has confirmed any fact or started any application; the number of questions that still block a program; the number of programs she may qualify for that she has neither applied to nor turned down; the number of applications sent and waiting for an answer; and otherwise the day it was last checked. "May qualify" counts only programs whose rule a path fully meets, and "waiting to hear" only applications that were sent.

```quint
type BenefitsGlance =
  BenefitsNotSetUp
  | NothingCheckedYet
  | WaitsOnHer({ waitingProgram: str, sendBy: int, soon: bool })
  | QuestionsToAnswer({ questions: int })
  | MayQualifyFor({ mayCount: int })
  | WaitingToHear({ sentCount: int })
  | CheckedOn({ checkedDay: int })
type WaitingCase = { found: bool, waitingId: str, waitingBy: int }

pure def waitsOnHer(k: BenefitCase): bool =
  k.phase == Ready or k.phase == AtAgency or (k.phase == MoreAsked and not(k.moreAnswered))

pure def firstWaiting(s: Benefits): WaitingCase =
  s.cases.foldl({ found: false, waitingId: "", waitingBy: 0 }, (w, k) =>
    if (not(w.found) and waitsOnHer(k)) { found: true, waitingId: k.program, waitingBy: k.deadline } else w)

pure def questionCount(s: Benefits): int =
  allFields.foldl(0, (n, f) => if (blockedCount(s.facts, s.alreadyHas, s.catalog, s.today, f) > 0) n + 1 else n)

pure def mayQualifyCount(s: Benefits): int =
  s.catalog.programs.foldl(0, (n, prog) =>
    if (isMayQualify(screen(s.facts, s.alreadyHas, prog, s.catalog, s.today)) and not(s.notForMe.contains(prog.id)) and
      not(s.cases.some(k => k.program == prog.id and isOpen(k)))) n + 1 else n)

pure def sentCount(s: Benefits): int =
  s.cases.foldl(0, (n, k) => if (k.phase == SentUnconfirmed or k.phase == Submitted) n + 1 else n)

pure def anyFactConfirmed(s: Benefits): bool = allFields.some(f => factCounts(s.facts, f))

pure def benefitsGlance(s: Benefits): BenefitsGlance = {
  val waiting = firstWaiting(s)
  if (s.catalog.programs.length() == 0) BenefitsNotSetUp
  else if (waiting.found)
    WaitsOnHer({ waitingProgram: waiting.waitingId, sendBy: waiting.waitingBy, soon: waiting.waitingBy > 0 and waiting.waitingBy - s.today <= 3 })
  else if (not(anyFactConfirmed(s)) and s.cases.length() == 0) NothingCheckedYet
  else if (questionCount(s) > 0) QuestionsToAnswer({ questions: questionCount(s) })
  else if (mayQualifyCount(s) > 0) MayQualifyFor({ mayCount: mayQualifyCount(s) })
  else if (sentCount(s) > 0) WaitingToHear({ sentCount: sentCount(s) })
  else CheckedOn({ checkedDay: s.today })
}

pure def lawMayQualifyCountsOnlyProgramsAPathMeets(s: Benefits): bool = {
  val g = benefitsGlance(s)
  match g {
    | MayQualifyFor(x) => x.mayCount > 0 and s.catalog.programs.some(prog => isMayQualify(screen(s.facts, s.alreadyHas, prog, s.catalog, s.today)))
    | _ => true
  }
}

pure def lawWaitingCountsOnlySentApplications(s: Benefits): bool = {
  val g = benefitsGlance(s)
  match g {
    | WaitingToHear(x) => x.sentCount > 0 and s.cases.some(k => k.phase == SentUnconfirmed or k.phase == Submitted)
    | _ => true
  }
}

pure def lawSendByWarnsWithinThreeDays(s: Benefits): bool = {
  val g = benefitsGlance(s)
  match g {
    | WaitsOnHer(x) => x.soon iff (x.sendBy > 0 and x.sendBy - s.today <= 3)
    | _ => true
  }
}

pure def lawNotSetUpOnlyWithoutPrograms(s: Benefits): bool =
  (benefitsGlance(s) == BenefitsNotSetUp) iff (s.catalog.programs.length() == 0)
```

### "Not for me" stops a program being counted, and she can change her mind

The senior or a caregiver who manages benefits may say "Not for me" to a program, which then no longer counts towards "You may qualify for"; saying it again for the same program does nothing, and an application can still be started for it later.

```quint
pure def canSayNotForMe(s: Benefits, programId: str, by: BenefitsActor): bool =
  mayManage(s, by) and s.catalog.programs.some(prog => prog.id == programId) and not(s.notForMe.contains(programId))

pure def sayNotForMe(s: Benefits, programId: str, by: BenefitsActor): Benefits =
  { ...s, notForMe: s.notForMe.union(Set(programId)), revision: s.revision + 1 }

pure def sometimesSaidNotForMe(s: Benefits): bool = s.notForMe.contains("lifeline")

pure val eval_witness_sometimesSaidNotForMe = ("sayNotForMe", "lifeline", SeniorOnTablet)
```

## Story: Apply only with my own tap

> As an older adult, I want one review before anything goes anywhere: on a
> program's page "Start application" opens a single review of what will be
> shared, the documents that go with it and what is still missing, and its one
> button, "Go to ssa.gov", opens the agency's own site for me to finish; a paper
> program says "Ask Susan to mail it". Grace gets everything ready and shows me
> where to tap, but nothing is ever sent unless I, or my caregiver in the
> Companion, taps the agency's own Submit.

### A case starts only for a program she may qualify for, and only a person's own tap sends it

The senior or a caregiver who manages benefits gets an application ready only for a program the engine says she may qualify for, never for one she already has or is deemed into, and at most one open case per program. For an online program Grace opens only the origin the catalog lists for it; for a paper form the packet is mailed. The step to "sent" is always a tap: the senior's on the tablet or a caregiver's in the Companion. Grace, the concierge and the enclave never tap.

```quint
pure def caseOf(s: Benefits, caseId: str): BenefitCase =
  s.cases.foldl(
    {
      caseId: "", program: "", channel: ReferOnly, listedOrigin: "", openedOrigin: "", phase: Withdrawn,
      packetRevision: 0, tappedBy: NoTap, evidence: NoEvidence, letterBy: NoTap, deadline: 0,
      deadlineOnCalendar: false, scamFlagged: false, moreAnswered: false
    },
    (found, k) => if (k.caseId == caseId) k else found
  )

pure def hasCase(s: Benefits, caseId: str): bool = s.cases.some(k => k.caseId == caseId)

pure def programOf(s: Benefits, programId: str): Program =
  s.catalog.programs.foldl(homeCare, (found, prog) => if (prog.id == programId) prog else found)

pure def isOpen(k: BenefitCase): bool = k.phase != Withdrawn and k.phase != Denied

pure def canPrepareCase(s: Benefits, caseId: str, programId: str, by: BenefitsActor): bool =
  mayManage(s, by) and caseId != "" and not(hasCase(s, caseId)) and
    s.catalog.programs.some(prog => prog.id == programId) and
    not(s.cases.some(k => k.program == programId and isOpen(k))) and
    isMayQualify(screenOf(s, programId))

pure def prepareCase(s: Benefits, caseId: str, programId: str, by: BenefitsActor): Benefits = {
  val prog = programOf(s, programId)
  {
    ...s,
    cases: s.cases.append({
      caseId: caseId,
      program: programId,
      channel: prog.channel,
      listedOrigin: prog.origin,
      openedOrigin: "",
      phase: Ready,
      packetRevision: 1,
      tappedBy: NoTap,
      evidence: NoEvidence,
      letterBy: NoTap,
      deadline: 0,
      deadlineOnCalendar: false,
      scamFlagged: false,
      moreAnswered: false
    }),
    revision: s.revision + 1
  }
}

pure def canOpenAgencySite(s: Benefits, caseId: str, by: BenefitsActor): bool =
  mayManage(s, by) and hasCase(s, caseId) and caseOf(s, caseId).phase == Ready and
    caseOf(s, caseId).channel == Online and caseOf(s, caseId).listedOrigin != "" and not(caseOf(s, caseId).scamFlagged)

pure def openAgencySite(s: Benefits, caseId: str, by: BenefitsActor): Benefits = {
  ...s,
  cases: s.cases.listMap(k =>
    if (k.caseId == caseId and k.phase == Ready and k.channel == Online and k.listedOrigin != "" and not(k.scamFlagged))
      { ...k, phase: AtAgency, openedOrigin: k.listedOrigin }
    else k),
  revision: s.revision + 1
}

pure def canRecordTap(s: Benefits, caseId: str, by: BenefitsActor): bool =
  mayManage(s, by) and hasCase(s, caseId) and
    ((caseOf(s, caseId).phase == AtAgency and caseOf(s, caseId).channel == Online) or
      (caseOf(s, caseId).phase == Ready and caseOf(s, caseId).channel == PaperForm))

pure def recordTap(s: Benefits, caseId: str, by: BenefitsActor): Benefits = {
  ...s,
  cases: s.cases.listMap(k =>
    if (k.caseId == caseId and not(k.scamFlagged) and
      ((k.phase == AtAgency and k.channel == Online) or (k.phase == Ready and k.channel == PaperForm)))
      { ...k, phase: SentUnconfirmed, openedOrigin: "", tappedBy: tapperOf(by), evidence: NoEvidence }
    else k),
  revision: s.revision + 1
}

pure def sentOrLater(k: BenefitCase): bool =
  k.phase == SentUnconfirmed or k.phase == Submitted or k.phase == MoreAsked or k.phase == Approved or k.phase == Denied

pure def alwaysOnlyATapSubmits(s: Benefits): bool =
  s.cases.every(k => sentOrLater(k) implies k.tappedBy != NoTap)

pure def alwaysWalkthroughOnListedOrigin(s: Benefits): bool =
  s.cases.every(k =>
    (k.phase == AtAgency implies k.channel == Online and k.listedOrigin != "" and k.openedOrigin == k.listedOrigin) and
      (k.phase != AtAgency implies k.openedOrigin == ""))

pure def lawGraceNeverSubmits(s: Benefits, caseId: str): bool =
  not(canRecordTap(s, caseId, GraceAgent)) and not(canRecordTap(s, caseId, ConciergeDesk)) and
    not(canRecordTap(s, caseId, BenefitsEnclave))

pure def lawDeemedProgramGetsNoCase(s: Benefits, caseId: str, programId: str, by: BenefitsActor): bool =
  (screenOf(s, programId) == Deemed or screenOf(s, programId) == AlreadyHas) implies
    not(canPrepareCase(s, caseId, programId, by))
```

### A page asking for a fee stops the walkthrough, and changing the packet asks for a new tap

Applying is free: when an agency page asks for a fee, the enclave flags the case as a likely scam and the walkthrough stops, back at the review step. Any change to a prepared packet makes it a new revision, and a tap given for the old one no longer counts.

```quint
pure def canFeeAsked(s: Benefits, caseId: str, by: BenefitsActor): bool =
  by == BenefitsEnclave and hasCase(s, caseId) and caseOf(s, caseId).phase == AtAgency

pure def feeAsked(s: Benefits, caseId: str, by: BenefitsActor): Benefits = {
  ...s,
  cases: s.cases.listMap(k =>
    if (k.caseId == caseId and k.phase == AtAgency) { ...k, phase: Ready, openedOrigin: "", scamFlagged: true } else k),
  revision: s.revision + 1
}

pure def canRevisePacket(s: Benefits, caseId: str, by: BenefitsActor): bool =
  mayManage(s, by) and hasCase(s, caseId) and (caseOf(s, caseId).phase == Ready or caseOf(s, caseId).phase == AtAgency)

pure def revisePacket(s: Benefits, caseId: str, by: BenefitsActor): Benefits = {
  ...s,
  cases: s.cases.listMap(k =>
    if (k.caseId == caseId and (k.phase == Ready or k.phase == AtAgency))
      { ...k, phase: Ready, openedOrigin: "", packetRevision: k.packetRevision + 1, tappedBy: NoTap, scamFlagged: false }
    else k),
  revision: s.revision + 1
}

pure def alwaysFeePageStopsWalkthrough(s: Benefits): bool =
  s.cases.every(k => k.scamFlagged implies k.phase == Ready)

pure def stepRevisedPacketClearsTap(before: Benefits, via: str, after: Benefits): bool =
  via == "revisePacket" implies after.cases.every(k => k.phase == Ready implies k.tappedBy == NoTap)

pure def alwaysReadyPacketHasNoTap(s: Benefits): bool =
  s.cases.every(k => (k.phase == Ready or k.phase == AtAgency) implies k.tappedBy == NoTap and k.packetRevision >= 1)
```

### Grace never fills or speaks a Social Security number, Medicare number or bank detail, and fills the rest only on the agency's listed site

Grace fills a form only on the page of the origin the catalog lists for that program, never on any other site. There she may fill the senior's name, address, phone, birth date, household, income range and Medicare dates, and point at everything else; this is wider than the name, phone and address Grace fills on other sites, and is allowed only here. The Social Security number, the Medicare number and bank details are always typed by the senior or her caregiver.

```quint
type FormField = NameField | AddressField | PhoneField | BirthDateField | HouseholdField | IncomeRangeField | MedicareDatesField | SsnField | MedicareNumberField | BankField

pure def isSecretIdentifier(formField: FormField): bool =
  formField == SsnField or formField == MedicareNumberField or formField == BankField

pure def graceMayFill(formField: FormField): bool = not(isSecretIdentifier(formField))

pure def graceMayFillOn(formField: FormField, pageOrigin: str, listedOrigin: str): bool =
  listedOrigin != "" and pageOrigin == listedOrigin and graceMayFill(formField)

pure def lawSecretIdentifiersNeverFilled(formField: FormField): bool =
  isSecretIdentifier(formField) implies not(graceMayFill(formField))

pure def lawGraceFillsOnlyOnTheListedOrigin(formField: FormField, pageOrigin: str, listedOrigin: str): bool =
  not(graceMayFillOn(formField, pageOrigin, "")) and
    (pageOrigin != listedOrigin implies not(graceMayFillOn(formField, pageOrigin, listedOrigin))) and
    not(graceMayFillOn(SsnField, listedOrigin, listedOrigin)) and
    not(graceMayFillOn(MedicareNumberField, listedOrigin, listedOrigin)) and
    not(graceMayFillOn(BankField, listedOrigin, listedOrigin))
```

## Story: Follow an application by what really happened

> As an older adult, I want each application's status to show only what really
> happened, with every deadline on my calendar, and never "approved" unless a
> letter says so.

### "Sent" needs an observed confirmation, and a decision needs a letter a person confirmed

After the tap a case is "sent, not confirmed" until the enclave observes the agency's confirmation page or email. Approved, denied or asked for more needs a letter whose meaning the senior or a caregiver who manages benefits confirmed. Answering a request for more is another tap.

```quint
pure def canRecordEvidence(s: Benefits, caseId: str, evidence: Evidence, by: BenefitsActor): bool =
  by == BenefitsEnclave and hasCase(s, caseId) and caseOf(s, caseId).phase == SentUnconfirmed and
    (evidence == ConfirmationPage or evidence == AgencyEmail)

pure def recordEvidence(s: Benefits, caseId: str, evidence: Evidence, by: BenefitsActor): Benefits = {
  ...s,
  cases: s.cases.listMap(k =>
    if (k.caseId == caseId and k.phase == SentUnconfirmed) { ...k, phase: Submitted, evidence: evidence } else k),
  revision: s.revision + 1
}

pure def canConfirmLetter(s: Benefits, caseId: str, says: LetterSays, date: int, by: BenefitsActor): bool =
  mayManage(s, by) and hasCase(s, caseId) and date >= 0 and (says == AsksForMore implies date > 0) and
    (caseOf(s, caseId).phase == SentUnconfirmed or caseOf(s, caseId).phase == Submitted or caseOf(s, caseId).phase == MoreAsked)

pure def confirmLetter(s: Benefits, caseId: str, says: LetterSays, date: int, by: BenefitsActor): Benefits = {
  ...s,
  cases: s.cases.listMap(k =>
    if (k.caseId == caseId and (k.phase == SentUnconfirmed or k.phase == Submitted or k.phase == MoreAsked)) {
      ...k,
      phase: if (says == SaysApproved) Approved else if (says == SaysDenied) Denied else MoreAsked,
      evidence: LetterConfirmed,
      letterBy: tapperOf(by),
      deadline: date,
      deadlineOnCalendar: date > 0
    } else k),
  revision: s.revision + 1
}

pure def canAnswerMoreAsked(s: Benefits, caseId: str, by: BenefitsActor): bool =
  mayManage(s, by) and hasCase(s, caseId) and caseOf(s, caseId).phase == MoreAsked

pure def answerMoreAsked(s: Benefits, caseId: str, by: BenefitsActor): Benefits = {
  ...s,
  cases: s.cases.listMap(k =>
    if (k.caseId == caseId and k.phase == MoreAsked) {
      ...k, phase: SentUnconfirmed, tappedBy: tapperOf(by), evidence: NoEvidence, letterBy: NoTap,
      deadline: 0, deadlineOnCalendar: false, moreAnswered: true
    } else k),
  revision: s.revision + 1
}

pure def canWithdrawCase(s: Benefits, caseId: str, by: BenefitsActor): bool =
  mayManage(s, by) and hasCase(s, caseId) and isOpen(caseOf(s, caseId)) and caseOf(s, caseId).phase != Approved

pure def withdrawCase(s: Benefits, caseId: str, by: BenefitsActor): Benefits = {
  ...s,
  cases: s.cases.listMap(k =>
    if (k.caseId == caseId) { ...k, phase: Withdrawn, openedOrigin: "", scamFlagged: false, deadline: 0, deadlineOnCalendar: false }
    else k),
  revision: s.revision + 1
}

pure def alwaysSentUnconfirmedWithoutEvidence(s: Benefits): bool =
  s.cases.every(k =>
    (k.phase == SentUnconfirmed implies k.evidence == NoEvidence) and
      (k.phase == Submitted implies (k.evidence == ConfirmationPage or k.evidence == AgencyEmail)))

pure def alwaysDecisionHasConfirmedLetter(s: Benefits): bool =
  s.cases.every(k =>
    (k.phase == Approved or k.phase == Denied or k.phase == MoreAsked) implies
      k.evidence == LetterConfirmed and k.letterBy != NoTap)
```

### Every deadline, renewal and appeal date is on the calendar

A date the agency asks for more by, an appeal date after a denial and a renewal date after an approval each go on the calendar, with its reminders, when the case records it. A request for more always has its due date.

```quint
pure def alwaysDeadlineOnCalendar(s: Benefits): bool =
  s.cases.every(k =>
    (k.deadline > 0 implies k.deadlineOnCalendar) and (k.deadlineOnCalendar implies k.deadline > 0) and
      (k.phase == MoreAsked implies k.deadline > 0) and k.deadline >= 0)

pure def sometimesApprovedWithRenewal(s: Benefits): bool =
  s.cases.some(k => k.phase == Approved and k.deadline > 0 and k.deadlineOnCalendar and k.evidence == LetterConfirmed)

pure def sometimesPaperMailedThenLetter(s: Benefits): bool =
  s.cases.some(k => k.channel == PaperForm and k.evidence == LetterConfirmed and k.tappedBy == CaregiverInCompanion)

pure def sometimesMoreAskedAnswered(s: Benefits): bool =
  s.cases.some(k => k.moreAnswered and k.phase == SentUnconfirmed)

pure val eval_witness_sometimesApprovedWithRenewal = (
  ("setFact", MedicareA, YesNo({ yes: true }), SeniorOnTablet),
  ("setFact", HouseholdSize, Count({ n: 1 }), SeniorOnTablet),
  ("setFact", MonthlyIncome, Amount({ lo: 100000, hi: 120000 }), SeniorOnTablet),
  ("prepareCase", "c1", "extraHelp", SeniorOnTablet),
  ("openAgencySite", "c1", SeniorOnTablet),
  ("recordTap", "c1", SeniorOnTablet),
  ("recordEvidence", "c1", ConfirmationPage, BenefitsEnclave),
  ("confirmLetter", "c1", SaysApproved, 465, SeniorOnTablet)
)
pure val eval_witness_sometimesPaperMailedThenLetter = (
  ("setFact", Residence, Place({ stateCode: "OH", countyFips: "39049" }), PrimaryInCompanion),
  ("setFact", MedicareA, YesNo({ yes: true }), SeniorOnTablet),
  ("setFact", HouseholdSize, Count({ n: 1 }), SeniorOnTablet),
  ("setFact", MonthlyIncome, Amount({ lo: 100000, hi: 120000 }), SeniorOnTablet),
  ("prepareCase", "c2", "msp", SeniorOnTablet),
  ("recordTap", "c2", PrimaryInCompanion),
  ("confirmLetter", "c2", SaysDenied, 200, SeniorOnTablet)
)
pure val eval_witness_sometimesMoreAskedAnswered = (
  ("setFact", MedicareA, YesNo({ yes: true }), SeniorOnTablet),
  ("setFact", HouseholdSize, Count({ n: 1 }), SeniorOnTablet),
  ("setFact", MonthlyIncome, Amount({ lo: 100000, hi: 120000 }), SeniorOnTablet),
  ("prepareCase", "c1", "extraHelp", SeniorOnTablet),
  ("openAgencySite", "c1", SeniorOnTablet),
  ("recordTap", "c1", SeniorOnTablet),
  ("confirmLetter", "c1", AsksForMore, 150, SeniorOnTablet),
  ("answerMoreAsked", "c1", SeniorOnTablet)
)
pure val eval_witness_canFeeAsked = (
  ("setFact", MedicareA, YesNo({ yes: true }), SeniorOnTablet),
  ("setFact", HouseholdSize, Count({ n: 1 }), SeniorOnTablet),
  ("setFact", MonthlyIncome, Amount({ lo: 100000, hi: 120000 }), SeniorOnTablet),
  ("prepareCase", "c1", "extraHelp", SeniorOnTablet),
  ("openAgencySite", "c1", SeniorOnTablet),
  ("feeAsked", "c1", BenefitsEnclave)
)
```

## Story: Let my caregiver help with benefits

> As an older adult, I want my primary caregiver, and an editor only if I say
> so, to fill in and follow my benefits, with everything they enter carrying
> their name.

### Only the senior, the primary caregiver and an editor she chose see or change benefits

Seeing benefits and every change to them needs benefits access: the senior and the primary caregiver hold it, an editor holds it only while the Care Circle says the senior gave it, and the concierge, Grace and anyone else never do. Facts a caregiver enters count as confirmed and say a caregiver entered them, so the senior can see and change them.

```quint
pure def mayView(s: Benefits, by: BenefitsActor): bool = mayManage(s, by)

pure def canSyncEditorAccess(s: Benefits, on: bool, by: BenefitsActor): bool =
  by == BenefitsEnclave and on != s.editorAccess

pure def syncEditorAccess(s: Benefits, on: bool, by: BenefitsActor): Benefits = { ...s, editorAccess: on }

pure def canMarkAlreadyHas(s: Benefits, programId: str, by: BenefitsActor): bool =
  mayManage(s, by) and programId != "" and not(s.alreadyHas.contains(programId))

pure def markAlreadyHas(s: Benefits, programId: str, by: BenefitsActor): Benefits = {
  ...s,
  alreadyHas: s.alreadyHas.union(Set(programId)),
  revision: s.revision + 1
}

pure def lawBenefitsVisibleOnlyWithManageBenefits(s: Benefits, key: FieldKey, value: FactValue, caseId: str, by: BenefitsActor): bool =
  (not(mayView(s, by)) implies
    not(canSetFact(s, key, value, by)) and not(canConfirmFact(s, key, by)) and
      not(canPrepareCase(s, caseId, caseId, by)) and not(canRecordTap(s, caseId, by)) and
      not(canMarkAlreadyHas(s, caseId, by)) and not(canConfirmLetter(s, caseId, SaysApproved, 1, by))) and
    not(mayView(s, ConciergeDesk)) and not(mayView(s, GraceAgent)) and
    (mayView(s, EditorInCompanion) iff s.editorAccess)

pure def sometimesCaregiverCompletesProfile(s: Benefits): bool =
  factOf(s.facts, MonthlyIncome).source == EnteredByCaregiver and factOf(s.facts, MonthlyIncome).status == Confirmed and
    s.facts.keys().contains(MonthlyIncome)

pure val keyValues = Set(Residence, HouseholdSize, MonthlyIncome, MedicareA, BirthDay, Medicaid)
pure val valueValues = Set(
  Amount({ lo: 100000, hi: 120000 }),
  Amount({ lo: 150000, hi: 260000 }),
  YesNo({ yes: true }),
  YesNo({ yes: false }),
  Count({ n: 1 }),
  OnDay({ day: -25000 }),
  Place({ stateCode: "OH", countyFips: "39049" }),
  Place({ stateCode: "NV", countyFips: "32003" })
)
pure val caseIdValues = Set("", "c1", "c2")
pure val programIdValues = Set("extraHelp", "msp", "lifeline", "homeCare")
pure val dateValues = Set(0, 150, 465)
pure val dayValues = Set(100, 120, 500)
pure val todayValues = Set(100, 500)
pure val docValues = Set("", "card1")
pure val hasValues = Set(Set(), Set("msp"), Set("snap"))
pure val progValues = Set(extraHelp, msp, lifeline, homeCare)
pure val factsValues = Set(
  Map(),
  Map().put(MedicareA, { value: YesNo({ yes: true }), source: SaidByPerson, status: Confirmed, confirmedBy: PersonOnTablet }),
  Map()
    .put(MedicareA, { value: YesNo({ yes: true }), source: SaidByPerson, status: Confirmed, confirmedBy: PersonOnTablet })
    .put(HouseholdSize, { value: Count({ n: 1 }), source: SaidByPerson, status: Confirmed, confirmedBy: PersonOnTablet })
    .put(MonthlyIncome, { value: Amount({ lo: 150000, hi: 260000 }), source: EnteredByCaregiver, status: Confirmed, confirmedBy: CaregiverInCompanion })
    .put(Residence, { value: Place({ stateCode: "NV", countyFips: "32003" }), source: FromDocument({ doc: "card1" }), status: Proposed, confirmedBy: NoTap })
)
pure val sValues = Set(
  initial,
  setFact(setFact(setFact(initial, MedicareA, YesNo({ yes: true }), SeniorOnTablet), HouseholdSize, Count({ n: 1 }), SeniorOnTablet), MonthlyIncome, Amount({ lo: 100000, hi: 120000 }), SeniorOnTablet),
  { ...initial, editorAccess: true, alreadyHas: Set("msp") },
  { ...initial, catalog: { ...firstCatalog, programs: List() } }
)
pure val eval_witness_sometimesCaregiverCompletesProfile =
  ("setFact", MonthlyIncome, Amount({ lo: 150000, hi: 260000 }), PrimaryInCompanion)
```
