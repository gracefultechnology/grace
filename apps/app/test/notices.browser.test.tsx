// spec/app/notices.md, "Story: See one message at a time, in the order things happened"; spec/app/notices.md, "A notice stays its whole lifetime unless the person closes it or acts"; spec/app/notices.md, "Coming back online is told once, in a notice"; spec/app/notices.md, "No notice or sheet shows over a review or a website's question"; spec/app/notices.md, "A due appointment waits in the notice place, and reaches Android only on a tablet Grace does not manage"; spec/app/notices.md, "Grace speaks only when the person asks, or to say the reminder on its sheet"
import { sentBy } from "../src/actors.auth.vibe";
import { Effect, Exit, Layer, ManagedRuntime, Stream } from "effect";
import { TestClock } from "effect/testing";
import { act } from "react";
import { beforeAll, describe, expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Setup, tabletAccount } from "../gen/app__setup.effect.vibe";
import { Machine as Notices } from "../gen/app__notices.effect.vibe";
import { type Event as ProposalEvent, Machine as Proposals, addVisit } from "../gen/app__proposal.effect.vibe";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { application } from "../src/app.vibe";
import { dayOf, instant } from "../src/calendarWindow.vibe";
import { AccountActions } from "../src/graceAccount.vibe";
import { NoticeHost, Reply } from "../src/notices.vibe";
import { isolateTabletStorage, mockNetworkReach, mount, signInToGrace, startQaProbes, tabletView } from "./screen.tsx";
import { googleTabletAccount } from "./tabletAccount.ts";
import "../src/main.css";

beforeAll(() => page.viewport(1280, 800));
isolateTabletStorage();

describe("Notice queue and ordering", () => {
  it("See one message at a time", async () => {
    const reach = mockNetworkReach();
    const runtime = ManagedRuntime.make(application(undefined));
    const view = tabletView(runtime);
    const toasts: (string | null)[] = [null];
    const watcher = new MutationObserver(() => {
      const shown = [...document.querySelectorAll("[role=status]")]
        .map((x) => x.textContent ?? "")
        .find((text) => text !== "" && !/No internet right now|Connected, but no internet/.test(text)) ?? null;
      if (toasts.at(-1) !== shown) toasts.push(shown);
    });
    onTestFinished(async () => {
      watcher.disconnect();
      await view.dispose();
    });
    await view.render();
    await act(() => userEvent.click(page.getByRole("status").filter({ hasText: "Add your email" }).getByRole("button", { name: "Close" })));
    watcher.observe(document.body, { subtree: true, childList: true, characterData: true });
    const notices = (use: (host: NoticeHost["Service"]) => Effect.Effect<unknown, unknown>) => runtime.runPromise(Effect.flatMap(Effect.service(NoticeHost), use));
    const connectivity = () => runtime.runPromise(Effect.flatMap(Effect.service(Workspaces), (w) => Effect.map(w.get(), ({ device }) => device.connectivity)));
    const replies: Reply[] = [];
    runtime.runFork(Effect.flatMap(Effect.service(NoticeHost), (host) => Stream.runForEach(host.replies, (reply) => Effect.sync(() => replies.push(reply)))));

    await expect.poll(connectivity).toBe("Online");
    await reach(false);
    await expect.poll(connectivity).toBe("Offline");
    const offlineNotice = page.getByRole("status").filter({ hasText: "No internet right now" });
    await expect.element(offlineNotice.getByRole("button", { name: "Connect" }), { timeout: 5_000 }).toBeVisible();
    expect(document.querySelector("[data-notice]")).not.toBeNull();
    await reach(true);
    await expect.element(page.getByRole("status").filter({ hasText: "Back online" })).toBeVisible();

    await notices((host) => Effect.all([
      host.raise({ source: "Settings", offer: "Undo", subject: "Text size changed", told: "Happened" }, true),
      host.raise({ source: "Documents", offer: "NoOffer", subject: "Saved to Documents", told: "Happened" }, true),
    ]));
    await act(() => userEvent.click(page.getByRole("button", { name: "Undo" })));
    await notices((host) => host.act(1));
    await expect.poll(() => ({ toasts, replies }), { timeout: 40_000 }).toEqual({
      toasts: [null, "Back onlineGrace can talk again.", "Text size changedUndo", "Saved to Documents", null],
      replies: [
        { _tag: "Undo", notice: { id: 1, source: "Settings", offer: "Undo", subject: "Text size changed", told: "Happened" } },
        { _tag: "Closed", notice: { id: 2, source: "Documents", offer: "NoOffer", subject: "Saved to Documents", told: "Happened" } },
      ],
    });

    const question = (event: ProposalEvent, by: "Grace" | "Host") => runtime.runPromise(Effect.flatMap(Effect.service(Proposals), (p) => p.send(event, sentBy(by))));
    const covered = () => runtime.runPromise(Effect.flatMap(Effect.service(Notices), (n) => Effect.map(n.get(), (x) => x.blocked)));
    const spoken = { generation: 1, workVersion: 1, origin: "Spoken" } as const;
    await question({ type: "propose", ask: addVisit, request: spoken, now: spoken }, "Grace");
    await expect.poll(covered).toBe(true);
    await notices((host) => host.raise({ source: "Documents", offer: "NoOffer", subject: "Moved to Documents", told: "Happened" }, true));
    await expect.element(page.getByRole("status")).not.toBeInTheDocument();
    await question({ type: "withdraw", interruption: "Cancellation" }, "Host");
    await expect.element(page.getByRole("status").filter({ hasText: "Moved to Documents" })).toBeVisible();
    expect(toasts.slice(4)).toEqual([null, "Moved to Documents"]);
  });
});

// spec/app/notices.md, "A due appointment waits in the notice place, and reaches Android only on a tablet Grace does not manage"
it("Due reminder on Home", async () => {
  const id = "owned-calendar-" + "a".repeat(24) + "-" + "b".repeat(48);
  const reminders = [{ id, title: "Library visit", eventAt: Date.now() + 3600000 }];
  const actions: string[] = [];
  let entries: typeof reminders = [];
  let changed: (() => void) | undefined;
  let accept = false;
  let pending: Promise<{ reminders: typeof reminders }> | undefined;
  let reads = 0;
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    reminders: {
      enableManagedReminders: () => Promise.resolve(),
      managedDue: () => {
        reads++;
        return pending ?? Promise.resolve({ reminders: entries });
      },
      openManagedDue: ({ id: selected }) => { actions.push("open:" + selected); return Promise.resolve(); },
      dismissManagedDue: ({ id: selected }) => {
        actions.push("dismiss:" + selected);
        if (!accept) return Promise.reject(new Error("Calendar could not save dismissal"));
        entries = [];
        return Promise.resolve({ id: selected });
      },
      addListener: (event, listener) => {
        if (event !== "managedDueChanged") return Promise.resolve({ remove: () => Promise.resolve() });
        changed = listener;
        return Promise.resolve({ remove: () => { changed = undefined; return Promise.resolve(); } });
      },
    },
  }));
  await mount(runtime);
  await signInToGrace(runtime);
  const click = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  // spec/app/notices.md, "Story: Hear about an appointment wherever I am"; spec/app/notices.md, "Only the calendar dismisses an appointment or a reminder, and then it is gone everywhere"
  const due = () => runtime.runPromise(Effect.flatMap(Effect.service(Notices), (n) => Effect.map(n.get(), (x) => x.reminders)));
  const report = async (list: typeof reminders) => {
    entries = list;
    await act(() => Promise.resolve(changed?.()));
  };
  const banner = page.getByRole("status").filter({ hasText: "Library visit" });
  const withdrawAndReportAgain = async () => {
    expect(await due()).toHaveLength(1);
    await report([]);
    await expect.poll(due).toEqual([]);
    await report(reminders);
    await expect.element(banner).toBeVisible();
  };
  await click("Settings");
  await report(reminders);
  await expect.element(banner).toBeVisible();
  await expect.element(banner.getByRole("button", { name: "Later" })).not.toBeInTheDocument();
  const close = banner.getByRole("button", { name: "Close" });
  await expect.element(close).toHaveAttribute("data-story", 'spec/app/notices.md, "Story: Hear about an appointment wherever I am"');
  await expect.element(close).toHaveAttribute("data-quint", "closeAppointment");
  await act(() => userEvent.click(close));
  await expect.element(banner).not.toBeInTheDocument();
  await click("Home");
  await report(reminders);
  await expect.element(banner).not.toBeInTheDocument();
  expect(actions).toEqual([]);
  await withdrawAndReportAgain();
  // spec/app/calendarView.md, "Story: See a due reminder and open its event"
  const details = banner.getByRole("button", { name: "See details" });
  await expect.element(details).toHaveAttribute("data-story", 'spec/app/calendarView.md, "Story: See a due reminder and open its event"');
  await expect.element(details).toHaveAttribute("data-quint", "openReminder");
  await act(() => userEvent.click(details));
  await expect.poll(() => actions).toEqual(["open:" + id]);
  await expect.element(banner).not.toBeInTheDocument();
  await withdrawAndReportAgain();
  const dismiss = async () => {
    const [reminder] = await due();
    await act(() => runtime.runPromise(Effect.flatMap(Effect.service(NoticeHost), (host) => host.reply(Reply.Dismiss({ reminder })))));
  };
  await dismiss();
  await expect.poll(() => actions).toEqual(["open:" + id, "dismiss:" + id]);
  await expect.element(banner).toBeVisible();
  accept = true;
  await dismiss();
  await expect.poll(() => actions).toEqual(["open:" + id, "dismiss:" + id, "dismiss:" + id]);
  await expect.element(banner).not.toBeInTheDocument();
  const identify = (accountId: string, leaseVersion: string) => act(() => runtime.runPromise(Effect.flatMap(Setup, (setup) =>
    setup.send({ type: "reportGraceAccount", report: tabletAccount({ tag: "LeaseMailReady", accountId, leaseVersion },
      { tag: "TabletAccountUnavailable" }), link: { tag: "GoogleLinkUnknown" } }))));
  await identify("first-owner", "lease-one");
  await report(reminders);
  await expect.element(banner).toBeVisible();
  const prior = Promise.withResolvers<{ reminders: typeof reminders }>();
  pending = prior.promise;
  const before = reads;
  await report(reminders);
  await expect.poll(() => reads).toBeGreaterThan(before);
  pending = undefined;
  entries = [{ id, title: "Gym class", eventAt: reminders[0].eventAt }];
  await identify("second-owner", "lease-two");
  const gym = page.getByRole("status").filter({ hasText: "Gym class" });
  await expect.element(gym).toBeVisible();
  await act(async () => {
    prior.resolve({ reminders });
    await prior.promise;
  });
  await expect.element(banner).not.toBeInTheDocument();
  expect(await due()).toEqual([expect.stringContaining("Gym class")]);
  entries = [];
  await identify("second-owner", "lease-three");
  await expect.poll(due).toEqual([]);
  await expect.element(gym).not.toBeInTheDocument();
  expect(actions).toEqual(["open:" + id, "dismiss:" + id, "dismiss:" + id]);
});

// spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"; spec/app/notices.md, "A due reminder is a sheet of its own, one at a time, that wakes the screen"
it("A single occurrence belongs to one reminder surface", async () => {
  const runtime = ManagedRuntime.make(application(undefined));
  await mount(runtime);
  const notices = await runtime.runPromise(Effect.service(Notices));
  const report = (type: "remind" | "remindDue" | "dismissReminder") =>
    runtime.runPromiseExit(notices.receive({ type, subject: "tablet/occurrence-1" }, sentBy("App")));
  expect(Exit.isSuccess(await report("remindDue"))).toBe(true);
  expect(Exit.isFailure(await report("remind"))).toBe(true);
  expect(await runtime.runPromise(notices.get())).toMatchObject({ reminders: [], dueSheet: ["tablet/occurrence-1"] });
  expect(Exit.isSuccess(await report("dismissReminder"))).toBe(true);
  expect(Exit.isSuccess(await report("remind"))).toBe(true);
  expect(Exit.isFailure(await report("remindDue"))).toBe(true);
  expect(await runtime.runPromise(notices.get())).toMatchObject({ reminders: ["tablet/occurrence-1"], dueSheet: [] });
});

it("Hear a notice only when asked", async () => {
  const verifyQa = await startQaProbes('spec/app/notices.md, "Grace speaks only when the person asks, or to say the reminder on its sheet"');
  const runtime = ManagedRuntime.make(application(undefined));
  const view = tabletView(runtime);
  onTestFinished(() => view.dispose());
  await view.render();
  const notices = (use: (host: NoticeHost["Service"]) => Effect.Effect<unknown, unknown>) => runtime.runPromise(Effect.flatMap(Effect.service(NoticeHost), use));
  await act(() => userEvent.click(page.getByRole("status").filter({ hasText: "Add your email" }).getByRole("button", { name: "Close" })));
  const readSpoken = () => runtime.runPromise(Effect.flatMap(Effect.service(Notices), (n) => Effect.map(n.get(), (state) => state.spoken)));
  const askReadAloud = (actor: "Person" | "Host") => runtime.runPromiseExit(Effect.flatMap(Effect.service(Notices), (n) => n.receive({ type: "readAloud" }, sentBy(actor))));

  await notices((host) => host.raise({ source: "Documents", offer: "NoOffer", subject: "Saved to Documents", told: "Happened" }, true));
  await expect.element(page.getByRole("status").filter({ hasText: "Saved to Documents" })).toBeVisible();
  expect(Exit.isFailure(await askReadAloud("Host"))).toBe(true);
  expect(await readSpoken()).toBe(0);
  expect(Exit.isSuccess(await askReadAloud("Person"))).toBe(true);
  expect(await readSpoken()).toBe(1);

  await act(() => userEvent.click(page.getByRole("status").filter({ hasText: "Saved to Documents" }).getByRole("button", { name: "Close" })));
  await expect.element(page.getByRole("status")).not.toBeInTheDocument();
  expect(Exit.isFailure(await askReadAloud("Person"))).toBe(true);
  expect(await readSpoken()).toBe(1);

  await verifyQa();
});

// spec/app/notices.md, "Story: See what is waiting on me"
it("Email setup asks once per local day for three days even after a restart", async () => {
  const first = dayOf(Date.now());
  for (const [offset, visible] of [[0, true], [0, false], [1, true], [2, true], [3, false]] as const) {
    const clock = Layer.effectDiscard(TestClock.setTime(instant(first + offset, 720))).pipe(Layer.provideMerge(TestClock.layer()));
    const runtime = ManagedRuntime.make(application(undefined).pipe(Layer.provideMerge(clock)));
    const view = tabletView(runtime);
    try {
      await view.render();
      const notice = page.getByRole("status").filter({ hasText: "Add your email" });
      await expect.element(page.getByRole("button", { name: "Settings", exact: true })).toHaveAccessibleDescription("Needs you");
      if (visible) {
        const close = notice.getByRole("button", { name: "Close" });
        await expect.element(close).toHaveAttribute("data-story", 'spec/app/notices.md, "Story: See what is waiting on me"');
        await expect.element(close).toHaveAttribute("data-quint", "closeEmailSetup");
        await act(() => userEvent.click(close));
      }
      await expect.element(notice).not.toBeInTheDocument();
      const state = await runtime.runPromise(Effect.flatMap(Notices, (m) => m.get()));
      expect(state.emailDays).toBe(offset);
      expect(state.emailToldToday).toBe(offset < 3);
    } finally {
      await view.dispose();
    }
  }
}, 30_000);

// spec/app/notices.md, "Story: See what is waiting on me"
it("Email setup keeps its count when a check of her Google link fails", async () => {
  const today = dayOf(Date.now());
  localStorage.setItem("notices/email-setup", JSON.stringify({ first: today - 2, told: today }));
  let google: "fails" | "missing" | "connected" = "fails";
  const account = googleTabletAccount({
    accountId: "setup-owner", leaseVersion: "setup-lease", email: "reader@example.test", connectionId: "setup-google", connected: () => google === "connected",
  });
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    account: { ...account, readGoogle: (input) => google === "fails" ? Promise.reject(new Error("The Google link did not answer")) : account.readGoogle(input) },
  }));
  await mount(runtime);
  const state = () => runtime.runPromise(Effect.flatMap(Notices, (m) => m.get()));
  const refresh = async (next: typeof google) => {
    google = next;
    await act(() => runtime.runPromise(Effect.flatMap(AccountActions, (actions) => actions.run({ kind: "refresh" }))));
  };
  const signedIn = () => runtime.runPromise(Effect.flatMap(Setup, (setup) => Effect.map(setup.get(), (s) => s.graceAccount.tag)));
  await expect.poll(signedIn).toBe("GraceDeviceSignedIn");
  await refresh("missing");
  const kept = { noEmail: true, emailDays: 2, emailToldToday: true };
  await expect.poll(state).toMatchObject(kept);
  await refresh("fails");
  await refresh("missing");
  await expect.poll(state).toMatchObject(kept);
  await expect.element(page.getByRole("status").filter({ hasText: "Add your email" })).not.toBeInTheDocument();
  await refresh("connected");
  await expect.poll(state).toMatchObject({ noEmail: false, emailDays: 0, emailToldToday: false });
});

it('Needs keep a home (spec/app/notices.md, "Story: See what is waiting on me")', async () => {
  // spec/app/shell.md, "Settings and rail popovers preserve the surface underneath"; spec/app/mailboxes.md, "The Home Email card says No email added yet, who needs to sign in, Last updated only while it can’t update, or how many are new"
  const runtime = ManagedRuntime.make(application(undefined));
  const view = tabletView(runtime);
  onTestFinished(() => view.dispose());
  await view.render();
  const addEmail = page.getByRole("status").filter({ hasText: "Add your email" });
  await expect.element(addEmail).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Settings", exact: true })).toHaveAccessibleDescription("Needs you");
  await expect.element(addEmail, { timeout: 15_000 }).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Settings", exact: true })).toHaveAccessibleDescription("Needs you");
  await act(() => userEvent.click(page.getByRole("button", { name: /^Email/ })));
  await expect.element(page.getByText("Which email do you use?")).toBeVisible();
  await expect.element(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Email & calendar" })).toHaveAccessibleDescription("Needs you");
}, 30_000);
