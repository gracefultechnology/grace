# Immutable HIPAA and SOC 2 Audit Log

Every sensitive action across Grace—PHI reads, Password Vault custody changes, remote screen sessions, outbound voice calls, SOS triggers, medical break-glass invocations, and authentication events—emits an append-only, hash-chained audit record inside the HIPAA PHI Enclave. Hourly Merkle roots seal batches into an immutable 6-year WORM archive (`>= 2,192` days including leap days), while static secret taint isolation ensures raw PHI or credentials never enter public audit entries.

## Story: Append tamper-evident audit records for every sensitive event

> As a compliance officer and caregiver, I want every sensitive household event
> recorded in strict monotonic sequence with cryptographic hash chaining and
> hourly WORM Merkle sealing so history can never be altered or erased.

### Each appended entry advances the sequence monotonically and chains to the prior head hash

Every `AuditEntry` records its sequence number, `AuditCategory`, `AuditResultKind`, acting principal, non-empty public `actionCode`, previous hash head, and chained digest. `lastSeq` always equals the number of appended entries, each new entry links its `prevHash` to the prior `headHash`, and existing entries are never removed or overwritten. Hourly enclave sealing advances `sealedSeq` up to `lastSeq` and increments `merkleRoots` while emitting a signed WORM batch notice.

```quint
type AuditCategory = Phi | Vault | RemoteControl | VoiceCall | Emergency | BreakGlass | Auth
type AuditResultKind = AllowAudit | DenyAudit | ErrorAudit
type AuditActor = AuditSenior | AuditPrimaryCaregiver | AuditCaregiver | AuditConcierge | AuditResponder | AuditEnclaveService
type SecretAuditPayload = str
type AuditEntry = {
  entrySeq: int,
  category: AuditCategory,
  resultKind: AuditResultKind,
  actor: AuditActor,
  actionCode: str,
  prevHash: int,
  entryHash: int
}
type AuditEffect = PublishedAudit({ entry: AuditEntry }) | SealedWormBatch({ uptoSeq: int, rootHash: int })
type AuditLog = {
  entries: List[AuditEntry],
  lastSeq: int,
  headHash: int,
  sealedSeq: int,
  merkleRoots: int,
  retentionDays: int,
  ephemeralRaw: SecretAuditPayload
}
type AuditStepResult = { state: AuditLog, out: List[AuditEffect] }

pure val minRetentionDays: int = 2192
pure val emptyAuditEntry: AuditEntry = {
  entrySeq: 0,
  category: Auth,
  resultKind: DenyAudit,
  actor: AuditEnclaveService,
  actionCode: "",
  prevHash: 0,
  entryHash: 0
}
pure val initial: AuditLog = {
  entries: List(),
  lastSeq: 0,
  headHash: 0,
  sealedSeq: 0,
  merkleRoots: 0,
  retentionDays: minRetentionDays,
  ephemeralRaw: ""
}

pure def categoryWeight(cat: AuditCategory): int =
  match cat {
    | Phi => 1
    | Vault => 2
    | RemoteControl => 3
    | VoiceCall => 4
    | Emergency => 5
    | BreakGlass => 6
    | Auth => 7
  }

pure def resultWeight(resKind: AuditResultKind): int =
  match resKind {
    | AllowAudit => 1
    | DenyAudit => 2
    | ErrorAudit => 3
  }

pure def chainDigest(priorHash: int, seqNum: int, cat: AuditCategory, resKind: AuditResultKind): int =
  priorHash + seqNum * 31 + categoryWeight(cat) * 7 + resultWeight(resKind)

pure def canAppendAudit(log: AuditLog, actionCode: str): bool =
  actionCode != ""

pure def appendAudit(
  log: AuditLog,
  category: AuditCategory,
  resultKind: AuditResultKind,
  actionCode: str,
  rawPayload: SecretAuditPayload,
  by: AuditActor
): AuditStepResult = {
  val nextSeq = log.lastSeq + 1
  val nextHash = chainDigest(log.headHash, nextSeq, category, resultKind)
  val record = {
    entrySeq: nextSeq,
    category: category,
    resultKind: resultKind,
    actor: by,
    actionCode: actionCode,
    prevHash: log.headHash,
    entryHash: nextHash
  }
  {
    state: {
      ...log,
      entries: log.entries.append(record),
      lastSeq: nextSeq,
      headHash: nextHash,
      ephemeralRaw: rawPayload
    },
    out: List(PublishedAudit({ entry: record }))
  }
}

pure def canSealMerkleBatch(log: AuditLog, by: AuditActor): bool =
  by == AuditEnclaveService and log.lastSeq > log.sealedSeq

pure def sealMerkleBatch(log: AuditLog, by: AuditActor): AuditStepResult = {
  state: {
    ...log,
    sealedSeq: log.lastSeq,
    merkleRoots: log.merkleRoots + 1
  },
  out: List(SealedWormBatch({ uptoSeq: log.lastSeq, rootHash: log.headHash }))
}

pure def alwaysSequenceStrictlyMonotonic(log: AuditLog): bool =
  log.lastSeq == log.entries.length() and log.lastSeq >= 0 and
    log.sealedSeq >= 0 and log.sealedSeq <= log.lastSeq and log.merkleRoots >= 0

pure def alwaysHashChainMatchesEntries(log: AuditLog): bool =
  log.headHash >= 0 and
    log.entries.every(e => e.entrySeq >= 1 and e.actionCode != "" and e.entryHash > e.prevHash and e.prevHash >= 0) and
    (if (log.lastSeq == 0) log.headHash == 0
      else log.headHash > 0 and
        log.entries.nthOr(log.lastSeq - 1, emptyAuditEntry).entryHash == log.headHash and
        log.entries.nthOr(log.lastSeq - 1, emptyAuditEntry).entrySeq == log.lastSeq)

pure def stepAppendOnlyNeverShrinksOrMutatesHistory(before: AuditLog, after: AuditLog): bool =
  after.entries.length() >= before.entries.length() and
    after.lastSeq >= before.lastSeq and
    after.sealedSeq >= before.sealedSeq and
    after.retentionDays >= before.retentionDays and
    (before.entries.length() == 0 or
      after.entries.nthOr(before.entries.length() - 1, emptyAuditEntry) ==
        before.entries.nthOr(before.entries.length() - 1, emptyAuditEntry))

pure def stepAppendedEntryLinksPriorHead(before: AuditLog, via: str, after: AuditLog): bool =
  via == "appendAudit" implies
    after.lastSeq == before.lastSeq + 1 and
      after.entries.nthOr(before.entries.length(), emptyAuditEntry).prevHash == before.headHash

pure def sometimesMultiCategoryAuditSealed(log: AuditLog): bool =
  log.merkleRoots >= 1 and log.sealedSeq >= 2
```

## Story: Guarantee zero secrets or raw PHI enter public audit entries

> As an older adult and security engineer, I want audit logs to record who acted,
> what happened, and why without ever leaking raw PHI, passwords, or secret tokens
> into public audit entries or emitted log streams.

### Secret audit payloads remain isolated from public entries and can be purged from memory immediately

Incoming sensitive context has type `SecretAuditPayload`. Static secrecy checking guarantees no `SecretAuditPayload` value or branch dependent on it can reach `AuditEntry`, `headHash`, or `AuditEffect`. Additionally, `lawSecretsNeverAlterPublicAuditEntry` proves non-interference: two arbitrary secret payloads produce identical public entries and emitted audit outputs. The enclave service can purge the ephemeral secret buffer without disturbing the immutable audit history.

```quint
pure def canPurgeEphemeralRaw(log: AuditLog, by: AuditActor): bool =
  by == AuditEnclaveService and log.lastSeq > 0

pure def purgeEphemeralRaw(log: AuditLog, by: AuditActor): AuditStepResult = {
  state: { ...log, ephemeralRaw: "" },
  out: List()
}

pure def lawSecretsNeverAlterPublicAuditEntry(
  log: AuditLog,
  category: AuditCategory,
  resultKind: AuditResultKind,
  actionCode: str,
  firstSecret: SecretAuditPayload,
  secondSecret: SecretAuditPayload,
  by: AuditActor
): bool =
  appendAudit(log, category, resultKind, actionCode, firstSecret, by).state.entries ==
    appendAudit(log, category, resultKind, actionCode, secondSecret, by).state.entries and
  appendAudit(log, category, resultKind, actionCode, firstSecret, by).out ==
    appendAudit(log, category, resultKind, actionCode, secondSecret, by).out

pure def sometimesSensitivePayloadPurged(log: AuditLog): bool =
  log.lastSeq >= 1 and log.ephemeralRaw == ""
```

## Story: Enforce immutable 6-year HIPAA WORM retention floor

> As a compliance auditor, I want the household audit archive to enforce a strict
> minimum retention of 2,192 days (6 years plus leap days) that may be extended
> for legal hold but never shortened.

### Retention days start at 2,192 and can only increase under primary caregiver or compliance authority

Retention begins at `minRetentionDays` (`2192`). Only `AuditPrimaryCaregiver` or `AuditEnclaveService` may raise `retentionDays` strictly above its current value, and no transition may ever reduce it below `2192` days.

```quint
pure def canExtendRetention(log: AuditLog, targetDays: int, by: AuditActor): bool =
  (by == AuditPrimaryCaregiver or by == AuditEnclaveService) and
    targetDays >= minRetentionDays and targetDays > log.retentionDays

pure def extendRetention(log: AuditLog, targetDays: int, by: AuditActor): AuditStepResult = {
  state: { ...log, retentionDays: targetDays },
  out: List()
}

pure def alwaysRetentionAtLeastSixYears(log: AuditLog): bool =
  log.retentionDays >= minRetentionDays

pure def lawRetentionCanNeverDropBelowSixYears(log: AuditLog, targetDays: int, by: AuditActor): bool =
  targetDays < minRetentionDays implies not(canExtendRetention(log, targetDays, by))

pure def sometimesRetentionExtended(log: AuditLog): bool =
  log.retentionDays > minRetentionDays

pure val actionCodeValues = Set("", "phi.read", "vault.unlock", "remote.kill", "sos.trigger")
pure val targetDaysValues = Set(365, 2191, 2192, 2555, 3650)
pure val logValues = Set(initial)
pure val eval_witness_sometimesMultiCategoryAuditSealed = (
  ("appendAudit", Phi, AllowAudit, "phi.read", "raw-phi", AuditPrimaryCaregiver),
  ("appendAudit", BreakGlass, AllowAudit, "sos.trigger", "raw-med", AuditResponder),
  ("sealMerkleBatch", AuditEnclaveService)
)
pure val eval_witness_sometimesSensitivePayloadPurged = (
  ("appendAudit", Vault, AllowAudit, "vault.unlock", "raw-secret", AuditPrimaryCaregiver),
  ("purgeEphemeralRaw", AuditEnclaveService)
)
pure val eval_witness_sometimesRetentionExtended =
  ("extendRetention", 2555, AuditPrimaryCaregiver)
```
