# Grace on AOSP (Cuttlefish, Pixel Tablet, Pixel 10, and Pixel 10a)

User QA runs the launcher APK on the tablet's stock Android (`apps/app/README.md`, "On the
tablet") with `GraceDeviceOwner` auto-granting location, microphone, camera, and notifications.
Grace OS stages a privileged AOSP product overlay for Cuttlefish (`cuttlefish_x86_64`,
`cuttlefish_arm64`), Pixel Tablet (`pixel_tablet` / `tangorpro`), Pixel 10 (`pixel10` /
`frankel`), and Pixel 10a (`pixel10a` / `stallion`).

`scripts/aosp.ts` stages `vendor/grace` with `@elizaos/os` launcher/provisioning/verified-boot
composition into `artifacts/aosp/grace-<target>-<sha>` (nothing is left behind when a check fails):

| Staged | Is |
|---|---|
| `Launcher.apk`, `product.mk`, `default-permissions.xml`, `privapp-permissions.xml`, `provisioning/` | Grace in `/product/priv-app/Grace`, default HOME and Autofill, first-boot runtime grants (`POST_NOTIFICATIONS`, `RECORD_AUDIO`, `CAMERA`, `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, revocable with `fixed="false"`), and privileged `INSTALL_SELF_UPDATES` allow-list |
| `launcher-access/`, `image-capability/`, `image-capabilities/`, `location-defaults/` | Power-save exemption (`allow-in-power-save`), `technology.graceful.grace.aosp_image` feature XML, production static RRO (`GraceImageProvisioningOverlay` setting `grace_aosp_image_capability=true`), and `def_location_mode=3` |
| `native-<arch>/`, `Android.bp`, `config.fs`, `native-libraries.json` | the APK's own `lib/<abi>` libraries (`libeliza_node.so` mode `0755`) installed in `/product/priv-app/Grace/lib/<arch>` via `prebuilt_priv_app_native` (`soong-app-native.patch`) |
| `browser/` | optional pinned Chromium (`org.chromium.chrome` 156.0.8072.0 for x86_64 Cuttlefish) |
| `<product>.mk`, `AndroidProducts.mk`, `<codename>/`, `brand/image-features/verified-boot/`, `system-updater/` | Target product makefiles (`tablet,nosdcard` for Cuttlefish & Pixel Tablet; `nosdcard` for Pixel 10/10a), `persist.sys.timezone=America/New_York`, Pixel verified-boot AVB templates, `ai.eliza.systemupdater`, and optional OTA channel enrollment (`system-update-enrollment/`) |
| `overlay/` | Android's first-boot settings: no lock screen, 30-minute screen timeout, automatic time zone off, and `def_location_mode=3` |

The Chromium APK is never downloaded by the script. Download [Chromium snapshot 1703955](https://storage.googleapis.com/chromium-browser-snapshots/AndroidDesktop_x64/1703955/chrome-android-desktop.zip), unzip it, and pass the APK whose SHA-256 is the pinned one; a different file, signer,
package or version is refused. It is a development snapshot, so only a `userdebug` image takes it.

Websites inside Grace are drawn by the image's WebView, not by Chromium: the stock
`com.android.webview` that `android-17.0.0_r1` builds from `external/chromium-webview`. With no
Google services it has no update channel; its version is what the first-boot check prints, and a
run on a `google_apis` emulator (Google's updated WebView) says nothing about it.

Grace is Home but not a kiosk, for the pilot: the stock launcher and Android's Settings stay, an
edge swipe shows the bars, and Android's Settings, Apps, Default apps, Home app gives Home back to
Grace or to the stock launcher if Grace cannot start.

```sh
# 1. Stage (in apps/app). --development admits a debug-signed APK; without it the release APK
#    must be signed by the certificate in android/release-signer.json.
#    --target defaults to cuttlefish_x86_64 (also: cuttlefish_arm64, pixel10a, pixel10, pixel_tablet).
pnpm android --abi x86_64
pnpm aosp --target cuttlefish_x86_64 --apk artifacts/launcher-debug.apk --development --browser <Chromium APK>

# Pixel Tablet (tangorpro) / Pixel 10 (frankel) / Pixel 10a (stallion) arm64 staging:
pnpm android --abi arm64-v8a
pnpm aosp --target pixel_tablet --apk artifacts/launcher-debug.apk --development
# Add --ota-enabled --ota-cert <releasekey.x509.pem> [--ota-manifest <url>] [--ota-hosts <h1,h2>]
# and --aosp-source <AOSP_ROOT> to enroll ai.eliza.systemupdater and rewrite verified-boot fstabs.

# APK & OS OTA manifest generation, channel verification, doctor, and local demo server:
pnpm ota build-apk-manifest --apk artifacts/launcher-release.apk --apk-url https://updates.graceforseniors.com/apk/grace.apk --version-code 1001 --version-name 0.1.1
pnpm ota build-os-manifest --target pixel_tablet --ota out/grace-ota.zip --url https://updates.graceforseniors.com/os/tangorpro/ota.zip --fingerprint <fp> --timestamp <epoch>
pnpm ota verify-channel --kind apk --manifest-url <url> --verify-artifact --check-range
pnpm ota doctor --kind apk --manifest-url <url>
pnpm ota demo-server --apk artifacts/launcher-debug.apk --version-code 2000 --version-name 0.2.0 --self-check

# 2. Copy into an Android 17 tree
#    (repo init -u https://android.googlesource.com/platform/manifest -b android-17.0.0_r1 && repo sync)
rm -rf "$AOSP/vendor/grace" && cp -R artifacts/aosp/grace-<target>-<sha> "$AOSP/vendor/grace"

# 3. Android 17 Cuttlefish ignores Android.mk, so the native libraries need build/soong's
#    prebuilt_app_native rule: check that the tree is the one aosp.lock.json pins (the cuttlefish
#    profile, manifest android-17.0.0_r1) and that build/soong is at the patch's revision, then apply it
#    (step 1 already refused a patch whose SHA-256 differs from the one upstream pins)
P=../../vendor/eliza/packages/os/aosp/patches/soong-app-native
test "$(git -C "$AOSP/.repo/manifests" rev-parse HEAD)" = "$(node -p 'require("../../vendor/eliza/packages/os/aosp/aosp.lock.json").profiles.cuttlefish.manifest.commit')"
test "$(git -C "$AOSP/build/soong" rev-parse HEAD)" = "$(node -p "require('$P/manifest.json').revision")"
git -C "$AOSP/build/soong" apply "$(pwd)/$P/soong-app-native.patch"

# 4. Lunch and build
cd "$AOSP" && source build/envsetup.sh && lunch grace_cf_x86_64_tablet-cp2a-userdebug && m

# 5. Boot a fresh first boot, when the HOME, permission and settings defaults apply, on the
#    1280×800 landscape display at 160 dpi of the prototype
launch_cvd --daemon -resume=false --display0=width=1280,height=800,dpi=160
```

## Checks after first boot

QA signs this output.

```sh
adb wait-for-device && adb shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done'
adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME
#   last line: technology.graceful.grace/.MainActivity
adb shell dumpsys package technology.graceful.grace | awk '/runtime permissions:/ { block = 1; next } !/granted=/ { block = 0 } block && /granted=true/'
#   POST_NOTIFICATIONS, RECORD_AUDIO, CAMERA, ACCESS_COARSE_LOCATION, ACCESS_FINE_LOCATION granted on first boot
adb shell ls -l /product/priv-app/Grace/lib/x86_64/libeliza_node.so
#   -rwxr-xr-x root root, the agent's Node executable
adb shell pm path technology.graceful.grace
#   package:/product/priv-app/Grace/Grace.apk
adb shell pm path org.chromium.chrome
#   package:/product/app/GraceChromium/GraceChromium.apk
adb shell dumpsys webviewupdate | grep 'Current WebView package'
#   record the package and version
adb shell 'getprop ro.build.characteristics; wm size; wm density'
#   tablet, Physical size: 1280x800, Physical density: 160
adb shell cmd lock_settings get-disabled
#   true
adb shell 'settings get system screen_off_timeout; settings get global auto_time_zone; getprop persist.sys.timezone'
#   1800000, 0, America/New_York
adb shell settings get secure location_mode
#   3 (high-accuracy location enabled on first boot via SettingsProvider overlay)
pnpm android --abi x86_64 --install 0.0.0.0:6520
#   on a --development image: the walk of README.md, "Android", on Cuttlefish instead of an emulator
#   it installs a fresh APK over the system app, which then runs from /data with its own libraries,
#   so the ls check above is what covers /product/priv-app/Grace/lib/x86_64; a signer mismatch cannot be
#   fixed by uninstalling a system app, so build the APK with the key the image was staged with
```

## Boot record

Each attempt at the build and boot above is recorded here, newest first, with the output of the
checks after first boot once one boots.

**2026-11-24, not built.** The run had only an Apple Silicon Mac (arm64, no KVM, under 10 GB of
free disk), which cannot build AOSP or run `launch_cvd`. The one x86_64 host with nested
virtualization and enough disk in reach is a stopped cloud builder kept for another project;
starting it for the hours a sync and build take is a spend that needs the owner's approval, so it
was not started. What could be checked without a tree was, against android.googlesource.com:

| Check | Result |
|---|---|
| `platform/manifest` `android-17.0.0_r1` | tag `7a9e46ba`, commit `5bc9a7ce`: the `cuttlefish` profile of `aosp.lock.json` |
| `device/google/cuttlefish` at the tag | commit `283645aa`, the profile's pin; `vsoc_x86_64_only/phone/aosp_cf.mk` exists |
| `build/soong` at the tag | commit `6722dd88`, the revision `soong-app-native` applies to |
| `build/release` at the tag | `release_configs/cp2a.textproto` exists, so `grace_cf_x86_64_tablet-cp2a-userdebug` lunches |

Next attempt: an x86_64 Linux host with KVM, about 300 GB free and 64 GB of memory runs steps 1
to 5 and the checks after first boot, then
`adb shell dmesg | grep avc` (expected: no `denied` line for Grace or its agent) and the agent
reaching `running` in Grace's own status, and records them here.
