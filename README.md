Grace is a tablet assistant with a Grace-owned interface, on-device agent and
dedicated cloud. Start with the [product contract](spec/index.md), the
[Eliza integration inventory and launch criteria](docs/implementation-acceptance.md)
and the [validation record](docs/validation-status.md).

## Run Grace Cloud

Use Node 26, the repository's pinned pnpm, and PostgreSQL. Initialize the exact
upstream commit before installing. Grace uses `@elizaos/cloud-worker` on the
server and `@elizaos/cloud` in the app. Grace supplies the origins, assets and
provider bindings. The root install generates the Eliza models used by these packages.

```sh
git submodule update --init vendor/eliza
pnpm --dir vendor/eliza --filter @elizaos/cloud-worker... --filter @elizaos/agent-host... --filter @elizaos/os... --filter @elizaos/os-bridges... install --frozen-lockfile --ignore-scripts
pnpm install --frozen-lockfile
```

To prepare a local database, create an empty PostgreSQL database for Grace.
In `apps/cloud`, create the ignored file `.dev.vars` and set `DATABASE_URL` to
the connection string. Use the migration command and start the app with Vite.

```sh
pnpm --filter @grace/cloud migrate
pnpm --filter @repo/app dev
```

Open `http://localhost:5173` for Grace. The migration reads the selected
environment's database identity from the Grace Wrangler configuration and
refuses an occupied database on first install. For Cloud sign-in and other
provider journeys, use the [standalone staging setup](apps/app/README.md#android).
The canonical Worker requires matching HTTPS origins, a deployment profile
and an initialized database before its health endpoint can report ready.

| Capability | Deployment bindings and registration |
| --- | --- |
| Database | The production `HYPERDRIVE` binding points to a dedicated PostgreSQL service in [Grace’s Railway project](https://railway.com/project/9ef3865f-1538-44d7-aa1f-6734e2c2caac). The runtime uses its own non-admin role. Hyperdrive checks the database’s private CA and has query caching disabled. Run migrations with the Railway owner connection and `CLOUD_ENVIRONMENT=production`. |
| Google sign-in | The production Worker stores `GOOGLE_CLIENT_ID` and its matching `GOOGLE_CLIENT_SECRET` together. Grace sign-in and managed connections share the Grace production web client in the ElizaCloud project. Its registered callbacks are `https://api.graceforseniors.com/api/auth/google/callback` and `https://api.graceforseniors.com/api/v1/eliza/google/connect/callback`. The Android client pairs `technology.graceful.grace` with the release certificate SHA-1 `7D:9D:BF:44:E3:E5:D6:29:16:D3:DE:95:24:97:4A:A1:F6:10:D4:02`. |
| Email and SMS | The production `SIGN_IN_EMAIL` binding sends codes from `signin@auth.graceforseniors.com`. Local tests can use a Resend test project via `RESEND_API_KEY` and `EMAIL_FROM`. Set `EMAIL_CODE_SECRET` to at least 32 random characters. SMS is disabled for launch. Enabling Blooio SMS later requires a dedicated `BLOOIO_API_KEY` and the approved sender’s `BLOOIO_SMS_CHANNEL_ID`. A Twilio Verify deployment can use `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_VERIFY_SERVICE_SID` instead. Both transports enforce `SMS_ALLOWED_COUNTRY_CODES` and `SMS_HOURLY_BUDGET`. |
| Gmail and Calendar | Enable `managedGoogle` in `CLOUD_PROFILE`. Preserve the deployment’s existing 32-byte hex `GOOGLE_CONNECT_TOKEN_KEY` on upgrade so Grace can open saved Google grants. Generate a distinct key for a new deployment. Grace uses the sign-in client for managed access. Optional `GOOGLE_CONNECT_CLIENT_ID` and `GOOGLE_CONNECT_CLIENT_SECRET` apply when a deployment has a separate managed-data client. Users choose Gmail read, send and Trash permissions and Calendar read and owned-event edits separately. |
| Tablet mail and calendar lease | The Grace Worker uses a deployment-specific 32-byte base64 `DEVICE_LEASE_SEAL_KEY` to recover an interrupted native enrollment or renewal. New enrollments receive leases when this binding is configured. Existing browser sign-in and hosted views work without this binding. |
| Subscriptions | Grace Plus costs USD 30 per month. The production configuration maps `plus_monthly` to its dedicated live product and price in Eliza Labs. Bind `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` to Grace and enable the hosted customer portal. Register `https://api.graceforseniors.com/api/v1/billing/webhook` for checkout completion, subscription changes, paid invoices, refunds and dispute changes. The Worker verifies the event signature, retrieves the customer's current subscription and applies each paid invoice once. [Grace Plus in Stripe](https://dashboard.stripe.com/acct_1SRAVOJjh0QG9ZAX/products/prod_VeHYVJT4exsbJE) |
| Inference | The hosted Worker loads `apps/cloud/profile.json` and sends chat completions to Cerebras using `qwen-3.8-27b` and the `CEREBRAS_API_KEY` secret. Set account-facing chat prices with `elizaos-cloud prices set`. [Cerebras model catalog](https://api.cerebras.ai/public/v1/models) |
| Inference cache | Each environment has a private Redis service on Railway and its own authenticated HTTPS gateway. Bind `INFERENCE_CACHE_REST_URL` and `INFERENCE_CACHE_REST_TOKEN` on that environment’s Worker. Redis uses a persistent volume with append-only writes, fsync on every write, and eviction disabled. Chat, transcription and speech synthesis read account access, pricing, quota and retry state in one read-only cache operation. Provider dispatch and response delivery proceed while account revalidation, rate counts and usage settlement run independently. Keep the cache and its database together during recovery. After cutover, rolling back to a version that directly creates PostgreSQL inference holds requires reconciling outstanding cached usage first. |
| Browser guidance | Grace imports the decision client from `@elizaos/cloud`. The signed-in browser or tablet sends page candidates to the Grace API at `POST /api/v1/decisions`. The upstream Worker uses Grace’s `AI` binding to select a candidate with Clef Flash. Grace checks the current page again and highlights the link for the person to tap. |
| Speech | The Worker uses its Grace-specific `CARTESIA_API_KEY` in the Eliza organization and Julia – Gentle Guide, a stock English voice. The organization's Startup model overage costs USD 45 per million credits. At three credits per second of transcription and one per character of synthesis, Grace meters 135 and 45 microdollars respectively. Each account can start up to 120 one-minute speech sessions per rolling day, carrying forward the previous integration's 120-minute ceiling. |
| Android | Register the Grace app package, release signer SHA-256 fingerprint, HTTPS return URLs and `credentialTtlMs: 604800000` (seven days) in `NATIVE_CLIENT_REGISTRY`, and select its `NATIVE_CLIENT_ID`. The app host serves the resulting Digital Asset Links document. Only the native app receives the inference credential. |

For Grace’s restricted Stripe key, allow the Worker to create customers, Checkout sessions and
customer portal sessions. It also retrieves Checkout sessions and reads prices and their
products, subscriptions, invoices, invoice payments, PaymentIntents, charges and disputes.
Grace records charge ownership when it verifies a payment for a linked customer. Refund and dispute notifications use that record to decide which Grace subscription to reconcile.

Google identity sign-in requests basic identity scopes. The Gmail and Calendar
consent screen lists the permissions the person chose. In Google’s testing mode, the designated
test users can consent to those scopes, with authorizations expiring after
seven days. Production use of restricted Gmail data through the Worker requires Google
verification and a security assessment.
[Google sign-in](https://developers.google.com/identity/verification/authentication-policy-compliance)
· [Testing limits](https://support.google.com/cloud/answer/15549945)
· [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes).

The deployment targets `app.graceforseniors.com` for Grace and
`api.graceforseniors.com` for its API. The marketing site retains the apex.
Use `pnpm --filter @grace/cloud bundle` to build the UI and dry-run the Worker.
The production command is `pnpm --filter @grace/cloud deploy` after the Grace
database, Cloudflare bindings, provider registrations and launch journeys are ready.
The Worker reads the environment's `CLOUD_PROFILE` binding at startup. The profile's
API origin, web origin and database identity must match the Worker bindings.
Register the native client in the same database with `elizaos-cloud client apply`.

Before switching Grace to the read-only Worker, prepare the new release and finish
prepaid ticket reconciliation. Keep the old scheduled reconciliation running
until it has settled and pruned every ticket. Apply the pinned database migrations with
the ordinary migration command. The Worker Redis user needs its existing commands
plus `MGET`, `ZCARD`, `ZREMRANGEBYSCORE`, `ZREVRANGE` and `ZSCORE` on the
single deployment namespace returned by `inferenceCacheFor`. The separate
`replay-inventory` Redis user has `SCAN` on this dedicated cache and `GET` on
the previous ledger and archived epoch. With the reviewed environment's database
and inference cache bindings, run
`pnpm --filter @grace/cloud migrate --pause-prepaid-tickets`.
It verifies the previous cache epoch and refuses while any ticket needs
reconciliation. It commits the SQL reservation fence before it closes the
previous cache admission. A retry completes an interrupted pause. Other API routes continue. From the private Redis service, export
the paused epoch's request key names to a protected local file. Set
`namespace` to `{admission:<CLOUD_IDENTITY_DIGEST>}:` for that environment and
run these commands there with output redirected to that file:

```sh
set -eu
export REDISCLI_AUTH="$(printf 'grace-replay-inventory:%s' "$CACHE_PASSWORD" | sha256sum | cut -c 1-64)"
test -z "$(redis-cli --user replay-inventory --raw GET "${namespace}ledger")"
epoch=$(redis-cli --user replay-inventory --raw GET "${namespace}retired-ledger")
test -n "$epoch"
printf '%sinventory:%s:paused:begin\n' "$namespace" "$epoch"
redis-cli --raw --user replay-inventory --scan --pattern "${namespace}request:*"
printf '%sinventory:%s:paused:complete\n' "$namespace" "$epoch"
```

Protect the exported receipt names with file mode `0600`. Set `CLOUD_ENVIRONMENT`,
`DATABASE_URL`, `INFERENCE_CACHE_REST_URL` and `INFERENCE_CACHE_REST_TOKEN` for
the same environment and run
`pnpm --filter @grace/cloud migrate --retire-prepaid-tickets /path/to/receipt-keys`.
The operation checks the database identity and confirms the previous cache admission
is paused. It imports and verifies client replay receipts, keeps settled realtime
speech windows in their original SQL audit rows and rotates the SQL epoch so a
previous Worker cannot reactivate it. A retry resumes the same transfer. Keep traffic paused if the transfer
fails. After it succeeds, send traffic only to the read-only Worker and run
its scheduled accounting against the same database and cache. Redeploying the
prepaid Worker requires a separate recovery of its admission epoch and SQL fence.

Drain active speech relay connections before applying the `speech-v2` Wrangler
migration. It retires the `SpeechRelayCoordinator` namespace. The retired class
kept its active relay and revocation flag in memory.

For the first upgrade from Grace’s stock Cloud to Eliza’s current device-grant
schema, take a database backup and drain HTTP writes, scheduled jobs and webhook
consumers on the old Worker before migrating. Let the new Worker write only
after the migration completes. The old Worker can overwrite a migrated device
grant, so a traffic split or switching only the Worker back can break device
sign-in. Existing active devices and browser sessions can continue after the
upgrade. Restart any tablet pairing that was still in progress. If the new
Worker has accepted writes, preserve them and reconcile any provider effects
before recovering.

## Synthetic pilot on Railway

The [develop-next implementation plan](docs/implementation-acceptance.md#develop-next-implementation-plan)
tracks the remaining code, dependencies, credential sessions and device
acceptance for each service.

The pilot uses the same enclave API and migrations with a dedicated
`grace_pilot` PostgreSQL database and the `synthetic-pilot` server profile.
Use fictional household data with invited testers and accounts controlled
for testing. Keep private health information, real medication records, personal
mailboxes and payment details out of the pilot. Production credentials and
pilot databases belong in separate environments.

1. Run `pnpm all @grace/cloud#build` and
   `pnpm --filter @grace/cloud test test/enclave` against disposable local data.
   The `enclave-image` PR workflow also migrates real PostgreSQL, runs the
   enclave suite and emits a verified `grace-railway-pilot-<sha>` bundle.
   Use `pnpm cli emulate serve --web-origin http://localhost:5173` to rehearse
   provider journeys with the local emulators.
2. When physical devices or callbacks need a reachable service, create a
   separate Railway pilot environment with private PostgreSQL and a service
   for the verified bundle. Use the unpacked bundle as the Railway source
   directory. Set `WEB_ORIGIN` and `PUBLIC_API_ORIGIN` to Grace's staging
   web and identity API origins, plus `COMPANION_ORIGIN` for a separate
   Companion web host if needed. Set `DATABASE_URL` to the private
   `grace_pilot` connection as `grace_app`. Keep the protected-service BAA
   flags unset or false. Railway supplies `PORT` and external HTTPS.
3. Deploy the same bundle to a private migration service with the Custom
   Config File Path `/railway.migrate.toml` and the same `DATABASE_URL`. This
   service runs `node enclaveMigrate.js` once. For a CLI-only upload, use a
   separate copy of the bundle with `CMD ["node", "enclaveMigrate.js"]` in
   its Dockerfile so Railway selects the one-shot entry point. Set `RDS_HOST`, `RDS_PORT`,
   `RDS_DATABASE=grace_pilot`, `RDS_SSLMODE`, `MIGRATOR_USERNAME` and
   `MIGRATOR_PASSWORD` there. The `RDS_` names are the migrator's existing
   inputs and accept the Railway database host. Select the TLS mode appropriate
   to the database endpoint. A synthetic deployment can use
   `RDS_SSLMODE=disable` over Railway's encrypted private network. Keep owner
   credentials out of the running API. Use the included
   `provision-household.sql` as a privileged operator on that private database
   with `psql` variables `household_id` and `senior_account_id`. Get the
   account ID from the tester's Grace staging account. Add the caregiver via
   the app invitation flow.
4. Give the API a Railway HTTPS domain when needed. Check that `/health`
   returns `zoneMode: synthetic-pilot`, a signed-in owner can reach their
   household, and an unrelated account is denied. Build the staging tablet
   with `GRACE_ENCLAVE_ORIGIN` and Companion with `VITE_ENCLAVE_API_ORIGIN`
   pointing to that domain. Verify fresh sign-in and pairing on both devices
   before inviting customers. Never bundle a session token as a Vite variable.
5. Enable one provider sandbox at a time. Record the verified provider
   reference, resulting Grace state and audit entry. Check that a decline or
   repeat request cannot cause a second transaction. Instacart development
   links can lead to actual Marketplace checkout, so stop at the link handoff
   unless the merchant supplies a checkout sandbox.

Keep provider credentials on the service that consumes them. GitHub Actions
secret names establish availability to a workflow. Their values cannot be
read back or transferred into another service later. Use an environment-scoped
`RAILWAY_TOKEN` only if automating Railway deployments through Actions.

| Where | Setup and verification |
| --- | --- |
| Cloudflare staging Worker | Preserve the existing Google sign-in, email, lease and signing bindings. Verify `CEREBRAS_API_KEY`, `CARTESIA_API_KEY`, `INFERENCE_CACHE_REST_URL` and `INFERENCE_CACHE_REST_TOKEN`. The Worker needs a staging Google profile and `GOOGLE_CONNECT_TOKEN_KEY` for Gmail/Calendar, and a sandbox Stripe profile plus `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` for billing. |
| Railway pilot enclave | Configure the identity and database values above. Keep `ENCLAVE_SYSTEM_SECRET` server-side when enabling trusted callback adapters. `GOOGLE_PLACES_API_URL` and `GOOGLE_PLACES_API_KEY` enable live Places lookup. Public RxNav and openFDA can be checked with synthetic inputs, with optional `OPENFDA_API_KEY` for quota. |
| Provider sandboxes and adapters | Obtain Instacart developer access, Uber Health sandbox OAuth and optionally Lyft Concierge API access, Checkbook Sandbox and Plaid Sandbox. Put direct provider credentials in their adapter services. The enclave's `GROCERY_API_*`, `UBER_HEALTH_API_*`, `LYFT_HEALTHCARE_API_*`, `CHECKBOOK_API_*` and `PLAID_API_*` refer to Grace adapter contracts. Real cart/checkout, quote/dispatch/cancel, account linking, and signed status callbacks require their corresponding adapter work. |
| Device push, calling and other services | Verify native enrollment and push token registration first. Exercise signing, refresh, and receiving on a test phone before enabling APNs/FCM. LiveKit room grants require compatible app signaling. Carrier callbacks need a verified provider adapter. Keep medical refills and the protected health data path outside this pilot. |

### Create the provider sandbox credentials

Start Stripe, Plaid and Checkbook while applying for Instacart and Uber Health
access. Use company-owned accounts. Save newly generated secrets in the team's
vault until the destination service exists. Keep deploy credentials, provider
credentials and webhook signing secrets separate.

1. **Stripe subscriptions.** Create a `Grace Pilot` Stripe sandbox and get the
   test publishable and secret keys from API keys. Create a recurring test
   Grace Plus product and monthly price. Record the `pk_test_`, `prod_` and
   `price_` values for the staging billing profile. Store the test server key
   as `STRIPE_SECRET_KEY` on the Cloudflare staging Worker. In the sandbox
   Workbench, add an event destination at
   `https://api-staging.graceforseniors.com/api/v1/billing/webhook` and store
   its endpoint signing secret as `STRIPE_WEBHOOK_SECRET` on the same Worker.
   Subscribe to `checkout.session.completed`, `checkout.session.expired`,
   `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `charge.refunded`,
   `charge.dispute.funds_withdrawn` and `charge.dispute.funds_reinstated`.
   Once staging billing is enabled, verify test checkout, entitlement update,
   duplicate delivery and cancellation. [Stripe sandbox setup](https://docs.stripe.com/sandboxes)
   · [Stripe webhook setup](https://docs.stripe.com/webhooks)
2. **Plaid bank data.** In the Plaid Dashboard's API Keys section, get the
   client ID and Sandbox secret. Hand those to the Railway bank adapter, with
   `https://sandbox.plaid.com` as the Plaid host. Use Plaid Link with a test
   institution, exchange the public token server-side, then run Transactions
   Sync and verify Grace's spending baseline. Never use a real bank account.
   [Plaid quickstart](https://plaid.com/docs/quickstart/)
   · [Plaid Sandbox](https://plaid.com/docs/sandbox/)
3. **Checkbook bill pay.** In the Checkbook dashboard, use Settings → Developer
   to switch to Sandbox and select Create key in the API keys card. Save both
   the publishable and secret keys for the Railway bill-pay adapter, which
   calls `https://api.sandbox.checkbook.io`. Register the adapter's webhook
   when it exists and save that endpoint's signing secret there too. Use the
   sandbox's bank and payee fixtures. Test a simulated digital check, a status
   webhook and a retry with the same request ID.
   [Checkbook Sandbox](https://docs.checkbook.io/docs/concepts/environments/)
   · [Checkbook keys](https://docs.checkbook.io/docs/api/authentication/)
4. **Instacart groceries.** Apply for the Instacart Developer Platform. In its
   Developer Dashboard, use API Keys → Create New API Key, choose Development
   and save the key for the Railway grocery adapter. That adapter calls
   `https://connect.dev.instacart.tools` and sends shoppers a generated link.
   Check that the fictional list appears on Instacart. Stop before placing an
   order unless Instacart provides a checkout sandbox.
   [Instacart access](https://docs.instacart.com/developer_platform_api/get_started/overview/)
   · [Instacart keys](https://docs.instacart.com/developer_platform_api/get_started/api-keys/)
5. **Uber Health rides.** Request a Grace developer application with Uber
   Health sandbox access. Save the approved application's Client ID and Client
   Secret for the Railway ride adapter. Exchange them for application tokens
   with `health.sandbox` and send requests to
   `https://sandbox-api.uber.com/v1/health/`. Create a sandbox run with sample
   coordinates, get a quote, book and cancel a simulated trip, and reconcile
   the provider's status. No production credentials or real passengers.
   [Uber Health access](https://www.uberhealth.com/us/en/faq/)
   · [Uber authentication](https://developer.uber.com/docs/health/guides/authentication)
   · [Uber ride sandbox](https://developer.uber.com/docs/health/guides/sandbox)

For the NYC MealMe pilot, set `MEALME_API_KEY` on `grace-pilot-adapters` in
Railway's `pilot` environment. The enclave reaches that adapter with its existing
`GROCERY_API_URL` and shared `GROCERY_API_KEY`. In the signed-in Grace staging app,
open Delivery, search for a store, add groceries to a basket, and request a quote.
The adapter uses the public Midtown New York Public Library address and fictional
contact details. The pilot exposes store search, menus, and delivery quote review.
[MealMe API reference](https://platform.mealme.ai/openapi-v2.json)

The existing enclave `*_API_URL` and `*_API_KEY` settings hold the adapter
address and internal credential. Store each vendor credential on its adapter.

The reference documentation for Vibestack follows.

<div align="center">

# Vibestack

A full stack for building software with coding agents. You say what the
product must do; agents build it, from verified rules to a tested, running
React application, and every layer they touch is checked before you sign
off.

[![Use this template](https://img.shields.io/badge/Use_this_template-2ea44f?style=for-the-badge&logo=github)](https://github.com/lalalune/vibestack/generate)

[Quickstart](#quickstart) ·
[The stack](#the-stack) ·
[Getting started](#getting-started) ·
[Studio](#studio) ·
[Build your project](#build-your-project) ·
[Commands](#commands) ·
[Examples](#examples)

</div>

---

## Quickstart

**Starting a new project? Paste this into your agent:**

```text
Help me build a new project from https://github.com/lalalune/vibestack.

Start by asking what I want to build, who it is for, and its main workflows.
Then:
1. Use the template in a new project directory, or use my existing copy.
   Read AGENTS.md and README.md in full and follow their skills.
2. Check for Node.js 26+ and Dafny 4.11 on PATH, run pnpm install, and follow
   the README's "Set up a new project" section.
3. Write my stories in spec/app/index.md, with rules and Quint under each.
4. Build the app in apps/app: its shell in VibeLang on the generated code in
   gen/, its interface in React. Add journey tests through the real UI,
   API, storage, or other services.
5. Run pnpm check and fix failures until only my review remains.
   Never edit generated files or weaken rules to pass checks.
6. Show me how to run the app, summarize what needs review, and wait for
   my request before running pnpm accept.
```

[![Start in ChatGPT](https://img.shields.io/badge/Start_in_ChatGPT-212121?style=for-the-badge)](https://chatgpt.com/?q=Help%20me%20build%20a%20new%20project%20from%20https%3A%2F%2Fgithub.com%2Flalalune%2Fvibestack.%0A%0AStart%20by%20asking%20what%20I%20want%20to%20build%2C%20who%20it%20is%20for%2C%20and%20its%20main%20workflows.%0AThen%3A%0A1.%20Use%20the%20template%20in%20a%20new%20project%20directory%2C%20or%20use%20my%20existing%20copy.%0A%20%20%20Read%20AGENTS.md%20and%20README.md%20in%20full%20and%20follow%20their%20skills.%0A2.%20Check%20for%20Node.js%2026%2B%20and%20Dafny%204.11%20on%20PATH%2C%20run%20pnpm%20install%2C%20and%20follow%0A%20%20%20the%20README's%20%22Set%20up%20a%20new%20project%22%20section.%0A3.%20Write%20my%20stories%20in%20spec%2Fapp%2Findex.md%2C%20with%20rules%20and%20Quint%20under%20each.%0A4.%20Build%20the%20app%20in%20apps%2Fapp%3A%20its%20shell%20in%20VibeLang%20on%20the%20generated%20code%20in%0A%20%20%20gen%2F%2C%20its%20interface%20in%20React.%20Add%20journey%20tests%20through%20the%20real%20UI%2C%0A%20%20%20API%2C%20storage%2C%20or%20other%20services.%0A5.%20Run%20pnpm%20check%20and%20fix%20failures%20until%20only%20my%20review%20remains.%0A%20%20%20Never%20edit%20generated%20files%20or%20weaken%20rules%20to%20pass%20checks.%0A6.%20Show%20me%20how%20to%20run%20the%20app%2C%20summarize%20what%20needs%20review%2C%20and%20wait%20for%0A%20%20%20my%20request%20before%20running%20pnpm%20accept.)
[![Start in Claude](https://img.shields.io/badge/Start_in_Claude-B54A32?style=for-the-badge)](https://claude.ai/new?q=Help%20me%20build%20a%20new%20project%20from%20https%3A%2F%2Fgithub.com%2Flalalune%2Fvibestack.%0A%0AStart%20by%20asking%20what%20I%20want%20to%20build%2C%20who%20it%20is%20for%2C%20and%20its%20main%20workflows.%0AThen%3A%0A1.%20Use%20the%20template%20in%20a%20new%20project%20directory%2C%20or%20use%20my%20existing%20copy.%0A%20%20%20Read%20AGENTS.md%20and%20README.md%20in%20full%20and%20follow%20their%20skills.%0A2.%20Check%20for%20Node.js%2026%2B%20and%20Dafny%204.11%20on%20PATH%2C%20run%20pnpm%20install%2C%20and%20follow%0A%20%20%20the%20README's%20%22Set%20up%20a%20new%20project%22%20section.%0A3.%20Write%20my%20stories%20in%20spec%2Fapp%2Findex.md%2C%20with%20rules%20and%20Quint%20under%20each.%0A4.%20Build%20the%20app%20in%20apps%2Fapp%3A%20its%20shell%20in%20VibeLang%20on%20the%20generated%20code%20in%0A%20%20%20gen%2F%2C%20its%20interface%20in%20React.%20Add%20journey%20tests%20through%20the%20real%20UI%2C%0A%20%20%20API%2C%20storage%2C%20or%20other%20services.%0A5.%20Run%20pnpm%20check%20and%20fix%20failures%20until%20only%20my%20review%20remains.%0A%20%20%20Never%20edit%20generated%20files%20or%20weaken%20rules%20to%20pass%20checks.%0A6.%20Show%20me%20how%20to%20run%20the%20app%2C%20summarize%20what%20needs%20review%2C%20and%20wait%20for%0A%20%20%20my%20request%20before%20running%20pnpm%20accept.)

## Why

Agents write code faster than anyone can read it. Vibestack gives every
layer of an application one owner, one way to write it and one check, so
an agent's work is held to account by tools rather than by your reading,
and what is left for you is short: a list of sentences a product owner
would call true or false.

- **Requirements are the source.** Stories and rules live in Markdown,
  each rule with its formal meaning in [Quint](https://quint-lang.org)
  underneath. Nothing else models the same state.
- **The core is generated, simulated and proved.** Types, guards and
  transitions come from the spec. Thousands of simulated traces look for a
  state that breaks a rule; [Dafny](https://dafny.org) proves every
  transition keeps every rule, for all states and inputs.
- **The rest is built on one stack.** Effects in
  [VibeLang](https://github.com/smithersai/vibelang) on
  [Effect](https://effect.website), interfaces in React on shared design
  tokens, journeys in Vitest against real services. Lint rules hold every
  package to it.
- **Agents follow one procedure.** [AGENTS.md](AGENTS.md) and the skills in
  [`.agents/skills/`](.agents/skills/) tell any agent what to write where,
  and `pnpm check` tells it what is still wrong, ending with a `next:` line.
- **You sign off.** Every changed rule is shown with its sentence and its
  Quint side by side; nothing is done until you accept it.

## The stack

| Layer | What | Checked by |
|---|---|---|
| Requirements | Stories and rules in `spec/**/*.md`, one tree for every package, edited in Markdown or [Studio](#studio) | `review`: you sign off with `pnpm accept` |
| Model | Quint under each rule: state, transitions, `always`, `step`, `sometimes` and `leadsTo` rules, laws, secrets, refinement | `model`, `always`, `sometimes`: simulated traces, counterexamples and witnesses |
| Generated core | `gen/<name>.ts`: types, guards, transitions, `parseEvent` and `parseState`; `gen/<name>.effect.vibe`: the `Machine` service | `replay`: TypeScript agrees with Quint on every simulated state |
| Proof | Dafny on the generated core, and [LemmaScript](https://github.com/midspiral/LemmaScript) `//@` contracts on hand-written logic | `proof`, with each exception recorded in `spec/lock.json` |
| Shell | HTTP, storage, queues and every other effect, in VibeLang on Effect 4 | `types`: the `vibelang` compiler over `src/`, tests and `gen/` |
| Interface | React with Vite, Tailwind CSS v4, shadcn/ui on Radix, tokens from `packages/design-system`, components in `packages/ui` with generated stories | `types`, ESLint and Stylelint rules for tokens, Storybook and browser tests |
| Tests | Whole journeys in Vitest with `@effect/vitest` and Playwright, citing the rule each step serves; conformance runs of the real app against the spec; [Bombadil](https://github.com/antithesishq/bombadil) exploring each served page against `test/bombadil.ts` | `tests`, `traces`, `explore` |
| Workspace | Node 26, pnpm workspaces, Turborepo; ESLint boundaries, Knip, Madge and jscpd | `pnpm verify`, CI on every push |

```mermaid
flowchart LR
  you(["You: stories"]) --> spec["spec/**/*.md<br/>stories · rules · Quint"]
  spec -- generate --> gen["gen/<br/>TypeScript core · Effect adapter"]
  gen --> shell["src/*.vibe<br/>VibeLang shell"]
  gen --> ui["src/*.tsx<br/>React interface"]
  shell --> tests["test/<br/>journeys · conformance"]
  ui --> tests

  spec -. simulate .-> sim([counterexample or witness])
  gen -. "Dafny + LemmaScript" .-> proof([proof for all states and inputs])
  tests -. "pnpm check" .-> review(["review → pnpm accept"])
```

What is generated from what, which test is for what, and what a green check
means are in [CONTRIBUTING.md](CONTRIBUTING.md#architecture).

## Getting started

**Needs** Node 26, [pnpm](https://pnpm.io) and
[Dafny](https://github.com/dafny-lang/dafny/releases) 4.11 on the `PATH`.

1. Click **[Use this template](https://github.com/lalalune/vibestack/generate)**
   to create your own repository, then clone it and enter its directory.
2. Install the toolchain and start Studio with every app's development
   server:

   ```bash
   pnpm install
   pnpm dev
   ```

3. In `spec/index.md`, say what the product is for. In `spec/app/index.md`,
   the requirements of the application in `apps/app`, replace the hello
   world story ([apps/app](apps/app/README.md)) with your first: who it is
   for, what they need to do, and why. Write it in Studio or in the Markdown
   file.
4. Ask your coding agent to sync. It writes the rules and Quint, builds the
   code on them in place of the hello world, runs the checks, and reports
   what needs your review.
5. Read what it reports, run the app, and sign off with `pnpm accept`.

Agents start with [AGENTS.md](AGENTS.md). Skills and their bundled references
are committed in [`.agents/skills/`](.agents/skills/). `pnpm install` and
`spec init` create project-relative skill links under `.claude`, `.codex`,
`.cursor`, `.droid`, `.factory`, `.gemini`, `.grok`, `.grokbot`, `.muse` and
`.t3`, plus `CLAUDE.md` pointing to `AGENTS.md` and Claude settings from
`.agents/claude-settings.json`. Git ignores `.claude/`, `CLAUDE.md` and the
other generated skill aliases. Running setup again recreates missing paths.
Both commands preserve occupied paths and report conflicts with project
skill sources. A client without repository skill discovery must read the
applicable `SKILL.md` files linked from AGENTS.md explicitly.

## Studio

```bash
pnpm dev                                # Studio on this project, and every app's dev server
pnpm studio vibestack/examples/order    # Studio alone, on an example or any directory with spec/
```

Studio opens in the browser and is where you direct the work: you shape the
stories, an agent turns them into rules, Quint and code, the checks say
where the project stands, and the application runs and builds beside it.

| You | Studio |
|---|---|
| Add, edit, delete or drag a story or rule; group rules under a heading without `Story:`; move one to another spec | Applies it to its outline, with undo (⌘Z). Reorder with Alt+↑/↓, or **Move to…** |
| Add a spec by its path, such as `billing/payments` | Creates `spec/billing/payments/index.md` and links it from its parent |
| **Publish** (⌘S) | Shows the diff, writes the Markdown, and records in `.studio/manifest.json` what was added, changed, moved or deleted and what to regenerate. Then runs the checks |
| **Run** beside Claude Code or Codex | Starts the agent on the sync prompt in the project and streams its progress; **Open** starts a new chat in the app with the same prompt |
| **Run check** | Shows each failing stage, and marks the story or rule it names |
| **Sign off** | Records the same approval as `pnpm accept` |
| **Build** beside App | Runs the project's `build` script as a job and streams its output |
| **Start** beside App | Runs the project's own development server (its `start` script, or `dev` when that is not Studio) and links to where it serves; **Stop** ends it |

Studio is itself built on the stack, in `vibestack/studio/`: its rules in
`spec/`, its server in VibeLang (`src/server.vibe`) and its page in React
(`src/page/`). To work on it:

```bash
pnpm studio vibestack/studio                  # open Studio on its own spec
pnpm --filter vibestack-studio check          # its specs, proofs and journeys
pnpm --filter vibestack-studio test           # its journeys only, Playwright included
```

## Build your project

### 1. Write the requirements

A `##` heading is a story, a `###` heading is a rule, and a `quint` block
under a rule states its formal meaning. Write the prose; the agent writes
the rules and their Quint. `spec/index.md` introduces the product and links
to each area; `spec/<name>/` holds the requirements of the package
`apps/<name>` or `packages/<name>` ([one spec tree](SPEC.md#one-spec-tree)).
`pnpm new <name>` writes `spec/<name>/index.md` with a scaffold to replace.
The format is in the [spec reference](SPEC.md#writing-a-spec).

### 2. Sync and check

Ask the agent to sync: it follows [AGENTS.md](AGENTS.md) and [SPEC.md](SPEC.md).

```mermaid
flowchart LR
  edit["You write stories"] --> check["pnpm check"]
  check -- "needs work" --> agent["Agent syncs rules, Quint, code and tests"]
  agent --> check
  check -- "only review remains" --> accept["You read the diff and sign off"]
```

Each report ends with a `next:` line; the agent follows it until only your
review remains.

### 3. Build on the generated core

`pnpm check` at the root generates each spec's core in `gen/`, and that of
`spec/app/` in `apps/app/gen/` too. The shell imports the Effect adapter:

```vibe
import { Machine, machine, apply, decodeEvent, decodeState } from "../gen/app.effect.vibe"
```

`Machine` holds the state and changes it only by an event the rules allow:
`receive(input)` decodes an untrusted value and applies it, failing with
`NotAnEvent` or `Rejected`. A shell that stores state provides `stored(key)`
in place of `machine()`, over a `KeyValueStore` layer (`layerFileSystem`,
`layerStorage` or `layerMemory`). A React component reads and drives a
`Machine` with `useMachine` from `gen/<name>.react.ts`. If the spec uses a
sender parameter named `by`, authenticate that sender in your shell and pass
it separately ([SPEC.md](SPEC.md#proofs-receipts-and-senders)).

`pnpm dev` keeps the app on `localhost`. Studio's App drawer finds the app where a dev server of the project answers on this computer (on Vite's ports 5173 to 5192, whoever started it, or where Studio started it), looking when the drawer opens, when Studio starts or stops the app, and when you ask it to look again, and shows how a device opens it: while it answers on the network, as under `pnpm cli device`, its address and a QR code; otherwise the `pnpm cli device` commands for a phone, the iOS Simulator and an Android emulator. While the app is on the network over http, the simulator commands reuse that server; over https they start one of their own on `127.0.0.1`. Studio never puts the app on the network itself.

Studio prints its address (`studio: http://localhost:4321/…`, or the next free port) and, while it serves, names it in `.studio/serving.json`, where an agent finds it. Started again while that Studio still answers, as by a second `pnpm dev`, it shows and opens that address and starts no second one; the app's Vite server is not reused that way, so a second `pnpm dev` starts another on the next free port. `spec studio --open` opens the browser even when its output is not a terminal, as under `pnpm dev`.

| Write | In | Following |
|---|---|---|
| HTTP, storage and other I/O | `src/*.vibe` | [AGENTS.md](AGENTS.md#the-stack) |
| The interface: components that read the state and send events through hooks over `Machine` | `src/*.tsx`, on `@repo/ui` and the design tokens | [AGENTS.md](AGENTS.md#the-stack) |
| Logic Quint cannot express, such as a loop | `src/*.ts` with `//@` contracts | the [`prove` skill](.agents/skills/prove/SKILL.md) |
| Whole-journey tests | `test/*.test.{vibe,tsx}` | [AGENTS.md, "Tests"](AGENTS.md#tests) |
| A driver, when the shell keeps the machine's state itself, through which `check` compares the application with the spec | `test/drivers/<name>.ts` | [SPEC.md, "Conformance"](SPEC.md#conformance) |

Keep pure logic in the spec wherever Quint can express it. When the spec
changes, the `types` stage points at the code that must follow. Never edit
`gen/`.

### 4. Review and sign off

When only `review` items remain, read the diff of `spec/`, `src/` and
`test/`. Check that each rule's sentence and Quint say the same thing, then:

```bash
pnpm accept
```

`accept` checks afresh and records what `review` lists in `spec/lock.json`,
[all or nothing](SPEC.md#review). Commit the ledger with the spec.

## Set up a new project

Before committing your application's starting point:

1. **Remove what you do not need.** Delete every directory in
   `vibestack/examples/` except `order/`: `pnpm selftest` builds its scratch
   projects from it, so it stays, with the `demo` and `examples` scripts.
   Start your application from `apps/app` and its requirements from
   `spec/app/index.md`. Update the package name, description and
   repository links for your project.
2. **Keep the toolchain guide with the toolchain.** Move this README to
   `vibestack/README.md`, update its relative links and the links to it in
   `AGENTS.md` and `CONTRIBUTING.md`, and keep the template license in
   `vibestack/LICENSE` alongside the Vibestack code.
3. **Write your project's documentation.** Create a root `README.md` with
   the project's purpose and install, run and check commands. Set the root
   `LICENSE` to the project's chosen terms and copyright holder.
4. **Check and commit.** Run `pnpm install` and `pnpm check`, resolve their
   reports, and review and accept the spec. Commit the setup and reviewed
   ledger, then confirm `git status --short` is empty.

## Using it from another package

The toolchain is a package with a `spec` command, installed from a tarball
made with `pnpm pack`, which builds it.

```sh
pnpm add -D /path/to/vibestack-0.1.0.tgz
pnpm exec spec init          # adds what is missing; updates only its own marked instructions
pnpm exec spec new           # fill an empty spec/index.md
pnpm exec spec new <name>    # a starter spec/<name>/index.md
pnpm check
```

| `spec init` adds | |
|---|---|
| `.agents/skills/`, `AGENTS.md` | the agent's procedure, skills, bundled references and license notice. Later invocations add missing files and refresh the marked Vibestack section in AGENTS.md |
| `SPEC.md` | the spec reference |
| `vibestack/reference/typereferences.md` | the TypeScript type reference |
| `.claude/skills/` and the other project agent skill directories | ignored links to the committed skills in `.agents/skills/` |
| `.agents/claude-settings.json`, `.claude/settings.json` | the committed settings source and its ignored relative symlink for Claude. Claude Code refuses edits to `gen/`, `.spec-cache/`, `.studio/`, `spec/lock.json` and `lemmascript.json`, and asks before `pnpm accept` |
| `CLAUDE.md` | ignored relative symlink to `AGENTS.md`. A standalone `@AGENTS.md` import is converted to the link. Custom Claude instructions are preserved and import `AGENTS.md` |
| an empty `spec/index.md` | |
| `tsconfig.json` | for the VibeLang compiler: `src`, `test`, `gen/*.ts` and `gen/*.vibe`, emitting to `dist/`, with the compiler's declarations in `.vibe/declarations` |
| `vitest.config.ts` | the one Vitest configuration, `project()` from `vibestack/testing/vitest.ts` ([AGENTS.md, "Tests"](AGENTS.md#tests)) |
| `.gitignore` | `gen/`, `.spec-cache/`, `.studio/`, `dist/`, `.vibe/`, `.cache/`, `.turbo/`, `test/__traces__/`, `.claude/`, `CLAUDE.md` and the generated harness skill paths |
| `package.json` | scripts `dev`, `check`, `gen`, `accept`, `build` (`vibelang`) and `test` (`vitest run`); `postinstall: spec init` to recreate generated agent paths on install, before any existing postinstall commands, unless the project already has Vibestack’s setup hook; the VibeLang toolchain it lacks, at its pins, with the `@effect/platform-node-shared` override that keeps one Effect; `packageManager` (`pnpm@10.24.0`), `engines.node` (`>=26`, the Node `spec` refuses to run below) and `"type": "module"` if unset |

It preserves project-authored content, scripts, and dependencies.
It writes no tests: `check` adds a `test` script on the one Vitest
configuration when `test/` first appears, and a driver to fill in when
`src/` first keeps a machine's state.

`spec` works on `spec/**/*.md`, and optionally `src/`, the package's
[tests](AGENTS.md#tests) and a `tsconfig.json`, in the directory it is run from. Without a `tsconfig.json`, a package containing `src/` or `test/` fails the
types stage; a spec-only package reports that there is no code to typecheck. To hand the generated code to another package, compile `gen/*.ts`
with `tsc`; it has no dependencies. `gen/*.effect.vibe` needs the VibeLang
toolchain.

## Configuration

Configure Vibestack in an optional root `vibestack.json` (or under `"vibestack"` in `package.json`):

```json
{
  "mode": "vibelang",
  "spec": {
    "dir": "spec",
    "exclude": ["models", "product"],
    "owners": { "assistant": "packages/plugin-assistant" }
  },
  "cacheDir": ".spec-cache",
  "stages": { "types": "vibelang", "tests": "vitest", "explore": "auto" },
  "signOff": false
}
```

`signOff` (default `false`) decides who records the review in `spec/lock.json`.
Off, a `pnpm check` that passes every other stage, with every story given rules
and every rule its Quint, records what moved itself and prints it under
`review`; a push is never held for a separate sign-off. On, each changed
story, rule and contract stays a failing `review` item until a person reads it
and runs `pnpm accept`. Obligations that are simulated only are recorded by
`pnpm accept unproved` in either case.

A project `create-vibestack` makes as its own repository already runs
`pnpm check --frozen` on each push and pull request, after
`pnpm exec vibestack doctor --install`, from its copy of
`template/.github/workflows/check.yml`: it records nothing and fails,
naming each item, wherever a check would have changed `spec/lock.json`, so a
pull request cannot merge with a review its author's check never recorded; run
it in the CI of a project `vibestack init` adopted, and of one made inside
another repository, whose workflows GitHub reads only at that repository's
root. A project, or a workspace package that checks a spec tree of its own,
that already has reviews in
`spec/lock.json` and names no `signOff` is told once, by name, by the
`vibestack upgrade` that takes it past 0.3.0, that the default is now `false`;
set `"signOff": true` there to keep signing off each review.

## Commands

`<dir>` is any project directory containing `spec/`; it defaults to the
current one. Installed as a package, use `pnpm exec spec <command> [<dir>]`.

| Command | Does |
|---|---|
| `pnpm dev` | Starts Studio on this project and every workspace package's `dev` script, together |
| `pnpm studio [<dir>]` | Opens Studio alone, on one project |
| `pnpm cli device [--app <path>] [--port <number>] [--host <address>] [--ios] [--android] [--target <device>] [--https]` | Serves the app on the local network with hot reload and prints its address and QR code for a phone on the same Wi-Fi, or opens it in an iOS Simulator / Android emulator |
| `pnpm check [<dir>] [--json] [--frozen] [--timings]` | Checks spec, source and tests, and explores each page; ends with a `next:` line ([JSON shape](CONTRIBUTING.md#changing-the-tools)) |
| `pnpm quick` | Types, lint and tests of what changed |
| `pnpm verify` | Everything CI runs: build, types, tests, browser tests, checks, lint, Knip, Madge, jscpd and the selftest, for every workspace package |
| `pnpm gen [<dir>]` | Generates `gen/` only |
| `node vibestack/spec.ts watch [<dir>]` | Rechecks when any file the check reads changes |
| `pnpm accept [<dir>]` | The user's sign-off: checks afresh and records what `review` lists, [all or nothing](SPEC.md#review) |
| `pnpm accept unproved` | Records the listed obligations as simulated only. The user's decision |
| `pnpm new [<path>]` | Fills an empty root index or creates a child [starter spec](SPEC.md#writing-a-spec) |
| `node vibestack/spec.ts init [<dir>]` | Sets up an existing project ([above](#using-it-from-another-package)) |
| `pnpm demo` | Runs the order example's scripted checkout session |
| `pnpm selftest` | Breaks the pipeline one way at a time and checks each break is caught, checks what the documents name, and installs and checks every example, as three cached tasks |
| `pnpm build` | Compiles the tools into `dist/`, the packaged `spec` command |
| `pnpm exec vibestack remote <command>` | Runs this repository's builds, tests, checks and dev servers on boat.dev or SSH boxes; after `setup`, also `vibestack-remote <command>`; see [Remote boxes](#remote-boxes) |

| Exit code | Means |
|---|---|
| 0 | green |
| 1 | a `✗`, or an error |
| 2 | bad arguments; prints the usage to stderr (`spec --help` prints it and exits 0) |

CI runs `pnpm verify` on each pull request and push with the same fixed
profile as local checks, and a fresh nightly run with a larger fixed profile
([CI](CONTRIBUTING.md#ci)).

For official WebArena Shopping runs, enable `webarena_public_search` to include
tasks 274–278. The Chromium user signs in with the benchmark’s synthetic
account, types the reviewed term, then resumes Grace and checks the new results. The scorecard
reports user-assisted checks and official landing and no-action scores.
Task 277 asks for “batteries for iphone 13,” while the official URL expects
“iphone 13.” The journey keeps the full requested phrase and the evaluator
keeps its original reference.

## Remote boxes

Twenty agents running `pnpm check` at once will saturate any laptop. `vibestack remote`
moves the heavy work (installs, builds, tests, Quint model checking, Dafny proofs, browser
tests, dev servers) to remote Linux boxes. Agents keep running locally and type the same
commands; nothing in Claude Code, Codex or Antigravity changes.

```sh
pnpm exec vibestack remote setup          # once per machine, from any directory: the client, the pnpm/npx/pnpx/vsr
                                          # shims and vibestack-remote in ~/.local/bin, and a block in ~/.zshenv and
                                          # ~/.bash_profile that keeps them in front of nvm; rerun after updating vibestack
vibestack-remote add boat                 # boat.dev sandboxes: installs the CLI, logs in, records the largest box your plan allows
vibestack-remote enable                   # once per repository: every worktree of it now runs remotely
pnpm check                                # runs on the box; output, exit code and files it writes come back
pnpm dev                                  # runs on the box; prints [remote] http://localhost:5173
```

- **Where.** `add boat` gives each worktree its own boat.dev sandbox (x86_64 Ubuntu),
  sized from the project's largest memory need. The boat plan sets the ceiling: the
  $20 plan offers up to `large` (8 vCPU, 16 GB), `xlarge` (16 vCPU, 32 GB) needs the
  $100 plan. `add ssh <host>` adds an always-on box you reach over SSH (a Hetzner
  dedicated server, exe.dev, any VM); worktrees stick to the box with the most free
  memory. Both kinds can be configured; `enable --provider <name>` picks one.
- **Cost.** One sandbox per worktree, created by its first command and stopped 30
  minutes after its last ends (the box keeps itself on while a command runs; if it prints
  `[remote] the box cannot keep itself on`, only a connected client does, so stay attached
  to a long run); the next command resumes it in seconds. `large` bills at
  twice the rate of `default` (4 vCPU, 8 GB), so keep `memoryGb` honest. New worktrees
  start from the repository's image, a saved copy of a warmed sandbox, re-saved in the
  background after a green run when it has fallen behind (at most every 6 hours; a failed
  save is printed by the next run); `vibestack-remote template --refresh` saves one now. A
  save keeps the image it replaced until the next save removes it.
- **Sync.** Before each command the worktree (tracked, untracked and the `include`
  files below) is snapshotted as a git commit with a private index and pushed over one
  multiplexed SSH connection; only new objects travel. Commits origin has never cross
  your link: a box that lacks them fetches them from GitHub itself, asking the client
  for your `gh` token for that fetch only (it is never stored), and your machine sends
  only its own commits. It refuses to upload more than 50 MB of history the box lacks
  (one that could not fetch origin, or made from an old image), runs nothing and says
  why; `VSR_UPLOAD_HISTORY=1` before the command uploads it. The box rewrites only the
  files that changed, at the same absolute path as on your machine, so error paths are
  real local paths and mtime caches stay warm. Files the command writes (the lockfile,
  snapshots, and ignored files matching `outputs`, by default `gen/**`) come back when it
  exits; a file you edited meanwhile keeps your version and the box's copy is saved under
  `.git/vibestack-remote/kept/`. Files matching `lazyOutputs` (by default
  `gen/traces/**`, often thousands of files) stay on the box, and one `[remote]` line says
  how many when that changed; `vsr pull` brings them all back, `vsr pull '<glob>'` the
  ones you need (globs relative to the current directory), with the same rule for files
  you edited. Dev servers also get your edits
  live. SSH compresses the traffic, which matters most on a slow link.
- **Git stays local.** Commit and push as usual; the box never pushes.
- **Like a local process, that survives you.** Piped stdin reaches the command and Ctrl-C
  stops it. The command runs on the box as a job, detached from the SSH connection and
  from the client: when the connection drops it keeps running, and the client reconnects
  and receives the output it missed, exactly once; after 30 minutes awake without the box
  (a sleep of your machine does not count) it detaches (exit 75), the run still going.
  Without a network it asks boat again for a minute before it gives up. SIGTERM or
  SIGHUP (an agent's tool timeout, a closed terminal) detaches a check, build or test: it
  keeps running and the client exits 75. Running the same command again on the same files
  picks it up, live or finished, with the last 400 lines it wrote so far and its exit
  code, whether or not you committed those files meanwhile, for an hour after it ended;
  later the same command runs anew, and `vsr attach` collects it for 7 days. Once one
  command has taken its exit, the same command runs anew: a
  retry is never served a result it may already have had. `vsr attach` picks up the newest run whatever the files are now and
  shows all its output (`--tail N`: its last N lines). Several commands can follow one
  run, and each gets its exit code. A run whose box worktree another command moved to
  other files is never picked up: it goes on, on a mix of both, says so, and its files
  are not brought back; the same command run again replaces it. A newer
  start of the same command in the same directory on changed files (a new log or scratch
  file in the worktree counts) stops an older one no client is following and says which
  run it replaced; a run that was replaced or cancelled is not kept, so asking for it
  again runs it from the beginning. A dev server (`watch`) stops on any signal, 12 hours
  (`detachHours`) after its client went silent, and when its script is started again in
  that directory while no client follows it. Any other command detaches like a check, so
  a server started without `watch` (`pnpm exec vite`, `vsr node server.js`) keeps running
  after a signal until it has done nothing for 10 minutes with no client, as a server
  nobody can reach: give its script `watch: true` or stop it with `vsr cancel`.
- **Exit code.** Always the command's own. Files that could not be brought back are a
  `[remote]` line, and the next run brings them.
- **Ports.** Ports a command listens on are forwarded to `localhost` while it runs,
  on the same port when it is free here. Dev servers (`watch`) print the forwarded URL as
  `[remote] http://localhost:PORT`. Other commands are checked for ports after their first three seconds.
- **Secrets.** Ignored files matching `include` (default `.env`, `.env.*`, `.dev.vars`)
  travel with the worktree (and so into the repository's image saved from it, which
  stays private to your account); variables named in `env` are copied from your shell, and an
  `env` entry `NAME=value` sets the variable for every command whatever your shell holds
  (`VITEST_MAX_WORKERS=2`).
  `~/.config/vibestack/turbo-cache.json` is copied to each box, so boxes share the
  Turbo remote cache with your machine and CI. When it also has a `boxToken` (the
  cache worker's optional `CACHE_BOX_TOKEN`), a box receives only the `apiUrl` and
  that token, never the write token: what boxes write stays in a box namespace that
  CI never reads, and boxes share their spec results with each other through it.
  Set the worker's secret before adding `boxToken`: a box whose token the worker
  does not accept says so in one `[remote]` line and runs without the remote Turbo
  cache and without shared spec results. `"sharedCache": { "spec": "r" }` in
  `~/.config/vibestack/remote.json` makes boxes only import spec results, and
  `"off"` stops the sharing.
- **Memory.** Every command runs in its own cgroup capped at its `memoryGb`; a box admits
  a command only when the limits of what already runs leave room, so one runaway proof
  cannot take down the others. The box is sized for the largest limit, so a small
  project limit with one large command keeps most runs light. `vibestack-remote stats`
  reports peak memory per command and `--write` records suggested limits in
  `vibestack.json`, never more than the largest box your plan offers.

The project commits what it needs, never where it runs:

```json
{
  "remote": {
    "memoryGb": 4,
    "commands": { "check": { "memoryGb": 12 }, "dev": { "watch": true }, "deploy": { "local": true } },
    "include": ["**/.env", "**/.dev.vars"],
    "outputs": ["gen/**", "**/gen/**"],
    "lazyOutputs": ["gen/traces/**", "**/gen/traces/**"],
    "env": ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "VITEST_MAX_WORKERS=2"],
    "provision": ["pnpm exec vibestack doctor --install"],
    "start": ["docker compose up -d"]
  }
}
```

`setup` (default: a frozen, offline-preferred pnpm install) runs on the box step by step:
a worktree runs only the commands it has not yet run against the current lockfile and
`setupInputs` (files inside submodules included), so appending a command runs just that
one. A plain install step (`pnpm install …`) followed by another step runs again only when
what it installs changes: the lockfiles, manifests, `.npmrc`, pnpmfile and patches among
`setupInputs`; the steps after it answer for the other inputs. `provision` installs what the box needs: it runs when its commands change, when it
has not run against the lockfiles among `setupInputs` and the files among
`provisionInputs` (default `**/vibestack/src/doctor.ts`, which decides what
`doctor --install` installs), or when a tool it installed is gone, and not again because the box stopped and
resumed. `start` runs once per boot of
the box in each worktree, after both: the commands that start what the project needs
running, such as a local database, which no stop survives. An install command (`pnpm
install`, `pnpm add`) is its own setup, and neither runs before it. Commands run on the
exact Node `node` names (default 26.13.1). The worktrees of a box share one pnpm store,
one Turbo cache per repository and every spec result (`.spec-cache` entries) any of them
computed, so a new worktree starts warm, and the image carries all three to new boxes
(a box made from it keeps them and drops the image's own worktree and runs; one saved by
an older vibestack holds none and is replaced after the next green run). A command that
is not watched stops `timeoutMinutes` (default 1440) after it started, the box's
preparation not counted (that has its own bound of 3 hours), or when its processes wrote
nothing and used under 2% of one core for `stallMinutes` (default 45);
`commands.<script>` sets either for one command. `enable --config <file>`
stores a file's `remote` block for branches that have none; a branch's own
`vibestack.json` wins over it. The other `vibestack-remote` commands (in an enabled
repository `vsr status`, `vsr runs`, `vsr attach`, `vsr cancel` and `vsr pull` are the same as the five here):

| Command | Does |
|---|---|
| `status` | the worktree's sandbox, plan and image, the box's memory, load and running commands; never starts a sandbox |
| `stats [--write]` | peak memory per command and suggested limits |
| `doctor` | checks the client, plan, box and memory limits end to end |
| `shell` | opens a shell in the worktree on its box |
| `runs` | the worktree's runs on its box, live and not yet collected: id, age, state, command; never starts or resumes a sandbox |
| `attach [run] [--tail N]` | follows a run to its end, files and exit code included; resumes a stopped sandbox |
| `cancel [run]` | stops a run on the box, the newest live one when none is named; naming a finished run drops it; never starts or resumes a sandbox |
| `pull [glob...]` | brings back the `lazyOutputs` the worktree's box holds, all or the ones the globs match; resumes a stopped sandbox |
| `template --refresh` | saves the worktree's sandbox as the repository's image now; `status` and `doctor` show the image's age, whether it is behind and the last save's failure |
| `stop`, `destroy` | stops or deletes the worktree's sandbox |
| `gc [--yes]` | deletes sandboxes of removed worktrees; `--yes` also deletes `vs …` sandboxes this machine has no record of |

`VIBESTACK_REMOTE=off` runs one command locally.

### Agents in a cloud container

An agent that itself runs in a cloud container (Claude Code on the web, Codex cloud, a
devcontainer) has no shims: the container is its box. `CLAUDE.md`, `.claude/skills`, the
other agents' skill links and the hooks are git-ignored links that `pnpm install` makes
(`vibestack link`), so the container installs before the agent starts. Paste this as the
environment's setup script (a devcontainer's `postCreateCommand`):

```bash
set -e
nvm install 26 && nvm alias default 26   # or however the image installs Node 26
npm install -g pnpm@10                   # it switches itself to the version packageManager pins
pnpm install                             # also runs vibestack link: CLAUDE.md, the skill links, the hooks
pnpm exec vibestack doctor --install     # Dafny and Z3 (x86_64), Quint's evaluator, Chromium and its libraries
```

In the vibestack checkout the last line is `node vibestack/spec.ts doctor --install`.
Dafny publishes no Linux arm64 build, so on an arm64 host (a devcontainer on Apple Silicon)
use an x64 image (`--platform linux/amd64`) or put Dafny 4.11 and its Z3 on PATH.
The setup script is the phase with network access, and Codex cloud's agent phase has none by
default, so nothing `pnpm check` needs is left to download later. It reaches the npm registry
(or the one `.npmrc` names), `github.com` and `release-assets.githubusercontent.com` (Dafny,
Quint's evaluator), `cdn.playwright.dev` and `playwright.download.prss.microsoft.com`
(Chromium) and the distribution's package mirrors (Chromium's libraries, as root or with
sudo: a sudo that asks for a password asks on the terminal, and with no terminal `doctor`
names the `sudo` command to run). Add what the project's `remote.setup`, `provision` and `start` run on a box, and set
its `remote.env` variables as the environment's variables or secrets: no box runs them here.
Java 17+ is needed only for the optional `quint verify`
([SPEC.md, "Checking harder"](SPEC.md#checking-harder)), never by `pnpm check`. A fresh
container has no Turbo or spec cache, so its first `pnpm check` runs everything. Where the
agent's phase has network, a `~/.config/vibestack/turbo-cache.json` the setup script writes
from a secret shares the Turbo remote cache; give it `apiUrl` and `boxToken` alone, as a box
receives it, so the container writes only where CI never reads. The [`remote` skill](.agents/skills/remote/SKILL.md#agents-running-in-a-cloud-container)
says how an agent develops there.

## Examples

Each example is a whole application on the stack, standing apart from the
workspace.

| Project | What it covers | Open in Studio |
|---|---|---|
| [Order checkout](vibestack/examples/order/README.md) | Guards, payments, cancellation and a proved event ledger | `pnpm studio vibestack/examples/order` |
| [Team dashboard](vibestack/examples/dashboard/README.md) | Shared spreadsheets, chat notifications and a project registry | `pnpm studio vibestack/examples/dashboard` |
| [Shared to-do list](vibestack/examples/fullstack/README.md) | HTTP server, browser client and two tabs over an unreliable network | `pnpm studio vibestack/examples/fullstack` |
| [Assistant](vibestack/examples/assistant/README.md) | Trusted senders, bounded turns, late replies, confirmation before payment and a secret card | `pnpm studio vibestack/examples/assistant` |

## Repository

| Path | Holds |
|---|---|
| `spec/` | The one spec tree: the product, and a directory per app or package |
| `apps/app` | A hello world application with one of each thing the stack offers, to replace with yours |
| `apps/benchmark` | The BillWorld and WebArena browser benchmarks, which import `apps/app` |
| `packages/design-system` | Design tokens, built into Tailwind's theme |
| `packages/ui` | Shared React components, with generated stories |
| `vibestack/` | The tools: generator, simulator, prover, Studio, testing and design helpers |
| `.agents/skills/` | What agents read before each kind of work, with bundled references |
| `.agents/claude-settings.json` | The committed template for generated Claude settings |
| [AGENTS.md](AGENTS.md), [SPEC.md](SPEC.md), [CONTRIBUTING.md](CONTRIBUTING.md#architecture) | The procedure, the spec reference, and the map |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
