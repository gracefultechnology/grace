// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"
import { Schema } from "effect";
import { Schemas as CompanionSchemas } from "../gen/companion.effect.vibe";

export const EnclaveAuditRecordBodySchema = Schema.Struct({
  seq: Schema.Number,
  householdId: Schema.String,
  category: Schema.String,
  resultKind: Schema.String,
  actor: Schema.String,
  actionCode: Schema.String,
  timestampIso: Schema.String,
  prevHashHex: Schema.String,
  entryHashHex: Schema.String,
});

export const EnclaveAuditVerificationSchema = Schema.Struct({
  ok: Schema.Boolean,
  count: Schema.optionalKey(Schema.Number),
  headHashHex: Schema.optionalKey(Schema.String),
  brokenAtSeq: Schema.optionalKey(Schema.Number),
});

export const EnclaveAuditChainBody = Schema.Struct({
  householdId: Schema.optionalKey(Schema.String),
  retentionMinDays: Schema.optionalKey(Schema.Number),
  verification: Schema.optionalKey(EnclaveAuditVerificationSchema),
  records: Schema.Array(EnclaveAuditRecordBodySchema),
});

export const EnclaveCircleGetSchema = Schema.Struct({
  householdId: Schema.String,
  carePlan: Schema.String,
  members: Schema.Array(Schema.Struct({
    memberId: Schema.String,
    role: Schema.String,
    status: Schema.String,
  })),
  state: Schema.Unknown,
});

export const CompanionSyncResponseSchema = Schema.Struct({
  householdId: Schema.String,
  area: Schema.String,
  revision: Schema.Number,
  data: Schema.Record(Schema.String, Schema.Unknown),
});

export const SavedStationsDataSchema = Schema.Struct({
  stations: Schema.optionalKey(Schema.Array(Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    genre: Schema.String,
    streamUrl: Schema.String,
    addedBy: Schema.String,
  }))),
  onTablet: Schema.optionalKey(Schema.Array(Schema.String)),
});

export const CloudInviteLookupSchema = Schema.Struct({
  valid: Schema.optionalKey(Schema.Boolean),
  inviteId: Schema.optionalKey(Schema.String),
  householdId: Schema.optionalKey(Schema.String),
  memberId: Schema.optionalKey(Schema.String),
  seniorName: Schema.optionalKey(Schema.String),
  seniorDisplayName: Schema.optionalKey(Schema.String),
  invitedName: Schema.optionalKey(Schema.String),
  role: Schema.optionalKey(Schema.String),
  status: Schema.String,
  expiresAt: Schema.String,
  code: Schema.optionalKey(Schema.String),
  inviteToken: Schema.optionalKey(Schema.String),
  invitedBy: Schema.optionalKey(Schema.String),
  grants: Schema.optionalKey(CompanionSchemas.ValidGrants),
});

export const LegacyInviteLookupSchema = Schema.Struct({
  code: Schema.String,
  invitedBy: Schema.String,
  firstName: Schema.String,
  grants: CompanionSchemas.ValidGrants,
  inviteId: Schema.optionalKey(Schema.String),
  householdId: Schema.optionalKey(Schema.String),
  inviteToken: Schema.optionalKey(Schema.String),
  memberId: Schema.optionalKey(Schema.String),
  role: Schema.optionalKey(Schema.String),
});

export const LiveKitConnectionSchema = Schema.Struct({
  url: Schema.String,
  roomName: Schema.String,
  token: Schema.String,
  transport: Schema.optionalKey(Schema.Literals(["livekit", "emulator"])),
});

export const CallingResponseSchema = Schema.Struct({
  householdId: Schema.optionalKey(Schema.String),
  glance: Schema.optionalKey(Schema.Unknown),
  state: Schema.optionalKey(Schema.Unknown),
  out: Schema.optionalKey(Schema.Array(Schema.Unknown)),
  livekit: Schema.optionalKey(LiveKitConnectionSchema),
});

export const EnclaveDocumentRowSchema = Schema.Struct({
  documentId: Schema.String,
  docCategory: Schema.optionalKey(Schema.String),
  visibilityScope: Schema.optionalKey(Schema.String),
  quarantineStatus: Schema.optionalKey(Schema.String),
  agentContextAllowed: Schema.optionalKey(Schema.Boolean),
  externalCallShareable: Schema.optionalKey(Schema.Boolean),
});

export const EnclaveDocumentsGetSchema = Schema.Struct({
  householdId: Schema.String,
  documents: Schema.Array(EnclaveDocumentRowSchema),
});

export const EnclaveHealthResponseSchema = Schema.Struct({
  status: Schema.optionalKey(Schema.String),
  zoneMode: Schema.optionalKey(Schema.String),
  householdId: Schema.optionalKey(Schema.String),
  memberId: Schema.optionalKey(Schema.String),
  actorRole: Schema.optionalKey(Schema.String),
});

export const EnclaveErrorBodySchema = Schema.Struct({
  error: Schema.optionalKey(Schema.String),
  reason: Schema.optionalKey(Schema.String),
  status: Schema.optionalKey(Schema.String),
});
