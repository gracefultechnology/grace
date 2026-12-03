# Services: find, price and hire home help with the person's own tap

Services finds a plumber, cleaner, handyman, yard worker, electrician or helper. The person picks a kind of help or tells Grace what is wrong, and Grace turns that into a short job summary without personal health details. Grace asks the family's Trusted Pros first, then up to three well-rated local businesses found through Google Places, by calling them from Grace's shared outbound line with the summary and the ZIP code only; the street address and phone number stay withheld. Prices fill in as calls finish. The person hires with her own tap on Hire, or a caregiver hires with hers in the Companion; a caregiver co-signs when a stranger would enter the home or the price is over the household's limit. Grace then calls back with exactly the tapped terms and only then gives the address. If the price or time changes on that call nothing is booked, and a new tap is needed. A visit counts as booked only on the business's yes on the recorded call, and goes on the calendar. When the person stops a visit or reports a hazard at home, every visit pauses, no calls go out, and the caregiver gets an urgent alert; Grace never calls 911 or claims help is coming.

Money is in cents. Jobs and the businesses asked about each job are kept in two lists, each keyed by id.

## Story: A caregiver sets up Services

> As a caregiver, I want to switch Services on, set the spending limit and list the pros our family trusts, so that my mother never configures anything.

### Services says not set up until a caregiver switches it on, and only a caregiver sets the limit and the Trusted Pros

Before a caregiver switches Services on with the home address, no job can start and the Home card says "Not set up". Only a caregiver sets the spending limit and adds Trusted Pros. The home address is a secret: it reaches no field the rest of Grace reads.

```quint
type SecretHomeAddress = str
type HomeActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | ConciergeAgent | ConciergeHuman | AlertObserver
type HireTap = NoTap | PersonTap | CaregiverTap
type HazardKind = NoHazard | GasLeak | ActiveFlood | ElectricalFire
type Category = Plumber | Cleaner | Handyman | Yard | Electrician | Helper
type ProSource = TrustedPro | PlacesSearch | DeskFound
type PriceKind = FixedPrice | PriceRange | VisitFee
type AskStatus = Calling | NoAnswer | SaidNo | Priced
type Legwork = GraceCalls | DeskCalls
type JobPhase = Asking | PricesReady | NoneFound | AwaitingCoSign | Booking | Booked | Done | NoShow | Cancelled
type CaregiverAlert = NoAlert | AlertSending | AlertDelivered | AlertUnreached
type ProAsk = {
  jobId: str,
  proId: str,
  source: ProSource,
  status: AskStatus,
  priceKind: PriceKind,
  priceCents: int,
  priceHiCents: int,
  slot: int,
  revision: int
}
type Job = {
  id: str,
  category: Category,
  summary: str,
  phase: JobPhase,
  legwork: Legwork,
  trustedChecked: bool,
  searchedPlaces: bool,
  pickedPro: str,
  pickedSlot: int,
  pickedRevision: int,
  pickedPriceCents: int,
  coSignNeeded: bool,
  coSignedBy: HireTap,
  coSignedPro: str,
  coSignedRevision: int,
  caregiverDeclined: bool,
  tappedBy: HireTap,
  hireTaps: int,
  addressReleased: bool,
  bookedEvidence: str,
  completedBy: HireTap,
  invoiceRef: str,
  paused: bool,
  cancelling: bool
}
type Services = {
  jobs: List[Job],
  asks: List[ProAsk],
  setUp: bool,
  serviceCapCents: int,
  trustedPros: Set[str],
  hazard: HazardKind,
  caregiverAlert: CaregiverAlert,
  homeAddress: SecretHomeAddress
}

pure val initial: Services = {
  jobs: List(),
  asks: List(),
  setUp: false,
  serviceCapCents: 15000,
  trustedPros: Set(),
  hazard: NoHazard,
  caregiverAlert: NoAlert,
  homeAddress: ""
}

pure def isHomeCaregiver(by: HomeActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor

pure def isHomeHousehold(by: HomeActor): bool =
  by == SeniorOwner or isHomeCaregiver(by)

pure def hireTapOf(by: HomeActor): HireTap =
  if (by == SeniorOwner) PersonTap else if (isHomeCaregiver(by)) CaregiverTap else NoTap

pure def canSetUpServices(s: Services, by: HomeActor): bool =
  isHomeCaregiver(by) and not(s.setUp)

pure def setUpServices(s: Services, homeAddress: SecretHomeAddress, by: HomeActor): Services =
  { ...s, setUp: true, homeAddress: homeAddress }

pure def canSetServiceCap(s: Services, serviceCapCents: int, by: HomeActor): bool =
  isHomeCaregiver(by) and serviceCapCents > 0

pure def setServiceCap(s: Services, serviceCapCents: int, by: HomeActor): Services =
  { ...s, serviceCapCents: serviceCapCents }

pure def canAddTrustedPro(s: Services, proId: str, by: HomeActor): bool =
  isHomeCaregiver(by) and proId != "" and not(s.trustedPros.contains(proId))

pure def addTrustedPro(s: Services, proId: str, by: HomeActor): Services =
  { ...s, trustedPros: s.trustedPros.union(Set(proId)) }

pure def alwaysNoJobBeforeSetUp(s: Services): bool =
  (not(s.setUp) implies s.jobs.length() == 0 and s.asks.length() == 0) and s.serviceCapCents > 0
```

## Story: Find and hire help

> As an older adult, I want to say what needs fixing or pick a kind of help, see who can come, when and for how much, and hire one with my own tap, knowing my address goes only to the one I hired.

### A job starts from a spoken need or a tile and commits nothing

The person, a caregiver or Grace on the person's spoken request starts a job: a category and a summary. Nothing is committed (no money, no address), so there is no confirm step. At most one job of each category is open, and no job starts while a hazard is reported.

```quint
pure def isOpenJob(p: JobPhase): bool =
  p != Done and p != NoShow and p != Cancelled

pure def hasJob(s: Services, jobId: str): bool = s.jobs.some(j => j.id == jobId)

pure def canAskForHelp(s: Services, jobId: str, category: Category, summary: str, by: HomeActor): bool =
  (isHomeHousehold(by) or by == ConciergeAgent) and s.setUp and s.hazard == NoHazard and
  jobId != "" and not(hasJob(s, jobId)) and summary != "" and
  not(s.jobs.some(j => j.category == category and isOpenJob(j.phase)))

pure def askForHelp(s: Services, jobId: str, category: Category, summary: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.append({
      id: jobId,
      category: category,
      summary: summary,
      phase: Asking,
      legwork: GraceCalls,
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
      paused: false,
      cancelling: false
    }) }
```

### Trusted Pros are asked before Google Places, at most three businesses per job, from the shared line without the address

Grace checks the family's Trusted Pros for the job before searching Google Places, and calls at most three businesses for one job, each once. A Trusted Pro is called only if the family listed it; a business from Google Places only after the Trusted Pros were checked; a business the human desk found only when the desk has taken the legwork, and only by the desk. No call goes out while the job or the home is paused. Each call carries the summary and the ZIP code, never the street address, which only a hire releases.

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
    | TrustedPro => by == ConciergeAgent and j.trustedChecked and s.trustedPros.contains(proId)
    | PlacesSearch => by == ConciergeAgent and j.searchedPlaces
    | DeskFound => by == ConciergeHuman and j.legwork == DeskCalls
  }

pure def canPlaceVendorQuoteCall(s: Services, jobId: str, proId: str, source: ProSource, by: HomeActor): bool =
  jobId != "" and proId != "" and s.hazard == NoHazard and
  s.jobs.some(j => j.id == jobId and j.phase == Asking and not(j.paused) and sourceAllowed(s, j, proId, source, by)) and
  not(s.asks.some(a => a.jobId == jobId and a.proId == proId)) and
  s.asks.select(a => a.jobId == jobId).length() < 3

pure def placeVendorQuoteCall(s: Services, jobId: str, proId: str, source: ProSource, by: HomeActor): Services =
  { ...s, asks: s.asks.append({
      jobId: jobId,
      proId: proId,
      source: source,
      status: Calling,
      priceKind: FixedPrice,
      priceCents: 0,
      priceHiCents: 0,
      slot: 0,
      revision: 0
    }) }

pure def priceCeiling(priceKind: PriceKind, priceCents: int, priceHiCents: int): int =
  if (priceKind == PriceRange) priceHiCents else priceCents

pure def quoteIsWhole(priceKind: PriceKind, priceCents: int, priceHiCents: int, slot: int): bool =
  priceCents > 0 and slot > 0 and (priceKind == PriceRange implies priceHiCents >= priceCents)

pure def askIsSound(a: ProAsk): bool =
  a.jobId != "" and a.proId != "" and a.revision >= 0 and
  (a.status == Priced implies quoteIsWhole(a.priceKind, a.priceCents, a.priceHiCents, a.slot) and a.revision >= 1)

pure def alwaysTrustedProsCheckedBeforeGooglePlaces(s: Services): bool =
  s.jobs.every(j => j.searchedPlaces implies j.trustedChecked) and s.asks.every(a => askIsSound(a))
```

### Prices fill in as calls finish, and no answer or no prices is said plainly

Each finished call records the business's price (a fixed price, a range or a fee to come out) and its earliest time, or that it did not answer or said no. The first price makes the job's prices ready. When no call is still going and none gave a price, no one was found, and the person can ask a person: the human desk takes the legwork.

```quint
pure def canRecordVendorQuote(s: Services, jobId: str, proId: str, priceKind: PriceKind, priceCents: int, priceHiCents: int, slot: int, by: HomeActor): bool =
  (by == ConciergeAgent or by == ConciergeHuman) and quoteIsWhole(priceKind, priceCents, priceHiCents, slot) and
  s.asks.some(a => a.jobId == jobId and a.proId == proId and a.status == Calling)

pure def recordVendorQuote(s: Services, jobId: str, proId: str, priceKind: PriceKind, priceCents: int, priceHiCents: int, slot: int, by: HomeActor): Services =
  { ...s,
    asks: s.asks.listMap(a =>
      if (a.jobId == jobId and a.proId == proId and a.status == Calling)
        { ...a, status: Priced, priceKind: priceKind, priceCents: priceCents, priceHiCents: priceHiCents, slot: slot, revision: a.revision + 1 }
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

`releaseAddressAndDispatch` is the tap on Hire for one priced business. It needs a co-sign when the business is not a Trusted Pro or the top of its price is over the limit: then the person's tap asks the caregiver, the caregiver's approval of that business at that price re-enables Hire, and the caregiver's own Hire tap counts as both. The tap records the business, time, price and revision, and releases the street address and callback number for the booking call. Grace and the human desk never hire. Changed by the owner's decision of 2026-11-30 (DEC 21): before it, Grace's concierge agent released the address and dispatched the vendor once a caregiver had approved the quote.

```quint
pure val noAsk: ProAsk = {
  jobId: "",
  proId: "",
  source: TrustedPro,
  status: Calling,
  priceKind: FixedPrice,
  priceCents: 0,
  priceHiCents: 0,
  slot: 0,
  revision: 0
}

pure def askOf(s: Services, jobId: str, proId: str): ProAsk =
  s.asks.select(a => a.jobId == jobId and a.proId == proId and a.status == Priced).nthOr(0, noAsk)

pure def hireNeedsCoSign(s: Services, a: ProAsk): bool =
  not(s.trustedPros.contains(a.proId)) or priceCeiling(a.priceKind, a.priceCents, a.priceHiCents) > s.serviceCapCents

pure def hireCoSignHolds(s: Services, j: Job, a: ProAsk, by: HomeActor): bool =
  not(hireNeedsCoSign(s, a)) or isHomeCaregiver(by) or
  (j.coSignedBy == CaregiverTap and j.coSignedPro == a.proId and j.coSignedRevision == a.revision)

pure def hireMayGo(s: Services, j: Job, proId: str, by: HomeActor): bool =
  j.id != "" and (j.phase == PricesReady or (j.phase == AwaitingCoSign and isHomeCaregiver(by))) and
  not(j.paused) and not(j.cancelling) and askOf(s, j.id, proId).proId == proId and
  hireCoSignHolds(s, j, askOf(s, j.id, proId), by)

pure def canReleaseAddressAndDispatch(s: Services, jobId: str, proId: str, by: HomeActor): bool =
  isHomeHousehold(by) and s.hazard == NoHazard and proId != "" and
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
  p == Booking or p == Booked or p == Done or p == NoShow

pure def onlyATapHired(j: Job): bool =
  (j.phase == AwaitingCoSign implies j.pickedPro != "" and j.pickedRevision >= 1) and
  (isHiredPhase(j.phase) implies j.tappedBy != NoTap and j.pickedPro != "" and j.pickedPriceCents > 0 and j.pickedRevision >= 1) and
  ((isHiredPhase(j.phase) and j.coSignNeeded) implies
    (j.tappedBy == CaregiverTap or
      (j.coSignedBy == CaregiverTap and j.coSignedPro == j.pickedPro and j.coSignedRevision == j.pickedRevision)))

pure def addressOnlyAfterATap(j: Job): bool =
  (j.addressReleased implies j.hireTaps > 0) and
  (isHiredPhase(j.phase) implies j.addressReleased) and j.hireTaps >= 0

pure def alwaysAddressWithheldUntilVendorApproved(s: Services): bool =
  s.jobs.every(j => onlyATapHired(j) and addressOnlyAfterATap(j))
```

### A caregiver's co-sign covers one business at one price, and a decline returns the job to the person

The person's tap on "Ask" asks the caregiver about one priced business. The caregiver approves that business at that price revision, which returns the job to prices ready with Hire enabled for the person, or declines, which returns it with the decline shown. Neither hires.

```quint
pure def canRequestHireCoSign(s: Services, jobId: str, proId: str, by: HomeActor): bool =
  by == SeniorOwner and proId != "" and askOf(s, jobId, proId).proId == proId and
  hireNeedsCoSign(s, askOf(s, jobId, proId)) and
  s.jobs.some(j => j.id == jobId and j.phase == PricesReady and not(j.paused))

pure def requestHireCoSign(s: Services, jobId: str, proId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.phase == PricesReady and not(j.paused))
        { ...j, phase: AwaitingCoSign, pickedPro: proId, pickedRevision: askOf(s, jobId, proId).revision, caregiverDeclined: false }
      else j) }

pure def canApproveVendorQuote(s: Services, jobId: str, by: HomeActor): bool =
  isHomeCaregiver(by) and s.jobs.some(j => j.id == jobId and j.phase == AwaitingCoSign)

pure def approveVendorQuote(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.phase == AwaitingCoSign)
        { ...j, phase: PricesReady, coSignedBy: CaregiverTap, coSignedPro: j.pickedPro, coSignedRevision: j.pickedRevision, pickedPro: "", pickedRevision: 0 }
      else j) }

pure def canDeclineVendorQuote(s: Services, jobId: str, by: HomeActor): bool =
  isHomeCaregiver(by) and s.jobs.some(j => j.id == jobId and j.phase == AwaitingCoSign)

pure def declineVendorQuote(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.phase == AwaitingCoSign)
        { ...j, phase: PricesReady, caregiverDeclined: true, pickedPro: "", pickedRevision: 0 }
      else j) }
```

### A visit is booked only on the business's yes on the call, and changed terms need a new tap

On the booking call Grace offers exactly the tapped business, time and price. The business's yes, recorded on the call, books the visit, which then goes on the calendar. If the business changes the price on the call, nothing is booked: the price becomes a new revision and the job returns to prices ready, with the tap and any co-sign cleared, so a new tap is needed.

```quint
pure def canRecordBookingResult(s: Services, jobId: str, agreed: bool, evidenceRef: str, newPriceCents: int, by: HomeActor): bool =
  by == ConciergeAgent and (agreed implies evidenceRef != "") and (not(agreed) implies newPriceCents > 0) and
  s.jobs.some(j => j.id == jobId and j.phase == Booking and not(j.paused) and not(j.cancelling))

pure def recordBookingResult(s: Services, jobId: str, agreed: bool, evidenceRef: str, newPriceCents: int, by: HomeActor): Services = {
  val bounced = s.jobs.select(j => j.id == jobId and j.phase == Booking and not(j.paused) and not(j.cancelling)).listMap(j => j.pickedPro)
  { ...s,
    asks: if (agreed) s.asks else s.asks.listMap(a =>
      if (a.jobId == jobId and a.status == Priced and bounced.includes(a.proId))
        { ...a, priceCents: newPriceCents, priceHiCents: if (a.priceKind == PriceRange and a.priceHiCents < newPriceCents) newPriceCents else a.priceHiCents, revision: a.revision + 1 }
      else a),
    jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.phase == Booking and not(j.paused) and not(j.cancelling))
        (if (agreed) { ...j, phase: Booked, bookedEvidence: evidenceRef }
         else { ...j, phase: PricesReady, tappedBy: NoTap, pickedPro: "", pickedSlot: 0, pickedRevision: 0, pickedPriceCents: 0,
                coSignNeeded: false, coSignedBy: NoTap, coSignedPro: "", coSignedRevision: 0 })
      else j) }
}

pure def bookedWasObserved(j: Job): bool =
  ((j.phase == Booked or j.phase == Done or j.phase == NoShow) implies j.bookedEvidence != "") and
  (j.phase == Done implies j.completedBy != NoTap or j.invoiceRef != "") and
  (j.coSignedBy == NoTap implies j.coSignedPro == "" and j.coSignedRevision == 0) and
  (j.coSignedBy != NoTap implies j.coSignedPro != "" and j.coSignedRevision >= 1)

pure def alwaysBookedHasEvidence(s: Services): bool =
  s.jobs.every(j => bookedWasObserved(j))
```

## Story: Visit day

> As an older adult, on the day of the visit I want to say they are here or that they did not come, and to be able to cancel a visit and know whether the business heard.

### The person's "They're here" or the business's invoice completes a visit, and a no-show offers the other prices

A booked visit is done when the person or a caregiver says the business is here, or when Grace records the business's invoice. "They didn't come" marks a no-show, and Grace can offer the remaining prices again, which needs a new Hire tap. Cancelling before booking ends the job at once; cancelling a booking or a booked visit waits for Grace's call to the business, and the visit stays on until the business has heard. Changed by DEC 21: before it, Grace's concierge agent could complete a service on its own word.

```quint
pure def canCompleteService(s: Services, jobId: str, invoiceRef: str, by: HomeActor): bool =
  (isHomeHousehold(by) or (by == ConciergeAgent and invoiceRef != "")) and
  s.jobs.some(j => j.id == jobId and j.phase == Booked and not(j.cancelling))

pure def completeService(s: Services, jobId: str, invoiceRef: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.phase == Booked and not(j.cancelling))
        { ...j, phase: Done, completedBy: hireTapOf(by), invoiceRef: invoiceRef }
      else j) }

pure def canReportNoShow(s: Services, jobId: str, by: HomeActor): bool =
  isHomeHousehold(by) and s.jobs.some(j => j.id == jobId and j.phase == Booked and not(j.cancelling))

pure def reportNoShow(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j => if (j.id == jobId and j.phase == Booked and not(j.cancelling)) { ...j, phase: NoShow } else j) }

pure def canOfferOtherPrices(s: Services, jobId: str, by: HomeActor): bool =
  (isHomeHousehold(by) or by == ConciergeAgent) and s.hazard == NoHazard and
  s.jobs.some(j => j.id == jobId and j.phase == NoShow)

pure def offerOtherPrices(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j =>
      if (j.id == jobId and j.phase == NoShow)
        { ...j, phase: PricesReady, tappedBy: NoTap, pickedPro: "", pickedSlot: 0, pickedRevision: 0, pickedPriceCents: 0,
          coSignNeeded: false, coSignedBy: NoTap, coSignedPro: "", coSignedRevision: 0, bookedEvidence: "", paused: false }
      else j) }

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

## Story: Stop a visit or report a hazard at home

> As an older adult, if something is wrong at home I want to stop the visit and have my daughter told right away, with no strangers sent and nothing claimed that has not happened.

### Stopping a visit pauses it, and a hazard report pauses every visit and raises the caregiver's urgent alert

The person or a caregiver can stop a hired visit at any time, which pauses it; the visit resumes only by a person's tap once no hazard is reported. Reporting a hazard (a gas smell, water that will not stop, sparks or smoke) is never refused to the person or a caregiver: it pauses every open job, stops new calls and hires, and raises the caregiver's urgent alert. Grace never calls 911 and never says help is coming; the alert counts as delivered only when the alert service reports it delivered, and an alert that could not reach anyone says so. Clearing the hazard ends the alert; paused visits stay paused until someone taps to resume. Changed by the owner's decision of 2026-12-01 to remove emergency from the tablet: before it, a hazard triggered a 911 or utility safety override.

```quint
pure def canStopVisit(s: Services, jobId: str, by: HomeActor): bool =
  isHomeHousehold(by) and s.jobs.some(j => j.id == jobId and isOpenJob(j.phase) and not(j.paused))

pure def stopVisit(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j => if (j.id == jobId and isOpenJob(j.phase)) { ...j, paused: true } else j) }

pure def canResumeVisit(s: Services, jobId: str, by: HomeActor): bool =
  isHomeHousehold(by) and s.hazard == NoHazard and s.jobs.some(j => j.id == jobId and j.paused)

pure def resumeVisit(s: Services, jobId: str, by: HomeActor): Services =
  { ...s, jobs: s.jobs.listMap(j => if (j.id == jobId) { ...j, paused: false } else j) }

pure def canTriggerUrgentHazardOverride(s: Services, hazard: HazardKind, by: HomeActor): bool =
  hazard != NoHazard and isHomeHousehold(by)

pure def triggerUrgentHazardOverride(s: Services, hazard: HazardKind, by: HomeActor): Services =
  { ...s,
    hazard: hazard,
    caregiverAlert: AlertSending,
    jobs: s.jobs.listMap(j => if (isOpenJob(j.phase)) { ...j, paused: true } else j) }

pure def canObserveCaregiverAlert(s: Services, delivered: bool, by: HomeActor): bool =
  by == AlertObserver and s.caregiverAlert == AlertSending

pure def observeCaregiverAlert(s: Services, delivered: bool, by: HomeActor): Services =
  { ...s, caregiverAlert: if (delivered) AlertDelivered else AlertUnreached }

pure def canResolveSafetyOverride(s: Services, by: HomeActor): bool =
  isHomeHousehold(by) and s.hazard != NoHazard

pure def resolveSafetyOverride(s: Services, by: HomeActor): Services =
  { ...s, hazard: NoHazard, caregiverAlert: NoAlert }

pure def lawHazardReportNeverBlocked(s: Services, by: HomeActor): bool =
  isHomeHousehold(by) implies
    (canTriggerUrgentHazardOverride(s, GasLeak, by) and canTriggerUrgentHazardOverride(s, ActiveFlood, by) and
      canTriggerUrgentHazardOverride(s, ElectricalFire, by))

pure def alwaysHazardTriggersImmediateSafetyOverride(s: Services): bool =
  (s.hazard != NoHazard iff s.caregiverAlert != NoAlert) and
  (s.hazard != NoHazard implies s.jobs.every(j => isOpenJob(j.phase) implies j.paused))
```

## Story: See Services on Home

> As an older adult, I want the Services card to tell me in one line what matters now: who Grace is asking, the price that is in, waiting for my daughter, booking, the visit time, or that a visit is paused.

### The Home card shows the most urgent job

Most urgent first: a reported hazard, a paused visit, a no-show, no one found, the caregiver's decline, waiting for the caregiver, a visit being cancelled, booking, a booked visit, prices in, the desk looking, and Grace asking. With no open job it says "Find help", and before set-up "Not set up".

```quint
type ServicesGlanceKind =
  ServicesNotSetUp | FindHelp | AskingPros | DeskLooking | PricesIn | VisitBooked | BookingPro | CancellingVisit
  | WaitingForCaregiverOk | CaregiverSaidNoJob | NoOneFree | NotBooked | VisitPaused | HazardReported
type ServicesGlance = { kind: ServicesGlanceKind, jobId: str, rank: int }

pure def servicesGlanceOf(j: Job): ServicesGlance =
  if (j.paused and isOpenJob(j.phase)) { kind: VisitPaused, jobId: j.id, rank: 13 }
  else if (j.phase == NoShow) { kind: NotBooked, jobId: j.id, rank: 12 }
  else if (j.phase == NoneFound) { kind: NoOneFree, jobId: j.id, rank: 11 }
  else if (j.phase == PricesReady and j.caregiverDeclined) { kind: CaregiverSaidNoJob, jobId: j.id, rank: 10 }
  else if (j.phase == AwaitingCoSign) { kind: WaitingForCaregiverOk, jobId: j.id, rank: 9 }
  else if (j.cancelling) { kind: CancellingVisit, jobId: j.id, rank: 8 }
  else if (j.phase == Booking) { kind: BookingPro, jobId: j.id, rank: 7 }
  else if (j.phase == Booked) { kind: VisitBooked, jobId: j.id, rank: 6 }
  else if (j.phase == PricesReady) { kind: PricesIn, jobId: j.id, rank: 5 }
  else if (j.phase == Asking and j.legwork == DeskCalls) { kind: DeskLooking, jobId: j.id, rank: 4 }
  else if (j.phase == Asking) { kind: AskingPros, jobId: j.id, rank: 3 }
  else { kind: FindHelp, jobId: "", rank: 0 }

pure def servicesGlance(s: Services): ServicesGlance =
  if (not(s.setUp)) { kind: ServicesNotSetUp, jobId: "", rank: 0 }
  else if (s.hazard != NoHazard) { kind: HazardReported, jobId: "", rank: 14 }
  else s.jobs.foldl({ kind: FindHelp, jobId: "", rank: 0 }, (best, j) =>
    if (servicesGlanceOf(j).rank > best.rank) servicesGlanceOf(j) else best)

pure def sometimesHomeShowsAPausedVisit(s: Services): bool =
  servicesGlance(s).kind == VisitPaused
```

## Hires from the tablet and the Companion, desk legwork, changed terms, cancels and hazard pauses are reachable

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
pure val evidenceRefValues = Set("call-rec-1")
pure val newPriceCentsValues = Set(16000)
pure val invoiceRefValues = Set("", "inv-3091")

pure def sometimesHiredFromTheTablet(s: Services): bool =
  s.jobs.some(j => j.phase == Done and j.tappedBy == PersonTap and not(j.coSignNeeded))

pure def sometimesHiredFromTheCompanion(s: Services): bool =
  s.jobs.some(j => j.phase == Booked and j.tappedBy == CaregiverTap and j.coSignNeeded)

pure def sometimesCoSignedThenHiredByThePerson(s: Services): bool =
  s.jobs.some(j => j.phase == Booked and j.tappedBy == PersonTap and j.coSignNeeded and j.coSignedBy == CaregiverTap)

pure def sometimesDeskTookTheLegwork(s: Services): bool =
  s.jobs.some(j => j.legwork == DeskCalls and j.phase == PricesReady)

pure def sometimesTermsChangedNeedANewTap(s: Services): bool =
  s.jobs.some(j => j.phase == PricesReady and j.hireTaps > 0 and j.tappedBy == NoTap)

pure def sometimesHazardAlertDelivered(s: Services): bool =
  s.caregiverAlert == AlertDelivered and s.jobs.some(j => j.paused and j.phase == Booked)

pure def sometimesVisitCancelledAfterTheCall(s: Services): bool =
  s.jobs.some(j => j.phase == Cancelled and j.hireTaps > 0)

pure def sometimesNoOneFound(s: Services): bool =
  s.jobs.some(j => j.phase == NoneFound)

pure val eval_witness_sometimesHiredFromTheTablet = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("addTrustedPro", "mike", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "mike", TrustedPro, ConciergeAgent),
  ("recordVendorQuote", "job-1", "mike", FixedPrice, 14000, 0, 600, ConciergeAgent),
  ("releaseAddressAndDispatch", "job-1", "mike", SeniorOwner),
  ("recordBookingResult", "job-1", true, "call-rec-1", 16000, ConciergeAgent),
  ("completeService", "job-1", "", SeniorOwner)
)

pure val eval_witness_sometimesHiredFromTheCompanion = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("selectGooglePlacesVendor", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "oak", PlacesSearch, ConciergeAgent),
  ("recordVendorQuote", "job-1", "oak", VisitFee, 9500, 0, 600, ConciergeAgent),
  ("releaseAddressAndDispatch", "job-1", "oak", PrimaryCaregiver),
  ("recordBookingResult", "job-1", true, "call-rec-1", 16000, ConciergeAgent)
)

pure val eval_witness_sometimesCoSignedThenHiredByThePerson = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("selectGooglePlacesVendor", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "oak", PlacesSearch, ConciergeAgent),
  ("recordVendorQuote", "job-1", "oak", VisitFee, 9500, 0, 600, ConciergeAgent),
  ("requestHireCoSign", "job-1", "oak", SeniorOwner),
  ("approveVendorQuote", "job-1", PrimaryCaregiver),
  ("releaseAddressAndDispatch", "job-1", "oak", SeniorOwner),
  ("recordBookingResult", "job-1", true, "call-rec-1", 16000, ConciergeAgent)
)

pure val eval_witness_sometimesDeskTookTheLegwork = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("askAPerson", "job-1", SeniorOwner),
  ("placeVendorQuoteCall", "job-1", "oak", DeskFound, ConciergeHuman),
  ("recordVendorQuote", "job-1", "oak", FixedPrice, 14000, 0, 600, ConciergeHuman)
)

pure val eval_witness_sometimesTermsChangedNeedANewTap = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("addTrustedPro", "mike", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "mike", TrustedPro, ConciergeAgent),
  ("recordVendorQuote", "job-1", "mike", FixedPrice, 14000, 0, 600, ConciergeAgent),
  ("releaseAddressAndDispatch", "job-1", "mike", SeniorOwner),
  ("recordBookingResult", "job-1", false, "call-rec-1", 16000, ConciergeAgent)
)

pure val eval_witness_sometimesHazardAlertDelivered = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("addTrustedPro", "mike", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "mike", TrustedPro, ConciergeAgent),
  ("recordVendorQuote", "job-1", "mike", FixedPrice, 14000, 0, 600, ConciergeAgent),
  ("releaseAddressAndDispatch", "job-1", "mike", SeniorOwner),
  ("recordBookingResult", "job-1", true, "call-rec-1", 16000, ConciergeAgent),
  ("triggerUrgentHazardOverride", GasLeak, SeniorOwner),
  ("observeCaregiverAlert", true, AlertObserver)
)

pure val eval_witness_sometimesVisitCancelledAfterTheCall = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("addTrustedPro", "mike", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "mike", TrustedPro, ConciergeAgent),
  ("recordVendorQuote", "job-1", "mike", FixedPrice, 14000, 0, 600, ConciergeAgent),
  ("releaseAddressAndDispatch", "job-1", "mike", SeniorOwner),
  ("recordBookingResult", "job-1", true, "call-rec-1", 16000, ConciergeAgent),
  ("cancelService", "job-1", SeniorOwner),
  ("recordCancelResult", "job-1", true, ConciergeAgent)
)

pure val eval_witness_sometimesNoOneFound = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("checkTrustedPros", "job-1", ConciergeAgent),
  ("selectGooglePlacesVendor", "job-1", ConciergeAgent),
  ("placeVendorQuoteCall", "job-1", "oak", PlacesSearch, ConciergeAgent),
  ("recordNoQuote", "job-1", "oak", false, ConciergeAgent),
  ("markNoneFound", "job-1", ConciergeAgent)
)

pure val eval_witness_sometimesHomeShowsAPausedVisit = (
  ("setUpServices", "412 Maple Grove Lane Apt 3B", PrimaryCaregiver),
  ("askForHelp", "job-1", Plumber, "Kitchen sink leaking", SeniorOwner),
  ("stopVisit", "job-1", SeniorOwner)
)
```
