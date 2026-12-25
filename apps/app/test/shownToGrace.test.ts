// @vitest-environment happy-dom
// spec/app/files.md, "Story: Show Grace a photo or a paper"
import { Effect, ManagedRuntime, SubscriptionRef } from "effect";
import { expect, it, onTestFinished, vi } from "vitest";
import { attachedFullLine, emptyFile, type SavedFile, stayLine } from "../gen/app__files.ts";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import type { EmbeddedAgent } from "../src/agentPlugin.ts";
import { application } from "../src/app.vibe";
import { Attachments } from "../src/attachments.vibe";
import { Conversation } from "../src/conversation.vibe";
import type { FilesPort } from "../src/filesPlugin.ts";
import { AccountActions } from "../src/graceAccount.vibe";

const saved = (n: number, name: string, kind: "photo" | "pdf", pages: number) =>
  ({ id: `${String(n).repeat(8)}-1111-4111-8111-111111111111`, name, kind, pages, savedAt: Date.UTC(2026, 11, n) });
const bill = saved(1, "Riverside Electric.pdf", "pdf", 2);
const letter = saved(2, "Clinic letter.pdf", "pdf", 1);
const roses = saved(3, "Roses.jpg", "photo", 0);
const scan = saved(9, "Scanned paper.pdf", "pdf", 1);
const words: Record<string, string> = {
  [`${bill.id}:1`]: "Riverside Electric. Account number 4400 1234 5678 9012 Policy AB-33019977 Statement December 1, 2026. Amount due $68.40 by December 28. Questions? 1-800-555-0142",
  [`${bill.id}:2`]: "How to read your meter.",
  [`${letter.id}:1`]: "Your diagnosis is type 2 diabetes. Start metformin 500 mg twice daily.",
};
const at = ({ id, name, kind, pages }: typeof bill): SavedFile => ({ ...emptyFile, id, name, kind: kind === "photo" ? "Photo" : "Pdf", pages });
const soon = <T>(read: () => T) => expect.poll(read, { timeout: 20_000, interval: 10 });

async function tablet(readsPictures?: boolean) {
  let kept = [bill, letter, roses, scan];
  let opened = 0;
  const copies: string[] = [];
  const unused = () => Promise.reject(new Error("unused"));
  const files: FilesPort = {
    open: () => Promise.resolve({ lease: `22222222-2222-4222-8222-${String(++opened).padStart(12, "0")}` }),
    close: () => Promise.resolve(),
    list: () => Promise.resolve({ entries: kept, damaged: 0 }),
    preview: ({ id, page }) => Promise.resolve({ id, page, image: "data:image/jpeg;base64,/9j/4Q==" }),
    content: unused, saveAttachments: unused, remove: unused, restore: unused, forget: unused,
    pageText: ({ id, page }) => kept.some((file) => file.id === id) ? Promise.resolve({ id, page, text: words[`${id}:${page}`] ?? "" }) : unused(),
    sendingCopy: ({ id, page }) => { copies.push(id); return Promise.resolve({ id, page, longest: 2048, data: "/9j/3Q==" }); },
  };
  const listeners = new Map<string, (input: unknown) => void>();
  const bodies: unknown[] = [];
  const agent: EmbeddedAgent = {
    getStatus: () => Promise.resolve({ state: "running", ...(readsPictures === undefined ? {} : { readsPictures }) }),
    request: ({ path }) => Promise.resolve(path === "/api/conversations" ? { status: 201, data: { conversation: { id: "conversation-1", roomId: "room-1" } } } : { status: 200, data: { enabled: false, loaded: false } }),
    requestStream: ({ id, body }) => {
      bodies.push(body);
      listeners.get("streamData")?.({ id, data: JSON.stringify({ type: "done", fullText: JSON.stringify({ text: "It is from Riverside Electric.", actions: [], isQuestion: false, answers: [] }) }) });
      listeners.get("streamEnd")?.({ id, status: 200 });
      return Promise.resolve({ id });
    },
    abort: () => Promise.resolve({ aborted: true }),
    addListener: (event, listener) => { listeners.set(event, listener); return Promise.resolve({ remove: () => Promise.resolve() }); },
  };
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    const { pathname } = new URL(input instanceof Request ? input.url : String(input), location.href);
    return Promise.resolve(pathname === "/api/auth/session" ? Response.json({ account: { id: "margaret", email: null } }) : new Response(null, { status: 404 }));
  });
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, files, agent }));
  onTestFinished(async () => {
    await runtime.dispose();
    localStorage.clear();
    vi.unstubAllGlobals();
  });
  const send = (event: Parameters<Workspaces["Service"]["send"]>[0], by: "Host" | "Person") => runtime.runPromise(Effect.flatMap(Workspaces, (workspace) => workspace.send(event, sentBy(by))));
  const conversation = () => runtime.runSync(Effect.flatMap(Workspaces, (workspace) => workspace.get())).assistant.conversation;
  await runtime.runPromise(Effect.flatMap(AccountActions, (account) => account.run({ kind: "refresh" })));
  await send({ type: "setAvailability", availability: { connection: "Online", reasoning: true, microphone: false, observation: false } }, "Host");
  await send({ type: "openGrace" }, "Person");
  await soon(() => conversation().turn).toBe("Ready");
  const attachments = runtime.runSync(Effect.service(Attachments));
  return {
    bodies, copies, send,
    forget: (id: string) => { kept = kept.filter((file) => file.id !== id); },
    give: (file: typeof bill, page: number) => runtime.runPromise(attachments.give(at(file), page)),
    takeBack: (file: typeof bill, page: number) => {
      const item = tray().items.find((one) => one.file === file.id && one.page === page);
      return item === undefined ? undefined : runtime.runPromise(attachments.takeBack(item));
    },
    tray,
    mayShowPictures: () => runtime.runPromise(attachments.mayShowPictures()),
    ask: async (text: string) => {
      const turns = bodies.length;
      await send({ type: "interact", input: { tag: "TypeIntoChat" } }, "Person");
      await send({ type: "interact", input: { tag: "EditDraft", text } }, "Person");
      await runtime.runPromise(Effect.flatMap(Conversation, (talk) => talk.say({ tag: "SendDraft", revision: conversation().draftRevision })));
      await soon(() => bodies.length).toBe(turns + 1);
      await soon(() => conversation().turn).not.toBe("Thinking");
      return JSON.stringify(bodies.at(-1));
    },
  };
  function tray() { return runtime.runSync(SubscriptionRef.get(attachments.state)); }
}

it('Only the page she attached goes with her question, as words without her account number, until she takes it out (spec/app/files.md, "Story: Show Grace a photo or a paper")', async () => {
  const grace = await tablet();
  expect(await grace.ask("Good morning")).not.toContain("Riverside");
  expect(await grace.give(bill, 1)).toBe(true);
  expect(grace.tray().items.map(({ name, page }) => [name, page])).toEqual([["Riverside Electric.pdf", 1]]);
  const asked = await grace.ask("What do I owe?");
  expect(asked).toContain("Policy …9977 Statement December 1, 2026. Amount due $68.40 by December 28. Questions? 1-800-555-0142");
  expect(asked).not.toContain("read your meter");
  expect(asked).not.toMatch(/4400|1234|5678|3301/u);
  expect(asked).not.toContain('"images"');
  expect(await grace.ask("And when?")).toContain("Amount due $68.40");
  await grace.takeBack(bill, 1);
  expect(grace.tray().items).toEqual([]);
  expect(await grace.ask("Thank you")).not.toContain("Amount due");
  await grace.give(bill, 2);
  await grace.send({ type: "closeGrace" }, "Person");
  await soon(() => grace.tray().items.length).toBe(0);
});

// spec/app/files.md, "Words about her health stay on the tablet, and a picture goes only to a Grace who can see pictures"
it('A page about her health and a picture Grace cannot see stay on the tablet, and she is told (spec/app/files.md, "Story: Show Grace a photo or a paper")', async () => {
  const grace = await tablet();
  expect(await grace.give(letter, 1)).toBe(false);
  expect(grace.tray()).toMatchObject({ items: [], line: stayLine("StaysAboutHealth", "Pdf") });
  expect(await grace.mayShowPictures()).toBe(false);
  expect(await grace.give(roses, 0)).toBe(false);
  expect(grace.tray()).toMatchObject({ items: [], line: stayLine("StaysPicture", "Photo") });
  expect(await grace.ask("What is in my letter?")).not.toMatch(/diabetes|metformin|Clinic letter|Roses/u);
  expect(grace.copies).toEqual([]);
});

// spec/app/files.md, "A picture leaves the tablet only as a smaller copy without its location"
it('A Grace who can see pictures is sent only the smaller copy, and a file deleted meanwhile is not sent (spec/app/files.md, "Story: Show Grace a photo or a paper")', async () => {
  const grace = await tablet(true);
  await soon(() => grace.mayShowPictures()).toBe(true);
  expect(await grace.give(roses, 0)).toBe(true);
  expect(await grace.give(bill, 1)).toBe(true);
  expect(await grace.give(scan, 1)).toBe(true);
  expect(grace.tray().pictures.map(({ name }) => name)).toEqual(["Roses.jpg", "Scanned paper.pdf"]);
  await grace.takeBack(scan, 1);
  expect(grace.tray().pictures.map(({ name }) => name)).toEqual(["Roses.jpg"]);
  await grace.ask("What flowers are these?");
  expect(grace.bodies.at(-1)).toMatchObject({ images: [{ data: "/9j/3Q==", mimeType: "image/jpeg", name: "picture-1.jpg" }] });
  expect(grace.copies).toEqual([roses.id]);
  grace.forget(bill.id);
  expect(await grace.ask("What do I owe?")).toContain("could not read");
  expect(grace.tray()).toMatchObject({ items: [{ name: "Roses.jpg" }], line: stayLine("StaysUnread", "Pdf") });
  for (const page of [1, 2, 3]) expect(await grace.give(saved(page + 3, `Photo ${page}.jpg`, "photo", 0), 0)).toBe(true);
  expect(await grace.give(saved(8, "Fifth.jpg", "photo", 0), 0)).toBe(false);
  expect(grace.tray().line).toBe(attachedFullLine);
});
