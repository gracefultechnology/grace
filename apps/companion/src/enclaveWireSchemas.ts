// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"
import { Option, Schema } from "effect";
import { Schemas as CompanionSchemas } from "../gen/companion.effect.vibe";
import { INITIAL_ABOUT_HER, INITIAL_HOUSEHOLD_PARITY, type SavedHouseholdParity } from "./companionTypes.ts";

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
  householdParity: Schema.Record(Schema.String, Schema.Unknown),
  state: Schema.Unknown,
});

const SavedDetailsSectionSchema = Schema.Struct({
  savedDetails: Schema.Array(Schema.Struct({ id: Schema.String, label: Schema.String, value: Schema.String })),
});

const TabletAccessibilitySectionSchema = Schema.Struct({
  textSize: Schema.optionalKey(Schema.Literals(["Standard", "Large", "ExtraLarge"])),
  speechPace: Schema.optionalKey(Schema.Literals(["Slower", "Normal", "Faster"])),
  quietHoursEnabled: Schema.optionalKey(Schema.Boolean),
  quietHoursStart: Schema.optionalKey(Schema.String),
  quietHoursEnd: Schema.optionalKey(Schema.String),
});

const AboutHerSectionSchema = Schema.Struct({
  homeAddress: Schema.optionalKey(Schema.String),
  phoneNumber: Schema.optionalKey(Schema.String),
  doctorName: Schema.optionalKey(Schema.String),
  doctorPhone: Schema.optionalKey(Schema.String),
  pharmacyName: Schema.optionalKey(Schema.String),
  pharmacyPhone: Schema.optionalKey(Schema.String),
  allergies: Schema.optionalKey(Schema.String),
});

// spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"
/** @throws {never} */
export function readHouseholdParity(saved: Readonly<Record<string, unknown>>): SavedHouseholdParity {
  const { savedDetails, accessibility } = INITIAL_HOUSEHOLD_PARITY;
  const details = Schema.decodeUnknownOption(SavedDetailsSectionSchema)(saved.ManageSavedDetails ?? { savedDetails });
  const tablet = Schema.decodeUnknownOption(TabletAccessibilitySectionSchema)(saved.ManageTabletAccessibility ?? {});
  const about = Schema.decodeUnknownOption(AboutHerSectionSchema)(saved.ManageAboutHer ?? {});
  return {
    savedDetails: Option.isSome(details) ? details.value.savedDetails : undefined,
    accessibility: Option.isSome(tablet) ? { ...accessibility, ...tablet.value } : undefined,
    aboutHer: Option.isSome(about) ? { ...INITIAL_ABOUT_HER, ...about.value } : undefined,
  };
}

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

export const SavedShowsDataSchema = Schema.Struct({
  shows: Schema.optionalKey(Schema.Array(Schema.Struct({
    id: Schema.String,
    title: Schema.String,
    url: Schema.String,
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

const VoiceCallPhaseSchema = Schema.Literals([
  "CallIdle",
  "Dialing",
  "Disclosing",
  "ActiveConversation",
  "HoldMonitor",
  "WarmConference",
  "LeavingVoicemail",
  "HumanTransferred",
  "CallEnded",
]);

export type VoiceCallPhase = typeof VoiceCallPhaseSchema.Type;

export const VoiceActionResponseSchema = Schema.Struct({
  state: Schema.Struct({ phase: VoiceCallPhaseSchema }),
});

export const LiveKitConnectionSchema = Schema.Struct({
  url: Schema.String,
  roomName: Schema.String,
  token: Schema.String,
  transport: Schema.optionalKey(Schema.Literals(["livekit", "emulator"])),
});

export const EnclaveFeaturesSchema = Schema.Struct({
  videoCallingEnabled: Schema.Boolean,
  remoteControlEnabled: Schema.optionalKey(Schema.Boolean),
});

export const CallingResponseSchema = Schema.Struct({
  householdId: Schema.optionalKey(Schema.String),
  features: Schema.optionalKey(EnclaveFeaturesSchema),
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

const EnclaveJoinSchema = Schema.Struct({
  householdId: Schema.String,
  memberId: Schema.String,
  role: Schema.String,
  invitedBy: Schema.String,
  firstName: Schema.String,
  grants: CompanionSchemas.ValidGrants,
});

export const EnclaveHealthResponseSchema = Schema.Struct({
  status: Schema.optionalKey(Schema.String),
  zoneMode: Schema.optionalKey(Schema.String),
  householdId: Schema.optionalKey(Schema.String),
  memberId: Schema.optionalKey(Schema.String),
  actorRole: Schema.optionalKey(Schema.String),
  waitingForHerYes: Schema.optionalKey(EnclaveJoinSchema),
  joined: Schema.optionalKey(EnclaveJoinSchema),
  features: Schema.optionalKey(EnclaveFeaturesSchema),
});

export const EnclaveErrorBodySchema = Schema.Struct({
  error: Schema.optionalKey(Schema.String),
  reason: Schema.optionalKey(Schema.String),
  status: Schema.optionalKey(Schema.String),
});
