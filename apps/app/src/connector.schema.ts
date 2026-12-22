// spec/app/accounts.md, "Story: Connect the email I already use"; spec/app/email.md, "Story: Read an email and its original attachment"; spec/app/email.md, "Story: Write or reply and confirm before sending"; spec/app/calendarView.md, "Story: Browse my calendar and open an exact occurrence"
import { Schema } from "effect"

const optional = Schema.optionalKey
const Text = Schema.String
const Flag = Schema.Boolean
const Texts = Schema.Array(Text)
const NullableText = Schema.NullOr(Text)

export const WireAttachment = Schema.Struct({
  partId: Text, attachmentId: NullableText, filename: Text, mimeType: Text, size: Schema.Number, pages: optional(Schema.Int),
})
export const WireMessage = Schema.Struct({
  externalId: Text, subject: Text, from: Text, fromEmail: NullableText, replyTo: NullableText, to: Texts, snippet: Text,
  receivedAt: Text, isUnread: Flag, hasAttachments: optional(Flag), labels: Texts,
  metadata: Schema.Struct({ historyId: NullableText, messageIdHeader: optional(NullableText), referencesHeader: optional(NullableText) }),
})
export const Listing = Schema.Struct({ messages: Schema.Array(WireMessage) })
export const ReadResponse = Schema.Struct({ message: WireMessage, bodyText: Text, attachments: optional(Schema.Array(WireAttachment)), suspicion: optional(NullableText) })
export const Grants = Schema.Array(Schema.Struct({
  connectionId: NullableText, connected: Flag, identity: Schema.NullOr(Schema.Struct({ email: optional(NullableText) })),
}))
export const OwnerSession = Schema.Struct({ account: Schema.NullOr(Schema.Struct({ name: optional(NullableText) })) })
export const ReconnectRefusal = Schema.Union([
  Schema.Struct({ code: Schema.Literal("reauth_required") }),
  Schema.Struct({ error: Schema.Literals(["google_reauth_required", "google_reconnect_required", "google_connection_unavailable"]) }),
])
export const Operation = Schema.Struct({
  receipt: Schema.Struct({
    requestId: Text, reviewDigest: Text, state: Schema.Literals(["prepared", "dispatched", "succeeded", "rejected", "outcome-unknown"]),
    rejectionCode: NullableText, providerResult: Schema.NullOr(Schema.Struct({ messageId: optional(Text), historyId: optional(NullableText) })),
  }),
})
export const DraftSaved = Schema.Struct({ draftId: Text })
export const AttachmentContent = Schema.Struct({ mimeType: Text, dataBase64: Text, size: Schema.Int })
export const DraftList = Schema.Struct({ drafts: Schema.Array(Schema.Struct({ draftId: Text, messageId: Text })), nextPageToken: NullableText })
export const DraftRead = Schema.Struct({
  id: Text, messageId: Text,
  content: Schema.Struct({ to: Texts, cc: Texts, bcc: Texts, subject: Text, bodyText: Text, plainText: Flag, threaded: Flag, attachmentCount: Schema.Int }),
})
export const ContactList = Schema.Struct({ contacts: Schema.Array(Schema.Struct({ name: Text, email: Text })) })
const Reminders = Schema.Array(Schema.Struct({ method: Text, minutes: Schema.Int }))
export const WireEvent = Schema.Struct({
  calendarId: Text, externalId: Schema.NonEmptyString, title: Text, description: Text, location: Text, startAt: Text, endAt: Text, isAllDay: Flag, timezone: NullableText,
  etag: optional(NullableText),
  attendees: Schema.Array(Schema.Struct({ email: NullableText, displayName: NullableText, self: Flag })),
  seriesId: optional(NullableText), reminders: optional(Schema.Struct({ useDefault: Flag, overrides: optional(Reminders) })),
})
export const Feed = Schema.Struct({ events: Schema.Array(WireEvent), supportsReminderOverrides: optional(Flag), defaultReminders: optional(Reminders), nextPageToken: optional(NullableText) })
export const Stored = Schema.Struct({ event: WireEvent })
const SessionId = Text.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,128}$/))
export const Session = Schema.Struct({ sessionId: SessionId, pageUrl: Text, embeddable: optional(Flag) })
export const SessionOutcome = Schema.Struct({
  status: Schema.Literals(["allowed", "cancelled", "refused", "needsApproval"]), address: optional(Text),
  granted: optional(Schema.Struct({ mail: Flag, calendar: Flag, contacts: Flag })),
})
export const OtherCheck = Schema.Struct({ outcome: Schema.Literals(["allowed", "passwordRefused", "needsServers", "refused"]), reason: optional(Text), address: Text })
