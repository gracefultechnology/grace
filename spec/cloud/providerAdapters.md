# Private provider adapter service

Grace's private provider adapter service (`apps/cloud`) sits between the Grace
enclave and external concierge vendors (Checkbook, Plaid, Instacart, Uber
Health, and the MealMe quote pilot). Enclave calls authenticate with internal Bearer credentials
and carry correlation and idempotency headers; vendor credentials stay inside
per-vendor `*.egress.vibe` modules behind branded spec secrets. Public webhook
routes verify vendor signatures over the raw body and forward normalized,
redacted events to the enclave with HMAC-SHA256 system signatures.

## Domain

### Provider adapter callers and counters

Internal enclave requests arrive after timing-safe verification of the
provider-specific internal Bearer credential (`InternalEnclave`). Vendor
callback deliveries arrive on dedicated public webhook paths and are admitted
only after raw-body HMAC verification (`CheckbookWebhook` or
`UberHealthWebhook`). Forwarded provider events are strictly backed by verified
webhooks.

```quint
type AdapterCaller = InternalEnclave | CheckbookWebhook | UberHealthWebhook

type AdapterState = {
  checkbookCalls: int,
  plaidCalls: int,
  instacartCalls: int,
  mealMePilotCalls: int,
  uberHealthCalls: int,
  webhooksVerified: int,
  eventsForwarded: int,
}

pure val initial: AdapterState = {
  checkbookCalls: 0,
  plaidCalls: 0,
  instacartCalls: 0,
  mealMePilotCalls: 0,
  uberHealthCalls: 0,
  webhooksVerified: 0,
  eventsForwarded: 0,
}
```

### Adapter counters never go negative and forwarded events never exceed verified webhooks

```quint
pure def alwaysAdapterCountersNonNegative(s: AdapterState): bool =
  s.checkbookCalls >= 0 and
  s.plaidCalls >= 0 and
  s.instacartCalls >= 0 and
  s.mealMePilotCalls >= 0 and
  s.uberHealthCalls >= 0 and
  s.webhooksVerified >= 0 and
  s.eventsForwarded >= 0

pure def alwaysForwardedBackedByVerifiedWebhook(s: AdapterState): bool =
  s.eventsForwarded <= s.webhooksVerified
```

### Upstream HTTP error classification separates definite 4xx rejections from uncertain outcomes

A 4xx vendor status is a definite, non-retryable rejection. Timeouts, transport
failures, and 5xx responses are uncertain outcomes that may be reconciled or
retried.

```quint
type UpstreamErrorClass = DefiniteRejection | UncertainOutcome

pure def classifyUpstreamStatus(httpStatus: int): UpstreamErrorClass =
  if (httpStatus >= 400 and httpStatus < 500) DefiniteRejection else UncertainOutcome

pure def isRetryableUpstreamStatus(httpStatus: int): bool =
  httpStatus < 400 or httpStatus >= 500

pure def isFreshWebhookTimestamp(nowSec: int, timestampSec: int, maxSkewSec: int): bool =
  maxSkewSec >= 0 and
  timestampSec >= nowSec - maxSkewSec and
  timestampSec <= nowSec + maxSkewSec

pure def lawDefiniteRejectionIs4xx(code: int): bool =
  (code >= 400 and code < 500) implies
    (classifyUpstreamStatus(code) == DefiniteRejection and not(isRetryableUpstreamStatus(code)))

pure def lawServerErrorIsUncertain(code: int): bool =
  (code >= 500) implies
    (classifyUpstreamStatus(code) == UncertainOutcome and isRetryableUpstreamStatus(code))
```

## Story: Admit internal enclave provider requests and translate them to vendor sandboxes

> As Grace's fulfillment operator, I want every internal Checkbook, Plaid,
> Instacart, and Uber Health adapter endpoint to require the matching internal
> Bearer credential, classify 4xx vs 5xx/timeout outcomes consistently, and
> translate the Grace adapter contract to each vendor sandbox, so that vendor
> credentials never enter the enclave and duplicate writes replay safely.

### Internal enclave callers drive Checkbook, Plaid, Instacart, and Uber Health adapter calls

```quint
pure def canAdmitCheckbook(s: AdapterState, by: AdapterCaller): bool =
  by == InternalEnclave

pure def admitCheckbook(s: AdapterState, by: AdapterCaller): AdapterState =
  { ...s, checkbookCalls: s.checkbookCalls + 1 }

pure def canAdmitPlaid(s: AdapterState, by: AdapterCaller): bool =
  by == InternalEnclave

pure def admitPlaid(s: AdapterState, by: AdapterCaller): AdapterState =
  { ...s, plaidCalls: s.plaidCalls + 1 }

pure def canAdmitInstacart(s: AdapterState, by: AdapterCaller): bool =
  by == InternalEnclave

pure def admitInstacart(s: AdapterState, by: AdapterCaller): AdapterState =
  { ...s, instacartCalls: s.instacartCalls + 1 }

pure def canAdmitUberHealth(s: AdapterState, by: AdapterCaller): bool =
  by == InternalEnclave

pure def admitUberHealth(s: AdapterState, by: AdapterCaller): AdapterState =
  { ...s, uberHealthCalls: s.uberHealthCalls + 1 }
```

### Every vendor adapter counter is reachable through internal enclave calls

```quint
pure def sometimesAllProvidersAdmitted(s: AdapterState): bool =
  s.checkbookCalls > 0 and
  s.plaidCalls > 0 and
  s.instacartCalls > 0 and
  s.mealMePilotCalls > 0 and
  s.uberHealthCalls > 0
```

## Story: Preview a synthetic NYC grocery basket through MealMe

> As a Grace pilot operator, I want to find nearby stores, browse their menus,
> and see the price breakdown for a synthetic grocery basket around the New
> York Public Library, so that I can validate grocery coverage before checkout
> is available.

### MealMe pilot requests require the internal grocery bearer and synthetic pilot mode

The private `POST /v1/grocery/pilot` route requires `GROCERY_API_KEY` and serves
only when `ENCLAVE_ZONE_MODE` is `synthetic-pilot`. It accepts `search`, `menu`
with a store ID, or `quote` with a store ID and 1–30 item IDs and integer
quantities from 1–20. Store and item IDs are at most 128 ASCII letters,
digits, underscores, or hyphens. The route rejects extra fields and query parameters.

```quint
pure def mealMePilotEnabled(zone: str): bool = zone == "synthetic-pilot"

pure def canAdmitMealMePilot(s: AdapterState, by: AdapterCaller): bool =
  by == InternalEnclave

pure def admitMealMePilot(s: AdapterState, by: AdapterCaller): AdapterState =
  { ...s, mealMePilotCalls: s.mealMePilotCalls + 1 }

pure val mealMePilotMaxIdLength: int = 128
pure val mealMePilotMaxCartLines: int = 30
pure val mealMePilotMaxQuantity: int = 20
```

### MealMe egress uses a fixed public location, fictional recipient, and quote-only routes

Search requests ask for groceries by delivery to the New York Public Library,
476 5th Ave, New York, NY 10018. Menu requests use 40.753, -73.98178 and that
ZIP. Quotes use the same address with Grace Pilot Test, +12125550100, and
grace-pilot@example.com. The pilot permits no order placement, payment, or
redirects. Search returns up to 12 store IDs, names, and addresses. Menu
returns up to 4,000 available items with a positive price and no required
choices, as IDs, names, and integer cent prices. Quotes return the
provider's subtotal, tax, delivery fee, service fee, tip, and total in cents,
currency, and expiration. Errors use fixed codes without vendor payloads.

```quint
type MealMePilotAction = Search | Menu | Quote
type MealMePilotMethod = GET | POST
type MealMePilotTarget = { method: MealMePilotMethod, path: str }

pure def mealMePilotTarget(kind: MealMePilotAction): MealMePilotTarget =
  if (kind == Search) { method: GET, path: "/api/v2/restaurants/search" }
  else if (kind == Menu) { method: GET, path: "/api/v2/restaurants/{restaurantId}/menu" }
  else { method: POST, path: "/api/v2/orders/quote" }

pure def lawMealMePilotPostsOnlyToQuote(kind: MealMePilotAction): bool =
  (mealMePilotTarget(kind).method == POST) == (mealMePilotTarget(kind).path == "/api/v2/orders/quote") and
  mealMePilotTarget(kind).path != "/api/v2/orders"

pure val mealMePilotSearchLimit: int = 12
pure val mealMePilotMenuLimit: int = 4000
```

## Story: Verify vendor webhooks over the raw body and forward signed normalized events to the enclave

> As Grace's security and reliability engineer, I want Checkbook and Uber Health
> webhooks to verify vendor HMAC signatures over the raw request body and
> reject stale or invalid deliveries before forwarding a normalized, redacted
> event signed with `ENCLAVE_SYSTEM_SECRET` to the enclave, so that forged
> callbacks cannot mutate fulfillment state and contact or payment data never
> leaks into forwarded evidence.

### Verified Checkbook and Uber Health webhooks admit provider event forwarding

```quint
pure def canAcceptCheckbookWebhook(s: AdapterState, by: AdapterCaller): bool =
  by == CheckbookWebhook

pure def acceptCheckbookWebhook(s: AdapterState, by: AdapterCaller): AdapterState =
  { ...s, webhooksVerified: s.webhooksVerified + 1 }

pure def canAcceptUberHealthWebhook(s: AdapterState, by: AdapterCaller): bool =
  by == UberHealthWebhook

pure def acceptUberHealthWebhook(s: AdapterState, by: AdapterCaller): AdapterState =
  { ...s, webhooksVerified: s.webhooksVerified + 1 }

pure def canForwardProviderEvent(s: AdapterState, by: AdapterCaller): bool =
  (by == CheckbookWebhook or by == UberHealthWebhook) and
  s.eventsForwarded < s.webhooksVerified

pure def forwardProviderEvent(s: AdapterState, by: AdapterCaller): AdapterState =
  { ...s, eventsForwarded: s.eventsForwarded + 1 }
```

### Adapter counters advance only on their dedicated transitions and never decrease

```quint
pure def stepAdapterCountersOnlyAdvanceOnDedicatedRoute(before: AdapterState, via: str, after: AdapterState): bool =
  (after.checkbookCalls > before.checkbookCalls implies via == "admitCheckbook") and
  (after.plaidCalls > before.plaidCalls implies via == "admitPlaid") and
  (after.instacartCalls > before.instacartCalls implies via == "admitInstacart") and
  (after.mealMePilotCalls > before.mealMePilotCalls implies via == "admitMealMePilot") and
  (after.uberHealthCalls > before.uberHealthCalls implies via == "admitUberHealth") and
  (after.webhooksVerified > before.webhooksVerified implies
    (via == "acceptCheckbookWebhook" or via == "acceptUberHealthWebhook")) and
  (after.eventsForwarded > before.eventsForwarded implies via == "forwardProviderEvent")

pure def stepAdapterCountersNeverDecrease(before: AdapterState, after: AdapterState): bool =
  after.checkbookCalls >= before.checkbookCalls and
  after.plaidCalls >= before.plaidCalls and
  after.instacartCalls >= before.instacartCalls and
  after.mealMePilotCalls >= before.mealMePilotCalls and
  after.uberHealthCalls >= before.uberHealthCalls and
  after.webhooksVerified >= before.webhooksVerified and
  after.eventsForwarded >= before.eventsForwarded
```

### Verified webhook intake and enclave forwarding are reachable

```quint
pure def sometimesWebhookVerifiedAndForwarded(s: AdapterState): bool =
  s.webhooksVerified > 0 and s.eventsForwarded > 0
```

## Story: Keep vendor sandbox credentials, internal keys, token sealing keys, and webhook signing secrets behind egress sinks

> As Grace Cloud's security engineer, I want every internal adapter bearer key,
> enclave forwarding secret, Plaid credential and access token sealing key,
> Checkbook keypair and webhook secret, Instacart and MealMe API keys, and Uber Health OAuth
> credential branded as a spec secret that can leave only through a named
> `*.egress.vibe` module, so that no credential or raw Plaid access token can
> ever be logged, echoed, or serialized outside its intended sink.

### Internal adapter bearer keys and enclave forwarding secret leave only into timing-safe auth and HMAC signing

```quint
type SecretAdapterInternalKey = str

pure def declassifyAdapterInternalKeyPresent(key: SecretAdapterInternalKey): bool = key != ""
pure def declassifyToInternalAuthVerify(key: SecretAdapterInternalKey): str = key

type SecretEnclaveForwardSecret = str

pure def declassifyEnclaveForwardSecretPresent(secret: SecretEnclaveForwardSecret): bool = secret != ""
pure def declassifyToEnclaveEventSign(secret: SecretEnclaveForwardSecret): str = secret
```

### Plaid credentials, sealing key, and access tokens leave only into Plaid API requests and AES-GCM sealing

```quint
type SecretPlaidClientId = str

pure def declassifyPlaidClientIdPresent(key: SecretPlaidClientId): bool = key != ""
pure def declassifyToPlaidClientIdHeader(key: SecretPlaidClientId): str = key

type SecretPlaidSecret = str

pure def declassifyPlaidSecretPresent(key: SecretPlaidSecret): bool = key != ""
pure def declassifyToPlaidSecretHeader(key: SecretPlaidSecret): str = key

type SecretPlaidTokenKey = str

pure def declassifyPlaidTokenKeyPresent(key: SecretPlaidTokenKey): bool = key != ""
pure def declassifyToPlaidTokenCipher(key: SecretPlaidTokenKey): str = key

type SecretPlaidAccessToken = str

pure def declassifyPlaidAccessTokenPresent(token: SecretPlaidAccessToken): bool = token != ""
pure def declassifyToPlaidAccessTokenBody(token: SecretPlaidAccessToken): str = token
```

### Checkbook credentials and webhook secret leave only into Checkbook headers and webhook HMAC verification

```quint
type SecretCheckbookPublishableKey = str

pure def declassifyCheckbookPublishablePresent(key: SecretCheckbookPublishableKey): bool = key != ""
pure def declassifyToCheckbookPublishableHeader(key: SecretCheckbookPublishableKey): str = key

type SecretCheckbookSecretKey = str

pure def declassifyCheckbookSecretPresent(key: SecretCheckbookSecretKey): bool = key != ""
pure def declassifyToCheckbookSecretHeader(key: SecretCheckbookSecretKey): str = key

type SecretCheckbookWebhookSecret = str

pure def declassifyCheckbookWebhookSecretPresent(secret: SecretCheckbookWebhookSecret): bool = secret != ""
pure def declassifyToCheckbookWebhookVerify(secret: SecretCheckbookWebhookSecret): str = secret
```

### Instacart API keys leave only into Instacart authorization headers

```quint
type SecretInstacartApiKey = str

pure def declassifyInstacartApiKeyPresent(key: SecretInstacartApiKey): bool = key != ""
pure def declassifyToInstacartBearerHeader(key: SecretInstacartApiKey): str = key
```

### MealMe API keys leave only into MealMe authorization headers

```quint
type SecretMealMeApiKey = str

pure def declassifyMealMeApiKeyPresent(key: SecretMealMeApiKey): bool = key != ""
pure def declassifyToMealMeBearerHeader(key: SecretMealMeApiKey): str = key
```

### Uber Health OAuth credentials and tokens leave only into Uber OAuth, API bearer headers, and webhook HMAC verification

```quint
type SecretUberHealthClientId = str

pure def declassifyUberHealthClientIdPresent(key: SecretUberHealthClientId): bool = key != ""
pure def declassifyToUberHealthClientIdForm(key: SecretUberHealthClientId): str = key

type SecretUberHealthClientSecret = str

pure def declassifyUberHealthClientSecretPresent(key: SecretUberHealthClientSecret): bool = key != ""
pure def declassifyToUberHealthClientSecretForm(key: SecretUberHealthClientSecret): str = key
pure def declassifyToUberHealthWebhookVerify(key: SecretUberHealthClientSecret): str = key

type SecretUberHealthOAuthToken = str

pure def declassifyUberHealthOAuthTokenPresent(token: SecretUberHealthOAuthToken): bool = token != ""
pure def declassifyToUberHealthBearerHeader(token: SecretUberHealthOAuthToken): str = token
```
