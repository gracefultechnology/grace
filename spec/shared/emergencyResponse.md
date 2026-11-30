# Emergency SOS and 15-Minute Medical Break-Glass

Grace provides tiered emergency assistance without claiming to replace a UL-1637 cellular medical-alert pendant. Tier 0 (`Tier0CaregiverAnd911`) pairs an unstoppable direct local 911 fallback with an immediate Caregiver Critical-Alert cascade. Tier 1 (`Tier1UlDispatch`) integrates UL-listed 24/7 dispatch stations (Noonlight or RapidSOS), withholding the senior's full medical profile unless an executed written HIPAA Business Associate Agreement (`executedBaa`) is in effect.

During an active SOS incident, authorized responders or caregivers may invoke a strictly bounded **15-minute read-only Emergency Medical Break-Glass** token for medical profile and DNR/POLST records. This mechanism is formally barred from accessing the [Shared Password Vault](./vaultCrypto.md) or financial bill-pay capabilities, keeping Emergency Medical Break-Glass strictly separate from 72-hour Executor Vault Recovery.

## Story: Trigger unstoppable SOS with direct 911 fallback and BAA-gated dispatch

> As an older adult, I want my SOS button and direct 911 dial to work without
> any caregiver approval gate, while ensuring my full medical profile is sent to
> external dispatch stations only under an executed written HIPAA BAA.

### SOS and direct 911 can never be blocked and Tier 1 medical profiles require an executed BAA

`SosSenior` can always trigger SOS from any non-active phase and can always reach for 911 again, through the whole emergency, regardless of tier configuration, BAA status, pending reviews, an unreachable server, or a dialer she already opened. Her own Tier 0 SOS opens the tablet's 911 dialer as well (`sosOpensDialer`). `direct911Dialed` says only that the tablet observed its dialer open on 911, through `record911Dialed(DialerOpened)`: asking for SOS or 911 never sets it, a tablet without a dialer reports `DialerUnavailable`, and an open dialer is worded as opened, never as a call. In `Tier1UlDispatch`, triggering SOS transmits `FullMedicalProfileWithBaa` only when `executedBaa` is true; otherwise dispatch is restricted to `MinimalDispatchOnly` (location, name, callback, and SOS flag).

```quint
type SosTier = Tier0CaregiverAnd911 | Tier1UlDispatch
type EmergencyPhase = Standby | EmergencyActive | EmergencyResolved
type BreakGlassCapability =
  ReadEmergencyMedicalProfile
  | ReadDnrPolstAndInsurance
  | AccessPasswordVault
  | ExecuteBillPayOrFinancial
type EmergencyActor =
  SosSenior
  | SosPrimaryCaregiver
  | SosConciergeDualApproved
  | SosEmergencyResponder
  | SosEnclaveHost
type Dial911Result = DialerOpened | DialerUnavailable
type DispatchPayloadScope = NoDispatch | MinimalDispatchOnly | FullMedicalProfileWithBaa
type Emergency = {
  phase: EmergencyPhase,
  incidentId: int,
  tier: SosTier,
  executedBaa: bool,
  direct911Dialed: bool,
  caregiverCriticalAlertSent: bool,
  dispatchScope: DispatchPayloadScope,
  breakGlassActive: bool,
  breakGlassRemainingMin: int,
  breakGlassReattestations: int,
  breakGlassHolder: EmergencyActor,
  seniorBannerVisible: bool,
  reviewPending: bool
}

pure val maxBreakGlassMin: int = 15
pure val initial: Emergency = {
  phase: Standby,
  incidentId: 0,
  tier: Tier0CaregiverAnd911,
  executedBaa: false,
  direct911Dialed: false,
  caregiverCriticalAlertSent: false,
  dispatchScope: NoDispatch,
  breakGlassActive: false,
  breakGlassRemainingMin: 0,
  breakGlassReattestations: 0,
  breakGlassHolder: SosPrimaryCaregiver,
  seniorBannerVisible: false,
  reviewPending: false
}

pure def canConfigureSosTier(e: Emergency, tier: SosTier, executedBaa: bool, by: EmergencyActor): bool =
  by == SosPrimaryCaregiver and e.phase != EmergencyActive and
    (tier != e.tier or executedBaa != e.executedBaa)

pure def configureSosTier(e: Emergency, tier: SosTier, executedBaa: bool, by: EmergencyActor): Emergency = {
  ...e,
  tier: tier,
  executedBaa: executedBaa
}

pure def canTriggerSos(e: Emergency, by: EmergencyActor): bool =
  (by == SosSenior or by == SosPrimaryCaregiver) and e.phase != EmergencyActive

pure def sosOpensDialer(e: Emergency, by: EmergencyActor): bool =
  by == SosSenior and e.tier == Tier0CaregiverAnd911

pure def triggerSos(e: Emergency, by: EmergencyActor): Emergency = {
  ...e,
  phase: EmergencyActive,
  incidentId: e.incidentId + 1,
  direct911Dialed: false,
  caregiverCriticalAlertSent: true,
  dispatchScope:
    if (e.tier == Tier1UlDispatch)
      (if (e.executedBaa) FullMedicalProfileWithBaa else MinimalDispatchOnly)
    else NoDispatch,
  breakGlassActive: false,
  breakGlassRemainingMin: 0,
  breakGlassReattestations: 0,
  seniorBannerVisible: true,
  reviewPending: true
}

pure def canDialLocal911Fallback(e: Emergency, by: EmergencyActor): bool =
  by == SosSenior

pure def dialLocal911Fallback(e: Emergency, by: EmergencyActor): Emergency = {
  ...e,
  phase: EmergencyActive,
  incidentId: if (e.phase == EmergencyActive) e.incidentId else e.incidentId + 1,
  caregiverCriticalAlertSent: true,
  seniorBannerVisible: true,
  reviewPending: true
}

pure def canRecord911Dialed(e: Emergency, result: Dial911Result, by: EmergencyActor): bool =
  by == SosSenior and e.phase == EmergencyActive

pure def record911Dialed(e: Emergency, result: Dial911Result, by: EmergencyActor): Emergency = {
  ...e,
  direct911Dialed: e.direct911Dialed or result == DialerOpened
}

pure def stepDialFlagFollowsObservedDialer(before: Emergency, via: str, after: Emergency): bool =
  (after.direct911Dialed and not(before.direct911Dialed)) implies via == "record911Dialed"

pure def alwaysTier1MedicalProfileRequiresExecutedBaa(e: Emergency): bool =
  (e.dispatchScope == FullMedicalProfileWithBaa implies
    e.phase == EmergencyActive and e.tier == Tier1UlDispatch and e.executedBaa) and
  (e.dispatchScope == MinimalDispatchOnly implies
    e.phase == EmergencyActive and e.tier == Tier1UlDispatch and not(e.executedBaa)) and
  (e.phase != EmergencyActive implies e.dispatchScope == NoDispatch)

pure def lawCaregiverGateNeverBlocksSosOr911(e: Emergency): bool =
  (e.phase != EmergencyActive implies canTriggerSos(e, SosSenior)) and
    canDialLocal911Fallback(e, SosSenior)

pure def sometimesTier0SosAndLocal911(e: Emergency): bool =
  e.phase == EmergencyActive and e.tier == Tier0CaregiverAnd911 and e.direct911Dialed

pure def sometimesTier1MinimalDispatchWithoutBaa(e: Emergency): bool =
  e.phase == EmergencyActive and e.dispatchScope == MinimalDispatchOnly

pure def sometimesTier1MedicalProfileWithBaa(e: Emergency): bool =
  e.phase == EmergencyActive and e.dispatchScope == FullMedicalProfileWithBaa
```

## Story: Issue 15-minute Emergency Medical Break-Glass strictly barred from vault and billing

> As an emergency responder or caregiver during an active SOS, I want temporary
> 15-minute read-only access to the senior's emergency medical profile and
> DNR/POLST documents with a loud tablet banner and post-incident review, while
> Password Vault and bill-pay access stay hard-denied.

### Emergency Medical Break-Glass expires at 15 minutes and hard-denies Password Vault and financial actions

Break-glass may be invoked only while `phase == EmergencyActive` by `SosPrimaryCaregiver`, dual-approved `SosConciergeDualApproved`, or `SosEmergencyResponder`, displays a non-suppressible senior banner, and grants a 15-minute read-only lease re-attestable at most once by its holder. `breakGlassAllows` permits only `ReadEmergencyMedicalProfile` and `ReadDnrPolstAndInsurance`, formally hard-denying `AccessPasswordVault` and `ExecuteBillPayOrFinancial` in every reachable and unreachable state. Resolving the emergency revokes break-glass immediately and leaves `reviewPending` active until the primary caregiver logs the 24-hour post-incident review.

```quint
pure def breakGlassAllows(e: Emergency, capability: BreakGlassCapability): bool =
  e.phase == EmergencyActive and e.breakGlassActive and e.breakGlassRemainingMin > 0 and
    (capability == ReadEmergencyMedicalProfile or capability == ReadDnrPolstAndInsurance)

pure def canInvokeMedicalBreakGlass(e: Emergency, by: EmergencyActor): bool =
  e.phase == EmergencyActive and not(e.breakGlassActive) and
    (by == SosPrimaryCaregiver or by == SosConciergeDualApproved or by == SosEmergencyResponder)

pure def invokeMedicalBreakGlass(e: Emergency, by: EmergencyActor): Emergency = {
  ...e,
  breakGlassActive: true,
  breakGlassRemainingMin: maxBreakGlassMin,
  breakGlassReattestations: 0,
  breakGlassHolder: by,
  seniorBannerVisible: true,
  caregiverCriticalAlertSent: true
}

pure def canReattestMedicalBreakGlass(e: Emergency, by: EmergencyActor): bool =
  e.phase == EmergencyActive and e.breakGlassActive and
    e.breakGlassReattestations == 0 and by == e.breakGlassHolder

pure def reattestMedicalBreakGlass(e: Emergency, by: EmergencyActor): Emergency = {
  ...e,
  breakGlassRemainingMin: maxBreakGlassMin,
  breakGlassReattestations: 1
}

pure def canTickBreakGlassClock(e: Emergency, elapsedMin: int, by: EmergencyActor): bool =
  by == SosEnclaveHost and e.breakGlassActive and elapsedMin > 0

pure def tickBreakGlassClock(e: Emergency, elapsedMin: int, by: EmergencyActor): Emergency = {
  val remaining = if (elapsedMin >= e.breakGlassRemainingMin) 0 else e.breakGlassRemainingMin - elapsedMin
  {
    ...e,
    breakGlassRemainingMin: remaining,
    breakGlassActive: remaining > 0
  }
}

pure def canResolveEmergency(e: Emergency, by: EmergencyActor): bool =
  e.phase == EmergencyActive and (by == SosSenior or by == SosPrimaryCaregiver)

pure def resolveEmergency(e: Emergency, by: EmergencyActor): Emergency = {
  ...e,
  phase: EmergencyResolved,
  direct911Dialed: false,
  dispatchScope: NoDispatch,
  breakGlassActive: false,
  breakGlassRemainingMin: 0,
  breakGlassReattestations: 0,
  seniorBannerVisible: false
}

pure def canCompleteIncidentReview(e: Emergency, by: EmergencyActor): bool =
  by == SosPrimaryCaregiver and e.phase == EmergencyResolved and e.reviewPending

pure def completeIncidentReview(e: Emergency, by: EmergencyActor): Emergency = {
  ...e,
  reviewPending: false
}

pure def alwaysEmergencyBreakGlassBoundedAt15Min(e: Emergency): bool =
  e.incidentId >= 0 and e.breakGlassRemainingMin >= 0 and e.breakGlassRemainingMin <= maxBreakGlassMin and
    e.breakGlassReattestations >= 0 and e.breakGlassReattestations <= 1 and
    (e.breakGlassActive implies
      e.phase == EmergencyActive and e.breakGlassRemainingMin > 0 and
        e.seniorBannerVisible and e.caregiverCriticalAlertSent) and
    (not(e.breakGlassActive) implies e.breakGlassRemainingMin == 0)

pure def alwaysEmergencyBreakGlassDeniedOnVaultAndBilling(e: Emergency): bool =
  not(breakGlassAllows(e, AccessPasswordVault)) and
    not(breakGlassAllows(e, ExecuteBillPayOrFinancial))

pure def stepIncidentMonotonicAndResolveRevokesBreakGlass(before: Emergency, via: str, after: Emergency): bool =
  after.incidentId >= before.incidentId and
    (via == "resolveEmergency" implies
      not(after.breakGlassActive) and after.breakGlassRemainingMin == 0 and after.dispatchScope == NoDispatch)

pure def lawBreakGlassExpiresAt15Minutes(e: Emergency): bool =
  (e.phase == EmergencyActive and e.breakGlassActive and e.breakGlassRemainingMin <= maxBreakGlassMin) implies
    not(tickBreakGlassClock(e, maxBreakGlassMin, SosEnclaveHost).breakGlassActive)

pure def lawHardDenyVaultAndBillingEvenDuringBreakGlass(e: Emergency): bool =
  not(breakGlassAllows(e, AccessPasswordVault)) and
    not(breakGlassAllows(e, ExecuteBillPayOrFinancial))

pure def sometimesMedicalBreakGlassActiveAndScoped(e: Emergency): bool =
  breakGlassAllows(e, ReadEmergencyMedicalProfile) and not(breakGlassAllows(e, AccessPasswordVault))

pure def sometimesEmergencyResolvedAndReviewed(e: Emergency): bool =
  e.phase == EmergencyResolved and not(e.reviewPending) and e.incidentId >= 1

pure val elapsedMinValues = Set(0, 5, 10, 15, 20)
pure val eValues = Set(
  initial,
  triggerSos(initial, SosSenior),
  invokeMedicalBreakGlass(triggerSos(initial, SosSenior), SosEmergencyResponder)
)
pure val eval_witness_sometimesTier0SosAndLocal911 = (
  ("triggerSos", SosSenior),
  ("record911Dialed", DialerOpened, SosSenior)
)
pure val eval_witness_sometimesTier1MinimalDispatchWithoutBaa = (
  ("configureSosTier", Tier1UlDispatch, false, SosPrimaryCaregiver),
  ("triggerSos", SosSenior)
)
pure val eval_witness_sometimesTier1MedicalProfileWithBaa = (
  ("configureSosTier", Tier1UlDispatch, true, SosPrimaryCaregiver),
  ("triggerSos", SosSenior)
)
pure val eval_witness_sometimesMedicalBreakGlassActiveAndScoped = (
  ("triggerSos", SosSenior),
  ("invokeMedicalBreakGlass", SosEmergencyResponder)
)
pure val eval_witness_sometimesEmergencyResolvedAndReviewed = (
  ("triggerSos", SosSenior),
  ("invokeMedicalBreakGlass", SosPrimaryCaregiver),
  ("reattestMedicalBreakGlass", SosPrimaryCaregiver),
  ("tickBreakGlassClock", 15, SosEnclaveHost),
  ("resolveEmergency", SosPrimaryCaregiver),
  ("completeIncidentReview", SosPrimaryCaregiver)
)
pure val eval_witness_canDialLocal911Fallback =
  ("dialLocal911Fallback", SosSenior)
```
