// spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"
import {
  Alert,
  ApprovalCard,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Panel,
  SignalBadge,
} from "@repo/ui";
import { Exit } from "effect";
import { Video } from "lucide-react";
import { useState, type ReactNode } from "react";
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
import {
  formatCents,
  formatProName,
  formatServiceCategory,
  formatVendorChannel,
  type CoSignTarget,
} from "../companionTypes.ts";
import {
  useAboutHerState,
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

function sheetStatusText(status: SheetStatus, ref: string, seniorLabel: string, declined: boolean): string {
  if (declined) return "Declined";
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
      return "Failed · Didn't go through";
    case "NoSheet":
      return "Updated";
  }
}

function statusBadgeTone(status: SheetStatus, declined: boolean): "ok" | "warn" | "info" | "destructive" {
  if (declined || status === "DidntGoThrough") return "destructive";
  if (status === "Booked" || status === "Ordered") return "ok";
  if (status === "NeedsYourOk") return "warn";
  return "info";
}

function CoSignTerminalPanel({
  headline,
  detail,
  canRetry,
  onRetry,
  onClose,
}: {
  readonly headline: string;
  readonly detail: string;
  readonly canRetry?: boolean;
  readonly onRetry?: () => void;
  readonly onClose: () => void;
}) {
  return (
    <Panel variant="tinted" className="flex flex-col gap-3 rounded-tile p-4">
      <p className="m-0 text-control font-bold text-foreground">{headline}</p>
      <p className="m-0 text-detail text-muted-foreground">{detail}</p>
      <DialogActions>
        {canRetry && onRetry ? (
          <Button variant="prominent" size="md" className="min-h-12 rounded-full text-control font-bold" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
        <Button variant="outline" size="md" className="min-h-12 rounded-full text-control font-bold" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Panel>
  );
}

interface CoSignSharedCtx {
  readonly nameForHer: string;
  readonly error: string | null;
  readonly busy: boolean;
  readonly failedAction: boolean;
  readonly inspected: boolean;
  readonly onInspect: () => void;
  readonly onClose: () => void;
  readonly runKeepOpen: (action: Parameters<ReturnType<typeof useActionFeedback>["run"]>[0]) => void;
  readonly callHerBtn: ReactNode;
}

function RideCoSignView({
  ride,
  limits,
  ctx,
}: {
  readonly ride: Rides["rides"][number];
  readonly limits: ReturnType<typeof spendingLimits>;
  readonly ctx: CoSignSharedCtx;
}) {
  const status = rideSheetOf(ride);
  const totalCents = ride.quote.fareMaxCents + (ride.returnMode === "NoReturn" ? 0 : ride.quote.returnFareCents);
  const overLimit = approveNeedsFaceId("ARide", totalCents, limits);
  const providerName = ride.quote.provider === "LyftConcierge" ? "Lyft Concierge" : "Uber Health";
  const statusLabel = ctx.failedAction ? "Failed" : sheetStatusText(status, ride.vendorRef, ctx.nameForHer, ride.caregiverDeclined);
  const isDecisionPhase = status === "NeedsYourOk" && !ride.caregiverDeclined;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) ctx.onClose(); }}>
      <DialogContent closeLabel="Close request sheet">
        <DialogTitle>Ride for {ctx.nameForHer}</DialogTitle>
        {ctx.error ? <Alert variant="caution">{ctx.error}</Alert> : null}
        <SignalBadge tone={ctx.failedAction ? "destructive" : statusBadgeTone(status, ride.caregiverDeclined)} size="sm">
          {statusLabel}
        </SignalBadge>
        {isDecisionPhase ? (
          <ApprovalCard
            category="ride"
            title={`Ride to ${ride.destination}`}
            vendor={providerName}
            amount={formatCents(totalCents)}
            anomalyLabel={overLimit ? `Over ${formatCents(limits.ridesCents)} cap` : undefined}
            items={[
              { id: "pickup", label: `Pickup: ${ride.pickup}`, amount: formatCents(ride.quote.fareMaxCents) },
              ...(ride.returnMode === "NoReturn"
                ? []
                : [{ id: "return", label: "Ride home", amount: formatCents(ride.quote.returnFareCents) }]),
            ]}
            approveLabel="Approve"
            declineLabel="Not now"
            pending={ctx.busy}
            onApprove={() => ctx.runKeepOpen((shell) => shell.approveRide(ride.id))}
            onDecline={() => ctx.runKeepOpen((shell) => shell.declineRide(ride.id))}
          />
        ) : (
          <CoSignTerminalPanel
            headline={statusLabel}
            detail={`Ride to ${ride.destination} · ${providerName} (${formatCents(totalCents)})`}
            canRetry={status === "DidntGoThrough" || ctx.failedAction}
            onRetry={() => ctx.runKeepOpen((shell) => shell.approveRide(ride.id))}
            onClose={ctx.onClose}
          />
        )}
        {ctx.callHerBtn}
      </DialogContent>
    </Dialog>
  );
}

function OrderCoSignView({
  order,
  limits,
  ctx,
}: {
  readonly order: Deliveries["orders"][number];
  readonly limits: ReturnType<typeof spendingLimits>;
  readonly ctx: CoSignSharedCtx;
}) {
  const status = orderSheetOf(order);
  const overLimit = approveNeedsFaceId("AnOrder", order.totalCents, limits);
  const vendorName = formatVendorChannel(order.channel);
  const statusLabel = ctx.failedAction ? "Failed" : sheetStatusText(status, order.receiptRef, ctx.nameForHer, order.caregiverDeclined);
  const isDecisionPhase = status === "NeedsYourOk" && !order.caregiverDeclined;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) ctx.onClose(); }}>
      <DialogContent closeLabel="Close request sheet">
        <DialogTitle>Delivery for {ctx.nameForHer}</DialogTitle>
        {ctx.error ? <Alert variant="caution">{ctx.error}</Alert> : null}
        <SignalBadge tone={ctx.failedAction ? "destructive" : statusBadgeTone(status, order.caregiverDeclined)} size="sm">
          {statusLabel}
        </SignalBadge>
        {isDecisionPhase ? (
          <ApprovalCard
            category="grocery"
            title={`${order.kind} order (${order.itemCount} items)`}
            vendor={vendorName}
            amount={formatCents(order.totalCents)}
            anomalyLabel={
              order.restricted
                ? "Restricted item"
                : overLimit
                  ? `Over ${formatCents(limits.deliveryCents)} cap`
                  : undefined
            }
            items={[
              { id: "items", label: `${order.itemCount} items`, amount: formatCents(order.totalCents) },
              { id: "note", label: order.deliveryNote, amount: order.totalKnown ? "Exact" : "Estimate" },
            ]}
            privacyNote={`Approving lets ${ctx.nameForHer} tap Check out on her tablet.`}
            requireInspection={order.restricted}
            inspected={ctx.inspected}
            onInspect={ctx.onInspect}
            approveLabel="Approve"
            declineLabel="Not now"
            pending={ctx.busy}
            onApprove={() => ctx.runKeepOpen((shell) => shell.approveOrder(order.id))}
            onDecline={() => ctx.runKeepOpen((shell) => shell.declineOrder(order.id))}
          />
        ) : (
          <CoSignTerminalPanel
            headline={statusLabel}
            detail={`${vendorName} · ${order.itemCount} items (${formatCents(order.totalCents)})`}
            canRetry={ctx.failedAction}
            onRetry={() => ctx.runKeepOpen((shell) => shell.approveOrder(order.id))}
            onClose={ctx.onClose}
          />
        )}
        {ctx.callHerBtn}
      </DialogContent>
    </Dialog>
  );
}

function HireCoSignView({
  services,
  jobId,
  preferredProId,
  homeAddress,
  limits,
  ctx,
}: {
  readonly services: Services;
  readonly jobId: string;
  readonly preferredProId: string;
  readonly homeAddress: string;
  readonly limits: ReturnType<typeof spendingLimits>;
  readonly ctx: CoSignSharedCtx;
}) {
  const job = services.jobs.find((item) => item.id === jobId);
  if (!job) return null;
  const proId = preferredProId || job.pickedPro;
  const ask = askOf(services, job.id, proId);
  const totalCents = priceCeiling(ask.priceKind, ask.priceCents, ask.priceHiCents);
  const status = hireSheetOf(job);
  const overLimit = approveNeedsFaceId("AHire", totalCents, limits);
  const showAddress = sheetShowsAddress(job.phase, job.addressReleased);
  const vendorName = formatProName(proId || job.category);
  const categoryName = formatServiceCategory(job.category);
  const resolvedAddress = homeAddress.trim() || "Home address on file";
  const statusLabel = ctx.failedAction ? "Failed" : sheetStatusText(status, job.bookedEvidence, ctx.nameForHer, job.caregiverDeclined);
  const isDecisionPhase = (status === "NeedsYourOk" || job.phase === "PricesReady") && !job.caregiverDeclined;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) ctx.onClose(); }}>
      <DialogContent closeLabel="Close request sheet">
        <DialogTitle>Home service for {ctx.nameForHer}</DialogTitle>
        {ctx.error ? <Alert variant="caution">{ctx.error}</Alert> : null}
        <SignalBadge tone={ctx.failedAction ? "destructive" : statusBadgeTone(status, job.caregiverDeclined)} size="sm">
          {statusLabel}
        </SignalBadge>
        {isDecisionPhase ? (
          <ApprovalCard
            category="home-service"
            title={job.summary}
            vendor={vendorName}
            amount={formatCents(totalCents)}
            anomalyLabel={overLimit ? `Over ${formatCents(limits.servicesCents)} cap` : undefined}
            items={[
              { id: "category", label: categoryName, amount: formatCents(totalCents) },
              ...(showAddress ? [{ id: "addr", label: "Home address", amount: resolvedAddress }] : []),
            ]}
            privacyNote={
              showAddress
                ? `Address shared with ${vendorName}: ${resolvedAddress}.`
                : "Her address stays private until approved."
            }
            requireInspection
            inspected={ctx.inspected}
            onInspect={ctx.onInspect}
            approveLabel="Approve"
            declineLabel="Not now"
            pending={ctx.busy}
            onApprove={() => ctx.runKeepOpen((shell) => shell.approveHire(job.id, proId))}
            onDecline={() => ctx.runKeepOpen((shell) => shell.declineHire(job.id))}
          />
        ) : (
          <CoSignTerminalPanel
            headline={statusLabel}
            detail={
              showAddress
                ? `${vendorName} · ${formatCents(totalCents)} · ${resolvedAddress}`
                : `${vendorName} · ${formatCents(totalCents)}`
            }
            canRetry={ctx.failedAction}
            onRetry={() => ctx.runKeepOpen((shell) => shell.approveHire(job.id, proId))}
            onClose={ctx.onClose}
          />
        )}
        {ctx.callHerBtn}
      </DialogContent>
    </Dialog>
  );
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
  const aboutHer = useAboutHerState();
  const seniorLabel = useSeniorLabel();
  const { error, busy, run } = useActionFeedback();
  const [inspectedKey, setInspectedKey] = useState<string>("");
  const [failedAction, setFailedAction] = useState(false);

  if (target === null) return null;

  const targetKey =
    target.kind === "hire"
      ? `hire:${target.jobId}`
      : target.kind === "application"
        ? `application:${target.caseId}`
        : `${target.kind}:${target.id}`;
  const limits = spendingLimits(rides, deliveries, services);
  const nameForHer = seniorLabel || "her";
  const runKeepOpen = (action: Parameters<typeof run>[0]) => {
    setFailedAction(false);
    void run(action).then((exit) => {
      if (Exit.isFailure(exit)) setFailedAction(true);
    });
  };
  const callHerBtn = (
    <Button
      variant="outline"
      size="md"
      className="min-h-12 rounded-full text-control font-bold"
      onClick={() => {
        void run((shell) => shell.startVideoCall(false, "co-sign")).then((exit) => {
          if (Exit.isSuccess(exit)) onClose();
        });
      }}
    >
      <Video aria-hidden size={18} />
      Video call {nameForHer}
    </Button>
  );
  const ctx: CoSignSharedCtx = {
    nameForHer,
    error,
    busy,
    failedAction,
    inspected: inspectedKey === targetKey,
    onInspect: () => setInspectedKey(targetKey),
    onClose,
    runKeepOpen,
    callHerBtn,
  };

  if (target.kind === "ride") {
    const ride = rides.rides.find((item) => item.id === target.id);
    return ride ? <RideCoSignView ride={ride} limits={limits} ctx={ctx} /> : null;
  }
  if (target.kind === "order") {
    const order = deliveries.orders.find((item) => item.id === target.id);
    return order ? <OrderCoSignView order={order} limits={limits} ctx={ctx} /> : null;
  }
  if (target.kind === "hire") {
    return (
      <HireCoSignView
        services={services}
        jobId={target.jobId}
        preferredProId={target.proId}
        homeAddress={aboutHer.homeAddress}
        limits={limits}
        ctx={ctx}
      />
    );
  }

  if (target.kind === "application") {
    const application = billState.applications.find((item) => item.caseId === target.caseId);
    if (!application) return null;
    const isDecisionPhase = application.status === "NeedsYourOk";
    const appStatusLabel =
      application.status === "NeedsYourOk"
        ? "Needs your OK"
        : application.status === "WaitingForHerTap"
          ? `Waiting for ${nameForHer} to tap Go to agency site`
          : application.status === "Submitted"
            ? "Submitted"
            : "Declined";

    return (
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent closeLabel="Close request sheet">
          <DialogTitle>Application for {nameForHer}</DialogTitle>
          {error ? <Alert variant="caution">{error}</Alert> : null}
          <SignalBadge
            tone={
              application.status === "Submitted"
                ? "ok"
                : application.status === "Declined"
                  ? "destructive"
                  : application.status === "NeedsYourOk"
                    ? "warn"
                    : "info"
            }
            size="sm"
          >
            {appStatusLabel}
          </SignalBadge>
          {isDecisionPhase ? (
            <ApprovalCard
              category="appointment"
              title={application.programName}
              vendor={application.agencyName}
              amount="No fee"
              items={[{ id: "summary", label: application.summary, amount: "$0.00" }]}
              privacyNote={`Approving only lets ${nameForHer} open the agency site on her tablet.`}
              approveLabel="Approve"
              declineLabel="Not now"
              pending={busy}
              onApprove={() => runKeepOpen((shell) => shell.approveApplication(application.caseId))}
              onDecline={() => runKeepOpen((shell) => shell.declineApplication(application.caseId))}
            />
          ) : (
            <CoSignTerminalPanel
              headline={appStatusLabel}
              detail={`${application.programName} · ${application.agencyName}`}
              onClose={onClose}
            />
          )}
          {callHerBtn}
        </DialogContent>
      </Dialog>
    );
  }

  const bill = billState.bills.find((item) => item.id === target.id);
  if (!bill) return null;
  const overBillLimit = bill.amountCents > billState.billLimitCents;
  const billStatusLabel =
    failedAction
      ? "Failed"
      : bill.status === "NeedsYourOk"
        ? "Needs your OK"
        : bill.status === "Approved"
          ? "Approved · Scheduled"
          : "Declined";
  const isDecisionPhase = bill.status === "NeedsYourOk";

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent closeLabel="Close request sheet">
        <DialogTitle>Bill for {nameForHer}</DialogTitle>
        {error ? <Alert variant="caution">{error}</Alert> : null}
        <SignalBadge
          tone={
            failedAction || bill.status === "Declined"
              ? "destructive"
              : bill.status === "Approved"
                ? "ok"
                : "warn"
          }
          size="sm"
        >
          {billStatusLabel}
        </SignalBadge>
        {isDecisionPhase ? (
          <ApprovalCard
            category="bill"
            title={bill.title}
            vendor={bill.payee}
            amount={formatCents(bill.amountCents)}
            anomalyLabel={overBillLimit ? `Over ${formatCents(billState.billLimitCents)} bill cap` : undefined}
            items={[{ id: "due", label: bill.dueLabel, amount: formatCents(bill.amountCents) }]}
            approveLabel="Approve"
            declineLabel="Not now"
            pending={busy}
            onApprove={() => runKeepOpen((shell) => shell.approveBill(bill.id))}
            onDecline={() => runKeepOpen((shell) => shell.declineBill(bill.id))}
          />
        ) : (
          <CoSignTerminalPanel
            headline={billStatusLabel}
            detail={`${bill.payee} · ${formatCents(bill.amountCents)} (${bill.dueLabel})`}
            canRetry={failedAction}
            onRetry={() => runKeepOpen((shell) => shell.approveBill(bill.id))}
            onClose={onClose}
          />
        )}
        {callHerBtn}
      </DialogContent>
    </Dialog>
  );
}
