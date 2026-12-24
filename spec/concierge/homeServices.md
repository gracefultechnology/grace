# Services: find, price and hire home help with the person's own tap

Services finds a plumber, cleaner, handyman, yard worker, electrician, or help with errands such as a dry-cleaning pickup. Margaret sets it up herself on the tablet (her home address, her limit, the pros she trusts), and Susan, her caregiver, can help from the Companion. The person picks a kind of help or tells Grace what is wrong, and Grace turns that into a short job summary without personal health details. Grace asks the family's Trusted Pros first, then up to three well-rated local businesses found through Google Places, by calling each business's own phone number from Grace's own number with the summary and the ZIP code only ("Grace is asking around"; when a person from Grace's team takes over, "A person from Grace's team is calling around"); the street address and phone number stay withheld. With no way to reach anyone yet, the job says "Not connected yet" and no price is shown. Prices fill in only from what a business said, each with the provider's evidence (the call's transcript, the marketplace's quote, or the note of the person from Grace's team who heard it), and each shown as a total with the business's name and how Grace found it ("$180 total", "$150–220 total", "$89 to come out, plus the repair"). The person hires with her own tap on Hire, after Grace reads back "They'll get your address and phone number. You pay Mike's after the work."; Susan, her caregiver, hires with hers in the Companion. Susan's OK is needed when a stranger would enter the home, the price is over the services limit, or she asked to be asked every time; she can approve a price as soon as it is in, and when Margaret asked first, Susan's Approve hires the one she chose. Grace then calls back with exactly the tapped terms and only then gives the address. If the price or time changes on that call nothing is booked, and a new tap is needed ("Mike's can't do Thursday. They offered Friday 9 am, same price."). A visit counts as booked only on the business's yes on the recorded call, and goes on the calendar; "They're here" records that they came, and the job is done only when she says it is fixed or the invoice arrives. Grace never pays a business: its invoice goes to Bills. A problem at home (a gas smell, water that won't stop, smoke or sparks) is reported, sent to Susan and closed only in the [care circle](../shared/careCircle.md); Services follows what the care circle reports, pausing the visits of other trades and keeping the job that fixes it going as urgent. Grace never calls 911 or claims help is coming.

Money is in cents. Jobs and the businesses asked about each job are kept in two lists, each keyed by id.

## Story: Margaret sets up Services

> As Margaret, I want to confirm my home address, set how much a job may cost before Susan is asked and list the pros I trust, on my tablet, with Susan able to help from her phone, so that I can ask for help without waiting on anyone.

### Margaret can ask for help before set-up, the home address is needed only before a hire, and she or a caregiver sets the limit and the Trusted Pros

If a Trusted Pro was saved before phone numbers were recorded, Margaret or her caregiver can supply the missing number once. Adding the same name again cannot replace an existing number.

The person can ask for help before Services is set up: asking commits nothing and needs no address. The home address is needed only before a hire releases it, so no hire goes out until the person or a caregiver has confirmed it, which switches Services on. Before then, with no job open, Services reports "Not set up" in its own setup flow. Home has no Services button at any stage. The person or a caregiver sets the services spending limit and whether the caregiver is asked before every hire ("Ask me every time"), and adds Trusted Pros, each with a name and the phone number Grace calls. The home address is a secret: it reaches no field the rest of Grace reads, and it is kept only in the enclave. Changed by the owner's decision of 2026-12-07: before it, only a caregiver switched Services on, set the limit and added Trusted Pros ("so that Margaret never sets anything up"), no job could start before set-up (`alwaysNoJobBeforeSetUp`, now `alwaysNoAddressReleasedBeforeSetUp`), and a Trusted Pro was a name with no phone number.

```quint
import careCircle as CC from "../shared/careCircle"

type SecretHomeAddress = str
type SecretPlacesApiKey = str
pure def declassifyToPlacesHeader(key: SecretPlacesApiKey): str = key
pure def declassifyForSummaryCheck(address: SecretHomeAddress): str = address
type HomeActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | ConciergeAgent | ConciergeHuman | CareCircleRelay
type Tapper = NoTap | PersonOnTablet | CaregiverInCompanion
type Category = Plumber | Cleaner | Handyman | YardWork | Electrician | Errands
type ProSource = TrustedPro | PlacesSearch | DeskFound
type PriceKind = FixedPrice | PriceRange | VisitFee
type AskStatus = Calling | NoAnswer | SaidNo | Priced
type Legwork = GraceCalls | DeskCalls
type JobPhase = Asking | PricesReady | NoneFound | AwaitingCoSign | Booking | Booked | Arrived | Done | NoShow | Cancelled
type ProAsk = {
  jobId: str,
  proId: str,
  businessName: str,
  source: ProSource,
  status: AskStatus,
  priceKind: PriceKind,
  priceCents: int,
  priceHiCents: int,
  slot: int,
  revision: int,
  evidenceRef: str
}
type ProPhone = { proId: str, phone: str }
type Job = {
  id: str,
  category: Category,
  summary: str,
  phase: JobPhase,
  legwork: Legwork,
  urgent: bool,
  trustedChecked: bool,
  searchedPlaces: bool,
  pickedPro: str,
  pickedSlot: int,
  pickedRevision: int,
  pickedPriceCents: int,
  coSignNeeded: bool,
  coSignedBy: Tapper,
  coSignedPro: str,
  coSignedRevision: int,
  caregiverDeclined: bool,
  tappedBy: Tapper,
  hireTaps: int,
  addressReleased: bool,
  bookedEvidence: str,
  completedBy: Tapper,
  invoiceRef: str,
  cancelling: bool
}
type Services = {
  jobs: List[Job],
  asks: List[ProAsk],
  setUp: bool,
  serviceCapCents: int,
  askEveryTime: bool,
  trustedPros: Set[str],
  proPhones: List[ProPhone],
  openProblems: Set[CC::HazardKind],
  homeAddress: SecretHomeAddress
}

pure val initial: Services = {
  jobs: List(),
  asks: List(),
  setUp: false,
  serviceCapCents: 15000,
  askEveryTime: false,
  trustedPros: Set(),
  proPhones: List(),
  openProblems: Set(),
  homeAddress: ""
}

pure def isHomeCaregiver(by: HomeActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor

pure def isHomeHousehold(by: HomeActor): bool =
  by == SeniorOwner or isHomeCaregiver(by)

pure def hireTapOf(by: HomeActor): Tapper =
  if (by == SeniorOwner) PersonOnTablet else if (isHomeCaregiver(by)) CaregiverInCompanion else NoTap

pure def canSetUpServices(s: Services, by: HomeActor): bool =
  isHomeHousehold(by) and not(s.setUp)

pure def setUpServices(s: Services, homeAddress: SecretHomeAddress, by: HomeActor): Services =
  { ...s, setUp: true, homeAddress: homeAddress }

pure def canSetServiceCap(s: Services, serviceCapCents: int, askEveryTime: bool, by: HomeActor): bool =
  isHomeHousehold(by) and serviceCapCents > 0

pure def setServiceCap(s: Services, serviceCapCents: int, askEveryTime: bool, by: HomeActor): Services =
  { ...s, serviceCapCents: serviceCapCents, askEveryTime: askEveryTime }

pure def canAddTrustedPro(s: Services, proId: str, phone: str, by: HomeActor): bool =
  isHomeHousehold(by) and proId != "" and phone != "" and s.proPhones.every(p => p.proId != proId)

pure def addTrustedPro(s: Services, proId: str, phone: str, by: HomeActor): Services =
  { ...s, trustedPros: s.trustedPros.union(Set(proId)), proPhones: s.proPhones.append({ proId: proId, phone: phone }) }

pure def phoneOf(s: Services, proId: str): str =
  s.proPhones.select(p => p.proId == proId).listMap(p => p.phone).nthOr(0, "")

pure def alwaysNoAddressReleasedBeforeSetUp(s: Services): bool =
  (s.setUp or s.jobs.every(j => not(j.addressReleased))) and s.serviceCapCents > 0
```

## Story: Find and hire help

> As Margaret, I want to say what needs fixing or pick a kind of help, see who can come, when and for how much in totals I can compare, and hire one with my own tap, knowing my address goes only to the one I hired.

### A job starts from a spoken need or a tile and commits nothing

The person, a caregiver or Grace on the person's spoken request starts a job: a category and a summary. Nothing is committed (no money, no address), so there is no confirm step. A summary that contains the saved home address is refused, and the address is read out of the saved state only for that check. At most one job of each category is open. While a problem at home is open, a new job starts only for a trade that fixes every open problem, as the care circle says which trade fixes which, and starts as urgent.

```quint
pure def isOpenJob(p: JobPhase): bool =
  p != Done and p != NoShow and p != Cancelled

pure def visitTradeOf(category: Category): CC::VisitTrade =
  if (category == Plumber) CC::PlumberVisit else if (category == Electrician) CC::ElectricianVisit else CC::OtherVisit

pure def fixingTrade(open: Set[CC::HazardKind], category: Category): bool =
  open.size() > 0 and open.forall(k => CC::tradeFixes(k, visitTradeOf(category)))

pure def jobHeld(s: Services, category: Category): bool =
  s.openProblems.size() > 0 and not(fixingTrade(s.openProblems, category))

pure def hasJob(s: Services, jobId: str): bool = s.jobs.some(j => j.id == jobId)

pure def canAskForHelp(s: Services, jobId: str, category: Category, summary: str, by: HomeActor): bool =
  (isHomeHousehold(by) or by == ConciergeAgent) and not(jobHeld(s, category)) and
  jobId != "" and not(hasJob(s, jobId)) and summary != "" and
  not(s.jobs.some(j => j.category == category and isOpenJob(j.phase)))

pure def askForHelp(s: Services, jobId: str, category: Category, summary: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.append({
      id: jobId,
      category: category,
      summary: summary,
      phase: Asking,
      legwork: GraceCalls,
      urgent: fixingTrade(s.openProblems, category),
      trustedChecked: false,
      searchedPlaces: false,
      pickedPro: "",
      pickedSlot: 0,
      pickedRevision: 0,
      pickedPriceCents: 0,
      coSignNeeded: false,
      coSignedBy: NoTap,
      coSignedPro: "",
      coSignedRevision: 0,
      caregiverDeclined: false,
      tappedBy: NoTap,
      hireTaps: 0,
      addressReleased: false,
      bookedEvidence: "",
      completedBy: NoTap,
      invoiceRef: "",
      cancelling: false
    }) }
```

### Trusted Pros are asked before Google Places, at most three businesses per job, from the shared line without the address

Grace checks the family's Trusted Pros for the job before searching Google Places, and calls at most three businesses for one job, each once, each recorded with the business's name. A Trusted Pro is called only if the family listed it with a phone number; a business from Google Places only after the Trusted Pros were checked; a business the person from Grace's team found only when the team has taken the legwork, and only by that person. A call goes only to a phone number (+1 and ten digits) and only from Grace's own number: a business with no number, or Grace with no number to call from, gets no call, and the job says "Not connected yet". No call goes out for a job whose visits a problem at home has paused. Each call carries the summary and the ZIP code, never the street address, which only a hire releases. Changed by the owner's decision of 2026-12-07: before it, a Trusted Pro had no phone number, so its call was dialled to its name, and a call recorded no business name.

```quint
pure def canCheckTrustedPros(s: Services, jobId: str, by: HomeActor): bool =
  by == ConciergeAgent and s.jobs.some(j => j.id == jobId and j.phase == Asking and not(j.trustedChecked))

pure def checkTrustedPros(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j => if (j.id == jobId and j.phase == Asking) { ...j, trustedChecked: true } else j) }

pure def canSelectGooglePlacesVendor(s: Services, jobId: str, by: HomeActor): bool =
  by == ConciergeAgent and s.jobs.some(j => j.id == jobId and j.phase == Asking and j.trustedChecked and not(j.searchedPlaces))

pure def selectGooglePlacesVendor(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.phase == Asking and j.trustedChecked) { ...j, searchedPlaces: true } else j) }

pure def sourceAllowed(s: Services, j: Job, proId: str, source: ProSource, by: HomeActor): bool =
  match source {
    | TrustedPro => by == ConciergeAgent and j.trustedChecked and s.trustedPros.contains(proId) and phoneOf(s, proId) != ""
    | PlacesSearch => by == ConciergeAgent and j.searchedPlaces
    | DeskFound => by == ConciergeHuman and j.legwork == DeskCalls
  }

pure def canPlaceVendorQuoteCall(s: Services, jobId: str, proId: str, businessName: str, source: ProSource, by: HomeActor): bool =
  jobId != "" and proId != "" and businessName != "" and
  s.jobs.some(j => j.id == jobId and j.phase == Asking and not(jobHeld(s, j.category)) and sourceAllowed(s, j, proId, source, by)) and
  not(s.asks.some(a => a.jobId == jobId and a.proId == proId)) and
  s.asks.select(a => a.jobId == jobId).length() < 3

pure def placeVendorQuoteCall(s: Services, jobId: str, proId: str, businessName: str, source: ProSource, by: HomeActor): Services =
  { ...s, asks: s.asks.append({
      jobId: jobId,
      proId: proId,
      businessName: businessName,
      source: source,
      status: Calling,
      priceKind: FixedPrice,
      priceCents: 0,
      priceHiCents: 0,
      slot: 0,
      revision: 0,
      evidenceRef: ""
    }) }

pure def priceCeiling(priceKind: PriceKind, priceCents: int, priceHiCents: int): int =
  if (priceKind == PriceRange) priceHiCents else priceCents

pure def quoteIsWhole(priceKind: PriceKind, priceCents: int, priceHiCents: int, slot: int): bool =
  priceCents > 0 and slot > 0 and (priceKind == PriceRange implies priceHiCents >= priceCents)

pure def askIsSound(a: ProAsk): bool =
  a.jobId != "" and a.proId != "" and a.revision >= 0 and
  (a.status == Priced implies quoteIsWhole(a.priceKind, a.priceCents, a.priceHiCents, a.slot) and a.revision >= 1 and a.evidenceRef != "")

pure def stillAsking(s: Services, jobId: str): bool =
  s.asks.some(a => a.jobId == jobId and a.status == Calling)

pure def alwaysTrustedProsCheckedBeforeGooglePlaces(s: Services): bool =
  s.jobs.every(j => j.searchedPlaces implies j.trustedChecked) and s.asks.every(a => askIsSound(a))
```

### Prices fill in as calls finish, and no answer or no prices is said plainly

Each finished call records the business's price (a fixed price, a range or a fee to come out) and its earliest time, or that it did not answer or said no. A price counts only with the provider's evidence of what the business said: the call's transcript id, the marketplace's quote id, or the desk note of the person from Grace's team who heard it. Neither the tablet nor Grace fills in a price of her own. The first price makes the job's prices ready. While Grace is still waiting on a business the job says "Grace is asking around"; while no business has been reached it says "Not connected yet", with no price. Changed by the owner's decision of 2026-12-07: before it, a price needed no evidence, and the tablet's own estimate for the trade was recorded as the business's price the moment the call was dialled. When no call is still going and none gave a price, no one was found ("No one could come"). The person, a caregiver or Grace can then hand the job to a person from Grace's team, who takes the legwork; Grace offers it ("Want a person from my team to look?") after no prices, or after two hours.

```quint
pure def canRecordVendorQuote(s: Services, jobId: str, proId: str, priceKind: PriceKind, priceCents: int, priceHiCents: int, slot: int, evidenceRef: str, by: HomeActor): bool =
  (by == ConciergeAgent or by == ConciergeHuman) and quoteIsWhole(priceKind, priceCents, priceHiCents, slot) and evidenceRef != "" and
  s.asks.some(a => a.jobId == jobId and a.proId == proId and a.status == Calling)

pure def recordVendorQuote(s: Services, jobId: str, proId: str, priceKind: PriceKind, priceCents: int, priceHiCents: int, slot: int, evidenceRef: str, by: HomeActor): Services =
  { ...s,
    asks: s.asks.listMap(a =>
      if (a.jobId == jobId and a.proId == proId and a.status == Calling)
        { ...a, status: Priced, priceKind: priceKind, priceCents: priceCents, priceHiCents: priceHiCents, slot: slot, revision: a.revision + 1, evidenceRef: evidenceRef }
      else a),
    jobs: s.jobs.listMap(j => if (j.id == jobId and j.phase == Asking) { ...j, phase: PricesReady } else j) }

pure def canRecordNoQuote(s: Services, jobId: str, proId: str, saidNo: bool, by: HomeActor): bool =
  (by == ConciergeAgent or by == ConciergeHuman) and s.asks.some(a => a.jobId == jobId and a.proId == proId and a.status == Calling)

pure def recordNoQuote(s: Services, jobId: str, proId: str, saidNo: bool, by: HomeActor): Services =
  { ...s, asks: s.asks.listMap(a =>
      if (a.jobId == jobId and a.proId == proId and a.status == Calling) { ...a, status: if (saidNo) SaidNo else NoAnswer } else a) }

pure def canMarkNoneFound(s: Services, jobId: str, by: HomeActor): bool =
  by == ConciergeAgent and s.jobs.some(j => j.id == jobId and j.phase == Asking) and
  s.asks.some(a => a.jobId == jobId) and
  s.asks.every(a => a.jobId != jobId or a.status == NoAnswer or a.status == SaidNo)

pure def markNoneFound(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j => if (j.id == jobId and j.phase == Asking) { ...j, phase: NoneFound } else j) }

pure def canAskAPerson(s: Services, jobId: str, by: HomeActor): bool =
  (isHomeHousehold(by) or by == ConciergeAgent) and
  s.jobs.some(j => j.id == jobId and j.legwork == GraceCalls and (j.phase == Asking or j.phase == NoneFound or j.phase == PricesReady))

pure def askAPerson(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.legwork == GraceCalls and (j.phase == Asking or j.phase == NoneFound or j.phase == PricesReady))
        { ...j, legwork: DeskCalls, phase: if (j.phase == NoneFound) Asking else j.phase }
      else j) }
```

### Only the person's own tap, or a caregiver's in the Companion, hires and releases the address

`releaseAddressAndDispatch` is the tap on Hire for one priced business, or the caregiver's Approve of the business the person chose, and only once the home address is confirmed (Hire before then asks the person to confirm it first). It needs the caregiver's OK when the business is not a Trusted Pro, the top of its price is over the services limit, or she asked to be asked every time: then the person's tap ("Ask Susan to OK it") asks her, and the caregiver's own tap hires ("Susan hired Mike's"), because the person already chose; a price the caregiver approved ahead lets the person's Hire go straight through. The tap records the business, time, price and revision, and releases the street address and callback number for the booking call. Grace and the person from Grace's team never hire, and no hire goes out for a job whose visits a problem at home has paused. Changed by the owner's decision of 2026-11-30 (DEC 21): before it, Grace's concierge agent released the address and dispatched the vendor once a caregiver had approved the quote.

```quint
pure val noAsk: ProAsk = {
  jobId: "",
  proId: "",
  businessName: "",
  source: TrustedPro,
  status: Calling,
  priceKind: FixedPrice,
  priceCents: 0,
  priceHiCents: 0,
  slot: 0,
  revision: 0,
  evidenceRef: ""
}

pure def askOf(s: Services, jobId: str, proId: str): ProAsk =
  s.asks.select(a => a.jobId == jobId and a.proId == proId and a.status == Priced).nthOr(0, noAsk)

pure def hireNeedsCoSign(s: Services, a: ProAsk): bool =
  s.askEveryTime or not(s.trustedPros.contains(a.proId)) or priceCeiling(a.priceKind, a.priceCents, a.priceHiCents) > s.serviceCapCents

pure def approvedAhead(j: Job, a: ProAsk): bool =
  j.coSignedBy == CaregiverInCompanion and j.coSignedPro == a.proId and j.coSignedRevision == a.revision

pure def hireCoSignHolds(s: Services, j: Job, a: ProAsk, by: HomeActor): bool =
  not(hireNeedsCoSign(s, a)) or isHomeCaregiver(by) or approvedAhead(j, a)

pure def hireMayGo(s: Services, j: Job, proId: str, by: HomeActor): bool =
  s.setUp and j.id != "" and (j.phase == PricesReady or (j.phase == AwaitingCoSign and isHomeCaregiver(by))) and
  not(jobHeld(s, j.category)) and not(j.cancelling) and askOf(s, j.id, proId).proId == proId and
  hireCoSignHolds(s, j, askOf(s, j.id, proId), by)

pure def canReleaseAddressAndDispatch(s: Services, jobId: str, proId: str, by: HomeActor): bool =
  isHomeHousehold(by) and proId != "" and
  s.jobs.some(j => j.id == jobId and hireMayGo(s, j, proId, by))

pure def releaseAddressAndDispatch(s: Services, jobId: str, proId: str, by: HomeActor): Services = {
  val a = askOf(s, jobId, proId)
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and hireMayGo(s, j, proId, by))
        { ...j,
          phase: Booking,
          pickedPro: proId,
          pickedSlot: a.slot,
          pickedRevision: a.revision,
          pickedPriceCents: priceCeiling(a.priceKind, a.priceCents, a.priceHiCents),
          coSignNeeded: hireNeedsCoSign(s, a),
          tappedBy: hireTapOf(by),
          hireTaps: j.hireTaps + 1,
          addressReleased: true,
          caregiverDeclined: false }
      else j) }
}

pure def isHiredPhase(p: JobPhase): bool =
  p == Booking or p == Booked or p == Arrived or p == Done or p == NoShow

pure def onlyATapHired(j: Job): bool =
  (j.phase == AwaitingCoSign implies j.pickedPro != "" and j.pickedRevision >= 1) and
  (isHiredPhase(j.phase) implies j.tappedBy != NoTap and j.pickedPro != "" and j.pickedPriceCents > 0 and j.pickedRevision >= 1) and
  ((isHiredPhase(j.phase) and j.coSignNeeded) implies
    (j.tappedBy == CaregiverInCompanion or
      (j.coSignedBy == CaregiverInCompanion and j.coSignedPro == j.pickedPro and j.coSignedRevision == j.pickedRevision)))

pure def addressOnlyAfterATap(j: Job): bool =
  (j.addressReleased implies j.hireTaps > 0) and
  (isHiredPhase(j.phase) implies j.addressReleased) and j.hireTaps >= 0

pure def alwaysAddressWithheldUntilVendorApproved(s: Services): bool =
  s.jobs.every(j => onlyATapHired(j) and addressOnlyAfterATap(j))
```

### A caregiver can approve a price as soon as it is in, and Not now returns the job to the person

As soon as a business's price is in, the caregiver can Approve it from the Companion row "Prices are in for Margaret's sink" (her name as Susan's phone calls her); that OK covers that business at that price revision, so the person's later Hire on it goes straight through. The person's tap on "Ask Susan to OK it" asks the caregiver about one priced business she has not approved; the caregiver's Approve then hires it (above), and Not now returns the job with "Susan said not now" shown. Approving ahead never hires.

```quint
pure def canApproveVendorQuote(s: Services, jobId: str, proId: str, by: HomeActor): bool =
  isHomeCaregiver(by) and proId != "" and askOf(s, jobId, proId).proId == proId and
  s.jobs.some(j => j.id == jobId and j.phase == PricesReady)

pure def approveVendorQuote(s: Services, jobId: str, proId: str, by: HomeActor): Services = {
  val a = askOf(s, jobId, proId)
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.phase == PricesReady and a.proId == proId and proId != "")
        { ...j, coSignedBy: CaregiverInCompanion, coSignedPro: proId, coSignedRevision: a.revision, caregiverDeclined: false }
      else j) }
}

pure def canRequestHireCoSign(s: Services, jobId: str, proId: str, by: HomeActor): bool =
  by == SeniorOwner and proId != "" and askOf(s, jobId, proId).proId == proId and
  hireNeedsCoSign(s, askOf(s, jobId, proId)) and
  s.jobs.some(j => j.id == jobId and j.phase == PricesReady and not(jobHeld(s, j.category)) and not(approvedAhead(j, askOf(s, jobId, proId))))

pure def requestHireCoSign(s: Services, jobId: str, proId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.phase == PricesReady and not(jobHeld(s, j.category)))
        { ...j, phase: AwaitingCoSign, pickedPro: proId, pickedRevision: askOf(s, jobId, proId).revision, caregiverDeclined: false }
      else j) }

pure def canDeclineVendorQuote(s: Services, jobId: str, by: HomeActor): bool =
  isHomeCaregiver(by) and s.jobs.some(j => j.id == jobId and j.phase == AwaitingCoSign)

pure def declineVendorQuote(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.phase == AwaitingCoSign)
        { ...j, phase: PricesReady, caregiverDeclined: true, pickedPro: "", pickedRevision: 0 }
      else j) }
```

### A visit is booked only on the business's yes on the call, and a changed price or time needs a new tap

When an older saved job has prices without evidence, Grace drops those prices and their pending approvals. A visit already hired keeps its history. If the business changes the terms or misses the visit and there are no supported prices left to offer, Grace goes back to asking for prices.

On the booking call Grace offers exactly the tapped business, time and price. The business's yes, recorded on the call, books the visit, which then goes on the calendar; until then the job says "Booking…", never booked. If the business changes the price or the time on the call, nothing is booked: the new price and time, with that call's evidence, become a new revision and the job returns to prices ready, with the tap and any OK cleared, so a new tap is needed. Changed by the owner's decision of 2026-12-07: before it, changed terms could be recorded without the call's evidence.

```quint
pure def availablePricePhase(s: Services, jobId: str): JobPhase =
  if (s.asks.some(a => a.jobId == jobId and a.status == Priced)) PricesReady else Asking

pure def canRecordBookingResult(s: Services, jobId: str, agreed: bool, evidenceRef: str, newPriceCents: int, newSlot: int, by: HomeActor): bool =
  by == ConciergeAgent and evidenceRef != "" and (not(agreed) implies (newPriceCents > 0 and newSlot > 0)) and
  s.jobs.some(j => j.id == jobId and j.phase == Booking and not(j.cancelling))

pure def recordBookingResult(s: Services, jobId: str, agreed: bool, evidenceRef: str, newPriceCents: int, newSlot: int, by: HomeActor): Services = {
  val bounced = s.jobs.select(j => j.id == jobId and j.phase == Booking and not(j.cancelling)).listMap(j => j.pickedPro)
  { ...s,
    asks: if (agreed) s.asks else s.asks.listMap(a =>
      if (a.jobId == jobId and a.status == Priced and bounced.includes(a.proId))
        { ...a,
          priceCents: newPriceCents,
          priceHiCents: if (a.priceKind == PriceRange and a.priceHiCents < newPriceCents) newPriceCents else a.priceHiCents,
          slot: newSlot,
          revision: a.revision + 1,
          evidenceRef: if (evidenceRef != "") evidenceRef else a.evidenceRef }
      else a),
    jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.phase == Booking and not(j.cancelling))
        (if (agreed) { ...j, phase: Booked, bookedEvidence: evidenceRef }
         else { ...j, phase: availablePricePhase(s, jobId), tappedBy: NoTap, pickedPro: "", pickedSlot: 0, pickedRevision: 0, pickedPriceCents: 0,
                coSignNeeded: false, coSignedBy: NoTap, coSignedPro: "", coSignedRevision: 0 })
      else j) }
}

pure def bookedWasObserved(j: Job): bool =
  ((j.phase == Booked or j.phase == Arrived or j.phase == Done or j.phase == NoShow) implies j.bookedEvidence != "") and
  (j.phase == Done implies j.completedBy != NoTap or j.invoiceRef != "") and
  (j.coSignedBy == NoTap implies j.coSignedPro == "" and j.coSignedRevision == 0) and
  (j.coSignedBy != NoTap implies j.coSignedPro != "" and j.coSignedRevision >= 1)

pure def alwaysBookedHasEvidence(s: Services): bool =
  s.jobs.every(j => bookedWasObserved(j))
```

## Story: Visit day

> As Margaret, on the day of the visit I want to say they are here or that they did not come, say whether it is fixed, and be able to cancel a visit and know whether the business heard.

### "They're here" records the visit, and only "It's fixed" or the invoice completes it

On a booked visit the person or a caregiver taps "They're here", which records that the business came ("Mike's arrived at Margaret's 10:04" in the Companion), or "They didn't come", which marks a no-show; Grace can then offer the remaining prices again, which needs a new Hire tap. A visit is done only when the person or a caregiver answers "Is it fixed?" with Yes after the business came, or when Grace records the business's invoice. Changed by DEC 21: before it, Grace's concierge agent could complete a service on its own word. Changed by the plan of 2026-12-03 (SV-3): before it, "They're here" completed the job, so a business that left without fixing anything read as done.

```quint
pure def canMarkArrived(s: Services, jobId: str, by: HomeActor): bool =
  isHomeHousehold(by) and s.jobs.some(j => j.id == jobId and j.phase == Booked and not(j.cancelling))

pure def markArrived(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j => if (j.id == jobId and j.phase == Booked and not(j.cancelling)) { ...j, phase: Arrived } else j) }

pure def completionFits(j: Job, invoiceRef: str, by: HomeActor): bool =
  (isHomeHousehold(by) and j.phase == Arrived) or
  (by == ConciergeAgent and invoiceRef != "" and (j.phase == Booked or j.phase == Arrived) and not(j.cancelling))

pure def canCompleteService(s: Services, jobId: str, invoiceRef: str, by: HomeActor): bool =
  s.jobs.some(j => j.id == jobId and completionFits(j, invoiceRef, by))

pure def completeService(s: Services, jobId: str, invoiceRef: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and completionFits(j, invoiceRef, by))
        { ...j, phase: Done, completedBy: hireTapOf(by), invoiceRef: invoiceRef }
      else j) }

pure def canReportNoShow(s: Services, jobId: str, by: HomeActor): bool =
  isHomeHousehold(by) and s.jobs.some(j => j.id == jobId and j.phase == Booked and not(j.cancelling))

pure def reportNoShow(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j => if (j.id == jobId and j.phase == Booked and not(j.cancelling)) { ...j, phase: NoShow } else j) }

pure def canOfferOtherPrices(s: Services, jobId: str, by: HomeActor): bool =
  (isHomeHousehold(by) or by == ConciergeAgent) and
  s.jobs.some(j => j.id == jobId and j.phase == NoShow and not(jobHeld(s, j.category)))

pure def offerOtherPrices(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.phase == NoShow)
        { ...j, phase: availablePricePhase(s, jobId), urgent: j.urgent or fixingTrade(s.openProblems, j.category), tappedBy: NoTap, pickedPro: "", pickedSlot: 0,
          pickedRevision: 0, pickedPriceCents: 0, coSignNeeded: false, coSignedBy: NoTap, coSignedPro: "", coSignedRevision: 0, bookedEvidence: "" }
      else j) }
```

### Cancelling a hired visit waits for the business to hear it

Cancelling before a hire ends the job at once. Cancelling a booking or a booked visit shows "Cancelling…" and waits for Grace's call to the business; the visit stays on until the business has heard ("Mike's knows"). While it waits the tablet says plainly that the business has not heard yet, so the person can call it herself rather than wait. There is no pausing a visit on the person's word: a visit she does not want is cancelled. Changed by the plan of 2026-12-03 (SV-3): before it, the person could stop and resume a visit, which said "Visit paused" while the business still came.

```quint
pure def cancelsAtOnce(p: JobPhase): bool =
  p == Asking or p == PricesReady or p == NoneFound or p == AwaitingCoSign

pure def canCancelService(s: Services, jobId: str, by: HomeActor): bool =
  isHomeHousehold(by) and
  s.jobs.some(j => j.id == jobId and (cancelsAtOnce(j.phase) or ((j.phase == Booking or j.phase == Booked) and not(j.cancelling))))

pure def cancelService(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and cancelsAtOnce(j.phase)) { ...j, phase: Cancelled }
      else if (j.id == jobId and (j.phase == Booking or j.phase == Booked)) { ...j, cancelling: true }
      else j) }

pure def canRecordCancelResult(s: Services, jobId: str, confirmed: bool, by: HomeActor): bool =
  by == ConciergeAgent and s.jobs.some(j => j.id == jobId and j.cancelling)

pure def recordCancelResult(s: Services, jobId: str, confirmed: bool, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.cancelling) { ...j, cancelling: false, phase: if (confirmed) Cancelled else j.phase } else j) }

pure def cancellingOnlyAHiredVisit(j: Job): bool =
  j.cancelling implies (j.phase == Booking or j.phase == Booked)

pure def alwaysCancellingWaitsForTheCall(s: Services): bool =
  s.jobs.every(j => cancellingOnlyAHiredVisit(j))
```

## Story: A problem at home pauses other visits and keeps the job that fixes it

> As Margaret, when I tell Grace something is wrong at home, I want Susan told (the care circle does that), no stranger sent while there is a gas smell, and the plumber or electrician who can fix water that won't stop or sparks kept coming, first in line.

### A problem at home pauses other trades' visits and keeps the fixing trade's job going as urgent

Services keeps no problem at home of its own: it follows the [care circle](../shared/careCircle.md), where only Margaret reports a problem and only she or Susan closes it, and each problem the care circle opens or closes reaches Services, which keeps the set of problems open now. Water that won't stop is fixed by a plumber and smoke or sparks by an electrician. A job goes on only when its trade fixes every open problem: then it is marked urgent, and a new job for that trade may start, as urgent. Every other job is paused: no call, no hire, and no new job for it. So with water that won't stop open, the plumber comes; once smoke or sparks is reported too, the plumber is paused as well, because no one visit fixes both. A gas smell is fixed by the gas utility, not a visit, so while it is open every job is paused. When the care circle closes a problem, the visits it alone paused go on. The alert to Susan, and what Grace says ("If you smell gas or smoke, leave the house now. I'm letting Susan know."), belong to the care circle; nothing here says anyone is coming. Changed by the owner's decision of 2026-12-01 to remove emergency from the tablet: before it, a hazard triggered a 911 or utility safety override. Changed by the plan of 2026-12-03 (SV-1, HZ-1): before it, every hazard paused every job, the plumber who would fix the leak included, and Services had its own hazard kinds, report and clear, and the caregiver's alert; the rule "A hazard report pauses every visit and raises the caregiver's urgent alert" (`alwaysHazardTriggersImmediateSafetyOverride`) is replaced by this one, and "Reporting a problem at home is never refused" (`lawHazardReportNeverBlocked`) now lives in the care circle, whose report is never refused to Margaret. Changed by the spec review of 2026-12-04: before it, Services kept only the last problem reported, so reporting water after a gas smell let the plumber's visit go on while the gas smell was still open.

```quint
pure def canObserveHomeProblem(s: Services, kind: CC::HazardKind, open: bool, by: HomeActor): bool =
  by == CareCircleRelay and open != s.openProblems.contains(kind)

pure def observeHomeProblem(s: Services, kind: CC::HazardKind, open: bool, by: HomeActor): Services = {
  val now = if (open) s.openProblems.union(Set(kind)) else s.openProblems.exclude(Set(kind))
  { ...s,
    openProblems: now,
    jobs: s.jobs.listMap(j => if (isOpenJob(j.phase) and fixingTrade(now, j.category)) { ...j, urgent: true } else j) }
}

pure def stepHomeProblemFollowsTheCareCircle(before: Services, via: str, after: Services): bool =
  not(after.openProblems.subseteq(before.openProblems) and before.openProblems.subseteq(after.openProblems)) implies via == "observeHomeProblem"

pure def lawGasPausesEveryTrade(category: Category): bool =
  not(fixingTrade(Set(CC::GasSmell), category)) and
  not(fixingTrade(Set(CC::GasSmell, CC::WaterWontStop), category)) and
  not(fixingTrade(Set(CC::WaterWontStop, CC::SmokeOrSparks), category)) and
  fixingTrade(Set(CC::WaterWontStop), Plumber) and
  fixingTrade(Set(CC::SmokeOrSparks), Electrician) and
  not(fixingTrade(Set(), category))

pure def alwaysHazardKeepsTheFixingTradesJobUrgent(s: Services): bool =
  s.jobs.every(j => (isOpenJob(j.phase) and fixingTrade(s.openProblems, j.category)) implies j.urgent)
```

## Story: Check service visit status

> As Margaret, I want the Services summary to tell me in one line what matters now: who Grace is calling, the price that is in, waiting for Susan, booking, the visit time, that they are here, or that Services is paused for a problem at home ("Home paused").

### The Services summary shows the most urgent job

Most urgent first: "Home paused" (a problem at home is open and no job fixes it), "Mike's didn't come", "No one could come", "Susan said not now", "Waiting for Susan", "Cancelling…", "Mike's arrived", "Booking Mike's…", the booked visit ("Mike's Plumbing · Thursday 10 am"), the prices that are in ("3 plumbers can come", or Grace's pick "Mike's · $180 total"), "A person from Grace's team is calling around", "Grace is asking around" while a business is being asked, and "Not connected yet" when Grace has reached no business; an urgent job comes before every other job. With no open job the summary reports "Nothing booked" after setup and "Not set up" before setup. Home has no Services button for any of these states. Changed by the owner's decision of 2026-12-07: before it, a job no business had been asked about read "Grace is calling 3 plumbers".

```quint
type ServicesGlanceKind =
  ServicesNotSetUp | NothingBooked | NotConnectedYet | AskingPros | DeskLooking | PricesIn | VisitBooked | BookingPro | VisitArrived | CancellingVisit
  | WaitingForCaregiverOk | CaregiverSaidNoJob | NoOneFree | NoShowJob | HomePaused
type ServicesGlance = { kind: ServicesGlanceKind, jobId: str, rank: int }

pure val nothingBooked: ServicesGlance = { kind: NothingBooked, jobId: "", rank: 0 }

pure def jobGlanceKind(j: Job): ServicesGlance =
  if (j.phase == NoShow) { kind: NoShowJob, jobId: j.id, rank: 12 }
  else if (j.phase == NoneFound) { kind: NoOneFree, jobId: j.id, rank: 11 }
  else if (j.phase == PricesReady and j.caregiverDeclined) { kind: CaregiverSaidNoJob, jobId: j.id, rank: 10 }
  else if (j.phase == AwaitingCoSign) { kind: WaitingForCaregiverOk, jobId: j.id, rank: 9 }
  else if (j.cancelling) { kind: CancellingVisit, jobId: j.id, rank: 8 }
  else if (j.phase == Arrived) { kind: VisitArrived, jobId: j.id, rank: 7 }
  else if (j.phase == Booking) { kind: BookingPro, jobId: j.id, rank: 6 }
  else if (j.phase == Booked) { kind: VisitBooked, jobId: j.id, rank: 5 }
  else if (j.phase == PricesReady) { kind: PricesIn, jobId: j.id, rank: 4 }
  else if (j.phase == Asking and j.legwork == DeskCalls) { kind: DeskLooking, jobId: j.id, rank: 3 }
  else if (j.phase == Asking) { kind: AskingPros, jobId: j.id, rank: 2 }
  else nothingBooked

pure def jobGlanceIn(s: Services, j: Job): ServicesGlance =
  if (j.phase == Asking and j.legwork == GraceCalls and not(stillAsking(s, j.id))) { kind: NotConnectedYet, jobId: j.id, rank: 1 }
  else jobGlanceKind(j)

pure def servicesGlanceOf(s: Services, j: Job): ServicesGlance = {
  val g = jobGlanceIn(s, j)
  if (j.urgent and isOpenJob(j.phase) and g.rank > 0) { ...g, rank: g.rank + 20 } else g
}

pure def servicesGlance(s: Services): ServicesGlance =
  if (not(s.setUp) and not(s.jobs.some(j => isOpenJob(j.phase)))) { kind: ServicesNotSetUp, jobId: "", rank: 0 }
  else if (s.openProblems.size() > 0 and not(s.jobs.some(j => isOpenJob(j.phase) and fixingTrade(s.openProblems, j.category))))
    { kind: HomePaused, jobId: "", rank: 40 }
  else s.jobs.foldl(nothingBooked, (best, j) =>
    if (servicesGlanceOf(s, j).rank > best.rank) servicesGlanceOf(s, j) else best)

pure def sometimesHomeShowsVisitsPaused(s: Services): bool =
  servicesGlance(s).kind == HomePaused

pure def sometimesHomeShowsNotConnectedYet(s: Services): bool =
  servicesGlance(s).kind == NotConnectedYet

pure def sometimesAskedBeforeSetUp(s: Services): bool =
  not(s.setUp) and s.jobs.some(j => j.phase == Asking)

pure def sometimesSetUpOnTheTablet(s: Services): bool =
  s.setUp and s.trustedPros.contains("mike") and phoneOf(s, "mike") != "" and s.jobs.length() == 0
```

## Hires from the tablet and the Companion, approvals ahead, team legwork, changed terms, visits, cancels and problems at home are reachable

### Each kind of job is reachable

```quint
pure val jobIdValues = Set("job-1", "job-2")
pure val proIdValues = Set("mike", "oak")
pure val summaryValues = Set("Kitchen sink leaking")
pure val homeAddressValues = Set("412 Maple Grove Lane Apt 3B")
pure val serviceCapCentsValues = Set(15000)
pure val priceCentsValues = Set(9500, 14000)
pure val priceHiCentsValues = Set(0, 16000)
pure val slotValues = Set(600)
pure val newSlotValues = Set(0, 2040)
pure val evidenceRefValues = Set("call-rec-1", "transcript-1", "desk-note-1")
pure val phoneValues = Set("+15135550111")
pure val businessNameValues = Set("Mike's Plumbing", "Oak Street Drains")
pure val newPriceCentsValues = Set(14000, 16000)
pure val invoiceRefValues = Set("", "inv-3091")

pure def sometimesHiredFromTheTablet(s: Services): bool =
  s.jobs.some(j => j.phase == Done and j.tappedBy == PersonOnTablet and not(j.coSignNeeded) and j.completedBy == PersonOnTablet)

pure def sometimesHiredFromTheCompanion(s: Services): bool =
  s.jobs.some(j => j.phase == Booked and j.tappedBy == CaregiverInCompanion and j.coSignNeeded)

pure def sometimesApprovedAheadThenHiredByThePerson(s: Services): bool =
  s.jobs.some(j => j.phase == Booked and j.tappedBy == PersonOnTablet and j.coSignNeeded and j.coSignedBy == CaregiverInCompanion)

pure def sometimesCaregiverApproveHiredHerChoice(s: Services): bool =
  s.jobs.some(j => j.phase == Booking and j.tappedBy == CaregiverInCompanion and j.hireTaps == 1 and j.coSignedBy == NoTap and j.pickedPro == "oak")

pure def sometimesDeskTookTheLegwork(s: Services): bool =
  s.jobs.some(j => j.legwork == DeskCalls and j.phase == PricesReady)

pure def sometimesTermsChangedNeedANewTap(s: Services): bool =
  s.jobs.some(j => j.phase == PricesReady and j.hireTaps > 0 and j.tappedBy == NoTap)

pure def sometimesVisitArrivedNotYetFixed(s: Services): bool =
  s.jobs.some(j => j.phase == Arrived)

pure def sometimesFixingJobKeptDuringAFlood(s: Services): bool =
  s.openProblems.contains(CC::WaterWontStop) and s.openProblems.size() == 1 and s.jobs.some(j => j.urgent and j.category == Plumber and j.phase == Booked)

pure def sometimesVisitCancelledAfterTheCall(s: Services): bool =
  s.jobs.some(j => j.phase == Cancelled and j.hireTaps > 0)

pure def sometimesNoOneFound(s: Services): bool =
  s.jobs.some(j => j.phase == NoneFound)

pure val eval_witness_sometimesHiredFromTheTablet = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("addTrustedPro", "mike", "+15135550111", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "mike", "Mike's Plumbing", TrustedPro, ConciergeAgent),
  ("recordVendorQuote", "job-1", "mike", FixedPrice, 14000, 0, 600, "transcript-1", ConciergeAgent),
  ("releaseAddressAndDispatch", "job-1", "mike", SeniorOwner),
  ("recordBookingResult", "job-1", true, "call-rec-1", 16000, 0, ConciergeAgent),
  ("markArrived", "job-1", SeniorOwner),
  ("completeService", "job-1", "", SeniorOwner)
)

pure val eval_witness_sometimesHiredFromTheCompanion = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("selectGooglePlacesVendor", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "oak", "Oak Street Drains", PlacesSearch, ConciergeAgent),
  ("recordVendorQuote", "job-1", "oak", VisitFee, 9500, 0, 600, "transcript-1", ConciergeAgent),
  ("releaseAddressAndDispatch", "job-1", "oak", PrimaryCaregiver),
  ("recordBookingResult", "job-1", true, "call-rec-1", 16000, 0, ConciergeAgent)
)

pure val eval_witness_sometimesApprovedAheadThenHiredByThePerson = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("selectGooglePlacesVendor", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "oak", "Oak Street Drains", PlacesSearch, ConciergeAgent),
  ("recordVendorQuote", "job-1", "oak", VisitFee, 9500, 0, 600, "transcript-1", ConciergeAgent),
  ("approveVendorQuote", "job-1", "oak", PrimaryCaregiver),
  ("releaseAddressAndDispatch", "job-1", "oak", SeniorOwner),
  ("recordBookingResult", "job-1", true, "call-rec-1", 16000, 0, ConciergeAgent)
)

pure val eval_witness_sometimesCaregiverApproveHiredHerChoice = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("selectGooglePlacesVendor", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "oak", "Oak Street Drains", PlacesSearch, ConciergeAgent),
  ("recordVendorQuote", "job-1", "oak", VisitFee, 9500, 0, 600, "transcript-1", ConciergeAgent),
  ("requestHireCoSign", "job-1", "oak", SeniorOwner),
  ("releaseAddressAndDispatch", "job-1", "oak", PrimaryCaregiver)
)

pure val eval_witness_sometimesDeskTookTheLegwork = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("askAPerson", "job-1", SeniorOwner),
  ("placeVendorQuoteCall", "job-1", "oak", "Oak Street Drains", DeskFound, ConciergeHuman),
  ("recordVendorQuote", "job-1", "oak", FixedPrice, 14000, 0, 600, "desk-note-1", ConciergeHuman)
)

pure val eval_witness_sometimesTermsChangedNeedANewTap = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("addTrustedPro", "mike", "+15135550111", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "mike", "Mike's Plumbing", TrustedPro, ConciergeAgent),
  ("recordVendorQuote", "job-1", "mike", FixedPrice, 14000, 0, 600, "transcript-1", ConciergeAgent),
  ("releaseAddressAndDispatch", "job-1", "mike", SeniorOwner),
  ("recordBookingResult", "job-1", false, "call-rec-1", 14000, 2040, ConciergeAgent)
)

pure val eval_witness_sometimesVisitArrivedNotYetFixed = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("addTrustedPro", "mike", "+15135550111", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "mike", "Mike's Plumbing", TrustedPro, ConciergeAgent),
  ("recordVendorQuote", "job-1", "mike", FixedPrice, 14000, 0, 600, "transcript-1", ConciergeAgent),
  ("releaseAddressAndDispatch", "job-1", "mike", SeniorOwner),
  ("recordBookingResult", "job-1", true, "call-rec-1", 16000, 0, ConciergeAgent),
  ("markArrived", "job-1", SeniorOwner)
)

pure val eval_witness_sometimesFixingJobKeptDuringAFlood = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("addTrustedPro", "mike", "+15135550111", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "mike", "Mike's Plumbing", TrustedPro, ConciergeAgent),
  ("recordVendorQuote", "job-1", "mike", FixedPrice, 14000, 0, 600, "transcript-1", ConciergeAgent),
  ("observeHomeProblem", CC::WaterWontStop, true, CareCircleRelay),
  ("releaseAddressAndDispatch", "job-1", "mike", SeniorOwner),
  ("recordBookingResult", "job-1", true, "call-rec-1", 16000, 0, ConciergeAgent)
)

pure val eval_witness_sometimesVisitCancelledAfterTheCall = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("addTrustedPro", "mike", "+15135550111", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "mike", "Mike's Plumbing", TrustedPro, ConciergeAgent),
  ("recordVendorQuote", "job-1", "mike", FixedPrice, 14000, 0, 600, "transcript-1", ConciergeAgent),
  ("releaseAddressAndDispatch", "job-1", "mike", SeniorOwner),
  ("recordBookingResult", "job-1", true, "call-rec-1", 16000, 0, ConciergeAgent),
  ("cancelService", "job-1", SeniorOwner),
  ("recordCancelResult", "job-1", true, ConciergeAgent)
)

pure val eval_witness_sometimesNoOneFound = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("selectGooglePlacesVendor", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "oak", "Oak Street Drains", PlacesSearch, ConciergeAgent),
  ("recordNoQuote", "job-1", "oak", false, ConciergeAgent),
  ("markNoneFound", "job-1", ConciergeAgent)
)

pure val eval_witness_sometimesHomeShowsNotConnectedYet = (
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent)
)

pure val eval_witness_sometimesAskedBeforeSetUp = (
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner)
)

pure val eval_witness_sometimesSetUpOnTheTablet = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", SeniorOwner),
  ("setServiceCap", 15000, false, SeniorOwner),
  ("addTrustedPro", "mike", "+15135550111", SeniorOwner)
)

pure val eval_witness_sometimesHomeShowsVisitsPaused = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("observeHomeProblem", CC::GasSmell, true, CareCircleRelay)
)
```
