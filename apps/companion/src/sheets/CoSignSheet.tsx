// spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"
import {
  Alert,
  ApprovalCard,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  SignalBadge,
} from "@repo/ui";
import { Exit } from "effect";
import { Video } from "lucide-react";
import {
  approveNeedsFaceId,
  hireSheetOf,
  orderSheetOf,
  rideSheetOf,
  sheetShowsAddress,
  spendingLimits,
  type SheetStatus,
} from "../../gen/companion__servicesHub.ts";
import type { Deliveries } from "../../gen/concierge__groceryAndErrands.ts";
import { askOf, priceCeiling, type Services } from "../../gen/concierge__homeServices.ts";
import type { Rides } from "../../gen/concierge__ridePlanning.ts";
import { formatCents, type CoSignTarget } from "../companionTypes.ts";
import {
  useActionFeedback,
  useBillCoSignState,
  useDeliveriesSelector,
  useRidesSelector,
  useSeniorLabel,
  useServicesSelector,
} from "../useCompanion.ts";

const selectRides = (rides: Rides) => rides;
const selectDeliveries = (deliveries: Deliveries) => deliveries;
const selectServices = (services: Services) => services;

function sheetStatusText(status: SheetStatus, ref: string, seniorLabel: string): string {
  switch (status) {
    case "NeedsYourOk":
      return "Needs your OK";
    case "Sending":
      return "Sending…";
    case "WaitingForHerTap":
      return `Waiting for ${seniorLabel || "her"} to check out`;
    case "Booked":
      return ref ? `Booked · #${ref}` : "Booked";
    case "Ordered":
      return ref ? `Ordered · #${ref}` : "Ordered";
    case "DidntGoThrough":
      return "Didn't go through · Try again";
    case "NoSheet":
      return "Updated";
  }
}

export function CoSignSheet({
  target,
  onClose,
}: {
  readonly target: CoSignTarget | null;
  readonly onClose: () => void;
}) {
  const rides = useRidesSelector(selectRides);
  const deliveries = useDeliveriesSelector(selectDeliveries);
  const services = useServicesSelector(selectServices);
  const billState = useBillCoSignState();
  const seniorLabel = useSeniorLabel();
  const { error, run } = useActionFeedback();

  if (target === null) return null;

  const limits = spendingLimits(rides, deliveries, services);
  const nameForHer = seniorLabel || "her";
  const callHer = () => {
    void run((shell) => shell.startVideoCall(false, "co-sign")).then((exit) => {
      if (Exit.isSuccess(exit)) onClose();
    });
  };

  if (target.kind === "ride") {
    const ride = rides.rides.find((item) => item.id === target.id);
    if (!ride) return null;
    const status = rideSheetOf(ride);
    const totalCents = ride.quote.fareMaxCents + (ride.returnMode === "NoReturn" ? 0 : ride.quote.returnFareCents);
    const needsFaceId = approveNeedsFaceId("ARide", totalCents, limits);
    return (
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent closeLabel="Close request sheet">
          <DialogTitle>Ride for {nameForHer}</DialogTitle>
          {error ? <Alert variant="caution">{error}</Alert> : null}
          <SignalBadge tone={status === "Booked" ? "ok" : status === "NeedsYourOk" ? "warn" : "info"} size="sm">
            {sheetStatusText(status, ride.vendorRef, nameForHer)}
          </SignalBadge>
          <ApprovalCard
            category="ride"
            title={`Ride to ${ride.destination}`}
            vendor={ride.quote.provider === "LyftConcierge" ? "Lyft Concierge" : "Uber Health"}
            amount={formatCents(totalCents)}
            anomalyLabel={needsFaceId ? "Face ID required" : undefined}
            items={[
              { id: "pickup", label: `Pickup: ${ride.pickup}`, amount: formatCents(ride.quote.fareMaxCents) },
              ...(ride.returnMode === "NoReturn"
                ? []
                : [{ id: "return", label: "Ride home", amount: formatCents(ride.quote.returnFareCents) }]),
            ]}
            approveLabel="Approve"
            declineLabel="Not now"
            pending={status !== "NeedsYourOk"}
            onApprove={() => {
              void run((shell) => shell.approveRide(ride.id)).then((exit) => {
                if (Exit.isSuccess(exit)) onClose();
              });
            }}
            onDecline={() => {
              void run((shell) => shell.declineRide(ride.id)).then((exit) => {
                if (Exit.isSuccess(exit)) onClose();
              });
            }}
          />
          <Button variant="outline" size="md" className="min-h-12 rounded-full text-control font-bold" onClick={callHer}>
            <Video aria-hidden size={18} />
            Video call {nameForHer}
          </Button>
        </DialogContent>
      </Dialog>
    );
  }

  if (target.kind === "order") {
    const order = deliveries.orders.find((item) => item.id === target.id);
    if (!order) return null;
    const status = orderSheetOf(order);
    const needsFaceId = approveNeedsFaceId("AnOrder", order.totalCents, limits);
    return (
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent closeLabel="Close request sheet">
          <DialogTitle>Delivery for {nameForHer}</DialogTitle>
          {error ? <Alert variant="caution">{error}</Alert> : null}
          <SignalBadge tone={status === "Ordered" ? "ok" : status === "NeedsYourOk" ? "warn" : "info"} size="sm">
            {sheetStatusText(status, order.receiptRef, nameForHer)}
          </SignalBadge>
          <ApprovalCard
            category="grocery"
            title={`${order.kind} order (${order.itemCount} items)`}
            vendor={order.channel}
            amount={formatCents(order.totalCents)}
            anomalyLabel={needsFaceId ? "Face ID required" : order.restricted ? "Restricted item" : undefined}
            items={[
              { id: "items", label: `${order.itemCount} items`, amount: formatCents(order.totalCents) },
              { id: "note", label: order.deliveryNote, amount: order.totalKnown ? "Exact" : "Estimate" },
            ]}
            privacyNote={`Approving lets ${nameForHer} tap Check out on her tablet.`}
            approveLabel="Approve"
            declineLabel="Not now"
            pending={status !== "NeedsYourOk"}
            onApprove={() => {
              void run((shell) => shell.approveOrder(order.id)).then((exit) => {
                if (Exit.isSuccess(exit)) onClose();
              });
            }}
            onDecline={() => {
              void run((shell) => shell.declineOrder(order.id)).then((exit) => {
                if (Exit.isSuccess(exit)) onClose();
              });
            }}
          />
          <Button variant="outline" size="md" className="min-h-12 rounded-full text-control font-bold" onClick={callHer}>
            <Video aria-hidden size={18} />
            Video call {nameForHer}
          </Button>
        </DialogContent>
      </Dialog>
    );
  }

  if (target.kind === "hire") {
    const job = services.jobs.find((item) => item.id === target.jobId);
    if (!job) return null;
    const proId = target.proId || job.pickedPro;
    const ask = askOf(services, job.id, proId);
    const totalCents = priceCeiling(ask.priceKind, ask.priceCents, ask.priceHiCents);
    const status = hireSheetOf(job);
    const needsFaceId = approveNeedsFaceId("AHire", totalCents, limits);
    const showAddress = sheetShowsAddress(job.phase, job.addressReleased);
    return (
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent closeLabel="Close request sheet">
          <DialogTitle>Home service for {nameForHer}</DialogTitle>
          {error ? <Alert variant="caution">{error}</Alert> : null}
          <SignalBadge tone={status === "Booked" ? "ok" : status === "NeedsYourOk" ? "warn" : "info"} size="sm">
            {sheetStatusText(status, job.bookedEvidence, nameForHer)}
          </SignalBadge>
          <ApprovalCard
            category="home-service"
            title={job.summary}
            vendor={proId || job.category}
            amount={formatCents(totalCents)}
            anomalyLabel={needsFaceId ? "Face ID required" : undefined}
            items={[
              { id: "category", label: job.category, amount: formatCents(totalCents) },
              ...(showAddress && services.homeAddress ? [{ id: "addr", label: services.homeAddress, amount: "Shared" }] : []),
            ]}
            privacyNote={showAddress ? "Address shared with the hired business." : "Her address stays private until approved."}
            approveLabel="Approve"
            declineLabel="Not now"
            pending={status !== "NeedsYourOk" && job.phase !== "PricesReady"}
            onApprove={() => {
              void run((shell) => shell.approveHire(job.id, proId)).then((exit) => {
                if (Exit.isSuccess(exit)) onClose();
              });
            }}
            onDecline={() => {
              void run((shell) => shell.declineHire(job.id)).then((exit) => {
                if (Exit.isSuccess(exit)) onClose();
              });
            }}
          />
          <Button variant="outline" size="md" className="min-h-12 rounded-full text-control font-bold" onClick={callHer}>
            <Video aria-hidden size={18} />
            Video call {nameForHer}
          </Button>
        </DialogContent>
      </Dialog>
    );
  }

  const bill = billState.bills.find((item) => item.id === target.id);
  if (!bill) return null;
  const needsFaceId = limits.askEveryTime || bill.amountCents > limits.servicesCents;
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent closeLabel="Close request sheet">
        <DialogTitle>Bill for {nameForHer}</DialogTitle>
        {error ? <Alert variant="caution">{error}</Alert> : null}
        <ApprovalCard
          category="bill"
          title={bill.title}
          vendor={bill.payee}
          amount={formatCents(bill.amountCents)}
          anomalyLabel={needsFaceId ? "Face ID required" : undefined}
          items={[{ id: "due", label: bill.dueLabel, amount: formatCents(bill.amountCents) }]}
          approveLabel="Approve"
          declineLabel="Not now"
          pending={bill.status !== "NeedsYourOk"}
          onApprove={() => {
            void run((shell) => shell.approveBill(bill.id)).then((exit) => {
              if (Exit.isSuccess(exit)) onClose();
            });
          }}
          onDecline={() => {
            void run((shell) => shell.declineBill(bill.id)).then((exit) => {
              if (Exit.isSuccess(exit)) onClose();
            });
          }}
        />
        <Button variant="outline" size="md" className="min-h-12 rounded-full text-control font-bold" onClick={callHer}>
          <Video aria-hidden size={18} />
          Video call {nameForHer}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
