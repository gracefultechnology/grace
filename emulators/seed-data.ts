import type { GoogleEmailMessage } from "./google-mime.ts";

export interface SeedUser {
  readonly accountId: string;
  readonly email: string;
  readonly name: string;
  readonly phone: string;
  readonly plan: "free" | "plus_monthly";
}

export interface SeedPromoCode {
  readonly code: string;
  readonly plan: "plus_monthly";
  readonly days: number;
  readonly description: string;
}

export interface SeedContact {
  readonly name: string;
  readonly email: string;
  readonly phone?: string;
}

export interface SeedDomainMailConfig {
  readonly domain: string;
  readonly imapHost: string;
  readonly imapPort: number;
  readonly smtpHost: string;
  readonly smtpPort: number;
  readonly autoconfigXml?: boolean;
}

export interface SeedGoogleEventInput {
  readonly id: string;
  readonly calendarId: string;
  readonly summary: string;
  readonly description?: string;
  readonly location?: string;
  readonly status: string;
  readonly etag: string;
  readonly eventType: string;
  readonly start: { readonly dateTime?: string; readonly date?: string; readonly timeZone?: string };
  readonly end: { readonly dateTime?: string; readonly date?: string; readonly timeZone?: string };
  readonly organizer?: { readonly email: string; readonly displayName?: string; readonly self?: boolean };
  readonly attendees?: readonly {
    readonly email?: string;
    readonly displayName?: string;
    readonly responseStatus?: string;
    readonly self?: boolean;
    readonly organizer?: boolean;
    readonly optional?: boolean;
  }[];
  readonly recurrence?: readonly string[];
  readonly reminders?: {
    readonly useDefault: boolean;
    readonly overrides?: readonly { readonly method: string; readonly minutes: number }[];
  };
  readonly created: string;
  readonly updated: string;
  readonly iCalUID: string;
}

export interface SeedProviderAccount {
  readonly id: string;
  readonly provider: "outlook" | "yahoo" | "icloud" | "aol" | "other";
  readonly address: string;
  readonly displayName: string;
  readonly connected: boolean;
}

export interface SeedProviderMessage {
  readonly id: string;
  readonly threadId: string;
  readonly provider: "outlook" | "yahoo" | "icloud" | "aol" | "other";
  readonly from: string;
  readonly to: string;
  readonly subject: string;
  readonly body: string;
  readonly receivedAt: string;
  readonly unread: boolean;
  readonly starred: boolean;
  readonly archived: boolean;
  readonly trashed: boolean;
  readonly sent?: boolean;
  readonly historyId: string;
}

export interface SeedProviderDraft {
  readonly id: string;
  readonly provider: "outlook" | "yahoo" | "icloud" | "aol" | "other";
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly bcc: readonly string[];
  readonly subject: string;
  readonly bodyText: string;
  readonly updatedAt: string;
}

export interface SeedProviderEvent {
  readonly id: string;
  readonly provider: "outlook" | "yahoo" | "icloud" | "aol" | "other";
  readonly title: string;
  readonly description: string;
  readonly location: string;
  readonly start: string;
  readonly end: string;
  readonly isAllDay: boolean;
  readonly timezone: string;
  readonly etag: string;
}

export interface SeedStripeCustomer {
  readonly id: string;
  readonly email: string;
  readonly name: string;
}

export interface SeedStripeSubscription {
  readonly id: string;
  readonly customer: string;
  readonly status: "active" | "canceled" | "trialing" | "past_due";
  readonly priceId: string;
  readonly cancel_at_period_end: boolean;
}

export interface RenderedOtpEmail {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly subject: string;
  readonly code: string;
  readonly text: string;
  readonly html: string;
  readonly kind: "login_otp" | "two_factor_email";
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly consumed: boolean;
  readonly attempts: number;
}

export interface RenderedSmsOtp {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly code: string;
  readonly text: string;
  readonly kind: "login_sms" | "two_factor_sms";
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly consumed: boolean;
  readonly attempts: number;
}

export const SEED_USERS: readonly SeedUser[] = [
  {
    accountId: "acct-grace-1",
    email: "member@gmail.example",
    name: "Grace Member",
    phone: "+15550100100",
    plan: "free",
  },
  {
    accountId: "acct-grace-2",
    email: "margaret@example.invalid",
    name: "Margaret Hill",
    phone: "+15550100200",
    plan: "plus_monthly",
  },
];

export const SEED_AUTH = {
  defaultEmail: "member@gmail.example",
  secondaryEmail: "margaret@example.invalid",
  defaultPhone: "+15550100100",
  secondaryPhone: "+15550100200",
  defaultEmailOtpCode: "482910",
  defaultSmsOtpCode: "739104",
  emailOtpFrom: "Grace Sign-In <signin@auth.graceforseniors.com>",
  smsOtpFrom: "+18005550199",
  otpTtlMs: 10 * 60_000,
  maxOtpAttempts: 5,
  backupCodes: ["GRACE-BKUP-1001", "GRACE-BKUP-2002", "GRACE-BKUP-3003", "GRACE-BKUP-4004"] as const,
  passwordTriggers: {
    refused: "wrong-password",
    twoFactorRequired: "needs-2fa",
    appPasswordRequired: "needs-app-password",
    manualServersDomain: "manual.example",
  },
} as const;

export const SEED_PROMO_CODES: Readonly<Record<string, SeedPromoCode>> = {
  "1234-5678-90AB-CDEF": {
    code: "1234-5678-90AB-CDEF",
    plan: "plus_monthly",
    days: 30,
    description: "30-day complimentary Grace Plus pass",
  },
  "ABCD-EF12-3456-7890": {
    code: "ABCD-EF12-3456-7890",
    plan: "plus_monthly",
    days: 90,
    description: "QA Grace Plus subscription code",
  },
};

export function normalizePromoCodeKey(raw: string): string {
  return raw.replace(/[\s-]+/g, "").toUpperCase();
}

export function findSeedPromoCode(raw: string): SeedPromoCode | undefined {
  const canonical = normalizePromoCodeKey(raw);
  if (!canonical) return undefined;
  for (const promo of Object.values(SEED_PROMO_CODES)) {
    if (normalizePromoCodeKey(promo.code) === canonical) return promo;
  }
  return undefined;
}

export const SEED_CONTACTS: readonly SeedContact[] = [
  { name: "Dr. Patel", email: "clinic@oakridge.example", phone: "+15550101100" },
  { name: "Susan Miller", email: "susan@family.test", phone: "+15550101200" },
  { name: "Robert Hill", email: "robert@family.test", phone: "+15550101300" },
  { name: "Pacific Power Billing", email: "billing@pacificpower.example" },
  { name: "Oakridge Pharmacy", email: "rx@oakridge-pharmacy.example", phone: "+15550101400" },
  { name: "Grace Support", email: "support@graceforseniors.com" },
];

export const SEED_TWO_PAGE_PDF_BYTES = Buffer.from(
  [
    "%PDF-1.4",
    "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj",
    "2 0 obj<</Type/Pages/Kids[3 0 R 4 0 R]/Count 2>>endobj",
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]>>endobj",
    "4 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]>>endobj",
    "trailer<</Root 1 0 R>>",
    "%%EOF",
  ].join("\n"),
  "utf8",
);

export const SEED_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

export function buildRenderedOtpEmail(args: {
  readonly id: string;
  readonly to: string;
  readonly code: string;
  readonly kind?: "login_otp" | "two_factor_email";
  readonly nowMs?: number;
  readonly ttlMs?: number;
}): RenderedOtpEmail {
  const nowMs = args.nowMs ?? Date.now();
  const ttlMs = args.ttlMs ?? SEED_AUTH.otpTtlMs;
  const kind = args.kind ?? "login_otp";
  const subject =
    kind === "two_factor_email"
      ? `Your Grace 2FA verification code: ${args.code}`
      : `Your Grace sign-in code: ${args.code}`;
  const text = [
    "Hello from Grace,",
    "",
    `Your verification code is ${args.code}.`,
    "This code expires in 10 minutes and can only be used once.",
    "",
    "If you did not request this code, you can ignore this email.",
  ].join("\n");
  const html = [
    "<!doctype html><html><body>",
    "<h1>Your Grace verification code</h1>",
    `<p>Enter code <strong>${args.code}</strong> to continue signing in.</p>`,
    "<p>This code expires in 10 minutes and can only be used once.</p>",
    "</body></html>",
  ].join("");
  return {
    id: args.id,
    from: SEED_AUTH.emailOtpFrom,
    to: args.to,
    subject,
    code: args.code,
    text,
    html,
    kind,
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + ttlMs).toISOString(),
    consumed: false,
    attempts: 0,
  };
}

export function buildRenderedSmsOtp(args: {
  readonly id: string;
  readonly to: string;
  readonly code: string;
  readonly kind?: "login_sms" | "two_factor_sms";
  readonly nowMs?: number;
  readonly ttlMs?: number;
}): RenderedSmsOtp {
  const nowMs = args.nowMs ?? Date.now();
  const ttlMs = args.ttlMs ?? SEED_AUTH.otpTtlMs;
  const kind = args.kind ?? "two_factor_sms";
  return {
    id: args.id,
    from: SEED_AUTH.smsOtpFrom,
    to: args.to,
    code: args.code,
    text: `Grace verification code: ${args.code}. Expires in 10 minutes. Do not share this code.`,
    kind,
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + ttlMs).toISOString(),
    consumed: false,
    attempts: 0,
  };
}

export function createSeedGoogleMessages(email: string): GoogleEmailMessage[] {
  const baseMs = Date.parse("2026-12-04T15:00:00.000Z");
  return [
    {
      id: "msg-1",
      threadId: "thr-1",
      historyId: "100",
      internalDate: String(baseMs),
      from: "Oakridge Clinic <clinic@oakridge.example>",
      to: email,
      subject: "Appointment reminder for Thursday",
      dateHeader: new Date(baseMs).toUTCString(),
      messageIdHeader: "<msg-1@mail.google.emu>",
      snippet: "Hello, your checkup with Dr. Patel is scheduled for Thursday at 10:00 AM.",
      body: "Hello, your checkup with Dr. Patel is scheduled for Thursday at 10:00 AM.\nPlease bring your medication list and insurance card.",
      labelIds: ["INBOX", "UNREAD"],
      attachments: [
        {
          partId: "2",
          attachmentId: "att-msg-1-1",
          filename: "Appointment checklist.pdf",
          mimeType: "application/pdf",
          size: SEED_TWO_PAGE_PDF_BYTES.byteLength,
          dataBase64Url: SEED_TWO_PAGE_PDF_BYTES.toString("base64url"),
        },
      ],
    },
    {
      id: "msg-2",
      threadId: "thr-2",
      historyId: "99",
      internalDate: String(baseMs - 3_600_000),
      from: "Susan Miller <susan@family.test>",
      to: email,
      subject: "Sunday dinner at 5 PM",
      dateHeader: new Date(baseMs - 3_600_000).toUTCString(),
      messageIdHeader: "<msg-2@mail.google.emu>",
      snippet: "Hi! Are we still on for Sunday dinner at 5 PM? I attached the menu photo.",
      body: "Hi! Are we still on for Sunday dinner at 5 PM? I attached the menu photo for dessert choices.",
      labelIds: ["INBOX", "UNREAD"],
      attachments: [
        {
          partId: "2",
          attachmentId: "att-msg-2-1",
          filename: "sunday-menu.png",
          mimeType: "image/png",
          size: SEED_PNG_BYTES.byteLength,
          dataBase64Url: SEED_PNG_BYTES.toString("base64url"),
        },
      ],
    },
    {
      id: "msg-3",
      threadId: "thr-2",
      historyId: "98",
      internalDate: String(baseMs - 5_400_000),
      from: email,
      to: "Susan Miller <susan@family.test>",
      subject: "Re: Sunday dinner at 5 PM",
      dateHeader: new Date(baseMs - 5_400_000).toUTCString(),
      messageIdHeader: "<msg-3@mail.google.emu>",
      inReplyTo: "<msg-2@mail.google.emu>",
      references: "<msg-2@mail.google.emu>",
      snippet: "Yes, I would love apple pie! See you Sunday.",
      body: "Yes, I would love apple pie! See you Sunday.",
      labelIds: ["SENT"],
      attachments: [],
    },
    {
      id: "msg-4",
      threadId: "thr-4",
      historyId: "97",
      internalDate: String(baseMs - 7_200_000),
      from: "Pacific Power Billing <billing@pacificpower.example>",
      to: email,
      subject: "Your December electric bill is ready ($84.32)",
      dateHeader: new Date(baseMs - 7_200_000).toUTCString(),
      messageIdHeader: "<msg-4@mail.google.emu>",
      snippet: "Amount due: $84.32 by December 18, 2026. Pay online at https://portal.pacificpower.example/pay/inv-9042",
      body: "Hello,\n\nYour December electric statement is ready.\nAmount due: $84.32\nDue date: 2026-12-18\nPay online: https://portal.pacificpower.example/pay/inv-9042",
      html: '<p>Your December electric statement is ready. Amount due: <strong>$84.32</strong>.</p><p><a href="https://portal.pacificpower.example/pay/inv-9042">Pay your bill</a></p>',
      labelIds: ["INBOX", "UNREAD", "IMPORTANT"],
      attachments: [],
    },
    {
      id: "msg-5",
      threadId: "thr-5",
      historyId: "96",
      internalDate: String(baseMs - 10_800_000),
      from: "Urgent Account Security <security@paypa1-verify.invalid>",
      to: email,
      subject: "URGENT: Verify your bank password immediately",
      dateHeader: new Date(baseMs - 10_800_000).toUTCString(),
      messageIdHeader: "<msg-5@mail.google.emu>",
      snippet: "Your account will be suspended unless you enter your password and SSN at https://paypa1-verify.invalid/reset-now",
      body: "URGENT NOTICE: Your account will be suspended in 1 hour. Click https://paypa1-verify.invalid/reset-now and enter your password immediately.",
      html: '<p>URGENT: <a href="https://paypa1-verify.invalid/reset-now">Click here to verify your password now</a>.</p>',
      labelIds: ["INBOX", "UNREAD"],
      attachments: [],
      suspicion: "Urgent password request from a lookalike sender domain (paypa1-verify.invalid)",
    },
    {
      id: "msg-6",
      threadId: "thr-6",
      historyId: "95",
      internalDate: String(baseMs - 14_400_000),
      from: SEED_AUTH.emailOtpFrom,
      to: email,
      subject: `Your Grace sign-in code: ${SEED_AUTH.defaultEmailOtpCode}`,
      dateHeader: new Date(baseMs - 14_400_000).toUTCString(),
      messageIdHeader: "<msg-6@mail.google.emu>",
      snippet: `Your verification code is ${SEED_AUTH.defaultEmailOtpCode}. This code expires in 10 minutes.`,
      body: `Hello from Grace,\n\nYour verification code is ${SEED_AUTH.defaultEmailOtpCode}.\nThis code expires in 10 minutes and can only be used once.`,
      labelIds: ["INBOX"],
      attachments: [],
    },
    {
      id: "msg-7",
      threadId: "thr-7",
      historyId: "94",
      internalDate: String(baseMs - 86_400_000),
      from: "Weekly Flyer <promo@catalog.example>",
      to: email,
      subject: "Autumn clearance flyer",
      dateHeader: new Date(baseMs - 86_400_000).toUTCString(),
      messageIdHeader: "<msg-7@mail.google.emu>",
      snippet: "Save on garden tools this weekend.",
      body: "Save on garden tools this weekend.",
      labelIds: ["TRASH"],
      attachments: [],
    },
    {
      id: "msg-8",
      threadId: "thr-8",
      historyId: "93",
      internalDate: String(baseMs - 18_000_000),
      from: email,
      to: "Susan Miller <susan@family.test>",
      subject: "Bringing salad on Sunday",
      dateHeader: new Date(baseMs - 18_000_000).toUTCString(),
      messageIdHeader: "<msg-8@mail.google.emu>",
      snippet: "I will bring a fresh green salad on Sunday.",
      body: "I will bring a fresh green salad on Sunday.",
      labelIds: ["DRAFT"],
      attachments: [],
    },
  ];
}

export function createSeedGoogleDrafts(): { readonly id: string; readonly messageId: string }[] {
  return [{ id: "draft-1", messageId: "msg-8" }];
}

export function createSeedGoogleEvents(email: string, name: string): SeedGoogleEventInput[] {
  return [
    {
      id: "evt-1",
      calendarId: "primary",
      summary: "Dr. Patel Checkup",
      description: "Annual checkup at Oakridge Clinic",
      location: "Oakridge Clinic",
      status: "confirmed",
      etag: '"1"',
      eventType: "default",
      start: { dateTime: "2026-12-10T10:00:00Z", timeZone: "UTC" },
      end: { dateTime: "2026-12-10T10:45:00Z", timeZone: "UTC" },
      organizer: { email, displayName: name, self: true },
      attendees: [{ email: "clinic@oakridge.example", displayName: "Dr. Patel", responseStatus: "accepted", self: false }],
      reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 30 }] },
      created: "2026-12-01T10:00:00.000Z",
      updated: "2026-12-01T10:00:00.000Z",
      iCalUID: "evt-1@google.com",
    },
    {
      id: "evt-2",
      calendarId: "primary",
      summary: "Physical Therapy",
      description: "Weekly mobility session",
      location: "Oakridge Rehab Center",
      status: "confirmed",
      etag: '"2"',
      eventType: "default",
      start: { dateTime: "2026-12-07T14:00:00Z", timeZone: "UTC" },
      end: { dateTime: "2026-12-07T15:00:00Z", timeZone: "UTC" },
      organizer: { email, displayName: name, self: true },
      recurrence: ["RRULE:FREQ=WEEKLY;COUNT=6"],
      reminders: { useDefault: true },
      created: "2026-12-01T10:05:00.000Z",
      updated: "2026-12-01T10:05:00.000Z",
      iCalUID: "evt-2@google.com",
    },
    {
      id: "evt-3",
      calendarId: "primary",
      summary: "Susan's Birthday",
      description: "Call Susan in the morning",
      location: "",
      status: "confirmed",
      etag: '"3"',
      eventType: "default",
      start: { date: "2026-12-18" },
      end: { date: "2026-12-19" },
      organizer: { email, displayName: name, self: true },
      reminders: { useDefault: true },
      created: "2026-12-01T10:10:00.000Z",
      updated: "2026-12-01T10:10:00.000Z",
      iCalUID: "evt-3@google.com",
    },
  ];
}

export function createSeedProviderAccounts(): SeedProviderAccount[] {
  return [
    { id: "acct-outlook-1", provider: "outlook", address: "member@outlook.example", displayName: "Outlook", connected: true },
    { id: "acct-yahoo-1", provider: "yahoo", address: "member@yahoo.example", displayName: "Yahoo", connected: true },
    { id: "acct-icloud-1", provider: "icloud", address: "member@icloud.example", displayName: "iCloud", connected: true },
    { id: "acct-aol-1", provider: "aol", address: "member@aol.example", displayName: "AOL", connected: true },
    { id: "acct-other-1", provider: "other", address: "member@riverview.net", displayName: "Riverview", connected: true },
  ];
}

export function createSeedProviderMessages(): SeedProviderMessage[] {
  return [
    {
      id: "pmsg-outlook-1",
      threadId: "pthr-outlook-1",
      provider: "outlook",
      from: "family@outlook.example",
      to: "member@outlook.example",
      subject: "Sunday dinner plans",
      body: "Looking forward to seeing you at 5 PM Sunday.",
      receivedAt: "2026-12-04T14:00:00.000Z",
      unread: true,
      starred: false,
      archived: false,
      trashed: false,
      historyId: "201",
    },
    {
      id: "pmsg-yahoo-1",
      threadId: "pthr-yahoo-1",
      provider: "yahoo",
      from: "gardenclub@yahoo.example",
      to: "member@yahoo.example",
      subject: "Spring bulb order confirmation",
      body: "Your tulip bulbs will arrive Tuesday afternoon.",
      receivedAt: "2026-12-04T13:00:00.000Z",
      unread: true,
      starred: false,
      archived: false,
      trashed: false,
      historyId: "202",
    },
    {
      id: "pmsg-icloud-1",
      threadId: "pthr-icloud-1",
      provider: "icloud",
      from: "photos@icloud.example",
      to: "member@icloud.example",
      subject: "Shared album: Thanksgiving Photos",
      body: "Robert shared 12 new photos from Thanksgiving dinner.",
      receivedAt: "2026-12-04T12:00:00.000Z",
      unread: true,
      starred: true,
      archived: false,
      trashed: false,
      historyId: "203",
    },
    {
      id: "pmsg-aol-1",
      threadId: "pthr-aol-1",
      provider: "aol",
      from: "bridgeclub@aol.example",
      to: "member@aol.example",
      subject: "Wednesday bridge table",
      body: "We are meeting in the community hall at 2 PM.",
      receivedAt: "2026-12-04T11:00:00.000Z",
      unread: true,
      starred: false,
      archived: false,
      trashed: false,
      historyId: "204",
    },
    {
      id: "pmsg-other-1",
      threadId: "pthr-other-1",
      provider: "other",
      from: "billing@riverview.net",
      to: "member@riverview.net",
      subject: "Monthly statement ready",
      body: "Your Riverview internet statement ($59.99) is ready.",
      receivedAt: "2026-12-04T10:00:00.000Z",
      unread: true,
      starred: false,
      archived: false,
      trashed: false,
      historyId: "205",
    },
  ];
}

export function createSeedProviderDrafts(): SeedProviderDraft[] {
  return [
    {
      id: "pdraft-outlook-1",
      provider: "outlook",
      to: ["family@outlook.example"],
      cc: [],
      bcc: [],
      subject: "Re: Sunday dinner plans",
      bodyText: "I will be there at 5 PM!",
      updatedAt: "2026-12-04T14:30:00.000Z",
    },
  ];
}

export function createSeedProviderEvents(): SeedProviderEvent[] {
  return [
    {
      id: "pevt-outlook-1",
      provider: "outlook",
      title: "Sunday Family Dinner",
      description: "Dinner at Susan's house",
      location: "412 Maple Street",
      start: "2026-12-13T17:00:00Z",
      end: "2026-12-13T19:00:00Z",
      isAllDay: false,
      timezone: "UTC",
      etag: '"1"',
    },
    {
      id: "pevt-yahoo-1",
      provider: "yahoo",
      title: "Garden Club Meeting",
      description: "Seed swap and tea",
      location: "Community Greenhouse",
      start: "2026-12-15T10:00:00Z",
      end: "2026-12-15T11:30:00Z",
      isAllDay: false,
      timezone: "UTC",
      etag: '"1"',
    },
    {
      id: "pevt-icloud-1",
      provider: "icloud",
      title: "Family Video Call",
      description: "Catch up with Robert",
      location: "FaceTime",
      start: "2026-12-16T18:00:00Z",
      end: "2026-12-16T18:45:00Z",
      isAllDay: false,
      timezone: "UTC",
      etag: '"1"',
    },
    {
      id: "pevt-aol-1",
      provider: "aol",
      title: "Wednesday Bridge Club",
      description: "Table 3",
      location: "Community Hall",
      start: "2026-12-16T14:00:00Z",
      end: "2026-12-16T16:00:00Z",
      isAllDay: false,
      timezone: "UTC",
      etag: '"1"',
    },
    {
      id: "pevt-other-1",
      provider: "other",
      title: "Riverview Fiber Check",
      description: "Router checkup",
      location: "Home",
      start: "2026-12-17T13:00:00Z",
      end: "2026-12-17T14:00:00Z",
      isAllDay: false,
      timezone: "UTC",
      etag: '"1"',
    },
  ];
}

export function createSeedStripeCustomers(): Record<string, SeedStripeCustomer> {
  return {
    cus_emu_1: { id: "cus_emu_1", email: "margaret@example.invalid", name: "Margaret Hill" },
    cus_emu_2: { id: "cus_emu_2", email: "member@gmail.example", name: "Grace Member" },
    cus_emu_trial: { id: "cus_emu_trial", email: "trial@example.invalid", name: "Trial Member" },
    cus_emu_pastdue: { id: "cus_emu_pastdue", email: "pastdue@example.invalid", name: "Past Due Member" },
    cus_emu_canceled: { id: "cus_emu_canceled", email: "canceled@example.invalid", name: "Canceled Member" },
  };
}

export function createSeedStripeSubscriptions(defaultPriceId: string): Record<string, SeedStripeSubscription> {
  return {
    sub_seed_active: {
      id: "sub_seed_active",
      customer: "cus_emu_1",
      status: "active",
      priceId: defaultPriceId,
      cancel_at_period_end: false,
    },
    sub_seed_trialing: {
      id: "sub_seed_trialing",
      customer: "cus_emu_trial",
      status: "trialing",
      priceId: defaultPriceId,
      cancel_at_period_end: false,
    },
    sub_seed_past_due: {
      id: "sub_seed_past_due",
      customer: "cus_emu_pastdue",
      status: "past_due",
      priceId: defaultPriceId,
      cancel_at_period_end: false,
    },
    sub_seed_canceled: {
      id: "sub_seed_canceled",
      customer: "cus_emu_canceled",
      status: "canceled",
      priceId: defaultPriceId,
      cancel_at_period_end: true,
    },
  };
}

export function createSeedDnsDomains(): Record<string, SeedDomainMailConfig> {
  return {
    "riverview.net": {
      domain: "riverview.net",
      imapHost: "imap.riverview.net",
      imapPort: 993,
      smtpHost: "smtp.riverview.net",
      smtpPort: 587,
      autoconfigXml: true,
    },
    "comcast.net": {
      domain: "comcast.net",
      imapHost: "imap.comcast.net",
      imapPort: 993,
      smtpHost: "smtp.comcast.net",
      smtpPort: 587,
      autoconfigXml: true,
    },
    "att.net": {
      domain: "att.net",
      imapHost: "imap.mail.att.net",
      imapPort: 993,
      smtpHost: "smtp.mail.att.net",
      smtpPort: 465,
      autoconfigXml: true,
    },
    "verizon.net": {
      domain: "verizon.net",
      imapHost: "imap.aol.com",
      imapPort: 993,
      smtpHost: "smtp.verizon.net",
      smtpPort: 465,
      autoconfigXml: true,
    },
    "cox.net": {
      domain: "cox.net",
      imapHost: "imap.cox.net",
      imapPort: 993,
      smtpHost: "smtp.cox.net",
      smtpPort: 587,
      autoconfigXml: true,
    },
    "charter.net": {
      domain: "charter.net",
      imapHost: "mobile.charter.net",
      imapPort: 993,
      smtpHost: "mobile.charter.net",
      smtpPort: 587,
      autoconfigXml: true,
    },
    "srvonly.example": {
      domain: "srvonly.example",
      imapHost: "imap.srvonly.example",
      imapPort: 993,
      smtpHost: "smtp.srvonly.example",
      smtpPort: 587,
      autoconfigXml: false,
    },
  };
}

export interface Phase2SeedGuide {
  readonly householdId: string;
  readonly secondaryHouseholdId: string;
  readonly careCircle: {
    readonly carePlan: "Collaborative";
    readonly vaultMode: "SeniorFull";
    readonly senior: { readonly memberId: string; readonly name: string; readonly role: "SeniorOwner" };
    readonly primaryCaregiver: { readonly memberId: string; readonly name: string; readonly role: "PrimaryCaregiver"; readonly callsHer: string };
    readonly helper: { readonly memberId: string; readonly name: string; readonly role: "CareHelper"; readonly callsHer: string };
    readonly pendingInvite: {
      readonly code: string;
      readonly memberId: string;
      readonly firstName: string;
      readonly invitedBy: string;
      readonly role: "FamilyMember";
      readonly grants: {
        readonly call: boolean;
        readonly screen: boolean;
        readonly help: boolean;
        readonly calendar: boolean;
        readonly alerts: boolean;
      };
    };
  };
  readonly rides: {
    readonly uberTripId: string;
    readonly lyftTripId: string;
    readonly enclaveRideId: string;
  };
  readonly grocery: {
    readonly orderId: string;
    readonly cartId: string;
    readonly stapleName: string;
  };
  readonly medications: readonly { readonly medId: string; readonly name: string; readonly rxcui: string }[];
  readonly billPay: {
    readonly portalPaymentId: string;
    readonly plaidRollingAverageCents: number;
    readonly pendingCoSignPayee: string;
    readonly pendingCoSignAmountCents: number;
  };
  readonly homeServices: {
    readonly trustedProId: string;
    readonly jobId: string;
    readonly trades: readonly string[];
  };
  readonly benefits: {
    readonly caseId: string;
    readonly programId: string;
  };
  readonly vault: {
    readonly sealedItemId: string;
    readonly origin: string;
    readonly epoch: number;
    readonly recoveryEscrowed: boolean;
    readonly enclaveShareCommitmentHex: string;
  };
  readonly documents: readonly { readonly documentId: string; readonly docCategory: string }[];
  readonly voice: {
    readonly telnyxCallControlId: string;
    readonly livekitRoomName: string;
    readonly poolDid: string;
  };
  readonly kmsS3: {
    readonly kmsKeyArn: string;
    readonly s3PhiBucket: string;
    readonly seededPhiObjectKey: string;
    readonly seededWormAuditKey: string;
  };
  readonly controls: Readonly<Record<string, string>>;
}

export const SEED_PHASE2 = {
  householdId: "acct-grace-1",
  secondaryHouseholdId: "acct-grace-2",
  s3PhiBucket: "grace-phi-enclave",
  careCircle: {
    carePlan: "Collaborative" as const,
    vaultMode: "SeniorFull" as const,
    senior: { memberId: "senior", name: "Margaret Hill", role: "SeniorOwner" as const },
    primaryCaregiver: {
      memberId: "susan",
      name: "Susan Miller",
      role: "PrimaryCaregiver" as const,
      access: "HelpOnScreen" as const,
      callsHer: "Mom",
      benefitsAccess: true,
      isVaultExecutor: true,
    },
    helper: {
      memberId: "david",
      name: "David Hill",
      role: "CareHelper" as const,
      access: "CallOnly" as const,
      callsHer: "Grandma",
      benefitsAccess: false,
      isVaultExecutor: false,
    },
    pendingInvite: {
      code: "GRACE-PAIR-2026",
      memberId: "elena",
      name: "Elena Hill",
      firstName: "Elena",
      invitedBy: "Margaret Hill",
      role: "FamilyMember" as const,
      grants: {
        call: true,
        screen: true,
        help: false,
        calendar: true,
        alerts: true,
      },
    },
  },
  rides: {
    uberTripId: "uber-trip-seed-1",
    lyftTripId: "lyft-trip-seed-1",
    enclaveRideId: "ride-seed-1",
    destination: "Oakridge Medical Clinic",
    fareCapCents: 6500,
  },
  grocery: {
    orderId: "groc-ord-seed-1",
    cartId: "cart-seed-1",
    channel: "InstacartList" as const,
    totalCents: 4820,
    stapleName: "2% Milk",
    stapleEveryDays: 7,
    deliveryAddress: "412 Maple Street, Oakridge, OH 45202",
    itemSkus: ["sku-milk-2pct", "sku-oats-18oz", "sku-bananas-1lb"] as const,
  },
  medications: [
    { medId: "med-lisinopril", name: "Lisinopril 10mg", rxcui: "314076", daysSupply: 30, refillsLeft: 2, controlled: false, expectedCopay: 1000 },
    { medId: "med-metformin", name: "Metformin 500mg", rxcui: "860975", daysSupply: 30, refillsLeft: 3, controlled: false, expectedCopay: 800 },
    { medId: "med-warfarin", name: "Warfarin 5mg", rxcui: "11289", daysSupply: 30, refillsLeft: 1, controlled: false, expectedCopay: 1200 },
  ] as const,
  billPay: {
    portalPaymentId: "cb-portal-seed-1",
    portalPayeeRef: "Pacific Power",
    portalAmountCents: 8420,
    plaidRollingAveragesCents: {
      "acct-grace-1": 14250,
      "acct-grace-2": 11800,
      "hh-1": 14250,
    } as Readonly<Record<string, number>>,
    pendingCoSignPayee: "Pacific Power",
    pendingCoSignAmountCents: 19500,
  },
  homeServices: {
    homeAddress: "412 Maple Street, Oakridge, OH 45202",
    serviceCapCents: 25000,
    trustedProId: "place-riverview-plumbing",
    jobId: "job-seed-1",
    category: "Plumber" as const,
    summary: "Slow kitchen sink drain",
    trades: ["plumber", "electrician", "handyman", "hvac"] as const,
  },
  benefits: {
    caseId: "case-seed-liheap",
    programId: "liheap",
  },
  vault: {
    sealedItemId: "item-seed-pharmacy-portal",
    origin: "oakridge-pharmacy.example",
    epoch: 1,
    dekIvHex: "0102030405060708090a0b0c",
    wrappedDekHex: "aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899",
    wrappedDekTagHex: "11223344556677889900aabbccddeeff",
    itemIvHex: "0c0b0a090807060504030201",
    ciphertextHex: "deadbeefcafebabe0123456789abcdef",
    authTagHex: "ffeeddccbbaa00998877665544332211",
    enclaveShareCiphertextHex: "cafebabe11223344556677889900aabbccddeeff00112233445566778899aabb",
    enclaveShareCommitmentHex: "5f4dcc3b5aa765d61d8327deb882cf995f4dcc3b5aa765d61d8327deb882cf99",
  },
  documents: [
    {
      documentId: "doc-seed-medicare-card",
      docCategory: "InsuranceCard" as const,
      visibilityScope: "SeniorAndCaregiver" as const,
      ciphertextHex: "7365656465642d6d656469636172652d63617264",
    },
  ] as const,
  voice: {
    telnyxCallControlId: "v3_telnyx_call_seed_1",
    livekitRoomName: "grace-family-room",
    poolDid: "+15135550194",
    calleeNumber: "+15135550144",
  },
  kmsS3: {
    kmsKeyArn: "arn:aws:kms:us-east-1:000000000000:key/hdek-acct-grace-1",
    s3PhiBucket: "grace-phi-enclave",
    seededPhiObjectKey: "households/acct-grace-1/seed-doc.enc",
    seededWormAuditKey: "audit/acct-grace-1/batch-1.jsonl",
    wormRetainUntilDate: "2033-01-01T00:00:00.000Z",
  },
} as const;

export interface EmulatorSeedGuide {
  readonly users: readonly SeedUser[];
  readonly auth: {
    readonly defaultSessionToken: string;
    readonly defaultEmailOtpCode: string;
    readonly defaultSmsOtpCode: string;
    readonly backupCodes: readonly string[];
    readonly emailInboxUrlTemplate: string;
    readonly smsInboxUrlTemplate: string;
    readonly authProvidersControlUrl: string;
  };
  readonly billing: {
    readonly promoCodes: readonly string[];
    readonly billingControlUrl: string;
    readonly stripeWebhookControlUrl: string;
  };
  readonly providerTriggers: {
    readonly refusedPassword: string;
    readonly twoFactorPassword: string;
    readonly appPasswordRequired: string;
    readonly manualServersDomain: string;
  };
  readonly controls: Readonly<Record<string, string>>;
  readonly phase2?: Phase2SeedGuide;
}

export interface BuildPhase2SeedGuideOrigins {
  readonly graceEnclaveOrigin: string;
  readonly uberHealthOrigin: string;
  readonly lyftHealthcareOrigin: string;
  readonly groceryOrigin: string;
  readonly mealmeOrigin?: string;
  readonly checkbookPlaidOrigin: string;
  readonly rxnormOpenfdaOrigin: string;
  readonly googlePlacesOrigin: string;
  readonly telnyxOrigin: string;
  readonly livekitOrigin: string;
  readonly awsKmsS3Origin: string;
}

export function buildSeedGuide(args: {
  readonly graceCloudOrigin: string;
  readonly googleOrigin: string;
  readonly stripeOrigin: string;
  readonly cartesiaOrigin: string;
  readonly connectivityOrigin: string;
  readonly dnsAutoconfigOrigin: string;
  readonly mailProvidersOrigin: string;
  readonly defaultSessionToken: string;
  readonly phase2Origins?: BuildPhase2SeedGuideOrigins;
}): EmulatorSeedGuide {
  const phase2: Phase2SeedGuide | undefined = args.phase2Origins
    ? {
        householdId: SEED_PHASE2.householdId,
        secondaryHouseholdId: SEED_PHASE2.secondaryHouseholdId,
        careCircle: {
          carePlan: SEED_PHASE2.careCircle.carePlan,
          vaultMode: SEED_PHASE2.careCircle.vaultMode,
          senior: SEED_PHASE2.careCircle.senior,
          primaryCaregiver: {
            memberId: SEED_PHASE2.careCircle.primaryCaregiver.memberId,
            name: SEED_PHASE2.careCircle.primaryCaregiver.name,
            role: SEED_PHASE2.careCircle.primaryCaregiver.role,
            callsHer: SEED_PHASE2.careCircle.primaryCaregiver.callsHer,
          },
          helper: {
            memberId: SEED_PHASE2.careCircle.helper.memberId,
            name: SEED_PHASE2.careCircle.helper.name,
            role: SEED_PHASE2.careCircle.helper.role,
            callsHer: SEED_PHASE2.careCircle.helper.callsHer,
          },
          pendingInvite: {
            code: SEED_PHASE2.careCircle.pendingInvite.code,
            memberId: SEED_PHASE2.careCircle.pendingInvite.memberId,
            firstName: SEED_PHASE2.careCircle.pendingInvite.firstName,
            invitedBy: SEED_PHASE2.careCircle.pendingInvite.invitedBy,
            role: SEED_PHASE2.careCircle.pendingInvite.role,
            grants: SEED_PHASE2.careCircle.pendingInvite.grants,
          },
        },
        rides: {
          uberTripId: SEED_PHASE2.rides.uberTripId,
          lyftTripId: SEED_PHASE2.rides.lyftTripId,
          enclaveRideId: SEED_PHASE2.rides.enclaveRideId,
        },
        grocery: {
          orderId: SEED_PHASE2.grocery.orderId,
          cartId: SEED_PHASE2.grocery.cartId,
          stapleName: SEED_PHASE2.grocery.stapleName,
        },
        medications: SEED_PHASE2.medications.map((m) => ({ medId: m.medId, name: m.name, rxcui: m.rxcui })),
        billPay: {
          portalPaymentId: SEED_PHASE2.billPay.portalPaymentId,
          plaidRollingAverageCents: SEED_PHASE2.billPay.plaidRollingAveragesCents["acct-grace-1"] ?? 14250,
          pendingCoSignPayee: SEED_PHASE2.billPay.pendingCoSignPayee,
          pendingCoSignAmountCents: SEED_PHASE2.billPay.pendingCoSignAmountCents,
        },
        homeServices: {
          trustedProId: SEED_PHASE2.homeServices.trustedProId,
          jobId: SEED_PHASE2.homeServices.jobId,
          trades: SEED_PHASE2.homeServices.trades,
        },
        benefits: {
          caseId: SEED_PHASE2.benefits.caseId,
          programId: SEED_PHASE2.benefits.programId,
        },
        vault: {
          sealedItemId: SEED_PHASE2.vault.sealedItemId,
          origin: SEED_PHASE2.vault.origin,
          epoch: SEED_PHASE2.vault.epoch,
          recoveryEscrowed: true,
          enclaveShareCommitmentHex: SEED_PHASE2.vault.enclaveShareCommitmentHex,
        },
        documents: SEED_PHASE2.documents.map((d) => ({ documentId: d.documentId, docCategory: d.docCategory })),
        voice: {
          telnyxCallControlId: SEED_PHASE2.voice.telnyxCallControlId,
          livekitRoomName: SEED_PHASE2.voice.livekitRoomName,
          poolDid: SEED_PHASE2.voice.poolDid,
        },
        kmsS3: {
          kmsKeyArn: SEED_PHASE2.kmsS3.kmsKeyArn,
          s3PhiBucket: SEED_PHASE2.kmsS3.s3PhiBucket,
          seededPhiObjectKey: SEED_PHASE2.kmsS3.seededPhiObjectKey,
          seededWormAuditKey: SEED_PHASE2.kmsS3.seededWormAuditKey,
        },
        controls: {
          enclaveHealth: `${args.phase2Origins.graceEnclaveOrigin}/api/product/enclave/health`,
          enclaveAuditChain: `${args.phase2Origins.graceEnclaveOrigin}/api/product/enclave/audit/chain`,
          enclavePrivacyShred: `${args.phase2Origins.graceEnclaveOrigin}/api/product/enclave/privacy/shred`,
          enclaveAdvanceRecovery: `${args.phase2Origins.graceEnclaveOrigin}/__control/advance-recovery`,
          telnyxInboundWebhook: `${args.phase2Origins.telnyxOrigin}/__control/inbound-webhook`,
          uberHealthAdvance: `${args.phase2Origins.uberHealthOrigin}/__control/advance`,
          lyftHealthcareAdvance: `${args.phase2Origins.lyftHealthcareOrigin}/__control/advance`,
          groceryAdvance: `${args.phase2Origins.groceryOrigin}/__control/advance`,
          ...(args.phase2Origins.mealmeOrigin
            ? {
                mealmeSetScenario: `${args.phase2Origins.mealmeOrigin}/__control/set_scenario`,
                mealmeAdvanceOrder: `${args.phase2Origins.mealmeOrigin}/__control/advance_order`,
                mealmeTriggerSubstitution: `${args.phase2Origins.mealmeOrigin}/__control/trigger_substitution`,
                mealmeState: `${args.phase2Origins.mealmeOrigin}/__control/state`,
              }
            : {}),
          checkbookPlaidRollingAverage: `${args.phase2Origins.checkbookPlaidOrigin}/__control/rolling-average`,
          livekitTokens: `${args.phase2Origins.livekitOrigin}/v1/tokens`,
          rxnormLookup: `${args.phase2Origins.rxnormOpenfdaOrigin}/REST/rxcui/11289/properties.json`,
          googlePlacesSearch: `${args.phase2Origins.googlePlacesOrigin}/v1/places:searchText`,
          awsKmsS3List: `${args.phase2Origins.awsKmsS3Origin}/${SEED_PHASE2.kmsS3.s3PhiBucket}`,
        },
      }
    : undefined;

  return {
    users: SEED_USERS,
    auth: {
      defaultSessionToken: args.defaultSessionToken,
      defaultEmailOtpCode: SEED_AUTH.defaultEmailOtpCode,
      defaultSmsOtpCode: SEED_AUTH.defaultSmsOtpCode,
      backupCodes: SEED_AUTH.backupCodes,
      emailInboxUrlTemplate: `${args.graceCloudOrigin}/api/test/inbox/{email}`,
      smsInboxUrlTemplate: `${args.graceCloudOrigin}/api/test/sms/{phone}`,
      authProvidersControlUrl: `${args.graceCloudOrigin}/__control/auth-providers`,
    },
    billing: {
      promoCodes: Object.keys(SEED_PROMO_CODES),
      billingControlUrl: `${args.graceCloudOrigin}/__control/billing`,
      stripeWebhookControlUrl: `${args.stripeOrigin}/__control/webhook`,
    },
    providerTriggers: {
      refusedPassword: SEED_AUTH.passwordTriggers.refused,
      twoFactorPassword: SEED_AUTH.passwordTriggers.twoFactorRequired,
      appPasswordRequired: SEED_AUTH.passwordTriggers.appPasswordRequired,
      manualServersDomain: SEED_AUTH.passwordTriggers.manualServersDomain,
    },
    controls: {
      graceCloudLlmMode: `${args.graceCloudOrigin}/__control/llm-mode`,
      graceCloudSpeechMode: `${args.graceCloudOrigin}/__control/speech-mode`,
      graceCloudDecision: `${args.graceCloudOrigin}/__control/decision`,
      graceCloudScript: `${args.graceCloudOrigin}/__control/script`,
      googleInjectEmail: `${args.googleOrigin}/__control/inject`,
      mailProvidersInject: `${args.mailProvidersOrigin}/__control/inject`,
      cartesiaTranscript: `${args.cartesiaOrigin}/__control/transcript`,
      connectivityMode: `${args.connectivityOrigin}/__control/mode`,
      dnsDomain: `${args.dnsAutoconfigOrigin}/__control/domain`,
      ...(phase2 ? phase2.controls : {}),
    },
    ...(phase2 ? { phase2 } : {}),
  };
}
