// spec/shared/calling.md, "Story: See video calling on Home"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
export const DEFAULT_VIDEO_CALLING_ENABLED = false

/** @throws {never} */
export function isVideoCallingEnabled(raw?: string): boolean {
  if (raw === undefined) return DEFAULT_VIDEO_CALLING_ENABLED
  const normalized = raw.trim().toLowerCase()
  return normalized === "true" || normalized === "1"
}
