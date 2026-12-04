// spec/app/notices.md, "Story: See one message at a time, in the order things happened"; spec/app/notices.md, "A toast stays its whole lifetime unless the person closes it or acts"; spec/app/notices.md, "Coming back online is told once, in a toast"; spec/app/notices.md, "No notice shows over a commitment review or a website's question"
import { sentBy } from "../src/actors.auth.vibe";
import { Effect, Exit, ManagedRuntime, Stream } from "effect";
import { act } from "react";
import { beforeAll, describe, expect, it, onTestFinished } from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import { Machine as Notices } from "../gen/app__notices.effect.vibe";
import { type Event as ProposalEvent, Machine as Proposals, addVisit } from "../gen/app__proposal.effect.vibe";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { application } from "../src/app.vibe";
import { NoticeHost, type Reply } from "../src/notices.vibe";
import { mockNetworkReach, mount, signInToGrace, tabletView } from "./screen.tsx";
import "../src/main.css";

beforeAll(() => page.viewport(1280, 800));

describe('spec/app/notices.md, "Story: See one message at a time, in the order things happened"', () => {
  it("See one message at a time", async () => {
    const reach = mockNetworkReach();
    const runtime = ManagedRuntime.make(application(undefined));
    const view = tabletView(runtime);
    const toasts: (string | null)[] = [null];
    const watcher = new MutationObserver(() => {
      const shown = [...document.querySelectorAll("[role=status]")].map((x) => x.textContent).find((text) => !/Add your email|No internet/.test(text)) ?? null;
      if (toasts.at(-1) !== shown) toasts.push(shown);
    });
    onTestFinished(async () => {
      watcher.disconnect();
      await view.dispose();
    });
    await view.render();
    watcher.observe(document.body, { subtree: true, childList: true, characterData: true });
    const notices = (use: (host: NoticeHost["Service"]) => Effect.Effect<unknown, unknown>) => runtime.runPromise(Effect.flatMap(Effect.service(NoticeHost), use));
    const connectivity = () => runtime.runPromise(Effect.flatMap(Effect.service(Workspaces), (w) => Effect.map(w.get(), ({ device }) => device.connectivity)));
    const replies: Reply[] = [];
    runtime.runFork(Effect.flatMap(Effect.service(NoticeHost), (host) => Stream.runForEach(host.replies, (reply) => Effect.sync(() => replies.push(reply)))));

    await expect.poll(connectivity).toBe("Online");
    // spec/app/notices.md, "One notice says what needs her: a reminder, no internet, a signed-out account, then no email"
    await expect.element(page.getByRole("status").filter({ hasText: "Add your email" })).toBeVisible();
    await reach(false);
    await expect.poll(connectivity).toBe("Offline");
    await expect.element(page.getByRole("status").filter({ hasText: "No internet right now" }).getByRole("button", { name: "Connect" })).toBeVisible();
    await reach(true);
    await expect.element(page.getByRole("status").filter({ hasText: "Back online" })).toBeVisible();

    await notices((host) => Effect.all([host.raise({ source: "Settings", offer: "Undo", subject: "Text size changed" }), host.raise({ source: "Files", offer: "NoOffer", subject: "Saved to Files" })]));
    await act(() => userEvent.click(page.getByRole("button", { name: "Undo" })));
    await notices((host) => host.act(1));
    await expect.poll(() => ({ toasts, replies }), { timeout: 40_000 }).toEqual({
      toasts: [null, "Back onlineGrace can talk again.", "Text size changedUndo", "Saved to Files", null],
      replies: [
        { _tag: "Closed", notice: { id: 0, source: "Connectivity", offer: "NoOffer", subject: "online" } },
        { _tag: "Undo", notice: { id: 1, source: "Settings", offer: "Undo", subject: "Text size changed" } },
        { _tag: "Closed", notice: { id: 2, source: "Files", offer: "NoOffer", subject: "Saved to Files" } },
      ],
    });

    const question = (event: ProposalEvent, by: "Grace" | "Host") => runtime.runPromise(Effect.flatMap(Effect.service(Proposals), (p) => p.send(event, sentBy(by))));
    const covered = () => runtime.runPromise(Effect.flatMap(Effect.service(Notices), (n) => Effect.map(n.get(), (x) => x.blocked)));
    const spoken = { generation: 1, workVersion: 1, origin: "Spoken" } as const;
    await question({ type: "propose", ask: addVisit, request: spoken, now: spoken }, "Grace");
    await expect.poll(covered).toBe(true);
    await notices((host) => host.raise({ source: "Files", offer: "NoOffer", subject: "Moved to Files" }));
    await expect.element(page.getByRole("status")).not.toBeInTheDocument();
    await question({ type: "withdraw", interruption: "Cancellation" }, "Host");
    await expect.element(page.getByRole("status").filter({ hasText: "Moved to Files" })).toBeVisible();
    expect(toasts.slice(4)).toEqual([null, "Moved to Files"]);
  });
});

it('Due reminder (spec/app/notices.md, "A due reminder is a notice on every screen and an Android notification in the background")', async () => {
  const id = "owned-calendar-" + "a".repeat(24) + "-" + "b".repeat(48);
  const reminders = [{ id, title: "Library visit", eventAt: Date.now() + 3600000 }];
  const actions: string[] = [];
  let entries: typeof reminders = [];
  let changed: (() => void) | undefined;
  let accept = false;
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    reminders: {
      enableManagedReminders: () => Promise.resolve(),
      managedDue: () => Promise.resolve({ reminders: entries }),
      openManagedDue: ({ id: selected }) => { actions.push("open:" + selected); return Promise.resolve(); },
      dismissManagedDue: ({ id: selected }) => {
        actions.push("dismiss:" + selected);
        if (!accept) return Promise.reject(new Error("Calendar could not save dismissal"));
        entries = [];
        return Promise.resolve({ id: selected });
      },
      addListener: (_event, listener) => {
        changed = listener;
        return Promise.resolve({ remove: () => { changed = undefined; return Promise.resolve(); } });
      },
    },
  }));
  await mount(runtime);
  await signInToGrace(runtime);
  const click = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  await click("Settings");
  entries = reminders;
  await act(() => Promise.resolve(changed?.()));
  const notice = page.getByText(/^Library visit/);
  await expect.element(notice).toBeVisible();
  await click("Dismiss");
  await expect.poll(() => actions).toEqual(["dismiss:" + id]);
  await click("Home");
  await expect.element(notice).toBeVisible();
  accept = true;
  await click("Dismiss");
  await expect.poll(() => actions).toEqual(["dismiss:" + id, "dismiss:" + id]);
  await expect.element(notice).not.toBeInTheDocument();
  entries = reminders;
  await act(() => Promise.resolve(changed?.()));
  await click("See details");
  await expect.poll(() => actions.at(-1)).toBe("open:" + id);
  await expect.element(notice).not.toBeInTheDocument();
});

it('Hear a notice only when asked (spec/app/notices.md, "Story: Hear a notice when I ask")', async () => {
  await commands.qaProbes({
    kind: "start",
    ignoreUrlPatterns: ["/api/auth/", "/api/v1/"],
    ignoreConsolePatterns: ["Failed to load resource"],
  });
  const runtime = ManagedRuntime.make(application(undefined));
  const view = tabletView(runtime);
  onTestFinished(async () => {
    await commands.qaProbes({ kind: "stop" });
    await view.dispose();
  });
  await view.render();
  const notices = (use: (host: NoticeHost["Service"]) => Effect.Effect<unknown, unknown>) => runtime.runPromise(Effect.flatMap(Effect.service(NoticeHost), use));
  const readSpoken = () => runtime.runPromise(Effect.flatMap(Effect.service(Notices), (n) => Effect.map(n.get(), (state) => state.spoken)));
  const askReadAloud = (actor: "Person" | "Host") => runtime.runPromiseExit(Effect.flatMap(Effect.service(Notices), (n) => n.send({ type: "readAloud" }, sentBy(actor))));

  await expect.element(page.getByRole("status").filter({ hasText: "Add your email" })).toBeVisible();
  expect(Exit.isFailure(await askReadAloud("Host"))).toBe(true);
  expect(await readSpoken()).toBe(0);
  expect(Exit.isSuccess(await askReadAloud("Person"))).toBe(true);
  expect(await readSpoken()).toBe(1);

  await notices((host) => host.raise({ source: "Files", offer: "NoOffer", subject: "Saved to Files" }));
  await expect.element(page.getByRole("status").filter({ hasText: "Saved to Files" })).toBeVisible();
  expect(Exit.isSuccess(await askReadAloud("Person"))).toBe(true);
  expect(await readSpoken()).toBe(2);

  await act(() => userEvent.click(page.getByRole("status").filter({ hasText: "Saved to Files" }).getByRole("button", { name: "Close" })));
  await expect.element(page.getByRole("status").filter({ hasText: "Add your email" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("status").filter({ hasText: "Add your email" }).getByRole("button", { name: "Close" })));
  await expect.element(page.getByRole("status")).not.toBeInTheDocument();
  expect(Exit.isFailure(await askReadAloud("Person"))).toBe(true);
  expect(await readSpoken()).toBe(2);

  const evidence = await commands.qaProbes({
    kind: "collect",
    storyId: 'spec/app/notices.md, "Story: Hear a notice when I ask"',
    checkOverflow: true,
  });
  expect(evidence?.pageErrors).toEqual([]);
  expect(evidence?.consoleErrors).toEqual([]);
  expect(evidence?.failedRequests).toEqual([]);
  expect(evidence?.overflowFindings.filter((item) => item.kind === "document-overflow")).toEqual([]);
});
