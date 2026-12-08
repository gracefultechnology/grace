# ZoneTwoAllowRule

A per-vendor non-PHI allowlist entry for Grace's fail-closed Zone-2 scrubbing
boundary, declared as an instance in `spec/platform/zoneTwoBoundary.md`
(`import zoneTwoRule.* from "../kinds/zoneTwoRule"`). Generation checks every
instance against the Zone-2 vendor allowlist, non-PHI exclusion rules, and
broker ownership before emitting code.

## A Zone-2 allowlist rule

### A Zone-2 allowlist rule binds one vendor, one non-PHI field kind and its owning broker

```quint
import machine.* from "../machine"
type ZoneTwoAllowRule = {
  vendor: str,
  fieldKind: str,
  actor: str,
  isPhi: bool,
  opaqueOnly: bool,
  machine: MachineRef
}
```

### Every Zone-2 rule names a known Zone-2 vendor

```quint
pure def wfKnownVendor(r: ZoneTwoAllowRule): Set[str] =
  if (Set("StripeVendor", "PlaidVendor", "InstacartVendor", "MealMeVendor", "UberGuestVendor", "GooglePlacesVendor", "ApnsFcmVendor").contains(r.vendor)) Set()
  else Set(r.vendor)
```

### Every Zone-2 rule targets a boundary machine with dispatchZoneTwo and a known actor

```quint
pure def wfKnownMachineAndActor(r: ZoneTwoAllowRule): Set[(str, str)] =
  if (r.machine.steps.contains("dispatchZoneTwo") and r.machine.senders.contains(r.actor)) Set()
  else Set((r.machine.spec, r.actor))
```

### No Zone-2 allowlist rule may permit PHI, secret credentials, or unlisted fields

```quint
pure def wfNeverAllowsPhi(r: ZoneTwoAllowRule): Set[(str, str)] =
  if (r.isPhi or Set(
    "MedicalDiagnosisField",
    "MedicationNameField",
    "ClinicSpecialtyField",
    "ClinicalNoteField",
    "CardPanField",
    "MealMeApiKeyField",
    "MealMeWebhookSecretField",
    "VaultCredentialField",
    "UnlistedCustomField"
  ).contains(r.fieldKind))
    Set((r.vendor, r.fieldKind))
  else Set()
```

### Every Zone-2 rule names the broker actor that owns its vendor

```quint
pure def wfActorMatchesVendor(r: ZoneTwoAllowRule): Set[(str, str)] =
  if ((r.vendor == "StripeVendor" or r.vendor == "PlaidVendor") and r.actor == "BillingBroker") Set()
  else if ((r.vendor == "InstacartVendor" or r.vendor == "MealMeVendor" or r.vendor == "UberGuestVendor" or r.vendor == "GooglePlacesVendor") and r.actor == "ConciergeBroker") Set()
  else if (r.vendor == "ApnsFcmVendor" and r.actor == "PushBroker") Set()
  else Set((r.vendor, r.actor))
```

### Stripe and APNs/FCM allowlist rules accept strictly opaque non-PHI fields only

```quint
pure def wfOpaqueVendorsStrict(r: ZoneTwoAllowRule): Set[(str, str)] =
  if (r.vendor == "StripeVendor") (
    if (r.opaqueOnly and Set("OpaqueHouseholdIdField", "GenericPlanCodeField").contains(r.fieldKind)) Set()
    else Set((r.vendor, r.fieldKind))
  )
  else if (r.vendor == "ApnsFcmVendor") (
    if (r.opaqueOnly and Set("OpaqueEventIdField", "GenericPushCategoryField").contains(r.fieldKind)) Set()
    else Set((r.vendor, r.fieldKind))
  )
  else Set()
```

### No two Zone-2 allowlist rules declare the same vendor and field kind

```quint
pure def wfAllDistinct(rules: List[ZoneTwoAllowRule]): Set[(str, str)] =
  rules.indices().filter(i => rules.indices().exists(j => i != j and rules.nth(i).vendor == rules.nth(j).vendor and rules.nth(i).fieldKind == rules.nth(j).fieldKind)).map(i => (rules.nth(i).vendor, rules.nth(i).fieldKind))
```
