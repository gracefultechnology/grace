// spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"; spec/shared/calling.md, "Story: Call someone from the tablet"
import { Effect, ManagedRuntime } from "effect";
import { act } from "react";
import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import type { CareAction } from "../src/reply.schema.ts";
import { ReplyControls } from "../src/replyControls.vibe";
import { setTabletOnline } from "./careFixtures.ts";
import type { fakeEnclave } from "./fakeEnclave.ts";
import { mount } from "./screen.tsx";

export async function mountOnline(options?: Parameters<typeof application>[2]) {
  const runtime = ManagedRuntime.make(application(undefined, undefined, options));
  await mount(runtime);
  await setTabletOnline(runtime, true);
  return runtime;
}

export async function openHomeApp(pageNumber: number, cardPattern: RegExp, regionName: string) {
  await act(() => userEvent.click(page.getByRole("button", { name: `Page ${pageNumber}`, exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: cardPattern })));
  await expect.element(page.getByRole("region", { name: regionName, exact: true })).toBeVisible();
}

export async function addSampleGroceryCartAndReview() {
  await expect.element(page.getByRole("button", { name: "Add 2% Reduced Fat Milk" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Add 2% Reduced Fat Milk" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Add Oven-Roasted Turkey Breast" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Add Artisan Sourdough Bread" })));
  await act(() => userEvent.click(page.getByRole("button", { name: /Review & quote/ })));
}

export async function placeQuotedGroceryOrder(enclave: ReturnType<typeof fakeEnclave>) {
  await expect.element(page.getByRole("button", { name: /^Place order · \$/ })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /^Place order · \$/ })));
  await expect.element(page.getByText("Your orders")).toBeVisible();
  expect(enclave.requests.some((r) => r.path === "/api/product/enclave/concierge/grocery" && r.body.includes('"submitMealMeOrder"'))).toBe(true);
}

export async function sendGraceDraftAndRespond(
  runtime: ManagedRuntime.ManagedRuntime<Workspaces, never>,
  draftText: string,
  responseText: string,
) {
  await act(() =>
    runtime.runPromise(
      Effect.gen(function* () {
        const machine = yield* Workspaces;
        yield* machine.send({ type: "openGrace" }, sentBy("Person"));
        yield* machine.send({ type: "interact", input: { tag: "TypeIntoChat" } }, sentBy("Person"));
        yield* machine.send({ type: "interact", input: { tag: "EditDraft", text: draftText } }, sentBy("Person"));
        const drafted = yield* machine.get();
        yield* machine.send({ type: "interact", input: { tag: "SendDraft", revision: drafted.assistant.conversation.draftRevision } }, sentBy("Person"));
        const thinking = yield* machine.get();
        yield* machine.send(
          {
            type: "interact",
            input: { tag: "Respond", token: thinking.assistant.conversation.generation, text: responseText, isQuestion: false, answers: [], audible: false },
          },
          sentBy("Host"),
        );
      }),
    ),
  );
}

export async function offerCareReplyControls(
  runtime: ManagedRuntime.ManagedRuntime<Workspaces | ReplyControls, never>,
  actions: readonly CareAction[],
) {
  return act(() =>
    runtime.runPromise(
      Effect.gen(function* () {
        const controls = yield* ReplyControls;
        const machine = yield* Workspaces;
        const scene = yield* controls.capture();
        const response = yield* machine.get();
        yield* controls.offer(scene, response, actions);
        return yield* controls.get();
      }),
    ),
  );
}
