// spec/app/notices.md, "Story: See one message at a time, in the order things happened"; spec/app/notices.md, "A toast leaves after 10 seconds, sooner when she closes it or acts, or when the next waits"; spec/app/notices.md, "Coming back online is told once, if nothing else is showing"; spec/app/notices.md, "The notice that shows is the one that ranks first"; spec/app/notices.md, "No notice shows over a commitment review or a website's question"; spec/app/notices.md, "Story: Hear a notice when I ask"
import { sentBy } from "../src/actors.auth.vibe";
import { Effect, Exit, ManagedRuntime, Stream } from "effect";
import { act } from "react";
import { beforeAll, describe, expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Notices } from "../gen/app__notices.effect.vibe";
import { type Event as ProposalEvent, Machine as Proposals, addVisit } from "../gen/app__proposal.effect.vibe";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { application } from "../src/app.vibe";
import { NoticeHost, type Reply } from "../src/notices.vibe";
import { mockNetworkReach, mount, signInToGrace, startQaProbes, tabletView } from "./screen.tsx";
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
    // spec/app/notices.md, "One notice says what needs her, a reminder first, and leaves after 10 seconds"
    const addEmail = page.getByRole("status").filter({ hasText: "Add your email" });
    await expect.element(addEmail).toBeVisible();
    await act(() => userEvent.click(addEmail.getByRole("button", { name: "Close" })));
    await expect.element(addEmail).not.toBeInTheDocument();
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
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    reminders: {
      enableManagedReminders: () => Promise.resolve(),
      managedDue: () => Promise.resolve({ reminders: entries }),
      openManagedDue: ({ id: selected }) => { actions.push("open:" + selected); return Promise.resolve(); },
      dismissManagedDue: ({ id: selected }) => {
        actions.push("dismiss:" + selected);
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
  // spec/app/notices.md, "A reminder leaves when the calendar says it is no longer due, and comes back when it is due again"
  await click("Close");
  await expect.element(notice).not.toBeInTheDocument();
  await click("Home");
  await expect.element(notice).not.toBeInTheDocument();
  expect(actions).toEqual([]);
  entries = [];
  await act(() => Promise.resolve(changed?.()));
  const due = () => runtime.runPromise(Effect.flatMap(Effect.service(Notices), (n) => Effect.map(n.get(), (x) => x.reminders.length)));
  await expect.poll(due).toBe(0);
  entries = reminders;
  await act(() => Promise.resolve(changed?.()));
  await expect.element(notice).toBeVisible();
  await click("See details");
  await expect.poll(() => actions).toEqual(["open:" + id]);
  await expect.element(notice).not.toBeInTheDocument();
});

it("Hear a notice only when asked", async () => {
  const verifyQa = await startQaProbes('spec/app/notices.md, "Story: Hear a notice when I ask"');
  const runtime = ManagedRuntime.make(application(undefined));
  const view = tabletView(runtime);
  onTestFinished(() => view.dispose());
  await view.render();
  const notices = (use: (host: NoticeHost["Service"]) => Effect.Effect<unknown, unknown>) => runtime.runPromise(Effect.flatMap(Effect.service(NoticeHost), use));
  const readSpoken = () => runtime.runPromise(Effect.flatMap(Effect.service(Notices), (n) => Effect.map(n.get(), (state) => state.spoken)));
  const askReadAloud = (actor: "Person" | "Host") => runtime.runPromiseExit(Effect.flatMap(Effect.service(Notices), (n) => n.receive({ type: "readAloud" }, sentBy(actor))));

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

  await verifyQa();
});

it('Needs keep a home (spec/app/notices.md, "One notice says what needs her, a reminder first, and leaves after 10 seconds")', async () => {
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
