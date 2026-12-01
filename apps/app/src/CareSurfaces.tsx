// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/emergencyResponse.md, "Story: Trigger unstoppable SOS with direct 911 fallback and BAA-gated dispatch"
import { AppWindow, Button, ListRow, Panel } from "@repo/ui";
import { Car, Music, Phone, Pill, ShieldAlert, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import type { CarePlatformSnapshot, CareServiceSurface } from "./carePlatform.vibe";
import { CheckInPanel } from "./care/CheckInPanel.tsx";
import { EmergencySurface } from "./care/EmergencySurface.tsx";
import { serviceAvailability } from "./care/availability.ts";
import { type RunCareAction, useCarePlatformActions, useCarePlatformSelector } from "./useApp.ts";

const SURFACE_META: Record<CareServiceSurface, { readonly title: string; readonly icon: ReactNode }> = {
  CallFamily: { title: "Call Family", icon: <Phone size={26} aria-hidden /> },
  Medications: { title: "Medications", icon: <Pill size={26} aria-hidden /> },
  RidesAndGroceries: { title: "Rides & Groceries", icon: <Car size={26} aria-hidden /> },
  EmergencyHelp: { title: "Emergency Help", icon: <ShieldAlert size={26} aria-hidden /> },
  Music: { title: "Music", icon: <Music size={26} aria-hidden /> },
  HomeAndConcierge: { title: "Home & Concierge", icon: <Wrench size={26} aria-hidden /> },
};

const selectNotice = ({ lastNotice }: CarePlatformSnapshot) => lastNotice;

function SurfaceBody({ surface, run }: { surface: CareServiceSurface; run: RunCareAction }) {
  return (
    <>
      {serviceAvailability[surface] === "NotSetUp" && (
        <Panel variant="white" className="p-5">
          <div className="text-lead font-bold text-foreground">Not set up on this tablet yet</div>
        </Panel>
      )}
      {surface === "EmergencyHelp" && <EmergencySurface run={run} />}
      {surface === "Medications" && <CheckInPanel run={run} />}
      {surface === "HomeAndConcierge" && (
        <Panel variant="white" className="flex flex-col items-start gap-3 p-5">
          <div className="text-body text-foreground">For a gas leak, flood or fire, use Emergency Help.</div>
          <Button variant="destructive" size="pill" onClick={() => void run((care) => care.openServiceSurface("EmergencyHelp"))}>
            <ShieldAlert size={22} aria-hidden />Emergency Help
          </Button>
        </Panel>
      )}
    </>
  );
}

export function CareSurfaceOverlay({ surface, covered }: { surface: CareServiceSurface; covered: boolean }) {
  const lastNotice = useCarePlatformSelector(selectNotice);
  const { run } = useCarePlatformActions();
  const meta = SURFACE_META[surface];

  return (
    <AppWindow
      inert={covered || undefined}
      aria-hidden={covered || undefined}
      title={meta.title}
      icon={meta.icon}
      closeLabel={`Close ${meta.title}`}
      onClose={() => void run((care) => care.closeServiceSurface())}
    >
      <div className="flex flex-col gap-4">
        {lastNotice && <ListRow role="status" title={lastNotice} />}
        <SurfaceBody surface={surface} run={run} />
      </div>
    </AppWindow>
  );
}
