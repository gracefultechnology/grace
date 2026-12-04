import {
  asRecord,
  asString,
  createEmulatorServer,
  sendHtml,
  sendJson,
  sendRedirect,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export type ConnectivityMode = "online" | "portal" | "offline";

export interface ConnectivityEmulatorState {
  mode: ConnectivityMode;
  checks: number;
  portalSignedIn: boolean;
}

export async function createConnectivityEmulator(
  options: EmulatorOptions = {},
): Promise<RunningEmulator<ConnectivityEmulatorState>> {
  return createEmulatorServer<ConnectivityEmulatorState>({
    options,
    createInitial: () => ({ mode: "online", checks: 0, portalSignedIn: false }),
    onControl: (req, res, ctx) => {
      if (req.pathname === "/__control/mode" && req.method === "POST") {
        const body = asRecord(req.body);
        const mode = asString(body?.mode);
        if (mode !== "online" && mode !== "portal" && mode !== "offline") {
          sendJson(res, 400, { error: "mode must be online, portal, or offline" });
          return true;
        }
        ctx.getState().mode = mode;
        sendJson(res, 200, { ok: true, mode });
        return true;
      }
      return false;
    },
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();

      if ((req.method === "GET" || req.method === "HEAD") && req.pathname === "/generate_204") {
        state.checks += 1;
        if (state.mode === "online" || state.portalSignedIn) {
          res.writeHead(204);
          res.end();
          return;
        }
        if (state.mode === "portal") {
          const origin = req.headers.host ? `http://${req.headers.host}` : req.url.origin;
          sendRedirect(res, `${origin}/portal`);
          return;
        }
        sendJson(res, 503, { error: "offline" });
        return;
      }

      if (req.method === "GET" && req.pathname === "/portal") {
        sendHtml(
          res,
          200,
          '<!doctype html><html><body><h1>Guest Wi-Fi Sign-In</h1><form method="POST" action="/portal/accept"><button type="submit">Continue</button></form></body></html>',
        );
        return;
      }

      if (req.method === "POST" && req.pathname === "/portal/accept") {
        state.portalSignedIn = true;
        state.mode = "online";
        sendJson(res, 200, { ok: true, connected: true });
        return;
      }

      sendJson(res, 404, { error: `Unhandled connectivity route: ${req.method} ${req.pathname}` });
    },
  });
}
