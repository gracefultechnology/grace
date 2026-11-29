import type { RegisteredCommand } from "../runner.ts";
import { auditCommand } from "./audit.ts";
import { drCommand } from "./dr.ts";
import { enclaveCommand } from "./enclave.ts";
import { privacyCommand } from "./privacy.ts";
import { statusCommand } from "./status.ts";

export const commands: readonly RegisteredCommand[] = [
  statusCommand,
  auditCommand,
  drCommand,
  privacyCommand,
  enclaveCommand,
];
