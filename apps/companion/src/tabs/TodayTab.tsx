// spec/companion/todayDigest.md, "Story: See Margaret's day: her reminders and appointments, and how each went"; spec/companion/todayDigest.md, "Story: See at a glance whether Margaret is OK"; spec/companion/todayDigest.md, "Story: See first what needs me, and what is happening now"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"
import {
  Alert,
  Avatar,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Input,
  Label,
  SignalBadge,
} from "@repo/ui";
import { Exit } from "effect";
import { CalendarDays, Camera, Check, Monitor, Phone, Pill, Send, Video } from "lucide-react";
import { useState } from "react";
import type { OutcomeWord } from "../../gen/app__calendar.ts";
import type { CompanionPairing } from "../../gen/companion.ts";
import type { SharedCalendar } from "../../gen/companion__sharedCalendar.ts";
import {
  hazardRowWords,
  heroLine,
  needsShown,
  nothingNeedsYou,
  photoDimmed,
  rowButton,
  shownWord,
  showsBatteryLow,
  showsDealtWith,
  showsNowCard,
  type DigestEntry,
  type NeedKind,
  type NeedsYouItem,
  type NowKind,
  type StuckTaskKind,
  type TodayDigest,
} from "../../gen/companion__todayDigest.ts";
import type { BillPayPolicy } from "../../gen/concierge__billPayGuardrails.ts";
import {
  canCancelGroceryOrder,
  canSettleProblem,
  deliveryGlance,
  type Deliveries,
  type OrderPhase,
} from "../../gen/concierge__groceryAndErrands.ts";
import {
  canCancelService,
  canCompleteService,
  canMarkArrived,
  type Services,
} from "../../gen/concierge__homeServices.ts";
import { canCancelRide, type Rides } from "../../gen/concierge__ridePlanning.ts";
import type { Benefits } from "../../gen/shared__benefits.ts";
import { personOf, type CareCircle } from "../../gen/shared__careCircle.ts";
import {
  EDITOR_ROLES,
  areaConnected,
  formatCents,
  formatMinuteOfDay,
  formatProName,
  formatSignedCents,
  formatStoreName,
  formatVendorChannel,
  hashPhotoFile,
  resolveMemberId,
  roleIn,
  type ApplicationCoSignItem,
  type BillCoSignItem,
  type CoSignTarget,
} from "../companionTypes.ts";
import { JoinCirclePrompt } from "../NotConnected.tsx";
import { CoSignSheet } from "../sheets/CoSignSheet.tsx";
import { PairingFlow } from "../sheets/PairingFlow.tsx";
import { SendMediaSheet } from "../sheets/SendMediaSheet.tsx";
import {
  useAboutHerState,
  useActionFeedback,
  useBenefitsSelector,
  useBillCoSignState,
  useBillPaySelector,
  useCalendarMeta,
  useCalendarSelector,
  useCareCircleSelector,
  useDeliveriesSelector,
  usePairingSelector,
  useRidesSelector,
  useSeniorLabel,
  useServicesSelector,
  useSession,
  useTodayDigestSelector,
  useUiMetaState,
} from "../useCompanion.ts";

const selectToday = (today: TodayDigest) => today;
const selectCircle = (circle: CareCircle) => circle;
const selectPairing = (pairing: CompanionPairing) => pairing;
const selectCalendar = (calendar: SharedCalendar) => calendar;
const selectRides = (rides: Rides) => rides;
const selectDeliveries = (deliveries: Deliveries) => deliveries;
const selectServices = (services: Services) => services;
const selectBillPay = (billPay: BillPayPolicy) => billPay;
const selectBenefits = (benefits: Benefits) => benefits;

function outcomeText(word: OutcomeWord, minuteOfDay: number): string {
  switch (word) {
    case "AtItsTime":
      return formatMinuteOfDay(minuteOfDay);
    case "DueNow":
    case "AskingNow":
      return "Asking now";
    case "AsksAgainAt":
      return `Asks again · ${formatMinuteOfDay(minuteOfDay)}`;
    case "DoneAt":
      return `Done · ${formatMinuteOfDay(minuteOfDay)}`;
    case "DoneSusanMarkedIt":
    case "DoneYouMarkedIt":
      return "Done · you marked it";
    case "SkippedToday":
      return "Skipped today";
    case "NotDoneYet":
    case "NotMarkedDone":
      return "Not marked done";
    case "NotKnownOffline":
      return "Not known · tablet offline";
  }
}

function stuckText(stuckTask: StuckTaskKind): string {
  switch (stuckTask) {
    case "StuckWebsitePrompt":
      return "Stuck on a website";
    case "StuckSignIn":
      return "Stuck on a sign-in page";
    case "StuckPaymentReview":
      return "Stuck on a payment page";
    case "NoStuckTask":
      return "";
  }
}

function needText(kind: NeedKind, label: string, today: TodayDigest, circle: CareCircle): string {
  const who = label || "She";
  switch (kind) {
    case "HazardNeed": {
      const words = hazardRowWords(circle.openProblems);
      if (words.length > 0) return `${who} reported ${words.join(" and ")}`;
      return `${who} reported a problem at home`;
    }
    case "SheAskedNeed":
      return `${who} asked for help`;
    case "MissedCallNeed":
      return `You missed ${label ? `${label}'s` : "her"} call`;
    case "MissedReminderNeed":
      return `${who} missed a reminder`;
    case "CoSignNeed":
      return "Needs your OK";
    case "StuckNeed":
      return stuckText(today.health.stuckTask);
  }
}

function liveDeliveryStatusLine(order: Deliveries["orders"][number]): string {
  const store = formatStoreName(order.storeId);
  switch (order.phase) {
    case "Placed":
      return `${store} order placed · waiting for store`;
    case "StoreAccepted":
      return order.courierEtaMin > 0
        ? `${store} accepted the order · ~${order.courierEtaMin} min`
        : `${store} accepted the order`;
    case "Shopping":
      return order.courierEtaMin > 0
        ? `Shopper is shopping at ${store} · ~${order.courierEtaMin} min`
        : `Shopper is shopping at ${store}`;
    case "OnTheWay":
      return order.courierEtaMin > 0
        ? `Out for delivery from ${store} · ETA ${order.courierEtaMin} min`
        : `Out for delivery from ${store}`;
    case "Delivered": {
      const finalCents = order.finalTotalCents > 0 ? order.finalTotalCents : order.totalCents;
      return order.finalTotalCents > 0 && order.finalTotalCents !== order.totalCents
        ? `Delivered from ${store} · Final ${formatCents(finalCents)} (quoted ${formatCents(order.totalCents)})`
        : `Delivered from ${store} · ${formatCents(finalCents)}`;
    }
    case "Submitting":
      return `Sending order to ${store}…`;
    case "SubstitutionPending":
      return `Shopper substitution waiting at ${store}`;
    case "Uncertain":
      return `Checking order status with ${store}…`;
    case "Reviewing":
    case "Quoted":
    case "AwaitingCoSign":
    case "AtCheckout":
    case "Unobserved":
    case "Problem":
    case "Settled":
    case "Cancelled":
    case "Failed":
      return `${order.kind} delivery from ${formatVendorChannel(order.channel)} is arriving`;
  }
}

function deliveryPhaseStep(phase: OrderPhase): number {
  switch (phase) {
    case "Placed":
      return 1;
    case "StoreAccepted":
      return 2;
    case "Shopping":
    case "SubstitutionPending":
      return 3;
    case "OnTheWay":
    case "Unobserved":
      return 4;
    case "Delivered":
    case "Problem":
    case "Settled":
      return 5;
    case "Reviewing":
    case "Quoted":
    case "AwaitingCoSign":
    case "AtCheckout":
    case "Submitting":
    case "Uncertain":
    case "Cancelled":
    case "Failed":
      return 0;
  }
}

function hasDeliveryAttention(deliveries: Deliveries): boolean {
  const todayDay = Math.floor(deliveries.clock / 1440);
  return deliveries.orders.some(
    (order) =>
      order.phase === "SubstitutionPending" ||
      order.phase === "Uncertain" ||
      order.phase === "Problem" ||
      (order.phase === "Failed" && Math.floor(order.endedAt / 1440) === todayDay),
  );
}

function activeNowDelivery(today: TodayDigest, deliveries: Deliveries): Deliveries["orders"][number] | undefined {
  if (today.now.nowKind === "DeliveryArriving") {
    return deliveries.orders.find((item) => item.id === today.now.nowRef);
  }
  if (today.now.nowKind !== "NothingNow") return undefined;
  const glance = deliveryGlance(deliveries);
  if (glance.kind === "PreparingOrder" || glance.kind === "Arriving" || glance.kind === "CameToday") {
    return deliveries.orders.find((item) => item.id === glance.orderId);
  }
  return undefined;
}

function nowTitle(
  kind: NowKind,
  refId: string,
  rides: Rides,
  deliveries: Deliveries,
  services: Services,
): string {
  switch (kind) {
    case "RideOnItsWay": {
      const ride = rides.rides.find((item) => item.id === refId);
      return ride ? `Ride to ${ride.destination} is on its way` : "A ride is on its way";
    }
    case "DeliveryArriving": {
      const order = deliveries.orders.find((item) => item.id === refId);
      return order ? liveDeliveryStatusLine(order) : "A delivery is arriving";
    }
    case "VisitUnderway": {
      const job = services.jobs.find((item) => item.id === refId);
      return job ? `${job.summary} visit is going on` : "A visit is going on";
    }
    case "NothingNow":
      return "";
  }
}

function topLine(today: TodayDigest): string {
  switch (heroLine(today)) {
    case "HeroNotYetHeard":
      return "No report from her tablet yet";
    case "HeroOfflineSince":
      return `Offline since ${formatMinuteOfDay(today.health.lastSeenMin)} · nothing after that is known`;
    case "HeroOnCall":
      return "On a call";
    case "HeroTalkedToGrace":
      return today.health.lastGraceTalkMin > 0
        ? `Talked to Grace at ${formatMinuteOfDay(today.health.lastGraceTalkMin)}`
        : "Tablet online";
  }
}

function resolveCoSignTarget(
  refId: string,
  rides: Rides,
  deliveries: Deliveries,
  services: Services,
  billPay: BillPayPolicy,
  benefits: Benefits,
  bills: readonly BillCoSignItem[],
  applications: readonly ApplicationCoSignItem[],
): CoSignTarget | null {
  const trimmed = refId.trim();
  const ride = rides.rides.find((item) => item.id === trimmed) ?? (trimmed === "" ? rides.rides.find((item) => item.phase === "AwaitingCoSign") : undefined);
  if (ride) return { kind: "ride", id: ride.id };
  const order =
    deliveries.orders.find((item) => item.id === trimmed) ??
    (trimmed === ""
      ? deliveries.orders.find(
          (item) =>
            item.phase === "AwaitingCoSign" ||
            item.phase === "SubstitutionPending" ||
            item.phase === "Uncertain" ||
            item.phase === "Problem" ||
            item.phase === "Failed",
        )
      : undefined);
  if (order) return { kind: "order", id: order.id };
  const job = services.jobs.find((item) => item.id === trimmed) ?? (trimmed === "" ? services.jobs.find((item) => item.phase === "AwaitingCoSign") : undefined);
  if (job) return { kind: "hire", jobId: job.id, proId: job.pickedPro };
  const benefitCase = benefits.cases.find((item) => item.caseId === trimmed);
  if (benefitCase) return { kind: "application", caseId: benefitCase.caseId };
  const application = applications.find((item) => item.caseId === trimmed) ?? (trimmed === "" ? applications.find((item) => item.status === "NeedsYourOk") : undefined);
  if (application) return { kind: "application", caseId: application.caseId };
  const bill = bills.find((item) => item.id === trimmed) ?? (trimmed === "" ? bills.find((item) => item.status === "NeedsYourOk") : undefined);
  if (bill) return { kind: "bill", id: bill.id };
  if (
    billPay.phase !== "BillIdle" &&
    (trimmed === "" || trimmed === "bill" || trimmed === billPay.serverRecord.payeeRef)
  ) {
    return { kind: "bill" };
  }
  return null;
}

function entryDisplayTitle(
  entry: DigestEntry,
  entryTitles: Readonly<Record<number, string>>,
  calendar: SharedCalendar,
  extraEvents: readonly { readonly kind: string; readonly title: string }[],
): string {
  const custom = entryTitles[entry.seqNum];
  if (custom) return custom;
  if (entry.kind === "ReminderItem") {
    if (calendar.phase === "ActiveEvent" && calendar.kind === "Reminder" && calendar.title.trim() !== "") {
      return calendar.title;
    }
    const extra = extraEvents.find((ev) => ev.kind === "Reminder");
    return extra?.title || `Reminder (${formatMinuteOfDay(entry.minuteOfDay)})`;
  }
  if (calendar.phase === "ActiveEvent" && calendar.kind !== "Reminder" && calendar.title.trim() !== "") {
    return calendar.title;
  }
  const extra = extraEvents.find((ev) => ev.kind !== "Reminder");
  return extra?.title || `Appointment (${formatMinuteOfDay(entry.minuteOfDay)})`;
}

function NeedsYouRow({
  need,
  label,
  today,
  circle,
  canDealtWith,
  onVideoCall,
  onSeeScreen,
  onJoinCall,
  onDealtWith,
  onOpenCoSign,
  onOpenReminder,
}: {
  readonly need: NeedsYouItem;
  readonly label: string;
  readonly today: TodayDigest;
  readonly circle: CareCircle;
  readonly canDealtWith: boolean;
  readonly onVideoCall: () => void;
  readonly onSeeScreen: () => void;
  readonly onJoinCall: () => void;
  readonly onDealtWith: () => void;
  readonly onOpenCoSign: () => void;
  readonly onOpenReminder: () => void;
}) {
  const nameForHer = label || "her";
  const helperActive = rowButton(need) === "JoinTheCall";
  const title = helperActive
    ? `${need.helperOnCall} is on a call with ${nameForHer}`
    : needText(need.kind, label, today, circle);

  return (
    <li className="flex flex-col gap-2.5 rounded-row border border-border bg-card px-4 py-3 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="text-control font-bold text-foreground">{title}</span>
        <span className="text-detail text-muted-foreground tabular-nums">{formatMinuteOfDay(need.sinceMin)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {helperActive ? (
          <Button variant="prominent" size="sm" className="min-h-11 rounded-full font-bold" onClick={onJoinCall}>
            <Video aria-hidden size={16} />
            Join
          </Button>
        ) : need.kind === "HazardNeed" || need.kind === "SheAskedNeed" ? (
          <>
            <Button variant="prominent" size="sm" className="min-h-11 rounded-full font-bold" onClick={onVideoCall}>
              <Video aria-hidden size={16} />
              Video call {nameForHer}
            </Button>
            {canDealtWith ? (
              <Button variant="outline" size="sm" className="min-h-11 rounded-full font-bold" onClick={onDealtWith}>
                <Check aria-hidden size={16} />
                It&rsquo;s dealt with
              </Button>
            ) : null}
          </>
        ) : need.kind === "MissedCallNeed" ? (
          <Button variant="prominent" size="sm" className="min-h-11 rounded-full font-bold" onClick={onVideoCall}>
            <Video aria-hidden size={16} />
            Video call {nameForHer}
          </Button>
        ) : need.kind === "MissedReminderNeed" ? (
          <Button variant="outline" size="sm" className="min-h-11 rounded-full font-bold" onClick={onOpenReminder}>
            Open reminder
          </Button>
        ) : need.kind === "CoSignNeed" ? (
          <Button variant="prominent" size="sm" className="min-h-11 rounded-full font-bold" onClick={onOpenCoSign}>
            Approve or decline
          </Button>
        ) : (
          <Button variant="prominent" size="sm" className="min-h-11 rounded-full font-bold" onClick={onSeeScreen}>
            <Monitor aria-hidden size={16} />
            See her screen
          </Button>
        )}
      </div>
    </li>
  );
}

function DeliveryNeedsCards({
  deliveries,
  editor,
  busy,
  run,
  onOpenOrderSheet,
}: {
  readonly deliveries: Deliveries;
  readonly editor: "PrimaryCaregiver" | "CaregiverEditor" | undefined;
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
  readonly onOpenOrderSheet: (orderId: string) => void;
}) {
  const todayDay = Math.floor(deliveries.clock / 1440);
  const needsOrders = deliveries.orders.filter(
    (order) =>
      order.phase === "SubstitutionPending" ||
      order.phase === "Uncertain" ||
      order.phase === "Problem" ||
      (order.phase === "Failed" && Math.floor(order.endedAt / 1440) === todayDay),
  );
  if (needsOrders.length === 0) return null;

  return (
    <>
      {needsOrders.map((order) => {
        const storeName = formatStoreName(order.storeId);
        if (order.phase === "SubstitutionPending") {
          const sub = deliveries.substitutions.find((s) => s.orderId === order.id && s.status === "SubPending");
          if (!sub) return null;
          const remainingMin = Math.max(0, sub.expiresAt - deliveries.clock);
          return (
            <li
              key={`delivery-sub-${order.id}`}
              className="flex flex-col gap-2.5 rounded-row border border-border bg-card px-4 py-3 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-control font-bold text-foreground">
                  Substitution needed · {storeName}
                </span>
                <SignalBadge tone={remainingMin === 0 ? "destructive" : "warn"} size="sm">
                  {remainingMin === 0 ? "Expired" : `${remainingMin} min left`}
                </SignalBadge>
              </div>
              <p className="m-0 text-detail text-muted-foreground">
                {sub.originalItem} → <strong className="text-foreground">{sub.replacementItem}</strong> (
                {formatSignedCents(sub.priceDeltaCents)})
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="prominent"
                  size="sm"
                  disabled={busy || remainingMin === 0}
                  className="min-h-11 rounded-full font-bold"
                  onClick={() => void run((shell) => shell.resolveOrderSubstitution(order.id, sub.subId, "SubApproved"))}
                >
                  Approve swap
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || remainingMin === 0}
                  className="min-h-11 rounded-full font-bold"
                  onClick={() => void run((shell) => shell.resolveOrderSubstitution(order.id, sub.subId, "SubRefunded"))}
                >
                  Skip &amp; refund
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || remainingMin === 0}
                  className="min-h-11 rounded-full border-destructive/35 font-bold text-destructive"
                  onClick={() => void run((shell) => shell.resolveOrderSubstitution(order.id, sub.subId, "SubRefunded"))}
                >
                  Decline
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11 rounded-full font-bold"
                  onClick={() => onOpenOrderSheet(order.id)}
                >
                  Review sheet
                </Button>
              </div>
            </li>
          );
        }

        if (order.phase === "Uncertain") {
          const overdue15 = order.quoteExpiresAt > 0 ? deliveries.clock >= order.quoteExpiresAt + 15 : deliveries.clock >= 15;
          return (
            <li
              key={`delivery-uncertain-${order.id}`}
              className="flex flex-col gap-2.5 rounded-row border border-border bg-card px-4 py-3 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-control font-bold text-foreground">
                  Checking order status · {storeName}
                </span>
                <SignalBadge tone="warn" size="sm">
                  {overdue15 ? "Unconfirmed > 15 min" : "Checking status"}
                </SignalBadge>
              </div>
              <p className="m-0 text-detail text-muted-foreground">
                Order submission is locked while Grace checks with MealMe so it will never be charged twice.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="prominent"
                  size="sm"
                  disabled={busy}
                  className="min-h-11 rounded-full font-bold"
                  onClick={() => void run((shell) => shell.reconcileOrderStatus(order.id))}
                >
                  Check status
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11 rounded-full font-bold"
                  onClick={() => onOpenOrderSheet(order.id)}
                >
                  Order details
                </Button>
              </div>
            </li>
          );
        }

        const issueText =
          order.problem === "PaymentDeclined"
            ? "Payment declined"
            : order.problem === "StoreRejected"
              ? "Store could not accept order"
              : order.problem === "ItemsMissing"
                ? `${order.missingItems || 1} missing item${order.missingItems === 1 ? "" : "s"}`
                : order.problem === "NotArrived"
                  ? "Order did not arrive"
                  : "Order didn't go through";

        return (
          <li
            key={`delivery-problem-${order.id}`}
            className="flex flex-col gap-2.5 rounded-row border border-border bg-card px-4 py-3 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-control font-bold text-foreground">
                {storeName} · {issueText}
              </span>
              <SignalBadge tone="destructive" size="sm">
                {order.phase === "Failed" ? "Didn't go through" : "Problem"}
              </SignalBadge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {editor !== undefined && canSettleProblem(deliveries, order.id, editor) ? (
                <Button
                  variant="prominent"
                  size="sm"
                  disabled={busy}
                  className="min-h-11 rounded-full font-bold"
                  onClick={() => void run((shell) => shell.settleOrderProblem(order.id))}
                >
                  Mark settled
                </Button>
              ) : null}
              {editor !== undefined && canCancelGroceryOrder(deliveries, order.id, editor) ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  className="min-h-11 rounded-full border-destructive/35 font-bold text-destructive"
                  onClick={() => void run((shell) => shell.cancelOrder(order.id))}
                >
                  Cancel order
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 rounded-full font-bold"
                onClick={() => onOpenOrderSheet(order.id)}
              >
                Order details
              </Button>
            </div>
          </li>
        );
      })}
    </>
  );
}

function NowDetailDialog({
  open,
  onOpenChange,
  today,
  rides,
  deliveries,
  services,
  seniorLabel,
  onVideoCall,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly today: TodayDigest;
  readonly rides: Rides;
  readonly deliveries: Deliveries;
  readonly services: Services;
  readonly seniorLabel: string;
  readonly onVideoCall: () => void;
}) {
  const session = useSession();
  const { error, busy, run } = useActionFeedback();
  const liveOrder = activeNowDelivery(today, deliveries);
  if (!open || (!showsNowCard(today) && liveOrder === undefined)) return null;

  const editor = roleIn(session, "services", EDITOR_ROLES);
  const nameForHer = seniorLabel || "her";
  const ride = today.now.nowKind === "RideOnItsWay" ? rides.rides.find((item) => item.id === today.now.nowRef) : undefined;
  const order = liveOrder;
  const job = today.now.nowKind === "VisitUnderway" ? services.jobs.find((item) => item.id === today.now.nowRef) : undefined;
  const dialogHeadline = showsNowCard(today)
    ? nowTitle(today.now.nowKind, today.now.nowRef, rides, deliveries, services)
    : order
      ? liveDeliveryStatusLine(order)
      : "Happening now";
  const stepNum = order ? deliveryPhaseStep(order.phase) : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel="Close now details">
        <DialogTitle>{dialogHeadline}</DialogTitle>
        {error ? <Alert variant="caution">{error}</Alert> : null}
        {ride ? (
          <div className="flex flex-col gap-1.5 text-detail text-muted-foreground">
            <span className="font-bold text-foreground">Destination: {ride.destination}</span>
            {ride.driver.firstName ? <span>Driver: {ride.driver.firstName} · {ride.driver.carModel} ({ride.driver.plate})</span> : null}
            {ride.vendorRef ? <span>Reference: #{ride.vendorRef}</span> : null}
          </div>
        ) : null}
        {order ? (
          <div className="flex flex-col gap-2 text-detail text-muted-foreground">
            <span className="font-bold text-foreground">
              {formatStoreName(order.storeId)} · {formatVendorChannel(order.channel)} · {order.itemCount} items ({formatCents(order.totalCents)})
            </span>
            {stepNum > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {["Placed", "Store accepted", "Shopping", "On the way", "Delivered"].map((labelStep, idx) => (
                  <SignalBadge key={labelStep} tone={stepNum >= idx + 1 ? "ok" : "neutral"} size="sm">
                    {labelStep}
                  </SignalBadge>
                ))}
              </div>
            ) : null}
            {order.courierEtaMin > 0 && order.phase !== "Delivered" ? (
              <span>Courier ETA: {order.courierEtaMin} min</span>
            ) : null}
            {order.phase === "Delivered" && order.finalTotalCents > 0 ? (
              <span className="font-semibold text-foreground tabular-nums">
                Final total: {formatCents(order.finalTotalCents)}
                {order.finalTotalCents !== order.totalCents ? ` (quoted ${formatCents(order.totalCents)})` : ""}
              </span>
            ) : null}
            {order.deliveryNote ? <span>Delivery note: {order.deliveryNote}</span> : null}
            {order.mealmeOrderId ? <span>MealMe Order #{order.mealmeOrderId}</span> : order.receiptRef ? <span>Order #{order.receiptRef}</span> : null}
          </div>
        ) : null}
        {job ? (
          <div className="flex flex-col gap-1.5 text-detail text-muted-foreground">
            <span className="font-bold text-foreground">{job.summary}</span>
            {job.pickedPro ? <span>Business: {formatProName(job.pickedPro)}</span> : null}
          </div>
        ) : null}
        <DialogActions>
          {ride && editor !== undefined && canCancelRide(rides, ride.id, editor) ? (
            <Button
              variant="destructive"
              size="md"
              disabled={busy}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                void run((shell) => shell.cancelRide(ride.id)).then((exit) => {
                  if (Exit.isSuccess(exit)) onOpenChange(false);
                });
              }}
            >
              Cancel ride
            </Button>
          ) : null}
          {order && editor !== undefined && canCancelGroceryOrder(deliveries, order.id, editor) ? (
            <Button
              variant="destructive"
              size="md"
              disabled={busy}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                void run((shell) => shell.cancelOrder(order.id)).then((exit) => {
                  if (Exit.isSuccess(exit)) onOpenChange(false);
                });
              }}
            >
              Cancel order
            </Button>
          ) : null}
          {job && editor !== undefined && canMarkArrived(services, job.id, editor) ? (
            <Button
              variant="prominent"
              size="md"
              disabled={busy}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => void run((shell) => shell.markServiceArrived(job.id))}
            >
              They&rsquo;re here
            </Button>
          ) : null}
          {job && editor !== undefined && canCompleteService(services, job.id, "", editor) ? (
            <Button
              variant="prominent"
              size="md"
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                void run((shell) => shell.completeServiceVisit(job.id)).then((exit) => {
                  if (Exit.isSuccess(exit)) onOpenChange(false);
                });
              }}
            >
              Finish visit
            </Button>
          ) : null}
          {job && editor !== undefined && canCancelService(services, job.id, editor) ? (
            <Button
              variant="outline"
              size="md"
              disabled={busy}
              className="min-h-12 rounded-full border-destructive/35 text-destructive"
              onClick={() => {
                void run((shell) => shell.cancelServiceVisit(job.id)).then((exit) => {
                  if (Exit.isSuccess(exit)) onOpenChange(false);
                });
              }}
            >
              Cancel visit
            </Button>
          ) : null}
          <Button variant="outline" size="md" className="min-h-12 rounded-full text-control font-bold" onClick={onVideoCall}>
            <Video aria-hidden size={18} />
            Video call {nameForHer}
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

function TodayHeroHeader({
  label,
  seniorPhotoSrc,
  today,
  dimmed,
  isOffline,
  isOnlineReported,
  canSeeScreen,
  telHref,
  busy,
  onVideoCall,
  onSeeScreen,
  onSend,
}: {
  readonly label: string;
  readonly seniorPhotoSrc?: string;
  readonly today: TodayDigest;
  readonly dimmed: boolean;
  readonly isOffline: boolean;
  readonly isOnlineReported: boolean;
  readonly canSeeScreen: boolean;
  readonly telHref: string;
  readonly busy: boolean;
  readonly onVideoCall: () => void;
  readonly onSeeScreen: () => void;
  readonly onSend: () => void;
}) {
  return (
    <section aria-label={label || "Home"} className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        {label ? (
          <div
            data-photo-dimmed={dimmed ? "true" : "false"}
            data-status-ring={isOnlineReported ? "online" : isOffline ? "offline" : "idle"}
            className={`rounded-full ring-2 ring-offset-2 ring-offset-background ${
              dimmed ? "opacity-50 ring-border" : isOnlineReported ? "ring-signal" : "ring-border"
            }`}
          >
            <Avatar name={label} src={seniorPhotoSrc} size={48} tone={4} />
          </div>
        ) : null}
        <div className="flex flex-col gap-0.5">
          <h1 className="m-0 text-title-sm font-bold text-foreground">{label || "Home"}</h1>
          <p className="m-0 text-detail text-muted-foreground">
            {topLine(today)}
            {showsBatteryLow(today) ? " · Battery low" : ""}
          </p>
        </div>
      </div>
      {label ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="prominent"
            size="sm"
            disabled={busy || isOffline}
            className="min-h-11 rounded-full font-bold"
            onClick={onVideoCall}
          >
            <Video aria-hidden size={16} />
            Video call {label}
          </Button>
          {isOffline ? (
            <a
              href={telHref}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border bg-card px-4 text-detail font-bold text-foreground no-underline"
            >
              <Phone aria-hidden size={16} />
              Call her phone
            </a>
          ) : canSeeScreen ? (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              className="min-h-11 rounded-full font-bold"
              onClick={onSeeScreen}
            >
              <Monitor aria-hidden size={16} />
              See screen
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 rounded-full font-bold"
            onClick={onSend}
          >
            <Send aria-hidden size={16} />
            Send to {label}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function TodayExtraDialogs({
  label,
  nameForHer,
  today,
  calendar,
  entryTitles,
  extraEvents,
  selectedReminder,
  selectedAppointment,
  canEditToday,
  onCloseReminder,
  onCloseAppointment,
  onMarkDone,
  onOpenCalendar,
  photoDialogOpen,
  onPhotoDialogChange,
  busy,
  run,
}: {
  readonly label: string;
  readonly nameForHer: string;
  readonly today: TodayDigest;
  readonly calendar: SharedCalendar;
  readonly entryTitles: Readonly<Record<number, string>>;
  readonly extraEvents: readonly { readonly kind: string; readonly title: string }[];
  readonly selectedReminder: DigestEntry | null;
  readonly selectedAppointment: DigestEntry | null;
  readonly canEditToday: boolean;
  readonly onCloseReminder: () => void;
  readonly onCloseAppointment: () => void;
  readonly onMarkDone: (seqNum: number) => void;
  readonly onOpenCalendar?: () => void;
  readonly photoDialogOpen: boolean;
  readonly onPhotoDialogChange: (open: boolean) => void;
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [nudgePhotoHash, setNudgePhotoHash] = useState("");
  const [nudgePhotoName, setNudgePhotoName] = useState("");

  return (
    <>
      <Dialog open={selectedReminder !== null} onOpenChange={(open) => { if (!open) onCloseReminder(); }}>
        <DialogContent closeLabel="Close reminder details">
          <DialogTitle>
            {selectedReminder
              ? `${entryDisplayTitle(selectedReminder, entryTitles, calendar, extraEvents)} · ${formatMinuteOfDay(selectedReminder.minuteOfDay)}`
              : "Reminder"}
          </DialogTitle>
          {selectedReminder ? (
            <p className="m-0 text-detail text-muted-foreground">
              Status: {outcomeText(shownWord(today, selectedReminder), selectedReminder.minuteOfDay)}
            </p>
          ) : null}
          <DialogActions>
            {selectedReminder && canEditToday && selectedReminder.outcome.state !== "Done" ? (
              <Button
                variant="prominent"
                size="md"
                className="min-h-12 rounded-full text-control font-bold"
                onClick={() => onMarkDone(selectedReminder.seqNum)}
              >
                <Check aria-hidden size={18} />
                Mark done
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="md"
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                onCloseReminder();
                onOpenCalendar?.();
              }}
            >
              Add it again
            </Button>
            <Button
              variant="outline"
              size="md"
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                onCloseReminder();
                void run((shell) => shell.startVideoCall(false, "reminder"));
              }}
            >
              <Video aria-hidden size={18} />
              Video call {nameForHer}
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>

      <Dialog open={selectedAppointment !== null} onOpenChange={(open) => { if (!open) onCloseAppointment(); }}>
        <DialogContent closeLabel="Close appointment details">
          <DialogTitle>
            {selectedAppointment
              ? `${entryDisplayTitle(selectedAppointment, entryTitles, calendar, extraEvents)} · ${formatMinuteOfDay(selectedAppointment.minuteOfDay)}`
              : "Appointment"}
          </DialogTitle>
          <p className="m-0 text-detail text-muted-foreground">
            Scheduled for {selectedAppointment ? formatMinuteOfDay(selectedAppointment.minuteOfDay) : "today"}.
          </p>
          <DialogActions>
            <Button
              variant="prominent"
              size="md"
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                onCloseAppointment();
                onOpenCalendar?.();
              }}
            >
              Open in Calendar
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>

      <Dialog open={photoDialogOpen} onOpenChange={onPhotoDialogChange}>
        <DialogContent closeLabel="Close photo upload">
          <DialogTitle>Add your calling photo</DialogTitle>
          <p className="m-0 text-detail text-muted-foreground">
            {label || "She"} will see this photo whenever you call.
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nudge-photo-file">Choose a photo</Label>
            <Input
              id="nudge-photo-file"
              type="file"
              accept="image/*"
              capture="user"
              className="block min-h-12 w-full rounded-tile border border-border bg-panel px-3 py-2.5 text-detail text-foreground"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                setNudgePhotoName(file.name);
                setNudgePhotoHash(hashPhotoFile(file));
              }}
            />
            {nudgePhotoName ? <span className="text-detail text-muted-foreground">Selected: {nudgePhotoName}</span> : null}
          </div>
          <DialogActions>
            <Button
              variant="prominent"
              size="md"
              loading={busy}
              disabled={busy || nudgePhotoHash === ""}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                void run((shell) => shell.storeCallingPhoto(nudgePhotoHash)).then((exit) => {
                  if (Exit.isSuccess(exit)) {
                    setNudgePhotoHash("");
                    setNudgePhotoName("");
                    onPhotoDialogChange(false);
                  }
                });
              }}
            >
              <Camera aria-hidden size={18} />
              Save photo
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function TodayTab({ onOpenCalendar }: { readonly onOpenCalendar?: () => void } = {}) {
  const session = useSession();
  const today = useTodayDigestSelector(selectToday);
  const circle = useCareCircleSelector(selectCircle);
  const pairing = usePairingSelector(selectPairing);
  const calendar = useCalendarSelector(selectCalendar);
  const calendarMeta = useCalendarMeta();
  const rides = useRidesSelector(selectRides);
  const deliveries = useDeliveriesSelector(selectDeliveries);
  const services = useServicesSelector(selectServices);
  const billPay = useBillPaySelector(selectBillPay);
  const benefits = useBenefitsSelector(selectBenefits);
  const billState = useBillCoSignState();
  const aboutHer = useAboutHerState();
  const uiMeta = useUiMetaState();
  const label = useSeniorLabel();
  const { error, busy, run } = useActionFeedback();

  const [coSignTarget, setCoSignTarget] = useState<CoSignTarget | null>(null);
  const [coSignMissingNotice, setCoSignMissingNotice] = useState<string | null>(null);
  const [nowDialogOpen, setNowDialogOpen] = useState(false);
  const [selectedReminder, setSelectedReminder] = useState<DigestEntry | null>(null);
  const [selectedAppointment, setSelectedAppointment] = useState<DigestEntry | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const [pairingOpen, setPairingOpen] = useState(false);
  const [photoDialogOpen, setPhotoDialogOpen] = useState(false);

  if (!areaConnected(session, "today")) {
    return (
      <div data-companion-tab="today" className="flex flex-col gap-4">
        <h1 className="m-0 text-title-sm font-bold text-foreground">Home</h1>
        <JoinCirclePrompt onJoin={() => setPairingOpen(true)} />
        <PairingFlow open={pairingOpen} onOpenChange={setPairingOpen} />
      </div>
    );
  }

  const needs = needsShown(today);
  const hasDeliveryNeeds = hasDeliveryAttention(deliveries);
  const liveOrderNow = activeNowDelivery(today, deliveries);
  const showNowSection = showsNowCard(today) || liveOrderNow !== undefined;
  const nowHeadline = showsNowCard(today)
    ? nowTitle(today.now.nowKind, today.now.nowRef, rides, deliveries, services)
    : liveOrderNow
      ? liveDeliveryStatusLine(liveOrderNow)
      : "";
  const servicesEditor = roleIn(session, "services", EDITOR_ROLES);
  const nameForHer = label || "her";
  const dimmed = photoDimmed(today);
  const seniorPhoto = personOf(circle, "senior").photo;
  const seniorPhotoSrc = seniorPhoto.tag === "PhotoRef" ? seniorPhoto.hash : undefined;
  const canEditToday = roleIn(session, "today", EDITOR_ROLES) !== undefined;
  const isOffline = heroLine(today) === "HeroOfflineSince";
  const isOnlineReported = today.tabletReported && !isOffline;
  const memberId = resolveMemberId(session, circle);
  const myAccess = personOf(circle, memberId).access;
  const canSeeScreen = myAccess === "SeeScreen" || myAccess === "HelpOnScreen";
  const telHref = aboutHer.phoneNumber.trim() !== "" ? `tel:${aboutHer.phoneNumber.trim()}` : "tel:";

  return (
    <div data-companion-tab="today" className="flex flex-col gap-6">
      {error ? <Alert variant="caution">{error}</Alert> : null}
      {coSignMissingNotice ? <Alert variant="info">{coSignMissingNotice}</Alert> : null}

      <TodayHeroHeader
        label={label}
        seniorPhotoSrc={seniorPhotoSrc}
        today={today}
        dimmed={dimmed}
        isOffline={isOffline}
        isOnlineReported={isOnlineReported}
        canSeeScreen={canSeeScreen}
        telHref={telHref}
        busy={busy}
        onVideoCall={() => void run((shell) => shell.startVideoCall(false, "check-in"))}
        onSeeScreen={() => void run((shell) => shell.startVideoCall(true, "screen-help"))}
        onSend={() => setSendOpen(true)}
      />

      {pairing.stage === "Paired" && !pairing.hasPhoto && pairing.photoNudgeCount === 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-row border border-border bg-info-soft px-4 py-3">
          <span className="text-detail font-semibold text-foreground">
            {label || "She"} saw your initials on this call.
          </span>
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 rounded-full"
            onClick={() => setPhotoDialogOpen(true)}
          >
            <Camera aria-hidden size={15} />
            Add photo
          </Button>
        </div>
      ) : null}

      <section aria-label="Needs you" className="flex flex-col gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Needs you</h2>
        {nothingNeedsYou(today) && !hasDeliveryNeeds ? (
          <p className="m-0 text-detail text-muted-foreground">Nothing needs you</p>
        ) : needs.length === 0 && !hasDeliveryNeeds ? (
          <p className="m-0 text-detail text-muted-foreground">Waiting for her tablet to reconnect.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {needs.map((need) => (
              <NeedsYouRow
                key={`${need.kind}-${need.refId}-${need.seq}`}
                need={need}
                label={label}
                today={today}
                circle={circle}
                canDealtWith={session.kind === "Connected" && showsDealtWith(circle, need.kind, session.role)}
                onVideoCall={() => void run((shell) => shell.startVideoCall(false, need.kind))}
                onSeeScreen={() => void run((shell) => shell.startVideoCall(true, "stuck-help"))}
                onJoinCall={() => void run((shell) => shell.askToJoinCall())}
                onDealtWith={() => {
                  if (need.kind === "HazardNeed") void run((shell) => shell.closeHomeHazard());
                  else if (need.kind === "SheAskedNeed") void run((shell) => shell.closeHelpAlert());
                }}
                onOpenCoSign={() => {
                  const target = resolveCoSignTarget(
                    need.refId,
                    rides,
                    deliveries,
                    services,
                    billPay,
                    benefits,
                    billState.bills,
                    billState.applications,
                  );
                  if (target) {
                    setCoSignMissingNotice(null);
                    setCoSignTarget(target);
                  } else {
                    setCoSignMissingNotice("That request is no longer waiting for your OK.");
                  }
                }}
                onOpenReminder={() => {
                  const found = today.entries.find((entry) => entry.seqNum === need.seq) ?? null;
                  setSelectedReminder(found);
                }}
              />
            ))}
            <DeliveryNeedsCards
              deliveries={deliveries}
              editor={servicesEditor}
              busy={busy}
              run={run}
              onOpenOrderSheet={(orderId) => {
                setCoSignMissingNotice(null);
                setCoSignTarget({ kind: "order", id: orderId });
              }}
            />
          </ul>
        )}
      </section>

      {showNowSection ? (
        <section aria-label="Now">
          <button
            type="button"
            onClick={() => setNowDialogOpen(true)}
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3 text-left shadow-float"
          >
            <span className="text-control font-bold text-foreground">{nowHeadline}</span>
            <SignalBadge tone="signal" size="sm" dot>
              Now
            </SignalBadge>
          </button>
        </section>
      ) : null}

      <section aria-label="Today" className="flex flex-col gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Today</h2>
        {!today.sharingEnabled ? (
          <Alert variant="info">{label || "She"} paused sharing her day.</Alert>
        ) : today.entries.length === 0 ? (
          <p className="m-0 text-detail text-muted-foreground">Nothing on today</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {today.entries.map((entry) => {
              const title = entryDisplayTitle(entry, uiMeta.entryTitles, calendar, calendarMeta.extraEvents);
              const timeLabel =
                entry.kind === "ReminderItem"
                  ? outcomeText(shownWord(today, entry), entry.minuteOfDay)
                  : formatMinuteOfDay(entry.minuteOfDay);
              return (
                <li key={entry.seqNum}>
                  <button
                    type="button"
                    onClick={() => {
                      if (entry.kind === "ReminderItem") setSelectedReminder(entry);
                      else setSelectedAppointment(entry);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-row border border-border bg-card px-4 py-3 text-left"
                  >
                    <span className="flex items-center gap-3 text-control font-bold text-foreground">
                      {entry.kind === "ReminderItem" ? (
                        <Pill aria-hidden size={18} strokeWidth={2.2} />
                      ) : (
                        <CalendarDays aria-hidden size={18} strokeWidth={2.2} />
                      )}
                      {title}
                    </span>
                    <span className="text-detail text-muted-foreground tabular-nums">{timeLabel}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <TodayExtraDialogs
        label={label}
        nameForHer={nameForHer}
        today={today}
        calendar={calendar}
        entryTitles={uiMeta.entryTitles}
        extraEvents={calendarMeta.extraEvents}
        selectedReminder={selectedReminder}
        selectedAppointment={selectedAppointment}
        canEditToday={canEditToday}
        onCloseReminder={() => setSelectedReminder(null)}
        onCloseAppointment={() => setSelectedAppointment(null)}
        onMarkDone={(seq) => {
          void run((shell) => shell.markReminderDone(seq)).then((exit) => {
            if (Exit.isSuccess(exit)) setSelectedReminder(null);
          });
        }}
        onOpenCalendar={onOpenCalendar}
        photoDialogOpen={photoDialogOpen}
        onPhotoDialogChange={setPhotoDialogOpen}
        busy={busy}
        run={run}
      />

      <NowDetailDialog
        open={nowDialogOpen}
        onOpenChange={setNowDialogOpen}
        today={today}
        rides={rides}
        deliveries={deliveries}
        services={services}
        seniorLabel={label}
        onVideoCall={() => {
          setNowDialogOpen(false);
          void run((shell) => shell.startVideoCall(false, "now-card"));
        }}
      />
      <CoSignSheet target={coSignTarget} onClose={() => setCoSignTarget(null)} />
      <SendMediaSheet open={sendOpen} onOpenChange={setSendOpen} />
    </div>
  );
}
