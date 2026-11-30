import { DurableObject } from "cloudflare:workers";
import profile from "../profile.json" with { type: "json" };
import { hostedWorker } from "../dist/src/worker.js";

export default hostedWorker(JSON.stringify(profile));
export class SpeechRelayCoordinator extends DurableObject {}
