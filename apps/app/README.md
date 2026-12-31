# @repo/app

Grace's tablet interface. Its requirements are [`spec/app/index.md`](../../spec/app/index.md), in the one spec
tree at the repository root; `pnpm check` there generates `gen/` here and checks this package's types, tests
and traces (SPEC.md, "One spec tree").

| Piece | Is |
|---|---|
| `src/app.vibe` | the application's layers: the workspace machine (`spec/app/workspace.md`) as the one app state, the page layer machine (`spec/app/surface.md`) beside it, and the native page |
| `src/nativePage.vibe`, `src/surfacePlugin.ts`, `src/webPage.vibe` | the native page plugin as an Effect service; with no plugin (Vite in a browser) a page opens in a frame, and only from a loopback address: any other website's load fails with a note that websites open on the tablet. A link the frame follows on its own page is recorded where it lands, and a move it cannot read restarts the visit at the tab's address |
| `src/page.vibe` | the page layer's host side: native pages follow the tabs, and a Grace control is drawn over the page only after the host routes its rect |
| `src/useApp.ts`, `src/PageLayer.tsx` | React hooks over both machines; what the interface measures (`PageArea`, `OverPage`) |
| `src/App.tsx`, `src/Browser.tsx`, `src/Grace.tsx` | Home, the browser window and Grace's window, on `@repo/ui` |
| `test/app.browser.test.tsx` | the journey "Use the website under Grace's controls", with the plugin faked at its boundary (`pnpm test:browser`) |
| `scripts/android.ts`, `scripts/aosp.ts` | the Android and AOSP runners, checked by `pnpm typecheck` against upstream's Android tools read from their source. That needs `allowJs`, which also lets `src/` and `test/` import untyped JavaScript with loosely inferred types. `scripts/build-consumer.ts` derives the options of `buildAndroidConsumer` from `build-consumer.mjs` and retypes the five whose defaults infer `any`, `null` or `never[]`, so a renamed or removed export or option fails the typecheck. `toolchain.ts` leaves its parameters untyped, so `scripts/toolchain.d.ts` declares its two functions by hand, and a change to them shows only when a runner runs |

| Command | Does |
|---|---|
| `pnpm dev` | the app, with Vite |
| `pnpm typecheck`, `pnpm build` | Check types or build `dist/` from the current Grace model and design tokens. The Android and Cloud releases use this same web build. |
| `pnpm test`, `pnpm test:browser` | the tests in Node, with the derived property tests; the browser tests in Chromium |

## Browser qualification

The benchmark harness is its own workspace package, `apps/benchmark` (`@repo/benchmark`). It imports this
app through the root barrel of `@repo/app`: the journey helpers in `test/journey.tsx` for Chromium and, for Node,
the test project with its servers and site observation in `test/project.ts`. Without an external input, `test:browser` exercises a reviewed Help link on a local TLS website.
Set a benchmark input below to run the corresponding external cohort instead.

Dispatch the CI workflow with BillWorld enabled to run the Fleet cohorts and
the released statement task. Fleet runs four deterministic shards against the
same numbered cohort in the pinned catalog. The aggregate independently
derives its biller IDs, start and destination routes, and shard sizes from
the catalog. It requires a passing browser receipt for every biller. For a local Fleet run, set `GRACE_BILLWORLD_DIR` to the
pinned checkout used by CI. Set `GRACE_BILLWORLD_SHARD` to `1` through `4`
to run one shard, or omit it to run the full cohort. Fleet requires Python 3
for its result-directory lock and an unmodified tracked Grace checkout.
Choose a positive cohort number through `GRACE_BILLWORLD_COHORT` locally or
`billworld_cohort` in CI. Omit it for cohort 1. The pinned catalog has 595
disjoint cohorts. Cohorts 1–594 contain 100 billers each. Cohort 595 contains
77, assigned across the four shards in groups of 20, 19, 19, and 19. Each CI
dispatch runs the selected cohort. To run cohort 2 locally, set the fixture
and hosted benchmark variables and use:

```sh
GRACE_BILLWORLD_COHORT=2 pnpm --filter @repo/benchmark test:browser -t 'Follow Grace to a benchmark link'
```

To select an individual case, add its displayed ID or a unique prefix to
the `-t` pattern. Long IDs and IDs with non-ASCII characters use a short
prefix and a hash in the Vitest title. The receipt retains the full task ID.

To resume locally, set `GRACE_BILLWORLD_RESUME_DIR` to the existing
`fleet-*` directory containing `cohort.json`. Keep the same Grace commit,
BillWorld checkout, cohort, and shard setting. The same browser command
lets an already complete shard validate without opening pages. To resume in CI, dispatch on the original Grace commit and
supply its workflow run ID in `billworld_resume_run`. Each shard must have
uploaded its receipt directory in that run.

Fleet preserves the initial cohort manifest and every completed receipt,
including failed grades. It runs only billers without a receipt and
rebuilds scores from the receipts. A stopped writer releases the directory
lock when its process exits. A score without a final receipt is rerun.
The final aggregate requires every receipt in the selected cohort at the
same Grace commit.

The released case is `task_md9`, mapped upstream to `malden-view-bill-v1`.
CI checks out the public BillWorld revision
`95a2815e4f5e6ee3e6bd5e3a523e8f151e502b89` and prepares the three public
WVU Medicine PDFs required to boot its shared host. The versioned CI cache
holds the original bytes. Preparation verifies the size and SHA-256 of each
file on both cache hits and fresh public downloads against the pinned
[upstream document manifest](https://github.com/gracefultechnology/billworld/blob/95a2815e4f5e6ee3e6bd5e3a523e8f151e502b89/billworld/research/wvu-documents.json).
The Malden journey uses the shipped portal routes.

The simulated person uses the fixture account to sign in, opens the utility
account and current bill, and presents that statement to Grace. They submit
the released read-only question, review and start its read plan, and select
**Read statement**. The planner reply is scripted at the test boundary.
Grace reads the real fixture document and the upstream grader checks her
visible answer. The job requires a rejected zero-action control and all six
checks on the completed trial, including unchanged protected state and
credentials. CI uploads asset provenance and both grader receipts as
`billworld-released-task-md9`.

The same CI job runs the Fleet `view-bill` cases listed in
`apps/benchmark/test/fleet.fixture.ts`. Manual CI defaults to the `reference` cohort. Select
`held-out` in `billworld_statement_cohort` to run the 25 disjoint assignments
from the [preregistered run](https://github.com/gracefultechnology/grace/actions/runs/45240036784).
That assignment takes the lowest SHA-256 of `Grace held-out statement 1/`
plus the eligible catalog ID per family, excluding all reference sites. Both
cohorts apply the same grader and controls. Set `billworld=false` with
`held-out` to run the statement job without the navigation cohort. The
qualification inventory records the selected cohort and exact billers.

For a Fleet-only local run, set `GRACE_BILLWORLD_RELEASED_DIR` to the pinned
checkout and optionally set `GRACE_BILLWORLD_STATEMENT_COHORT=held-out`:

```sh
pnpm --filter @repo/benchmark test:browser -t 'Read the Fleet .* BillWorld statement'
```

Each Fleet case signs in to an isolated local simulator and reads its
current statement through the reviewed Grace plan. The pinned Fleet grader
checks the amount and due date, login, unchanged account settings and zero
payments. Each Fleet episode must reject no action, a wrong answer, and the
correct amount with the due date one day late. After the journey captures
Grace’s answer or refusal, the test supervisor reads the episode’s original
amount and due date to build the third control. Only the supervisor sees those
reference values. CI uploads these receipts and the qualification inventory as
`billworld-fleet-view-bill`.
The inventory derives eligibility from the pinned catalog and upstream task
generator. The required cohort includes 17 official passing reads and eight
expected refusals. The refusal journeys check in Chromium that Grace leaves
an ambiguous read unconfirmed. Their receipt check requires an empty answer,
rejection by the bound grader on the answer predicate alone, and all three
rejected controls. The inventory lists each eligible template's website count
and the selected, attempted and officially passing billers. A pass requires the
bound grader's accepted answer and all three rejected controls. CI writes the
inventory when journeys fail or produce no receipts. The planner is scripted
for these statement journeys.

The standard verification job exercises Google sign-in and cross-app tasks in
Chromium. A resettable loopback provider serves OAuth consent, Gmail messages
and Calendar events for synthetic accounts. In **Gmail signup to Calendar**,
the person opens a clinic email and approves the appointment. The test reads
the saved event from that account’s calendar. A second journey checks a named browser page, two
appointment emails with the same subject, and a saved calendar event.
Rereading the first email leaves the second email step open. A third journey
checks that approving the plan and approving the calendar write are separate
decisions. The native chat journey checks that the person sees a browser plan
for review before starting it.

In GitHub Actions, dispatch `ci` with `cross_app_only` enabled to run these
four journeys with the usual Linux setup. CI uses the repository variable
`GRACE_CROSS_APP_RUNNER` as the runner label when set and otherwise uses
`ubuntu-latest`. This mode skips the benchmarks, repository-wide verification,
and verification cache and artifact uploads. The journeys use the local
provider and require no real accounts or hosted inference key.

After `pnpm gen`, run the same journeys locally with the following command.

```sh
pnpm --filter @repo/app test:browser test/mail.browser.test.tsx test/app.browser.test.tsx \
  -t 'Gmail signup to Calendar|Follow one reviewed plan across apps|Save a separately approved email appointment|Open a control from the agent reply'
```

## Android

From the repository root, run `git submodule update --init vendor/eliza` and then Eliza's own
install from the [root setup](../../README.md#run-grace-cloud); without it Eliza's Core does not
compile. Grace uses the Android consumer host and APK inspection from the pinned Eliza OS package,
with WebView, Wi-Fi and Passwords bridges from Eliza OS Bridges. The Android build generates
Eliza’s Core, Cloud and Agent models from the pinned checkout. It builds the device entry from
Eliza Agent Host and writes the verified bundle to `vendor/eliza/packages/agent-host/dist/bundle`. The build
downloads each target's pinned Node runtime from Eliza's public Android Node prerelease when the
executable and build manifest are absent in `vendor/eliza/packages/os/dist/android/<abi>`. The
runtime lock is Eliza's `packages/os/aosp/runtime/node.lock.json`. The OS stager checks the runtime digest,
ELF ABI and Android interpreter, then inventories the bundle, PGlite assets and native executable
in `artifacts/agent-runtime/<pinned-commit>/<abi>`.

`pnpm android` (Node 26,
JDK 21, Android SDK platform 36 with build-tools 36.0.0; `ANDROID_HOME` and `JAVA_HOME`, or their
usual install paths) writes `artifacts/launcher-debug.apk` for one processor type,
`--abi arm64-v8a` (the default: the tablet and an Apple silicon emulator) or `--abi x86_64`.
Choose the cloud deployment at build time with `--cloud-profile`. The default
is `standalone-production` for Grace Cloud. `standalone-staging` uses Grace Cloud staging and
builds debug APKs only. `shared-production` uses Eliza Cloud
production. `shared-staging` uses Eliza Cloud staging and builds debug APKs only.
The choice fixes the account registration and callback,
the web bundle's cloud origins, and the embedded agent's inference endpoint.
Builds for any profile but the default write their APKs, verification manifest and intermediate files under
`artifacts/cloud-profiles/<profile>/`. Use the same `--cloud-profile` with `--verify`.

`GRACE_ENCLAVE_ORIGIN`, the enclave's https origin, is required and the build fails without it: care circle, calling, and home hazard alerts reach no one otherwise. CI builds that are never installed name `https://enclave.invalid`.

`GRACE_MICROSOFT_CLIENT_ID`, the public client id of Grace's app registration at Microsoft, lets the tablet connect Outlook, Hotmail, Live, MSN and Microsoft 365. The registration is a public client for personal and work accounts, with `<web origin>/android/mail/signed-in` of each cloud profile as a redirect address and no secret. Without the id the build succeeds and Outlook is shown as not ready yet. Leave it unset for now: a tablet signed in to Grace still shows only the Google mail and calendar of that account, so an Outlook account would not be seen there until both share one list.

`--release` adds the release APK: `launcher-release.apk`, signed, when `GRACE_KEYSTORE`
(absolute, or relative to `apps/app`), `GRACE_KEYSTORE_PASSWORD`,
`GRACE_KEY_ALIAS` and `GRACE_KEY_PASSWORD` are all set (`signing` in `android/host.json`; Gradle
refuses a partial set, and the build fails if they are set and a release comes out unsigned),
otherwise `launcher-release-unsigned.apk`. The build, its web bundle and `cap copy` steps, Gradle
and the check get only `PATH`, `HOME`, `TMPDIR`, `LANG`, `GRADLE_OPTS`, `GRADLE_USER_HOME`, these
signing variables, the Android and Java locations, `ANDROID_USER_HOME`, the Capacitor project and web
directories, the selected cloud profile's `VITE_GRACE_CLOUD_*` origins, `VITE_ENCLAVE_API_ORIGIN` and `VITE_GRACE_OUTLOOK_READY`, never the rest of the
environment, so `CI` and `TURBO_*` do not reach the nested code generation. `artifacts/apk-manifest.json` lists each APK this build
produced with its processor type, size, SHA-256, requested permissions and the signer verified by `apksigner` from
Android Build Tools 36.0.0. A debug build removes release APKs left by an earlier `--release` run. Each APK
is checked against Grace's distribution policy in `scripts/android.ts`, using the manifest
and signer parsers from `@elizaos/os`. Backups are disabled and only listed components can
be exported, with their required permissions. The check also requires a version and rejects source
maps and test-only names. Grace checks the compiled network security resource that Android uses.
Standard builds disable cleartext HTTP app-wide, so a Wi-Fi network's web sign-in page cannot
open on the tablet and Grace says so. TLS uses Android's default trust settings.
The BillWorld fixture also disables cleartext while trusting only the episode CA for localhost. A failed build or check removes its APKs and the manifest,
an earlier build's included. An interrupted build can still leave an APK the manifest does not list,
so installing (`--install`, `--emulator`, the BillWorld run) and `pnpm aosp` refuse any APK whose
SHA-256 differs from its entry in the `apk-manifest.json` beside it. The build
fails unless an APK carries the agent (`assets/agent/agent.mjs`, `libeliza_node.so` for exactly
one processor type, `assets/agent/inventory.json` and every file that inventory lists, which the
service unpacks before it starts) and the pinned local keyword detector.
It checks the packaged asset and native libraries against the wake detector’s
inventory, rejects other on-device model and inference artifacts, and checks
the native Grace account. The
`versionCode` is `package.json`'s version, MAJOR·10⁶ + MINOR·10³ + PATCH, so raise the version for each release.

Every machine and CI sign debug builds with one key, `android/debug.keystore`, so a debug APK built
anywhere installs over one built elsewhere and the Google sign-in registration can name one
certificate. It is a throwaway debug key made for this with `keytool -genkeypair -keystore
android/debug.keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA
-keysize 2048 -validity 18250 -dname "CN=Grace Debug, O=Grace, C=US"`, never a release key and
never a copy of a developer's own `~/.android/debug.keystore`; its SHA-1 is
`18:C2:91:5A:D3:61:87:10:A5:7F:A3:94:D9:F4:82:4B:5E:6F:4F:58` and its SHA-256
`41:C2:73:72:4A:EA:BA:69:3F:1B:B0:91:A0:8B:E7:60:7E:75:AD:D8:A4:C4:19:9B:AF:69:50:0C:3A:89:C0:64`. The
build copies it into `android/generated/android-user/` and points Gradle's `ANDROID_USER_HOME` there.
Anyone holding the repository can sign a debug build with it, which is why no production registration
may list it.

The `staging` environment in `apps/cloud/wrangler.jsonc` registers this key instead. Its Worker,
`grace-cloud-staging`, serves `https://api-staging.graceforseniors.com` and
`https://app-staging.graceforseniors.com`, and its `NATIVE_CLIENT_REGISTRY` lists
`technology.graceful.grace` with the debug SHA-256 above and the sign-in return
`https://app-staging.graceforseniors.com/android/auth/callback`. Build a debug APK that signs in
there with `pnpm android --cloud-profile standalone-staging`: the profile names the staging origins
and that return, and the build sets the account's registry environment to `staging`.
Production's registry keeps only the release certificate, so a debug build of the default profile
cannot sign in to production. `pnpm --filter @grace/cloud test` reads both environments from the
Wrangler configuration and checks the `assetlinks.json` that Eliza's `nativeAssetLinks`, which the
Grace Worker serves on each web origin, publishes for it. Staging has no Stripe or SMS configuration, so
subscriptions and text codes are off there. To bring staging up:

1. Create a staging PostgreSQL database and run `CLOUD_ENVIRONMENT=staging DATABASE_URL=<owner
   connection> pnpm --filter @grace/cloud migrate`. Staging shares the database identity of the local
   configuration, so the same command prepares both, and the Worker's identity check cannot tell a
   local database from the staging one. Never point staging's `DATABASE_URL` at a local database.
2. Use the staging `HYPERDRIVE` binding in the Wrangler configuration for Worker database access.
   It uses a dedicated Railway runtime role with CA verification and query caching disabled.
   The hosted Worker loads the public deployment profile in `apps/cloud/profile.json`. Supply
   the staging digest, sealing and entitlement signing secrets it names, `EMAIL_CODE_SECRET`,
   `DEVICE_LEASE_SEAL_KEY`, `CEREBRAS_API_KEY` and `CARTESIA_API_KEY` through Worker secret bindings.
   The staging profile selects its own origins, database identity and entitlement public key.
3. Run `pnpm --filter @grace/cloud bundle`, which dry-runs both environments. Each Worker uses
   its own assets directory under `apps/cloud/.wrangler/assets/`, with Grace built for that
   environment’s origins and Eliza’s return-page templates at their original filenames. In
   `apps/cloud`, run `pnpm exec wrangler deploy --env staging --secrets-file <staging-secrets.json>`
   after both dry-runs pass. Keep the secrets file outside the repository.
4. In the Google project of the staging web client, register an Android OAuth client for
   `technology.graceful.grace` with the debug SHA-1 above, and add
   `https://api-staging.graceforseniors.com/api/auth/google/callback` and
   `https://api-staging.graceforseniors.com/api/v1/eliza/google/connect/callback` to that web client.

User QA receives the release-signed APK. R8 shrinks the release build, Capacitor preserves its
plugin methods, and the content check enforces `debuggable=false`. The Grace release key for
`technology.graceful.grace` is held outside this repository. Supply the established key through
the four signing variables above. The [production App Links document](https://app.graceforseniors.com/.well-known/assetlinks.json)
publishes the certificate SHA-256, which `android/release-signer.json` holds for the AOSP image's
staging. The SHA-1 for Android Google client registration is
`7D:9D:BF:44:E3:E5:D6:29:16:D3:DE:95:24:97:4A:A1:F6:10:D4:02`.

Built from Grace `c484352` and Eliza `21fac1f`, each launcher APK passed the content check:
agent payload and inventory, Node runtime, the native Grace account, the pinned wake keyword
detector and no other inference class, and `debuggable` only in the debug build. Rebuilding a debug
APK from that source gave the same SHA-256. The release APKs were signed with a throwaway RSA 2048
key. Their SHA-256 depends on that key, so the table leaves it out. Another key can change the
signing block and so the size.

| APK | Processor type | Bytes | SHA-256 |
|---|---|---|---|
| `launcher-debug.apk` | `arm64-v8a` | 179,013,298 | `92640c8e9b0d8c80c1ce447337fa858de9460282e6d324b862d92433b64c1d83` |
| `launcher-release.apk` | `arm64-v8a` | 165,856,583 | depends on the key |
| `launcher-debug.apk` | `x86_64` | 182,359,724 | `86658017a8f512f79816d83ac0748e387781394806e43e90f69a43169c509223` |
| `launcher-release.apk` | `x86_64` | 169,198,913 | depends on the key |

The last release built with the Grace release key came from Grace `ace4d8e` and Eliza `3423598`,
before this pin; it passed the release certificate and 16 KiB alignment checks
([release source](https://github.com/gracefultechnology/grace-new/pull/90)).

### On the tablet

User QA runs the launcher release APK on the Lenovo TB336FU's own Android, which has Google Play
services and Chrome: the native Google account picker signs her in (untested on a prepared tablet,
see step 4), and a website's own Google sign-in opens in Chrome. The Grace image (`aosp/README.md`)
is staged, not built. The person preparing the tablet does this by hand. The build and exercise
scripts refuse any serial that is not an emulator's; only `tablet:prepare` in step 3 works on a
tablet.

1. In Android's Settings, About tablet, tap Build number seven times; in System, Developer options,
   turn on USB debugging, connect the tablet and allow the computer.
2. `adb -s <serial> install -r artifacts/launcher-release.apk`, with the serial `adb devices` lists. A
   tablet holding Grace signed by another key refuses it: `adb -s <serial> uninstall
   technology.graceful.grace` first, which deletes her data.
3. Before anyone signs in to an account on the tablet, run `pnpm --filter @repo/app tablet:prepare
   <serial>`. It lists what will change and changes nothing. Add `--manage` and type the serial when
   asked to make Grace the device owner, which makes her Home, pins her and grants her the
   microphone. Only a factory reset takes that away again. The command erases nothing. It stops,
   having changed nothing, when Grace is missing, another app manages the tablet, someone is signed
   in to an account on it or it has several users, and afterwards it fails unless Grace is the
   owner, is Home and is pinned. Android's own managed set-up of a new or reset tablet, which Grace
   also answers, has not been run at all, by QR code or otherwise: do not hand over a tablet set up
   that way.
4. With the cable still connected, sign her in to Google. Nobody has checked that this works on a
   prepared tablet: with no Google account on it, the picker has to open Google's own add-account
   screens, and Android may refuse them while Grace is pinned. Try it on a spare or freshly reset
   tablet before preparing hers. If the screens do not open, run `adb -s <serial> shell am broadcast
   -a technology.graceful.grace.action.SUPPORT_UNPIN -n technology.graceful.grace/.GraceSupportUnpin`,
   add the account in Android's Settings and restart the tablet, which pins Grace again.
5. To try Grace without managing the tablet, skip steps 3 and 4: press Home and choose Grace, Always, or
   Settings, Apps, Default apps, Home app, Grace. The stock launcher stays the way back, and Android
   asks for the microphone at the first Talk or during “Hey Grace” set-up.
6. Turn USB debugging off. On an unmanaged tablet, use Developer options. A prepared tablet cannot
   open Android's Settings, so do it last from the computer: `adb -s <serial> shell settings put
   global adb_enabled 0`, after which `adb devices` no longer lists the tablet. `tablet:prepare`
   leaves debugging on and prints this command. Once it is off, support cannot unpin Grace or install
   over USB, and only a factory reset, which erases the tablet, brings that back. A release built
   with `--update-manifest-url` can still update itself; one built without it cannot.

To try set-up on a development tablet, `pnpm tablet:install <serial>` installs the debug launcher
build with `adb install -r` and never uninstalls. It first runs `test/setupRecordings.test.ts`, which
walks every set-up screen and answer and refuses the build if any sentence Grace can say has no
recording of her voice and no recorded nameless wording
([spec](../../spec/app/setup.md#set-up-is-written-and-spoken-once-she-is-connected-and-cloud-speech-is-available)).

Keyword detection runs on the tablet. Grace Cloud handles conversation
recognition, voice synthesis and reasoning. The memory observations below
precede the wake detector and cover the app and its embedded agent.

### On the emulator

```sh
sdkmanager "system-images;android-36;google_apis;arm64-v8a"
avdmanager create avd -n <avd> -k "system-images;android-36;google_apis;arm64-v8a" -d pixel_tablet
sed -i '' -e 's/^hw.gpu.enabled=.*/hw.gpu.enabled=yes/' -e 's/^hw.ramSize=.*/hw.ramSize=4096/' \
  ~/.android/avd/<avd>.avd/config.ini
pnpm --filter @repo/app android --emulator <avd> --exercise home
```

On an x86_64 host add `--abi x86_64` to that last line, or the arm64 APK will not install.

makes a fresh tablet AVD (2560×1600 at 320 dpi, host graphics, 4 GB) on an Apple silicon Mac (an
x86_64 host takes the `x86_64` image, and GNU `sed` takes `-i` without `''`), then builds, attaches
to the named AVD or boots it without a window and with host graphics (`-gpu host`; its log in
`artifacts/emulator-<avd>.log`), waits for `sys.boot_completed`, installs the launcher debug APK,
makes Grace the device owner and opens her, which makes her Home (she sets that herself), waits up to 10 minutes for the HOME intent to
resolve to her (an image's first-boot set-up, such as `google_apis`'s `googlesdksetup`, holds Home
at a higher priority until it has run), starts Home and fails unless Grace is what Home opens, her
WebView shows the Home screen (the rail's Home is current) and no `am_anr` event since the install
began names her or one of her processes. Whatever fails after the boot, her events are named first
when there are any, with that failure as their cause. Other processes' are counted, not failed: on a
busy host the image's own (the phone, Google Play services, the launcher, SystemUI) keep timing out
for minutes after boot. It prints the emulator's WebView package and version. Every `adb` call has a
time limit (the boot 15 minutes, the install 5) and is killed when the command exits, and an
emulator that exits before it boots fails the command with its log. An emulator the command booted
is stopped when the command fails or is interrupted, and left running when it succeeds, for the next
`--install`; stop it with `adb -s emulator-<port> emu kill`. `--install emulator-<port>` does the
same on an emulator that is already running and never stops it, and also takes a Cuttlefish
device's local serial (`0.0.0.0:6520`, `127.0.0.1:6520`); it refuses any other serial, so a tablet on
USB is never touched. With `--release` the signed launcher release APK is
installed instead and the walk ends once Grace's process is running as Home; it needs the four
signing variables, and `--exercise` is refused, since a release build's page has no debugging
socket. An emulator holding Grace signed by another key (debug after release, or the reverse) has
her uninstalled, data and all, before the install.

Use `--exercise low-battery` on a disposable Android emulator to test the
15% cutoff and 20% recovery point, including on USB power. The test checks
the microphone through Android AppOps, the foreground agent through the
activity manager, and physical display sleep through the power manager. It
sets the system timeout to three minutes so normal timeout cannot satisfy
the one-minute sleep check. After Grace closes, it expects the display to sleep
first and her agent to stop at two minutes. It also reinstalls the same debug APK over
Grace and checks that the process changed while charge was still below 20%.
It then adds a reminder three minutes ahead, waits for the display to go to
sleep, and checks that the reminder turns it on again with the sheet showing.
The exercise does not check that the chime can be heard.
It restores the original screen timeout and resets Android's simulated
battery when it finishes. As with other device exercises, Grace remains
Home and the device owner.

`--exercise <name>` then walks `test/device/<name>.json` in Grace's WebView over its debugging
socket: an array of steps, each `{ "tap": "<accessible name>" }`, `{ "type": "<text>", "into":
"<accessible name>" }`, `{ "press": "Enter" }` or `{ "expect": "<text on screen>" }`, each given two
minutes; a step with any other key or an empty name is refused before the build, and a tap fails
when no visible thing or more than one has that name. `{ "homeCard": "Email" }` selects a Home
button by its title, including when its accessible name also announces a changing status.
`{ "call": "<Plugin>.<method>", "with": {
… }, "returns": { … } }` calls that native plugin's method in the page and fails unless it resolves
with a value holding everything `returns` names (nested objects compared the same way, other values
exactly); with `"refuses": "<message>"` in place of `returns` it fails unless the call rejects with
that message. `{ "key": "VOLUME_UP" }` or `"VOLUME_DOWN"` presses that hardware key (`input
keyevent`). Three steps check the agent: `{ "agent": {
"state": "<state>", "failure": "<cause>" } }` waits up to five minutes for the `EmbeddedAgent`
bridge's status to have that state (and cause), and fails at once when the status is `failed` with
another cause; the state is one of upstream's `unavailable`, `stopped`, `starting`, `running` and
`failed`, the cause one of `payload`, `storage`, `config`, `credential`, `agent`, `crashed` and
`runtime`, and any other is refused before the build; `{ "signIn": { "signedIn": <bool>, "google":
<bool> } }` reads the dedicated Grace account status and native Google configuration, rejects unexpected account fields, and checks the signed-in and Google-availability booleans; `{ "service": "<class>" }` waits up to two minutes
for `dumpsys activity services` to show that service of Grace's in the foreground; `{ "leaveFor":
"android.settings.<ACTION>" }` opens that Android settings page over Grace, asks Android to kill her
background processes (`am kill`), fails unless her process is the same one, and opens her again.
Twelve steps reach the host directly: `{ "evaluate": "<expression>", "returns": <JSON> }` awaits the
expression in Grace's page and fails unless its value is that JSON, and `{ "evaluate": "<expression>",
"rejects": "<code>" }` unless it rejects with that code; `{ "grant": "android.permission.<NAME>" }`
grants Grace that permission, as the person's Allow would; `{ "forget": "<SSID>" }` forgets that
saved Wi-Fi network (`cmd wifi forget-network`); `{ "approve": "<label>" }` waits up to three
minutes for a button with that label shown by Android's Settings (`com.android.settings`) or System
UI (`com.android.systemui`), such as Save in Settings' "Save this network?" dialog, and taps it, as
the person would, first acknowledging System UI's first-use "Viewing full screen" notice and
Android's "Wait" on a slow app, as the BillWorld walk does; `{ "notification": "<title>" }` opens
Android's settings over Grace, waits up to five minutes for a notification of hers with that title, and
opens her again; `browse`, `inFront`, `chimed`, `network` and `look`, described below; `{ "restart": "force-stop" }` force-stops Grace, opens Home and walks on in her new
process; `{ "restart": "reboot" }` restarts the emulator, sends no Home command and fails unless Grace
opens by herself and is pinned. A
failed wait or step names the page's address, visibility, current rail item, opening text and the
agent's status, and fails at once when Grace's WebView has closed its debugging socket. Each feature
adds its own file; `home.json` walks `spec/app/shell.md`, "Story: Reach everyday tasks from Home",
`agent.json` walks the agent service, `device-controls.json` speech and the device controls,
`signin-status.json` sign-in, `wifi.json` the Wi-Fi page forgetting the emulator's open AndroidWifi
and joining it again through Android's Save dialog, `wifi-password.json` the page joining a WPA2
network with its password, and `records.json` the record store, reminders and signed-out Files
refusal. `kiosk.json` restarts the emulator and checks that Grace is still managed, pinned and Home. `due-reminder.json` saves a reminder, opens a website in the tablet's browser with
`{ "browse": "https://…" }`, and waits up to four minutes with `{ "inFront": "Grace" }`, which keeps the
display on, for the reminder to bring her back, still pinned. `"withinMinutes": <1-20>` beside `inFront`
waits that long instead. It needs an image with a browser. `reminders.json` mutes the tablet, saves a
reminder, runs Grace's background look with `{ "look": "reminders" }` (`cmd jobscheduler run -f`) while the
browser is in front, and checks with `{ "chimed": 1 }` that `dumpsys audio` shows at least one alarm sound
from her process; it then taps Later, turns the network off with `{ "network": "off" }` (airplane mode),
force-stops her, and waits the fifteen minutes for the reminder to ask again. It checks that Android was
given the sound, not that a person hears it, and it turns airplane mode off when it ends. It runs signed
out, so the look finds no household. On a disposable emulator signed in to its own QA account, `files.json` saves a PDF, reopens
it after a process restart, renders its page and removes the file by its returned ID.

`wifi-password.json` needs an emulator whose only access point is that WPA2 network. Boot it first,
with an empty `TMPDIR` of its own so that it starts its own netsimd rather than sharing one another
emulator started:
`TMPDIR=<empty directory> emulator -avd <avd> -no-window -netsim-args "--wifi-ssid GraceWifiPage --wifi-password garden-fixture-2026"`,
then run `--install emulator-<port> --exercise wifi-password`. Both Wi-Fi walks expect Grace without
location access and, for `wifi.json`, AndroidWifi saved. A walk that stops after `forget` leaves the
AVD's quickboot snapshot without either, so boot it once with `-wipe-data` before walking it again.

A run of `develop` at `c8849b1`, before the APK carried the agent payload, with this check, on an
AVD made as above on a host with a load average between 140 and 370: both debug APKs of that time
passed the content check at 11,203,659 and 11,203,523 bytes (see the table above for today's), the cold boot took 5 minutes, the WebView was `com.google.android.webview` 133.0.6943.137,
all 19 steps of `home.json` passed, and it ended `Grace is Home and responding; other processes
raised 32 am_anr events since the install` and exited 0 in 14 minutes. Booted again with the current
script, the same AVD passed in 7 minutes with 5 other events. With `--install`, Grace stopped
(`run-as technology.graceful.grace kill -STOP`) and tapped failed the command in under a minute,
naming her `Input dispatching timed out` event with the step that could not finish as its cause;
Grace killed between two steps failed it in 19 seconds, the next step saying her WebView closed its
debugging socket. Interrupted with SIGTERM while booting, the command exited 143 and stopped the
emulator it had started; a plain build has no handler and dies on the signal.

`scripts/android.ts` generates the standalone Grace Cloud Gradle host in `android/generated/`
and shared Eliza Cloud Gradle hosts in `artifacts/cloud-profiles/<profile>/gradle/` from
`android/host.json` with upstream Eliza's `generateAndroidConsumerHost` (`vendor/eliza`, Gradle and
AGP 8.13), then upstream's `buildAndroidConsumer` builds the web UI with Vite, copies it in with
`cap copy android`, runs Gradle and copies the APKs out. The host's inputs are in `android/`: the
manifests, `MainActivity.java`, `GraceAgentService.java`, `GraceSpeechPlugin.java`,
`GraceWakePlugin.java`, `GraceDevicePlugin.java`, `agent.json` and `res/`. Grace may
ask for location and the camera, for a website, after the person's Allow.

The one flavor, `launcher`, is the tablet's Home (HOME intent filter): Back never leaves it, and
it has Grace's own Wi-Fi settings (upstream `ElizaWiFi`, with Wi-Fi permissions).

The website is ElizaSurfaceManager's `below-host` surface, a WebView under the transparent bridge
WebView. Android Back is dispatched to the web UI as a cancelable `hardware-back` event; unconsumed,
Grace dispatches `launcher-home`.

### Practice with the local website directory

Use a disposable tablet with the [shared website simulators](https://github.com/SlopDotCash/vibestack-emulators) in device mode. Set `TWINS` to the simulator checkout and `SESSION` to the session record created with `PORT=0 node qa/device.mjs > session.json`. Keep that device server running. Install the default Android API 35 image for the host CPU and the Android 36 build tools.

```sh
pnpm --filter @repo/app android --abi arm64-v8a --website-twins "$(node "$TWINS/qa/android.mjs" --certificate "$SESSION")"
node "$TWINS/qa/android.mjs" grace "$SESSION" "$TEST_APK" --hold
```

On x86_64, use `--abi x86_64`. Set `TEST_APK` to the path printed by the build. This standalone debug APK trusts only the session's temporary public issuer on `127.0.0.1` and is kept out of the usual Android distribution. Rebuild for each new session. The second command opens Internet on a fresh Android emulator, visits each of the 17 local websites and leaves the directory open for practice. Press Enter to discard the device. Omit `--hold` for the automated read-only tour. It opens a demo account on each site, searches, checks the selected result against the visible page and saved state, then closes the device. Use only made-up data. No account is required.

### The agent

The Android host starts Eliza OS's `EmbeddedAgentService` as a `specialUse` foreground service.
`GraceAgentService` supplies the product notification and the signed-in device credential.
`EmbeddedAgent` admits only the method and path combinations in `android/agent.json` and reaches the
agent over an authenticated private Unix socket. The native service publishes a private launch document and writes
the child credential and loopback token on stdin. Startup waits for an authenticated health response
with the current launch epoch.

On standalone Grace Cloud devices with Google Play services and native Google enabled, Grace opens the
Android Google account picker. Cloud issues a one-time nonce tied to the device PKCE challenge.
Android sends the Google result directly to Cloud, then acknowledges the device key before Grace
uses it. The Google ID token and PKCE verifier stay in the Android host. When email codes are
available, the person can request and enter a code in Grace Settings.

Register an Android OAuth client for `technology.graceful.grace` with release certificate SHA-1
`7D:9D:BF:44:E3:E5:D6:29:16:D3:DE:95:24:97:4A:A1:F6:10:D4:02` in the same Google project as
Grace’s Web OAuth client. Credential Manager and Cloud token verification both use that Web
client ID. Enable native Google for this app in the Cloud registry after registration.

Standalone sign-in and mail-lease renewal stay on the tablet. Gmail and Calendar permission
changes use Google's Android consent screen and return directly to Grace Settings. The device key
and refresh secrets stay in Android's encrypted, no-backup store. Signing out stops the device
agent, removes the credential and requests revocation. Existing browser approvals already started
by older builds can still finish through the verified Android App Link at
`https://app.graceforseniors.com/android/auth/callback`. Standalone password recovery has its own
registered approval page.

Shared profiles use Eliza OS’s Android `sign-in` module and Google account picker. Shared mail-lease
renewal uses the selected deployment’s verified `/auth/grace/callback` App Link.
Existing shared accounts must sign in again with the same account
and organization before Grace uses the new native credential store. The
upgrade preserves the previous encrypted owner record and the local vault.

Shared and standalone builds request fresh Passwords approval on the selected
Cloud’s first-party browser page. The native secure-store client checks the
account, organization and current approval before recovery. Each APK registers
one `GraceAccount` implementation. The public shared environments currently return the S256 registration without the canonical sign-in methods. Use a compatible shared deployment to qualify this migration before distributing a shared-profile APK.

`android/agent.json` names the admitted agent routes, `agent/character.json`
supplies the character, and `agent/policy.json` owns the action allowlist. The upstream agent
provides storage, the selected Cloud deployment's models and the message service. The APK check rejects
declared actions outside the allowed or refused list and admits only the
packaged keyword detector for on-device inference.

### Records, reminders and files

Three bridges of Grace's own keep what must outlive her page and her process, in her app-private
storage (`no backup`, as `res/xml/data_extraction_rules.xml` says), registered by `MainActivity`:

| Bridge | Class | Keeps |
|---|---|---|
| `GraceRecords` | `GraceRecordStorePlugin` | the named durable records: `commitments`, `preferences`, `setup`, `memory`, `calendar`, `reminders`, `reminder-plans` (the last household list) and `google-appointments` (the last Home calendar read), each one file under `files/records/` |
| `GraceReminders` | `GraceRemindersPlugin` | upstream's reminder engine (`plugin-native-reminders`, the `eliza-reminders` module) |
| `GraceFiles` | `GraceFiles` | the signed-in account’s library of photos and PDFs under `no_backup/grace-files/` |

`GraceRecords.read({ name })` gives `{ revision, value }` (revision 0 and no value before the first
write). `write({ name, revision, value })` commits only when the record is still at the revision the
caller read, under a lock on the record's file that holds across processes, and rejects with `stale`
otherwise, so a late or concurrent write never replaces a newer one; the commit is Android's
`AtomicFile`, synced to disk before the rename, so a record is whole after a crash and readable
whatever happens to the WebView. This is the storage `spec/app/payment.md`, "A durable unresolved
window exists before either submission route is enabled", asks for. The page's own storage is not
used for any of them; the workspace itself stays in memory.

`GraceReminders` posts a reminder at its time on its own `grace-reminders-due` channel with Grace's
G, while her page, or her whole process, is gone. It holds `USE_EXACT_ALARM` (calendar reminders),
so Android 13 and later ring it on time; on Android 12 it asks for `SCHEDULE_EXACT_ALARM`, and without
it the engine falls back to an inexact alarm. Its receiver re-arms every reminder after a boot, an
update, or a change of time or time zone. On a tablet Grace manages, a reminder due while she is not in
front posts nothing: `GraceDueWake` lights the display with a wake lock, has `GraceDueChime` play its soft
sound file as an alarm and opens her with the sheet by the device owner's right to open an activity; `MainActivity` also calls
`setTurnScreenOn` for that opening, in case Android refuses the wake lock's wake. The manifest declares
`TURN_SCREEN_ON`, but that does not grant it: Android gives it to system apps, or through its "Turn
screen on" special access. If Grace has not appeared after five seconds it lights and chimes once more. A
PIN, password or pattern keeps the sheet behind the lock screen. On any other tablet it starts no activity:
a due reminder posts to the silent `grace-reminders-due-chimed` channel and chimes, with a full-screen intent
where Android allows `USE_FULL_SCREEN_INTENT`, and a due appointment keeps the usual channel and its sound.
While she is not in front, `GraceReminderRefreshJob` asks the household about every fifteen minutes for the
`tabletAlarms` beside its reminders. It writes only those times to the alarm store, and the list itself to the
private `reminder-plans` record that an offline start reads; a 403 clears both. Android decides when a job runs,
so a late change can miss a sleeping tablet. An alarm that rings while she is in front, and each return to the front, sends her page `tabletDue`; the
page reads the clock again and calls `clearTabletDue` once the sheet shows or no reminder is due.
Notifications need `POST_NOTIFICATIONS`, which the engine asks for at the first reminder. The engine
keeps its reminders, with their revisions, in its own preferences file; the routes of notification
taps, which upstream asks a host to keep in its own storage, go to `files/reminders/` through the same
atomic file write.

Every file operation requires a lease from `GraceFiles.open()` for the signed-in device account. `list({ lease })` returns entries with an opaque ID, display name, kind, saved time and PDF page count, newest first, and `damaged`, how many saved files it could not read and left out. `save({ lease, name, data })` stores a bounded, validated email attachment; `preview({ lease, id, page })` renders an image; `pageText({ lease, id, page })` returns the words a PDF page carries itself, empty for a scan and before Android 15; `sendingCopy({ lease, id, page })` returns the picture drawn again as a JPEG of at most 2048 pixels and 1.4 MB, without what the camera wrote beside it; `remove({ lease, id })` takes that entry out of this account's library and holds its folder beside it as `.held-<id>`; `restore({ lease, id })` puts the held file back under the same ID and returns its entry, and `forget({ lease, id })` erases it. A `restore` asked for before its lease closed still finishes. Closing that lease, the next `remove`, the next `open` after the lease ended, and every start of the app also erase held files, with the previews made from them. `pick` and `capture` stage a file for the person to approve with `commit`. They tell what the file is from its first bytes, then from its provider's type, turn HEIC, HEIF, AVIF, GIF and BMP into an upright JPEG or PNG, and correct the ending of its name. A file may be 20 MB, the library 4 GB, and 500 MB stays free on the tablet. A refused file rejects with `too_large`, `library_full`, `storage_full`, `not_supported`, `locked_paper`, `damaged_file`, `camera_refused` or `no_camera`, and with `cancelled` when she backs out. A sign-out or account switch invalidates the lease. The records device exercise needs a signed-in test account to write its PDF.

Upstream's camera, media and filesystem modules are not used: the camera module is an in-app CameraX
recorder and the media module a 13,000-line library with Media3 video editing, both far beyond
taking one photo and keeping a few files; the filesystem module is the agent's FILE action, with no
Android library. Upstream's notifications module mirrors other apps' and mail notices, which Grace
does not do. There is no printing: the product has none.

Grace starts with the tablet as Home: Android opens her at boot and
`MainActivity` starts the agent service, so no boot receiver starts anything.

### Speech and the device

Open Settings, Grace’s voice, and choose **Set up “Hey Grace”**. Read the
disclosure, tap Continue and allow microphone access. Say “Hey Grace” while
Grace is visible, or choose **Show sleep screen** and then say it there.
When Grace shows she’s listening, say your request. The wake switch stops or
resumes detection after set-up.

The local detector listens for the phrase while Grace is in the foreground
and the display is on. It discards audio before the trigger and pauses while
the device plays audio.

At 15% charge or below, Grace pauses “Hey Grace”, speech preparation and
the idle embedded agent. This includes tablets on a charger. Tap **Ask Grace**
for help. The agent starts on demand, and Grace says she is getting ready
until it can answer. It stops two minutes after she is closed, another app
comes in front or the display turns off. Unfinished work pauses when she
leaves and waits for her to come back. Reminders and the local
command to stop sharing remain available. A reminder or appointment due while
the display is off turns it on. An incoming call does not yet do that.
At 20% charge Grace follows the saved wake preference again.

On managed tablets without a PIN, password or pattern, Grace asks Android
to turn the display off after one minute of inactivity on Home or the
sleep screen while saving power. Calls, playback, sharing, urgent prompts
and work in progress prevent that request. Other tablets use Android's
normal screen timeout. Grace leaves that timeout unchanged.

After Talk or a wake, Grace requests a short-lived speech session through the
signed-in GraceAccount bridge and streams conversation audio to Grace Cloud.

`GraceDevice` (`GraceDevicePlugin`) changes the tablet itself, with no permission:

| Call or event | Does |
|---|---|
| `getDevice()` | `{ volume: { step, min, max }, brightness: { percent }, battery: { percent, charging }, screenOn }`; `brightness.percent` is absent until Grace sets it, and `battery.percent` when Android does not report it |
| `setVolume({ step })` | sets media volume to that step of the device's own (`min` to `max`, typically 0 to 15 or 25), with no Android volume panel, and resolves with the volume read back |
| `setBrightness({ percent, night })` | sets the brightness of Grace's window (0 to 100, applied while her window shows), no system setting, and resolves with it read back; `night` (default `percent`) is the level a reminder due at night shows until the first touch |
| `volume` event | the volume read back after a hardware volume key, which `MainActivity` turns into one step when the key is released, or one step for each repeat while it is held, with no volume panel (holding both keys stops a remote session and leaves the volume as it was), and on every resume |
| `screen` event | `{ on }` when the screen sleeps or wakes |

Speech plays with the assistant usage, which AOSP maps to the media volume. Mapping the percent the
Settings show to a device step is the page's work.

### Recording the offline onboarding voice

Before the tablet is online and signed in to a Grace account, Grace can't use her cloud voice. So the
set-up lines she says until then are recorded in that same voice (Cartesia `sonic-3.6`, Julia – Gentle
Guide, 16 kHz, no speed or emotion, as the cloud's realtime speech). That covers Meet Grace, Get
comfortable, Wi‑Fi, the Grace account up to sign-in, everything after a skipped Wi‑Fi step (email and
calendar, About you, Working together, First try, Home) and the replies she can give at any time. Nothing she
takes down is read back, so there are no single-character clips.

`scripts/onboarding-voice.ts` defines the design catalogue, sentence splits and name-free fallbacks.
The shipping tablet wizard also draws its prompts from `src/setupPrompts.json`, which the recorder reads
so each recording matches the words on screen. The catalogue records the design prototype's sha256
(`copiedFrom`). Where that file
exists locally, `--prototype <path>` checks every line against it and reports if it has changed since.
The script writes `public/onboarding-voice/`:

- `clips/<sentence>.ogg`: one Ogg Opus clip per distinct sentence, as Grace speaks a sentence at a time,
  650 ms apart.
- `manifest.json`:
  - `copiedFrom` and `fallbacks`, as in the script.
  - `lines[key]`: `text`, its `sha256`, and the `clips` and `files` that say it, in order.
  - `clips[id]`: `text`, its `sha256`, the audio's `audioSha256`, `durationMs`, and `heard`, the clip transcribed back, with `match`.

A changed text no longer matches its `sha256`, so its clip is stale. The tablet sets pace and volume as
it does online, so one set of clips covers every pace. Unchanged clips are kept; `--force` records all again.

The Android build bundles these assets for first use before Wi-Fi or sign-in. In a web session the
app caches the clips while connected. Set-up uses the selected volume and pace. Tap **Read aloud**
to replay the prompt or start it when the browser requires a gesture.

To regenerate the recordings on the machine holding Grace's Cartesia key, install:

- Node 26.
- `ffmpeg` with Opus, and `ffprobe` (macOS: `brew install ffmpeg`; Debian or Ubuntu:
  `sudo apt install ffmpeg`). The script checks for both before it does anything else.

Then:

1. Open a checkout containing the current catalogue and run `cd apps/app`.
2. `read -rs CARTESIA_API_KEY && export CARTESIA_API_KEY`, then paste the key and press Return. It is
   read from that shell only: never paste it into a chat, an issue, a file or a command line, where it
   would be kept.
3. Run `node scripts/onboarding-voice.ts`.
4. Play each clip the recorder lists as having a different transcript. To re-record a single sentence, run
   `node scripts/onboarding-voice.ts --retake <clip-id>`.
5. Run `node scripts/onboarding-voice.ts --check` and commit the updated `public/onboarding-voice/` with the catalogue change.

The key is sent only to Cartesia and is never written to the manifest, a clip or the output.

Some lines name a network or carry her name or words, which can't be recorded. With no internet Grace
says the design's offline line instead, while the screen still shows them (`offlineSay` in the prototype, `fallbacks`
in the script):

| Line | Said offline |
|---|---|
| "Is it Smith family? Sunrise Community Center? Or Riverside Library?" | "Your Wi‑Fi networks are on the screen. Which one is yours?" |
| "What's the password for {network}?" and "The password for {network}" | "What's the Wi‑Fi password?" |
| "That password didn't work for {network}. …" | "That password didn't work. It's often on a sticker on your internet box. Shall we try again?" |
| "I couldn't reach {network}. …" | "I couldn't reach that network. It may be too far from the tablet. Shall we try another network?" |
| "I still can't reach {network}. …" | "I still can't reach it. Moving the tablet closer to your internet box can help." |
| "Nice to meet you, {name}." | "Nice to meet you." |
| The event she asked to add, read back: "{event}. Shall I add that?" | "Here's what I have. Is that right?" |
| "This is your Home, {name}. …" | "This is your Home. …", the version with no name |

"Your email and calendar are here. Nice to meet you, {name}." is not recorded (`notOffline`): it comes
only after signing in to Google or Apple, which needs the internet.

### Measuring spelled speech

`scripts/speech-turns.ts` finds out how the speech vendor writes letters, numbers and symbols that are
said one at a time, and how soon, before a box in Grace listens for them. It plays each recording to the
vendor at real speed and reads what comes back with `src/spelling.ts`, the same reader a box would use.
Use invented values only, and keep recordings outside the repository; the script refuses a folder inside it.

1. Set the key as in [Recording the offline onboarding voice](#recording-the-offline-onboarding-voice), steps 1 and 2.
2. `node scripts/speech-turns.ts --make ~/spelled` says every phrase of `test/fixtures/spokenEntry.json` in a
   synthetic voice, once at an even pace and once with a pause of 1, 2, 4 or 8 seconds in the middle. For a
   person's recordings, put a 16 kHz mono 16-bit `name.wav` beside a `name.json` holding `kind`, `length`,
   `start`, `box`, `synthetic: false` and `words`, each with `said`, `startMs` and `endMs`.
3. `node scripts/speech-turns.ts ~/spelled --out ~/spelled-report.json` compares six setups. `live` is what
   the relay uses today, `patient` waits longer before ending a turn, `terms` adds the names of symbols, and
   `quiet-160`, `quiet-240` and `quiet-480` ask for text after that many milliseconds of quiet. Pick with `--setup`.
   Quiet is judged against each recording's own room noise. The report counts how often text was asked for,
   and the script stops if a `quiet-` setup hears no pause in a recording whose words have one.

The report says whether most characters appear before the next word is spoken, the delay after a word
ends, wrong characters, turns that ended early, and whether letters came back joined, with hyphens or
apart. It holds recording names and numbers, never what was said. `--events <folder>` also saves the
vendor's timed events, for synthetic recordings only. The script uses the vendor's paid service and is not
part of `pnpm check`.

### Why the host is as it is

- The web UI is Capacitor's bridge WebView drawn over the website, which ElizaSurfaceManager keeps
  in a WebView below it (`below-host`). `ElizaBridgeActivity` owns the WebView lifecycle: no mixed
  content, renderer-death recovery and the stopped-page pause. The bridge WebView and every view up
  to the content frame are transparent; paper (`color.light.background` in
  `packages/design-system/tokens.json`, the window background) is painted beneath both WebViews, so
  the frame between a website resize and the next draw shows no dark window.
- The keyboard overlays the interface, which keeps its full height so the rail stays whole
  (`SystemBars` `insetsHandling: "disable"` in `capacitor.config.ts`); the web UI lifts its windows by
  the height ElizaSurfaceManager reports. Only the bars and a cutout inset the content. The bars stay
  hidden until a swipe from the edge shows them briefly; Android can restore them when focus returns.
  On API 29 the window draws under a cutout on a short edge; from API 30 under every cutout, since a
  tablet in landscape has it on a long edge.
- The transparent host is blended over the page every frame the page draws, so a website's endless
  animation redraws the window at the display's full rate: about 1.4 cores at 90 Hz on a 3.9 GB
  tablet. Where the display has a 60 Hz mode at its current resolution the window asks for it, again
  after a configuration change; elsewhere it clears its request.
- `RECORD_AUDIO` is used for Talk and for local “Hey Grace” detection after
  set-up. A website's camera and
  location are asked for after the person's Allow and Android's own prompt
  (`spec/app/websiteRequests.md`); the launcher's Wi-Fi scan needs location too. Grace opts out of
  Android's camera compatibility rotation, which turned the display to portrait when a website opened
  the camera. Grace's own Take a photo needs `CAMERA` granted too, since Android refuses its camera app
  to an app that declares the permission and lacks it. `CHANGE_NETWORK_STATE`, which `ElizaWiFi`'s library manifest asks for, is removed:
  nothing in Grace requests a network, and
  `android.hardware.wifi` is not required (without it Grace's Wi-Fi settings say Wi-Fi is unavailable).
- The `<queries>` list the apps `openExternalLink` can resolve on API 30+: mail and text compose, the
  dial pad, maps, the store and apps with an https link filter; any other app is refused as
  `EXTERNAL_APP_UNAVAILABLE`, and an `intent:` link's checked https fallback then opens in its tab. The camera app (`IMAGE_CAPTURE`) is listed for Take a photo.
- `app_icon.xml` is the logotype's G on a paper tile, 60 of 108 tall so the splash screen's circular
  crop keeps the whole letter.
