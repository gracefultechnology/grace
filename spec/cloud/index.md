# Grace Cloud gateway

The Cloudflare Worker that fronts Grace Cloud. It serves Android App Links,
hardens the password-backup approval page, translates a signed-in browser's
same-origin session cookie into a bearer token on the hosted API routes, leaves
that cookie as it is on password-backup approval and on the Google routes that
recognize a browser by it, enforces sender admission on every modeled mutating
route, validates checked cookie and route parameter shapes, derives per-session
file-scope digests, keeps refresh cookies, inference cache credentials, and
database connection strings behind named secrets and egress modules, and
rewrites the registered Stripe billing webhook path before forwarding to
`@elizaos/cloud-worker`.

- [Zone-1 HIPAA Enclave HTTP surface](./enclave.md)
- [Private provider adapter service](./providerAdapters.md)

## Domain

### Gateway actors and counters

Mutating gateway requests arrive from a signed-in Grace browser holding a
validated session credential, from an unauthenticated public caller completing
email, SMS, or mobile sign-in verification, or from Stripe delivering a signed
billing webhook. Read-only endpoints serve public health checks, asset links,
auth callbacks, approval pages, file import links, speech WebSocket upgrades,
auth providers and sessions, user profile, mobile config, billing limits,
subscription plans, session file scopes, device reminders and attachments,
Google mail and calendar reads, and provider-neutral mail and calendar reads.
Password backup readiness, its approval page and the saved backup itself are
also read-only: the backup service checks the tablet's own proof for the backup.
The configured web origin may preflight declared browser API routes. A
preflight neither dispatches to a provider nor advances any gateway counter.
Early gateway refusals on those methods and paths retain their status and body
and are readable by the configured browser origin. This lets a signed-out
browser read the refresh refusal and present sign-in. Foreign origins and
webhook routes receive no browser CORS grant from the gateway.
The Google sign-in callback goes to the identity service for state and code
verification.
The Google Workspace consent callbacks reach the connector with their query
intact so it can verify each attempt's state and authorization code.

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
  providerActions: int,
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
  providerActions: 0,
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
  g.providerActions >= 0 and
  g.decisionCalls >= 0

pure def alwaysActiveSpeechWasConsented(g: CloudGateway): bool =
  g.speechSessions > 0 implies g.speechConsented
```

### Session cookies, refresh cookies, and route parameters pass checked validation before admission

A browser session cookie carries exactly one `__Host-eliza-session` entry with
the 57-character `eliza_session_<43>` token shape and safe cookie characters. A
browser refresh cookie carries exactly one non-empty safe entry. Route
parameters are non-empty single path segments, and speech session identifiers
additionally carry a 36-character UUID format.

```quint
type SessionCookieClaim = {
  cookieCount: int,
  hasSessionPrefix: bool,
  tokenLength: int,
  safeChars: bool,
  sessionFormat: bool,
}
pure def validSessionToken(claim: SessionCookieClaim): bool =
  claim.cookieCount == 1 and
  claim.hasSessionPrefix and
  claim.tokenLength == 57 and
  claim.safeChars and
  claim.sessionFormat

type RefreshCookieClaim = {
  cookieCount: int,
  tokenLength: int,
  safeChars: bool,
}
pure def validRefreshToken(claim: RefreshCookieClaim): bool =
  claim.cookieCount == 1 and
  claim.tokenLength > 0 and
  claim.safeChars

type RouteParam = {
  value: str,
  length: int,
  hasSlash: bool,
  uuidFormat: bool,
}
pure def validPathSegment(param: RouteParam): bool =
  param.value != "" and param.length > 0 and not(param.hasSlash)

pure def validUuidParam(param: RouteParam): bool =
  validPathSegment(param) and param.length == 36 and param.uuidFormat
```

## Story: Route hosted browser sessions and Stripe webhooks through Grace Cloud

> As Grace's hosted web app and billing backend, I want every HTTP route at the
> cloud gateway declared once with its method, path, and admitted sender, so
> that only a signed-in browser can invoke session-backed mutations, public
> callers can only invoke public sign-in verification routes, and only Stripe
> can deliver billing webhooks.

### Signed-in browser mutations drive chat, billing, cloud speech, session management, Google actions, provider connections, and decisions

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

pure def canApprovePasswordBackup(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def approvePasswordBackup(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, sessionActions: g.sessionActions + 1 }

pure def canInitiateGoogleConnect(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def initiateGoogleConnect(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canConnectGoogleNative(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def connectGoogleNative(g: CloudGateway, by: CloudActor): CloudGateway =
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

pure def canCreateGoogleGmailOperation(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def createGoogleGmailOperation(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canDispatchGoogleGmailOperation(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def dispatchGoogleGmailOperation(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canSaveGoogleGmailDraft(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def saveGoogleGmailDraft(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canDeleteGoogleGmailDraft(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def deleteGoogleGmailDraft(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canChangeGoogleCalendar(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def changeGoogleCalendar(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canChangeGoogleReminder(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def changeGoogleReminder(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canUpdateDeviceReminder(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def updateDeviceReminder(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canCreateGoogleCalendarEvent(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def createGoogleCalendarEvent(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canUpdateGoogleCalendarEvent(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def updateGoogleCalendarEvent(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canDeleteGoogleCalendarEvent(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def deleteGoogleCalendarEvent(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, googleActions: g.googleActions + 1 }

pure def canStartProviderSession(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def startProviderSession(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, providerActions: g.providerActions + 1 }

pure def canCancelProviderSession(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def cancelProviderSession(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, providerActions: g.providerActions + 1 }

pure def canConnectOtherProvider(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def connectOtherProvider(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, providerActions: g.providerActions + 1 }

pure def canCreateProviderMailOperation(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def createProviderMailOperation(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, providerActions: g.providerActions + 1 }

pure def canDispatchProviderMailOperation(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def dispatchProviderMailOperation(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, providerActions: g.providerActions + 1 }

pure def canSaveProviderMailDraft(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def saveProviderMailDraft(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, providerActions: g.providerActions + 1 }

pure def canDeleteProviderMailDraft(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def deleteProviderMailDraft(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, providerActions: g.providerActions + 1 }

pure def canCreateProviderCalendarEvent(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def createProviderCalendarEvent(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, providerActions: g.providerActions + 1 }

pure def canUpdateProviderCalendarEvent(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def updateProviderCalendarEvent(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, providerActions: g.providerActions + 1 }

pure def canDeleteProviderCalendarEvent(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def deleteProviderCalendarEvent(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, providerActions: g.providerActions + 1 }

pure def canRequestDecision(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def requestDecision(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, decisionCalls: g.decisionCalls + 1 }
```

### Public callers request and verify email, SMS, and mobile sign-in challenges

On a public route the gateway asks as a public caller whatever credential the
request carries, so holding a session or a device credential never refuses it.
The identity service checks the credential itself.

```quint
pure def callerOnRoute(admitted: CloudActor, presented: CloudActor): CloudActor =
  if (admitted == PublicCaller) PublicCaller else presented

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

pure def canExchangeMobileGoogle(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def exchangeMobileGoogle(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canAcknowledgeMobileAuth(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def acknowledgeMobileAuth(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }
```

### Grace Android completes email sign-in and manages its device credential

Grace Cloud forwards native email challenge requests, code verification, grant
exchange, renewal, and temporary session logout to the identity service for
proof validation. The tablet refreshes or ends its mail lease with the lease's
own refresh credential, which the identity service also validates. Google
sign-in on the tablet starts with a one-time challenge. A tablet approved in a
browser by an older build can still exchange, acknowledge, lease, renew and
revoke that approval with its own proof. The tablet exchanges a password-backup
approval, saves its backup and deletes it with the proof of that one operation,
which the backup service validates. Connecting a device or revoking its current
key requires an explicit bearer. These routes do not acquire authorization from
browser cookies or receive browser CORS grants.

An update never signs a tablet out. Every minute the Worker rewrites device
grants that an earlier release stored under its own names, a bounded page at a
time, and leaves the rest to the next minute. Until its grant is rewritten a
tablet is asked to try again. A grant that needs no rewriting is not touched.
Only the Worker that reads the new names writes them, never the migration
command, because an earlier Worker still serving could not read them. A database
that does not answer holds up neither the minute's other work nor the next
minute, and a rewriting that is refused is logged with its cause.

```quint
pure def canSendMobileEmailCode(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def sendMobileEmailCode(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canVerifyMobileEmailCode(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def verifyMobileEmailCode(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canConnectMobileDevice(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def connectMobileDevice(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, sessionActions: g.sessionActions + 1 }

pure def canExchangeMobileDeviceGrant(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def exchangeMobileDeviceGrant(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canRenewMobileDeviceGrant(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def renewMobileDeviceGrant(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canCloseMobileSignInSession(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def closeMobileSignInSession(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, sessionActions: g.sessionActions + 1 }

pure def canRevokeMobileDeviceKey(g: CloudGateway, by: CloudActor): bool =
  by == SignedInBrowser

pure def revokeMobileDeviceKey(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, sessionActions: g.sessionActions + 1 }

pure def canRefreshMobileMailLease(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def refreshMobileMailLease(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canEndMobileMailLease(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def endMobileMailLease(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, sessionActions: g.sessionActions + 1 }

pure def canStartMobileGoogleSignIn(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def startMobileGoogleSignIn(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canExchangeDeviceApproval(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def exchangeDeviceApproval(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canAcknowledgeDeviceApproval(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def acknowledgeDeviceApproval(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canRefreshDeviceMailLease(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def refreshDeviceMailLease(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canRenewDeviceApproval(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def renewDeviceApproval(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canRevokeDeviceApproval(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def revokeDeviceApproval(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, sessionActions: g.sessionActions + 1 }

pure def canExchangePasswordBackupApproval(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def exchangePasswordBackupApproval(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, authChallenges: g.authChallenges + 1 }

pure def canSavePasswordBackup(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def savePasswordBackup(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, sessionActions: g.sessionActions + 1 }

pure def canDeletePasswordBackup(g: CloudGateway, by: CloudActor): bool =
  by == PublicCaller

pure def deletePasswordBackup(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, sessionActions: g.sessionActions + 1 }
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

### Speech sessions, chat, billing, webhooks, auth challenges, session actions, Google actions, provider actions, and decisions are all reachable

```quint
pure def sometimesSpeechActive(g: CloudGateway): bool = g.speechSessions > 0
pure def sometimesChatAndBillingUsed(g: CloudGateway): bool = g.chatTurns > 0 and g.billingActions > 0
pure def sometimesWebhookDelivered(g: CloudGateway): bool = g.webhooksDelivered > 0
pure def sometimesAuthAndGoogleUsed(g: CloudGateway): bool =
  g.authChallenges > 0 and g.sessionActions > 0 and g.googleActions > 0 and g.decisionCalls > 0
pure def sometimesProviderActionsUsed(g: CloudGateway): bool = g.providerActions > 0
```

### Read-only routes serve health, asset links, callbacks, approval pages, auth metadata, user profile, billing, file scopes, speech WebSockets, Google reads, and provider reads

```quint
import endpoint.* from "../kinds/endpoint"

pure val healthRoute: Endpoint = { method: Get, path: "/api/health", does: "", as: "", machine: reflected }
pure val assetLinksRoute: Endpoint = { method: Get, path: "/.well-known/assetlinks.json", does: "", as: "", machine: reflected }
pure val androidCallbackRoute: Endpoint = { method: Get, path: "/android/auth/callback", does: "", as: "", machine: reflected }
pure val passwordApproveRoute: Endpoint = { method: Get, path: "/android/passwords/approve", does: "", as: "", machine: reflected }
pure val androidFilesImportRoute: Endpoint = { method: Get, path: "/android/files/import", does: "", as: "", machine: reflected }
pure val filesScopeRoute: Endpoint = { method: Get, path: "/api/product/files/scope", does: "", as: "", machine: reflected }
pure val authProvidersRoute: Endpoint = { method: Get, path: "/api/auth/providers", does: "", as: "", machine: reflected }
pure val authSessionRoute: Endpoint = { method: Get, path: "/api/auth/session", does: "", as: "", machine: reflected }
pure val authGoogleStartRoute: Endpoint = { method: Get, path: "/api/auth/google/start", does: "", as: "", machine: reflected }
pure val authGoogleCallbackRoute: Endpoint = { method: Get, path: "/api/auth/google/callback", does: "", as: "", machine: reflected }
pure val userProfileRoute: Endpoint = { method: Get, path: "/api/v1/user", does: "", as: "", machine: reflected }
pure val mobileConfigRoute: Endpoint = { method: Get, path: "/api/v1/app-auth/mobile/config", does: "", as: "", machine: reflected }
pure val passwordBackupReadinessRoute: Endpoint = { method: Get, path: "/api/v1/app-auth/mobile/password-backup/readiness", does: "", as: "", machine: reflected }
pure val passwordBackupApprovalRoute: Endpoint = { method: Get, path: "/api/v1/app-auth/mobile/password-backup/approve", does: "", as: "", machine: reflected }
pure val passwordBackupReadRoute: Endpoint = { method: Get, path: "/api/v1/app-auth/mobile/password-backup", does: "", as: "", machine: reflected }
pure val speechWsRoute: Endpoint = { method: Get, path: "/api/v1/voice/speech/ws", does: "", as: "", machine: reflected }
pure val billingLimitsRoute: Endpoint = { method: Get, path: "/api/v1/billing/limits", does: "", as: "", machine: reflected }
pure val subscriptionPlansRoute: Endpoint = { method: Get, path: "/api/v1/subscriptions/plans", does: "", as: "", machine: reflected }
pure val calendarRemindersDeviceReadRoute: Endpoint = { method: Get, path: "/api/v1/calendar-reminders/device", does: "", as: "", machine: reflected }
pure val googleAttachmentsDeviceRoute: Endpoint = { method: Get, path: "/api/v1/google-attachments/device", does: "", as: "", machine: reflected }
pure val googleStatusRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/status", does: "", as: "", machine: reflected }
pure val googleAccountsRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/accounts", does: "", as: "", machine: reflected }
pure val googleConnectCallbackRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/connect/callback", does: "", as: "", machine: reflected }
pure val googleManagedConnectCallbackRoute: Endpoint = { method: Get, path: "/api/v1/oauth/google/callback", does: "", as: "", machine: reflected }
pure val googleGmailInboxArrivalRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/inbox-v1/arrival", does: "", as: "", machine: reflected }
pure val googleGmailInboxCapabilitiesRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/inbox-v1/capabilities", does: "", as: "", machine: reflected }
pure val googleGmailInboxThreadRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/inbox-v1/thread", does: "", as: "", machine: reflected }
pure val googleGmailInboxAttachmentRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/inbox-v1/attachment", does: "", as: "", machine: reflected }
pure val googleGmailInboxDraftsRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/inbox-v1/drafts", does: "", as: "", machine: reflected }
pure val googleGmailInboxDraftRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/inbox-v1/draft", does: "", as: "", machine: reflected }
pure val googleGmailInboxOperationRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/inbox-v1/operations/:id", does: "", as: "", machine: reflected }
pure val googleGmailTriageRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/triage", does: "", as: "", machine: reflected }
pure val googleGmailSearchRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/search", does: "", as: "", machine: reflected }
pure val googleGmailContactsRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/contacts", does: "", as: "", machine: reflected }
pure val googleGmailReadRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/read", does: "", as: "", machine: reflected }
pure val googleGmailAttachmentRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/attachment", does: "", as: "", machine: reflected }
pure val googleGmailSendStatusRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/gmail/send/status", does: "", as: "", machine: reflected }
pure val googleCalendarFeedRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/calendar/feed", does: "", as: "", machine: reflected }
pure val googleCalendarEventsRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/calendar/events", does: "", as: "", machine: reflected }
pure val googleCalendarEventReadRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/calendar/events/:id", does: "", as: "", machine: reflected }
pure val googleCalendarSeriesRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/calendar/series", does: "", as: "", machine: reflected }
pure val googleCalendarReminderEventRoute: Endpoint = { method: Get, path: "/api/v1/eliza/google/calendar/reminder/event", does: "", as: "", machine: reflected }
pure val providerConnectionSessionReadRoute: Endpoint = { method: Get, path: "/api/v1/eliza/connections/sessions/:id", does: "", as: "", machine: reflected }
pure val providerMailAccountsRoute: Endpoint = { method: Get, path: "/api/v1/eliza/mail/:slug/accounts", does: "", as: "", machine: reflected }
pure val providerMailSearchRoute: Endpoint = { method: Get, path: "/api/v1/eliza/mail/:slug/search", does: "", as: "", machine: reflected }
pure val providerMailContactsRoute: Endpoint = { method: Get, path: "/api/v1/eliza/mail/:slug/contacts", does: "", as: "", machine: reflected }
pure val providerMailInboxDraftsRoute: Endpoint = { method: Get, path: "/api/v1/eliza/mail/:slug/inbox-v1/drafts", does: "", as: "", machine: reflected }
pure val providerMailInboxDraftRoute: Endpoint = { method: Get, path: "/api/v1/eliza/mail/:slug/inbox-v1/draft", does: "", as: "", machine: reflected }
pure val providerMailInboxAttachmentRoute: Endpoint = { method: Get, path: "/api/v1/eliza/mail/:slug/inbox-v1/attachment", does: "", as: "", machine: reflected }
pure val providerMailInboxOperationRoute: Endpoint = { method: Get, path: "/api/v1/eliza/mail/:slug/inbox-v1/operations/:id", does: "", as: "", machine: reflected }
pure val providerCalendarFeedRoute: Endpoint = { method: Get, path: "/api/v1/eliza/calendar/:slug/feed", does: "", as: "", machine: reflected }
pure val providerCalendarEventReadRoute: Endpoint = { method: Get, path: "/api/v1/eliza/calendar/:slug/events/:id", does: "", as: "", machine: reflected }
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
pure val passwordBackupRoute: Endpoint = { method: Post, path: "/api/v1/app-auth/mobile/password-backup", does: "approvePasswordBackup", as: senderName(SignedInBrowser), machine: reflected }
pure val googleConnectInitiateRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/connect/initiate", does: "initiateGoogleConnect", as: senderName(SignedInBrowser), machine: reflected }
pure val googleConnectNativeRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/connect/native", does: "connectGoogleNative", as: senderName(SignedInBrowser), machine: reflected }
pure val googleDisconnectRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/disconnect", does: "disconnectGoogle", as: senderName(SignedInBrowser), machine: reflected }
pure val googleGmailTrashRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/gmail/trash", does: "trashGoogleMail", as: senderName(SignedInBrowser), machine: reflected }
pure val googleGmailSendRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/gmail/send", does: "sendGoogleMail", as: senderName(SignedInBrowser), machine: reflected }
pure val googleGmailInboxOperationsRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/gmail/inbox-v1/operations", does: "createGoogleGmailOperation", as: senderName(SignedInBrowser), machine: reflected }
pure val googleGmailInboxOperationDispatchRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/gmail/inbox-v1/operations/:id/dispatch", does: "dispatchGoogleGmailOperation", as: senderName(SignedInBrowser), machine: reflected }
pure val googleGmailDraftsCreateRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/gmail/drafts", does: "saveGoogleGmailDraft", as: senderName(SignedInBrowser), machine: reflected }
pure val googleGmailDraftDeleteRoute: Endpoint = { method: Delete, path: "/api/v1/eliza/google/gmail/drafts/:id", does: "deleteGoogleGmailDraft", as: senderName(SignedInBrowser), machine: reflected }
pure val googleCalendarChangeRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/calendar/change", does: "changeGoogleCalendar", as: senderName(SignedInBrowser), machine: reflected }
pure val googleCalendarReminderRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/calendar/reminder", does: "changeGoogleReminder", as: senderName(SignedInBrowser), machine: reflected }
pure val calendarRemindersDeviceWriteRoute: Endpoint = { method: Post, path: "/api/v1/calendar-reminders/device", does: "updateDeviceReminder", as: senderName(SignedInBrowser), machine: reflected }
pure val googleCalendarEventCreateRoute: Endpoint = { method: Post, path: "/api/v1/eliza/google/calendar/events", does: "createGoogleCalendarEvent", as: senderName(SignedInBrowser), machine: reflected }
pure val googleCalendarEventUpdateRoute: Endpoint = { method: Patch, path: "/api/v1/eliza/google/calendar/events/:id", does: "updateGoogleCalendarEvent", as: senderName(SignedInBrowser), machine: reflected }
pure val googleCalendarEventDeleteRoute: Endpoint = { method: Delete, path: "/api/v1/eliza/google/calendar/events/:id", does: "deleteGoogleCalendarEvent", as: senderName(SignedInBrowser), machine: reflected }
pure val providerConnectionSessionCreateRoute: Endpoint = { method: Post, path: "/api/v1/eliza/connections/:provider/sessions", does: "startProviderSession", as: senderName(SignedInBrowser), machine: reflected }
pure val providerConnectionSessionDeleteRoute: Endpoint = { method: Delete, path: "/api/v1/eliza/connections/sessions/:id", does: "cancelProviderSession", as: senderName(SignedInBrowser), machine: reflected }
pure val providerConnectionOtherRoute: Endpoint = { method: Post, path: "/api/v1/eliza/connections/other", does: "connectOtherProvider", as: senderName(SignedInBrowser), machine: reflected }
pure val providerMailInboxOperationsRoute: Endpoint = { method: Post, path: "/api/v1/eliza/mail/:slug/inbox-v1/operations", does: "createProviderMailOperation", as: senderName(SignedInBrowser), machine: reflected }
pure val providerMailInboxOperationDispatchRoute: Endpoint = { method: Post, path: "/api/v1/eliza/mail/:slug/inbox-v1/operations/:id/dispatch", does: "dispatchProviderMailOperation", as: senderName(SignedInBrowser), machine: reflected }
pure val providerMailDraftsCreateRoute: Endpoint = { method: Post, path: "/api/v1/eliza/mail/:slug/drafts", does: "saveProviderMailDraft", as: senderName(SignedInBrowser), machine: reflected }
pure val providerMailDraftDeleteRoute: Endpoint = { method: Delete, path: "/api/v1/eliza/mail/:slug/drafts/:id", does: "deleteProviderMailDraft", as: senderName(SignedInBrowser), machine: reflected }
pure val providerCalendarEventCreateRoute: Endpoint = { method: Post, path: "/api/v1/eliza/calendar/:slug/events", does: "createProviderCalendarEvent", as: senderName(SignedInBrowser), machine: reflected }
pure val providerCalendarEventUpdateRoute: Endpoint = { method: Patch, path: "/api/v1/eliza/calendar/:slug/events/:id", does: "updateProviderCalendarEvent", as: senderName(SignedInBrowser), machine: reflected }
pure val providerCalendarEventDeleteRoute: Endpoint = { method: Delete, path: "/api/v1/eliza/calendar/:slug/events/:id", does: "deleteProviderCalendarEvent", as: senderName(SignedInBrowser), machine: reflected }
pure val decisionsRoute: Endpoint = { method: Post, path: "/api/v1/decisions", does: "requestDecision", as: senderName(SignedInBrowser), machine: reflected }
```

### Public sign-in challenge routes accept public callers

```quint
pure val authEmailSendRoute: Endpoint = { method: Post, path: "/api/auth/email/send", does: "sendEmailCode", as: senderName(PublicCaller), machine: reflected }
pure val authEmailVerifyRoute: Endpoint = { method: Post, path: "/api/auth/email/verify", does: "verifyEmailCode", as: senderName(PublicCaller), machine: reflected }
pure val authSmsSendRoute: Endpoint = { method: Post, path: "/api/auth/sms/send", does: "sendSmsCode", as: senderName(PublicCaller), machine: reflected }
pure val authSmsVerifyRoute: Endpoint = { method: Post, path: "/api/auth/sms/verify", does: "verifySmsCode", as: senderName(PublicCaller), machine: reflected }
pure val mobileGoogleAuthRoute: Endpoint = { method: Post, path: "/api/v1/app-auth/mobile/google", does: "exchangeMobileGoogle", as: senderName(PublicCaller), machine: reflected }
pure val mobileAuthAckRoute: Endpoint = { method: Post, path: "/api/v1/app-auth/mobile/ack", does: "acknowledgeMobileAuth", as: senderName(PublicCaller), machine: reflected }
```

### Native sign-in routes serve the Android enrollment flow

```quint
pure val mobileEmailSendRoute: Endpoint = { method: Post, path: "/api/v1/auth/email/code/send", does: "sendMobileEmailCode", as: senderName(PublicCaller), machine: reflected }
pure val mobileEmailVerifyRoute: Endpoint = { method: Post, path: "/api/v1/auth/email/code/verify", does: "verifyMobileEmailCode", as: senderName(PublicCaller), machine: reflected }
pure val mobileConnectRoute: Endpoint = { method: Post, path: "/api/v1/app-auth/connect", does: "connectMobileDevice", as: senderName(SignedInBrowser), machine: reflected }
pure val mobileTokenRoute: Endpoint = { method: Post, path: "/api/v1/app-auth/mobile/token", does: "exchangeMobileDeviceGrant", as: senderName(PublicCaller), machine: reflected }
pure val mobileRenewRoute: Endpoint = { method: Post, path: "/api/v1/app-auth/mobile/renew", does: "renewMobileDeviceGrant", as: senderName(PublicCaller), machine: reflected }
pure val mobileSessionLogoutRoute: Endpoint = { method: Post, path: "/api/v1/auth/logout", does: "closeMobileSignInSession", as: senderName(PublicCaller), machine: reflected }
pure val mobileKeyRevokeRoute: Endpoint = { method: Delete, path: "/api/v1/api-keys/current", does: "revokeMobileDeviceKey", as: senderName(SignedInBrowser), machine: reflected }
pure val mobileLeaseRefreshRoute: Endpoint = { method: Post, path: "/api/v1/app-auth/mobile/lease", does: "refreshMobileMailLease", as: senderName(PublicCaller), machine: reflected }
pure val mobileLeaseEndRoute: Endpoint = { method: Delete, path: "/api/v1/app-auth/mobile/lease", does: "endMobileMailLease", as: senderName(PublicCaller), machine: reflected }
pure val mobileGoogleChallengeRoute: Endpoint = { method: Post, path: "/api/v1/auth/google/native/challenge", does: "startMobileGoogleSignIn", as: senderName(PublicCaller), machine: reflected }
pure val deviceExchangeRoute: Endpoint = { method: Post, path: "/api/auth/device/exchange", does: "exchangeDeviceApproval", as: senderName(PublicCaller), machine: reflected }
pure val deviceAckRoute: Endpoint = { method: Post, path: "/api/auth/device/ack", does: "acknowledgeDeviceApproval", as: senderName(PublicCaller), machine: reflected }
pure val deviceLeaseRoute: Endpoint = { method: Post, path: "/api/auth/device/lease", does: "refreshDeviceMailLease", as: senderName(PublicCaller), machine: reflected }
pure val deviceRenewRoute: Endpoint = { method: Post, path: "/api/auth/device/renew", does: "renewDeviceApproval", as: senderName(PublicCaller), machine: reflected }
pure val deviceRevokeRoute: Endpoint = { method: Post, path: "/api/auth/device/revoke", does: "revokeDeviceApproval", as: senderName(PublicCaller), machine: reflected }
pure val passwordBackupExchangeRoute: Endpoint = { method: Post, path: "/api/v1/app-auth/mobile/password-backup/exchange", does: "exchangePasswordBackupApproval", as: senderName(PublicCaller), machine: reflected }
pure val passwordBackupSaveRoute: Endpoint = { method: Put, path: "/api/v1/app-auth/mobile/password-backup", does: "savePasswordBackup", as: senderName(PublicCaller), machine: reflected }
pure val passwordBackupDeleteRoute: Endpoint = { method: Delete, path: "/api/v1/app-auth/mobile/password-backup", does: "deletePasswordBackup", as: senderName(PublicCaller), machine: reflected }
```

### Billing webhook delivery requires the Stripe webhook sender

```quint
pure val stripeWebhookRoute: Endpoint = { method: Post, path: "/api/v1/billing/webhook", does: "deliverStripeWebhook", as: senderName(StripeWebhookSender), machine: reflected }
```

## Story: Keep browser session tokens secret at the cloud gateway

> As a signed-in person using Grace on the web, I want my browser session and
> refresh cookies to remain secret at the gateway and leave only into the
> upstream bearer authorization header or a one-way SHA-256 scope digest, so
> that they can never be logged, echoed, or leaked into responses.

### Browser session and refresh tokens are secret and only leave through named egress sinks

```quint
type SecretSessionToken = str
type SecretRefreshToken = str

pure def declassifySessionPresent(token: SecretSessionToken): bool = token != ""
pure def declassifyRefreshPresent(token: SecretRefreshToken): bool = token != ""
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

## Story: Keep database connection credentials secret at the cloud gateway

> As Grace Cloud's operator, I want the database connection URL to remain
> secret in the migration CLI and leave only through its named database egress
> module, so that it can never be logged, echoed, or leaked.

### Database connection URLs are secret and only leave into the database store layer

The migration command and the Worker's rewriting of older device grants each open
the database through this layer. The Worker checks the database's identity first.

```quint
type SecretDatabaseUrl = str

pure def declassifyDatabaseUrlPresent(url: SecretDatabaseUrl): bool = url != ""
pure def declassifyToDatabaseConnection(url: SecretDatabaseUrl): str = url
```
