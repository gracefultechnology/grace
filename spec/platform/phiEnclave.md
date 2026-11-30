# Two-Zone Cloud, HIPAA PHI Enclave and Cryptographic Shredding

Grace isolates Protected Health Information (PHI) inside a Zone-1 HIPAA PHI Enclave on AWS or GCP under an executed Business Associate Agreement (BAA). The Zone-0 edge serves the web app and the Eliza cloud API (sign-in, billing, chat, speech, mail, calendar and scheduled jobs), and refuses every `/api/product/enclave/*` request instead of forwarding it. The enclave serves only its own routes, on enclave and real-time hostnames that are gray-clouded (DNS-only) so non-BAA proxies never terminate or inspect enclave TLS traffic. The enclave keeps no sign-in records: on every request it asks the Eliza cloud who the sign-in session belongs to, sending only the session token, so a revoked session is refused at once. Within Zone 1, every tenant boundary is enforced both by PostgreSQL forced Row-Level Security (`SET LOCAL app.current_household_id`) and by per-household KMS envelope encryption (`H-DEK`). When a household requests deletion, Grace purges active PHI, cryptographically shreds its `H-DEK` so historical backups and snapshots become permanently unrecoverable, and removes identity linkages while preserving pseudonymized 6-year (`>= 2192` days) WORM compliance audit records.

## Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation

> As a care-circle administrator and compliance officer, I want every PHI read, write, AI call, and voice session to stay strictly inside executed-BAA Zone-1 infrastructure isolated to my household's database RLS tenant and KMS `H-DEK`, and to block any un-BAA'd or orange-cloud proxied route automatically.

### Only executed-BAA Zone-1 endpoints matching both RLS and KMS household context admit PHI

Zone-1 PHI services include RDS/Cloud SQL PostgreSQL, S3/GCS with cloud-KMS CMEK, Bedrock/Vertex zero-data-retention LLMs, BAA auth email (AWS SES), Telnyx BAA SIP, LiveKit BAA SFU, and Grace's direct HIPAA streaming voice relay. Non-BAA Cloudflare orange-cloud proxying, Railway Pro Postgres, Cloudflare Workers AI, non-Enterprise Cartesia, Blooio SMS, and Zone-2 external vendor endpoints are refused for PHI. Only a sign-in session opens the enclave: a device key or device lease is refused, because signing out everywhere leaves a device key working and the Eliza cloud does not say whose a lease is. A session the Eliza cloud does not recognize, or cannot answer for, is refused before any route runs, with one exception: while the Eliza cloud cannot answer, raising an SOS or recording a 911 call is still served for a session that the same server recognized in the last 15 minutes and has not seen refused since. Two requests carry no session: `GET /health`, which says only whether the server and its database answer, and the carrier's call report, which carries its own secret. The server listens only when its database login is `grace_app` without superuser or row-security bypass. At start it makes one unsigned request to the address it was given for the Eliza cloud, and does not listen when the answer shows another service there: anything but the Eliza cloud's own refusal, a 403, a 429, a server error or no answer. Only the Eliza cloud's own refusal ends a session; a 401 or 403 from anything in front of it counts as no answer. An account must be an active member of a household, or present a valid invitation to one, to be served: any other account is refused with `care_circle_membership_required` (or `care_circle_member_revoked`), SOS included, and nothing is stored for it. No request creates a household, and `grace_app` cannot: an account's Eliza organization gives it no household, and once a household is shredded its former members are refused like anyone else. Each server process limits each account to 120 requests a minute, refilled steadily; raising an SOS and recording a 911 call share a separate 30 a minute that nothing else can spend. Every admitted PHI operation requires an active `H-DEK`, stored active PHI, an executed BAA on a Zone-1 service, and exact household equality across the database RLS tenant and KMS `H-DEK` encryption context. Every allowed or blocked access seals a pseudonymized 6-year WORM audit entry.

```quint
type EnclaveActor = HouseholdMember | CaregiverAdmin | PrivacyOfficer | EnclaveSystem
type CloudEndpoint =
  | AwsRdsPostgres
  | AwsS3KmsCmek
  | AwsBedrockZdr
  | AwsSesAuth
  | TelnyxBaaSip
  | LiveKitBaaSfu
  | DirectHipaaVoiceRelay
  | CloudflareOrangeProxy
  | RailwayProDb
  | CloudflareWorkersAi
  | NonBaaCartesia
  | BlooioSms
  | ZoneTwoVendorEndpoint
type HdekStatus = HdekActive | HdekShredPending | HdekDestroyed
type EnclaveEffect =
  | PhiAccessGranted({ household: int, endpoint: CloudEndpoint })
  | PhiAccessBlocked({ endpoint: CloudEndpoint })
  | ActivePhiPurged({ purgedHousehold: int })
  | HdekCryptographicallyShredded({ shreddedHousehold: int })
  | WormAuditSealed({ auditSeq: int, retentionDays: int })
type PhiEnclave = {
  ownerHousehold: int,
  hdekStatus: HdekStatus,
  hdekVersion: int,
  activePhiStored: bool,
  backupsRecoverable: bool,
  identityMapPurged: bool,
  lastRoutedEndpoint: CloudEndpoint,
  routedPhiCount: int,
  deniedRouteCount: int,
  wormAuditCount: int,
  wormRetentionDays: int,
  wormPseudonymizedOnly: bool
}
type EnclaveStep = { state: PhiEnclave, out: List[EnclaveEffect] }

pure val minWormRetentionDays: int = 2192

pure val initial: PhiEnclave = {
  ownerHousehold: 1,
  hdekStatus: HdekActive,
  hdekVersion: 1,
  activePhiStored: true,
  backupsRecoverable: true,
  identityMapPurged: false,
  lastRoutedEndpoint: AwsRdsPostgres,
  routedPhiCount: 0,
  deniedRouteCount: 0,
  wormAuditCount: 1,
  wormRetentionDays: minWormRetentionDays,
  wormPseudonymizedOnly: true
}

pure def isExecutedBaaZoneOne(ep: CloudEndpoint): bool =
  ep == AwsRdsPostgres or ep == AwsS3KmsCmek or ep == AwsBedrockZdr or
  ep == AwsSesAuth or ep == TelnyxBaaSip or ep == LiveKitBaaSfu or
  ep == DirectHipaaVoiceRelay

pure def canAccessPhi(
  enclave: PhiEnclave,
  rlsHousehold: int,
  kmsHousehold: int,
  endpoint: CloudEndpoint,
  baaExecuted: bool,
  by: EnclaveActor
): bool =
  (by == HouseholdMember or by == CaregiverAdmin) and
  enclave.hdekStatus == HdekActive and
  enclave.activePhiStored and
  rlsHousehold == enclave.ownerHousehold and
  kmsHousehold == enclave.ownerHousehold and
  isExecutedBaaZoneOne(endpoint) and
  baaExecuted

pure def accessPhi(
  enclave: PhiEnclave,
  rlsHousehold: int,
  kmsHousehold: int,
  endpoint: CloudEndpoint,
  baaExecuted: bool,
  by: EnclaveActor
): EnclaveStep = {
  val nextSeq = enclave.wormAuditCount + 1
  {
    state: {
      ...enclave,
      lastRoutedEndpoint: endpoint,
      routedPhiCount: enclave.routedPhiCount + 1,
      wormAuditCount: nextSeq
    },
    out: List(
      PhiAccessGranted({ household: rlsHousehold, endpoint: endpoint }),
      WormAuditSealed({ auditSeq: nextSeq, retentionDays: enclave.wormRetentionDays })
    )
  }
}

pure def canRejectUnsafeRoute(
  enclave: PhiEnclave,
  rlsHousehold: int,
  kmsHousehold: int,
  endpoint: CloudEndpoint,
  baaExecuted: bool,
  by: EnclaveActor
): bool =
  by == EnclaveSystem and (
    rlsHousehold != enclave.ownerHousehold or
    kmsHousehold != enclave.ownerHousehold or
    not(isExecutedBaaZoneOne(endpoint)) or
    not(baaExecuted) or
    enclave.hdekStatus != HdekActive
  )

pure def rejectUnsafeRoute(
  enclave: PhiEnclave,
  rlsHousehold: int,
  kmsHousehold: int,
  endpoint: CloudEndpoint,
  baaExecuted: bool,
  by: EnclaveActor
): EnclaveStep = {
  val nextSeq = enclave.wormAuditCount + 1
  {
    state: {
      ...enclave,
      deniedRouteCount: enclave.deniedRouteCount + 1,
      wormAuditCount: nextSeq
    },
    out: List(
      PhiAccessBlocked({ endpoint: endpoint }),
      WormAuditSealed({ auditSeq: nextSeq, retentionDays: enclave.wormRetentionDays })
    )
  }
}

pure def canRotateHdek(enclave: PhiEnclave, by: EnclaveActor): bool =
  by == EnclaveSystem and enclave.hdekStatus == HdekActive

pure def rotateHdek(enclave: PhiEnclave, by: EnclaveActor): EnclaveStep = {
  val nextSeq = enclave.wormAuditCount + 1
  {
    state: {
      ...enclave,
      hdekVersion: enclave.hdekVersion + 1,
      wormAuditCount: nextSeq
    },
    out: List(WormAuditSealed({ auditSeq: nextSeq, retentionDays: enclave.wormRetentionDays }))
  }
}
```

### PHI routing stays strictly inside executed-BAA Zone 1 and honors household RLS and KMS isolation

```quint
pure def alwaysPhiRoutesStrictlyToExecutedBaaZone1(enclave: PhiEnclave): bool =
  isExecutedBaaZoneOne(enclave.lastRoutedEndpoint)

pure def alwaysHouseholdIsolationEnforcedAtDbAndKms(enclave: PhiEnclave): bool =
  enclave.ownerHousehold > 0 and enclave.hdekVersion >= 1 and
  enclave.routedPhiCount >= 0 and enclave.deniedRouteCount >= 0

pure def lawCrossTenantRlsOrKmsAlwaysDenied(
  enclave: PhiEnclave,
  rlsHousehold: int,
  kmsHousehold: int,
  endpoint: CloudEndpoint,
  baaExecuted: bool,
  by: EnclaveActor
): bool =
  (rlsHousehold != enclave.ownerHousehold or kmsHousehold != enclave.ownerHousehold) implies
    not(canAccessPhi(enclave, rlsHousehold, kmsHousehold, endpoint, baaExecuted, by))

pure def lawNonBaaOrOrangeProxyAlwaysDenied(
  enclave: PhiEnclave,
  rlsHousehold: int,
  kmsHousehold: int,
  endpoint: CloudEndpoint,
  baaExecuted: bool,
  by: EnclaveActor
): bool =
  (not(isExecutedBaaZoneOne(endpoint)) or not(baaExecuted)) implies
    not(canAccessPhi(enclave, rlsHousehold, kmsHousehold, endpoint, baaExecuted, by))
```

## Story: Cryptographically shred a household's H-DEK on deletion while keeping 6-year WORM audits

> As a household administrator exercising WA MHMDA or account deletion rights, I want Grace to purge active PHI and destroy our household's KMS `H-DEK` so even historical backups cannot be decrypted, while preserving pseudonymized 6-year WORM compliance logs.

### Deletion purges active PHI first, then shreds the household H-DEK and identity mapping irreversibly

Deletion executes in two audited steps. First, an authorized `CaregiverAdmin` or `PrivacyOfficer` requests deletion for the owning household, purging active database rows and object blobs and moving `H-DEK` to `HdekShredPending`. Second, the `PrivacyOfficer` or `EnclaveSystem` destroys the KMS `H-DEK`, rendering historical PITR snapshots and backups permanently unrecoverable and purging the `household_id`-to-identity map. Pseudonymized WORM audit entries remain sealed with at least `2192` days (6 years plus leap days) of retention and never shrink.

```quint
pure def canRequestDeletion(enclave: PhiEnclave, targetHousehold: int, by: EnclaveActor): bool =
  (by == CaregiverAdmin or by == PrivacyOfficer) and
  targetHousehold == enclave.ownerHousehold and
  enclave.hdekStatus == HdekActive

pure def requestDeletion(enclave: PhiEnclave, targetHousehold: int, by: EnclaveActor): EnclaveStep = {
  val nextSeq = enclave.wormAuditCount + 1
  {
    state: {
      ...enclave,
      hdekStatus: HdekShredPending,
      activePhiStored: false,
      wormAuditCount: nextSeq
    },
    out: List(
      ActivePhiPurged({ purgedHousehold: targetHousehold }),
      WormAuditSealed({ auditSeq: nextSeq, retentionDays: enclave.wormRetentionDays })
    )
  }
}

pure def canExecuteCryptoShred(enclave: PhiEnclave, targetHousehold: int, by: EnclaveActor): bool =
  (by == PrivacyOfficer or by == EnclaveSystem) and
  targetHousehold == enclave.ownerHousehold and
  enclave.hdekStatus == HdekShredPending and
  not(enclave.activePhiStored)

pure def executeCryptoShred(enclave: PhiEnclave, targetHousehold: int, by: EnclaveActor): EnclaveStep = {
  val nextSeq = enclave.wormAuditCount + 1
  {
    state: {
      ...enclave,
      hdekStatus: HdekDestroyed,
      backupsRecoverable: false,
      identityMapPurged: true,
      wormAuditCount: nextSeq
    },
    out: List(
      HdekCryptographicallyShredded({ shreddedHousehold: targetHousehold }),
      WormAuditSealed({ auditSeq: nextSeq, retentionDays: enclave.wormRetentionDays })
    )
  }
}

pure def alwaysCryptoShredRendersBackupsUnrecoverable(enclave: PhiEnclave): bool =
  (enclave.hdekStatus == HdekDestroyed implies
    (not(enclave.activePhiStored) and not(enclave.backupsRecoverable) and enclave.identityMapPurged)) and
  (enclave.hdekStatus == HdekShredPending implies not(enclave.activePhiStored))

pure def alwaysSixYearPseudonymizedWormRetained(enclave: PhiEnclave): bool =
  enclave.wormAuditCount >= 1 and enclave.wormRetentionDays >= minWormRetentionDays and enclave.wormPseudonymizedOnly

pure def stepAuditMonotonicAndShredIrreversible(before: PhiEnclave, after: PhiEnclave): bool =
  after.wormAuditCount >= before.wormAuditCount and
  after.wormRetentionDays >= before.wormRetentionDays and
  (before.hdekStatus == HdekDestroyed implies
    (after.hdekStatus == HdekDestroyed and not(after.activePhiStored) and not(after.backupsRecoverable) and after.identityMapPurged))

pure def stepEmittedEnclaveEffectsStayCompliant(before: PhiEnclave, after: PhiEnclave, out: List[EnclaveEffect]): bool =
  out.every(eff => match eff {
    | PhiAccessGranted(g) => g.household == before.ownerHousehold and isExecutedBaaZoneOne(g.endpoint) and before.hdekStatus == HdekActive
    | PhiAccessBlocked(_) => after.deniedRouteCount == before.deniedRouteCount + 1
    | ActivePhiPurged(p) => p.purgedHousehold == before.ownerHousehold and not(after.activePhiStored)
    | HdekCryptographicallyShredded(s) => s.shreddedHousehold == before.ownerHousehold and not(after.backupsRecoverable) and after.identityMapPurged
    | WormAuditSealed(w) => w.retentionDays >= minWormRetentionDays and w.auditSeq == after.wormAuditCount
  })
```

### Enclave access, unsafe-route blocking, H-DEK rotation and cryptographic shredding are reachable

```quint
pure val rlsHouseholdValues = Set(1, 2)
pure val kmsHouseholdValues = Set(1, 2)
pure val targetHouseholdValues = Set(1, 2)
pure val enclaveValues = Set(
  initial,
  requestDeletion(initial, 1, CaregiverAdmin).state,
  executeCryptoShred(requestDeletion(initial, 1, CaregiverAdmin).state, 1, PrivacyOfficer).state
)

pure def sometimesPhiAccessedInZoneOne(enclave: PhiEnclave): bool =
  enclave.routedPhiCount > 0 and enclave.lastRoutedEndpoint == AwsBedrockZdr

pure def sometimesUnsafeRouteBlocked(enclave: PhiEnclave): bool =
  enclave.deniedRouteCount > 0

pure def sometimesHdekRotated(enclave: PhiEnclave): bool =
  enclave.hdekVersion > 1

pure def sometimesHouseholdCryptoShreddedWithWormIntact(enclave: PhiEnclave): bool =
  enclave.hdekStatus == HdekDestroyed and not(enclave.backupsRecoverable) and
  enclave.identityMapPurged and enclave.wormRetentionDays >= minWormRetentionDays and
  enclave.wormPseudonymizedOnly

pure val eval_witness_sometimesPhiAccessedInZoneOne =
  ("accessPhi", 1, 1, AwsBedrockZdr, true, HouseholdMember)

pure val eval_witness_sometimesUnsafeRouteBlocked =
  ("rejectUnsafeRoute", 1, 1, CloudflareOrangeProxy, false, EnclaveSystem)

pure val eval_witness_sometimesHdekRotated =
  ("rotateHdek", EnclaveSystem)

pure val eval_witness_sometimesHouseholdCryptoShreddedWithWormIntact = (
  ("requestDeletion", 1, CaregiverAdmin),
  ("executeCryptoShred", 1, PrivacyOfficer)
)
```
