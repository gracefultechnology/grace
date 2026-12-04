# Household bill-pay guardrails, anomaly alerts and Checkbook dispatch

Grace extends her verified browser-assisted bill payment ([bill facts](../app/billKind.md) and [commitment authorization](../app/commitment.md)) to household and concierge scale with three deterministic safeguards: a household limit Susan, the caregiver, sets, a greater-than-25% bill-spike anomaly detector, and Susan's OK for new payees, anomalies, bills over the limit, the `ManagedMemorySupport` care plan and Checkbook.io checks for payees with no website. Grace reads the bill back and points at the site's own Submit payment; only the person's own tap there pays, or, for a Checkbook.io check, which Grace sends herself, the person's or Susan's tap in the app. A bill that needs Susan's OK pauses at the review: Grace does not point at Submit payment until Susan approves. Grace never stores raw card PAN or CVV values (`SecretCardPan`) on her servers.

## Story: Enforce household spending limits, >25% spike anomalies and caregiver co-sign

> As Margaret or Susan, I want routine bills for payees we know under our household limit to stay simple, while any bill over the limit, more than 25% above the usual, to a new payee or sent by Checkbook.io check waits for Susan's OK.

### Anomaly detection and caregiver co-sign requirements are computed deterministically from bill facts

Spike detection uses exact integer arithmetic (`amountCents * 4 > rollingAvgCents * 5` whenever `rollingAvgCents > 0`) so a bill more than 25% above its rolling average always raises `spikeAnomaly`. Any unverified payee, over-limit amount, spike anomaly, portal-less check rail or `ManagedMemorySupport` plan sets `coSignRequired` and routes the bill into `AwaitingCaregiverCoSign`.

```quint
type SecretCardPan = str
type BillGuardActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | BillSystem | ProviderObserver
type Tapper = NoTap | PersonOnTablet | CaregiverInCompanion
type BillCarePlan = Independent | Collaborative | ManagedMemorySupport
type PayChannel = OnlinePortal | CheckbookDigital | CheckbookMailedPaper
type CheckDeliveryMode = DigitalCheckAch | PhysicalMailedCheck
type BillGuardPhase = BillIdle | BillEvaluated | AwaitingCaregiverCoSign | BillReadyToDispatch | BillDispatched | BillConfirmed | BillHalted

type ServerBillRecord = {
  payeeRef: str,
  fundingTokenRef: str,
  channel: PayChannel,
  amountCents: int,
  confirmationRef: str
}

type BillPayPolicy = {
  phase: BillGuardPhase,
  carePlan: BillCarePlan,
  householdAutoLimitCents: int,
  rollingAvgCents: int,
  payeeVerified: bool,
  portalSupported: bool,
  spikeAnomaly: bool,
  coSignRequired: bool,
  seniorApproved: bool,
  caregiverCoSigned: bool,
  paidBy: Tapper,
  serverRecord: ServerBillRecord,
  clientCardBuffer: SecretCardPan
}

type BillPayEffect =
  DispatchPortalPay({ payeeRef: str, amountCents: int, fundingTokenRef: str })
  | DispatchCheckbookCheck({ payeeRef: str, amountCents: int, checkMode: CheckDeliveryMode })

type BillGuardStep = { state: BillPayPolicy, out: List[BillPayEffect] }

pure val initial: BillPayPolicy = {
  phase: BillIdle,
  carePlan: Collaborative,
  householdAutoLimitCents: 20000,
  rollingAvgCents: 0,
  payeeVerified: false,
  portalSupported: true,
  spikeAnomaly: false,
  coSignRequired: false,
  seniorApproved: false,
  caregiverCoSigned: false,
  paidBy: NoTap,
  serverRecord: {
    payeeRef: "",
    fundingTokenRef: "",
    channel: OnlinePortal,
    amountCents: 0,
    confirmationRef: ""
  },
  clientCardBuffer: ""
}

pure def isBillCaregiver(by: BillGuardActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor

pure def isBillHousehold(by: BillGuardActor): bool =
  by == SeniorOwner or isBillCaregiver(by)

pure def isSpikeOver25Percent(amountCents: int, rollingAvgCents: int): bool =
  rollingAvgCents > 0 and amountCents * 4 > rollingAvgCents * 5

pure def channelForPayee(portalSupported: bool, preferDigitalCheck: bool): PayChannel =
  if (portalSupported) OnlinePortal
  else if (preferDigitalCheck) CheckbookDigital
  else CheckbookMailedPaper

pure def requiresCoSign(
  plan: BillCarePlan,
  autoLimitCents: int,
  amountCents: int,
  rollingAvgCents: int,
  payeeVerified: bool,
  channel: PayChannel
): bool =
  not(payeeVerified) or
  amountCents > autoLimitCents or
  isSpikeOver25Percent(amountCents, rollingAvgCents) or
  channel != OnlinePortal or
  plan == ManagedMemorySupport

pure def canConfigureBillPolicy(b: BillPayPolicy, autoLimitCents: int, carePlan: BillCarePlan, by: BillGuardActor): bool =
  b.phase == BillIdle and autoLimitCents > 0 and by == PrimaryCaregiver

pure def configureBillPolicy(b: BillPayPolicy, autoLimitCents: int, carePlan: BillCarePlan, by: BillGuardActor): BillPayPolicy =
  { ...b, householdAutoLimitCents: autoLimitCents, carePlan: carePlan }

pure def canEvaluateBill(
  b: BillPayPolicy,
  payeeRef: str,
  amountCents: int,
  rollingAvgCents: int,
  payeeVerified: bool,
  portalSupported: bool,
  preferDigitalCheck: bool,
  fundingTokenRef: str,
  by: BillGuardActor
): bool =
  b.phase == BillIdle and payeeRef != "" and amountCents > 0 and rollingAvgCents >= 0 and
  fundingTokenRef != "" and (by == BillSystem or isBillHousehold(by))

pure def evaluateBill(
  b: BillPayPolicy,
  payeeRef: str,
  amountCents: int,
  rollingAvgCents: int,
  payeeVerified: bool,
  portalSupported: bool,
  preferDigitalCheck: bool,
  fundingTokenRef: str,
  by: BillGuardActor
): BillPayPolicy = {
  val channel = channelForPayee(portalSupported, preferDigitalCheck)
  val spike = isSpikeOver25Percent(amountCents, rollingAvgCents)
  val coSign = requiresCoSign(b.carePlan, b.householdAutoLimitCents, amountCents, rollingAvgCents, payeeVerified, channel)
  { ...b,
    phase: if (coSign) AwaitingCaregiverCoSign else BillEvaluated,
    rollingAvgCents: rollingAvgCents,
    payeeVerified: payeeVerified,
    portalSupported: portalSupported,
    spikeAnomaly: spike,
    coSignRequired: coSign,
    seniorApproved: false,
    caregiverCoSigned: false,
    serverRecord: {
      payeeRef: payeeRef,
      fundingTokenRef: fundingTokenRef,
      channel: channel,
      amountCents: amountCents,
      confirmationRef: ""
    } }
}

pure def alwaysPolicyLimitsAndSpikeExact(b: BillPayPolicy): bool =
  b.householdAutoLimitCents > 0 and b.serverRecord.amountCents >= 0 and b.rollingAvgCents >= 0 and
  (b.phase != BillIdle implies
    b.serverRecord.payeeRef != "" and
    b.serverRecord.fundingTokenRef != "" and
    b.serverRecord.amountCents > 0 and
    b.spikeAnomaly == isSpikeOver25Percent(b.serverRecord.amountCents, b.rollingAvgCents) and
    (b.portalSupported iff b.serverRecord.channel == OnlinePortal))

pure def alwaysAnomalyOrNewPayeeRequiresCaregiverCoSign(b: BillPayPolicy): bool =
  (b.phase != BillIdle implies
    b.coSignRequired == requiresCoSign(
      b.carePlan,
      b.householdAutoLimitCents,
      b.serverRecord.amountCents,
      b.rollingAvgCents,
      b.payeeVerified,
      b.serverRecord.channel
    )) and
  (b.phase == BillEvaluated implies not(b.coSignRequired)) and
  (b.phase == AwaitingCaregiverCoSign implies b.coSignRequired)
```

## Story: A bill that needs Susan's OK pauses at the review

> As Margaret, when a bill needs Susan's OK, I want Grace to tell me so ("This one needs Susan's OK first. I've asked her.") and wait, then show me where to tap once Susan says yes ("Susan said yes. Tap Submit payment."). As Susan, if Margaret pays it anyway, I want to see that ("Margaret paid Chase $84.20 without your OK", with her name as my phone calls her).

### Grace points at Submit payment only on a bill that needs no OK, or that Susan approved

Grace points at Submit payment only on a bill that needs no OK from the caregiver, or that the caregiver approved. While a bill waits for her OK, Grace's line reads "Waiting for Susan" instead.

```quint
pure def gracePointsAtSubmit(b: BillPayPolicy): bool =
  b.phase == BillEvaluated or b.phase == BillReadyToDispatch

pure def approvalHolds(b: BillPayPolicy): bool =
  if (b.coSignRequired) b.caregiverCoSigned else (b.seniorApproved or b.caregiverCoSigned)

pure def alwaysGracePointsAtSubmitOnlyWhenApproved(b: BillPayPolicy): bool =
  gracePointsAtSubmit(b) implies (not(b.coSignRequired) or b.caregiverCoSigned)
```

## Story: Dispatch portal or Checkbook.io payments with zero server PAN storage

> As Susan, I want payees with no website paid by Checkbook.io check after my OK, and a formal guarantee that raw card PAN or CVV numbers never reach or persist on Grace's servers.

### Raw card data never enters server records or dispatch effects and is cleared before dispatch

`SecretCardPan` statically prevents `clientCardBuffer` from entering `serverRecord` or any `BillPayEffect`. For a portal payee the payment is the person's own tap on the site's Submit payment, recorded as `DispatchPortalPay` with only the opaque `fundingTokenRef`; the site is hers, so a tap before the caregiver's OK still pays. Such a bill reads as paid without the OK for the caregiver to see; that is worked out from the bill itself (paid, needing her OK, and without it), not stored beside it, and the Companion's row reads it from here. The tablet's own record of that tap ([commitment](../app/commitment.md), "tapped without the OK") is what reaches this bill as the payment. A Checkbook.io check (`DigitalCheckAch` or `PhysicalMailedCheck`) is sent by Grace, so it goes only on the person's or the caregiver's tap in the app once every OK it needs is in. Either way `clientCardBuffer` is cleared unconditionally. Grace's bill system prepares a payment and never pays. Changed by the owner's decision of 2026-11-30 (DEC 21): before it, the bill system could dispatch an approved payment. Changed by the plan of 2026-12-03 (IN-5): before it, a portal payment that needed the caregiver's OK could not be recorded before her OK, though the person's tap on the site pays it.

```quint
pure def canStageClientCard(b: BillPayPolicy, by: BillGuardActor): bool =
  (b.phase == BillEvaluated or b.phase == AwaitingCaregiverCoSign) and
  (by == SeniorOwner or by == PrimaryCaregiver)

pure def stageClientCard(b: BillPayPolicy, rawPan: SecretCardPan, by: BillGuardActor): BillPayPolicy =
  { ...b, clientCardBuffer: rawPan }

pure def canSeniorApproveBill(b: BillPayPolicy, by: BillGuardActor): bool =
  b.phase == BillEvaluated and not(b.coSignRequired) and by == SeniorOwner

pure def seniorApproveBill(b: BillPayPolicy, by: BillGuardActor): BillPayPolicy =
  { ...b, phase: BillReadyToDispatch, seniorApproved: true }

pure def canCaregiverCoSignBill(b: BillPayPolicy, by: BillGuardActor): bool =
  (b.phase == AwaitingCaregiverCoSign or b.phase == BillEvaluated) and isBillCaregiver(by)

pure def caregiverCoSignBill(b: BillPayPolicy, by: BillGuardActor): BillPayPolicy =
  { ...b, phase: BillReadyToDispatch, caregiverCoSigned: true }

pure def herTapOnTheSite(b: BillPayPolicy, by: BillGuardActor): bool =
  by == SeniorOwner and b.serverRecord.channel == OnlinePortal and
  (b.phase == BillEvaluated or b.phase == AwaitingCaregiverCoSign or b.phase == BillReadyToDispatch)

pure def checkTapInTheApp(b: BillPayPolicy, by: BillGuardActor): bool =
  b.serverRecord.channel != OnlinePortal and b.phase == BillReadyToDispatch and approvalHolds(b) and isBillHousehold(by)

pure def billTapper(by: BillGuardActor): Tapper =
  if (by == SeniorOwner) PersonOnTablet else if (isBillCaregiver(by)) CaregiverInCompanion else NoTap

pure def canDispatchPayment(b: BillPayPolicy, by: BillGuardActor): bool =
  herTapOnTheSite(b, by) or checkTapInTheApp(b, by)

pure def dispatchPayment(b: BillPayPolicy, by: BillGuardActor): BillGuardStep = {
  val mode = if (b.serverRecord.channel == CheckbookDigital) DigitalCheckAch else PhysicalMailedCheck
  val eff = if (b.serverRecord.channel == OnlinePortal)
    DispatchPortalPay({
      payeeRef: b.serverRecord.payeeRef,
      amountCents: b.serverRecord.amountCents,
      fundingTokenRef: b.serverRecord.fundingTokenRef
    })
  else
    DispatchCheckbookCheck({
      payeeRef: b.serverRecord.payeeRef,
      amountCents: b.serverRecord.amountCents,
      checkMode: mode
    })
  {
    state: { ...b, phase: BillDispatched, paidBy: billTapper(by), clientCardBuffer: "" },
    out: List(eff)
  }
}

pure def canConfirmBillPayment(b: BillPayPolicy, confirmationRef: str, by: BillGuardActor): bool =
  b.phase == BillDispatched and confirmationRef != "" and by == ProviderObserver

pure def confirmBillPayment(b: BillPayPolicy, confirmationRef: str, by: BillGuardActor): BillPayPolicy =
  { ...b, phase: BillConfirmed, serverRecord: { ...b.serverRecord, confirmationRef: confirmationRef } }

pure def canHaltBillPayment(b: BillPayPolicy, by: BillGuardActor): bool =
  (b.phase == BillEvaluated or b.phase == AwaitingCaregiverCoSign or b.phase == BillReadyToDispatch) and
  isBillHousehold(by)

pure def haltBillPayment(b: BillPayPolicy, by: BillGuardActor): BillPayPolicy =
  { ...b, phase: BillHalted, clientCardBuffer: "" }

pure def paidWithoutOk(b: BillPayPolicy): bool =
  (b.phase == BillDispatched or b.phase == BillConfirmed) and b.coSignRequired and not(b.caregiverCoSigned)

pure def alwaysDispatchRequiresValidApproval(b: BillPayPolicy): bool =
  (b.phase == BillReadyToDispatch implies approvalHolds(b)) and
  ((b.phase == BillDispatched or b.phase == BillConfirmed) implies (approvalHolds(b) or b.serverRecord.channel == OnlinePortal)) and
  (paidWithoutOk(b) implies (b.serverRecord.channel == OnlinePortal and b.paidBy == PersonOnTablet)) and
  (b.phase == BillConfirmed implies b.serverRecord.confirmationRef != "") and
  (b.phase != BillConfirmed implies b.serverRecord.confirmationRef == "")

pure def alwaysZeroPanOrCvvStoredOnGraceServers(b: BillPayPolicy): bool =
  (b.phase == BillIdle or b.phase == BillDispatched or b.phase == BillConfirmed or b.phase == BillHalted) implies
    b.clientCardBuffer == ""

pure def stepCheckbookDispatchAlwaysCoSigned(before: BillPayPolicy, after: BillPayPolicy, out: List[BillPayEffect]): bool =
  out.every(e => match e {
    | DispatchCheckbookCheck(_) => before.caregiverCoSigned and before.coSignRequired and not(before.portalSupported)
    | DispatchPortalPay(_) => before.portalSupported and (paidWithoutOk(after) iff (before.coSignRequired and not(before.caregiverCoSigned)))
  })
```

### Only the person's own tap pays a bill on its website, and a check goes on her tap or Susan's in the app

A bill paid on the payee's website is paid by the person's own tap on its Submit payment, on the tablet; the caregiver approves it on her phone but never pays it there, because the site's button is only on the tablet. A Checkbook.io check, which Grace sends, goes on the person's tap or the caregiver's in the app once every OK it needs is in. Until a bill is paid, no one is recorded as having paid it. Discovered by the review of 2026-12-03: before it, the caregiver's tap in the Companion could pay a bill on the payee's website after her own OK.

```quint
pure def alwaysOnlyHerTapPaysOnTheSite(b: BillPayPolicy): bool =
  ((b.phase == BillDispatched or b.phase == BillConfirmed) implies
    (b.paidBy != NoTap and (b.serverRecord.channel == OnlinePortal implies b.paidBy == PersonOnTablet))) and
  ((b.phase != BillDispatched and b.phase != BillConfirmed) implies b.paidBy == NoTap)
```

### Routine bills, >25% spike alerts, Checkbook checks, a bill paid without the OK and halted anomalies are reachable

```quint
pure val autoLimitCentsValues = Set(10000, 20000)
pure val payeeRefValues = Set("", "city-electric", "lawn-care-llc")
pure val amountCentsValues = Set(8500, 14000, 25000)
pure val rollingAvgCentsValues = Set(0, 10000)
pure val fundingTokenRefValues = Set("", "tok-bank-01")
pure val rawPanValues = Set("4111-1111-1111-1111")
pure val confirmationRefValues = Set("", "chk-77201")

pure def sometimesRoutinePortalConfirmed(b: BillPayPolicy): bool =
  b.phase == BillConfirmed and b.serverRecord.channel == OnlinePortal and not(b.coSignRequired)

pure def sometimesSpikeAnomalyCoSignedConfirmed(b: BillPayPolicy): bool =
  b.phase == BillConfirmed and b.spikeAnomaly and b.caregiverCoSigned

pure def sometimesCheckbookMailedConfirmed(b: BillPayPolicy): bool =
  b.phase == BillConfirmed and b.serverRecord.channel == CheckbookMailedPaper and b.caregiverCoSigned

pure def sometimesPaidWithoutTheOk(b: BillPayPolicy): bool =
  paidWithoutOk(b)

pure def sometimesBillHalted(b: BillPayPolicy): bool =
  b.phase == BillHalted

pure val eval_witness_sometimesRoutinePortalConfirmed = (
  ("evaluateBill", "city-electric", 8500, 10000, true, true, false, "tok-bank-01", BillSystem),
  ("seniorApproveBill", SeniorOwner),
  ("dispatchPayment", SeniorOwner),
  ("confirmBillPayment", "chk-77201", ProviderObserver)
)

pure val eval_witness_sometimesSpikeAnomalyCoSignedConfirmed = (
  ("evaluateBill", "city-electric", 14000, 10000, true, true, false, "tok-bank-01", BillSystem),
  ("stageClientCard", "4111-1111-1111-1111", SeniorOwner),
  ("caregiverCoSignBill", PrimaryCaregiver),
  ("dispatchPayment", SeniorOwner),
  ("confirmBillPayment", "chk-77201", ProviderObserver)
)

pure val eval_witness_sometimesCheckbookMailedConfirmed = (
  ("evaluateBill", "lawn-care-llc", 8500, 0, true, false, false, "tok-bank-01", BillSystem),
  ("caregiverCoSignBill", PrimaryCaregiver),
  ("dispatchPayment", PrimaryCaregiver),
  ("confirmBillPayment", "chk-77201", ProviderObserver)
)

pure val eval_witness_sometimesPaidWithoutTheOk = (
  ("evaluateBill", "city-electric", 14000, 10000, false, true, false, "tok-bank-01", BillSystem),
  ("dispatchPayment", SeniorOwner)
)
```
