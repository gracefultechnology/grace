# Grace Cloud gateway

The Cloudflare Worker that fronts Grace Cloud. It serves Android App Links,
hardens the password-backup approval page, translates a signed-in browser's
same-origin session cookie into a bearer token on the hosted API routes,
enforces sender admission on modeled mutating routes, derives per-session
file-scope digests, keeps inference cache credentials behind a named egress
module, and rewrites the registered Stripe billing webhook path before
forwarding to `@elizaos/cloud-worker`.

- [Zone-1 HIPAA Enclave HTTP surface](./enclave.md)

## Domain

### Gateway actors and counters

Mutating gateway requests arrive from a signed-in Grace browser holding a
session credential, from an unauthenticated public caller completing email or
SMS sign-in verification, or from Stripe delivering a signed billing webhook.
Read-only endpoints serve public asset links, auth callbacks, approval pages,
auth providers and sessions, billing limits, subscription plans, session file
scopes, and Google mail and calendar reads.

```quint
type CloudActor = SignedInBrowser | StripeWebhookSender | PublicCaller
type CloudGateway = {
  speechConsented: bool,
  speechSessions: int,
  chatTurns: int,
  billingActions: int,
  webhooksDelivered: int,
  authChallenges: int,
  sessionActions: int,
  googleActions: int,
  decisionCalls: int,
}
pure val initial: CloudGateway = {
  speechConsented: false,
  speechSessions: 0,
  chatTurns: 0,
  billingActions: 0,
  webhooksDelivered: 0,
  authChallenges: 0,
  sessionActions: 0,
  googleActions: 0,
  decisionCalls: 0,
}
```

### Gateway counters never go negative and active speech always follows consent

```quint
pure def alwaysCountersNonNegative(g: CloudGateway): bool =
  g.speechSessions >= 0 and
  g.chatTurns >= 0 and
  g.billingActions >= 0 and
  g.webhooksDelivered >= 0 and
  g.authChallenges >= 0 and
  g.sessionActions >= 0 and
  g.googleActions >= 0 and
  g.decisionCalls >= 0

pure def alwaysActiveSpeechWasConsented(g: CloudGateway): bool =
  g.speechSessions > 0 implies g.speechConsented
```

## Story: Route hosted browser sessions and Stripe webhooks through Grace Cloud

> As Grace's hosted web app and billing backend, I want every HTTP route at the
> cloud gateway declared once with its method, path, and admitted sender, so
> that only a signed-in browser can invoke session-backed mutations, public
> callers can only invoke public sign-in verification routes, and only Stripe
> can deliver billing webhooks.

### Signed-in browser mutations drive chat, billing, cloud speech, session management, Google actions, and decisions

```quint
pure def canForwardChat(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def forwardChat(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, chatTurns: g.chatTurns + 1 }

pure def canRedeemSubscription(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def redeemSubscription(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, billingActions: g.billingActions + 1 }

pure def canStartCheckout(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def startCheckout(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, billingActions: g.billingActions + 1 }

pure def canOpenPortal(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def openPortal(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, billingActions: g.billingActions + 1 }

pure def canRecordSpeechConsent(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def recordSpeechConsent(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, speechConsented: true }

pure def canOpenSpeechSession(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def openSpeechSession(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, speechConsented: true, speechSessions: g.speechSessions + 1 }

pure def canRevokeSpeechSession(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser and g.speechSessions > 0

pure def revokeSpeechSession(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, speechSessions: g.speechSessions - 1 }

pure def canRefreshSession(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def refreshSession(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, sessionActions: g.sessionActions + 1 }

pure def canLogoutSession(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def logoutSession(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, sessionActions: g.sessionActions + 1 }

pure def canAuthorizeDevice(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def authorizeDevice(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, sessionActions: g.sessionActions + 1 }

pure def canInitiateGoogleConnect(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def initiateGoogleConnect(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canDisconnectGoogle(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def disconnectGoogle(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canTrashGoogleMail(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def trashGoogleMail(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canSendGoogleMail(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def sendGoogleMail(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canChangeGoogleCalendar(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def changeGoogleCalendar(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canChangeGoogleReminder(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def changeGoogleReminder(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canRequestDecision(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def requestDecision(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, decisionCalls: g.decisionCalls + 1 }
```

### Public callers request and verify email and SMS sign-in codes

```quint
pure def canSendEmailCode(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def sendEmailCode(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canVerifyEmailCode(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def verifyEmailCode(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canSendSmsCode(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def sendSmsCode(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canVerifySmsCode(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def verifySmsCode(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }
```

### Stripe delivers billing webhooks at its registered route

```quint
pure def canDeliverStripeWebhook(g: CloudGateway, by: CloudActor): bool =
  by == StripeWebhookSender

pure def deliverStripeWebhook(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, webhooksDelivered: g.webhooksDelivered + 1 }
```

### Chat turns, webhooks, and decisions only advance through their own routes

```quint
pure def stepCountersOnlyAdvanceOnTheirRoute(before: CloudGateway, via: str, after: CloudGateway): bool =
  (after.chatTurns > before.chatTurns implies via == "forwardChat") and
  (after.webhooksDelivered > before.webhooksDelivered implies via == "deliverStripeWebhook") and
  (after.decisionCalls > before.decisionCalls implies via == "requestDecision")
```

### Speech sessions, chat, billing, webhooks, auth challenges, session actions, Google actions, and decisions are all reachable

```quint
pure def sometimesSpeechActive(g: CloudGateway): bool = g.speechSessions > 0
pure def sometimesChatAndBillingUsed(g: CloudGateway): bool = g.chatTurns > 0 and g.billingActions > 0
pure def sometimesWebhookDelivered(g: CloudGateway): bool = g.webhooksDelivered > 0
pure def sometimesAuthAndGoogleUsed(g: CloudGateway): bool =
  g.authChallenges > 0 and g.sessionActions > 0 and g.googleActions > 0 and g.decisionCalls > 0
```

### Read-only routes serve asset links, callbacks, approval pages, auth metadata, billing, file scopes, and Google reads

```quint
import endpoint.* from "../kinds/endpoint"

pure val assetLinksRoute: Endpoint = { method: Get, path: "/.well-known/assetlinks.json", does: "", as: "", machine: reflected }
pure val androidCallbackRoute: Endpoint = { method: Get, path: "/android/auth/callback", does: "", as: "", machine: reflected }
pure val passwordApproveRoute: Endpoint = { method: Get, path: "/android/passwords/approve", does: "", as: "", machine: reflected }
pure val filesScopeRoute: Endpoint = { method: Get, path: "/api/product/files/scope", does: "", as: "", machine: reflected }
pure val authProvidersRoute: Endpoint = { method: Get, path: "/api/auth/providers", does: "", as: "", machine: reflected }
pure val authSessionRoute: Endpoint = { method: Get, path: "/api/auth/session", does: "", as: "", machine: reflected }
pure val billingLimitsRoute: Endpoint = { method: Get, path: "/api/v1/billing/limits", does: "", as: "", machine: reflected }
pure val subscriptionPlansRoute: Endpoint = { method: Get, path: "/api/v1/subscriptions/plans", does: "", as: "", machine: reflected }
pure val googleStatusRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/status", does: "", as: "", machine: reflected }
pure val googleGmailInboxArrivalRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/inbox-v1/arrival", does: "", as: "", machine: reflected }
pure val googleGmailTriageRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/triage", does: "", as: "", machine: reflected }
pure val googleGmailReadRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/read", does: "", as: "", machine: reflected }
pure val googleGmailAttachmentRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/attachment", does: "", as: "", machine: reflected }
pure val googleGmailSendStatusRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/send/status", does: "", as: "", machine: reflected }
pure val googleCalendarFeedRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/calendar/feed", does: "", as: "", machine: reflected }
pure val googleCalendarSeriesRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/calendar/series", does: "", as: "", machine: reflected }
pure val googleCalendarReminderEventRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/calendar/reminder/event", does: "", as: "", machine: reflected }
```

### Hosted browser mutation routes require a signed-in browser sender

```quint
pure val chatCompletionsRoute: Endpoint = { method: Post, path: "/api/v1/chat/completions", does: "forwardChat", as: senderName(SignedInBrowser), machine: reflected }
pure val subscriptionRedeemRoute: Endpoint = { method: Post, path: "/api/v1/subscription/redeem", does: "redeemSubscription", as: senderName(SignedInBrowser), machine: reflected }
pure val subscriptionCheckoutRoute: Endpoint = { method: Post, path: "/api/v1/subscriptions/checkout", does: "startCheckout", as: senderName(SignedInBrowser), machine: reflected }
pure val subscriptionPortalRoute: Endpoint = { method: Post, path: "/api/v1/subscriptions/portal", does: "openPortal", as: senderName(SignedInBrowser), machine: reflected }
pure val speechConsentRoute: Endpoint = { method: Post, path: "/api/v1/voice/speech/consent", does: "recordSpeechConsent", as: senderName(SignedInBrowser), machine: reflected }
pure val speechSessionRoute: Endpoint = { method: Post, path: "/api/v1/voice/speech/session", does: "openSpeechSession", as: senderName(SignedInBrowser), machine: reflected }
pure val speechRevokeRoute: Endpoint = { method: Post, path: "/api/v1/voice/speech/session/:id/revoke", does: "revokeSpeechSession", as: senderName(SignedInBrowser), machine: reflected }
pure val authRefreshRoute: Endpoint = { method: Post, path: "/api/auth/refresh", does: "refreshSession", as: senderName(SignedInBrowser), machine: reflected }
pure val authLogoutRoute: Endpoint = { method: Post, path: "/api/auth/logout", does: "logoutSession", as: senderName(SignedInBrowser), machine: reflected }
pure val authDeviceAuthorizeRoute: Endpoint = { method: Post, path: "/api/auth/device/authorize", does: "authorizeDevice", as: senderName(SignedInBrowser), machine: reflected }
pure val googleConnectInitiateRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/connect/initiate", does: "initiateGoogleConnect", as: senderName(SignedInBrowser), machine: reflected }
pure val googleDisconnectRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/disconnect", does: "disconnectGoogle", as: senderName(SignedInBrowser), machine: reflected }
pure val googleGmailTrashRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/gmail/trash", does: "trashGoogleMail", as: senderName(SignedInBrowser), machine: reflected }
pure val googleGmailSendRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/gmail/send", does: "sendGoogleMail", as: senderName(SignedInBrowser), machine: reflected }
pure val googleCalendarChangeRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/calendar/change", does: "changeGoogleCalendar", as: senderName(SignedInBrowser), machine: reflected }
pure val googleCalendarReminderRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/calendar/reminder", does: "changeGoogleReminder", as: senderName(SignedInBrowser), machine: reflected }
pure val decisionsRoute: Endpoint = { method: Post, path: "/api/v1/decisions", does: "requestDecision", as: senderName(SignedInBrowser), machine: reflected }
```

### Public sign-in challenge routes accept public callers

```quint
pure val authEmailSendRoute: Endpoint = { method: Post, path: "/api/auth/email/send", does: "sendEmailCode", as: senderName(PublicCaller), machine: reflected }
pure val authEmailVerifyRoute: Endpoint = { method: Post, path: "/api/auth/email/verify", does: "verifyEmailCode", as: senderName(PublicCaller), machine: reflected }
pure val authSmsSendRoute: Endpoint = { method: Post, path: "/api/auth/sms/send", does: "sendSmsCode", as: senderName(PublicCaller), machine: reflected }
pure val authSmsVerifyRoute: Endpoint = { method: Post, path: "/api/auth/sms/verify", does: "verifySmsCode", as: senderName(PublicCaller), machine: reflected }
```

### Billing webhook delivery requires the Stripe webhook sender

```quint
pure val stripeWebhookRoute: Endpoint = { method: Post, path: "/api/v1/billing/webhook", does: "deliverStripeWebhook", as: senderName(StripeWebhookSender), machine: reflected }
```

## Story: Keep browser session tokens secret at the cloud gateway

> As a signed-in person using Grace on the web, I want my browser session
> cookie to remain secret at the gateway and leave only into the upstream
> bearer authorization header or a one-way SHA-256 scope digest, so that it
> can never be logged, echoed, or leaked into responses.

### Browser session tokens are secret and only leave through named egress sinks

```quint
type SecretSessionToken = str

pure def declassifySessionPresent(token: SecretSessionToken): bool = token != ""
pure def declassifyToBearerHeader(token: SecretSessionToken): str = token
pure def declassifyToScopeDigest(token: SecretSessionToken): str = token
```

## Story: Keep inference cache credentials secret at the cloud gateway

> As Grace Cloud's operator, I want the inference cache REST token to remain
> secret at the gateway and migration CLI and leave only through its named
> cache egress module, so that it can never be logged, echoed, or leaked into
> responses.

### Inference cache tokens are secret and only leave into cache bindings

```quint
type SecretCacheToken = str

pure def declassifyCacheTokenPresent(token: SecretCacheToken): bool = token != ""
pure def declassifyToCacheHeader(token: SecretCacheToken): str = token
```
