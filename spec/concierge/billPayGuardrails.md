# Household bill-pay guardrails, anomaly alerts and Checkbook dispatch

Grace extends her verified browser-assisted bill payment ([bill facts](../app/billKind.md) and [commitment authorization](../app/commitment.md)) to household and concierge scale with three deterministic safeguards: a configurable household auto-limit, a greater-than-25% bill-spike anomaly detector and mandatory caregiver co-sign for new payees, anomalies, high-value bills, `ManagedMemorySupport` care plans and Checkbook.io checks for portal-less payees. Grace never stores raw card PAN or CVV values (`SecretCardPan`) on her servers.

## Story: Enforce household spending limits, >25% spike anomalies and caregiver co-sign

> As an older adult or caregiver, I want routine bills for verified payees under our household limit to stay simple, while any bill over the limit, more than 25% above the rolling average, to a new payee or sent by Checkbook.io check pauses for caregiver co-sign.

### Anomaly detection and caregiver co-sign requirements are computed deterministically from bill facts

Spike detection uses exact integer arithmetic (`amountCents * 4 > rollingAvgCents * 5` whenever `rollingAvgCents > 0`) so a bill more than 25% above its rolling average always raises `spikeAnomaly`. Any unverified payee, over-limit amount, spike anomaly, portal-less check rail or `ManagedMemorySupport` plan sets `coSignRequired` and routes the bill into `AwaitingCaregiverCoSign`.

```quint
type SecretCardPan = str
type BillGuardActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | BillSystem | ProviderObserver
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

## Story: Dispatch portal or Checkbook.io payments with zero server PAN storage

> As a caregiver, I want portal-less payees paid via Checkbook.io after my co-sign and a formal guarantee that raw card PAN or CVV numbers never reach or persist on Grace's servers.

### Raw card data never enters server records or dispatch effects and is cleared before dispatch

`SecretCardPan` statically prevents `clientCardBuffer` from entering `serverRecord` or any `BillPayEffect`. Dispatching emits `DispatchPortalPay` with only the opaque `fundingTokenRef` for portal payees, or `DispatchCheckbookCheck` (`DigitalCheckAch` or `PhysicalMailedCheck`) for portal-less payees, clearing `clientCardBuffer` unconditionally. Only the person's own tap, or a caregiver's in the Companion, dispatches a payment; Grace's bill system prepares it and never pays. Changed by the owner's decision of 2026-11-30 (DEC 21): before it, the bill system could dispatch an approved payment.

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

pure def canDispatchPayment(b: BillPayPolicy, by: BillGuardActor): bool =
  b.phase == BillReadyToDispatch and
  (if (b.coSignRequired) b.caregiverCoSigned else (b.seniorApproved or b.caregiverCoSigned)) and
  isBillHousehold(by)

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
    state: { ...b, phase: BillDispatched, clientCardBuffer: "" },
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

pure def alwaysDispatchRequiresValidApproval(b: BillPayPolicy): bool =
  ((b.phase == BillReadyToDispatch or b.phase == BillDispatched or b.phase == BillConfirmed) implies
    (if (b.coSignRequired) b.caregiverCoSigned else (b.seniorApproved or b.caregiverCoSigned))) and
  (b.phase == BillConfirmed implies b.serverRecord.confirmationRef != "") and
  (b.phase != BillConfirmed implies b.serverRecord.confirmationRef == "")

pure def alwaysZeroPanOrCvvStoredOnGraceServers(b: BillPayPolicy): bool =
  (b.phase == BillIdle or b.phase == BillDispatched or b.phase == BillConfirmed or b.phase == BillHalted) implies
    b.clientCardBuffer == ""

pure def stepCheckbookDispatchAlwaysCoSigned(before: BillPayPolicy, after: BillPayPolicy, out: List[BillPayEffect]): bool =
  out.every(e => match e {
    | DispatchCheckbookCheck(_) => before.caregiverCoSigned and before.coSignRequired and not(before.portalSupported)
    | DispatchPortalPay(_) => before.portalSupported and (before.coSignRequired implies before.caregiverCoSigned)
  })
```

### Routine bills, >25% spike alerts, Checkbook checks and halted anomalies are reachable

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
  ("dispatchPayment", PrimaryCaregiver),
  ("confirmBillPayment", "chk-77201", ProviderObserver)
)

pure val eval_witness_sometimesCheckbookMailedConfirmed = (
  ("evaluateBill", "lawn-care-llc", 8500, 0, true, false, false, "tok-bank-01", BillSystem),
  ("caregiverCoSignBill", PrimaryCaregiver),
  ("dispatchPayment", PrimaryCaregiver),
  ("confirmBillPayment", "chk-77201", ProviderObserver)
)
```
