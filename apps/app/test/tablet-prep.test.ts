// spec/app/shell.md, "Preparing a tablet shows every change first, and stops when the tablet is someone's"
import { spawn } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { text } from "node:stream/consumers";
import { expect, it, onTestFinished } from "vitest";

const grace = "technology.graceful.grace";
const serial = "TB336FU0001";
const unmanaged = { installed: true, owners: "no owners", accounts: 0, users: 1, homeAfter: `${grace}/.MainActivity` };
const connectedTablet = `#!${process.execPath}
const fs = require("node:fs");
const path = require("node:path");
const at = path.join(__dirname, "tablet.json");
const tablet = JSON.parse(fs.readFileSync(at, "utf8"));
const args = process.argv.slice(2);
const command = args[0] === "devices" ? "devices" : args.slice(3).join(" ");
const managed = () => tablet.owners.includes("${grace}/.GraceDeviceOwner,DeviceOwner");
const change = (next) => { fs.writeFileSync(at, JSON.stringify({ ...tablet, ...next, changes: [...tablet.changes, command] })); return ""; };
const answers = [
  ["devices", () => "List of devices attached\\n${serial}\\tdevice\\n"],
  ["getprop ro.product.model", () => "TB336FU"],
  ["pm list packages", () => tablet.installed ? "package:${grace}" : ""],
  ["dpm list-owners", () => tablet.owners],
  ["pm list users", () => "Users:\\n" + "\\tUserInfo{0:Owner:c13} running\\n".repeat(tablet.users)],
  ["dumpsys account", () => tablet.accounts === null ? "Can't find service: account" : "User UserInfo{0:Owner:c13}:\\n  Accounts: " + tablet.accounts + "\\n    Account {name=private@example.com, type=com.google}\\n"],
  ["cmd package resolve-activity", () => tablet.opened && managed() ? tablet.homeAfter : "com.lenovo.launcher/.Launcher"],
  ["dumpsys activity activities", () => "mLockTaskModeState=" + (tablet.opened && managed() ? "LOCKED" : "NONE")],
  ["am force-stop ${grace}", () => change({ opened: false })],
  ["dpm set-device-owner ${grace}/.GraceDeviceOwner", () => change({ owners: "1 owner:\\nUser  0: admin=${grace}/.GraceDeviceOwner,DeviceOwner" })],
  ["am start -W -n ${grace}/.MainActivity", () => change({ opened: true })],
];
const answer = answers.find(([asked]) => command.startsWith(asked));
if (!answer) { process.stderr.write("unexpected: " + command); process.exit(1); }
process.stdout.write(answer[1]() + "\\n");
`;

async function prepare(found: Partial<Omit<typeof unmanaged, "accounts"> & { accounts: number | null; opened: boolean }>, args: string[], typed = "") {
  const sdk = mkdtempSync(path.join(tmpdir(), "grace-tablet-"));
  onTestFinished(() => { rmSync(sdk, { recursive: true }); });
  const tools = path.join(sdk, "platform-tools");
  mkdirSync(tools);
  const tablet = path.join(tools, "tablet.json");
  writeFileSync(tablet, JSON.stringify({ ...unmanaged, opened: false, changes: [], ...found }));
  writeFileSync(path.join(tools, "adb"), connectedTablet);
  chmodSync(path.join(tools, "adb"), 0o755);
  const command = spawn(process.execPath, [path.resolve(import.meta.dirname, "../scripts/tablet-prep.ts"), ...args], {
    env: { ...process.env, ANDROID_SDK_ROOT: sdk, ANDROID_HOME: sdk },
  });
  command.stdin.end(typed);
  const exited = new Promise<number | null>((resolve) => { command.once("close", resolve); });
  const [said, failed, code] = await Promise.all([text(command.stdout), text(command.stderr), exited]);
  const { changes } = JSON.parse(readFileSync(tablet, "utf8")) as { changes: string[] };
  return { said, failed, code, changes };
}

it.each([
  ["another app manages it", { owners: "1 owner:\nUser  0: admin=com.example.mdm/.Admin,DeviceOwner" }, "Another app already manages this tablet."],
  ["Grace is not installed", { installed: false }, "Grace is not installed on this tablet."],
  ["someone is signed in", { accounts: 2 }, "2 accounts are signed in on this tablet"],
  ["it has two users", { users: 2 }, "This tablet has 2 users"],
  ["Android does not say who is signed in", { accounts: null }, "Android did not say whether anyone is signed in"],
])("Changes nothing when %s", async (_, found, reason) => {
  const outcome = await prepare(found, [serial, "--manage"], `${serial}\n`);
  expect(outcome.failed).toContain(reason);
  expect(outcome.said + outcome.failed).not.toContain("private@example.com");
  expect(outcome.code).not.toBe(0);
  expect(outcome.changes).toEqual([]);
});

it.each([
  ["it was only asked to show them", [serial], "", 0],
  ["nobody answers", [serial, "--manage"], "", 1],
  ["the answer names another tablet", [serial, "--manage"], "yes\n", 1],
])("Lists every change and makes none when %s", async (_, args, typed, code) => {
  const outcome = await prepare({}, args, typed);
  expect(outcome.said).toContain(`Preparing ${serial} (TB336FU) will change this:`);
  expect(outcome.said).toContain("Only a factory reset takes that away again.");
  expect(outcome.said).toContain("Nothing was changed.");
  expect(outcome.code).toBe(code);
  expect(outcome.changes).toEqual([]);
});

it("Prepares the named tablet once told to, then reads back that Grace is owner, Home and pinned", async () => {
  const outcome = await prepare({}, [serial, "--manage"], `${serial}\n`);
  expect(outcome.failed).toBe("");
  expect(outcome.said).toContain(`${serial} (TB336FU) is prepared: Grace is its device owner, is Home and is pinned.`);
  expect(outcome.said).toContain(`USB debugging is still on. When everything else is done, turn it off: adb -s ${serial} shell settings put global adb_enabled 0`);
  expect(outcome.said).toContain("only a factory reset, which erases the tablet, brings that back");
  expect(outcome.code).toBe(0);
  expect(outcome.changes).toEqual([
    `am force-stop ${grace}`,
    `dpm set-device-owner ${grace}/.GraceDeviceOwner`,
    `am start -W -n ${grace}/.MainActivity`,
  ]);
});

it("Reports a managed tablet as prepared only when Home opens Grace and she is pinned", async () => {
  const owners = `1 owner:\nUser  0: admin=${grace}/.GraceDeviceOwner,DeviceOwner`;
  const ready = await prepare({ owners, opened: true, accounts: 1 }, [serial]);
  expect(ready.said).toContain("is already prepared");
  expect(ready.code).toBe(0);
  const unpinned = await prepare({ owners, opened: false }, [serial]);
  expect(unpinned.failed).toContain("Home opens com.lenovo.launcher/.Launcher; Grace is not pinned");
  expect(unpinned.code).not.toBe(0);
  expect([...ready.changes, ...unpinned.changes]).toEqual([]);
});
