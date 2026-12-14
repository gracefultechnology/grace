// spec/shared/calling.md, "Story: See video calling on Home"; spec/shared/calling.md, "Story: Help on the screen during a call"; spec/app/shell.md, "Story: Reach everyday tasks from Home"
import { isRemoteControlEnabled, isVideoCallingEnabled } from "@repo/shared";

const rawVideoCallingFlag: unknown = import.meta.env.VITE_GRACE_ENABLE_VIDEO_CALLING ?? import.meta.env.VITE_ENABLE_VIDEO_CALLING;
const rawRemoteControlFlag: unknown = import.meta.env.VITE_GRACE_ENABLE_REMOTE_CONTROL ?? import.meta.env.VITE_ENABLE_REMOTE_CONTROL;

function queryFlag(name: string): string | undefined {
  if (typeof window === "undefined" || typeof window.location?.search !== "string") return undefined;
  const value = new URLSearchParams(window.location.search).get(name);
  return value === null ? undefined : value;
}

/** @throws {never} */
export function videoCallingFlag(override?: boolean): boolean {
  if (override !== undefined) return override;
  const fromQuery = queryFlag("calling");
  if (fromQuery !== undefined) return isVideoCallingEnabled(fromQuery);
  return isVideoCallingEnabled(typeof rawVideoCallingFlag === "string" ? rawVideoCallingFlag : undefined);
}

/** @throws {never} */
export function remoteControlFlag(override?: boolean, videoCalling?: boolean): boolean {
  const callingOn = videoCalling ?? videoCallingFlag();
  if (!callingOn) return false;
  if (override !== undefined) return override;
  const fromQuery = queryFlag("remoteControl");
  if (fromQuery !== undefined) return isRemoteControlEnabled(fromQuery, callingOn);
  return isRemoteControlEnabled(typeof rawRemoteControlFlag === "string" ? rawRemoteControlFlag : undefined, callingOn);
}
