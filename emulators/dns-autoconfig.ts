import {
  asBoolean,
  asNumber,
  asRecord,
  asString,
  createEmulatorServer,
  sendBytes,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";
import { createSeedDnsDomains, type SeedDomainMailConfig } from "./seed-data.ts";

export type DomainMailConfig = SeedDomainMailConfig;

export interface DnsAutoconfigEmulatorState {
  domains: Record<string, DomainMailConfig>;
}

function buildAutoconfigXml(cfg: DomainMailConfig): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<clientConfig version="1.1">',
    `  <emailProvider id="${cfg.domain}">`,
    `    <domain>${cfg.domain}</domain>`,
    '    <incomingServer type="imap">',
    `      <hostname>${cfg.imapHost}</hostname>`,
    `      <port>${String(cfg.imapPort)}</port>`,
    "      <socketType>SSL</socketType>",
    "    </incomingServer>",
    '    <outgoingServer type="smtp">',
    `      <hostname>${cfg.smtpHost}</hostname>`,
    `      <port>${String(cfg.smtpPort)}</port>`,
    "      <socketType>STARTTLS</socketType>",
    "    </outgoingServer>",
    "  </emailProvider>",
    "</clientConfig>",
  ].join("\n");
}

function matchDomainFromXmlPath(pathname: string): string | undefined {
  const thunderbird = /^\/v1\.1\/([^/]+)$/.exec(pathname);
  if (thunderbird) return decodeURIComponent(thunderbird[1] ?? "").toLowerCase();
  const domainAuto = /^\/autoconfig\/([^/]+)\/mail\/config-v1\.1\.xml$/.exec(pathname);
  if (domainAuto) return decodeURIComponent(domainAuto[1] ?? "").toLowerCase();
  const wellKnown = /^\/well-known\/([^/]+)\/mail\/config-v1\.1\.xml$/.exec(pathname);
  if (wellKnown) return decodeURIComponent(wellKnown[1] ?? "").toLowerCase();
  return undefined;
}

export async function createDnsAutoconfigEmulator(
  options: EmulatorOptions = {},
): Promise<RunningEmulator<DnsAutoconfigEmulatorState>> {
  return createEmulatorServer<DnsAutoconfigEmulatorState>({
    options,
    createInitial: () => ({ domains: createSeedDnsDomains() }),
    onControl: (req, res, ctx) => {
      if (req.pathname === "/__control/domain" && (req.method === "POST" || req.method === "DELETE")) {
        const body = asRecord(req.body);
        const domain = (asString(body?.domain) ?? req.query.domain ?? "").trim().toLowerCase();
        if (!domain) {
          sendJson(res, 400, { error: "domain is required" });
          return true;
        }
        if (req.method === "DELETE" || asBoolean(body?.delete) === true) {
          delete ctx.getState().domains[domain];
          sendJson(res, 200, { ok: true, deleted: domain });
          return true;
        }
        ctx.getState().domains[domain] = {
          domain,
          imapHost: asString(body?.imapHost) ?? `imap.${domain}`,
          imapPort: asNumber(body?.imapPort) ?? 993,
          smtpHost: asString(body?.smtpHost) ?? `smtp.${domain}`,
          smtpPort: asNumber(body?.smtpPort) ?? 587,
          autoconfigXml: asBoolean(body?.autoconfigXml) ?? true,
        };
        sendJson(res, 200, { ok: true, domain });
        return true;
      }
      return false;
    },
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();

      if (req.method === "GET" && req.pathname === "/resolve") {
        const name = (req.query.name ?? "").toLowerCase();
        const type = (req.query.type ?? "SRV").toUpperCase();
        const qname = name.endsWith(".") ? name : `${name}.`;
        const question = [{ name: qname, type: 33 }];
        const base = { TC: false, RD: true, RA: true, AD: false, CD: false, Question: question };
        if (type === "SRV") {
          const imaps = /^_imaps\._tcp\.(.+)$/.exec(name);
          if (imaps) {
            const cfg = state.domains[imaps[1] ?? ""];
            if (cfg) {
              sendJson(res, 200, {
                Status: 0,
                ...base,
                Answer: [{ name: qname, type: 33, TTL: 300, data: `10 1 ${String(cfg.imapPort)} ${cfg.imapHost}.` }],
              });
              return;
            }
          }
          const sub = /^_submission\._tcp\.(.+)$/.exec(name);
          if (sub) {
            const cfg = state.domains[sub[1] ?? ""];
            if (cfg) {
              sendJson(res, 200, {
                Status: 0,
                ...base,
                Answer: [{ name: qname, type: 33, TTL: 300, data: `10 1 ${String(cfg.smtpPort)} ${cfg.smtpHost}.` }],
              });
              return;
            }
          }
        }
        sendJson(res, 200, { Status: 3, ...base, Answer: [] });
        return;
      }

      if (req.method === "GET") {
        const domain = matchDomainFromXmlPath(req.pathname);
        if (domain) {
          const cfg = state.domains[domain];
          if (!cfg || cfg.autoconfigXml === false) {
            sendJson(res, 404, { error: `No autoconfig for ${domain}` });
            return;
          }
          sendBytes(res, 200, Buffer.from(buildAutoconfigXml(cfg), "utf8"), "text/xml; charset=utf-8");
          return;
        }
      }

      sendJson(res, 404, { error: `Unhandled DNS/Autoconfig route: ${req.method} ${req.pathname}` });
    },
  });
}
