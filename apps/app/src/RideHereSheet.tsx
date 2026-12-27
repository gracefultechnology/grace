// spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"; spec/concierge/ridePlanning.md, "Story: Ride day"
import { homePaused } from "@repo/shared";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, PageText, Panel, SignalBadge } from "@repo/ui";
import { Car, Check, Clock } from "lucide-react";
import { useState } from "react";
import { OverPage } from "./PageLayer.tsx";
import { useCarePlatform, useCarePlatformActions } from "./useApp.ts";

export function RideHereSheet() {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const [acknowledgedId, setAcknowledgedId] = useState<string | null>(null);

  const hazardActive = homePaused(snapshot.circle);
  const inCall = snapshot.remote.phase === "Ringing" || snapshot.remote.phase === "Live";
  const carHereRide = snapshot.rides.rides.find((r) => r.phase === "CarHere");
  const open = !hazardActive && !inCall && carHereRide !== undefined && acknowledgedId !== carHereRide.id;

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && carHereRide) setAcknowledgedId(carHereRide.id); }}>
      {open && <OverPage aria-hidden className="fixed inset-0 z-[49] pointer-events-none" />}
      <DialogContent className="gap-5">
        <div className="flex items-center gap-3 text-ok">
          <Car size={30} strokeWidth={2.2} aria-hidden />
          <DialogTitle>Your car is here</DialogTitle>
        </div>

        {carHereRide ? (
          <Panel className="flex flex-col gap-3">
            <PageText>Ride to {carHereRide.destination}</PageText>
            {carHereRide.driver.firstName ? (
              <div className="flex flex-wrap items-center gap-3">
                <PageText tone="secondary">
                  Driver: {carHereRide.driver.firstName} · {carHereRide.driver.carModel}
                </PageText>
                {carHereRide.driver.plate ? (
                  <SignalBadge tone="ok" size="md">Plate {carHereRide.driver.plate}</SignalBadge>
                ) : null}
              </div>
            ) : null}
          </Panel>
        ) : null}

        <DialogActions className="flex-wrap">
          {carHereRide ? (
            <>
              <Button
                variant="prominent"
                size="pill"
                data-story='spec/concierge/ridePlanning.md, "Story: Ride day"'
                data-quint="reportRideEvent"
                onClick={() => {
                  setAcknowledgedId(carHereRide.id);
                  void run((care) => care.reportRideHereAck(carHereRide.id, "comingOut"));
                }}
              >
                <Check size={22} aria-hidden />
                I’m coming out
              </Button>
              <Button
                variant="tinted"
                size="pill"
                data-story='spec/concierge/ridePlanning.md, "Story: Ride day"'
                data-quint="reportRideEvent"
                onClick={() => {
                  setAcknowledgedId(carHereRide.id);
                  void run((care) => care.reportRideHereAck(carHereRide.id, "needAMinute"));
                }}
              >
                <Clock size={22} aria-hidden />
                I need a minute
              </Button>
            </>
          ) : null}
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
