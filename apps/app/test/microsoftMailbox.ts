// spec/app/accounts.md, "Outlook’s access is asked for, used and erased by the tablet’s own code outside the page"; spec/app/email.md, "Only the current approved draft may dispatch and an unknown send cannot retry"
import type { GraphRequest, MicrosoftPlugin } from "../src/microsoftPlugin.ts";

type Row = Record<string, unknown> & { readonly id: string };
type Reply = { readonly status: number; readonly body: string; readonly retryAfter?: number };
type Fault = { readonly method: string; readonly path: RegExp; readonly status: number; readonly saved?: boolean; readonly retryAfter?: number };

const folders: Readonly<Record<string, string>> = { inbox: "folder-inbox", sentitems: "folder-sent", drafts: "folder-drafts", deleteditems: "folder-deleted" };
const allowedPath = /^me(?:\/[A-Za-z0-9_=-]{1,512})+$/;
const text = (value: unknown) => typeof value === "string" ? value : "";
const list = (value: unknown): readonly unknown[] => Array.isArray(value) ? value : [];
const record = (value: unknown): Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value) ? { ...value } : {};
const json = (status: number, body: unknown = undefined): Reply => ({ status, body: body === undefined ? "" : JSON.stringify(body) });

export function microsoftMailbox(address: string) {
  const messages = new Map<string, Row>();
  const attachments = new Map<string, Row[]>();
  const events = new Map<string, Row>();
  const made = new Map<string, string>();
  const requests: GraphRequest[] = [];
  const faults: Fault[] = [];
  const forgotten: string[] = [];
  const kept: string[][] = [];
  const access = new Set<string>();
  const held = { sequence: 0, sent: 0, signedOut: false, heard: Promise.resolve(), answer: { kind: "allowed", address, granted: { mail: true, calendar: true, contacts: true } } as unknown };
  const next = (kind: string) => `${kind}${String(++held.sequence).padStart(48, "0")}==`;
  const version = () => `key${String(++held.sequence)}`;

  function holdAnswer() {
    const { promise, resolve } = Promise.withResolvers<void>();
    held.heard = promise;
    return () => { held.heard = Promise.resolve(); resolve(); };
  }

  function put(into: Map<string, Row>, row: Row) {
    const saved = { ...row, changeKey: version() };
    into.set(row.id, { ...saved, "@odata.etag": `W/"${saved.changeKey}"` });
    return into.get(row.id);
  }
  function receive(input: { readonly subject: string; readonly body: string; readonly from?: string; readonly folder?: keyof typeof folders }) {
    const id = next("message");
    put(messages, {
      id, subject: input.subject, from: { emailAddress: { name: "", address: input.from ?? "pat@grace.test" } }, toRecipients: [{ emailAddress: { address } }],
      receivedDateTime: "2026-12-20T15:00:00Z", isRead: false, isDraft: false, bodyPreview: input.body.slice(0, 80), body: { contentType: "text", content: input.body },
      parentFolderId: folders[input.folder ?? "inbox"], internetMessageId: `<${id}@grace.test>`,
    });
    return id;
  }
  const matches = (row: Row, filter: string) => {
    const wanted = /ep\/id eq '([^']+)' and ep\/value eq '([^']+)'/.exec(filter);
    return !wanted || list(row.singleValueExtendedProperties).some((p) => record(p).id === wanted[1] && record(p).value === wanted[2]);
  };

  function message(request: GraphRequest, id: string, action: string, part: string | undefined): Reply {
    const row = messages.get(id);
    if (!row) return json(404);
    const files = attachments.get(id) ?? [];
    if (action === "attachments") {
      if (request.method === "POST") {
        const file = { ...record(request.body), id: next("file") };
        attachments.set(id, [...files, file]);
        return json(201, file);
      }
      if (request.method === "DELETE") {
        attachments.set(id, files.filter((file) => file.id !== part));
        return json(204);
      }
      const one = files.find((file) => file.id === part);
      return part === undefined ? json(200, { value: files.map(({ id: at, name, contentType }) => ({ id: at, name, contentType, size: 9 })) }) : one ? json(200, one) : json(404);
    }
    if (action === "send") {
      if (row.isDraft !== true) return json(400);
      held.sent += 1;
      put(messages, { ...row, isDraft: false, parentFolderId: folders.sentitems, receivedDateTime: "2026-12-21T15:00:00Z" });
      return json(202);
    }
    if (action === "createReply") return json(201, put(messages, { id: next("message"), isDraft: true, parentFolderId: folders.drafts, subject: `RE: ${text(row.subject)}`, body: { contentType: "html", content: "quoted" }, singleValueExtendedProperties: [{ id: "String 0x1042", value: text(row.internetMessageId) }] }));
    if (action === "move") return json(201, put(messages, { ...row, parentFolderId: folders[text(record(request.body).destinationId)] }));
    if (action === "permanentDelete" || request.method === "DELETE") {
      messages.delete(id);
      return json(204);
    }
    if (request.method === "PATCH") return json(200, put(messages, { ...row, ...record(request.body) }));
    return json(200, row);
  }

  function event(request: GraphRequest, id: string): Reply {
    const row = events.get(id);
    if (!row) return json(404);
    if (request.method === "GET") return json(200, row);
    if (request.version !== row["@odata.etag"]) return json(412);
    if (request.method === "PATCH") return json(200, put(events, { ...row, ...record(request.body) }));
    events.delete(id);
    return json(204);
  }

  function answer(request: GraphRequest): Reply {
    const { method, path, query = {} } = request;
    const folder = /^me\/mailFolders\/(\w+)(\/messages)?$/.exec(path);
    if (folder) {
      const id = folders[folder[1] ?? ""];
      if (!folder[2]) return json(200, { id });
      const words = text(query.$search).replaceAll("\"", "").toLowerCase();
      const found = [...messages.values()].filter((row) => row.parentFolderId === id && matches(row, text(query.$filter)) && text(row.subject).toLowerCase().includes(words));
      return json(200, { value: found.toReversed() });
    }
    if (path === "me/messages" && method === "POST")
      return json(201, put(messages, { from: { emailAddress: { address } }, receivedDateTime: "2026-12-21T15:00:00Z", ...record(request.body), id: next("message"), isDraft: true, parentFolderId: folders.drafts }));
    const one = /^me\/messages\/([^/]+)(?:\/(\w+)(?:\/([^/]+))?)?$/.exec(path);
    if (one) return message(request, one[1] ?? "", one[2] ?? "", one[3]);
    if (path === "me/contacts") return json(200, { value: [{ displayName: "Pat Lee", emailAddresses: [{ address: "pat@grace.test" }] }] });
    if (path === "me/calendarView" || (path === "me/events" && method === "GET")) return json(200, { value: [...events.values()].filter((row) => matches(row, text(query.$filter))) });
    if (path === "me/events") {
      const input = record(request.body);
      const key = text(input.transactionId);
      const before = events.get(made.get(key) ?? "");
      if (before) return json(409);
      const saved = put(events, { ...input, id: next("event") });
      if (saved) made.set(key, saved.id);
      return json(201, saved);
    }
    return event(request, path.slice("me/events/".length));
  }

  const plugin: MicrosoftPlugin = {
    beginMailSignIn: async () => {
      const answer = held.answer;
      if (record(answer).kind === "allowed") access.add(text(record(answer).address));
      await held.heard;
      return answer;
    },
    cancelMailSignIn: () => Promise.resolve(),
    forgetMail: (input) => { forgotten.push(input.address); access.delete(input.address.toLowerCase()); return Promise.resolve(); },
    keepOnlyMail: ({ addresses }) => { kept.push([...addresses]); for (const one of access) if (!addresses.some((a) => a.toLowerCase() === one)) access.delete(one); return Promise.resolve(); },
    mailRequest: ({ address: _account, ...request }) => {
      if (!allowedPath.test(request.path)) return Promise.reject(new Error("This email request is not allowed"));
      requests.push(request);
      if (held.signedOut) return Promise.resolve(json(401));
      const at = faults.findIndex((fault) => fault.method === request.method && fault.path.test(request.path));
      if (at < 0) return Promise.resolve(answer(request));
      const [fault] = faults.splice(at, 1);
      if (fault?.saved) answer(request);
      if (fault === undefined || fault.status === 0) return Promise.reject(new Error("unreachable"));
      return Promise.resolve({ status: fault.status, body: "", retryAfter: fault.retryAfter ?? 0 });
    },
  };
  return { plugin, receive, messages, attachments, events, requests, faults, forgotten, kept, access, held, holdAnswer };
}
