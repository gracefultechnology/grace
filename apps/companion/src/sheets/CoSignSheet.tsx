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
  applicationSheetOf,
  approveNeedsFaceId,
  billSheetOf,
  hireSheetOf,
  orderSheetOf,
  rideSheetOf,
  sheetShowsAddress,
  spendingLimits,
  type SheetStatus,
} from "../../gen/companion__servicesHub.ts";
import { askOf, priceCeiling } from "../../gen/concierge__homeServices.ts";
import { programOf } from "../../gen/shared__benefits.ts";
import { formatCents, formatShortMinute, type CoSignTarget } from "../companionTypes.ts";
import {
  selectWhole,
  useActionFeedback,
  useBenefitsSelector,
  useBillPaySelector,
  useDeliveriesSelector,
  useRidesSelector,
  useSeniorLabel,
  useServicesSelector,
  useUiMetaState,
} from "../useCompanion.ts";

function sheetStatusText(
  status: Exclude<SheetStatus, "NoSheet">,
  ref: string,
  seniorLabel: string,
  options: { readonly windowEnd?: number; readonly isApplication?: boolean } = {},
): string {
  switch (status) {
    case "NeedsYourOk":
      return "Needs your OK";
    case "Sending":
      return "Sending…";
    case "WaitingForHerTap":
      return options.isApplication
        ? `Waiting for ${seniorLabel || "her"} to finish on the agency site`
        : `Waiting for ${seniorLabel || "her"} to check out`;
    case "Booked":
      return ref ? `Booked · #${ref}` : "Booked";
    case "Ordered": {
      if (options.isApplication) return "Submitted";
      if (options.windowEnd !== undefined && options.windowEnd > 0) {
        const start = Math.max(0, options.windowEnd - 120);
        return `Ordered · arriving ${formatShortMinute(start)}–${formatShortMinute(options.windowEnd)}`;
      }
      return "Ordered · arriving 2–4 pm";
    }
    case "DidntGoThrough":
      return "Didn't go through · Try again";
  }
}

export function CoSignSheet({
  target,
  onClose,
}: {
  readonly target: CoSignTarget | null;
  readonly onClose: () => void;
}) {
  const rides = useRidesSelector(selectWhole);
  const deliveries = useDeliveriesSelector(selectWhole);
  const services = useServicesSelector(selectWhole);
  const billPay = useBillPaySelector(selectWhole);
  const benefits = useBenefitsSelector(selectWhole);
  const uiMeta = useUiMetaState();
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

  const runAndClose = (action: Parameters<typeof run>[0]) => {
    void run(action).then((exit) => {
      if (Exit.isSuccess(exit)) onClose();
    });
  };

  const callHerBtn = (
    <Button variant="outline" size="md" className="min-h-12 rounded-full text-control font-bold" onClick={callHer}>
      <Video aria-hidden size={18} />
      Video call {nameForHer}
    </Button>
  );

  if (target.kind === "ride") {
    const ride = rides.rides.find((item) => item.id === target.id);
    if (!ride) return null;
    const status = rideSheetOf(ride);
    if (status === "NoSheet") return null;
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
            onApprove={() => void run((shell) => shell.approveRide(ride.id))}
            onDecline={() => runAndClose((shell) => shell.declineRide(ride.id))}
          />
          {callHerBtn}
        </DialogContent>
      </Dialog>
    );
  }

  if (target.kind === "order") {
    const order = deliveries.orders.find((item) => item.id === target.id);
    if (!order) return null;
    const status = orderSheetOf(order);
    if (status === "NoSheet") return null;
    const needsFaceId = approveNeedsFaceId("AnOrder", order.totalCents, limits);
    return (
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent closeLabel="Close request sheet">
          <DialogTitle>Delivery for {nameForHer}</DialogTitle>
          {error ? <Alert variant="caution">{error}</Alert> : null}
          <SignalBadge tone={status === "Ordered" ? "ok" : status === "NeedsYourOk" ? "warn" : "info"} size="sm">
            {sheetStatusText(status, order.receiptRef, nameForHer, { windowEnd: order.windowEnd })}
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
            onApprove={() => void run((shell) => shell.approveOrder(order.id))}
            onDecline={() => runAndClose((shell) => shell.declineOrder(order.id))}
          />
          {callHerBtn}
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
    if (status === "NoSheet") return null;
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
              ...(showAddress
                ? [{ id: "addr", label: "Home address", amount: uiMeta.serviceHomeAddress || "Released to business" }]
                : []),
            ]}
            privacyNote={showAddress ? "Address shared with the hired business." : "Her address stays private until approved."}
            approveLabel="Approve"
            declineLabel="Not now"
            pending={status !== "NeedsYourOk"}
            onApprove={() => void run((shell) => shell.approveHire(job.id, proId))}
            onDecline={() => runAndClose((shell) => shell.declineHire(job.id))}
          />
          {callHerBtn}
        </DialogContent>
      </Dialog>
    );
  }

  if (target.kind === "application") {
    const benefitCase = benefits.cases.find((item) => item.caseId === target.caseId);
    if (!benefitCase) return null;
    const status = applicationSheetOf(benefitCase);
    if (status === "NoSheet") return null;
    const program = programOf(benefits, benefitCase.program);
    const originHost = URL.parse(benefitCase.listedOrigin)?.host ?? (benefitCase.listedOrigin || "the agency site");
    return (
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent closeLabel="Close request sheet">
          <DialogTitle>Benefits application for {nameForHer}</DialogTitle>
          {error ? <Alert variant="caution">{error}</Alert> : null}
          <SignalBadge tone={status === "Ordered" ? "ok" : status === "NeedsYourOk" ? "warn" : "info"} size="sm">
            {sheetStatusText(status, "", nameForHer, { isApplication: true })}
          </SignalBadge>
          <ApprovalCard
            category="appointment"
            title={program.plainName || benefitCase.program}
            vendor={originHost}
            amount="No fee"
            items={[
              { id: "channel", label: "How it's sent", amount: benefitCase.channel },
              { id: "origin", label: "Agency site", amount: originHost },
            ]}
            privacyNote={`Approving lets ${nameForHer} tap Go to ${originHost} on her tablet.`}
            approveLabel="Approve"
            declineLabel="Not now"
            pending={status !== "NeedsYourOk"}
            onApprove={() => void run((shell) => shell.approveApplication(benefitCase.caseId))}
            onDecline={() => runAndClose((shell) => shell.declineApplication(benefitCase.caseId))}
          />
          {callHerBtn}
        </DialogContent>
      </Dialog>
    );
  }

  const billStatus = billSheetOf(billPay);
  if (billStatus === "NoSheet") return null;
  const needsFaceId = billPay.askEveryTime || billPay.serverRecord.amountCents > billPay.householdAutoLimitCents;
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent closeLabel="Close request sheet">
        <DialogTitle>Bill for {nameForHer}</DialogTitle>
        {error ? <Alert variant="caution">{error}</Alert> : null}
        <SignalBadge tone={billStatus === "Booked" ? "ok" : billStatus === "NeedsYourOk" ? "warn" : "info"} size="sm">
          {sheetStatusText(billStatus, billPay.serverRecord.confirmationRef, nameForHer)}
        </SignalBadge>
        <ApprovalCard
          category="bill"
          title={billPay.serverRecord.payeeRef}
          vendor={billPay.serverRecord.channel === "OnlinePortal" ? "Online portal" : "Checkbook check"}
          amount={formatCents(billPay.serverRecord.amountCents)}
          anomalyLabel={billPay.spikeAnomaly ? "More than 25% above usual" : needsFaceId ? "Face ID required" : undefined}
          items={[
            {
              id: "payee",
              label: billPay.payeeVerified ? "Verified payee" : "New payee",
              amount: formatCents(billPay.serverRecord.amountCents),
            },
          ]}
          privacyNote={
            billPay.serverRecord.channel === "OnlinePortal"
              ? `Approving lets ${nameForHer} tap Submit payment on her tablet.`
              : "Checkbook sends the check only after your OK."
          }
          approveLabel="Approve"
          declineLabel="Not now"
          pending={billStatus !== "NeedsYourOk"}
          onApprove={() => void run((shell) => shell.approveBill())}
          onDecline={() => runAndClose((shell) => shell.declineBill())}
        />
        {callHerBtn}
      </DialogContent>
    </Dialog>
  );
}
