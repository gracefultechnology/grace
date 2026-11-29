// spec/shared/auditLog.md, "Each appended entry advances the sequence monotonically and chains to the prior head hash"

import type { AuditActor, AuditCategory, AuditResultKind } from "../gen/shared__auditLog.ts"

export const GENESIS_AUDIT_HASH_HEX = "0".repeat(64)

export interface ChainedAuditRecord {
  readonly seq: number
  readonly householdId: string
  readonly category: AuditCategory
  readonly resultKind: AuditResultKind
  readonly actor: AuditActor
  readonly actionCode: string
  readonly timestampIso: string
  readonly prevHashHex: string
  readonly entryHashHex: string
}

export type AuditRecordFields = Omit<ChainedAuditRecord, "prevHashHex" | "entryHashHex">

export interface AuditChainVerification {
  readonly ok: boolean
  readonly count: number
  readonly headHashHex: string
  readonly merkleRootHex: string
  readonly expectedRootMatched: boolean
  readonly brokenAtSeq?: number
  readonly reason?: string
}

const MAX_VALID_EPOCH_MS = 8_640_000_000_000_000

/** @throws {never} */
export function formatIsoTimestamp(epochMs: number): string {
  const safeEpochMs = Number.isFinite(epochMs) && Math.abs(epochMs) <= MAX_VALID_EPOCH_MS ? epochMs : 0
  return new Date(safeEpochMs).toISOString()
}

/** @throws {never} */
export function canonicalAuditPayload(record: Omit<ChainedAuditRecord, "entryHashHex">): string {
  return JSON.stringify([
    "grace-audit-v1",
    record.seq,
    record.householdId,
    record.category,
    record.resultKind,
    record.actor,
    record.actionCode,
    record.timestampIso,
    record.prevHashHex,
  ])
}

/** @throws {never} */
export function hashChainEntry(
  hashHex: (input: string) => string,
  prevHashHex: string,
  fields: AuditRecordFields,
): ChainedAuditRecord {
  const unsignedRecord = { ...fields, prevHashHex }
  const entryHashHex = hashHex(canonicalAuditPayload(unsignedRecord))
  return { ...unsignedRecord, entryHashHex }
}

/** @throws {never} */
export function computeMerkleRoot(
  hashHex: (input: string) => string,
  leafHashes: readonly string[],
): string {
  if (leafHashes.length === 0) {
    return GENESIS_AUDIT_HASH_HEX
  }
  let level = leafHashes.map((leaf) => hashHex(`leaf:${leaf}`))
  while (level.length > 1) {
    const nextLevel: string[] = []
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]
      const right = level[i + 1]
      nextLevel.push(right === undefined ? hashHex(`odd:${left}`) : hashHex(`node:${left}:${right}`))
    }
    level = nextLevel
  }
  return level[0]
}

function brokenAuditResult(
  count: number,
  headHashHex: string,
  merkleRootHex: string,
  brokenAtSeq: number | undefined,
  reason: string,
): AuditChainVerification {
  return {
    ok: false,
    count,
    headHashHex,
    merkleRootHex,
    expectedRootMatched: false,
    ...(brokenAtSeq === undefined ? {} : { brokenAtSeq }),
    reason,
  }
}

function brokenChainAt(
  hashHex: (input: string) => string,
  records: readonly ChainedAuditRecord[],
  headHashHex: string,
  brokenAtSeq: number,
  reason: string,
): AuditChainVerification {
  return brokenAuditResult(
    records.length,
    headHashHex,
    computeMerkleRoot(hashHex, records.map((entry) => entry.entryHashHex)),
    brokenAtSeq,
    reason,
  )
}

/** @throws {never} */
export function verifyAuditChain(
  hashHex: (input: string) => string,
  records: readonly ChainedAuditRecord[],
  expectedRootHex?: string,
): AuditChainVerification {
  let prevHashHex = GENESIS_AUDIT_HASH_HEX
  for (let i = 0; i < records.length; i++) {
    const record = records[i]
    const expectedSeq = i + 1
    if (record.seq !== expectedSeq) {
      return brokenChainAt(hashHex, records, prevHashHex, record.seq, `expected_seq_${expectedSeq}`)
    }
    if (record.actionCode.length === 0 || record.householdId.length === 0 || record.timestampIso.length === 0) {
      return brokenChainAt(hashHex, records, prevHashHex, record.seq, "empty_required_field")
    }
    if (record.prevHashHex !== prevHashHex) {
      return brokenChainAt(hashHex, records, prevHashHex, record.seq, "prev_hash_mismatch")
    }
    const recomputed = hashHex(canonicalAuditPayload(record))
    if (record.entryHashHex !== recomputed) {
      return brokenChainAt(hashHex, records, prevHashHex, record.seq, "entry_hash_mismatch")
    }
    prevHashHex = record.entryHashHex
  }
  const merkleRootHex = computeMerkleRoot(hashHex, records.map((entry) => entry.entryHashHex))
  if (expectedRootHex !== undefined && merkleRootHex !== expectedRootHex) {
    return brokenAuditResult(records.length, prevHashHex, merkleRootHex, undefined, "merkle_root_mismatch")
  }
  return {
    ok: true,
    count: records.length,
    headHashHex: prevHashHex,
    merkleRootHex,
    expectedRootMatched: true,
  }
}
