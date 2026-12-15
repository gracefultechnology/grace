#!/usr/bin/env bash
set -euo pipefail

revision=5c4c9100a6de0558b942d27140386739ea192457
if [[ ! -c /dev/kvm ]]; then
  echo "::notice::The Android website tour requires a runner with hardware virtualization."
  echo 'Android website tour skipped. No /dev/kvm on this runner.' >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi
work=$(mktemp -d "$RUNNER_TEMP/grace-twins.XXXXXXXX")
server=
cleanup() {
  if [[ -n "$server" ]]; then
    kill "$server" 2>/dev/null || true
    wait "$server" || true
  fi
  chmod -R u+w "$work"
  rm -rf "$work"
}
trap cleanup EXIT
twins="$work/twins"
mkdir "$work/home" "$twins"
isolated=(env -i "PATH=$PATH" "HOME=$work/home" GIT_CONFIG_NOSYSTEM=1 GIT_TERMINAL_PROMPT=0)
"${isolated[@]}" git init -q "$work/source"
"${isolated[@]}" git -C "$work/source" fetch --no-tags --depth=1 https://github.com/SlopDotCash/vibestack-emulators.git "$revision"
test "$("${isolated[@]}" git -C "$work/source" rev-parse FETCH_HEAD)" = "$revision"
"${isolated[@]}" git -C "$work/source" archive "$revision" | tar -xC "$twins"
"${isolated[@]}" pnpm --dir "$twins" install --frozen-lockfile --ignore-scripts --package-import-method=copy
"${isolated[@]}" pnpm --dir "$twins" gen
chmod -R a-w "$twins"

"$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "emulator" "system-images;android-35;default;x86_64"
"${isolated[@]}" PORT=0 node "$twins/qa/device.mjs" > "$work/session.json" &
server=$!
for _ in {1..60}; do
  [[ ! -s "$work/session.json" ]] || break
  kill -0 "$server"
  sleep 1
done
certificate=$("${isolated[@]}" node "$twins/qa/android.mjs" --certificate "$work/session.json")
pnpm --filter @repo/app android --abi x86_64 --website-twins "$certificate"
mapfile -t apks < <(find apps/app/artifacts/website-twins -name launcher-debug.apk -newer "$work/session.json" -type f)
test "${#apks[@]}" = 1
run=()
if [[ ! -w /dev/kvm ]]; then
  test "$(stat -c '%G' /dev/kvm)" = kvm
  run=(sudo -n -u "$(id -un)" -g kvm --)
fi
"${run[@]}" "${isolated[@]}" "ANDROID_HOME=$ANDROID_HOME" "JAVA_HOME=$JAVA_HOME" \
  node "$twins/qa/android.mjs" grace "$work/session.json" "${apks[0]}"
echo "Grace opened all 17 website simulators on Android 35 at $revision." >> "$GITHUB_STEP_SUMMARY"
