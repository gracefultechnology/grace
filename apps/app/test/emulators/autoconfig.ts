import type { ServerResponse } from "node:http";
import {
  asNumber,
  asRecord,
  asString,
  CORS_HEADERS,
  createEmulatorServer,
  ownGet,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export interface SrvRecord {
  readonly priority: number;
  readonly weight: number;
  readonly port: number;
  readonly target: string;
}

export interface MailDiscoveryState {
  autoconfig: Record<string, string>;
  wellKnown: Record<string, string>;
  thunderbird: Record<string, string>;
  srv: Record<string, readonly SrvRecord[]>;
}

export interface MailDiscoveryInit {
  readonly autoconfig?: Readonly<Record<string, string>>;
  readonly wellKnown?: Readonly<Record<string, string>>;
  readonly thunderbird?: Readonly<Record<string, string>>;
  readonly srv?: Readonly<Record<string, readonly SrvRecord[]>>;
  readonly options?: EmulatorOptions;
}

const DEFAULT_RIVERVIEW_XML = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<clientConfig version="1.1"><emailProvider id="riverview.net"><domain>riverview.net</domain>',
  '<incomingServer type="pop3"><hostname>pop.riverview.net</hostname><port>995</port><socketType>SSL</socketType></incomingServer>',
  '<incomingServer type="imap"><hostname>plain.%EMAILDOMAIN%</hostname><port>143</port><socketType>plain</socketType></incomingServer>',
  '<incomingServer type="imap"><hostname>mail.%EMAILDOMAIN%</hostname><port>993</port><socketType>SSL</socketType></incomingServer>',
  '<outgoingServer type="smtp"><hostname>smtp.%EMAILDOMAIN%</hostname><port>587</port><socketType>STARTTLS</socketType></outgoingServer>',
  "</emailProvider></clientConfig>",
].join("\n");

const DEFAULT_EXAMPLE_ISP_XML = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<clientConfig version="1.1"><emailProvider id="example-isp.test"><domain>example-isp.test</domain>',
  '<incomingServer type="imap"><hostname>imap.%EMAILDOMAIN%</hostname><port>993</port><socketType>SSL</socketType></incomingServer>',
  '<outgoingServer type="smtp"><hostname>smtp.%EMAILDOMAIN%</hostname><port>587</port><socketType>STARTTLS</socketType></outgoingServer>',
  "</emailProvider></clientConfig>",
].join("\n");

const DEFAULT_SRV: Readonly<Record<string, readonly SrvRecord[]>> = {
  "_imaps._tcp.srv-mail.test": [{ priority: 0, weight: 1, port: 993, target: "imap.srv-mail.test" }],
  "_submission._tcp.srv-mail.test": [{ priority: 0, weight: 1, port: 587, target: "smtp.srv-mail.test" }],
};

function sendXml(res: ServerResponse, xml: string): void {
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(200, {
    ...CORS_HEADERS,
    "content-type": "application/xml; charset=utf-8",
  });
  res.end(xml);
}

function isUnknownArray(raw: unknown): raw is readonly unknown[] {
  return Array.isArray(raw);
}

function parseSrvList(raw: unknown): readonly SrvRecord[] | undefined {
  if (!isUnknownArray(raw)) return undefined;
  const out: SrvRecord[] = [];
  for (const item of raw) {
    const rec = asRecord(item);
    const priority = asNumber(rec?.priority) ?? 0;
    const weight = asNumber(rec?.weight) ?? 1;
    const port = asNumber(rec?.port);
    const target = asString(rec?.target);
    if (port === undefined || !target) return undefined;
    out.push({ priority, weight, port, target });
  }
  return out;
}

function matchAutoconfigPath(pathname: string): { readonly bucket: "autoconfig" | "wellKnown" | "thunderbird"; readonly domain: string } | undefined {
  const auto = /^\/autoconfig\/([^/]+)\/mail\/config-v1\.1\.xml$/.exec(pathname);
  if (auto?.[1]) return { bucket: "autoconfig", domain: decodeURIComponent(auto[1]).toLowerCase() };
  const wellKnown = /^\/well-known\/([^/]+)\/\.well-known\/autoconfig\/mail\/config-v1\.1\.xml$/.exec(pathname);
  if (wellKnown?.[1]) return { bucket: "wellKnown", domain: decodeURIComponent(wellKnown[1]).toLowerCase() };
  const thunderbird = /^\/(?:thunderbird\/)?v1\.1\/([^/]+)$/.exec(pathname);
  if (thunderbird?.[1]) return { bucket: "thunderbird", domain: decodeURIComponent(thunderbird[1]).toLowerCase() };
  return undefined;
}

export async function startMailDiscoveryEmulator(
  init: MailDiscoveryInit = {},
): Promise<RunningEmulator<MailDiscoveryState>> {
  return createEmulatorServer<MailDiscoveryState>({
    options: init.options,
    createInitial: () => ({
      autoconfig: { "example-isp.test": DEFAULT_EXAMPLE_ISP_XML, ...init.autoconfig },
      wellKnown: { ...init.wellKnown },
      thunderbird: { "riverview.net": DEFAULT_RIVERVIEW_XML, ...init.thunderbird },
      srv: { ...DEFAULT_SRV, ...init.srv },
    }),
    onControl: (req, res, ctx) => {
      if (req.method !== "POST" || req.pathname !== "/__control/domain") return false;
      const body = asRecord(req.body);
      const domain = asString(body?.domain)?.trim().toLowerCase();
      if (!domain) {
        sendJson(res, 400, { ok: false, error: "invalid_domain" });
        return true;
      }
      const state = ctx.getState();
      const autoXml = asString(body?.autoconfig);
      const wellKnownXml = asString(body?.wellKnown);
      const thunderbirdXml = asString(body?.thunderbird);
      if (autoXml !== undefined) state.autoconfig[domain] = autoXml;
      if (wellKnownXml !== undefined) state.wellKnown[domain] = wellKnownXml;
      if (thunderbirdXml !== undefined) state.thunderbird[domain] = thunderbirdXml;
      const srvMap = asRecord(body?.srv);
      if (srvMap) {
        for (const [recordName, value] of Object.entries(srvMap)) {
          const parsed = parseSrvList(value);
          if (!parsed) {
            sendJson(res, 400, { ok: false, error: "invalid_srv_record", record: recordName });
            return true;
          }
          state.srv[recordName.toLowerCase()] = parsed;
        }
      }
      sendJson(res, 200, { ok: true, namespace: ctx.namespace, domain });
      return true;
    },
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      if (req.method === "GET") {
        const matched = matchAutoconfigPath(req.pathname);
        if (matched) {
          const xml = ownGet(state[matched.bucket], matched.domain);
          if (xml === undefined) {
            sendJson(res, 404, { error: "not_found", domain: matched.domain });
            return;
          }
          sendXml(res, xml);
          return;
        }
        if (req.pathname === "/dns/resolve" || req.pathname === "/resolve") {
          const name = (ownGet(req.query, "name") ?? "").trim().toLowerCase().replace(/\.$/, "");
          const rawType = (ownGet(req.query, "type") ?? "SRV").toUpperCase();
          if (!name || (rawType !== "SRV" && rawType !== "33")) {
            sendJson(res, 400, { Status: 1, error: "unsupported_dns_query" });
            return;
          }
          const records = ownGet(state.srv, name);
          const question = [{ name: `${name}.`, type: 33 }];
          if (!records || records.length === 0) {
            sendJson(res, 200, { Status: 3, TC: false, RD: true, RA: true, AD: false, CD: false, Question: question });
            return;
          }
          const answer = records.map((record) => ({
            name: `${name}.`,
            type: 33,
            TTL: 300,
            data: `${record.priority} ${record.weight} ${record.port} ${record.target.replace(/\.$/, "")}.`,
          }));
          sendJson(res, 200, { Status: 0, TC: false, RD: true, RA: true, AD: false, CD: false, Question: question, Answer: answer });
          return;
        }
      }
      sendJson(res, 404, { error: "not_found", path: req.pathname });
    },
  });
}
