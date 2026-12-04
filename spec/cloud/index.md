# Grace Cloud gateway

The Cloudflare Worker that fronts Grace Cloud. It serves Android App Links,
hardens the password-backup approval page, translates a signed-in browser's
same-origin session cookie into a bearer token on the hosted API routes,
derives per-session file-scope digests, and rewrites the registered Stripe
billing webhook path before forwarding to `@elizaos/cloud-worker`.

## Domain

### Gateway actors and counters

Mutating gateway requests arrive either from a signed-in Grace browser holding
a same-origin session cookie or from Stripe delivering a signed billing
webhook. Read-only endpoints serve public asset links, auth callbacks,
approval pages, billing limits, and session file scopes.

```quint
type CloudActor = SignedInBrowser | StripeWebhookSender
type CloudGateway = {
  speechConsented: bool,
  speechSessions: int,
  chatTurns: int,
  billingActions: int,
  webhooksDelivered: int,
}
pure val initial: CloudGateway = {
  speechConsented: false,
  speechSessions: 0,
  chatTurns: 0,
  billingActions: 0,
  webhooksDelivered: 0,
}
```

### Gateway counters never go negative and active speech always follows consent

```quint
pure def alwaysCountersNonNegative(g: CloudGateway): bool =
  g.speechSessions >= 0 and g.chatTurns >= 0 and g.billingActions >= 0 and g.webhooksDelivered >= 0

pure def alwaysActiveSpeechWasConsented(g: CloudGateway): bool =
  g.speechSessions > 0 implies g.speechConsented
```

## Story: Route hosted browser sessions and Stripe webhooks through Grace Cloud

> As Grace's hosted web app and billing backend, I want every HTTP route at the
> cloud gateway declared once with its method, path, and admitted sender, so
> that only a signed-in browser can invoke session-backed mutations and only
> Stripe can deliver billing webhooks.

### Signed-in browser mutations drive chat, billing, and cloud speech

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
```

### Stripe delivers billing webhooks at its registered route

```quint
pure def canDeliverStripeWebhook(g: CloudGateway, by: CloudActor): bool =
  by == StripeWebhookSender

pure def deliverStripeWebhook(g: CloudGateway, by: CloudActor): CloudGateway =
  { ...g, webhooksDelivered: g.webhooksDelivered + 1 }
```

### Chat turns and webhooks only advance through their own routes

```quint
pure def stepCountersOnlyAdvanceOnTheirRoute(before: CloudGateway, via: str, after: CloudGateway): bool =
  (after.chatTurns > before.chatTurns implies via == "forwardChat") and
  (after.webhooksDelivered > before.webhooksDelivered implies via == "deliverStripeWebhook")
```

### Speech sessions, chat, billing, and webhooks are all reachable

```quint
pure def sometimesSpeechActive(g: CloudGateway): bool = g.speechSessions > 0
pure def sometimesChatAndBillingUsed(g: CloudGateway): bool = g.chatTurns > 0 and g.billingActions > 0
pure def sometimesWebhookDelivered(g: CloudGateway): bool = g.webhooksDelivered > 0
```

### Read-only routes serve asset links, callbacks, approval pages, billing limits, and file scopes

```quint
import endpoint.* from "../kinds/endpoint"

pure val assetLinksRoute: Endpoint = { method: Get, path: "/.well-known/assetlinks.json", does: "", as: "", machine: reflected }
pure val androidCallbackRoute: Endpoint = { method: Get, path: "/android/auth/callback", does: "", as: "", machine: reflected }
pure val passwordApproveRoute: Endpoint = { method: Get, path: "/android/passwords/approve", does: "", as: "", machine: reflected }
pure val filesScopeRoute: Endpoint = { method: Get, path: "/api/product/files/scope", does: "", as: "", machine: reflected }
pure val billingLimitsRoute: Endpoint = { method: Get, path: "/api/v1/billing/limits", does: "", as: "", machine: reflected }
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
