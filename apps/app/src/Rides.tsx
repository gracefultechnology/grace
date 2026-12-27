// spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/ridePlanning.md, "Story: Ride day"; spec/concierge/ridePlanning.md, "Story: The ride home"
import { type ReturnMode, type Ride, type TripPurpose, type WhenMode, awaitsAnswer, tapMayBook } from "@repo/concierge";
import { Alert, AppWindow, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, Input, ListRow, PageHeading, PageText, Panel, SignalBadge } from "@repo/ui";
import { Car, Check, MapPin, X } from "lucide-react";
import { useState } from "react";
import { OfflineSurfaceBanner } from "./NoInternet.tsx";
import { pendingRideFor, ridesAt } from "./care/model.vibe";
import { type Covered, useCareSurface, useMinute } from "./useApp.ts";

const savedPlaces = [
  { id: "clinic", name: "Main St Clinic", address: "214 Main Street", purpose: "MedicalAppointment" as const, fareCents: 1850 },
  { id: "pharmacy", name: "Greenway Pharmacy", address: "88 Oak Avenue", purpose: "Errand" as const, fareCents: 1400 },
  { id: "community", name: "Community Center", address: "410 Elm Street", purpose: "Errand" as const, fareCents: 1550 },
  { id: "grocer", name: "Neighborhood Market", address: "120 Cedar Lane", purpose: "Errand" as const, fareCents: 1600 },
];

const whenOptions: readonly { readonly value: WhenMode; readonly label: string }[] = [
  { value: "Now", label: "Leave now" },
  { value: "PickupAt", label: "Pick a time" },
];

const returnOptions: readonly { readonly value: ReturnMode; readonly label: string }[] = [
  { value: "ReturnAt", label: "Book ride home now" },
  { value: "ReturnWhenReady", label: "Call when I’m ready" },
  { value: "NoReturn", label: "One way" },
];

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function defaultPickupTime(whenMin: number | undefined, clock: number): string {
  const offsetMin = whenMin !== undefined && whenMin > clock ? whenMin - clock : 60;
  const target = new Date(Date.now() + offsetMin * 60_000);
  const hh = String(target.getHours()).padStart(2, "0");
  const mm = String(target.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function scheduledWhenMin(pickupTime: string, clock: number): number {
  const parts = pickupTime.split(":");
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return clock + 60;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const pickedMin = hours * 60 + minutes;
  const diff = pickedMin > nowMin ? pickedMin - nowMin : pickedMin + 24 * 60 - nowMin;
  return clock + Math.max(20, diff);
}

function ridePhaseBadge(ride: Ride, helperName: string): { readonly label: string; readonly tone: "ok" | "info" | "warn" | "neutral" } {
  switch (ride.phase) {
    case "Quoted":
      return { label: "Ready to book", tone: "info" };
    case "AwaitingCoSign":
      return { label: `Waiting for ${helperName}`, tone: "warn" };
    case "Requested":
      return ride.vendorRef ? { label: "Booked", tone: "ok" } : { label: "Booking your ride…", tone: "info" };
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
      return ride.leg === "RideHome" ? { label: "Price unavailable", tone: "warn" } : { label: "Checking price", tone: "info" };
  }
}

export function Rides({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const { snapshot, run, online, helperName } = useCareSurface();
  const { rideDraft } = snapshot;
  const rides = ridesAt(snapshot.rides, useMinute().getTime());

  const draftKey = rideDraft ? `${rideDraft.destination}|${rideDraft.calendarRef}|${rideDraft.purpose}|${rideDraft.whenMin ?? ""}` : "";
  const [syncedDraftKey, setSyncedDraftKey] = useState(draftKey);
  const [destination, setDestination] = useState(rideDraft?.destination ?? "");
  const [calendarRef, setCalendarRef] = useState(rideDraft?.calendarRef ?? "");
  const [purpose, setPurpose] = useState<TripPurpose>(rideDraft?.purpose ?? "Errand");
  const [whenMode, setWhenMode] = useState<WhenMode>(rideDraft?.whenMin !== undefined ? "PickupAt" : "Now");
  const [pickupTime, setPickupTime] = useState(() => defaultPickupTime(rideDraft?.whenMin, rides.clock));
  const [draftWhenMin, setDraftWhenMin] = useState<number | undefined>(rideDraft?.whenMin);
  const [returnMode, setReturnMode] = useState<ReturnMode>("ReturnWhenReady");
  const [cancelTarget, setCancelTarget] = useState<Ride | null>(null);

  if (draftKey !== "" && draftKey !== syncedDraftKey && rideDraft) {
    setSyncedDraftKey(draftKey);
    setDestination(rideDraft.destination);
    setCalendarRef(rideDraft.calendarRef);
    setPurpose(rideDraft.purpose);
    setDraftWhenMin(rideDraft.whenMin);
    if (rideDraft.whenMin !== undefined) {
      setWhenMode("PickupAt");
      setPickupTime(defaultPickupTime(rideDraft.whenMin, rides.clock));
    }
  }

  const openRides = rides.rides.filter((r) => r.phase !== "Cancelled");
  const quotedRide: Ride | undefined = openRides.find((r) => r.phase === "Quoted");
  const bookedRides = openRides.filter((r) => r.phase !== "Quoted");

  const resolvedWhenMin = whenMode === "Now"
    ? rides.clock + 20
    : draftWhenMin !== undefined
      ? Math.max(rides.clock + 20, draftWhenMin)
      : scheduledWhenMin(pickupTime, rides.clock);

  const requestCustomQuote = () => {
    const clean = destination.trim();
    if (clean === "") return;
    const matchedPlace = savedPlaces.find((p) => p.name.toLowerCase() === clean.toLowerCase());
    void run((care) =>
      care.prepareAndQuoteRide({
        id: `ride-custom-${rides.rides.length + 1}`,
        destination: clean,
        purpose: matchedPlace?.purpose ?? purpose,
        calendarRef,
        whenMode,
        whenMin: resolvedWhenMin,
        returnMode,
        fareCents: matchedPlace?.fareCents ?? 1750,
        provider: "UberHealth",
      }),
    );
  };

  return (
    <AppWindow
      {...cover}
      title="Rides"
      icon={<Car size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Rides"
      onClose={onClose}
    >
      <div className="flex flex-col gap-6 pb-6">
        <OfflineSurfaceBanner line="Booking or tracking a ride needs the internet." />

        {snapshot.lastNotice ? <Alert variant="caution">{snapshot.lastNotice}</Alert> : null}

        {openRides.some((ride) => ride.phase === "Requested" && !ride.vendorRef) ? (
          <Button variant="tinted" size="pill" disabled={!online}
            data-story='spec/concierge/ridePlanning.md, "Story: Ride day"' data-quint="canAcceptRequest"
            onClick={() => void run((care) => care.checkRideRequest())}>
            Check ride status
          </Button>
        ) : null}

        {quotedRide ? (
          <QuotedRideCard
            ride={quotedRide}
            online={online}
            helperName={helperName}
            onBook={() => void run((care) => care.bookRide(quotedRide.id))}
            onAskCaregiver={() => void run((care) => care.askCaregiverToBookRide(quotedRide.id))}
            onCancel={() => setCancelTarget(quotedRide)}
          />
        ) : null}

        {bookedRides.length > 0 ? (
          <BookedRidesSection
            rides={bookedRides}
            notReceived={snapshot.ridesNotReceived}
            clock={rides.clock}
            online={online}
            helperName={helperName}
            onBook={(id) => void run((care) => care.bookRide(id))}
            onReadyHome={(id, homeId) => void run((care) => care.triggerReadyToGoHome(id, homeId))}
            onCancel={(ride) => setCancelTarget(ride)}
          />
        ) : null}

        <section aria-label="Where to?" className="flex flex-col gap-4">
          <PageHeading level="title">Where to?</PageHeading>
          <Panel className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="ride-destination" className="text-body-lg font-bold text-foreground">
                Destination
              </label>
              <Input
                id="ride-destination"
                placeholder="Type an address or place"
                value={destination}
                onChange={(event) => {
                  setDestination(event.currentTarget.value);
                  setCalendarRef("");
                }}
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-body-lg font-bold text-foreground">When</span>
              <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="When to leave">
                {whenOptions.map((option) => {
                  const selected = whenMode === option.value;
                  return (
                    <Button
                      key={option.value}
                      role="radio"
                      aria-checked={selected}
                      variant="tinted"
                      size="pill"
                      className={selected ? "ring-2 ring-primary" : undefined}
                      onClick={() => setWhenMode(option.value)}
                    >
                      {option.label}
                    </Button>
                  );
                })}
              </div>
              {whenMode === "PickupAt" ? (
                <div className="flex max-w-[260px] flex-col gap-1.5 pt-1">
                  <label htmlFor="ride-pickup-time" className="text-body font-bold text-foreground">
                    Pickup time
                  </label>
                  <Input
                    id="ride-pickup-time"
                    type="time"
                    value={pickupTime}
                    onChange={(event) => {
                      setPickupTime(event.currentTarget.value);
                      setDraftWhenMin(undefined);
                    }}
                  />
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-body-lg font-bold text-foreground">Ride home</span>
              <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Ride home">
                {returnOptions.map((option) => {
                  const selected = returnMode === option.value;
                  return (
                    <Button
                      key={option.value}
                      role="radio"
                      aria-checked={selected}
                      variant="tinted"
                      size="pill"
                      className={selected ? "ring-2 ring-primary" : undefined}
                      onClick={() => setReturnMode(option.value)}
                    >
                      {option.label}
                    </Button>
                  );
                })}
              </div>
            </div>

            <div>
              <Button
                variant={quotedRide ? "tinted" : "prominent"}
                size="pill"
                disabled={!online || destination.trim() === "" || pendingRideFor(rides, destination, calendarRef)}
                onClick={requestCustomQuote}
              >
                Get a price
              </Button>
            </div>
          </Panel>

          <SavedPlacesSection
            online={online}
            whenMode={whenMode}
            resolvedWhenMin={resolvedWhenMin}
            returnMode={returnMode}
            rideCount={rides.rides.length}
            pending={(place) => pendingRideFor(rides, place.name, "")}
            onQuote={(place) =>
              void run((care) =>
                care.prepareAndQuoteRide({
                  id: `ride-${place.id}-${rides.rides.length + 1}`,
                  destination: place.name,
                  purpose: place.purpose,
                  calendarRef: "",
                  whenMode,
                  whenMin: resolvedWhenMin,
                  returnMode,
                  fareCents: place.fareCents,
                  provider: "UberHealth",
                }),
              )
            }
          />
        </section>

        <RideCancelDialog
          cancelTarget={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onConfirm={(id) => {
            void run((care) => care.cancelRide(id));
            setCancelTarget(null);
          }}
        />
      </div>
    </AppWindow>
  );
}

function QuotedRideCard({
  ride,
  online,
  helperName,
  onBook,
  onAskCaregiver,
  onCancel,
}: {
  ride: Ride;
  online: boolean;
  helperName: string;
  onBook: () => void;
  onAskCaregiver: () => void;
  onCancel: () => void;
}) {
  return (
    <Panel className="flex flex-col gap-4 p-6">
      <PageHeading level="title">Review your ride to {ride.destination}</PageHeading>
      {ride.noLongerFits && <Alert variant="caution">Your appointment changed. Cancel this quote and check the new time before booking.</Alert>}
      <div className="flex flex-col gap-1.5">
        <PageText>Pickup: {ride.leg === "RideHome" ? ride.pickup : ride.driverNote || "Front entrance"} · about {ride.quote.pickupEtaMin} min after booking</PageText>
        {ride.leg === "Outbound" && <PageText>Ride home: {returnOptions.find((o) => o.value === ride.returnMode)?.label ?? ride.returnMode}</PageText>}
        <PageText>{ride.leg === "RideHome" ? "Estimated price" : "Price"}: {money(ride.quote.fareCents)} – {money(ride.quote.fareMaxCents)}</PageText>
      </div>
      <div className="flex flex-wrap gap-3 pt-1">
        <Button variant="prominent" size="pill" disabled={!online || ride.noLongerFits || ride.coSignNeeded} onClick={onBook}
          data-story='spec/concierge/ridePlanning.md, "Story: Book a ride"' data-quint="bookRide" data-tablet-only="true">
          <Check size={22} aria-hidden />
          Book ride
        </Button>
        {ride.coSignNeeded ? (
          <Button variant="tinted" size="pill" disabled={!online || ride.noLongerFits} onClick={onAskCaregiver}>
            Ask {helperName} to OK it
          </Button>
        ) : null}
        <Button variant="tinted-warn" size="pill" onClick={onCancel}>
          <X size={20} aria-hidden />
          Cancel
        </Button>
      </div>
    </Panel>
  );
}

function BookedRidesSection({
  rides,
  notReceived,
  clock,
  online,
  helperName,
  onBook,
  onReadyHome,
  onCancel,
}: {
  rides: readonly Ride[];
  notReceived: readonly string[];
  clock: number;
  online: boolean;
  helperName: string;
  onBook: (id: string) => void;
  onReadyHome: (id: string, homeId: string) => void;
  onCancel: (ride: Ride) => void;
}) {
  return (
    <section aria-label="Your rides" className="flex flex-col gap-3">
      <PageHeading level="title">Your rides</PageHeading>
      <div className="flex flex-col gap-3">
        {rides.map((ride) => {
          const lost = awaitsAnswer(ride) && notReceived.includes(ride.id);
          const badge = lost ? { label: "Not booked", tone: "warn" as const } : ridePhaseBadge(ride, helperName);
          return (
            <Panel key={ride.id} variant="white" className="flex flex-col gap-3 p-5 shadow-tile">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-body-lg font-bold text-foreground">{ride.destination}</div>
                <SignalBadge tone={badge.tone} size="sm">{badge.label}</SignalBadge>
              </div>
              {ride.noLongerFits && <Alert variant="caution">Your appointment changed. Check your ride before you travel.</Alert>}
              {online && ride.driver.firstName ? (
                <PageText tone="secondary">
                  Driver: {ride.driver.firstName} · {ride.driver.carModel} · Plate {ride.driver.plate}
                </PageText>
              ) : ride.phase === "Requested" ? (
                <PageText tone="secondary">{lost ? "The ride service didn’t get this request. No car is booked." : ride.vendorRef ? "Looking for a driver…" : "Waiting for the ride service to confirm."}</PageText>
              ) : null}
              {ride.quote.fareCents > 0 && <PageText tone="secondary">Estimated price: {money(ride.quote.fareCents)}</PageText>}
              <div className="flex flex-wrap gap-3">
                {lost && tapMayBook({ ...ride, phase: "Quoted" }, clock, "SeniorOwner") ? (
                  <Button variant="prominent" size="pill" disabled={!online} onClick={() => onBook(ride.id)}
                    data-story='spec/concierge/ridePlanning.md, "Story: Book a ride"' data-quint="bookRide" data-tablet-only="true">
                    Book ride
                  </Button>
                ) : null}
                {ride.leg === "RideHome" && ride.phase === "Quoting" ? (
                  <Button variant="tinted" size="pill" disabled={!online || ride.noLongerFits}
                    data-story='spec/concierge/ridePlanning.md, "Story: Book a ride"' data-quint="quoteRide"
                    onClick={() => onReadyHome(ride.returnOf, ride.id)}>
                    Check return price
                  </Button>
                ) : null}
                {ride.leg === "Outbound" && ride.returnMode === "ReturnWhenReady" && ride.phase === "Arrived" && !ride.rideHomeId ? (
                  <Button variant="tinted" size="pill" disabled={!online}
                    data-story='spec/concierge/ridePlanning.md, "Story: The ride home"' data-quint="triggerReadyToGoHome"
                    onClick={() => onReadyHome(ride.id, `${ride.id}-home`)}>
                    Ready to go home
                  </Button>
                ) : null}
                {ride.phase !== "Arrived" ? (
                  <Button variant="tinted-warn" size="pill" onClick={() => onCancel(ride)}>
                    Cancel ride
                  </Button>
                ) : null}
              </div>
            </Panel>
          );
        })}
      </div>
    </section>
  );
}

function SavedPlacesSection({
  online,
  pending,
  onQuote,
}: {
  online: boolean;
  whenMode: WhenMode;
  resolvedWhenMin: number;
  returnMode: ReturnMode;
  rideCount: number;
  pending: (place: (typeof savedPlaces)[number]) => boolean;
  onQuote: (place: (typeof savedPlaces)[number]) => void;
}) {
  return (
    <>
      <PageHeading level="section">Saved places</PageHeading>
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
                  variant="tinted"
                  size="pill"
                  disabled={!online || pending(place)}
                  onClick={() => onQuote(place)}
                >
                  Check price
                </Button>
              }
            />
          ))}
        </div>
      )}
    </>
  );
}

function RideCancelDialog({
  cancelTarget,
  onClose,
  onConfirm,
}: {
  cancelTarget: Ride | null;
  onClose: () => void;
  onConfirm: (id: string) => void;
}) {
  return (
    <Dialog open={cancelTarget !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="gap-4">
        <DialogTitle>Cancel your ride to {cancelTarget?.destination}?</DialogTitle>
        <PageText tone="secondary">
          {cancelTarget && cancelTarget.cancelFeeCents > 0
            ? `The ride service may charge a ${money(cancelTarget.cancelFeeCents)} cancellation fee.`
            : cancelTarget && (cancelTarget.phase === "Requested" || cancelTarget.phase === "DriverAssigned" || cancelTarget.phase === "CarHere")
              ? "Cancelling after a driver is requested may have a cancellation fee."
              : "This will clear the ride quote. You can check prices again any time."}
        </PageText>
        <DialogActions>
          <Button
            variant="tinted-warn"
            size="pill"
            onClick={() => {
              if (cancelTarget) onConfirm(cancelTarget.id);
            }}
          >
            Cancel ride
          </Button>
          <Button variant="tinted" size="pill" onClick={onClose}>
            Keep ride
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
