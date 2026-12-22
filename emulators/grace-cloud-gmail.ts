import type { ServerResponse } from "node:http";
import {
  asBoolean,
  asRecord,
  asString,
  asStringArray,
  sendHtml,
  sendRedirect,
  type ParsedRequest,
} from "vibestack/emulate";
import {
  buildInboxCapabilities,
  buildRfc822RawBase64Url,
  countPdfPages,
  extractAddressAndBodyFields,
  gmailJsonToFullView,
  googleApiCall,
  replyDispatchedInboxOperation,
  replyFilteredContacts,
  replyObservedInboxOperation,
  replyPreparedInboxOperation,
  SUPPORTED_ATTACHMENT_MIMES,
  type GmailFullView,
  type WireAttachmentView,
} from "./grace-cloud-google-http.ts";
import {
  GOOGLE_SCOPES,
  issueSessionPair,
  jsonReply,
  makeUuid,
  resolveGoogleAuthOrigin,
  resolveSession,
  sessionAndRefreshCookies,
  settleConnection,
  sha256Hex,
  type GraceCloudEmulatorOptions,
  type GraceCloudEmulatorState,
  type GraceCloudSession,
} from "./grace-cloud-types.ts";
import { requestOrigin } from "./shared.ts";

const FOLDER_TO_LABEL: Readonly<Record<string, string>> = {
  inbox: "INBOX",
  sent: "SENT",
  drafts: "DRAFT",
  trash: "TRASH",
};

function requireConnectedGoogle(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
): GraceCloudSession | undefined {
  const session = resolveSession(req, state);
  if (!session) {
    jsonReply(req, res, 401, { error: "unauthorized" });
    return undefined;
  }
  if (!state.googleConnected) {
    jsonReply(req, res, 409, { error: "Reconnect Google to keep using Gmail.", code: "reauth_required" });
    return undefined;
  }
  return session;
}

async function fetchHydratedMessages(
  req: ParsedRequest,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
  query: URLSearchParams,
): Promise<{ readonly items: GmailFullView[]; readonly nextPageToken: string | null } | { readonly errorStatus: number }> {
  const listed = await googleApiCall(req, state, options, "GET", `/gmail/v1/users/me/messages?${query.toString()}`);
  if (!listed.ok) return { errorStatus: listed.status };
  const listRec = asRecord(listed.data);
  const refs = Array.isArray(listRec?.messages) ? listRec.messages : [];
  const items: GmailFullView[] = [];
  for (const ref of refs) {
    const id = asString(asRecord(ref)?.id);
    if (!id) continue;
    const detail = await googleApiCall(
      req,
      state,
      options,
      "GET",
      `/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`,
    );
    if (!detail.ok) continue;
    const view = gmailJsonToFullView(detail.data);
    if (view) items.push(view);
  }
  return { items, nextPageToken: asString(listRec?.nextPageToken) ?? null };
}

async function fetchProfileHistoryId(
  req: ParsedRequest,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<string | undefined> {
  const profile = await googleApiCall(req, state, options, "GET", "/gmail/v1/users/me/profile?fields=historyId");
  if (!profile.ok) return undefined;
  return asString(asRecord(profile.data)?.historyId);
}

async function handleGoogleConnectionRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {
  const body = asRecord(req.body);

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/status") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    jsonReply(req, res, 200, {
      accountId: session.accountId,
      provider: "google",
      side: "owner",
      mode: "cloud_managed",
      configured: true,
      connected: state.googleConnected,
      reason: state.googleConnected ? "connected" : "disconnected",
      identity: state.googleConnected
        ? { id: state.googleGrantId, email: state.googleEmail, name: session.displayName, avatarUrl: null }
        : null,
      grantedCapabilities: state.googleConnected ? [...state.googleCapabilities] : [],
      grantedScopes: state.googleConnected ? [...GOOGLE_SCOPES] : [],
      expiresAt: null,
      hasRefreshToken: state.googleConnected,
      connectionId: state.googleConnected ? state.googleGrantId : null,
      linkedAt: null,
      lastUsedAt: null,
    });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/accounts") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    const side = req.query.side?.trim().toUpperCase();
    if (side && !["OWNER", "AGENT", "TEAM"].includes(side)) {
      jsonReply(req, res, 400, { error: "side must be OWNER, AGENT, or TEAM." });
      return true;
    }
    const list =
      state.googleConnected && (!side || side === "OWNER")
        ? [
            {
              provider: "google",
              side: "OWNER",
              mode: "cloud_managed",
              configured: true,
              connected: true,
              reason: "connected",
              identity: { id: state.googleGrantId, email: state.googleEmail, name: session.displayName, avatarUrl: null },
              grantedCapabilities: [...state.googleCapabilities],
              grantedScopes: [...GOOGLE_SCOPES],
              expiresAt: null,
              hasRefreshToken: true,
              connectionId: state.googleGrantId,
              linkedAt: null,
              lastUsedAt: null,
            },
          ]
        : [];
    jsonReply(req, res, 200, list);
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/connect/initiate") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    state.seq += 1;
    const oauthState = makeUuid(state.seq);
    const expectedEmail = asString(body?.expectedEmail) ?? state.googleEmail;
    state.googleOauthStates[oauthState] = { accountId: session.accountId, expectedEmail };
    const redirectUri = `${requestOrigin(req)}/api/v1/eliza/google/connect/callback`;
    const params = new URLSearchParams({
      response_type: "code",
      client_id: "grace-cloud-emu",
      redirect_uri: redirectUri,
      scope: GOOGLE_SCOPES.join(" "),
      state: oauthState,
      access_type: "offline",
      prompt: "consent",
      ...(expectedEmail ? { login_hint: expectedEmail } : {}),
    });
    const googleAuthBase = resolveGoogleAuthOrigin(options);
    jsonReply(req, res, 200, {
      authorizeUrl: `${googleAuthBase}/o/oauth2/v2/auth?${params.toString()}`,
      state: oauthState,
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/connect/native") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    state.googleConnected = true;
    state.googleAccessToken = undefined;
    if (options.googleOrigin) {
      await googleApiCall(req, state, options, "GET", "/gmail/v1/users/me/profile?fields=historyId");
    }
    jsonReply(req, res, 200, {
      connected: true,
      connectionId: state.googleGrantId,
      email: state.googleEmail,
    });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/connect/callback") {
    const code = req.query.code ?? "";
    const oauthState = req.query.state ?? "";
    const saved = state.googleOauthStates[oauthState];
    if (!saved || (saved.sessionId && state.connectionSessions[saved.sessionId]?.status !== "pending")) {
      jsonReply(req, res, 409, { error: "session_closed" });
      return true;
    }
    delete state.googleOauthStates[oauthState];
    let token: string | undefined;
    let email: string | undefined;
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    if (options.googleOrigin && code) {
      const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
      if (req.explicitNamespace) headers["x-vibestack-namespace"] = req.explicitNamespace;
      const tokenRes = await fetchImpl(`${options.googleOrigin}/token`, {
        method: "POST",
        headers,
        body: new URLSearchParams({
          code,
          grant_type: "authorization_code",
          client_id: "grace-cloud-emu",
          redirect_uri: `${requestOrigin(req)}/api/v1/eliza/google/connect/callback`,
        }).toString(),
      });
      if (tokenRes.ok) {
        const tokenJson = asRecord(await tokenRes.json());
        const accessToken = asString(tokenJson?.access_token);
        if (accessToken) {
          token = accessToken;
          const infoRes = await fetchImpl(`${options.googleOrigin}/v1/userinfo`, {
            headers: { authorization: `Bearer ${accessToken}` },
          });
          if (infoRes.ok) {
            const info = asRecord(await infoRes.json());
            email = asString(info?.email);
          }
        }
      }
    }
    if (!token || !email || req.query.error) {
      if (saved.sessionId) settleConnection(state, saved.sessionId, "refused");
      jsonReply(req, res, 400, { error: "google_consent_failed" });
      return true;
    }
    if (saved.sessionId && !settleConnection(state, saved.sessionId, "allowed", email)) {
      jsonReply(req, res, 409, { error: "session_closed" });
      return true;
    }
    state.googleAccessToken = token;
    state.googleEmail = email;
    state.googleConnected = true;
    if (saved.passwordBackup || saved.webSignIn) {
      const { session, refresh } = issueSessionPair(state, state.googleEmail, {
        accountId: saved.accountId,
        displayName: "Grace Member",
      });
      const webOrigin = (options.webOrigin ?? requestOrigin(req)).replace(/\/+$/, "");
      res.setHeader("set-cookie", sessionAndRefreshCookies(req, session.token, refresh.token));
      const destination = saved.passwordBackup
        ? `${webOrigin}/android/passwords/approve?resume=google`
        : `${webOrigin}/`;
      sendRedirect(res, destination);
      return true;
    }
    if ((req.headers.accept ?? "").includes("text/html")) {
      sendHtml(res, 200, "<!doctype html><title>Google connected</title><p>You can go back to Grace.</p>");
      return true;
    }
    jsonReply(req, res, 200, { ok: true, connected: true, email: state.googleEmail, connectionId: state.googleGrantId });
    return true;
  }

  const endedGrant = req.method === "DELETE" ? /^\/api\/v1\/eliza\/google\/accounts\/([^/]+)$/.exec(req.pathname)?.[1] : undefined;
  if (endedGrant !== undefined || (req.method === "POST" && req.pathname === "/api/v1/eliza/google/disconnect")) {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    if (endedGrant !== undefined && (!state.googleConnected || state.googleGrantId !== decodeURIComponent(endedGrant))) {
      jsonReply(req, res, 404, { error: "Connection not found" });
      return true;
    }
    if (options.googleOrigin && state.googleAccessToken) {
      const fetchImpl = options.fetchImpl ?? globalThis.fetch;
      await fetchImpl(`${options.googleOrigin}/revoke`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: state.googleAccessToken }).toString(),
      }).catch(() => undefined);
    }
    state.googleAccessToken = undefined;
    state.googleConnected = false;
    state.calendarReminders = {};
    state.calendarIdempotency = {};
    jsonReply(req, res, 200, { ok: true, connected: false });
    return true;
  }

  return false;
}

async function fetchListedWithHistory(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
  query: URLSearchParams,
): Promise<{ readonly mailboxHistoryId: string; readonly items: GmailFullView[]; readonly nextPageToken: string | null } | undefined> {
  const [mailboxHistoryId, fetched] = await Promise.all([
    fetchProfileHistoryId(req, state, options),
    fetchHydratedMessages(req, state, options, query),
  ]);
  if ("errorStatus" in fetched) {
    jsonReply(req, res, 502, { error: "Google request failed." });
    return undefined;
  }
  return { mailboxHistoryId: mailboxHistoryId ?? "100", items: fetched.items, nextPageToken: fetched.nextPageToken };
}

async function handleGmailListReadRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {
  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/gmail/triage") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const folder = req.query.folder && FOLDER_TO_LABEL[req.query.folder] ? req.query.folder : "inbox";
    const label = FOLDER_TO_LABEL[folder] ?? "INBOX";
    const q = (req.query.q ?? "").trim();
    const maxResults = req.query.maxResults ?? "20";
    const query = new URLSearchParams({ maxResults, labelIds: label });
    if (label === "TRASH") query.set("includeSpamTrash", "true");
    if (q !== "") query.set("q", q);
    if (req.query.pageToken) query.set("pageToken", req.query.pageToken);
    const listed = await fetchListedWithHistory(req, res, state, options, query);
    if (!listed) return true;
    let counts: { readonly inboxUnread: number; readonly drafts: number } | undefined;
    if (req.query.counts === "1") {
      const [inboxRes, draftRes] = await Promise.all([
        googleApiCall(req, state, options, "GET", "/gmail/v1/users/me/labels/INBOX"),
        googleApiCall(req, state, options, "GET", "/gmail/v1/users/me/labels/DRAFT"),
      ]);
      const inboxRec = asRecord(inboxRes.data);
      const draftRec = asRecord(draftRes.data);
      counts = {
        inboxUnread: typeof inboxRec?.messagesUnread === "number" ? inboxRec.messagesUnread : 0,
        drafts: typeof draftRec?.messagesTotal === "number" ? draftRec.messagesTotal : 0,
      };
    }
    jsonReply(req, res, 200, {
      accountId: session.accountId,
      folder,
      q,
      messages: listed.items.map((item) => item.message),
      nextPageToken: listed.nextPageToken,
      ...(counts ? { counts } : {}),
      mailboxHistoryId: listed.mailboxHistoryId,
      syncedAt: new Date().toISOString(),
    });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/gmail/search") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const rawQuery = (req.query.query ?? req.query.q ?? "").trim();
    if (!rawQuery) {
      jsonReply(req, res, 400, { error: "query is required." });
      return true;
    }
    const maxResults = req.query.maxResults ?? "20";
    const includeSpamTrash = /\bin:(?:trash|spam|anywhere)\b/i.test(rawQuery);
    const query = new URLSearchParams({ q: rawQuery, maxResults, includeSpamTrash: String(includeSpamTrash) });
    if (req.query.pageToken) query.set("pageToken", req.query.pageToken);
    const listed = await fetchListedWithHistory(req, res, state, options, query);
    if (!listed) return true;
    jsonReply(req, res, 200, {
      accountId: session.accountId,
      q: rawQuery,
      messages: listed.items.map((item) => item.message),
      nextPageToken: listed.nextPageToken,
      mailboxHistoryId: listed.mailboxHistoryId,
      syncedAt: new Date().toISOString(),
      supportsSpamTrash: true,
    });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/gmail/read") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const messageId = (req.query.messageId ?? req.query.id ?? "").trim();
    if (!messageId) {
      jsonReply(req, res, 400, { error: "messageId is required." });
      return true;
    }
    const detail = await googleApiCall(
      req,
      state,
      options,
      "GET",
      `/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}?format=full`,
    );
    if (detail.status === 404) {
      jsonReply(req, res, 404, { error: "The selected Google account or message is unavailable.", code: "not_found" });
      return true;
    }
    const view = detail.ok ? gmailJsonToFullView(detail.data) : undefined;
    if (!view) {
      jsonReply(req, res, 502, { error: "Google request failed." });
      return true;
    }
    const attachments: WireAttachmentView[] = [];
    for (const att of view.attachments) {
      if (att.mimeType === "application/pdf" && att.attachmentId) {
        const attRes = await googleApiCall(
          req,
          state,
          options,
          "GET",
          `/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(att.attachmentId)}`,
        );
        const attData = asString(asRecord(attRes.data)?.data);
        const pages = attRes.ok && attData ? countPdfPages(Buffer.from(attData, "base64url")) : (att.pages ?? 1);
        attachments.push({ ...att, pages });
      } else {
        attachments.push(att);
      }
    }
    jsonReply(req, res, 200, {
      accountId: session.accountId,
      message: view.message,
      historyId: view.historyId,
      attachments,
      reply: view.reply,
      bodyText: view.bodyText,
      bodyTextAvailable: true,
      bodyHtml: view.bodyHtml,
      bodyHtmlStatus: view.bodyHtml ? "available" : "none",
      links: view.links,
      authenticationResults: [],
      suspicion: view.suspicion,
    });
    return true;
  }

  return false;
}

async function handleGmailInboxV1ReadRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/gmail/inbox-v1/arrival") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const grantId = req.query.grantId ?? state.googleGrantId;
    const presentedCursor = req.query.cursor;
    if (!presentedCursor) {
      const historyId = await fetchProfileHistoryId(req, state, options);
      if (!historyId) {
        jsonReply(req, res, 502, { error: "Google request failed." });
        return true;
      }
      state.seq += 1;
      const cursor = sha256Hex(JSON.stringify([session.accountId, grantId, historyId, state.seq]));
      state.arrivalCursors[cursor] = {
        cursor,
        accountId: session.accountId,
        grantId,
        historyId,
        expiresAt: Date.now() + 10 * 60_000,
      };
      jsonReply(req, res, 200, { cursor, arrived: false });
      return true;
    }
    const saved = state.arrivalCursors[presentedCursor];
    if (!saved || saved.accountId !== session.accountId || saved.grantId !== grantId || saved.expiresAt <= Date.now()) {
      jsonReply(req, res, 409, { error: "Reconnect Google to keep using Gmail.", code: "reauth_required" });
      return true;
    }
    const params = new URLSearchParams({
      startHistoryId: saved.historyId,
      historyTypes: "messageAdded",
      labelId: "INBOX",
      maxResults: "25",
    });
    const histRes = await googleApiCall(req, state, options, "GET", `/gmail/v1/users/me/history?${params.toString()}`);
    if (!histRes.ok) {
      jsonReply(req, res, 502, { error: "Google request failed." });
      return true;
    }
    const histRec = asRecord(histRes.data);
    const records = Array.isArray(histRec?.history) ? histRec.history : [];
    const arrived = records.some((entry) => {
      const added = asRecord(entry)?.messagesAdded;
      return Array.isArray(added) && added.length > 0;
    });
    jsonReply(req, res, 200, { cursor: presentedCursor, arrived });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/gmail/inbox-v1/capabilities") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    jsonReply(
      req,
      res,
      200,
      buildInboxCapabilities(state.googleEmail, ["triage", "search", "read", "thread", "attachment", "drafts", "draft", "capabilities"]),
    );
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/gmail/inbox-v1/thread") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const threadId = (req.query.threadId ?? "").trim();
    if (!threadId) {
      jsonReply(req, res, 400, { error: "threadId is required." });
      return true;
    }
    const threadRes = await googleApiCall(
      req,
      state,
      options,
      "GET",
      `/gmail/v1/users/me/threads/${encodeURIComponent(threadId)}?format=full`,
    );
    if (threadRes.status === 404) {
      jsonReply(req, res, 404, { error: "Thread not found", code: "not_found" });
      return true;
    }
    const threadRec = asRecord(threadRes.data);
    const rawMsgs = Array.isArray(threadRec?.messages) ? threadRec.messages : [];
    const views = rawMsgs.map(gmailJsonToFullView).filter((v): v is GmailFullView => v !== undefined);
    jsonReply(req, res, 200, {
      version: 1,
      accountId: session.accountId,
      threadId,
      historyId: asString(threadRec?.historyId) ?? views.at(-1)?.historyId ?? "100",
      total: views.length,
      offset: 0,
      nextOffset: null,
      messages: views.map((v) => ({
        message: v.message,
        historyId: v.historyId,
        bodyText: v.bodyText,
        bodyTextAvailable: true,
        bodyHtml: v.bodyHtml,
        bodyHtmlStatus: v.bodyHtml ? "available" : "none",
        attachments: v.attachments,
        authenticationResults: [],
      })),
    });
    return true;
  }

  if (
    req.method === "GET" &&
    (req.pathname === "/api/v1/eliza/google/gmail/attachment" ||
      req.pathname === "/api/v1/eliza/google/gmail/inbox-v1/attachment" ||
      req.pathname === "/api/v1/google-attachments/device")
  ) {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const messageId = (req.query.messageId ?? "").trim();
    const partId = (req.query.partId ?? "").trim();
    const historyId = (req.query.historyId ?? "").trim();
    if (!messageId || !partId || !historyId) {
      jsonReply(req, res, 400, { error: "messageId, partId, and historyId are required." });
      return true;
    }
    const detail = await googleApiCall(
      req,
      state,
      options,
      "GET",
      `/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}?format=full`,
    );
    const view = detail.ok ? gmailJsonToFullView(detail.data) : undefined;
    if (!view || view.historyId !== historyId) {
      jsonReply(req, res, 409, { error: "Selected message changed; review its current labels", code: "stale_revision" });
      return true;
    }
    const part = view.attachments.find((att) => att.partId === partId);
    if (!part?.attachmentId) {
      jsonReply(req, res, 404, { error: "Attachment not found", code: "not_found" });
      return true;
    }
    if (!SUPPORTED_ATTACHMENT_MIMES.has(part.mimeType)) {
      jsonReply(req, res, 413, { error: "Unsupported attachment media type" });
      return true;
    }
    const attRes = await googleApiCall(
      req,
      state,
      options,
      "GET",
      `/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(part.attachmentId)}`,
    );
    const attData = asString(asRecord(attRes.data)?.data);
    if (!attRes.ok || attData === undefined) {
      jsonReply(req, res, 502, { error: "Google request failed." });
      return true;
    }
    const bytes = Buffer.from(attData, "base64url");
    jsonReply(req, res, 200, {
      version: 1,
      accountId: session.accountId,
      grantId: state.googleGrantId,
      organizationId: session.organizationId,
      messageId,
      historyId,
      partId,
      name: part.name,
      mimeType: part.mimeType,
      size: bytes.byteLength,
      supported: true,
      dataBase64: bytes.toString("base64"),
      sha256: sha256Hex(bytes),
    });
    return true;
  }

  return false;
}

async function executeInboxProposal(
  req: ParsedRequest,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
  proposal: Record<string, unknown>,
): Promise<{ readonly ok: true; readonly providerResult: Record<string, unknown> } | { readonly ok: false; readonly status: number; readonly error: string }> {
  const kind = asString(proposal.kind) ?? "";
  if (kind === "draft-create" || kind === "draft-replace") {
    const fields = extractAddressAndBodyFields(proposal);
    const raw = buildRfc822RawBase64Url({ from: state.googleEmail, ...fields });
    const draftId = asString(proposal.draftId) ?? "";
    if (kind === "draft-replace" && !draftId) {
      return { ok: false, status: 400, error: "draftId is required for draft-replace." };
    }
    const saved =
      kind === "draft-replace"
        ? await googleApiCall(req, state, options, "PUT", `/gmail/v1/users/me/drafts/${encodeURIComponent(draftId)}`, {
            message: { raw },
          })
        : await googleApiCall(req, state, options, "POST", "/gmail/v1/users/me/drafts", {
            ...(draftId ? { id: draftId } : {}),
            message: { raw },
          });
    if (!saved.ok) {
      return { ok: false, status: saved.status === 404 ? 404 : 502, error: "Google request failed." };
    }
    const savedRec = asRecord(saved.data);
    const msgRec = asRecord(savedRec?.message);
    return {
      ok: true,
      providerResult: {
        draftId: asString(savedRec?.id) ?? draftId,
        messageId: asString(msgRec?.id) ?? "",
        mimeDigest: sha256Hex(raw),
      },
    };
  }

  if (kind === "draft-delete") {
    const draftId = asString(proposal.draftId) ?? "";
    if (!draftId) return { ok: false, status: 400, error: "draftId is required for draft-delete." };
    const removed = await googleApiCall(
      req,
      state,
      options,
      "DELETE",
      `/gmail/v1/users/me/drafts/${encodeURIComponent(draftId)}`,
    );
    if (!removed.ok) {
      return { ok: false, status: removed.status === 404 ? 404 : 502, error: "Google request failed." };
    }
    return { ok: true, providerResult: { draftId, deleted: true } };
  }

  if (kind === "send") {
    const mode = asString(proposal.mode) ?? "new";
    const { to, cc, bcc, subject, bodyText } = extractAddressAndBodyFields(proposal);
    const replyMessageId = asString(proposal.replyMessageId) ?? asString(proposal.sourceMessageId);
    let threadId: string | undefined;
    let inReplyTo: string | undefined;
    let references: string | undefined;
    let parentView: GmailFullView | undefined;
    if (replyMessageId) {
      const parentRes = await googleApiCall(
        req,
        state,
        options,
        "GET",
        `/gmail/v1/users/me/messages/${encodeURIComponent(replyMessageId)}?format=full`,
      );
      parentView = parentRes.ok ? gmailJsonToFullView(parentRes.data) : undefined;
      if (parentView && mode !== "forward") {
        threadId = parentView.message.threadId;
        inReplyTo = parentView.message.metadata.messageIdHeader ?? undefined;
        references =
          [parentView.message.metadata.referencesHeader, parentView.message.metadata.messageIdHeader]
            .filter(Boolean)
            .join(" ") || undefined;
      }
    }
    const rawAttachments = Array.isArray(proposal.attachments) ? proposal.attachments : [];
    const attachments = rawAttachments
      .map((entry) => {
        const rec = asRecord(entry);
        const name = asString(rec?.name);
        const mimeType = asString(rec?.mimeType);
        const dataBase64 = asString(rec?.dataBase64);
        return name && mimeType && dataBase64 ? { name, mimeType, dataBase64 } : undefined;
      })
      .filter((item): item is { name: string; mimeType: string; dataBase64: string } => item !== undefined);

    const forwardAtts = proposal.forwardAttachments;
    if (parentView && replyMessageId && (asBoolean(forwardAtts) === true || Array.isArray(forwardAtts))) {
      const allowedParts = Array.isArray(forwardAtts)
        ? new Set(
            forwardAtts
              .map((item) => (typeof item === "string" ? item : asString(asRecord(item)?.partId)))
              .filter((p): p is string => Boolean(p)),
          )
        : undefined;
      for (const att of parentView.attachments) {
        if (!att.attachmentId) continue;
        if (allowedParts && !allowedParts.has(att.partId)) continue;
        const attRes = await googleApiCall(
          req,
          state,
          options,
          "GET",
          `/gmail/v1/users/me/messages/${encodeURIComponent(replyMessageId)}/attachments/${encodeURIComponent(att.attachmentId)}`,
        );
        const attData = asString(asRecord(attRes.data)?.data);
        if (attRes.ok && attData) {
          attachments.push({
            name: att.filename,
            mimeType: att.mimeType,
            dataBase64: Buffer.from(attData, "base64url").toString("base64"),
          });
        }
      }
    }

    const raw = buildRfc822RawBase64Url({
      from: state.googleEmail,
      to,
      cc,
      bcc,
      subject,
      bodyText,
      inReplyTo,
      references,
      attachments,
    });
    const sent = await googleApiCall(req, state, options, "POST", "/gmail/v1/users/me/messages/send", {
      raw,
      ...(threadId ? { threadId } : {}),
    });
    if (!sent.ok) return { ok: false, status: 502, error: "Google request failed." };
    const sentRec = asRecord(sent.data);
    return {
      ok: true,
      providerResult: {
        messageId: asString(sentRec?.id) ?? "",
        threadId: asString(sentRec?.threadId) ?? threadId ?? "",
        historyId: asString(sentRec?.historyId) ?? null,
        mimeDigest: sha256Hex(raw),
        mode,
        attachmentCount: attachments.length,
      },
    };
  }

  const messageId = asString(proposal.messageId) ?? "";
  if (!messageId) return { ok: false, status: 400, error: "messageId is required." };
  const encodedId = encodeURIComponent(messageId);
  if (kind === "purge") {
    const del = await googleApiCall(req, state, options, "DELETE", `/gmail/v1/users/me/messages/${encodedId}`);
    if (!del.ok) return { ok: false, status: del.status === 404 ? 404 : 502, error: "Google request failed." };
    return { ok: true, providerResult: { messageId, labelIds: [], historyId: null } };
  }
  const route =
    kind === "trash"
      ? { path: `/gmail/v1/users/me/messages/${encodedId}/trash`, body: undefined }
      : kind === "untrash"
        ? { path: `/gmail/v1/users/me/messages/${encodedId}/untrash`, body: undefined }
        : kind === "mark-read"
          ? { path: `/gmail/v1/users/me/messages/${encodedId}/modify`, body: { removeLabelIds: ["UNREAD"] } }
          : kind === "mark-unread"
            ? { path: `/gmail/v1/users/me/messages/${encodedId}/modify`, body: { addLabelIds: ["UNREAD"] } }
            : kind === "archive"
              ? { path: `/gmail/v1/users/me/messages/${encodedId}/modify`, body: { removeLabelIds: ["INBOX"] } }
              : kind === "unarchive"
                ? { path: `/gmail/v1/users/me/messages/${encodedId}/modify`, body: { addLabelIds: ["INBOX"] } }
                : kind === "star"
                  ? { path: `/gmail/v1/users/me/messages/${encodedId}/modify`, body: { addLabelIds: ["STARRED"] } }
                  : kind === "unstar"
                    ? { path: `/gmail/v1/users/me/messages/${encodedId}/modify`, body: { removeLabelIds: ["STARRED"] } }
                    : undefined;
  if (!route) return { ok: false, status: 400, error: `Unsupported operation kind: ${kind}` };
  const mutated = await googleApiCall(req, state, options, "POST", route.path, route.body);
  if (!mutated.ok) return { ok: false, status: mutated.status === 404 ? 404 : 502, error: "Google request failed." };
  const mutatedRec = asRecord(mutated.data);
  const labelIds = asStringArray(mutatedRec?.labelIds) ?? [];
  return {
    ok: true,
    providerResult: {
      messageId,
      labelIds,
      historyId: asString(mutatedRec?.historyId) ?? null,
      ...(kind === "mark-read" || kind === "mark-unread" ? { unread: labelIds.includes("UNREAD") } : {}),
    },
  };
}

async function handleGmailMutationRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {
  const body = asRecord(req.body);

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/gmail/send") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const recipient = asString(body?.recipient) ?? asString(body?.to) ?? "";
    if (!recipient) {
      jsonReply(req, res, 400, { error: "At least one recipient is required to send" });
      return true;
    }
    const operationId = asString(body?.operationId) ?? makeUuid(++state.seq);
    const existing = state.sentOperations[operationId];
    if (existing) {
      jsonReply(req, res, 200, {
        ok: true,
        id: existing.messageId,
        status: "sent",
        accountId: existing.accountId,
        operationId: existing.operationId,
        messageId: existing.messageId,
        threadId: existing.threadId,
      });
      return true;
    }
    const subject = asString(body?.subject) ?? "Grace email";
    const bodyText = asString(body?.text) ?? asString(body?.body) ?? "";
    const replyTo = asString(body?.replyTo);
    const executed = await executeInboxProposal(req, state, options, {
      kind: "send",
      to: [recipient],
      subject,
      bodyText,
      ...(replyTo ? { replyMessageId: replyTo } : {}),
    });
    if (!executed.ok) {
      jsonReply(req, res, executed.status, { error: executed.error });
      return true;
    }
    const messageId = asString(executed.providerResult.messageId) ?? "";
    const threadId = asString(executed.providerResult.threadId) ?? "";
    state.sentOperations[operationId] = {
      operationId,
      accountId: session.accountId,
      grantId: state.googleGrantId,
      messageId,
      threadId,
    };
    jsonReply(req, res, 200, {
      ok: true,
      id: messageId,
      status: "sent",
      accountId: session.accountId,
      operationId,
      messageId,
      threadId,
    });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/gmail/send/status") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const operationId = req.query.operationId ?? "";
    const found = operationId ? state.sentOperations[operationId] : undefined;
    if (!found) {
      jsonReply(req, res, 404, { error: "Operation not found" });
      return true;
    }
    jsonReply(req, res, 200, {
      status: "sent",
      accountId: found.accountId,
      operationId: found.operationId,
      messageId: found.messageId,
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/gmail/trash") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const messageId = asString(body?.messageId) ?? asString(body?.id) ?? "";
    const operationId = asString(body?.operationId) ?? makeUuid(++state.seq);
    const undoOf = asString(body?.undoOf);
    const executed = await executeInboxProposal(req, state, options, {
      kind: undoOf ? "untrash" : "trash",
      messageId,
    });
    if (!executed.ok) {
      jsonReply(req, res, executed.status, { error: executed.error });
      return true;
    }
    const version = asString(executed.providerResult.historyId) ?? undefined;
    jsonReply(req, res, 200, {
      ok: true,
      id: messageId,
      trashed: !undoOf,
      accountId: session.accountId,
      operationId,
      itemId: messageId,
      ...(version ? { version } : {}),
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/gmail/inbox-v1/operations") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const grantId = asString(body?.grantId) ?? state.googleGrantId;
    const requestId = asString(body?.requestId) ?? "";
    const proposal = asRecord(body?.proposal);
    const kind = asString(proposal?.kind) ?? "";
    if (!requestId || !proposal || !kind) {
      jsonReply(req, res, 400, { error: "invalid_request" });
      return true;
    }
    if (kind === "draft-replace" || kind === "draft-delete") {
      const draftId = asString(proposal.draftId) ?? "";
      if (!draftId) {
        jsonReply(req, res, 400, { error: "draftId is required." });
        return true;
      }
      const existingDraft = await googleApiCall(
        req,
        state,
        options,
        "GET",
        `/gmail/v1/users/me/drafts/${encodeURIComponent(draftId)}?format=minimal`,
      );
      if (!existingDraft.ok) {
        jsonReply(req, res, 404, { error: "Draft not found", code: "not_found" });
        return true;
      }
    } else if (kind !== "send" && kind !== "draft-create") {
      const msgId = asString(proposal.messageId) ?? "";
      const expectedHistoryId = asString(proposal.expectedHistoryId);
      const current = await googleApiCall(req, state, options, "GET", `/gmail/v1/users/me/messages/${encodeURIComponent(msgId)}?format=metadata`);
      if (!current.ok) {
        jsonReply(req, res, 404, { error: "Message not found", code: "not_found" });
        return true;
      }
      if (expectedHistoryId && asString(asRecord(current.data)?.historyId) !== expectedHistoryId) {
        jsonReply(req, res, 409, { error: "Selected message changed; review its current labels", code: "stale_revision" });
        return true;
      }
    }
    replyPreparedInboxOperation({
      req,
      res,
      state,
      key: `${grantId}:${requestId}`,
      grantId,
      requestId,
      kind,
      from: state.googleEmail,
      proposal,
    });
    return true;
  }

  const dispatchMatch = /^\/api\/v1\/eliza\/google\/gmail\/inbox-v1\/operations\/([^/]+)\/dispatch$/.exec(req.pathname);
  if (req.method === "POST" && dispatchMatch) {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const requestId = decodeURIComponent(dispatchMatch[1] ?? "");
    const grantId = asString(body?.grantId) ?? state.googleGrantId;
    await replyDispatchedInboxOperation({
      req,
      res,
      state,
      key: `${grantId}:${requestId}`,
      reviewDigest: asString(body?.reviewDigest) ?? "",
      proposalOverride: asRecord(body?.proposal),
      execute: (proposal) => executeInboxProposal(req, state, options, proposal),
    });
    return true;
  }

  const observeMatch = /^\/api\/v1\/eliza\/google\/gmail\/inbox-v1\/operations\/([^/]+)$/.exec(req.pathname);
  if (req.method === "GET" && observeMatch) {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const requestId = decodeURIComponent(observeMatch[1] ?? "");
    const grantId = req.query.grantId ?? state.googleGrantId;
    replyObservedInboxOperation(req, res, state, `${grantId}:${requestId}`);
    return true;
  }

  return false;
}

async function handleGmailDraftAndContactRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {
  const body = asRecord(req.body);

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/gmail/inbox-v1/drafts") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const params = new URLSearchParams({ maxResults: "25" });
    if (req.query.pageToken) params.set("pageToken", req.query.pageToken);
    const listed = await googleApiCall(req, state, options, "GET", `/gmail/v1/users/me/drafts?${params.toString()}`);
    if (!listed.ok) {
      jsonReply(req, res, 502, { error: "Google request failed." });
      return true;
    }
    const listRec = asRecord(listed.data);
    const rawDrafts = Array.isArray(listRec?.drafts) ? listRec.drafts : [];
    const drafts: Record<string, unknown>[] = [];
    for (const item of rawDrafts) {
      const id = asString(asRecord(item)?.id);
      if (!id) continue;
      const detail = await googleApiCall(req, state, options, "GET", `/gmail/v1/users/me/drafts/${encodeURIComponent(id)}?format=full`);
      const draftRec = asRecord(detail.data);
      const view = detail.ok ? gmailJsonToFullView(draftRec?.message) : undefined;
      if (!view) continue;
      drafts.push({
        draftId: id,
        messageId: view.message.externalId,
        subject: view.message.subject,
        to: view.message.to,
        snippet: view.message.snippet,
        updatedAt: view.message.receivedAt,
      });
    }
    jsonReply(req, res, 200, { version: 1, drafts, nextPageToken: asString(listRec?.nextPageToken) ?? null });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/gmail/inbox-v1/draft") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const draftId = (req.query.draftId ?? "").trim();
    if (!draftId) {
      jsonReply(req, res, 400, { error: "draftId is required." });
      return true;
    }
    const detail = await googleApiCall(req, state, options, "GET", `/gmail/v1/users/me/drafts/${encodeURIComponent(draftId)}?format=full`);
    if (detail.status === 404) {
      jsonReply(req, res, 404, { error: "Draft not found" });
      return true;
    }
    const view = detail.ok ? gmailJsonToFullView(asRecord(detail.data)?.message) : undefined;
    if (!view) {
      jsonReply(req, res, 502, { error: "Google request failed." });
      return true;
    }
    jsonReply(req, res, 200, {
      id: draftId,
      messageId: view.message.externalId,
      providerDigest: sha256Hex(JSON.stringify(view.message)),
      content: {
        to: view.message.to,
        cc: view.message.cc,
        bcc: [],
        subject: view.message.subject,
        bodyText: view.bodyText,
        plainText: true,
        threaded: Boolean(view.message.metadata.referencesHeader),
        attachmentCount: view.attachments.length,
      },
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/gmail/drafts") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const to = asStringArray(body?.to) ?? (asString(body?.to) ? [asString(body?.to)!] : []);
    const cc = asStringArray(body?.cc) ?? [];
    const bcc = asStringArray(body?.bcc) ?? [];
    const subject = asString(body?.subject) ?? "";
    const bodyText = asString(body?.bodyText) ?? asString(body?.body) ?? "";
    const rawAttachments = Array.isArray(body?.attachments) ? body.attachments : [];
    const attachments: { readonly name: string; readonly mimeType: string; readonly dataBase64: string }[] = [];
    for (const item of rawAttachments) {
      const rec = asRecord(item);
      if (!rec) continue;
      const name = asString(rec.name) ?? asString(rec.filename) ?? "attachment.bin";
      const mimeType = asString(rec.mimeType) ?? asString(rec.contentType) ?? "application/octet-stream";
      const dataBase64 = asString(rec.dataBase64) ?? asString(rec.data) ?? "";
      attachments.push({ name, mimeType, dataBase64 });
    }
    const raw = buildRfc822RawBase64Url({
      from: state.googleEmail,
      to,
      cc,
      bcc,
      subject,
      bodyText,
      ...(attachments.length > 0 ? { attachments } : {}),
    });
    const draftId = asString(body?.draftId)?.trim();
    const messagePayload = {
      raw,
      ...(attachments.length > 0 ? { attachments } : {}),
    };
    const saved = draftId
      ? await googleApiCall(req, state, options, "PUT", `/gmail/v1/users/me/drafts/${encodeURIComponent(draftId)}`, {
          message: messagePayload,
        })
      : await googleApiCall(req, state, options, "POST", "/gmail/v1/users/me/drafts", { message: messagePayload });
    const created =
      saved.ok
        ? saved
        : await googleApiCall(req, state, options, "POST", "/gmail/v1/users/me/drafts", {
            ...(draftId ? { id: draftId } : {}),
            message: messagePayload,
          });
    if (!created.ok) {
      jsonReply(req, res, 502, { error: "Google request failed." });
      return true;
    }
    const savedId = asString(asRecord(created.data)?.id) ?? draftId ?? "";
    jsonReply(req, res, 200, { ok: true, draftId: savedId });
    return true;
  }

  const deleteDraftMatch = /^\/api\/v1\/eliza\/google\/gmail\/drafts\/([^/]+)$/.exec(req.pathname);
  if (req.method === "DELETE" && deleteDraftMatch) {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    const draftId = decodeURIComponent(deleteDraftMatch[1] ?? "");
    const removed = await googleApiCall(req, state, options, "DELETE", `/gmail/v1/users/me/drafts/${encodeURIComponent(draftId)}`);
    if (removed.status === 404) {
      jsonReply(req, res, 404, { error: "Draft not found" });
      return true;
    }
    jsonReply(req, res, 200, { ok: true });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/gmail/contacts") {
    const session = requireConnectedGoogle(req, res, state);
    if (!session) return true;
    replyFilteredContacts(req, res, state);
    return true;
  }

  return false;
}

export async function handleGoogleAndGmailRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {
  if (await handleGoogleConnectionRoutes(req, res, state, options)) return true;
  if (await handleGmailListReadRoutes(req, res, state, options)) return true;
  if (await handleGmailInboxV1ReadRoutes(req, res, state, options)) return true;
  if (await handleGmailMutationRoutes(req, res, state, options)) return true;
  if (await handleGmailDraftAndContactRoutes(req, res, state, options)) return true;
  return false;
}
