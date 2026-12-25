# Private provider adapter service

Grace's private provider adapter service (`apps/cloud`) sits between the Grace
enclave and external concierge vendor sandboxes (Checkbook, Plaid, Instacart,
and Uber Health). Enclave calls authenticate with internal Bearer credentials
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
  uberHealthCalls: int,
  webhooksVerified: int,
  eventsForwarded: int,
}

pure val initial: AdapterState = {
  checkbookCalls: 0,
  plaidCalls: 0,
  instacartCalls: 0,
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

A ride is sent to the ride service only with its real pickup and destination,
the rider's name and phone, the moment of pickup and a kind of car that fits
the rider's mobility. When any of these is missing, or the service has no such
car, the adapter refuses and nothing is booked; it never fills one in.

Cancelling a trip the service has already cancelled counts as cancelled.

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
  s.uberHealthCalls > 0
```

## Story: Verify vendor webhooks over the raw body and forward signed normalized events to the enclave

> As Grace's security and reliability engineer, I want Checkbook and Uber Health
> webhooks to verify vendor HMAC signatures over the raw request body and
> reject stale or invalid deliveries before forwarding a normalized, redacted
> event signed with `ENCLAVE_SYSTEM_SECRET` to the enclave, so that forged
> callbacks cannot mutate fulfillment state and contact or payment data never
> leaks into forwarded evidence.

### Verified Checkbook and Uber Health webhooks admit provider event forwarding

A verified webhook whose status word Grace does not know is noted and answered,
and nothing is forwarded; a trip or payment read back with such a word is still
in progress. Neither is ever taken for a failure.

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
  (after.uberHealthCalls > before.uberHealthCalls implies via == "admitUberHealth") and
  (after.webhooksVerified > before.webhooksVerified implies
    (via == "acceptCheckbookWebhook" or via == "acceptUberHealthWebhook")) and
  (after.eventsForwarded > before.eventsForwarded implies via == "forwardProviderEvent")

pure def stepAdapterCountersNeverDecrease(before: AdapterState, after: AdapterState): bool =
  after.checkbookCalls >= before.checkbookCalls and
  after.plaidCalls >= before.plaidCalls and
  after.instacartCalls >= before.instacartCalls and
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
> Checkbook keypair and webhook secret, Instacart API key, and Uber Health OAuth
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
