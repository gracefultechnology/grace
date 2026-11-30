// spec/shared/emergencyResponse.md, "Story: Trigger unstoppable SOS with direct 911 fallback and BAA-gated dispatch"
import { Schema } from "effect";
import { createEnclaveClient, type EnclaveFetcher } from "../src/enclaveClient.vibe";

const SosBody = Schema.fromJsonString(Schema.Struct({
  action: Schema.Literals(["triggerSos", "dial911", "resolve"]),
  incidentId: Schema.optionalKey(Schema.Int),
  result: Schema.optionalKey(Schema.Literal("DialerOpened")),
  replaces: Schema.optionalKey(Schema.Int),
}));
const decodeSosBody = Schema.decodeUnknownSync(SosBody);

export function fakeEnclave(answer: (body: string, request: number) => number | Promise<number> = () => 200) {
  const bodies: string[] = [];
  const server = { incidentId: 0, active: false };
  const apply = ({ action, incidentId, replaces }: Schema.Schema.Type<typeof SosBody>) => {
    if (incidentId !== undefined && (!server.active || incidentId !== server.incidentId)) return;
    if (replaces === server.incidentId) server.active = false;
    if (action === "resolve") server.active = false;
    else if (!server.active) Object.assign(server, { incidentId: server.incidentId + 1, active: true });
  };
  const fetcher: EnclaveFetcher = async (input, init) => {
    const sos = String(input instanceof Request ? input.url : input).endsWith("/emergency/sos");
    const body = typeof init?.body === "string" ? init.body : "";
    if (!sos) return Response.json({ ok: true });
    const request = bodies.push(body);
    const status = await answer(body, request);
    if (status === 200 || status === 504) apply(decodeSosBody(body));
    return Response.json({ incidentId: server.incidentId, phase: server.active ? "EmergencyActive" : "EmergencyResolved" }, { status });
  };
  return { bodies, server, client: createEnclaveClient("https://enclave.grace.test", fetcher) };
}
