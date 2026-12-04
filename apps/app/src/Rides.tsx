// spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/ridePlanning.md, "Story: Ride day"; spec/concierge/ridePlanning.md, "Story: The ride home"
import type { ReturnMode, Ride, RidePhase } from "@repo/concierge";
import { Alert, AppWindow, Button, EmptyState, ListRow, PageHeading, PageText, Panel, SignalBadge } from "@repo/ui";
import { Car, Check, MapPin, WifiOff, X } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { useCarePlatform, useCarePlatformActions, useWorkspaceSelector } from "./useApp.ts";

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;

const selectOnline = (w: { device: { connectivity: string } } | undefined) => w?.device.connectivity === "Online";

const savedPlaces = [
  { id: "clinic", name: "Main St Clinic", address: "214 Main Street", purpose: "MedicalAppointment" as const, fareCents: 1850 },
  { id: "pharmacy", name: "Greenway Pharmacy", address: "88 Oak Avenue", purpose: "Errand" as const, fareCents: 1400 },
  { id: "community", name: "Community Center", address: "410 Elm Street", purpose: "Errand" as const, fareCents: 1550 },
  { id: "grocer", name: "Neighborhood Market", address: "120 Cedar Lane", purpose: "Errand" as const, fareCents: 1600 },
];

const returnOptions: readonly { value: ReturnMode; label: string }[] = [
  { value: "ReturnAt", label: "Book ride home now" },
  { value: "ReturnWhenReady", label: "Call when I’m ready" },
  { value: "NoReturn", label: "One way" },
];

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function ridePhaseBadge(phase: RidePhase): { readonly label: string; readonly tone: "ok" | "info" | "warn" | "neutral" } {
  switch (phase) {
    case "Quoted":
      return { label: "Ready to book", tone: "info" };
    case "AwaitingCoSign":
      return { label: "Waiting for Susan", tone: "warn" };
    case "Requested":
      return { label: "Booked", tone: "ok" };
    case "DriverAssigned":
      return { label: "Driver on the way", tone: "ok" };
    case "CarHere":
      return { label: "Driver is here", tone: "ok" };
    case "OnTrip":
      return { label: "On the way", tone: "ok" };
    case "Arrived":
      return { label: "Arrived", tone: "ok" };
    case "NoCarCame":
      return { label: "No car came", tone: "warn" };
    case "Cancelled":
      return { label: "Cancelled", tone: "neutral" };
    case "Quoting":
      return { label: "Checking price", tone: "info" };
  }
}

export function Rides({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const online = useWorkspaceSelector(selectOnline);
  const [returnMode, setReturnMode] = useState<ReturnMode>("ReturnWhenReady");

  const { rides } = snapshot;
  const openRides = rides.rides.filter((r) => r.phase !== "Cancelled");
  const quotedRide: Ride | undefined = openRides.find((r) => r.phase === "Quoted");

  return (
    <AppWindow
      {...cover}
      title="Rides"
      icon={<Car size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Rides"
      onClose={onClose}
    >
      <div className="flex flex-col gap-6 pb-6">
        {!online ? (
          <Alert variant="caution" icon={<WifiOff size={24} aria-hidden />}>
            Last updated a few minutes ago. Booking or tracking a live car needs the internet.
          </Alert>
        ) : null}

        {snapshot.lastNotice ? <Alert variant="caution">{snapshot.lastNotice}</Alert> : null}

        {quotedRide ? (
          <Panel className="flex flex-col gap-4 p-6">
            <PageHeading level="title">Review your ride to {quotedRide.destination}</PageHeading>
            <div className="flex flex-col gap-1.5">
              <PageText>Pickup: Front entrance · about {quotedRide.quote.pickupEtaMin} min after booking</PageText>
              <PageText>Ride home: {returnOptions.find((o) => o.value === quotedRide.returnMode)?.label ?? quotedRide.returnMode}</PageText>
              <PageText>Price: {money(quotedRide.quote.fareCents)} – {money(quotedRide.quote.fareMaxCents)}</PageText>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <Button
                variant="prominent"
                size="pill"
                disabled={!online}
                onClick={() => void run((care) => care.bookRide(quotedRide.id))}
              >
                <Check size={22} aria-hidden />
                Book ride
              </Button>
              {quotedRide.coSignNeeded ? (
                <Button
                  variant="tinted"
                  size="pill"
                  disabled={!online}
                  onClick={() => void run((care) => care.askCaregiverToBookRide(quotedRide.id))}
                >
                  Ask Susan to OK it
                </Button>
              ) : null}
              <Button variant="plain" size="pill" onClick={() => void run((care) => care.cancelRide(quotedRide.id))}>
                <X size={20} aria-hidden />
                Cancel
              </Button>
            </div>
          </Panel>
        ) : null}

        {openRides.filter((r) => r.phase !== "Quoted").length > 0 ? (
          <section aria-label="Your rides" className="flex flex-col gap-3">
            <PageHeading level="title">Your rides</PageHeading>
            <div className="flex flex-col gap-3">
              {openRides.filter((r) => r.phase !== "Quoted").map((ride) => {
                const badge = ridePhaseBadge(ride.phase);
                return (
                  <Panel key={ride.id} variant="white" className="flex flex-col gap-3 p-5 shadow-tile">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-body-lg font-bold text-foreground">{ride.destination}</div>
                      <SignalBadge tone={badge.tone} size="sm">{badge.label}</SignalBadge>
                    </div>
                    {online && ride.driver.firstName ? (
                      <PageText tone="secondary">
                        Driver: {ride.driver.firstName} · {ride.driver.carModel} · Plate {ride.driver.plate}
                      </PageText>
                    ) : null}
                    <PageText tone="secondary">Estimated price: {money(ride.quote.fareCents)}</PageText>
                    <div className="flex flex-wrap gap-3">
                      {ride.returnMode === "ReturnWhenReady" && ride.phase === "Arrived" ? (
                        <Button
                          variant="prominent"
                          size="compact"
                          disabled={!online}
                          onClick={() => void run((care) => care.triggerReadyToGoHome(ride.id, `${ride.id}-home`))}
                        >
                          Ready to go home
                        </Button>
                      ) : null}
                      {ride.phase !== "Arrived" ? (
                        <Button variant="tinted-warn" size="compact" onClick={() => void run((care) => care.cancelRide(ride.id))}>
                          Cancel ride
                        </Button>
                      ) : null}
                    </div>
                  </Panel>
                );
              })}
            </div>
          </section>
        ) : null}

        <section aria-label="Where to?" className="flex flex-col gap-3">
          <PageHeading level="title">Where to?</PageHeading>
          <div className="flex flex-wrap gap-2.5">
            {returnOptions.map((option) => (
              <Button
                key={option.value}
                variant={returnMode === option.value ? "prominent" : "tinted"}
                size="compact"
                onClick={() => setReturnMode(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
          {savedPlaces.length === 0 ? (
            <EmptyState title="No saved places yet" />
          ) : (
            <div className="flex flex-col gap-2.5">
              {savedPlaces.map((place) => (
                <ListRow
                  key={place.id}
                  leading={<MapPin size={24} strokeWidth={2} className="text-primary" aria-hidden />}
                  title={place.name}
                  subtitle={`${place.address} · around ${money(place.fareCents)}`}
                  trailing={
                    <Button
                      variant="prominent"
                      size="compact"
                      disabled={!online}
                      onClick={() =>
                        void run((care) =>
                          care.prepareAndQuoteRide({
                            id: `ride-${place.id}-${rides.rides.length + 1}`,
                            destination: place.name,
                            purpose: place.purpose,
                            calendarRef: "",
                            whenMode: "Now",
                            whenMin: rides.clock + 20,
                            returnMode,
                            fareCents: place.fareCents,
                            provider: "UberHealth",
                          }),
                        )
                      }
                    >
                      Check price
                    </Button>
                  }
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </AppWindow>
  );
}
