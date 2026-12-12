// spec/shared/calling.md, "Story: See video calling on Home"; spec/app/shell.md, "Story: Reach everyday tasks from Home"
import { isVideoCallingEnabled } from "@repo/shared";

const rawVideoCallingFlag: unknown = import.meta.env.VITE_ENABLE_VIDEO_CALLING;

/** @throws {never} */
export function videoCallingFlag(override?: boolean): boolean {
  return override ?? isVideoCallingEnabled(typeof rawVideoCallingFlag === "string" ? rawVideoCallingFlag : undefined);
}
