// spec/app/shell.md, "Preparing a tablet shows every change first, and stops when the tablet is someone's"; spec/app/deviceEdition.md, "Story: Know what Grace can do on this tablet"
import { execFile } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline";
import { parseArgs, promisify } from "node:util";
import { resolveAndroidSdkRoot } from "@elizaos/os/android/toolchain.ts";
import { prepareStep, type PrepareStep, type TabletFound } from "../gen/app__shell.ts";
import config from "../capacitor.config.ts";

const appId = config.appId;
if (!appId) throw new Error("capacitor.config.ts names no appId");
const activity = `${appId}/.MainActivity`;
const owner = `${appId}/.GraceDeviceOwner`;
const usage = "pnpm --filter @repo/app tablet:prepare <serial> [--manage]";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { manage: { type: "boolean", default: false } } });
const [serial, ...extra] = positionals;
if (!serial || extra.length) throw new Error(`Name one tablet by the serial adb devices lists: ${usage}`);
const sdk = resolveAndroidSdkRoot();
if (!sdk) throw new Error("No Android SDK was found: set ANDROID_HOME");

const run = promisify(execFile);
const adb = async (args: string[], seconds = 60) =>
  (await run(path.join(sdk, "platform-tools/adb"), args, { encoding: "utf8", timeout: seconds * 1000, killSignal: "SIGKILL" })).stdout;
const shell = (command: string, seconds?: number) => adb(["-s", serial, "shell", command], seconds);
const say = (text: string) => { process.stdout.write(`${text}\n`); };

async function readTablet(): Promise<TabletFound> {
  const packages = await shell(`pm list packages ${appId}`);
  const owners = await shell("dpm list-owners");
  const users = (await shell("pm list users")).match(/UserInfo\{/g)?.length;
  const accounts = Array.from((await shell("dumpsys account")).matchAll(/^\s*Accounts: (\d+)\s*$/gm), ([, count]) => Number(count));
  const admins = Array.from(owners.matchAll(/admin=([^\s,]+)(\S*)/g), ([, admin, role]) => ({ admin, role }));
  const isGrace = ({ admin, role }: { admin: string; role: string }) =>
    (admin === owner || admin === `${appId}/${appId}.GraceDeviceOwner`) && role.split(",").includes("DeviceOwner");
  if (!admins.length && !/^no owners\b/im.test(owners)) throw new Error("Android did not say whether an app manages this tablet, so nothing was changed");
  if (!users) throw new Error("Android did not say who uses this tablet, so nothing was changed");
  if (!accounts.length) throw new Error("Android did not say whether anyone is signed in on this tablet, so nothing was changed");
  return {
    graceInstalled: packages.split("\n").some((line) => line.trim() === `package:${appId}`),
    ownedByGrace: admins.some(isGrace),
    ownedByAnother: !admins.every(isGrace),
    accounts: accounts.reduce((total, count) => total + count, 0),
    users,
  };
}

function refusal(step: PrepareStep, found: TabletFound): string | undefined {
  switch (step) {
    case "AnotherOwner": return "Another app already manages this tablet.";
    case "GraceMissing": return "Grace is not installed on this tablet. Install her release first.";
    case "SignedInAccounts": return `${found.accounts} ${found.accounts === 1 ? "account is" : "accounts are"} signed in on this tablet, so it is somebody's.`;
    case "SeveralUsers": return `This tablet has ${found.users} users, so it is somebody's.`;
    case "AlreadyPrepared": case "ShowTheChanges": case "TakeOwnership": return undefined;
  }
}

const changes = [
  "Grace becomes its device owner. Only a factory reset takes that away again.",
  "Grace closes and opens again, becomes Home and stays pinned. Only Grace and the web browsers on it can open.",
  "Grace is given location, microphone, camera and notifications. Location turns on and its settings lock.",
  "The status bar turns off, and so does the lock screen unless the tablet has a PIN, pattern or password.",
  "Safe mode and installing apps from outside an app store are refused.",
  "Android's Settings no longer open on it. USB debugging stays on until you turn it off.",
];

async function answered(question: string): Promise<string> {
  process.stdout.write(question);
  for await (const line of createInterface({ input: process.stdin })) return line.trim();
  return "";
}

async function checkPrepared() {
  const home = "cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME | tail -n 1";
  const deadline = Date.now() + 60_000;
  for (;;) {
    const found = await readTablet();
    const opens = (await shell(home)).trim();
    const locked = (await shell("dumpsys activity activities")).includes("mLockTaskModeState=LOCKED");
    const wrong = [
      ...(found.ownedByGrace ? [] : ["Grace is not its device owner"]),
      ...(opens === activity ? [] : [`Home opens ${opens}`]),
      ...(locked ? [] : ["Grace is not pinned"]),
    ];
    if (!wrong.length) return;
    if (Date.now() >= deadline || !values.manage) throw new Error(`${serial} is not ready: ${wrong.join("; ")}`);
    await shell("sleep 1");
  }
}

const left = `USB debugging is still on. When everything else is done, turn it off: adb -s ${serial} shell settings put global adb_enabled 0
After that nobody can unpin Grace or install over USB, and only a factory reset, which erases the tablet, brings that back.`;

const listed = (await adb(["devices"])).split("\n").map((line) => line.trim().split("\t"));
if (!listed.some(([name, state]) => name === serial && state === "device")) throw new Error(`adb devices does not list ${serial} as a connected tablet that allows this computer`);
const model = (await shell("getprop ro.product.model")).trim();

const found = await readTablet();
const step = prepareStep(found, false);
const refused = refusal(step, found);
if (refused) throw new Error(`${refused} Nothing was changed.`);
if (step === "AlreadyPrepared") {
  await checkPrepared();
  say(`${serial} (${model}) is already prepared: Grace is its device owner, is Home and is pinned.`);
  say(left);
} else {
  say(`Preparing ${serial} (${model}) will change this:`);
  for (const change of changes) say(`- ${change}`);
  say("It erases nothing and touches no account.");
  if (!values.manage) say(`Nothing was changed. To make these changes, run ${usage.replace("<serial>", serial).replace("[--manage]", "--manage")}`);
  else if (await answered(`Type ${serial} to make these changes: `) !== serial) {
    say("\nNothing was changed.");
    process.exitCode = 1;
  } else {
    const now = await readTablet();
    const next = prepareStep(now, true);
    if (next !== "TakeOwnership") throw new Error(`${refusal(next, now) ?? "Grace already manages this tablet."} Nothing was changed.`);
    await shell(`am force-stop ${appId}`);
    await shell(`dpm set-device-owner ${owner}`);
    await shell(`am start -W -n ${activity}`, 120);
    await checkPrepared();
    say(`${serial} (${model}) is prepared: Grace is its device owner, is Home and is pinned.`);
    say(left);
  }
}
process.stdin.destroy();
