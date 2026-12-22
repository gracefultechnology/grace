// spec/shared/calling.md, "Story: See video calling on Home"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
export const DEFAULT_VIDEO_CALLING_ENABLED = false
export const DEFAULT_REMOTE_CONTROL_ENABLED = false

/** @throws {never} */
export function isVideoCallingEnabled(raw?: string): boolean {
  if (raw === undefined) return DEFAULT_VIDEO_CALLING_ENABLED
  const normalized = raw.trim().toLowerCase()
  return normalized === "true" || normalized === "1"
}

/** @throws {never} */
export function isRemoteControlEnabled(raw?: string, videoCallingEnabled = true): boolean {
  if (!videoCallingEnabled) return false
  if (raw === undefined) return DEFAULT_REMOTE_CONTROL_ENABLED
  const normalized = raw.trim().toLowerCase()
  return normalized === "true" || normalized === "1"
}
