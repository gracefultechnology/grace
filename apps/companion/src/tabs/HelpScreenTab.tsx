// spec/companion/remoteHelp.md, "Story: Launch biometric-gated remote screen sharing with live task-state sideband"; spec/companion/remoteHelp.md, "Story: Place trusted family calls and coordinate emergency response"
import { resolvedSeniorLabel } from "../../gen/companion.ts";
import type { TodayDigest } from "../../gen/companion__todayDigest.ts";
import { NotConnected } from "../NotConnected.tsx";
import { areaConnected } from "../companionTypes.ts";
import { useSession, useTodayDigestSelector } from "../useCompanion.ts";
import { CallsSection, type CallTranscript } from "./CallsSection.tsx";
import { EmergencySection } from "./EmergencySection.tsx";
import { RemoteSection } from "./RemoteSection.tsx";

const selectSeniorName = (today: TodayDigest) => today.seniorName;

export function HelpScreenTab(transcript: CallTranscript) {
  const session = useSession();
  const seniorLabel = resolvedSeniorLabel(useTodayDigestSelector(selectSeniorName));
  const connected = areaConnected(session, "remote") && areaConnected(session, "calls") && areaConnected(session, "emergency");

  return (
    <div data-companion-tab="help-screen" className="flex flex-col gap-4">
      {connected ? null : <NotConnected />}
      <RemoteSection seniorLabel={seniorLabel} />
      <CallsSection seniorLabel={seniorLabel} {...transcript} />
      <EmergencySection />
    </div>
  );
}
