// spec/app/mailboxes.md, "A signed-in tablet’s Home Email card says No email added yet until Google mail may be read, then how many are new"; spec/app/calendars.md, "A signed-in tablet’s Home calendar card says what is planned from its Google calendar"; spec/app/notices.md, "One waiting notice shows, for the first cause in Camilla's order, then what waits on her answer"; spec/app/setup.md, "Story: Back up and recover my saved passwords"; spec/app/setup.md, "Story: Keep my passwords private when the tablet account changes"; spec/app/setup.md, "Story: Reach my household through my own account"; spec/app/handoffs.md, "Story: Open an event from Home"; spec/app/handoffs.md, "Story: Close an app without losing what I was doing"
import { Effect, Latch, Layer, ManagedRuntime, Schema } from "effect";
import { TestClock } from "effect/testing";
import { act } from "react";
import { expect, it, onTestFinished, vi } from "vitest";
import { encode } from "uqr";
import { cdp, page, userEvent } from "vitest/browser";
import type { AccountStatus, TabletEnclaveRequest } from "../src/accountPlugin.ts";
import { application } from "../src/app.vibe";
import { Bills } from "../src/bills.vibe";
import { CarePlatform } from "../src/carePlatform.vibe";
import { HomeShortcuts } from "../src/shortcuts.vibe";
import { testRidesFixture } from "./careFixtures.ts";
import { AccountActions, webOrigin } from "../src/graceAccount.vibe";
import type { PasswordVault } from "../src/passwords.vibe";
import type { PasswordBackupPlugin } from "../src/surfacePlugin.ts";
import { actOnScreen, browserBillingSnapshot, mockNetworkReach, mount, startQaProbes, tabletView } from "./screen.tsx";
import { accountAnswer, alarmReceiver, type AlarmSchedule, googleTabletAccount, signedInTablet } from "./tabletAccount.ts";
import { Machine as Setup } from "../gen/app__setup.effect.vibe";
import { type Event as WorkspaceEvent, Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { Walkthrough } from "../src/walkthrough.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { deviceAgent, fakePlugin, fakeWebsiteField, visitExampleSite } from "./appBrowserHelpers.tsx";
import "../src/main.css";

actOnScreen();

const day = 86_400_000;
const button = (name: string) => page.getByRole("button", { name, exact: true });
async function mountAccount(runtime: Parameters<typeof mount>[0]) {
  await mount(runtime);
  return () => act(() => runtime.runPromise(Effect.flatMap(AccountActions, (actions) => actions.run({ kind: "refresh" }))));
}
const subscribedSnapshot = (now: number, status: string, change: Record<string, unknown> = {}) => ({
  ...browserBillingSnapshot().data, plan: { key: "plus_monthly", source: "subscription", effectiveUntil: now + 9 * day },
  subscription: { id: "sub", planKey: "plus_monthly", status, periodStart: now - 20 * day, periodEnd: now + 9 * day, cancelAtPeriodEnd: false,
    pendingPlanKey: null, dunningEndsAt: null, revision: 1, control: { action: "none", eligible: false, expectedSubscriptionRevision: 1 }, ...change },
});

// spec/app/setup.md, "A signed-in account with an inactive subscription can redeem a membership code"
it.each(["confirmed", "interrupted"] as const)('Redeem without checkout and reconnect Google (%s) (spec/app/setup.md, "Google mail and calendar access requires separate consent for the Grace account")', async (response) => {
  const original = location.href;
  history.replaceState(null, "", "#account");
  const account = { id: "membership-owner", email: "member@example.test" };
  const now = Date.now();
  const granted = { id: "grace-grant", planKey: "pro_monthly", effectiveFrom: now, effectiveUntil: null } as const;
  let signedIn = false;
  let grant: typeof granted | null = null;
  const Redemption = Schema.Struct({
    code: Schema.String, idempotencyKey: Schema.NonEmptyString, expectedAccountId: Schema.NonEmptyString,
  });
  const readRedemption = Schema.decodeUnknownSync(Redemption);
  const redemption: Array<typeof Redemption.Type> = [];
  const charges: string[] = [];
  const googlePermissions = { mail: true, calendar: true, sendMail: true, trashMail: true, writeCalendar: true };
  const authorizeUrl = "https://accounts.google.com/o/oauth2/v2/auth?state=grace-test";
  const webPermissions: unknown[] = [];
  const googleReturns: string[] = [];
  let hasWebGoogleAccess = false;
  const browser = cdp();
  const consentPage = async ({ request, requestId }: { request: { url: string }; requestId: string }) => {
    await browser.send("Fetch.fulfillRequest", { requestId, responseCode: 204 });
    googleReturns.push(request.url);
  };
  browser.on("Fetch.requestPaused", consentPage);
  await browser.send("Fetch.enable", { patterns: [{ urlPattern: authorizeUrl }] });
  onTestFinished(async () => {
    browser.off("Fetch.requestPaused", consentPage);
    await browser.send("Fetch.disable");
  });
  const network = window.fetch.bind(window);
  const service = vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href);
    switch (url.pathname) {
      case "/api/auth/session": return Response.json({ account: signedIn ? account : null });
      case "/api/auth/refresh": return new Response(null, { status: 401 });
      case "/api/auth/providers": return Response.json({ google: true, email: true, sms: false });
      case "/api/auth/email/send": return Response.json({ sent: true });
      case "/api/auth/email/verify":
        signedIn = true;
        return Response.json({ account });
      case "/api/v1/eliza/google/status": return Response.json({
        accountId: account.id, provider: "google", side: "owner", mode: "cloud_managed", configured: true,
        connected: hasWebGoogleAccess, grantedCapabilities: hasWebGoogleAccess ? ["google.gmail.triage"] : [],
        identity: hasWebGoogleAccess ? { email: account.email } : null, connectionId: hasWebGoogleAccess ? "web-google" : null,
      });
      case "/api/v1/eliza/google/connect/initiate":
        webPermissions.push(await new Response(init?.body).json());
        return Response.json({ authorizeUrl });
      case "/api/v1/billing/limits": return Response.json(browserBillingSnapshot(grant));
      case "/api/v1/subscriptions/plans": return new Response(null, { status: 503 });
      case "/api/v1/subscriptions/checkout":
        charges.push(url.pathname);
        return new Response(null, { status: 503 });
      case "/api/v1/subscription/redeem": {
        const submitted: unknown = await new Response(init?.body).json();
        redemption.push(readRedemption(submitted));
        if (redemption.length === 1) return Response.json({ error: "grant_code_invalid" }, { status: 400 });
        grant = granted;
        if (response === "interrupted") return Response.error();
        const { data } = browserBillingSnapshot(grant);
        return Response.json({ replayed: false, grant: data.grant, entitlement: { plan: data.plan } });
      }
      default: return network(input, init);
    }
  });
  onTestFinished(() => { service.mockRestore(); history.replaceState(null, "", original); });
  const first = tabletView(ManagedRuntime.make(application(undefined)));
  try {
    await first.render();
    const code = page.getByRole("textbox", { name: "Membership code" });
    await expect.element(code).not.toBeInTheDocument();
    await act(() => userEvent.click(page.getByRole("button", { name: "Use email" })));
    await act(() => userEvent.fill(page.getByRole("textbox", { name: "Email address" }), account.email));
    await act(() => userEvent.click(page.getByRole("button", { name: "Send code" })));
    await act(() => userEvent.fill(page.getByRole("textbox", { name: "Sign-in code" }), "123456"));
    await act(() => userEvent.click(page.getByRole("button", { name: "Sign in", exact: true })));
    await expect.element(page.getByText(account.email, { exact: true })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Subscribe", exact: true })).not.toBeInTheDocument();
    const redeem = page.getByRole("button", { name: "Redeem code" });
    await act(() => userEvent.fill(code, "FFFF-FFFF-FFFF-FFFF"));
    await act(() => userEvent.click(redeem));
    await expect.element(page.getByRole("alert")).toBeVisible();
    await expect.element(code).toHaveValue("FFFF-FFFF-FFFF-FFFF");
    await expect.element(redeem).toBeEnabled();
    await act(() => userEvent.fill(code, "1234-5678-90ab-cdef"));
    await act(() => userEvent.click(redeem));
    await expect.element(page.getByText("Active", { exact: true })).toBeVisible();
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Subscribe", exact: true })).not.toBeInTheDocument();
    expect(redemption.map(({ code, expectedAccountId }) => [code, expectedAccountId])).toEqual([
      ["FFFFFFFFFFFFFFFF", account.id], ["1234567890ABCDEF", account.id],
    ]);
    expect(new Set(redemption.map(({ idempotencyKey }) => idempotencyKey)).size).toBe(2);
    expect(charges).toEqual([]);
  } finally {
    await first.dispose();
  }
  await page.viewport(420, 850);
  const webRuntime = ManagedRuntime.make(application(undefined));
  const reopened = tabletView(webRuntime);
  try {
    await reopened.render();
    await expect.element(page.getByText("Active", { exact: true })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Redeem code" })).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Connect Gmail and Calendar" })).not.toBeInTheDocument();
    await act(() => userEvent.click(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Email & calendar" })));
    await act(() => userEvent.click(page.getByRole("button", { name: "Connect Gmail and Calendar" })));
    await expect.poll(() => googleReturns.length).toBe(1);
    hasWebGoogleAccess = true;
    await act(() => webRuntime.runPromise(Effect.flatMap(AccountActions, (actions) => actions.run({ kind: "refresh" }))));
    await act(() => userEvent.click(page.getByRole("button", { name: "Reconnect Google" })));
    await expect.poll(() => googleReturns.length).toBe(2);
    expect(webPermissions).toEqual([
      { ...googlePermissions, expectedEmail: "" }, { ...googlePermissions, expectedEmail: account.email },
    ]);
    expect(googleReturns).toEqual([authorizeUrl, authorizeUrl]);
    const settings = page.getByRole("navigation", { name: "Settings" });
    const textSize = settings.getByRole("button", { name: "Text size", exact: true });
    await act(() => userEvent.click(textSize));
    await expect.element(textSize).toHaveAttribute("aria-current", "page");
    await act(() => userEvent.click(settings.getByRole("button", { name: "Account", exact: true })));
    await expect.element(page.getByText("Active", { exact: true })).toBeVisible();
  } finally {
    await reopened.dispose();
  }

  await page.viewport(1280, 800);
  const device = { id: "tablet-owner", email: "tablet@example.test" };
  const leaseVersion = "active-tablet-lease";
  let deviceGrant: typeof granted | null = null;
  let connected = false;
  let consentAttempts = 0;
  let unread = false;
  const tabletCodes: string[] = [];
  const body = (value: unknown) => Promise.resolve({ status: 200, body: JSON.stringify(value) });
  const tabletRuntime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    account: {
      ...signedInTablet(device.id, leaseVersion),
      readGoogle: (request) => {
        if (unread && response === "interrupted") return Promise.reject(new Error("The connection could not be read"));
        expect(request).toMatchObject({ accountId: device.id, leaseVersion, route: "status" });
        return body({ accountId: device.id, provider: "google", side: "owner", mode: "cloud_managed", configured: true, connected,
          identity: connected ? { email: device.email } : null, connectionId: connected ? "tablet-mail" : null,
          grantedCapabilities: connected ? ["google.gmail.triage"] : [] });
      },
      connectGoogle: (request) => {
        expect(request).toEqual({ accountId: device.id, ...googlePermissions });
        consentAttempts += 1;
        if (consentAttempts === 1 || consentAttempts === 4) return Promise.resolve({ kind: "cancelled" });
        connected = true;
        unread = consentAttempts === 5;
        return Promise.resolve({ kind: "connected", signInMethodAdded: consentAttempts === 5 || consentAttempts === (response === "confirmed" ? 2 : 3) });
      },
      disconnectGoogle: ({ accountId }) => {
        expect(accountId).toBe(device.id);
        connected = false;
        return Promise.resolve();
      },
      accountRequest: (request) => {
        if (request.action === "profile") return unread ? Promise.reject(new Error("The profile could not be read")) : body({ success: true, data: device });
        expect(request.accountId).toBe(device.id);
        if (request.action === "redeem") {
          tabletCodes.push(request.code);
          deviceGrant = granted;
          if (response === "interrupted") return Promise.reject(new Error("Redemption response was interrupted"));
          const { data } = browserBillingSnapshot(deviceGrant);
          return body({ replayed: false, grant: data.grant, entitlement: { plan: data.plan } });
        }
        return body(request.action === "plans" ? { plans: [] } : browserBillingSnapshot(deviceGrant));
      },
    },
  }));
  const tablet = tabletView(tabletRuntime);
  onTestFinished(() => tablet.dispose());
  const originalTabletLocation = location.href;
  await tablet.render();
  await expect.element(page.getByText(device.email, { exact: true })).toBeVisible();
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "Membership code" }), "face-face-face-face"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Redeem code" })));
  await expect.element(page.getByText("Active", { exact: true })).toBeVisible();
  await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  await act(() => userEvent.click(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Email & calendar" })));
  const googleLink = page.getByRole("button", { name: "Connect Gmail and Calendar" });
  const reconnect = page.getByRole("button", { name: "Reconnect Google" });
  const disconnect = page.getByRole("button", { name: "Disconnect Google" });
  const signInAdded = page.getByRole("status").getByText("You can now also sign in to Grace with Google.", { exact: true });
  await act(() => userEvent.click(googleLink));
  await expect.element(googleLink).toBeEnabled();
  await expect.element(disconnect).not.toBeInTheDocument();
  await expect.element(signInAdded).not.toBeInTheDocument();
  // spec/app/setup.md, "When connecting Google on the tablet adds it as a way to sign in, she is told"
  for (const [attempt, control] of [[2, googleLink], [3, reconnect], [4, reconnect]] as const) {
    await act(() => userEvent.click(control));
    await expect.poll(() => consentAttempts).toBe(attempt);
    await expect.element(disconnect).toBeEnabled();
    if (attempt === (response === "confirmed" ? 2 : 3)) {
      await expect.element(signInAdded).toBeVisible();
      await expect.element(signInAdded).toHaveAttribute("data-quint", "googleSignInTold");
    } else await expect.element(signInAdded).not.toBeInTheDocument();
  }
  await act(() => userEvent.click(disconnect));
  await expect.element(disconnect).not.toBeInTheDocument();
  // spec/app/setup.md, "A Google connection Grace could not read back is not called a failure"
  const notChecked = page.getByRole("status").getByText("Google connected, but Grace couldn’t check it yet. Look here again in a few minutes.", { exact: true });
  await act(() => userEvent.click(googleLink));
  await expect.element(notChecked).toBeVisible();
  await expect.element(notChecked).toHaveAttribute("data-quint", "googleConnectFailedWords");
  await expect.element(signInAdded).toBeVisible();
  await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  await expect.element(page.getByText("Email and calendar can’t connect right now.")).not.toBeInTheDocument();
  unread = false;
  await act(() => tabletRuntime.runPromise(Effect.flatMap(AccountActions, (actions) => actions.run({ kind: "refresh" }))));
  await expect.element(disconnect).toBeEnabled();
  await expect.element(notChecked).not.toBeInTheDocument();
  await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  await expect.element(signInAdded).toBeVisible();
  expect({ tabletCodes, webRedemptions: redemption.length, charges, location: location.href }).toEqual({
    tabletCodes: ["FACEFACEFACEFACE"], webRedemptions: 2, charges: [], location: originalTabletLocation,
  });
});

it('Retry tablet sign-in (spec/app/setup.md, "Story: Sign in to Grace and manage my subscription")', async () => {
  const original = location.href;
  const pending = sessionStorage.getItem("grace-device-sign-in");
  const challenge = "a".repeat(43);
  const state = "b".repeat(43);
  const destination = new URL(original);
  destination.searchParams.set("device_challenge", challenge);
  destination.searchParams.set("device_state", state);
  history.replaceState(null, "", destination);
  const callback = new URL("https://app.graceforseniors.com/android/auth/callback");
  callback.searchParams.set("state", state);
  callback.searchParams.set("code", "c".repeat(64));
  const proof = callback.pathname + callback.search;
  const ambiguous = new URL(callback);
  ambiguous.searchParams.append("code", "d".repeat(64));
  const rejectedRedirects = [
    new URL(proof, "http://localhost:5173"),
    new URL(proof, "https://elsewhere.example.test"),
    ambiguous,
  ];
  const returns: string[] = [];
  const returned = Latch.makeUnsafe();
  const browser = cdp();
  const captureReturn = async ({ request, requestId }: { request: { url: string }; requestId: string }) => {
    returns.push(request.url);
    await browser.send("Fetch.fulfillRequest", { requestId, responseCode: 204 });
    returned.openUnsafe();
  };
  browser.on("Fetch.requestPaused", captureReturn);
  let accountId = "tablet-owner";
  const authorizations: unknown[] = [];
  const authorizationArrived = Latch.makeUnsafe();
  let beforeReply: ((path: string) => Promise<void>) | undefined;
  const network = window.fetch.bind(window);
  const service = vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    const path = typeof input === "string" ? new URL(input, location.href).pathname : "";
    await beforeReply?.(path);
    if (path === "/api/auth/session") return Response.json({ account: { id: accountId, email: accountId + "@example.test" } });
    if (path === "/api/v1/billing/limits") return Response.json(browserBillingSnapshot());
    if (path === "/api/v1/eliza/google/status") return Response.json({ accountId, provider: "google", side: "owner", mode: "cloud_managed", configured: false, connected: false, grantedCapabilities: [], identity: null });
    if (path !== "/api/auth/device/authorize") return network(input, init);
    authorizations.push(await new Response(init?.body).json());
    authorizationArrived.openUnsafe();
    if (authorizations.length === 1) return new Response(null, { status: 503 });
    return Response.json({ redirectUrl: (rejectedRedirects[authorizations.length - 2] ?? callback).href });
  });
  onTestFinished(async () => {
    browser.off("Fetch.requestPaused", captureReturn);
    service.mockRestore();
    history.replaceState(null, "", original);
    if (pending === null) sessionStorage.removeItem("grace-device-sign-in");
    else sessionStorage.setItem("grace-device-sign-in", pending);
    await browser.send("Fetch.disable");
  });
  await browser.send("Fetch.enable", { patterns: [{ urlPattern: "*/android/auth/callback*", resourceType: "Document" }] });
  let runtime = ManagedRuntime.make(application(undefined));
  let view = tabletView(runtime);
  onTestFinished(() => view.dispose());
  await view.render();

  const signIn = page.getByRole("button", { name: "Sign in on tablet" });
  const firstChoice = { challenge, state, expectedAccountId: accountId };
  await act(() => userEvent.click(signIn));
  await expect.element(page.getByRole("alert")).toBeVisible();
  await expect.element(signIn).toBeEnabled();
  const retries = [firstChoice];
  expect(authorizations).toEqual(retries);
  for (let retried = 0; retried < rejectedRedirects.length; retried++) {
    authorizationArrived.closeUnsafe();
    await act(() => userEvent.click(signIn));
    await Effect.runPromise(authorizationArrived.await);
    retries.push(firstChoice);
    expect(authorizations).toEqual(retries);
    await expect.element(page.getByRole("button", { name: "Cancel tablet sign-in" })).toBeVisible();
    await expect.element(signIn).toBeEnabled();
    expect(returns).toEqual([]);
  }

  accountId = "second-owner";
  await act(() => userEvent.click(signIn));
  await expect.element(page.getByText("Sign in on your tablet as second-owner@example.test?")).toBeVisible();
  await expect.element(signIn).toBeEnabled();
  expect(authorizations).toEqual(retries);
  await act(() => userEvent.click(signIn));
  await Effect.runPromise(returned.await);
  expect(returns).toEqual([callback.href]);
  expect(authorizations).toEqual([...retries, { challenge, state, expectedAccountId: accountId }]);
  await expect.element(signIn).not.toBeInTheDocument();
  const dispatched = [...returns];

  const cancel = page.getByRole("button", { name: "Cancel tablet sign-in" });
  const click = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  for (const path of ["/api/auth/session", "/api/auth/device/authorize"]) {
    await view.dispose();
    const nextState = (path.endsWith("session") ? "e" : "f").repeat(43);
    destination.searchParams.set("device_state", nextState);
    callback.searchParams.set("state", nextState);
    history.replaceState(null, "", destination);
    runtime = ManagedRuntime.make(application(undefined));
    view = tabletView(runtime);
    await view.render();
    await expect.element(signIn).toBeEnabled();
    const sent = authorizations.length;
    const arrived = Latch.makeUnsafe();
    const reply = Latch.makeUnsafe();
    beforeReply = async (requested) => {
      if (requested !== path) return;
      beforeReply = undefined;
      arrived.openUnsafe();
      await Effect.runPromise(reply.await);
    };
    try {
      await act(() => userEvent.click(signIn));
      await Effect.runPromise(arrived.await);
      await expect.element(signIn).toBeDisabled();
      await expect.element(cancel).toBeEnabled();
      if (path.endsWith("authorize")) {
        await click("Text size");
        await expect.element(cancel).not.toBeInTheDocument();
        await click("Account");
      }
      await act(() => userEvent.click(cancel));
      await expect.element(cancel).not.toBeInTheDocument();
    } finally {
      beforeReply = undefined;
      reply.openUnsafe();
    }
    await act(() => runtime.runPromise(Effect.flatMap(AccountActions, (actions) => actions.run({ kind: "refresh" }))));
    await expect.element(page.getByRole("button", { name: "Sign out", exact: true })).toBeEnabled();
    expect(authorizations.slice(sent)).toEqual(path.endsWith("session") ? [] : [{ challenge, state: nextState, expectedAccountId: accountId }]);
    expect(returns).toEqual(dispatched);
    expect(page.getByRole("alert").query()).toBeNull();
  }
});

it('Retry tablet sign-in inside Grace (spec/app/setup.md, "Google sign-in stays with the surface that started it"; spec/app/setup.md, "A supported email code can sign in on the tablet")', async () => {
  let needsCleanup = false;
  let cleanupAttempts = 0;
  let signInAttempts = 0;
  let authenticated = false;
  let pendingCode: string | undefined;
  const email = "reader@example.test";
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    account: {
      status: () => Promise.resolve(authenticated ? { kind: "signedIn", voiceDisclosureScope: "reader" } : needsCleanup ? { kind: "signedOut", legacySignInNeedsCleanup: true } : { kind: "signedOut" }),
      signInMethods: () => Promise.resolve({ emailCode: true }),
      sendSignInCode: ({ address }) => {
        pendingCode = address;
        return Promise.resolve({ kind: "sent" });
      },
      cancelSignInCode: () => {
        pendingCode = undefined;
        return Promise.resolve();
      },
      verifySignInCode: ({ address, code }) => {
        expect(address).toBe(pendingCode);
        authenticated = code === "123456";
        return Promise.resolve({ kind: authenticated ? "signedIn" : "additionalVerification" });
      },
      cleanupLegacySignIn: () => {
        cleanupAttempts += 1;
        if (cleanupAttempts === 1) return Promise.reject(new Error("Cloud is unreachable"));
        needsCleanup = false;
        return Promise.resolve();
      },
      beginSignIn: () => {
        signInAttempts += 1;
        if (signInAttempts === 1) {
          needsCleanup = true;
          return Promise.reject(new Error("The previous credential was rejected"));
        }
        return Promise.resolve();
      },
      signOut: () => Promise.reject(new Error("Legacy cleanup must use its dedicated action")),
      addListener: () => Promise.resolve({ remove: () => Promise.resolve() }),
    },
  }));
  await mount(runtime);

  const startingLocation = window.location.href;
  await act(() => userEvent.click(button("Settings")));
  await act(() => userEvent.click(button("Set up Grace")));
  const clear = button("Clear old sign-in");
  const confirm = button("Confirm clearing old sign-in");
  const signIn = button("Sign in with Google");
  await act(() => userEvent.click(signIn));
  await expect.element(clear).toBeEnabled();
  await expect.element(signIn).not.toBeInTheDocument();
  await expect.element(button("Manage Grace account")).not.toBeInTheDocument();
  await act(() => userEvent.click(clear));
  await act(() => userEvent.click(button("Cancel")));
  await expect.element(clear).toBeEnabled();
  expect(cleanupAttempts).toBe(0);

  await act(() => userEvent.click(clear));
  await act(() => userEvent.click(confirm));
  await expect.element(page.getByRole("alert")).toBeVisible();
  expect(cleanupAttempts).toBe(1);
  await act(() => userEvent.click(confirm));
  await expect.element(clear).not.toBeInTheDocument();
  await act(() => userEvent.click(signIn));
  await expect.element(signIn).toBeEnabled();
  expect({ signInAttempts, location: window.location.href }).toEqual({ signInAttempts: 2, location: startingLocation });
  expect(cleanupAttempts).toBe(2);
  for (const shouldCancel of [true, false]) {
    await act(() => userEvent.click(button("Use email")));
    await act(() => userEvent.fill(page.getByRole("textbox", { name: "Email address" }), email));
    await act(() => userEvent.click(button("Send code")));
    await expect.element(page.getByRole("textbox", { name: "Sign-in code" })).toBeEnabled();
    expect(pendingCode).toBe(email);
    if (shouldCancel) {
      await act(() => userEvent.click(button("Back")));
      await expect.element(button("Use email")).toBeEnabled();
      expect(pendingCode).toBeUndefined();
    }
  }
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "Sign-in code" }), "123456"));
  await act(() => userEvent.click(button("Sign in")));
  await expect.element(button("Sign out")).toBeEnabled();
  expect(window.location.href).toBe(startingLocation);
});

// spec/app/setup.md, "The plan shown is the one the Grace service reported, with its next date"; spec/app/setup.md, "A past-due or unpaid plan is never shown as active"
it('Read my plan and its date, and tell a refused sign-in from no network (spec/app/setup.md, "Subscription actions belong to the Grace account that is signed in")', async () => {
  const reader = { id: "plan-reader", email: "reader@example.test" };
  const now = Date.now();
  const long = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });
  const { data: nothing } = browserBillingSnapshot();
  const subscribed = (status: string, change?: Record<string, unknown>) => subscribedSnapshot(now, status, change);
  const allowance = { state: "open", granted: 10, adjustment: 0, available: 0, reserved: 0, settled: 10, expired: 0, clawedBack: 0, periodStart: now - 20 * day, resetsAt: now + 9 * day };
  const ended = subscribed("canceled", { periodEnd: now - 2 * day });
  const gift = browserBillingSnapshot({ id: "gift", planKey: "plus_monthly", effectiveFrom: now - day, effectiveUntil: now + 5 * day }).data;
  const needsPlan = "Grace needs a plan before she can talk with you.";
  const states = [
    { snapshot: subscribed("active"), words: "Active", dated: "Renews on", until: now + 9 * day },
    { snapshot: subscribed("active", { cancelAtPeriodEnd: true }), words: "Active", dated: "Ends on", until: now + 9 * day },
    { snapshot: { ...subscribed("active"), allowance }, words: "Active", dated: "Used up until", until: now + 9 * day },
    { snapshot: gift, words: "Active", dated: "Included until", until: now + 5 * day },
    { snapshot: { ...gift, subscription: subscribed("past_due").subscription }, words: "Active", dated: "Included until", until: now + 5 * day, also: "Didn’t go through" },
    { snapshot: subscribed("dunning", { dunningEndsAt: now + 3 * day }), words: "Payment didn’t go through", dated: "Works until", until: now + 3 * day },
    { snapshot: subscribed("past_due"), words: "Not paid" },
    { snapshot: { ...ended, plan: nothing.plan }, words: "Ended", dated: "Ended on", until: now - 2 * day },
    { snapshot: nothing, words: "Inactive", also: needsPlan },
    { snapshot: { ...nothing, complimentaryCompute: { priceMicros: 0, effectiveUntil: null } }, words: "Inactive", absent: needsPlan },
    { snapshot: { ...nothing, balance: { usdMicros: 5_000_000, revision: 1 }, funding: { inference: "creditsOnly", speech: "creditsOnly", maps: "creditsOnly" } }, words: "Inactive", absent: needsPlan },
    { snapshot: { ...nothing, subscription: subscribed("pending").subscription }, words: "Payment is being checked", absent: "Pay here" },
    { snapshot: subscribed("paused"), words: "Unavailable" },
  ];
  let snapshot: unknown = states[0].snapshot;
  let profile = 200;
  let online = true;
  let signedIn = true;
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    account: {
      ...signedInTablet(reader.id, "plan-lease"),
      status: () => Promise.resolve(signedIn ? { kind: "signedIn", voiceDisclosureScope: "reader" } : { kind: "signedOut" }),
      signOut: () => { signedIn = false; return Promise.resolve(); },
      accountRequest: (request) => {
        if (!online) return Promise.reject(new Error("The network is unreachable"));
        return accountAnswer(request.action, reader, snapshot, profile === 401);
      },
    },
  }));
  const refresh = await mountAccount(runtime);
  await act(() => userEvent.click(button("Settings")));
  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (workspace) => workspace.send({ type: "chooseSettingsPage", page: "AccountSettings" }, sentBy("Person")))));
  for (const state of states) {
    snapshot = state.snapshot;
    await refresh();
    await expect.element(page.getByText(state.words, { exact: true })).toBeVisible();
    if (state.dated !== undefined) {
      await expect.element(page.getByText(state.dated, { exact: true })).toBeVisible();
      await expect.element(page.getByText(long.format(state.until), { exact: true }).first()).toBeVisible();
    }
    if (state.words !== "Active") await expect.element(page.getByText("Active", { exact: true })).not.toBeInTheDocument();
    if (state.also !== undefined) await expect.element(page.getByText(state.also, { exact: true })).toBeVisible();
    if (state.absent !== undefined) await expect.element(page.getByText(state.absent, { exact: true })).not.toBeInTheDocument();
  }
  await expect.element(page.getByText("Grace couldn’t check your account.")).toBeVisible();

  online = false;
  await refresh();
  await expect.element(page.getByText("Grace couldn’t check your account.")).toBeVisible();
  await expect.element(button("Sign in again")).not.toBeInTheDocument();
  online = true;
  profile = 401;
  await refresh();
  await expect.element(page.getByText("Grace couldn’t check your account.")).not.toBeInTheDocument();
  await act(() => userEvent.click(button("Sign in again")));
  await expect.element(button("Sign in with Google")).toBeEnabled();
});

it('One account state shows at a time, with one sentence and one step (spec/app/setup.md, "Story: Know when my Grace account needs me")', async () => {
  const reach = mockNetworkReach();
  const reader = { id: "need-reader", email: "reader@example.test" };
  const now = Date.now();
  const active = subscribedSnapshot(now, "active");
  const ended = { ...subscribedSnapshot(now, "canceled", { periodEnd: now - 2 * day }), plan: browserBillingSnapshot().data.plan };
  const allowance = { state: "open", granted: 10, adjustment: 0, available: 0, reserved: 0, settled: 10, expired: 0, clawedBack: 0, periodStart: now - 20 * day, resetsAt: now + 9 * day };
  let snapshot: unknown = active;
  let profile = 200;
  let signedIn = true;
  let profileReads = 0;
  const { agent, requests, listeners } = deviceAgent();
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true, agent,
    account: {
      ...signedInTablet(reader.id, "need-lease"),
      status: () => signedIn ? signedInTablet(reader.id, "need-lease").status() : Promise.resolve({ kind: "signedOut" }),
      readGoogle: () => Promise.resolve({ status: profile === 401 ? 401 : 503, body: "{}" }),
      accountRequest: (request) => {
        if (request.action === "profile") profileReads += 1;
        if (!navigator.onLine) return Promise.reject(new Error("The network is unreachable"));
        return accountAnswer(request.action, reader, snapshot, profile === 401);
      },
    },
  }));
  const refresh = await mountAccount(runtime);
  const account = async () => (await runtime.runPromise(Effect.flatMap(Setup, (setup) => setup.get()))).graceAccount;
  await expect.poll(() => runtime.runSync(Effect.flatMap(Workspaces, (workspace) => workspace.get())).device).toMatchObject({ connectivity: "Online", reasoningAvailable: true });

  const states = [
    { snapshot: ended, words: "Your Grace plan has ended, so she can’t talk with you.", step: "See my plan" },
    { snapshot: subscribedSnapshot(now, "past_due"), words: "Your Grace plan isn’t paid, so she can’t talk with you.", step: "Fix the payment" },
    { snapshot: subscribedSnapshot(now, "dunning", { dunningEndsAt: now + 3 * day }), words: "A payment for Grace didn’t go through. She still works for now.", step: "Fix the payment" },
    { profile: 401, words: "Your Grace sign-in is no longer accepted. Sign in again to talk with Grace.", step: "Sign in again" },
  ];
  const moreStates = [
    { snapshot: browserBillingSnapshot().data, words: "Grace needs a plan before she can talk with you.", step: "See my plan" },
    { snapshot: { ...active, allowance }, words: "Grace has used up her talking and answers for now.", step: "See my plan" },
    { signedOut: true, words: "Sign in to Grace so she can talk with you.", step: "Sign in" },
  ];
  const send = (event: WorkspaceEvent) => act(() => runtime.runPromise(Effect.flatMap(Workspaces, (workspace) => workspace.send(event, sentBy("Person")))));
  for (const state of moreStates) {
    snapshot = state.snapshot;
    signedIn = state.signedOut !== true;
    await refresh();
    const notice = page.getByRole("status").filter({ hasText: state.words });
    await expect.element(notice.getByRole("button", { name: state.step, exact: true })).toBeVisible();
    for (const other of [...states, ...moreStates]) if (other !== state) expect(page.getByText(other.words).elements()).toHaveLength(0);
    await act(() => userEvent.click(button("Ask Grace")));
    await expect.element(notice.getByRole("button", { name: state.step, exact: true })).toBeVisible();
    await act(() => userEvent.click(notice.getByRole("button", { name: state.step, exact: true })));
    await expect.element(page.getByText(state.words)).toBeVisible();
    await expect.element(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: state.signedOut ? "Set up Grace" : "Account", exact: true })).toHaveAccessibleDescription("Needs you");
    await send({ type: "returnToApplication" });
  }
  signedIn = true;
  for (const state of states) {
    snapshot = state.snapshot;
    profile = state.profile ?? 200;
    await refresh();
    const notice = page.getByRole("status").filter({ hasText: state.words });
    await expect.element(notice.getByRole("button", { name: state.step, exact: true })).toBeVisible();
    for (const other of states) if (other !== state) expect(page.getByText(other.words).elements()).toHaveLength(0);
  }

  await reach(false);
  await expect.element(page.getByText("No internet right now", { exact: true })).toBeVisible();
  await expect.element(page.getByText(states[3].words)).not.toBeInTheDocument();
  snapshot = active;
  profile = 200;
  const readsWhileOffline = profileReads;
  await reach(true);
  await expect.poll(() => profileReads).toBeGreaterThan(readsWhileOffline);
  await expect.poll(account).toMatchObject({ details: { tag: "TabletAccountKnown", plan: { standing: "PlanActive" } } });
  for (const state of states) await expect.element(page.getByText(state.words)).not.toBeInTheDocument();

  snapshot = states[2].snapshot;
  await refresh();
  await expect.element(page.getByText(states[2].words)).toBeVisible();
  await act(() => userEvent.click(button("Ask Grace")));
  await expect.element(page.getByText(states[2].words)).not.toBeInTheDocument();
  snapshot = ended;
  await act(() => userEvent.type(page.getByRole("textbox", { name: "Message to Grace" }), "What is the capital of France?"));
  await act(() => userEvent.click(button("Send")));
  await expect.poll(() => requests.length).toBe(1);
  await act(() => {
    const { id } = requests[0];
    listeners.get("streamData")?.({ id, data: JSON.stringify({ type: "done", planAction: "funding", fullText: "Insufficient credits. Top up at billing.example.test." }) });
    listeners.get("streamEnd")?.({ id, status: 200 });
    return Promise.resolve();
  });
  await expect.element(page.getByText("I couldn't answer just now.", { exact: true })).toBeVisible();
  await expect.element(page.getByText(/Insufficient credits/)).not.toBeInTheDocument();
  const said = page.getByRole("status").filter({ hasText: states[0].words });
  await expect.element(said).toBeVisible();
  const messages = async () => (await runtime.runPromise(Effect.flatMap(Workspaces, (workspace) => workspace.get()))).assistant.conversation.messages.map(({ text }) => text);
  expect(await messages()).not.toContain(states[0].words);
  const step = said.getByRole("button", { name: "See my plan", exact: true });
  await expect.element(step).toHaveAttribute("data-story", 'spec/app/setup.md, "Story: Know when my Grace account needs me"');
  await expect.element(step).toHaveAttribute("data-quint", "accountNeedAction");
  await act(() => userEvent.click(step));
  await expect.element(page.getByText("Ended on", { exact: true })).toBeVisible();
  await expect.poll(() => page.getByText(states[0].words).elements().length).toBe(1);

  // spec/app/setup.md, "An account problem never blocks what works on the tablet"
  const worksWithoutTheAccount = async () => {
    for (const surface of ["Photos", "Documents", "Passwords", "Reminders"] as const) {
      await send({ type: "visit", destination: surface });
      await expect.poll(() => runtime.runSync(Effect.flatMap(Workspaces, (workspace) => workspace.get())).device.surface).toBe(surface);
      await expect.element(button(`Close ${surface}`)).toBeVisible();
    }
  };
  await worksWithoutTheAccount();
  await send({ type: "chooseSettingsPage", page: "AccountSettings" });
  profile = 401;
  await refresh();
  await expect.element(page.getByText(states[3].words)).toBeVisible();
  await worksWithoutTheAccount();

  // spec/app/setup.md, "One account state shows at a time, and no internet hides the rest"
  for (const surface of ["Email", "Calendar"] as const) {
    await send({ type: "visit", destination: surface });
    const app = page.getByRole("region", { name: surface, exact: true });
    await expect.element(app.getByText(states[3].words)).toBeVisible();
    await act(() => userEvent.click(app.getByRole("button", { name: "Sign in again", exact: true })));
    await expect.poll(() => runtime.runSync(Effect.flatMap(Workspaces, (workspace) => workspace.get())).device).toMatchObject({ surface: "DeviceSettings", settingsPage: "AccountSettings" });
  }
}, 60_000);

it('A tablet that stays on tells what changed and keeps its last report (spec/app/setup.md, "A tablet that stays on keeps reading its account")', async () => {
  const now = Date.now();
  const hour = 3_600_000;
  const reader = { id: "steady-reader", email: "reader@example.test" };
  const active = subscribedSnapshot(now, "active");
  const allowance = { state: "open", granted: 10, adjustment: 0, available: 0, reserved: 0, settled: 10, expired: 0, clawedBack: 0, periodStart: now - 20 * day, resetsAt: now + 7 * hour };
  let snapshot: unknown = active;
  let answers = true;
  let profileReads = 0;
  const clock = Layer.effectDiscard(TestClock.setTime(now)).pipe(Layer.provideMerge(TestClock.layer()));
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    account: {
      ...googleTabletAccount({ accountId: reader.id, leaseVersion: "steady-lease", email: reader.email, connectionId: "steady-google", connected: () => true }),
      accountRequest: (request) => {
        if (request.action === "profile") profileReads += 1;
        if (!answers) return Promise.reject(new Error("The service did not answer"));
        return accountAnswer(request.action, reader, snapshot);
      },
    },
  }).pipe(Layer.provideMerge(clock)));
  await mount(runtime);
  const standing = async () => (await runtime.runPromise(Effect.flatMap(Setup, (setup) => setup.get()))).graceAccount;
  const wait = (minutes: number) => act(() => runtime.runPromise(TestClock.adjust(`${minutes} minutes`)));
  const settings = page.getByRole("button", { name: "Settings", exact: true });
  await expect.poll(standing).toMatchObject({ details: { plan: { standing: "PlanActive" } } });
  await expect.element(settings).not.toHaveAccessibleDescription("Needs you");

  snapshot = subscribedSnapshot(now, "dunning", { dunningEndsAt: now + 3 * day });
  const readsAtStart = profileReads;
  await wait(170);
  expect(profileReads).toBe(readsAtStart);
  await wait(10);
  await expect.poll(standing).toMatchObject({ details: { plan: { standing: "PlanPaymentDue" } } });
  await expect.element(settings).toHaveAccessibleDescription("Needs you");

  answers = false;
  const readsBeforeFailure = profileReads;
  await wait(180);
  await expect.poll(() => profileReads).toBeGreaterThan(readsBeforeFailure);
  expect(await standing()).toMatchObject({ details: { tag: "TabletAccountKnown", plan: { standing: "PlanPaymentDue" } } });
  answers = true;
  snapshot = { ...active, allowance };
  await wait(5);
  await expect.poll(standing).toMatchObject({ details: { plan: { standing: "PlanActive", allowanceBackAt: allowance.resetsAt } } });
  await expect.element(settings).toHaveAccessibleDescription("Needs you");

  snapshot = active;
  await wait(55);
  await expect.poll(standing).toMatchObject({ details: { plan: { allowanceBackAt: 0 } } });
  await expect.element(settings).not.toHaveAccessibleDescription("Needs you");
}, 60_000);

// spec/app/setup.md, "Paying happens on Stripe's own page, which only her tap opens"
it('Pay on Stripe’s own page, or let someone else pay (spec/app/setup.md, "Story: Sign in to Grace and manage my subscription")', async () => {
  const reader = { id: "payer-reader", email: "reader@example.test" };
  const now = Date.now();
  let snapshot: unknown = browserBillingSnapshot().data;
  let checkoutUrl = "https://checkout.stripe.com.example.test/c/pay/other";
  let profileReads = 0;
  let checkoutReplies: ("lost" | "busy")[] = [];
  const checkouts: unknown[] = [];
  const opened: string[] = [];
  const reply = (value: unknown) => Promise.resolve({ status: 200, body: JSON.stringify(value) });
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    account: {
      ...signedInTablet(reader.id, "pay-lease"),
      openPaymentPage: ({ url }) => { opened.push(url); return Promise.resolve(); },
      accountRequest: (request) => {
        if (request.action === "profile") profileReads += 1;
        if (request.action === "checkout") {
          checkouts.push(request);
          const trouble = checkoutReplies.shift();
          if (trouble === "lost") return Promise.reject(new Error("The answer was lost"));
          if (trouble === "busy") return Promise.resolve({ status: 503, body: "{}" });
          return reply({ status: "open", commandId: "command", checkoutUrl, sessionId: "session", expiresAt: now + day });
        }
        return accountAnswer(request.action, reader, snapshot);
      },
    },
  }));
  await mount(runtime);
  const awaited = page.getByText("No payment has reached Grace yet. If you just paid, it can take a minute.", { exact: true });
  const comeBack = async () => {
    const before = profileReads;
    await act(() => { document.dispatchEvent(new Event("visibilitychange")); return Promise.resolve(); });
    await expect.poll(() => profileReads).toBeGreaterThan(before);
  };
  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (workspace) => workspace.send({ type: "chooseSettingsPage", page: "AccountSettings" }, sentBy("Person")))));
  await expect.element(button("Pay here")).toHaveAttribute("data-story", 'spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"');
  await expect.element(button("Pay here")).toHaveAttribute("data-quint", "mayOpenPaymentPage");
  // spec/shared/calling.md, "A helper's tap on a button only Margaret may press shows as a point and is never dispatched"
  for (const name of ["Pay here", "Someone else will pay"]) {
    await expect.element(button(name)).toHaveAttribute("data-tablet-only", "true");
  }
  await expect.element(button("Manage subscription")).not.toBeInTheDocument();
  expect(checkouts).toEqual([]);

  await act(() => userEvent.click(button("Pay here")));
  await expect.element(page.getByText("Grace couldn’t open the payment page. Try again.")).toBeVisible();
  await expect.element(awaited).not.toBeInTheDocument();
  expect(opened).toEqual([]);

  checkoutUrl = "https://checkout.stripe.com/c/pay/cs_test_reader";
  await act(() => userEvent.click(button("Pay here")));
  await expect.poll(() => opened).toEqual([checkoutUrl]);
  const idempotencyKey: unknown = expect.stringMatching(/^[\w-]{36}$/);
  expect(checkouts[1]).toEqual({ action: "checkout", accountId: reader.id, idempotencyKey });
  await comeBack();
  await expect.element(awaited).toBeVisible();
  await expect.element(page.getByText("Inactive", { exact: true })).toBeVisible();

  await act(() => userEvent.click(button("Someone else will pay")));
  const code = page.getByRole("img", { name: "Code for the payment page" });
  await expect.element(code).toBeVisible();
  const { data } = encode(checkoutUrl, { border: 4 });
  expect(code.element().querySelector("path")?.getAttribute("d")?.split("M").length).toBe(data.flat().filter(Boolean).length + 1);
  expect(opened).toHaveLength(1);
  snapshot = subscribedSnapshot(now, "active");
  await expect.element(page.getByText("Renews on", { exact: true }), { timeout: 25_000 }).toBeVisible();
  await expect.element(code).not.toBeInTheDocument();
  await expect.element(awaited).not.toBeInTheDocument();
  await expect.element(button("Pay here")).not.toBeInTheDocument();
  await expect.element(button("Manage subscription")).toBeVisible();

  snapshot = subscribedSnapshot(now, "past_due");
  await act(() => runtime.runPromise(Effect.flatMap(AccountActions, (actions) => actions.run({ kind: "refresh" }))));
  await expect.element(button("Fix the payment")).toHaveAttribute("data-tablet-only", "true");
  await act(() => userEvent.click(button("Fix the payment")));
  await expect.poll(() => opened).toEqual([checkoutUrl, `${webOrigin}/#account`]);
  expect(checkouts).toHaveLength(3);
  await expect.element(awaited).toBeVisible();

  expect(checkouts[2]).not.toEqual(checkouts[1]);
  snapshot = browserBillingSnapshot().data;
  await act(() => runtime.runPromise(Effect.flatMap(AccountActions, (actions) => actions.run({ kind: "refresh" }))));
  checkoutReplies = ["lost", "busy"];
  for (const asked of [4, 5, 6]) {
    await act(() => userEvent.click(button("Pay here")));
    await expect.poll(() => checkouts.length).toBe(asked);
  }
  await expect.poll(() => opened.length).toBe(3);
  expect(checkouts[4]).toEqual(checkouts[3]);
  expect(checkouts[5]).toEqual(checkouts[3]);
  await act(() => userEvent.click(button("Pay here")));
  await expect.poll(() => checkouts.length).toBe(7);
  expect(checkouts[6]).not.toEqual(checkouts[5]);
}, 60_000);

it('Keep the old account while upgrading mail access (spec/app/setup.md, "An enrolled tablet offers one sign-in to update mail and calendar access")', async () => {
  let phase: "hosted" | "required" | "signInPending" | "acknowledgmentPending" | undefined = "hosted";
  const accountId = "enrolled-tablet";
  let leaseVersion = "acknowledged";
  const grantId = "connected-google";
  const destination = "https://mail-link.example.test/appointment";
  let returnedGrant = grantId;
  let historyId = "510";
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  let labels = ["SPAM"];
  const mail = { externalId: "welcome", from: "Ana Ruiz <ana@example.test>", subject: "Mail kept after sign-in", receivedAt: now.toISOString(), isUnread: true };
  const appointment = { externalId: "checkup", title: "Calendar kept after sign-in", description: "Bring your notes.",
    location: "Clinic", startAt: start.toISOString(), endAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString(), isAllDay: false, editable: true, etag: "confirmed" };
  const status = () => ({
    kind: "signedIn" as const,
    voiceDisclosureScope: "existing-owner",
    ...(phase === undefined ? { mailLease: { accountId, leaseVersion } } : phase === "hosted" ? {} : { mailLeaseUpgrade: phase }),
  });
  const reads: string[] = [];
  const result = (body: unknown) => Promise.resolve({ status: 200, body: JSON.stringify(body) });
  const listeners = new Set<(value: ReturnType<typeof status>) => void>();
  const notify = (value: ReturnType<typeof status>) => { for (const listener of listeners) listener(value); };
  const browserAttempt = Latch.makeUnsafe();
  const begin = vi.fn(() => {
    phase = "signInPending";
    notify(status());
    return Effect.runPromise(browserAttempt.await);
  });
  const cancel = vi.fn(() => {
    phase = "required";
    notify(status());
    browserAttempt.openUnsafe();
    return Promise.resolve();
  });
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    account: {
      status: () => Promise.resolve(status()),
      beginSignIn: () => Promise.reject(new Error("Upgrade must use the dedicated action")),
      beginLeaseUpgrade: begin,
      cancelLeaseUpgrade: cancel,
      readGoogle: (input) => {
        expect(phase).toBeUndefined();
        expect(input).toMatchObject({ accountId, leaseVersion });
        reads.push(input.route);
        if (input.route === "status") return result({
          accountId, provider: "google", side: "owner", mode: "cloud_managed", configured: true, connected: true,
          identity: { email: "reader@example.test" }, connectionId: returnedGrant,
          grantedCapabilities: ["google.gmail.triage", "google.calendar.read", "google.gmail.send", "google.gmail.trash", "google.calendar.write"],
        });
        expect(input.query.grantId).toBe(grantId);
        if (input.route === "gmail/triage") return result({ accountId, messages: [mail], nextPageToken: null });
        if (input.route === "gmail/read") {
          expect(input.query.messageId).toBe(mail.externalId);
          return result({ accountId, message: { ...mail, labels }, historyId, attachments: [], bodyTextAvailable: true, bodyText: `The original message stayed linked. ${destination}` });
        }
        return result({ accountId, events: [appointment], nextPageToken: null });
      },
      cleanupLegacySignIn: () => Promise.reject(new Error("The current account is already verified")),
      signOut: () => Promise.reject(new Error("Upgrade must retain the current account")),
      addListener: (event, listener) => {
        if (event === "sessionChanged") listeners.add(listener);
        return Promise.resolve({ remove: () => { listeners.delete(listener); return Promise.resolve(); } });
      },
    },
  }));
  const view = tabletView(runtime);
  onTestFinished(() => {
    browserAttempt.openUnsafe();
    return view.dispose();
  });
  await view.render();

  const click = (name: string) => act(() => userEvent.click(button(name)));
  const open = (title: "Email" | "Calendar") => act(() => userEvent.click(
    page.getByRole("button", { name: new RegExp(`^${title}(?:$| )`) })));
  const startingLocation = location.href;
  await open("Email");
  await expect.element(button("Check again")).toBeEnabled();
  await click("Check again");
  expect({ reads, location: location.href }).toEqual({ reads: [], location: startingLocation });
  await act(() => {
    phase = "required";
    notify(status());
    return Promise.resolve();
  });
  await expect.element(button("Go to Account")).toBeEnabled();
  await click("Go to Account");
  await expect.element(button("Sign in again")).toBeEnabled();
  expect(reads).toEqual([]);
  expect(begin).not.toHaveBeenCalled();

  await click("Sign in again");
  await expect.element(button("Cancel")).toBeEnabled();
  expect(begin).toHaveBeenCalledTimes(1);
  await click("Cancel");
  await expect.element(button("Sign in again")).toBeEnabled();
  expect(cancel).toHaveBeenCalledTimes(1);

  browserAttempt.closeUnsafe();
  await click("Sign in again");
  await expect.element(button("Cancel")).toBeEnabled();
  await act(() => {
    phase = "acknowledgmentPending";
    notify(status());
    return Promise.resolve();
  });
  await expect.element(button("Cancel")).not.toBeInTheDocument();
  await expect.element(button("Sign in again")).not.toBeInTheDocument();
  await act(() => {
    phase = undefined;
    notify(status());
    browserAttempt.openUnsafe();
    return Promise.resolve();
  });
  await expect.element(button("Sign in again")).not.toBeInTheDocument();
  await click("Close Settings");
  await act(() => userEvent.click(page.getByRole("button", { name: /Mail kept after sign-in/ })));
  await expect.element(page.getByText(/The original message stayed linked/)).toBeVisible();
  await expect.element(button("Move to Trash")).not.toBeInTheDocument();
  await click("Home");
  await expect.element(page.getByRole("button", { name: /^Email 1 new/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Email 1 new/ }).getByText(/^\s*Ana\sRuiz\s*$/)).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Email 1 new/ })).not.toHaveTextContent("ana@example.test");
  await expect.element(page.getByRole("button", { name: /^Calendar Today/ })).toBeVisible();
  await open("Calendar");
  await act(() => userEvent.click(page.getByRole("button", { name: /Calendar kept after sign-in/ })));
  await expect.element(page.getByText("Bring your notes.")).toBeVisible();
  await expect.element(button("Change appointment")).not.toBeInTheDocument();
  await click("Home");
  await open("Email");
  await act(() => userEvent.click(page.getByRole("button", { name: /Mail kept after sign-in/ })));
  const link = page.getByRole("link", { name: destination, exact: true });
  const warning = page.getByRole("dialog", { name: "Open this link?" });
  const address = page.getByRole("textbox", { name: "Address", exact: true });
  await expect.element(link).toBeVisible();
  historyId = "511";
  await act(() => userEvent.click(link));
  await expect.element(page.getByText(/This link couldn’t open/)).toBeVisible();
  await expect.element(warning).not.toBeInTheDocument();
  await expect.element(address).not.toBeInTheDocument();

  historyId = "510";
  await act(() => userEvent.click(link));
  await expect.element(warning.getByText(destination)).toBeVisible();
  await click("Stay in email");
  await expect.element(warning).not.toBeInTheDocument();
  await expect.element(address).not.toBeInTheDocument();

  await act(() => userEvent.click(link));
  await expect.element(warning).toBeVisible();
  returnedGrant = "replaced-google";
  await click("Open in Browser");
  await expect.element(page.getByText(/This link couldn’t open/)).toBeVisible();
  await expect.element(address).not.toBeInTheDocument();

  returnedGrant = grantId;
  await act(() => userEvent.click(link));
  await expect.element(warning).toBeVisible();
  await click("Open in Browser");
  await expect.element(address).toHaveValue(destination);
  await click("Home");
  await open("Email");
  await act(() => userEvent.click(page.getByRole("button", { name: /Mail kept after sign-in/ })));
  await act(() => userEvent.click(link));
  await expect.element(warning).toBeVisible();
  await act(() => {
    labels = [];
    leaseVersion = "renewed-acknowledgment";
    notify(status());
    return Promise.resolve();
  });
  await expect.element(warning).not.toBeInTheDocument();
  await expect.element(address).not.toBeInTheDocument();
  await act(() => userEvent.click(page.getByRole("button", { name: /Mail kept after sign-in/ })));
  await act(() => userEvent.click(link));
  await expect.element(address).toHaveValue(destination);
  expect(new Set(reads)).toEqual(new Set(["status", "gmail/triage", "gmail/read", "calendar/feed"]));
});

// spec/app/bills.md, "Story: See a bill that came by email, and say if it is mine"
// spec/app/bills.md, "Story: Grace keeps one record of each of my bills"
// spec/app/bills.md, "Story: Remind me before my bill is due"
it("A bill in the signed-in mail asks if it is hers, reminds on her tap and keeps her word that she paid it", async () => {
  localStorage.clear();
  onTestFinished(() => localStorage.clear());
  const due = new Date(Date.now() + 10 * day).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const owner = { accountId: "bill-owner", leaseVersion: "bill-lease", email: "reader@example.test", connectionId: "bill-google", connected: () => true };
  const account = googleTabletAccount(owner);
  const letter = (externalId: string, fromEmail: string, subject: string) =>
    ({ externalId, from: "Utility Water", fromEmail, subject, snippet: "", receivedAt: new Date().toISOString(), isUnread: true, labels: ["INBOX"] });
  const real = letter("bill", "billing@utility.example", "Your water bill is ready");
  const forged = letter("forged", "billing@utility.example", "Your water bill is overdue");
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    account: {
      ...account,
      readGoogle: (input: { route: string; query?: Record<string, string | undefined> }) => {
        const said = (body: unknown) => Promise.resolve({ status: 200, body: JSON.stringify(body) });
        if (input.route === "gmail/triage") return said({ accountId: owner.accountId, messages: [real, forged], nextPageToken: null });
        if (input.route !== "gmail/read") return account.readGoogle(input);
        const isReal = input.query?.messageId === real.externalId;
        return said({ accountId: owner.accountId, message: isReal ? real : forged, historyId: "12", attachments: [], bodyTextAvailable: true,
          authenticationResults: `mx.google.com; dmarc=${isReal ? "pass" : "fail"} header.from=utility.example`,
          bodyText: `Account ending in 4471. Amount due: $64.20. Due date: ${due}. Pay at https://pay.elsewhere.example/now` });
      },
    },
  }));
  await mount(runtime);
  const click = (name: string) => act(() => userEvent.click(button(name)));
  const binding = async (name: string, story: string, quint: string) => {
    await expect.element(button(name)).toHaveAttribute("data-story", `spec/app/bills.md, "Story: ${story}"`);
    await expect.element(button(name)).toHaveAttribute("data-quint", quint);
  };
  const list = "Grace keeps one record of each of my bills";
  await act(() => userEvent.click(page.getByRole("button", { name: /^Email 2 new/ })));
  await act(() => userEvent.click(page.getByRole("button", { name: /Your water bill is overdue/ })));
  await expect.element(page.getByText(/This may not be a real bill. Don’t pay it from this email.*billing@utility\.example/)).toBeVisible();
  await expect.element(button("Not now")).not.toBeInTheDocument();
  await expect.element(button("Help me pay this bill")).not.toBeInTheDocument();
  await click("Home");
  await act(() => userEvent.click(page.getByRole("button", { name: /^Email/ })));
  await act(() => userEvent.click(page.getByRole("button", { name: /Your water bill is ready/ })));
  await expect.element(page.getByText("This email came from utility.example", { exact: true })).toBeVisible();
  await act(() => runtime.runPromise(Effect.flatMap(Bills, (bills) => bills.answer({ ref: "bill-page", payee: "Water", site: "utility.example", account: "", dueDay: 0, amount: { known: false, amount: 0 }, paysItself: false }, true))));
  await expect.element(page.getByText("This may be the same as another bill of yours.", { exact: true })).toBeVisible();
  await binding("Not now", list, "answerBill");
  await binding("Yes", list, "answerBill");
  // spec/shared/calling.md, "A helper's tap on a button only Margaret may press shows as a point and is never dispatched"
  await expect.element(button("Yes")).toHaveAttribute("data-tablet-only", "true");
  await click("Yes");
  await expect.element(page.getByText("To pay, ask me to open Utility Water by its name.", { exact: true })).toBeVisible();
  await expect.element(button("Help me pay this bill")).not.toBeInTheDocument();
  const water = (id: string, url: string) => act(() => runtime.runPromise(Effect.flatMap(HomeShortcuts, (shortcuts) => shortcuts.addShortcut({ id, title: "Water", url }))));
  const desk = () => runtime.runSync(Effect.flatMap(Workspaces, (m) => m.get()));
  await water("water-card", "https://my-4111111111111111.utility.example/home");
  await binding("Help me pay this bill", "See a bill that came by email, and say if it is mine", "offersHelpWithBill");
  expect(desk().assistant.presentation).toBe("Closed");
  await click("Help me pay this bill");
  const unopened = page.getByText("Grace couldn’t open the website. Try again.", { exact: true });
  await expect.element(unopened).toBeVisible();
  expect(desk().assistant.presentation).toBe("Closed");
  await act(() => runtime.runPromise(Effect.flatMap(HomeShortcuts, (shortcuts) => shortcuts.removeShortcut("water-card"))));
  await water("water", "https://my.utility.example/home");
  const leave = async (event: WorkspaceEvent) => {
    await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (m) => m.send(event, sentBy("Person")))));
    await click("Home");
    await act(() => userEvent.click(page.getByRole("button", { name: /^Email/ })));
    await act(() => userEvent.click(page.getByRole("button", { name: /Your water bill is ready/ })));
  };
  const opened = () => desk().browser.tabs.map((tab) => tab.history[tab.cursor]);
  await click("Help me pay this bill");
  await expect.poll(() => desk().device.surface).toBe("Browser");
  expect(desk().device.reasoningAvailable).toBe(false);
  expect(opened()).toContain("https://my.utility.example/home");
  await leave({ type: "changePage", browserInput: { tag: "Navigate", url: "https://elsewhere.example/" } });
  const { observationAllowed, microphoneAllowed } = desk().device;
  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (m) => m.send({ type: "setAvailability",
    availability: { connection: "Online", reasoning: true, observation: observationAllowed, microphone: microphoneAllowed } }, sentBy("Host")))));
  expect(desk().assistant.presentation).toBe("Closed");
  await click("Help me pay this bill");
  await expect.poll(() => desk().assistant.presentation).toBe("Compact");
  await expect.element(unopened).not.toBeInTheDocument();
  await expect.poll(opened, { timeout: 15_000 }).toContain("https://my.utility.example");
  await expect.poll(() => desk().assistant.goal).toBe("Pay the Utility Water bill");
  await leave({ type: "closeGrace" });
  await binding("Remind me 3 days before", "Remind me before my bill is due", "keepReminder");
  await click("Remind me 3 days before");
  await expect.element(page.getByText(/^I’ll remind you on .* at 9:00 am\.$/)).toBeVisible();
  await expect.element(button("Remind me 3 days before")).not.toBeInTheDocument();
  await binding("I paid it", list, "sayPaid");
  await click("I paid it");
  await expect.element(page.getByText("You told me you paid this one.", { exact: true })).toBeVisible();
  await expect.element(page.getByText(/^I’ll remind you on/)).not.toBeInTheDocument();
  await expect.element(button("Help me pay this bill")).not.toBeInTheDocument();
  const kept = await runtime.runPromise(Effect.flatMap(Bills, (bills) => bills.get()));
  expect(kept.bills.map(({ site, hers, saidPaid, result, reminder }) => ({ site, hers, saidPaid, result, reminder })))
    .toEqual([{ site: "utility.example", hers: true, saidPaid: false, result: "NotSubmitted", reminder: "" },
      { site: "utility.example", hers: true, saidPaid: true, result: "NotSubmitted", reminder: "" }]);
  expect(JSON.stringify({ ...localStorage })).toContain("grace:bills:v1:");
});

it("A signed-in tablet asks to add email on Home until Google mail may be read", async () => {
  let connected = false;
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    account: googleTabletAccount({
      accountId: "banner-owner", leaseVersion: "banner-lease", email: "reader@example.test",
      connectionId: "banner-google", connected: () => connected,
    }),
  }));
  await mount(runtime);
  await expect.element(page.getByRole("button", { name: /^Email No email added yet/ })).toBeVisible();
  // spec/app/shell.md, "Settings and rail popovers preserve the surface underneath"
  const send = (event: WorkspaceEvent) => act(() => runtime.runPromise(Effect.flatMap(Workspaces, (workspace) => workspace.send(event, sentBy("Person")))));
  const rows = page.getByRole("navigation", { name: "Settings" });
  await send({ type: "chooseSettingsPage", page: "AccountSettings" });
  await expect.element(rows.getByRole("button", { name: "Email & calendar", exact: true })).toHaveAccessibleDescription("Needs you");
  await expect.element(rows.getByRole("button", { name: "Account", exact: true })).not.toHaveAccessibleDescription("Needs you");
  await send({ type: "returnToApplication" });
  connected = true;
  await act(() => runtime.runPromise(Effect.flatMap(AccountActions, (actions) => actions.run({ kind: "refresh" }))));
  await expect.element(page.getByRole("button", { name: /^Email All caught up/ })).toBeVisible();
});

// spec/app/calendars.md, "A signed-in tablet’s Home calendar card says what is planned from its Google calendar"
// spec/app/setup.md, "The tablet keeps one copy of the coming Google appointments, only for the account, sign-in and permission that read it"
it("Home takes a changed Google appointment without a tap, keeps the last ones without internet, and forgets them when Google is disconnected", async () => {
  const now = new Date("2026-12-07T09:00:00").getTime();
  vi.setSystemTime(now);
  localStorage.clear();
  onTestFinished(() => { vi.useRealTimers(); localStorage.clear(); });
  const appointment = (id: string, title: string, hour: string) => ({
    externalId: id, etag: `${id}-1`, title, description: "The door code is 4417", location: "The garden",
    startAt: new Date(`2026-12-07T${hour}:00:00`).toISOString(), endAt: new Date(`2026-12-07T${hour}:45:00`).toISOString(), isAllDay: false,
  });
  const google = { online: true, connected: true, tea: "Tea with Ana", lastPageFails: false };
  let copy = { revision: 0, value: "" };
  const owner = { accountId: "home-owner", leaseVersion: "home-lease", email: "reader@example.test", connectionId: "home-google", connected: () => google.connected };
  const account = googleTabletAccount(owner);
  const open = () => ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    keptAppointments: {
      read: () => Promise.resolve({ ...copy }),
      write: ({ revision, value }) => {
        copy = { revision: revision + 1, value };
        return Promise.resolve({ revision: revision + 1 });
      },
    },
    account: {
      ...account,
      readGoogle: (input: { route: string; query?: Record<string, string | undefined> }) => {
        if (!google.online) return Promise.reject(new Error("No internet"));
        if (!google.connected && input.route !== "status") return Promise.resolve({ status: 409, body: "{}" });
        if (input.route !== "calendar/feed") return account.readGoogle(input);
        const last = input.query?.pageToken === "second";
        if (last && google.lastPageFails) return Promise.reject(new Error("Google stopped answering"));
        return Promise.resolve({ status: 200, body: JSON.stringify({
          accountId: owner.accountId, nextPageToken: last ? null : "second",
          events: last ? [appointment("choir", "Choir practice", "15")] : [appointment("tea", google.tea, "11")],
        }) });
      },
    },
  }).pipe(Layer.provideMerge(Layer.effectDiscard(TestClock.setTime(now)).pipe(Layer.provideMerge(TestClock.layer())))));
  const calendar = page.getByRole("group", { name: "Calendar", exact: true });
  const says = (name: RegExp) => expect.element(calendar.getByRole("button", { name })).toBeVisible();
  const first = open();
  const before = tabletView(first);
  try {
    await before.render();
    await says(/^Calendar Today/);
    await expect.element(calendar.getByRole("button", { name: /Tea with Ana/ })).toBeVisible();
    await expect.element(calendar.getByRole("button", { name: /Choir practice/ })).toBeVisible();
    await expect.poll(() => copy.value).toContain("Choir practice");
    expect(copy.value).not.toContain("door code");
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/Tea with Ana|Choir practice/);
    google.tea = "Tea with Ana and Bo";
    google.lastPageFails = true;
    await act(() => first.runPromise(TestClock.adjust("5 minutes")));
    await says(/^Calendar Last updated/);
    await expect.element(calendar.getByText("Tea with Ana", { exact: true })).toBeVisible();
    google.lastPageFails = false;
    await act(() => first.runPromise(TestClock.adjust("30 seconds")));
    await says(/^Calendar Today/);
    await expect.element(calendar.getByRole("button", { name: /Tea with Ana and Bo/ })).toBeVisible();
    await expect.poll(() => copy.value).toContain("Tea with Ana and Bo");
  } finally {
    await before.dispose();
  }
  google.online = false;
  const second = open();
  const after = tabletView(second);
  try {
    await after.render();
    await says(/^Calendar Last updated/);
    await expect.element(calendar.getByText("Tea with Ana and Bo", { exact: true })).toBeVisible();
    await expect.element(calendar.getByRole("button", { name: /Ask Grace to add/ })).not.toBeInTheDocument();
    google.online = true;
    await act(() => second.runPromise(TestClock.adjust("30 seconds")));
    await says(/^Calendar Today/);
    google.connected = false;
    await act(() => second.runPromise(TestClock.adjust("5 minutes")));
    await expect.element(calendar.getByText("Tea with Ana and Bo", { exact: true })).not.toBeInTheDocument();
    await expect.poll(() => copy.value).toBe("");
  } finally {
    await after.dispose();
  }
  google.online = false;
  copy = { revision: 9, value: JSON.stringify({ accountId: owner.accountId, leaseVersion: "earlier-lease", grant: owner.connectionId, readAt: now, events: [appointment("clinic", "Someone else’s clinic", "13")] }) };
  const third = tabletView(open());
  onTestFinished(third.dispose);
  await third.render();
  await expect.poll(() => copy.value).toBe("");
  await expect.element(calendar.getByText("Someone else’s clinic")).not.toBeInTheDocument();
});

function tabletVault(admitted: () => boolean, lock: () => void): PasswordVault {
  return {
    status: () => Promise.resolve({
      available: admitted(),
      locked: !admitted(),
      unlockRemainingMs: null,
      unlockSeconds: 0,
      biometric: false,
      custody: "device-unlocked",
      autofill: { supported: true, selected: "this-app" },
      ...(admitted() ? {} : { reason: "not-admitted" as const }),
    }),
    unlock: () => Promise.resolve({ unlockRemainingMs: null }),
    lock: () => { lock(); return Promise.resolve(); },
    anySaved: () => Promise.resolve(true),
    list: () => Promise.resolve([{ id: "bank-login", revision: 1, updatedAt: 1, label: "Community Bank", username: "pat@example.test", bindings: [{ kind: "web", facet: "https://example.org", display: "example.org" }] }]),
    openEditor: () => Promise.resolve({ status: "saved", id: "bank-login", revision: 1 }),
    remove: () => Promise.resolve(),
    reveal: () => Promise.resolve({ hidesAfterMs: 30_000 }),
    copy: () => Promise.resolve({ clearsAfterMs: 45_000 }),
    openAutofillSettings: () => Promise.resolve({ destination: "autofill-picker" }),
  };
}

// spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"
it("offers the saved login only on the exact origin and leaves account choice and submission to the person", async () => {
  const origin = "https://example.org";
  let url = origin + "/";
  const requested: string[] = [];
  const surface = fakePlugin(() => ({
    documentId: "bank", frameScope: "main", result: {
      snapshotId: "signin", url, complete: true, readyState: "complete", title: "Bank", text: "Sign in", blockers: [],
      elements: [{ id: "e-pw", tag: "input", type: "password", label: "Password", sensitive: "password", inViewport: true, disabled: false,
        targetSelector: "#password", href: null, consequence: "person_only" }],
    },
  }), true);
  const { websiteField, focus } = fakeWebsiteField(surface);
  const runtime = ManagedRuntime.make(application(surface.plugin, undefined, {
    native: true,
    websiteField,
    account: signedInTablet("login-owner", "login-lease"),
    vault: tabletVault(() => true, () => undefined),
    privateView: {
      protect: () => Promise.resolve(),
      matchingLogin: (request) => {
        requested.push(request.origin);
        return Promise.resolve({ matches: request.origin === origin });
      },
    },
  }));
  await mount(runtime);
  const tap = (name: string) => act(() => userEvent.click(button(name)));
  await tap("Internet");
  await visitExampleSite(surface);
  const loaded = () => surface.report("tab-1", url, 100, { pageError: null, securityBlocked: false });
  await tap("Reload");
  await expect.poll(() => surface.calls("reloadSurface").length).toBe(1);
  await loaded();
  await expect.poll(() => requested.at(-1)).toBe(origin);
  await expect.element(button("Add to Home")).toBeVisible();
  await tap("Ask Grace");
  await tap("Collapse");
  const desk = await runtime.runPromise(Workspaces);
  const guide = await runtime.runPromise(Walkthrough);
  const observe = async () => {
    const w = await runtime.runPromise(desk.get());
    if (!w.device.observationAllowed) await act(() => runtime.runPromise(desk.send({ type: "askAboutPage", pageQuestion: {
      deviceVersion: w.device.contextVersion, browserRevision: w.browser.revision,
    } }, sentBy("Person"))));
    await act(() => runtime.runPromise(guide.observe()));
  };
  await observe();
  const saved = button("Saved example.org login");
  await expect.element(saved).toHaveAttribute("data-story", 'spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"');
  await expect.element(saved).toHaveAttribute("data-quint", "browserToolbarAction");
  await expect.element(button("Add to Home")).not.toBeInTheDocument();
  const opensPasswords = async () => {
    await act(() => userEvent.click(saved));
    await expect.poll(async () => (await runtime.runPromise(desk.get())).device.surface).toBe("Passwords");
    await expect.element(page.getByText("Choose a sign-in first.", { exact: true })).toBeVisible();
    await tap("Home");
    await tap("Internet");
  };
  await opensPasswords();
  const passwordBoxInUse = async () => (await runtime.runPromise(desk.get())).browser.tabs.some((tab) => tab.privateField);
  await focus(true);
  await expect.poll(passwordBoxInUse).toBe(true);
  await opensPasswords();
  expect(await passwordBoxInUse()).toBe(true);
  await focus(false);
  await expect.poll(passwordBoxInUse).toBe(false);
  expect(surface.calls("controlPage").length).toBeGreaterThan(0);
  expect(surface.calls("controlPage").map(({ command }) => command)
    .filter((command) => !(typeof command === "object" && command !== null && "subaction" in command && command.subaction === "snapshot")))
    .toEqual([{ subaction: "guide", guidance: { kind: "hide" } }]);
  url = "https://sibling.example.org/login";
  await surface.started("tab-1", url);
  await loaded();
  await expect.poll(() => requested.at(-1)).toBe("https://sibling.example.org");
  await expect.element(saved).not.toBeInTheDocument();
  await observe();
  await expect.element(button("Passwords")).toHaveAttribute("data-quint", "browserToolbarAction");
  await expect.element(button("Add to Home")).not.toBeInTheDocument();
});

// spec/app/index.md, "Story: Manage my saved passwords privately"; spec/app/index.md, "Payment cards stay in the private Android vault"
it("Password backup recovery and account-switch custody", async () => {
  const verifyQa = await startQaProbes('spec/app/setup.md, "Story: Back up and recover my saved passwords"');
  let ownerAdmitted = true;
  let lockCount = 0;
  let backupOpened = 0;
  let backupReady = true;
  let unlinked = false;
  const linking = ["signInNeeded", "opened"] as const;
  let links = 0;
  const cards: string[] = [];
  let onOwnerChanged: (() => void) | undefined;
  const vault = tabletVault(() => ownerAdmitted, () => { lockCount += 1; });
  const backup: PasswordBackupPlugin = {
    addListener: (_event, listener) => {
      onOwnerChanged = listener;
      return Promise.resolve({ remove: () => { onOwnerChanged = undefined; return Promise.resolve(); } });
    },
    passwordBackupStatus: () => Promise.resolve({ ready: ownerAdmitted && backupReady }),
    unlinkedPasswords: () => Promise.resolve(unlinked),
    linkPasswords: () => Promise.resolve(linking[links++]),
    openBackupRecovery: () => {
      backupOpened += 1;
      return Promise.resolve({ status: "opened" });
    },
    dismissPasswordRecovery: () => Promise.resolve(),
  };
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    account: signedInTablet("custody-owner", "custody-lease"),
    privateView: {
      protect: () => Promise.resolve(),
      managePaymentCards: (request) => {
        cards.push(request?.dismiss === true ? "dismiss" : "show");
        return Promise.resolve();
      },
    },
    vault,
    backup,
  }));
  await mount(runtime);
  const openPasswords = async () => {
    await act(() => userEvent.click(page.getByRole("button", { name: "Page 7", exact: true })));
    await act(() => userEvent.click(page.getByRole("button", { name: /^Passwords\b/ })));
  };
  await openPasswords();
  await expect.element(page.getByRole("button", { name: /Community Bank/ })).toBeVisible();
  const paymentCards = page.getByRole("button", { name: "Payment cards", exact: true });
  await expect.element(paymentCards).toHaveAttribute("data-story", 'spec/app/index.md, "Story: Manage my saved passwords privately"');
  await expect.element(paymentCards).toHaveAttribute("data-quint", "mayManagePaymentCards");
  await act(() => userEvent.click(paymentCards));
  await expect.poll(() => cards.at(-1)).toBe("show");
  await expect.element(page.getByRole("button", { name: "Backup and recovery", exact: true })).toBeVisible();
  const backupStory = 'spec/app/setup.md, "Story: Back up and recover my saved passwords"';
  await expect.element(page.getByRole("button", { name: "Backup and recovery", exact: true })).toHaveAttribute("data-story", backupStory);
  const noBackup = page.getByText("Grace can’t back up these passwords right now. They are saved on this tablet.", { exact: true });
  await expect.element(noBackup).not.toBeInTheDocument();
  await act(() => userEvent.click(page.getByRole("button", { name: "Backup and recovery", exact: true })));
  await expect.poll(() => cards.at(-1)).toBe("dismiss");
  await expect.poll(() => ({ backupOpened, lockCount })).toEqual({ backupOpened: 1, lockCount: 1 });
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Passwords", exact: true })));
  await expect.element(page.getByRole("button", { name: /^Email\b/ })).toBeVisible();

  await openPasswords();
  await expect.element(page.getByRole("button", { name: /Community Bank/ })).toBeVisible();
  ownerAdmitted = false;
  await act(() => { onOwnerChanged?.(); return Promise.resolve(); });
  await expect.element(page.getByText("Grace can’t verify the account that owns the saved passwords on this tablet.")).toBeVisible();
  await expect.element(page.getByRole("button", { name: /Community Bank/ })).not.toBeInTheDocument();

  await expect.element(paymentCards).not.toBeInTheDocument();
  expect(cards.filter((action) => action === "show")).toHaveLength(1);

  // spec/app/setup.md, "Linking local passwords requires account verification and the person's approval"
  const link = page.getByRole("button", { name: "Link saved passwords", exact: true });
  const ownerChanged = () => act(() => { onOwnerChanged?.(); return Promise.resolve(); });
  await expect.element(link).not.toBeInTheDocument();
  unlinked = true;
  await ownerChanged();
  await expect.element(page.getByText(/saved on this tablet before you signed in to Grace/)).toBeVisible();
  await expect.element(link).toHaveAttribute("data-story", 'spec/app/setup.md, "Story: Keep my passwords private when the tablet account changes"');
  await expect.element(link).toHaveAttribute("data-quint", "mayBindPasswords");
  await act(() => userEvent.click(link));
  await expect.element(page.getByText("To link these passwords, sign out of Grace in Settings and sign in again.", { exact: true })).toBeVisible();
  await act(() => userEvent.click(link));
  await expect.poll(() => links).toBe(2);
  await expect.element(link).toBeVisible();
  unlinked = false;
  ownerAdmitted = true;
  backupReady = false;
  await ownerChanged();
  await expect.element(page.getByRole("button", { name: /Community Bank/ })).toBeVisible();
  await expect.element(link).not.toBeInTheDocument();
  await expect.element(noBackup).toHaveAttribute("data-story", backupStory);
  await expect.element(page.getByRole("button", { name: "Backup and recovery", exact: true })).not.toBeInTheDocument();
  await verifyQa();
});

it("Open a calendar event from Home and close Calendar", async () => {
  const verifyQa = await startQaProbes('spec/app/handoffs.md, "Story: Open an event from Home"');
  const startAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const endAt = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
  const appointment = {
    externalId: "evt-home-1", etag: "etag-home-1", editable: true, title: "Clinic checkup",
    description: "Bring prescription list.", location: "Room 204", startAt, endAt, isAllDay: false,
  };
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    account: googleTabletAccount({
      accountId: "home-event-owner", leaseVersion: "home-event-lease", email: "owner@example.test",
      connectionId: "home-google", connected: () => true, events: [appointment],
    }),
  }));
  await mount(runtime);
  await expect.element(page.getByRole("button", { name: /Clinic checkup/ })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Clinic checkup/ })));
  await expect.element(page.getByText("Bring prescription list.", { exact: true })).toBeVisible();
  await expect.element(page.getByText("Room 204", { exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Calendar", exact: true })));
  await expect.element(page.getByRole("button", { name: /^Email All caught up/ })).toBeVisible();

  await verifyQa();
});

async function renderConnectedTablet(options: Parameters<typeof application>[2]) {
  const runtime = ManagedRuntime.make(application(undefined, undefined, options));
  await mount(runtime);
  await expect.poll(async () => {
    const snap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
    return { status: snap.householdReach.status, hasSusan: snap.circle.knownIds.includes("susan") };
  }).toEqual({ status: "HouseholdConnected", hasSusan: true });
  return runtime;
}

type TabletOptions = Omit<Extract<NonNullable<Parameters<typeof application>[2]>, { native: boolean }>, "native" | "enclaveOrigin">;

const tabletAt = (now: number, options: TabletOptions) =>
  ManagedRuntime.make(application(undefined, undefined, { native: true, enclaveOrigin: "https://enclave.grace.test", ...options }).pipe(Layer.provideMerge(Layer.effectDiscard(TestClock.setTime(now)).pipe(Layer.provideMerge(TestClock.layer())))));

async function renderTabletAt(now: number, options: TabletOptions) {
  const runtime = tabletAt(now, options);
  await mount(runtime);
  return runtime;
}

// spec/app/calendar.md, "An occurrence not answered within the hour is missed, and the family hears only of one they asked to"
it("Household reminder outcomes retry after a failed write and never replace a caregiver answer", async () => {
  const householdId = "household-retry";
  const date = "2026-12-07";
  const now = new Date(date + "T09:30:00").getTime();
  const appointment = { startDate: date, timeIso: "08:00", recurrence: "Once", tellFamily: true };
  const walk = { ...appointment, id: "walk", title: "Walk to the park" };
  const book = { ...appointment, id: "book", title: "Read a book" };
  const writes: TabletEnclaveRequest[] = [];
  const reply = (body: object, status = 200) => Promise.resolve({ status, body: JSON.stringify(body) });
  let revision = 1;
  const runtime = await renderTabletAt(now, {
    account: {
      ...signedInTablet("retry-owner", "lease"),
      enclaveRequest: (req) => {
        if (req.path.endsWith("/health")) return reply({ householdId, status: "ok", zoneMode: "two-zone-hipaa", enclaveHostZone: "zone-1-aws-alb" });
        if (!req.path.endsWith("/reminders")) return reply({ householdId });
        if (req.method === "POST") {
          writes.push(req);
          if (writes.length !== 2) return reply({}, 503);
          revision = 2;
          return reply({ householdId, revision });
        }
        return reply({ householdId, revision, reminders: [
          revision < 2 ? walk : { ...walk, outcomeDate: date, outcome: "Missed" },
          revision < 3 ? book : { ...book, outcomeDate: date, outcome: "Done", markedByCaregiver: true },
        ] });
      },
    },
  });
  const care = await runtime.runPromise(Effect.service(CarePlatform));
  await expect.poll(() => writes.length).toBe(1);
  await act(() => runtime.runPromise(TestClock.adjust("16 seconds")));
  await expect.poll(() => writes.length).toBe(3);
  const first = { action: "upsert", expectedRevision: 1, reminder: { id: "walk", outcome: "Missed", outcomeDate: date } };
  expect(writes.map((req) => req.body)).toMatchObject([first, first, {
    action: "upsert", expectedRevision: 2, reminder: { id: "book", outcome: "Missed", outcomeDate: date },
  }]);
  revision = 3;
  await act(() => runtime.runPromise(TestClock.adjust("31 seconds")));
  await expect.poll(async () => (await runtime.runPromise(care.snapshot())).reminders[1]).toMatchObject({
    id: "book", outcome: "Done", markedByCaregiver: true,
  });
  expect(writes).toHaveLength(3);
});

// spec/app/calendar.md, "An answer or change made while the household can't be reached waits on the tablet and counts once"
it("Answers given offline survive a restart, reach the household once and in order, and leave a family change alone", async () => {
  const householdId = "household-offline";
  const date = "2026-12-07";
  const now = new Date(date + "T08:05:00").getTime();
  vi.setSystemTime(now);
  localStorage.clear();
  onTestFinished(() => { vi.useRealTimers(); localStorage.clear(); });
  const plan = { startDate: date, timeIso: "08:00", recurrence: "Once", tellFamily: false };
  let kept: Record<string, unknown>[] = [
    { ...plan, id: "walk", title: "Walk to the park" }, { ...plan, id: "book", title: "Read a book" },
  ];
  let revision = 1;
  let online = true;
  let loseReply = false;
  const answers: unknown[] = [];
  const reply = (body: object, status = 200) => Promise.resolve({ status, body: JSON.stringify(body) });
  const open = () => tabletAt(now, {
    account: {
      ...signedInTablet("offline-owner", "lease"),
      enclaveRequest: (req) => {
        if (!online) return Promise.reject(new Error("No internet"));
        if (req.path.endsWith("/health")) return reply({ householdId, status: "ok", zoneMode: "two-zone-hipaa", enclaveHostZone: "zone-1-aws-alb" });
        if (!req.path.endsWith("/reminders")) return reply({ householdId });
        const body = req.body;
        if (req.method === "POST" && body) {
          if (body.expectedRevision !== revision) return reply({ error: "reminders_conflict" }, 409);
          revision += 1;
          if (body.action === "upsert") {
            const sent = body.reminder as Record<string, unknown>;
            kept = kept.map((item) => item.id === sent.id ? { ...item, ...sent } : item);
          } else {
            answers.push([body.action, body.id, body.outcomeDate]);
            const outcome = body.action === "complete" ? "Done" : "Skipped";
            kept = kept.map((item) => item.id === body.id
              ? { ...item, outcomeDate: body.outcomeDate, outcome, done: outcome === "Done", history: { [date]: outcome } } : item);
          }
          if (loseReply) {
            loseReply = false;
            return Promise.reject(new Error("The reply was lost"));
          }
        }
        return reply({ householdId, revision, reminders: kept });
      },
    },
  });
  const sheet = (name: string) => page.getByRole("dialog", { name });
  const first = tabletView(open());
  try {
    await first.render();
    await expect.element(sheet("Walk to the park")).toBeVisible();
    await expect.poll(() => kept.map((item) => item.outcome)).toEqual(["Reminded", "Reminded"]);
    online = false;
    await act(() => userEvent.click(sheet("Walk to the park").getByRole("button", { name: "I did it" })));
    await expect.element(sheet("Read a book")).toBeVisible();
    await act(() => userEvent.click(sheet("Read a book").getByRole("button", { name: "Not today" })));
    await expect.element(sheet("Read a book")).not.toBeInTheDocument();
    expect(answers).toEqual([]);
  } finally {
    await first.dispose();
  }
  kept = kept.map((item) => item.id === "book" ? { ...item, title: "Read the new book" } : item);
  revision += 1;
  online = true;
  loseReply = true;
  const restarted = open();
  await mount(restarted);
  await expect.poll(() => answers).toEqual([["complete", "walk", date]]);
  await act(() => restarted.runPromise(TestClock.adjust("16 seconds")));
  await expect.poll(() => answers).toEqual([["complete", "walk", date], ["skip", "book", date]]);
  await act(() => restarted.runPromise(TestClock.adjust("31 seconds")));
  expect(answers).toHaveLength(2);
  expect(kept).toMatchObject([
    { id: "walk", outcome: "Done", history: { [date]: "Done" } },
    { id: "book", title: "Read the new book", outcome: "Skipped", history: { [date]: "Skipped" } },
  ]);
  const shown = (await restarted.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).reminders;
  expect(shown.map(({ title, outcome, doneAtLabel }) => [title, outcome, doneAtLabel])).toEqual([["Walk to the park", "Done", "8:05 am"], ["Read the new book", "Skipped", ""]]);
  expect(Object.keys(localStorage).some((key) => key.includes("waiting-reminders"))).toBe(false);
});

function awayFromHousehold(owner: string, reminders: readonly Record<string, unknown>[]) {
  const householdId = `household-${owner}`;
  localStorage.clear();
  onTestFinished(() => { vi.useRealTimers(); localStorage.clear(); });
  const listeners = new Set<(status: AccountStatus) => void>();
  const status = (accountId: string): AccountStatus => ({ kind: "signedIn", voiceDisclosureScope: "verified-owner", mailLease: { accountId, leaseVersion: "lease" } });
  let account = status(owner);
  const home = { online: true, denied: false, conflicts: false, readable: true, reads: 0, refusals: 0, revision: 1, reminders: [...reminders], sent: [] as Record<string, unknown>[], record: { revision: 0, value: "" }, plans: { revision: 0, value: "" },
    kept: [] as string[], alarms: [] as AlarmSchedule[], cleared: 0, held: undefined as Promise<void> | undefined, holding: false, answered: undefined as (() => void) | undefined };
  const reply = (body: object, code = 200) => Promise.resolve({ status: code, body: JSON.stringify(body) });
  const accept = (body: Record<string, unknown>) => {
    home.sent.push(body);
    home.revision += 1;
    if (body.action === "upsert") {
      const plan = body.reminder as Record<string, unknown>;
      home.reminders = home.reminders.some((item) => item.id === plan.id)
        ? home.reminders.map((item) => item.id === plan.id ? { ...item, ...plan } : item) : [...home.reminders, plan];
    } else if (body.action === "remove") home.reminders = home.reminders.filter((item) => item.id !== body.id);
    else home.reminders = home.reminders.map((item) => {
      if (item.id !== body.id) return item;
      if (body.action === "snooze") return { ...item, outcomeDate: body.outcomeDate, outcome: undefined, snoozes: 1, snoozedUntilIso: body.snoozedUntilIso };
      const outcome = body.action === "complete" ? "Done" : "Skipped";
      const history = { ...(item.history as object | undefined), [String(body.outcomeDate)]: outcome };
      return body.answeredAt ? { ...item, history } : { ...item, history, outcomeDate: body.outcomeDate, outcome };
    });
  };
  const open = (now: number) => {
    vi.setSystemTime(now);
    return tabletAt(now, {
      reminders: {
        ...alarmReceiver(home.alarms),
        clearTabletDue: () => { home.cleared += 1; return Promise.resolve(); },
      },
      waitingReminders: {
        read: async () => {
          if (!home.readable) throw new Error("The tablet is busy");
          if (home.held) {
            home.holding = true;
            await home.held;
          }
          return { ...home.record };
        },
        write: ({ revision, value }) => {
          home.record = { revision: revision + 1, value };
          return Promise.resolve({ revision: revision + 1 });
        },
      },
      keptReminders: {
        read: () => home.readable ? Promise.resolve({ ...home.plans }) : Promise.reject(new Error("The tablet is busy")),
        write: ({ revision, value }) => {
          home.plans = { revision: revision + 1, value };
          home.kept.push(value);
          return Promise.resolve({ revision: revision + 1 });
        },
      },
      account: {
        ...signedInTablet(owner, "lease"),
        status: () => Promise.resolve(account),
        addListener: (_event, listener) => {
          listeners.add(listener);
          return Promise.resolve({ remove: () => { listeners.delete(listener); return Promise.resolve(); } });
        },
        enclaveRequest: (req) => {
          if (!home.online) return Promise.reject(new Error("No internet"));
          if (home.denied) return reply({}, 403);
          if (req.path.endsWith("/health")) return reply({ householdId, status: "ok", zoneMode: "two-zone-hipaa", enclaveHostZone: "zone-1-aws-alb" });
          if (!req.path.endsWith("/reminders")) return reply({ householdId });
          if (req.method === "GET") {
            home.reads += 1;
            home.answered?.();
          }
          if (req.method === "POST" && req.body) {
            if (home.conflicts || req.body.expectedRevision !== home.revision) {
              home.refusals += 1;
              return reply({ error: "reminders_conflict" }, 409);
            }
            accept(req.body);
          }
          return reply({ householdId, revision: home.revision, reminders: home.reminders });
        },
      },
    });
  };
  const goOffline = async () => {
    await expect.poll(() => home.reminders.find((item) => item.id === "walk")?.outcome).toBe("Reminded");
    home.online = false;
    home.sent.length = 0;
  };
  const tell = (next: AccountStatus) => act(() => {
    account = next;
    for (const listener of listeners) listener(next);
    return Promise.resolve();
  });
  return { home, open, goOffline, tell, status };
}

const morningWalk = { id: "walk", title: "Walk to the park", startDate: "2026-12-07", timeIso: "08:00", recurrence: "Daily", tellFamily: false };
const fiveMinutesLate = (date: string) => new Date(date + "T08:05:00").getTime();
const dueWalk = page.getByRole("dialog", { name: "Walk to the park" });

async function answerAway(view: ReturnType<typeof tabletView>, goOffline: () => Promise<void>, name: string) {
  await view.render();
  await expect.element(dueWalk).toBeVisible();
  await goOffline();
  await act(() => userEvent.click(dueWalk.getByRole("button", { name })));
  await expect.element(dueWalk).not.toBeInTheDocument();
}

// spec/app/calendar.md, "An answer or change made while the household can't be reached waits on the tablet and counts once"
it("An offline Later, a new reminder and a deleted one arrive in order, and a title the family changed stays theirs", async () => {
  const plants = { ...morningWalk, id: "plants", title: "Water the plants", timeIso: "20:00" };
  const { home, open, goOffline } = awayFromHousehold("later-owner", [morningWalk, plants, { ...plants, id: "old", title: "Call the plumber" }]);
  const now = fiveMinutesLate("2026-12-07");
  const first = open(now);
  const before = tabletView(first);
  try {
    await answerAway(before, goOffline, "Later");
    const care = await first.runPromise(Effect.service(CarePlatform));
    const evening = { timeLabel: "8:00 pm", recurrence: "Daily", tellFamily: false } as const;
    await act(() => first.runPromise(care.editTabletReminder("plants", { ...evening, title: "Water my plants" })));
    await act(() => first.runPromise(care.deleteTabletReminder("old")));
    await act(() => first.runPromise(care.addTabletReminder({ ...evening, title: "Call Susan" })));
    expect(home.sent).toEqual([]);
  } finally {
    await before.dispose();
  }
  home.reminders = home.reminders.map((item) => item.id === "plants" ? { ...item, title: "Water the roses" } : item);
  home.revision += 1;
  home.online = true;
  const after = tabletView(open(now));
  onTestFinished(after.dispose);
  await after.render();
  await expect.poll(() => home.sent.length).toBe(3);
  expect(home.sent).toMatchObject([
    { action: "snooze", id: "walk", outcomeDate: "2026-12-07", snoozedUntilIso: new Date(now + 15 * 60_000).toISOString() },
    { action: "remove", id: "old" },
    { action: "upsert", reminder: { title: "Call Susan" } },
  ]);
  expect(home.reminders.map((item) => item.title)).toEqual(["Walk to the park", "Water the roses", "Call Susan"]);
  await expect.poll(() => home.record.value).toBe("");
});

// spec/app/calendar.md, "An answer or change made while the household can't be reached waits on the tablet and counts once"
it("The next day an offline answer counts for its own day, and a new time survives a family edit to the title", async () => {
  const { home, open, goOffline } = awayFromHousehold("next-day-owner", [
    morningWalk, { id: "plants", title: "Water the plants", timeIso: "20:00", recurrence: "Daily", tellFamily: false },
  ]);
  const now = fiveMinutesLate("2026-12-07");
  const first = open(now);
  const before = tabletView(first);
  try {
    await answerAway(before, goOffline, "I did it");
    const care = await first.runPromise(Effect.service(CarePlatform));
    await act(() => first.runPromise(care.editTabletReminder("plants", { title: "Water the plants", timeLabel: "9:00 pm", recurrence: "Daily", tellFamily: false })));
  } finally {
    await before.dispose();
  }
  const nextDay = { outcomeDate: "2026-12-08", outcome: "Done", markedByCaregiver: true, history: { "2026-12-08": "Done" } };
  home.reminders = home.reminders.map((item) => item.id === "plants" ? { ...item, title: "Water the roses" } : { ...item, ...nextDay });
  home.revision += 1;
  home.online = true;
  const after = tabletView(open(fiveMinutesLate("2026-12-08")));
  onTestFinished(after.dispose);
  await after.render();
  await expect.poll(() => home.sent.length).toBe(2);
  expect(home.sent).toMatchObject([
    { action: "complete", id: "walk", outcomeDate: "2026-12-07", answeredAt: new Date(now).toISOString() },
    { action: "upsert", reminder: { id: "plants", title: "Water the roses", timeIso: "9:00 pm" } },
  ]);
  expect(home.reminders.find((item) => item.id === "walk")).toMatchObject({
    ...nextDay, history: { "2026-12-07": "Done", "2026-12-08": "Done" },
  });
});

// spec/app/calendar.md, "An answer or change made while the household can't be reached waits on the tablet and counts once"
it("What the family answered before changing the time stands over an older offline answer", async () => {
  const { home, open, goOffline } = awayFromHousehold("changed-time-owner", [morningWalk]);
  const now = fiveMinutesLate("2026-12-07");
  const before = tabletView(open(now));
  try {
    await answerAway(before, goOffline, "Not today");
  } finally {
    await before.dispose();
  }
  home.reminders = [{ ...morningWalk, timeIso: "14:00", history: { "2026-12-07": "Done" } }];
  home.revision += 1;
  home.online = true;
  const second = open(now);
  const after = tabletView(second);
  onTestFinished(after.dispose);
  await after.render();
  await expect.poll(() => home.record.value).toBe("");
  await act(() => second.runPromise(TestClock.adjust("31 seconds")));
  expect(home.sent).toEqual([]);
  expect(home.reminders).toMatchObject([{ history: { "2026-12-07": "Done" } }]);
});

// spec/app/calendar.md, "An answer or change made while the household can't be reached waits on the tablet and counts once"
it("An answer the household refuses twice is dropped with a notice", async () => {
  const { home, open, goOffline } = awayFromHousehold("refused-owner", [morningWalk]);
  const runtime = open(fiveMinutesLate("2026-12-07"));
  const view = tabletView(runtime);
  onTestFinished(view.dispose);
  await answerAway(view, goOffline, "I did it");
  expect(home.record.value).toContain('"action":"complete"');
  home.conflicts = true;
  home.online = true;
  const notice = async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).lastNotice;
  await act(() => runtime.runPromise(TestClock.adjust("16 seconds")));
  await expect.poll(() => home.refusals).toBe(1);
  expect(home.record.value).toContain('"action":"complete"');
  await act(() => runtime.runPromise(TestClock.adjust("31 seconds")));
  await expect.poll(notice).toBe("Grace couldn’t save one of your reminder changes. Please check your reminders.");
  expect(home.record.value).toBe("");
  expect(home.sent).toEqual([]);
});

// spec/app/calendar.md, "A tablet that starts without internet keeps the last list the household confirmed"
it("A tablet started without internet asks from the last list it was given, and the household's newer list then takes its place", async () => {
  const { home, open } = awayFromHousehold("kept-owner", [morningWalk]);
  const now = fiveMinutesLate("2026-12-07");
  const before = tabletView(open(now - 15 * 60_000));
  try {
    await before.render();
    await expect.poll(() => home.plans.value).toContain("Walk to the park");
    await expect.element(dueWalk).not.toBeInTheDocument();
  } finally {
    await before.dispose();
  }
  expect(JSON.stringify({ ...localStorage })).not.toContain("Walk to the park");
  home.online = false;
  home.reminders = [{ ...morningWalk, title: "Walk to the lake" }];
  home.revision += 1;
  const runtime = open(now);
  await mount(runtime);
  await expect.element(dueWalk).toBeVisible();
  await act(() => userEvent.click(dueWalk.getByRole("button", { name: "I did it" })));
  await expect.element(dueWalk).not.toBeInTheDocument();
  expect(home.record.value).toContain('"action":"complete"');
  expect(home.sent).toEqual([]);
  home.online = true;
  await act(() => runtime.runPromise(TestClock.adjust("16 seconds")));
  await expect.poll(() => home.sent).toMatchObject([{ action: "complete", id: "walk", outcomeDate: "2026-12-07" }]);
  const shown = async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).reminders.map(({ title, outcome }) => [title, outcome]);
  await expect.poll(shown).toEqual([["Walk to the lake", "Done"]]);
  expect(home.plans.value).toContain("Walk to the lake");
  expect(home.plans.value).not.toContain("Walk to the park");
});

// spec/app/calendar.md, "A tablet that starts without internet keeps the last list the household confirmed"
// spec/app/calendarView.md, "Reminder native bridge calls use only GraceReminders and admitted calendar steps"
it("An older kept list moves no alarm and clears no notice until the household answers", async () => {
  const evening = { ...morningWalk, timeIso: "20:00" };
  const { home, open } = awayFromHousehold("older-owner", [evening]);
  const now = fiveMinutesLate("2026-12-07");
  const before = tabletView(open(now));
  try {
    await before.render();
    await expect.poll(() => home.plans.value).toContain("Walk to the park");
  } finally {
    await before.dispose();
  }
  home.online = false;
  home.reminders = [{ ...evening, title: "Walk to the lake", timeIso: "21:00" }];
  home.revision += 1;
  home.alarms.length = 0;
  home.cleared = 0;
  const runtime = open(now);
  await mount(runtime);
  const titles = async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).reminders.map((r) => r.title);
  await expect.poll(titles).toEqual(["Walk to the park"]);
  await expect.poll(() => home.alarms.length).toBeGreaterThan(0);
  await act(() => runtime.runPromise(TestClock.adjust("31 seconds")));
  expect(await titles()).toEqual(["Walk to the park"]);
  expect(home.alarms.filter((sent) => !sent.preservePlans || sent.alarms.length > 0)).toEqual([]);
  expect(home.cleared).toBe(0);
  home.online = true;
  await act(() => runtime.runPromise(TestClock.adjust("31 seconds")));
  await expect.poll(titles).toEqual(["Walk to the lake"]);
  await expect.poll(() => home.cleared).toBeGreaterThan(0);
  await expect.poll(() => home.alarms.at(-1)?.preservePlans).toBeUndefined();
  expect(home.alarms.at(-1)?.alarms.map(({ at }) => new Date(at).getHours())).toContain(21);
});

// spec/app/calendar.md, "A sleeping tablet looks for changed reminders about every fifteen minutes"
it("The list Android's own look saved is shown without internet, while Grace is open and after a restart", async () => {
  const { home, open } = awayFromHousehold("looked-owner", [{ ...morningWalk, timeIso: "20:00" }]);
  const now = fiveMinutesLate("2026-12-07");
  const first = open(now);
  const before = tabletView(first);
  const looked = (revision: number, title: string) => {
    home.plans = { revision: home.plans.revision + 1, value: JSON.stringify({ account: "looked-owner", reply: { householdId: "household-looked-owner", revision, reminders: [{ ...morningWalk, title }] } }) };
  };
  try {
    await before.render();
    await expect.poll(() => home.plans.value).toContain("Walk to the park");
    home.online = false;
    looked(home.revision + 1, "Walk to the lake");
    await act(() => first.runPromise(TestClock.adjust("16 seconds")));
    await expect.element(page.getByRole("dialog", { name: "Walk to the lake" })).toBeVisible();
  } finally {
    await before.dispose();
  }
  looked(home.revision + 2, "Walk to the pond");
  const after = tabletView(open(now));
  onTestFinished(after.dispose);
  await after.render();
  await expect.element(page.getByRole("dialog", { name: "Walk to the pond" })).toBeVisible();
});

// spec/app/calendar.md, "A tablet that starts without internet keeps the last list the household confirmed"
it("A list that arrives while she changes account is never kept under the new account", async () => {
  const { home, open, tell, status } = awayFromHousehold("switching-owner", [morningWalk]);
  const reading = Promise.withResolvers<undefined>();
  home.readable = false;
  home.answered = () => {
    home.readable = true;
    home.held = reading.promise;
  };
  const runtime = open(fiveMinutesLate("2026-12-07"));
  await mount(runtime);
  await expect.poll(() => home.holding).toBe(true);
  home.online = false;
  await tell(status("another-owner"));
  await act(() => { reading.resolve(undefined); return Promise.resolve(); });
  await act(() => runtime.runPromise(TestClock.adjust("16 seconds")));
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).reminders).toEqual([]);
  expect(home.kept.join()).not.toContain("Walk to the park");
});

// spec/app/calendar.md, "A tablet that starts without internet keeps the last list the household confirmed"
it("A kept list is never shown to another account, and a household that refuses the tablet has it erased", async () => {
  const { home, open } = awayFromHousehold("first-owner", [morningWalk]);
  const now = fiveMinutesLate("2026-12-07");
  const other = { account: "someone-else", household: "household-someone-else", reminders: [{ id: "private", title: "Their appointment" }] };
  home.plans = { revision: 4, value: JSON.stringify(other) };
  home.online = false;
  const runtime = open(now);
  await mount(runtime);
  await expect.poll(() => home.plans.value).toBe("");
  const reminders = async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).reminders;
  expect(await reminders()).toEqual([]);
  home.online = true;
  await act(() => runtime.runPromise(TestClock.adjust("16 seconds")));
  await expect.poll(() => home.plans.value).toContain("Walk to the park");
  home.denied = true;
  await act(() => runtime.runPromise(TestClock.adjust("31 seconds")));
  await expect.poll(reminders).toEqual([]);
  await expect.poll(() => home.plans.value).toBe("");
});

// spec/app/calendar.md, "An answer or change made while the household can't be reached waits on the tablet and counts once"; spec/app/calendar.md, "A tablet that starts without internet keeps the last list the household confirmed"
it.each(["signs out", "signs in with another account"])("Waiting answers and titles are erased from the tablet when she %s, with no internet", async (change) => {
  const { home, open, goOffline, tell, status } = awayFromHousehold("leaving-owner", [morningWalk]);
  const runtime = open(fiveMinutesLate("2026-12-07"));
  const view = tabletView(runtime);
  onTestFinished(view.dispose);
  await answerAway(view, goOffline, "I did it");
  const care = await runtime.runPromise(Effect.service(CarePlatform));
  await act(() => runtime.runPromise(care.addTabletReminder({ title: "Call the clinic", timeLabel: "9:00 am", recurrence: "Daily", tellFamily: false })));
  expect(home.record.value).toContain("Call the clinic");
  home.readable = false;
  await tell(change === "signs out" ? { kind: "signedOut" } : status("another-owner"));
  await expect.poll(async () => (await runtime.runPromise(care.snapshot())).reminders).toEqual([]);
  home.readable = true;
  await act(() => runtime.runPromise(TestClock.adjust("16 seconds")));
  await expect.poll(() => home.record.value).toBe("");
  await expect.poll(() => home.plans.value).toBe("");
  expect(home.sent).toEqual([]);
});

// spec/app/calendar.md, "An answer or change made while the household can't be reached waits on the tablet and counts once"
it("An answer kept through a restart is not reported as missed while the tablet's storage is busy", async () => {
  const { home, open } = awayFromHousehold("busy-owner", [morningWalk]);
  const answeredAt = fiveMinutesLate("2026-12-07");
  home.record = { revision: 1, value: JSON.stringify({
    account: "busy-owner", household: "household-busy-owner",
    waiting: [{ kind: "answer", id: "walk", action: "complete", day: "2026-12-07", plan: "", at: answeredAt }],
  }) };
  home.readable = false;
  const runtime = open(answeredAt + 90 * 60_000);
  await mount(runtime);
  const outcome = async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).reminders[0]?.outcome;
  await expect.poll(outcome).toBe("Missed");
  const reads = home.reads;
  await act(() => runtime.runPromise(TestClock.adjust("16 seconds")));
  await expect.poll(() => home.reads).toBeGreaterThan(reads);
  expect(home.sent).toEqual([]);
  home.readable = true;
  await act(() => runtime.runPromise(TestClock.adjust("31 seconds")));
  await expect.poll(outcome).toBe("Done");
  expect(home.sent).toMatchObject([{ action: "complete", id: "walk", outcomeDate: "2026-12-07" }]);
});

// spec/app/calendar.md, "An answer or change made while the household can't be reached waits on the tablet and counts once"
it("The due sheet stays open and says so when an answer can be neither saved nor sent", async () => {
  const householdId = "household-full";
  const date = "2026-12-07";
  const now = new Date(date + "T08:05:00").getTime();
  vi.setSystemTime(now);
  onTestFinished(() => { vi.useRealTimers(); });
  let online = true;
  let full = true;
  const saved: string[] = [];
  const reply = (body: object) => Promise.resolve({ status: 200, body: JSON.stringify(body) });
  await renderTabletAt(now, {
    waitingReminders: {
      read: () => Promise.resolve({ revision: saved.length, value: saved.at(-1) ?? null }),
      write: ({ value }) => {
        if (full) return Promise.reject(new Error("No space left"));
        saved.push(value);
        return Promise.resolve({ revision: saved.length });
      },
    },
    account: {
      ...signedInTablet("full-owner", "lease"),
      enclaveRequest: (req) => {
        if (!online) return Promise.reject(new Error("No internet"));
        if (req.path.endsWith("/health")) return reply({ householdId, status: "ok", zoneMode: "two-zone-hipaa", enclaveHostZone: "zone-1-aws-alb" });
        if (!req.path.endsWith("/reminders") || req.method === "POST") return reply({ householdId });
        return reply({ householdId, revision: 1, reminders: [
          { id: "walk", title: "Walk to the park", startDate: date, timeIso: "08:00", recurrence: "Once" },
        ] });
      },
    },
  });
  const sheet = page.getByRole("dialog", { name: "Walk to the park" });
  await expect.element(sheet).toBeVisible();
  online = false;
  await act(() => userEvent.click(sheet.getByRole("button", { name: "I did it" })));
  await expect.element(sheet.getByText("Couldn’t mark that reminder done. Please tap it again.")).toBeVisible();
  full = false;
  await act(() => userEvent.click(sheet.getByRole("button", { name: "I did it" })));
  await expect.element(sheet).not.toBeInTheDocument();
  expect(saved).toHaveLength(1);
  expect(JSON.parse(saved[0])).toMatchObject({
    account: "full-owner", household: householdId, waiting: [{ kind: "answer", id: "walk", action: "complete", day: date }],
  });
  expect(saved[0]).not.toContain("Walk to the park");
});

// spec/app/calendar.md, "Telling the family is offered only while an alert can reach them"
it("Tell Susan is offered only while an alert can reach her phone, and says why when it cannot", async () => {
  const householdId = "household-alerts";
  const now = new Date("2026-12-07T08:00:00").getTime();
  vi.setSystemTime(now);
  onTestFinished(() => { vi.useRealTimers(); });
  let familyAlerts = "NoPhoneForAlerts";
  let revision = 1;
  let reminders: unknown[] = [];
  const reply = (body: object) => Promise.resolve({ status: 200, body: JSON.stringify(body) });
  const runtime = await renderTabletAt(now, {
    account: {
      ...signedInTablet("alerts-owner", "lease"),
      enclaveRequest: (req) => {
        if (req.path.endsWith("/health")) return reply({ householdId, status: "ok", zoneMode: "two-zone-hipaa", enclaveHostZone: "zone-1-aws-alb" });
        if (req.path.endsWith("/circle")) return reply({
          householdId, members: [{ memberId: "susan", name: "Susan", role: "PrimaryCaregiver", hasCompanion: true }],
        });
        if (!req.path.endsWith("/reminders")) return reply({ householdId });
        if (req.method === "POST") {
          revision += 1;
          reminders = [req.body?.reminder];
        }
        return reply({ householdId, revision, familyAlerts, reminders });
      },
    },
  });
  const tap = (name: string | RegExp) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  await tap("Page 2");
  await tap(/^Reminders\b/);
  await expect.element(page.getByRole("button", { name: "Add", exact: true })).toBeVisible();
  await tap("Add");
  const tell = page.getByRole("switch", { name: "Tell Susan if it’s not done" });
  await expect.element(page.getByText("Susan can’t be told yet. Susan’s phone isn’t set up for Grace’s alerts.")).toBeVisible();
  await expect.element(tell).toBeDisabled();
  await expect.element(tell).toHaveAttribute("data-story", 'spec/app/calendar.md, "Story: Be reminded at the time and say I did it"');
  await expect.element(tell).toHaveAttribute("data-quint", "mayChooseTellFamily");
  familyAlerts = "AlertsOn";
  await act(() => runtime.runPromise(TestClock.adjust("16 seconds")));
  await expect.element(tell).toBeEnabled();
  await act(() => userEvent.click(tell));
  await act(() => userEvent.fill(page.getByLabelText("What"), "Water the plants"));
  await tap("Save reminder");
  await expect.poll(() => reminders).toMatchObject([{ title: "Water the plants", tellFamily: true }]);
  await tap(/^Water the plants/);
  await expect.element(page.getByText("Susan hears if it’s not done")).toBeVisible();
  familyAlerts = "AlertsTurnedOff";
  await act(() => runtime.runPromise(TestClock.adjust("31 seconds")));
  await expect.element(page.getByText("Susan isn’t told. Missed reminder alerts are off on Susan’s phone.")).toBeVisible();
});

// spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"
it("Signed-in tablet hydrates household through native custodian and denies an unrelated account on switch", async () => {
  let currentAccount = "household-owner";
  let leaseVersion = "owner-lease-1";
  const sessionListeners = new Set<(status: AccountStatus) => void>();
  const requests: TabletEnclaveRequest[] = [];
  const visit = {
    id: "visit-1", kind: "FamilyVisit", title: "Tea with Susan", place: "The garden",
    date: "2099-12-18", time: "15:00", author: "PrimaryCaregiver", graceTells: true, way: "NotChosen",
  };
  const runtime = await renderConnectedTablet({
    native: true,
    enclaveOrigin: "https://enclave.grace.test",
    care: { pollIntervalMs: 0 },
    account: {
      status: () => Promise.resolve({
        kind: "signedIn" as const,
        voiceDisclosureScope: "verified-owner",
        mailLease: { accountId: currentAccount, leaseVersion },
      }),
      beginSignIn: () => Promise.reject(new Error("Already signed in")),
      cleanupLegacySignIn: () => Promise.reject(new Error("Already signed in")),
      signOut: () => Promise.resolve(),
      addListener: (_event, listener) => {
        sessionListeners.add(listener);
        return Promise.resolve({ remove: () => { sessionListeners.delete(listener); return Promise.resolve(); } });
      },
      enclaveRequest: (req) => {
        requests.push(req);
        if (req.accountId === "unrelated-account") {
          return Promise.resolve({ status: 403, body: JSON.stringify({ error: "care_circle_membership_required" }) });
        }
        if (req.path === "/api/product/enclave/health") {
          return Promise.resolve({
            status: 200,
            body: JSON.stringify({
              status: "ok",
              zoneMode: "two-zone-hipaa",
              enclaveHostZone: "zone-1-aws-alb",
              householdId: "hh-owner-1",
            }),
          });
        }
        if (req.path === "/api/product/enclave/concierge/rides" && req.method === "GET") {
          return Promise.resolve({
            status: 200,
            body: JSON.stringify({ householdId: "hh-owner-1", vertical: "rides", state: testRidesFixture() }),
          });
        }
        if (req.path === "/api/product/enclave/reminders" && req.method === "GET") {
          return Promise.resolve({
            status: 200,
            body: JSON.stringify({
              householdId: "hh-owner-1", revision: 8,
              reminders: [
                {
                  id: "family-walk", title: "Walk to the park", timeIso: "9:00 am", recurrence: "Once",
                  startDate: "2026-12-07", outcome: "Done", outcomeDate: "2026-12-07",
                  markedByCaregiver: true, history: { "2026-12-07": "Done" },
                },
                {
                  id: "legacy-plan", title: "Meet Susan", timeIso: "2026-12-08T09:00:00Z", recurrence: "Once",
                  startDate: "2026-12-07", outcome: "Skipped", outcomeDate: "2026-12-07",
                },
                { id: "invalid", title: "Bad time", timeIso: "25:00" },
              ],
            }),
          });
        }
        if (req.path === "/api/product/enclave/companion/calendar" && req.method === "POST") {
          return Promise.resolve({
            status: 200,
            body: JSON.stringify({
              householdId: "hh-owner-1", area: "calendar", revision: 5,
              data: { events: [visit], seen: [req.body?.data] },
            }),
          });
        }
        if (req.path === "/api/product/enclave/companion/calendar" && req.method === "GET") {
          return Promise.resolve({
            status: 200,
            body: JSON.stringify({
              householdId: "hh-owner-1", area: "calendar", revision: 4,
              data: {
                events: [
                  visit,
                  { ...visit, id: "private", visibility: "Personal" },
                  { ...visit, id: "outbound", direction: "OutToProviderOnly" },
                  { ...visit, id: "impossible", date: "2026-02-30" },
                ],
              },
            }),
          });
        }
        if (req.path === "/api/product/enclave/circle") {
          return Promise.resolve({
            status: 200,
            body: JSON.stringify({
              householdId: "hh-owner-1",
              members: [{ memberId: "susan", name: "Susan", role: "PrimaryCaregiver", hasCompanion: true }],
            }),
          });
        }
        return Promise.resolve({ status: 200, body: JSON.stringify({ ok: true }) });
      },
    },
  });

  const sharedEvents = async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).companionEvents;
  const sharedReminders = async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).reminders;
  // spec/concierge/ridePlanning.md, "Story: Susan sets up rides"
  const sharedRides = async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).rides;
  await expect.poll(sharedRides).toMatchObject({ vendors: ["UberHealth"], riderPhone: "MobilePhone", fareCapCents: 5000 });
  expect(requests.filter((req) => req.path.endsWith("/rides")).map((req) => req.method)).toEqual(["GET"]);
  await expect.poll(sharedEvents).toEqual([{ ...visit, householdId: "hh-owner-1" }]);
  await expect.poll(sharedReminders).toMatchObject([{
    id: "family-walk", title: "Walk to the park", outcome: "Done", outcomeDate: "2026-12-07",
    markedByCaregiver: true, history: { "2026-12-07": "Done" },
  }, {
    id: "legacy-plan", title: "Meet Susan", outcome: "Skipped", startDate: "2026-12-07", outcomeDate: "2026-12-07",
  }]);
  expect((await sharedReminders())[1]?.timeLabel).not.toContain("T09:00");
  // spec/app/calendar.md, "The household keeps only a reminder the tablet can read, and never writes over a list it cannot read"
  expect((await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).unreadReminders).toBe(1);
  expect(requests.filter((req) => req.path.endsWith("/reminders")).map((req) => req.method)).toEqual(["GET"]);
  expect(requests.filter((req) => req.path.endsWith("/companion/calendar")).map((req) => req.method)).toEqual(["GET"]);
  expect(requests.every((r) => r.accountId === "household-owner")).toBe(true);

  const notice = page.getByRole("status").filter({ hasText: "Tea with Susan" });
  const ok = notice.getByRole("button", { name: "OK", exact: true });
  await expect.element(ok).toHaveAttribute("data-story", 'spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"');
  await expect.element(ok).toHaveAttribute("data-quint", "sheSawIt");
  await act(() => userEvent.click(ok));
  await expect.element(notice).not.toBeInTheDocument();
  await expect.poll(async () => (await sharedEvents())[0]?.seenAtMin).toBeTypeOf("number");
  const seenAtMin = (await sharedEvents())[0].seenAtMin;
  await expect.poll(sharedEvents).toMatchObject([{ ...visit, seenAtMin }]);
  expect(requests.filter((r) => r.path.endsWith("/companion/calendar") && r.method === "POST")).toMatchObject([{
    accountId: "household-owner", body: { action: "sheSawIt", expectedRevision: 4, data: { id: visit.id, atMin: seenAtMin } },
  }]);

  currentAccount = "unrelated-account";
  leaseVersion = "stranger-lease-2";
  const beforeSwitch = requests.length;
  await act(() => {
    const nextStatus: AccountStatus = { kind: "signedIn", voiceDisclosureScope: "other-owner", mailLease: { accountId: currentAccount, leaseVersion } };
    for (const listener of sessionListeners) listener(nextStatus);
    return Promise.resolve();
  });
  await expect.poll(async () => {
    const snap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
    return { caller: snap.householdReach.caller, status: snap.householdReach.status, hasSusan: snap.circle.knownIds.includes("susan") };
  }).toEqual({ caller: "unrelated-account", status: "HouseholdDenied", hasSusan: false });

  expect(await sharedEvents()).toEqual([]);
  expect(await sharedReminders()).toEqual([]);
  expect(await sharedRides()).toMatchObject({ vendors: [], rides: [], riderPhone: "NoRiderPhone" });
  expect(requests.slice(beforeSwitch).filter((r) => r.accountId === "unrelated-account").map((r) => r.path)).toEqual(["/api/product/enclave/health"]);
});

it("Hosted browser tablet reaches the household API via session credentials with no bundled bearer token", async () => {
  const enclaveCalls: { readonly path: string; readonly credentials?: RequestCredentials; readonly authorization: string | null }[] = [];
  const network = window.fetch.bind(window);
  const service = vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input instanceof URL ? input.href : input, location.href);
    if (url.pathname === "/api/auth/session") {
      return Response.json({ account: { id: "web-owner", email: "web@grace.test" } });
    }
    if (url.pathname === "/api/v1/billing/limits") return Response.json(browserBillingSnapshot());
    if (url.pathname === "/api/v1/subscriptions/plans") return Response.json({ plans: [] });
    if (url.pathname === "/api/v1/eliza/google/status") {
      return Response.json({ accountId: "web-owner", provider: "google", side: "owner", mode: "cloud_managed", configured: false, connected: false, grantedCapabilities: [], identity: null });
    }
    if (url.pathname.startsWith("/api/product/enclave/")) {
      const headers = new Headers(init?.headers);
      enclaveCalls.push({ path: url.pathname, credentials: init?.credentials, authorization: headers.get("Authorization") });
      if (url.pathname === "/api/product/enclave/health") {
        return Response.json({
          status: "ok",
          zoneMode: "two-zone-hipaa",
          enclaveHostZone: "zone-1-aws-alb",
          householdId: "web-hh-1",
        });
      }
      if (url.pathname === "/api/product/enclave/circle") {
        return Response.json({
          householdId: "web-hh-1",
          members: [{ memberId: "susan", name: "Susan", role: "PrimaryCaregiver", hasCompanion: true }],
        });
      }
      return Response.json({ ok: true });
    }
    return network(input, init);
  });
  onTestFinished(() => service.mockRestore());

  await renderConnectedTablet({
    native: false,
    enclaveOrigin: location.origin,
    care: { pollIntervalMs: 0 },
  });

  expect(enclaveCalls.slice(0, 2).map((c) => c.path)).toEqual(["/api/product/enclave/health", "/api/product/enclave/circle"]);
  expect(enclaveCalls.every((c) => c.credentials === "include" && c.authorization === null)).toBe(true);
});

it.each([true, false] as const)("Tablet confirms a pending Companion join with Yes or Not now using seniorAnswerJoin (yes=%s)", async (yes) => {
  const pairingPosts: unknown[] = [];
  let pairingRevision = 1;
  const memberRequests = () => ({
    householdId: "hh-join-1",
    members: [
      { memberId: "senior", role: "SeniorOwner", status: "ActiveMember", person: { name: "Margaret", hasCompanion: false } },
      { memberId: "ann", role: "FamilyMember", status: "ActiveMember", person: { name: "Ann", hasCompanion: false } },
      { memberId: "susan", role: "PrimaryCaregiver", status: "WaitingForHerYes", person: { name: "Susan", hasCompanion: false } },
    ],
  });
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    enclaveOrigin: "https://enclave.grace.test",
    care: { pollIntervalMs: 0 },
    account: {
      ...signedInTablet("pairing-owner", "pairing-lease-1"),
      enclaveRequest: (req) => {
        if (req.path === "/api/product/enclave/health") {
          return Promise.resolve({
            status: 200,
            body: JSON.stringify({
              status: "ok",
              zoneMode: "two-zone-hipaa",
              enclaveHostZone: "zone-1-aws-alb",
              householdId: "hh-join-1",
            }),
          });
        }
        if (req.path === "/api/product/enclave/circle") {
          return Promise.resolve({ status: 200, body: JSON.stringify(memberRequests()) });
        }
        if (req.path === "/api/product/enclave/companion/pairing" && req.method === "GET") {
          return Promise.resolve({ status: 200, body: JSON.stringify({ area: "pairing", revision: pairingRevision, data: { inviteCode: "123456" } }) });
        }
        if (req.path === "/api/product/enclave/companion/pairing" && req.method === "POST") {
          pairingPosts.push(req.body);
          pairingRevision += 1;
          return Promise.resolve({ status: 200, body: JSON.stringify({ ok: true, revision: pairingRevision, data: req.body }) });
        }
        return Promise.resolve({ status: 200, body: JSON.stringify({ ok: true }) });
      },
    },
  }));
  await mount(runtime);

  await expect.element(page.getByRole("heading", { name: "Susan wants to join", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: yes ? "Yes" : "Not now", exact: true })));
  await expect.element(page.getByRole("heading", { name: "Susan wants to join", exact: true })).not.toBeInTheDocument();
  expect(pairingPosts).toEqual([
    {
      action: "seniorAnswerJoin",
      data: {
        action: "seniorAnswerJoin",
        seniorAnswered: true,
        memberId: "susan",
        yes,
      },
    },
  ]);
});

// spec/app/setup.md, "Confirming a family member's Companion join answers only the pending member"
it("Two members who join at once are each asked about once", async () => {
  const answered: unknown[] = [];
  let revision = 1;
  let reads = 0;
  let data: unknown = { inviteCode: "123456" };
  const reply = (body: unknown) => Promise.resolve({ status: 200, body: JSON.stringify(body) });
  const member = (memberId: string, name: string) => ({ memberId, role: "FamilyMember", status: "WaitingForHerYes", person: { name, hasCompanion: false } });
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    enclaveOrigin: "https://enclave.grace.test",
    care: { pollIntervalMs: 50 },
    account: {
      ...signedInTablet("joiners-owner", "joiners-lease-1"),
      enclaveRequest: (req) => {
        if (req.path === "/api/product/enclave/health") return reply({ status: "ok", zoneMode: "two-zone-hipaa", enclaveHostZone: "zone-1-aws-alb", householdId: "hh-join-2" });
        if (req.path === "/api/product/enclave/circle") return reply({ householdId: "hh-join-2", members: [member("susan", "Susan"), member("david", "David")] });
        if (req.path !== "/api/product/enclave/companion/pairing") return reply({ ok: true });
        if (req.method === "POST") {
          const { data: sent } = Schema.decodeUnknownSync(Schema.Struct({ data: Schema.Struct({ memberId: Schema.String, yes: Schema.Boolean, action: Schema.String }) }))(req.body);
          answered.push([sent.memberId, sent.yes]);
          revision += 1;
          data = sent;
        } else reads += 1;
        return reply({ area: "pairing", revision, data });
      },
    },
  }));
  const view = tabletView(runtime);
  onTestFinished(() => view.dispose());
  await view.render();
  const asks = (name: string) => page.getByRole("heading", { name: `${name} wants to join`, exact: true });
  const notNow = () => act(() => userEvent.click(page.getByRole("button", { name: "Not now", exact: true })));
  const polledTwice = async () => {
    const before = reads;
    await expect.poll(() => reads).toBeGreaterThan(before + 2);
  };
  const declineBoth = async () => {
    await expect.element(asks("Susan")).toBeVisible();
    await notNow();
    await expect.element(asks("David")).toBeVisible();
    await notNow();
    await polledTwice();
    await expect.element(page.getByRole("heading", { name: /wants to join/ })).not.toBeInTheDocument();
  };
  await declineBoth();
  expect(answered).toEqual([["susan", false], ["david", false]]);

  revision += 1;
  data = { action: "askAgain", inviteCode: "123456" };
  await declineBoth();
  expect(answered).toHaveLength(4);
});
