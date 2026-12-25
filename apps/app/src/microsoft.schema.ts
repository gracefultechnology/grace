// spec/app/accounts.md, "Outlook’s access is asked for, used and erased by the tablet’s own code outside the page"; spec/app/email.md, "Story: Read an email and its original attachment"; spec/app/calendarView.md, "Story: Browse my calendar and open an exact occurrence"
import { Schema } from "effect";

const optional = Schema.optionalKey;
const Text = Schema.String;
const Flag = Schema.Boolean;
const maybe = <S extends Schema.Top>(value: S) => optional(Schema.NullOr(value));
const Count = Schema.Number;

export const MailSignInAnswer = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("allowed"), address: Schema.NonEmptyString, granted: Schema.Struct({ mail: Flag, calendar: Flag, contacts: Flag }) }),
  Schema.Struct({ kind: Schema.Literals(["cancelled", "refused", "needsApproval"]) }),
]);
export const GraphReply = Schema.Struct({ status: Schema.Int, body: Text, retryAfter: optional(Count) });

const Person = Schema.Struct({ emailAddress: optional(Schema.Struct({ name: maybe(Text), address: maybe(Text) })) });
const People = optional(Schema.Array(Person));
const Property = Schema.Struct({ id: Text, value: maybe(Text) });
const Body = Schema.Struct({ contentType: optional(Text), content: maybe(Text) });

export const GraphMessage = Schema.Struct({
  id: Schema.NonEmptyString, subject: maybe(Text), from: maybe(Person), replyTo: People,
  toRecipients: People, ccRecipients: People, bccRecipients: People,
  receivedDateTime: maybe(Text), lastModifiedDateTime: maybe(Text), isRead: maybe(Flag), isDraft: maybe(Flag), hasAttachments: maybe(Flag),
  bodyPreview: maybe(Text), parentFolderId: maybe(Text), changeKey: maybe(Text), internetMessageId: maybe(Text),
  body: maybe(Body), singleValueExtendedProperties: optional(Schema.Array(Property)),
});
export const GraphMessages = Schema.Struct({ value: Schema.Array(GraphMessage), "@odata.nextLink": optional(Text) });
export const GraphFolder = Schema.Struct({ id: Schema.NonEmptyString });
export const GraphAttachment = Schema.Struct({
  id: Schema.NonEmptyString, name: maybe(Text), contentType: maybe(Text), size: maybe(Count), contentBytes: maybe(Text),
});
export const GraphAttachments = Schema.Struct({ value: Schema.Array(GraphAttachment), "@odata.nextLink": optional(Text) });
export const GraphContacts = Schema.Struct({
  value: Schema.Array(Schema.Struct({
    displayName: maybe(Text), emailAddresses: optional(Schema.Array(Schema.Struct({ name: maybe(Text), address: maybe(Text) }))),
  })),
  "@odata.nextLink": optional(Text),
});
const Moment = Schema.Struct({ dateTime: Text, timeZone: maybe(Text) });
export const GraphEvent = Schema.Struct({
  id: Schema.NonEmptyString, "@odata.etag": optional(Text), changeKey: maybe(Text), subject: maybe(Text), body: maybe(Body),
  location: maybe(Schema.Struct({ displayName: maybe(Text) })), start: Moment, end: Moment, isAllDay: maybe(Flag), isCancelled: maybe(Flag),
  originalStartTimeZone: maybe(Text), seriesMasterId: maybe(Text), isReminderOn: maybe(Flag), reminderMinutesBeforeStart: maybe(Count),
  attendees: People, organizer: maybe(Person),
});
export const GraphEvents = Schema.Struct({ value: Schema.Array(GraphEvent), "@odata.nextLink": optional(Text) });
export const SendClaim = Schema.Struct({
  state: Schema.Literals(["writing", "ready", "asked", "sent", "refused"]), messageId: optional(Text), reason: optional(Text),
  leftover: optional(Flag), at: Count,
});
export const GraphEmpty = Schema.Unknown;
