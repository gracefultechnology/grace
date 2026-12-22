import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as Redacted from "effect/Redacted";
import { chromium } from "playwright";
import { expect, test } from "vitest";
import { startAppSimHost, startLoopbackTlsProxy } from "../src/index.ts";

const templateRoot = path.resolve(import.meta.dirname, "../../..");

type SignInTwin = {
  readonly shop: string;
  readonly provider: string;
  readonly credentials: { readonly email: string; readonly password: string };
  readonly close: () => Promise<void>;
};
type Asked = { readonly id: string; readonly requestId: string; readonly provider: string };
type SimSurface = {
  addListener(event: string, listener: (payload: Asked) => void): Promise<unknown>;
  createSurface(options: Record<string, unknown>): Promise<unknown>;
  setBounds(options: Record<string, unknown>): Promise<unknown>;
  presentSurface(options: Record<string, unknown>): Promise<unknown>;
  openIdentityProvider(options: Record<string, unknown>): Promise<unknown>;
};
type SimWindow = { __graceDesktopHost: { surface: SimSurface }; asked: Asked[] };

async function openSignInTwin(signInAddress: string): Promise<SignInTwin> {
  const file = path.join(templateRoot, "apps/app/test/fixtures/twins/sites/signin/signin.mjs");
  const mod = (await import(pathToFileURL(file).href)) as { startSignInTwin: (options: { signInAddress: string }) => Promise<SignInTwin> };
  return mod.startSignInTwin({ signInAddress });
}

// spec/app/websiteRequests.md, "Story: Sign in with Google or Facebook on a website"
test("the simulator refuses a website's Google sign-in, and finishing it in the tablet's browser leaves the website signed out", async () => {
  const scratch = mkdtempSync(path.join(tmpdir(), "grace-app-sim-signin-"));
  writeFileSync(path.join(scratch, "index.html"), "<!doctype html><title>Grace</title><body><div data-grace-websites></div></body>", "utf8");
  const host = await startAppSimHost({
    rootDir: templateRoot,
    appDistDir: scratch,
    llm: { provider: "cerebras", model: "qwen-3.8-27b", baseUrl: "https://llm.invalid/v1", apiKey: Redacted.make("test-key"), maxTokens: 1024, disableReasoning: true },
    allowedOrigins: [],
    fetchImpl: () => Promise.reject(new Error("This journey asks no model")),
  });
  const closing: (() => Promise<void>)[] = [() => host.close()];
  try {
    const twin = await openSignInTwin("https://accounts.google.com/authorize");
    closing.push(twin.close);
    const shop = await startLoopbackTlsProxy(twin.shop, { frameAncestorOrigin: host.appOrigin });
    closing.push(shop.close);
    host.registerOriginProxy("https://accounts.google.com", twin.provider);
    const browser = await chromium.launch();
    closing.push(() => browser.close());
    const context = await browser.newContext({ ignoreHTTPSErrors: true });
    const page = await context.newPage();
    await host.attachPage(page as unknown as Parameters<typeof host.attachPage>[0]);
    await page.goto(host.appUrl);
    await page.evaluate(async (url) => {
      const sim = globalThis as unknown as SimWindow;
      const { surface } = sim.__graceDesktopHost;
      sim.asked = [];
      await surface.addListener("identityProviderRequested", (event) => { sim.asked.push(event); });
      await surface.createSurface({ id: "tab-1", url });
      await surface.setBounds({ id: "tab-1", x: 0, y: 0, width: 1000, height: 600 });
      await surface.presentSurface({ id: "tab-1" });
    }, `${shop.proxyUrl}/`);
    const asked = () => page.evaluate(() => (globalThis as unknown as SimWindow).asked);
    const open = (requestId: string) => page.evaluate((id) =>
      (globalThis as unknown as SimWindow).__graceDesktopHost.surface.openIdentityProvider({ id: "tab-1", requestId: id }), requestId);
    const website = page.frameLocator('iframe[title="Website"]');
    const status = website.getByRole("status");
    await expect.poll(() => status.innerText()).toBe("You are not signed in.");
    expect(browser.contexts()).toHaveLength(1);

    const journeys = [
      { control: website.getByRole("link", { name: "Continue with Practice ID" }), outcome: "This sign-in did not start in this browser." },
      { control: website.getByRole("button", { name: "Continue in a small window", exact: true }), outcome: "The page that asked is not open in this browser." },
      { control: website.getByRole("button", { name: "Start in a small window" }), outcome: "This sign-in did not start in this browser." },
      { control: website.getByRole("button", { name: "Check and continue in a small window" }), outcome: "The page that asked is not open in this browser." },
      { control: website.getByRole("link", { name: "Members' offers" }), outcome: "This sign-in did not start in this browser." },
    ];
    await website.getByRole("status").evaluate(() => { globalThis.name = "renamed-by-the-shop"; });
    for (const [index, { control, outcome }] of journeys.entries()) {
      await control.click();
      await expect.poll(async () => (await asked()).length).toBe(index + 1);
      const request = (await asked()).at(-1);
      expect(request).toMatchObject({ id: "tab-1", provider: "google" });
      const requestId = request?.requestId ?? "";
      await expect(open("another-request")).rejects.toThrow("no longer waiting");
      expect(await open(requestId)).toEqual({ status: "dispatched" });
      const tablet = browser.contexts().find((item) => item !== context)?.pages().at(-1);
      if (!tablet) throw new Error("The tablet's own browser did not open");
      await tablet.getByText("Continue as Margaret Holloway").click();
      await expect.poll(() => tablet.getByRole("status").innerText()).toBe(outcome);
      await expect(open(requestId)).rejects.toThrow("no longer waiting");
      expect(await status.innerText()).toBe("You are not signed in.");
    }

    await page.evaluate((url) => (globalThis as unknown as SimWindow).__graceDesktopHost.surface.createSurface({ id: "tab-1", url }), `${shop.proxyUrl}/`);
    await page.evaluate(async () => {
      const { surface } = (globalThis as unknown as SimWindow).__graceDesktopHost;
      await surface.setBounds({ id: "tab-1", x: 0, y: 0, width: 1000, height: 600 });
      await surface.presentSurface({ id: "tab-1" });
    });
    await expect.poll(() => status.innerText()).toBe("You are not signed in.");
    await website.getByLabel("Email").fill(twin.credentials.email);
    await website.getByLabel("Password").fill(twin.credentials.password);
    await website.getByRole("button", { name: "Sign in with email" }).click();
    await expect.poll(() => status.innerText()).toBe("Signed in as Margaret Holloway");
    expect(await asked()).toHaveLength(journeys.length);

    const connecting = page.waitForEvent("popup");
    await page.evaluate(() => {
      const opened = globalThis.open("https://accounts.google.com/o/oauth2/v2/auth?scope=openid", "_blank");
      if (opened) opened.opener = null;
    });
    await (await connecting).getByRole("heading", { name: "Google OAuth" }).waitFor();
    expect(await asked()).toHaveLength(journeys.length);

    await page.goto("https://accounts.google.com/o/oauth2/v2/auth?scope=openid");
    await page.getByRole("heading", { name: "Google OAuth" }).waitFor();
  } finally {
    for (const close of closing.reverse()) await close();
    rmSync(scratch, { recursive: true, force: true });
  }
}, 120_000);
