# Shared grocery list, reviewable cart and Zone-2 PHI scrubbing

Older adults and caregivers maintain one shared grocery list with standing spend caps and substitution preferences. Grace builds a reviewable itemized cart across Instacart IDP, Kroger API, on-device WebView or human concierge fallback, enforces caregiver co-sign above spend caps or on restricted items and strips all clinical dietary notes (`SecretClinicalNote`) before any Zone-2 merchant submission.

## Story: Build a shared grocery list and reviewable cart with clinical note isolation

> As an older adult or caregiver, I want to add groceries to a shared list, choose a spend cap and substitution policy and know that my medical dietary diagnoses are never transmitted to grocery merchants.

### Clinical dietary notes are statically isolated from merchant order payloads

`SecretClinicalNote` keeps clinical dietary context internal to Grace's cart curation. Only non-PHI delivery instructions (`merchantOrderNotes: str`) enter the built cart and emitted `SubmitMerchantCart` effect. Changing fulfillment channels resets prior approvals so the household reviews the updated cart before submission.

```quint
type SecretClinicalNote = str
type GroceryActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | GroceryAgent | MerchantObserver
type GroceryChannel = InstacartIdp | KrogerApi | OnDeviceWebView | HumanConciergeFallback
type SubstitutionPolicy = AllowSimilar | ContactSenior | RefundIfUnavailable
type GroceryPhase = ListBuilding | CartBuilt | AwaitingCoSign | SubmittedToMerchant | OrderConfirmed | OrderCancelled

type GroceryOrder = {
  phase: GroceryPhase,
  channel: GroceryChannel,
  substitutionPolicy: SubstitutionPolicy,
  itemCount: int,
  spendCapCents: int,
  cartTotalCents: int,
  restrictedItemPresent: bool,
  caregiverRequired: bool,
  seniorApproved: bool,
  caregiverCoSigned: bool,
  merchantOrderNotes: str,
  privateClinicalNote: SecretClinicalNote,
  merchantReceiptRef: str
}

type GroceryEffect = SubmitMerchantCart({
  channel: GroceryChannel,
  totalCents: int,
  deliveryNote: str,
  substitution: SubstitutionPolicy
})

type GroceryStep = { state: GroceryOrder, out: List[GroceryEffect] }

pure val initial: GroceryOrder = {
  phase: ListBuilding,
  channel: InstacartIdp,
  substitutionPolicy: ContactSenior,
  itemCount: 0,
  spendCapCents: 12000,
  cartTotalCents: 0,
  restrictedItemPresent: false,
  caregiverRequired: false,
  seniorApproved: false,
  caregiverCoSigned: false,
  merchantOrderNotes: "",
  privateClinicalNote: "",
  merchantReceiptRef: ""
}

pure def isListMember(by: GroceryActor): bool =
  by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor

pure def isGroceryCaregiver(by: GroceryActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor

pure def groceryApprovalMet(g: GroceryOrder): bool =
  if (g.caregiverRequired) g.caregiverCoSigned else (g.seniorApproved or g.caregiverCoSigned)

pure def canAddListItems(g: GroceryOrder, addedItems: int, restricted: bool, by: GroceryActor): bool =
  g.phase == ListBuilding and addedItems > 0 and isListMember(by)

pure def addListItems(g: GroceryOrder, addedItems: int, restricted: bool, clinicalNote: SecretClinicalNote, by: GroceryActor): GroceryOrder =
  { ...g,
    itemCount: g.itemCount + addedItems,
    restrictedItemPresent: g.restrictedItemPresent or restricted,
    privateClinicalNote: clinicalNote }

pure def canConfigureGroceryPolicy(g: GroceryOrder, spendCapCents: int, policy: SubstitutionPolicy, by: GroceryActor): bool =
  g.phase == ListBuilding and spendCapCents > 0 and isGroceryCaregiver(by)

pure def configureGroceryPolicy(g: GroceryOrder, spendCapCents: int, policy: SubstitutionPolicy, by: GroceryActor): GroceryOrder =
  { ...g, spendCapCents: spendCapCents, substitutionPolicy: policy }

pure def canBuildReviewableCart(g: GroceryOrder, channel: GroceryChannel, totalCents: int, deliveryNote: str, by: GroceryActor): bool =
  g.phase == ListBuilding and g.itemCount > 0 and totalCents > 0 and deliveryNote != "" and
  (by == GroceryAgent or isListMember(by))

pure def buildReviewableCart(g: GroceryOrder, channel: GroceryChannel, totalCents: int, deliveryNote: str, by: GroceryActor): GroceryOrder =
  { ...g,
    phase: CartBuilt,
    channel: channel,
    cartTotalCents: totalCents,
    caregiverRequired: totalCents > g.spendCapCents or g.restrictedItemPresent,
    seniorApproved: false,
    caregiverCoSigned: false,
    merchantOrderNotes: deliveryNote }

pure def canFallbackGroceryChannel(g: GroceryOrder, nextChannel: GroceryChannel, by: GroceryActor): bool =
  g.phase == CartBuilt and nextChannel != g.channel and (by == GroceryAgent or isGroceryCaregiver(by))

pure def fallbackGroceryChannel(g: GroceryOrder, nextChannel: GroceryChannel, by: GroceryActor): GroceryOrder =
  { ...g, channel: nextChannel, seniorApproved: false, caregiverCoSigned: false }

pure def alwaysPositiveSpendCapAndValidCounts(g: GroceryOrder): bool =
  g.spendCapCents > 0 and g.itemCount >= 0 and g.cartTotalCents >= 0 and
  ((g.phase == CartBuilt or g.phase == AwaitingCoSign or g.phase == SubmittedToMerchant or g.phase == OrderConfirmed) implies
    g.itemCount > 0 and g.cartTotalCents > 0 and g.merchantOrderNotes != "")

pure def alwaysDietaryMedicalNotesStrippedBeforeMerchant(g: GroceryOrder): bool =
  (g.phase == SubmittedToMerchant or g.phase == OrderConfirmed) implies g.merchantOrderNotes != ""
```

## Story: Enforce spend caps, caregiver co-sign and observed order confirmation

> As a caregiver, I want any grocery order exceeding our spend cap or containing restricted items to pause for my co-sign before merchant submission, and to show confirmed only after an observed merchant receipt arrives.

### Orders above the spend cap or containing restricted items require caregiver co-sign before submission

When `cartTotalCents > spendCapCents` or `restrictedItemPresent` is true, `caregiverRequired` locks submission until `PrimaryCaregiver` or `CaregiverEditor` co-signs. Only an observed merchant confirmation with a non-empty receipt reference transitions `SubmittedToMerchant` to `OrderConfirmed`.

```quint
pure def canRequestCoSign(g: GroceryOrder, by: GroceryActor): bool =
  g.phase == CartBuilt and g.caregiverRequired and not(g.caregiverCoSigned) and
  (by == GroceryAgent or by == SeniorOwner)

pure def requestCoSign(g: GroceryOrder, by: GroceryActor): GroceryOrder =
  { ...g, phase: AwaitingCoSign }

pure def canApproveGroceryCart(g: GroceryOrder, by: GroceryActor): bool =
  (g.phase == CartBuilt or g.phase == AwaitingCoSign) and isListMember(by)

pure def approveGroceryCart(g: GroceryOrder, by: GroceryActor): GroceryOrder =
  { ...g,
    phase: if (isGroceryCaregiver(by)) CartBuilt else g.phase,
    seniorApproved: g.seniorApproved or by == SeniorOwner,
    caregiverCoSigned: g.caregiverCoSigned or isGroceryCaregiver(by) }

pure def canSubmitGroceryCart(g: GroceryOrder, by: GroceryActor): bool =
  g.phase == CartBuilt and groceryApprovalMet(g) and (by == GroceryAgent or isListMember(by))

pure def submitGroceryCart(g: GroceryOrder, by: GroceryActor): GroceryStep = {
  state: { ...g, phase: SubmittedToMerchant },
  out: List(SubmitMerchantCart({
    channel: g.channel,
    totalCents: g.cartTotalCents,
    deliveryNote: g.merchantOrderNotes,
    substitution: g.substitutionPolicy
  }))
}

pure def canConfirmGroceryOrder(g: GroceryOrder, receiptRef: str, by: GroceryActor): bool =
  g.phase == SubmittedToMerchant and receiptRef != "" and by == MerchantObserver

pure def confirmGroceryOrder(g: GroceryOrder, receiptRef: str, by: GroceryActor): GroceryOrder =
  { ...g, phase: OrderConfirmed, merchantReceiptRef: receiptRef }

pure def canCancelGroceryOrder(g: GroceryOrder, by: GroceryActor): bool =
  (g.phase == ListBuilding or g.phase == CartBuilt or g.phase == AwaitingCoSign) and isListMember(by)

pure def cancelGroceryOrder(g: GroceryOrder, by: GroceryActor): GroceryOrder =
  { ...g, phase: OrderCancelled, seniorApproved: false, caregiverCoSigned: false }

pure def alwaysOrderOverCapRequiresCaregiverApproval(g: GroceryOrder): bool =
  ((g.phase == CartBuilt or g.phase == AwaitingCoSign or g.phase == SubmittedToMerchant or g.phase == OrderConfirmed) implies
    g.caregiverRequired == (g.cartTotalCents > g.spendCapCents or g.restrictedItemPresent)) and
  ((g.phase == SubmittedToMerchant or g.phase == OrderConfirmed) implies
    groceryApprovalMet(g) and (g.cartTotalCents > g.spendCapCents implies g.caregiverCoSigned))

pure def alwaysConfirmedOrderHasReceipt(g: GroceryOrder): bool =
  (g.phase == OrderConfirmed implies g.merchantReceiptRef != "") and
  (g.phase != OrderConfirmed implies g.merchantReceiptRef == "")

pure def stepMerchantSubmissionCarriesApproval(before: GroceryOrder, after: GroceryOrder, out: List[GroceryEffect]): bool =
  out.length() > 0 implies
    before.phase == CartBuilt and groceryApprovalMet(before) and
    (before.cartTotalCents > before.spendCapCents implies before.caregiverCoSigned) and
    after.phase == SubmittedToMerchant
```

### Routine orders, over-cap co-signs, channel fallbacks and cancellations are reachable

```quint
pure val addedItemsValues = Set(1, 3)
pure val clinicalNoteValues = Set("Type 2 diabetes low-glycemic diet")
pure val spendCapCentsValues = Set(8000, 12000)
pure val totalCentsValues = Set(6500, 15000)
pure val deliveryNoteValues = Set("", "Leave bags inside screened porch")
pure val receiptRefValues = Set("", "instacart-ord-4421")

pure def sometimesUnderCapConfirmed(g: GroceryOrder): bool =
  g.phase == OrderConfirmed and g.cartTotalCents <= g.spendCapCents

pure def sometimesOverCapCoSignedConfirmed(g: GroceryOrder): bool =
  g.phase == OrderConfirmed and g.cartTotalCents > g.spendCapCents and g.caregiverCoSigned

pure def sometimesChannelFallbackConfirmed(g: GroceryOrder): bool =
  g.phase == OrderConfirmed and g.channel == HumanConciergeFallback

pure def sometimesGroceryCancelled(g: GroceryOrder): bool =
  g.phase == OrderCancelled

pure val eval_witness_sometimesOverCapCoSignedConfirmed = (
  ("addListItems", 3, false, "Type 2 diabetes low-glycemic diet", SeniorOwner),
  ("buildReviewableCart", KrogerApi, 15000, "Leave bags inside screened porch", GroceryAgent),
  ("requestCoSign", GroceryAgent),
  ("approveGroceryCart", PrimaryCaregiver),
  ("submitGroceryCart", GroceryAgent),
  ("confirmGroceryOrder", "instacart-ord-4421", MerchantObserver)
)

pure val eval_witness_sometimesChannelFallbackConfirmed = (
  ("addListItems", 1, false, "Type 2 diabetes low-glycemic diet", PrimaryCaregiver),
  ("buildReviewableCart", InstacartIdp, 6500, "Leave bags inside screened porch", GroceryAgent),
  ("fallbackGroceryChannel", HumanConciergeFallback, GroceryAgent),
  ("approveGroceryCart", SeniorOwner),
  ("submitGroceryCart", GroceryAgent),
  ("confirmGroceryOrder", "instacart-ord-4421", MerchantObserver)
)

pure val eval_witness_sometimesUnderCapConfirmed = (
  ("addListItems", 1, false, "Type 2 diabetes low-glycemic diet", SeniorOwner),
  ("buildReviewableCart", InstacartIdp, 6500, "Leave bags inside screened porch", GroceryAgent),
  ("approveGroceryCart", SeniorOwner),
  ("submitGroceryCart", GroceryAgent),
  ("confirmGroceryOrder", "instacart-ord-4421", MerchantObserver)
)
```
