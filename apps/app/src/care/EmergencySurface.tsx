// spec/shared/emergencyResponse.md, "Story: Trigger unstoppable SOS with direct 911 fallback and BAA-gated dispatch"; spec/concierge/homeServices.md, "Story: Override vendor dispatch immediately on urgent home hazards"
import { Button, Panel, StopSafeZonePill } from "@repo/ui";
import { Flame, Phone, RotateCw, ShieldAlert } from "lucide-react";
import type { CarePlatformSnapshot } from "../carePlatform.vibe";
import { type RunCareAction, shallowEqual, useCarePlatformSelector } from "../useApp.ts";
import { deliveryWords, dialWords } from "./words.ts";

const HAZARDS = [
  { hazard: "GasLeak", label: "Gas Leak", advice: "Gas leak: get outside if you can, then call 911." },
  { hazard: "ActiveFlood", label: "Water Flood", advice: "Flood: move somewhere dry and safe, then call 911." },
  { hazard: "ElectricalFire", label: "Electrical Fire", advice: "Fire: get outside if you can, then call 911." },
] as const;

const selectEmergencyCare = ({ emergency, sosCountdownSec, sosDelivery, lastDial, hazard }: CarePlatformSnapshot) =>
  ({ emergency, sosCountdownSec, sosDelivery, lastDial, hazard });

export function EmergencySurface({ run }: { run: RunCareAction }) {
  const { emergency, sosCountdownSec, sosDelivery, lastDial, hazard } = useCarePlatformSelector(selectEmergencyCare, shallowEqual);
  const active = emergency.phase === "EmergencyActive";
  const advice = HAZARDS.find((item) => item.hazard === hazard)?.advice;

  return (
    <div className="flex flex-col gap-5">
      <Panel variant="white" className="flex flex-col gap-4 bg-destructive-soft/60 p-5">
        <div className="flex flex-col gap-1" role="status">
          <div className="text-lead font-bold text-destructive">
            {active ? deliveryWords[sosDelivery] : sosCountdownSec !== null ? `Sending SOS in ${sosCountdownSec}s` : "Do you need help?"}
          </div>
          {advice && <div className="text-body font-bold text-foreground">{advice}</div>}
          <div className="text-control text-foreground">
            {lastDial ? dialWords[lastDial] : "For life-threatening emergencies, call 911 directly."}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!active && sosCountdownSec === null && (
            <Button variant="destructive" size="pill" onClick={() => void run((care) => care.startSosCountdown())}>
              <ShieldAlert size={22} aria-hidden />Call for Help (10s)
            </Button>
          )}
          {sosCountdownSec !== null && (
            <>
              <StopSafeZonePill kind="emergency-cancel" countdown={`${sosCountdownSec}s`}
                onClick={() => void run((care) => care.cancelSosCountdown())} />
              <Button variant="destructive" size="compact" onClick={() => void run((care) => care.triggerEmergencySos())}>
                Send Now
              </Button>
            </>
          )}
          <Button variant="warn" size="pill" onClick={() => void run((care) => care.call911())}>
            <Phone size={22} aria-hidden />Call 911 Now
          </Button>
          {active && sosDelivery === "Unreachable" && (
            <Button variant="capsule" size="compact" onClick={() => void run((care) => care.retryEmergencySos())}>
              <RotateCw size={20} aria-hidden />Try Alert Again
            </Button>
          )}
          {active && (
            <Button variant="capsule" size="compact" onClick={() => void run((care) => care.resolveEmergency())}>
              End Emergency
            </Button>
          )}
        </div>
      </Panel>

      <Panel variant="white" className="flex flex-col gap-3 bg-destructive-soft/50 p-5">
        <div className="text-body font-bold text-destructive">Home Emergency?</div>
        <div className="flex flex-wrap gap-3">
          {HAZARDS.map((item) => (
            <Button key={item.hazard} variant="destructive" size="compact"
              onClick={() => void run((care) => care.reportHomeHazard(item.hazard))}>
              <Flame size={20} aria-hidden />{item.label}
            </Button>
          ))}
        </div>
      </Panel>
    </div>
  );
}
