// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Get connected says what went wrong with the Wi-Fi in Grace's words"
import { registerPlugin } from "@capacitor/core";
import type { WiFiNetwork, WiFiPlugin } from "@elizaos/os-bridges";
import { ManagedRuntime } from "effect";
import { act } from "react";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../src/main.css";

const home: WiFiNetwork = { ssid: "Synthetic Home", bssid: "02:11:22:33:44:66", rssi: -50, frequency: 2412, capabilities: "", secured: true, security: "wpa2" };
const tablet = { ssid: null as string | null, joins: [] as string[], heard: undefined as ((event: unknown) => void) | undefined, listening: 0 };
const wifi: WiFiPlugin = {
  checkPermissions: () => Promise.resolve({ location: "granted" }),
  requestPermissions: () => Promise.resolve({ location: "granted" }),
  getCapabilities: () => Promise.resolve({ sdk: 34, approvedJoin: true, internetPanel: true }),
  openInternetPanel: () => Promise.resolve(),
  getWifiState: () => Promise.resolve({ enabled: true, connected: tablet.ssid !== null, rssi: null }),
  getConnectedNetwork: () => Promise.resolve({ network: tablet.ssid === null ? null : home }),
  listAvailableNetworks: () => Promise.resolve({ networks: [home] }),
  connectToNetwork: () => Promise.resolve({ success: false }),
  disconnectFromNetwork: () => Promise.resolve({ success: true }),
  getConnectivity: () => Promise.resolve({ online: tablet.ssid !== null, validated: tablet.ssid !== null, captivePortal: false, ssid: tablet.ssid }),
  addNetworkWithApproval: () => Promise.reject(new Error("Grace joins networks herself")),
};
const device = {
  getDevice: () => Promise.reject(new Error("no display on a browser test")),
  setBrightness: () => Promise.resolve({}),
  setVolume: () => Promise.resolve({}),
  getWifiSignIn: () => Promise.resolve({ required: false, validated: tablet.ssid !== null, access: tablet.ssid === null ? [] : [home] }),
  joinWifi: (options: { ssid: string; password?: string }) => {
    tablet.joins.push(options.password ?? "");
    if (options.password !== "synthetic24") return Promise.resolve({ status: "wrongPassword" });
    tablet.ssid = options.ssid;
    return Promise.resolve({ status: "connected" });
  },
  turnOnWifi: () => Promise.resolve(),
  forgetWifi: () => Promise.resolve(),
  voiceStatus: () => Promise.resolve({ speaks: false, hears: true }),
  speak: () => Promise.resolve({ done: true }),
  stopSpeaking: () => Promise.resolve(),
  listen: () => { tablet.listening += 1; return Promise.resolve(); },
  stopListening: () => Promise.resolve(),
  clearSpelled: () => Promise.resolve(),
  noteTap: () => Promise.resolve(),
  addListener: (event: string, listener: (value: unknown) => void) => {
    if (event === "heard") tablet.heard = listener;
    return Promise.resolve({ remove: () => Promise.resolve() });
  },
};
registerPlugin("ElizaWiFi", { web: () => wifi });
registerPlugin("GraceDevice", { web: () => device });

it("shows the Wi-Fi password as she types or says it, hides it on Hide, and keeps the keyboard", async () => {
  const { application } = await import("../src/app.vibe");
  const { mockNetworkReach, mount } = await import("./screen.tsx");
  await page.viewport(1280, 800);
  await mockNetworkReach()(false);
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  const tap = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  await tap("Yes");
  await expect.element(page.getByText("Is this easy to read?").first(), { timeout: 30000 }).toBeVisible();
  await tap("Yes");
  await expect.element(page.getByText("Which one is your Wi‑Fi?").first(), { timeout: 60000 }).toBeVisible();
  const unsure = page.getByRole("button", { name: "I don’t know", exact: true });
  await expect.element(unsure, { timeout: 30000 }).toBeVisible();
  const network = page.getByRole("listitem").filter({ hasText: "Synthetic Home" }).element().getBoundingClientRect();
  const row = unsure.element().parentElement;
  const edges = row?.getBoundingClientRect();
  const clear = document.body.appendChild(Object.assign(document.createElement("div"), { className: "bg-transparent" }));
  expect({
    below: Math.round((edges?.top ?? 0) - network.bottom),
    sides: [Math.round((edges?.left ?? 0) - network.left), Math.round((edges?.right ?? 0) - network.right)],
    fill: row ? getComputedStyle(row).backgroundColor : "",
    outline: row ? getComputedStyle(row).borderTopWidth : "",
    bubbles: document.querySelectorAll(".fixed.inset-0.z-25 [data-label] svg path").length,
  }).toEqual({ below: 24, sides: [0, 0], fill: getComputedStyle(clear).backgroundColor, outline: "2px", bubbles: 0 });
  clear.remove();
  await act(() => userEvent.click(unsure));
  await expect.element(page.getByText("Is it one of these?").first(), { timeout: 30000 }).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Synthetic Home/u })));
  const box = page.getByRole("textbox", { name: "Wi‑Fi password" });
  await expect.element(box, { timeout: 30000 }).toBeVisible();
  const input = () => document.querySelector<HTMLInputElement>("form input");
  await act(() => userEvent.type(box, "Syn"));
  expect(input()?.type).toBe("text");
  expect(input()?.value).toBe("Syn");
  await expect.element(page.getByRole("button", { name: "Hide" })).toHaveAttribute("aria-pressed", "false");
  await tap("Hide");
  expect(input()?.type).toBe("password");
  expect(document.activeElement).toBe(input());
  await tap("Show");
  expect(input()?.type).toBe("text");
  expect(document.activeElement).toBe(input());
  await expect.poll(() => tablet.heard !== undefined && tablet.listening > 0, { timeout: 30000 }).toBe(true);
  await act(() => Promise.resolve(tablet.heard?.({ text: "t h" })));
  await expect.poll(() => input()?.value, { timeout: 5000 }).toBe("Synth");
  await act(() => userEvent.type(box, "etic24"));
  await tap("Done");
  await expect.poll(() => tablet.joins, { timeout: 30000 }).toEqual(["Synthetic24"]);
}, 120000);
