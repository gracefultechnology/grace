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
import { Bell, CalendarDays, Camera, Check, Monitor, Phone, Send, Video } from "lucide-react";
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
import { canCancelGroceryOrder, type Deliveries } from "../../gen/concierge__groceryAndErrands.ts";
import {
  canCancelService,
  canCompleteService,
  canMarkArrived,
  type Services,
} from "../../gen/concierge__homeServices.ts";
import { canCancelRide, type Rides } from "../../gen/concierge__ridePlanning.ts";
import { personOf, type CareCircle } from "../../gen/shared__careCircle.ts";
import {
  EDITOR_ROLES,
  areaConnected,
  formatCents,
  formatMinuteOfDay,
  formatOrderTotal,
  formatProName,
  formatVendorChannel,
  hashPhotoFile,
  resolveMemberId,
  roleIn,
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
  useBillCoSignState,
  useBillPaySelector,
  useCalendarMeta,
  useCalendarSelector,
  useCareCircleSelector,
  useDeliveriesSelector,
  usePairingSelector,
  useRidesSelector,
  useRemoteControlEnabled,
  useSeniorLabel,
  useServicesSelector,
  useSession,
  useTodayDigestSelector,
  useUiMetaState,
  useVideoCallingEnabled,
} from "../useCompanion.ts";

const selectToday = (today: TodayDigest) => today;
const selectCircle = (circle: CareCircle) => circle;
const selectPairing = (pairing: CompanionPairing) => pairing;
const selectCalendar = (calendar: SharedCalendar) => calendar;
const selectRides = (rides: Rides) => rides;
const selectDeliveries = (deliveries: Deliveries) => deliveries;
const selectServices = (services: Services) => services;
const selectBillPay = (billPay: BillPayPolicy) => billPay;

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
      return order ? `${order.kind} delivery from ${order.channel} is arriving` : "A delivery is arriving";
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
  bills: readonly BillCoSignItem[],
): CoSignTarget | null {
  const trimmed = refId.trim();
  const ride = rides.rides.find((item) => item.id === trimmed) ?? (trimmed === "" ? rides.rides.find((item) => item.phase === "AwaitingCoSign") : undefined);
  if (ride) return { kind: "ride", id: ride.id };
  const order = deliveries.orders.find((item) => item.id === trimmed) ?? (trimmed === "" ? deliveries.orders.find((item) => item.phase === "AwaitingCoSign") : undefined);
  if (order) return { kind: "order", id: order.id };
  const job = services.jobs.find((item) => item.id === trimmed) ?? (trimmed === "" ? services.jobs.find((item) => item.phase === "AwaitingCoSign") : undefined);
  if (job) return { kind: "hire", jobId: job.id, proId: job.pickedPro };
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
  videoCallingEnabled,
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
  readonly videoCallingEnabled: boolean;
  readonly onVideoCall: () => void;
  readonly onSeeScreen: () => void;
  readonly onJoinCall: () => void;
  readonly onDealtWith: () => void;
  readonly onOpenCoSign: () => void;
  readonly onOpenReminder: () => void;
}) {
  const nameForHer = label || "her";
  const helperActive = videoCallingEnabled && rowButton(need) === "JoinTheCall";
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
            {videoCallingEnabled ? (
              <Button variant="prominent" size="sm" className="min-h-11 rounded-full font-bold" onClick={onVideoCall}>
                <Video aria-hidden size={16} />
                Video call {nameForHer}
              </Button>
            ) : null}
            {canDealtWith ? (
              <Button variant="outline" size="sm" className="min-h-11 rounded-full font-bold" onClick={onDealtWith}>
                <Check aria-hidden size={16} />
                It&rsquo;s dealt with
              </Button>
            ) : null}
          </>
        ) : need.kind === "MissedCallNeed" ? (
          videoCallingEnabled ? (
            <Button variant="prominent" size="sm" className="min-h-11 rounded-full font-bold" onClick={onVideoCall}>
              <Video aria-hidden size={16} />
              Video call {nameForHer}
            </Button>
          ) : null
        ) : need.kind === "MissedReminderNeed" ? (
          <Button variant="outline" size="sm" className="min-h-11 rounded-full font-bold" onClick={onOpenReminder}>
            Open reminder
          </Button>
        ) : need.kind === "CoSignNeed" ? (
          <Button variant="prominent" size="sm" className="min-h-11 rounded-full font-bold" onClick={onOpenCoSign}>
            Approve or decline
          </Button>
        ) : videoCallingEnabled ? (
          <Button variant="prominent" size="sm" className="min-h-11 rounded-full font-bold" onClick={onSeeScreen}>
            <Monitor aria-hidden size={16} />
            See her screen
          </Button>
        ) : null}
      </div>
    </li>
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
  readonly onVideoCall: (() => void) | undefined;
}) {
  const session = useSession();
  const { error, busy, run } = useActionFeedback();
  if (!open || !showsNowCard(today)) return null;

  const editor = roleIn(session, "services", EDITOR_ROLES);
  const nameForHer = seniorLabel || "her";
  const ride = today.now.nowKind === "RideOnItsWay" ? rides.rides.find((item) => item.id === today.now.nowRef) : undefined;
  const order = today.now.nowKind === "DeliveryArriving" ? deliveries.orders.find((item) => item.id === today.now.nowRef) : undefined;
  const job = today.now.nowKind === "VisitUnderway" ? services.jobs.find((item) => item.id === today.now.nowRef) : undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel="Close now details">
        <DialogTitle>{nowTitle(today.now.nowKind, today.now.nowRef, rides, deliveries, services)}</DialogTitle>
        {error ? <Alert variant="caution">{error}</Alert> : null}
        {ride ? (
          <div className="flex flex-col gap-1.5 text-detail text-muted-foreground">
            <span className="font-bold text-foreground">Destination: {ride.destination}</span>
            {ride.driver.firstName ? <span>Driver: {ride.driver.firstName} · {ride.driver.carModel} ({ride.driver.plate})</span> : null}
            {ride.vendorRef ? <span>Reference: #{ride.vendorRef}</span> : null}
          </div>
        ) : null}
        {order ? (
          <div className="flex flex-col gap-1.5 text-detail text-muted-foreground">
            <span className="font-bold text-foreground">
              {formatVendorChannel(order.channel)} · {order.itemCount} items ({formatOrderTotal(order)})
            </span>
            {order.deliveryNote ? <span>Delivery note: {order.deliveryNote}</span> : null}
            {order.receiptRef ? <span>Order #{order.receiptRef}</span> : null}
          </div>
        ) : null}
        {job ? (
          <div className="flex flex-col gap-1.5 text-detail text-muted-foreground">
            <span className="font-bold text-foreground">{job.summary}</span>
            {job.pickedPro ? <span>Business: {services.asks.find((a) => a.jobId === job.id && a.proId === job.pickedPro)?.businessName ?? formatProName(job.pickedPro)}</span> : null}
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
          {onVideoCall ? (
            <Button variant="outline" size="md" className="min-h-12 rounded-full text-control font-bold" onClick={onVideoCall}>
              <Video aria-hidden size={18} />
              Video call {nameForHer}
            </Button>
          ) : null}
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
  readonly onVideoCall: (() => void) | undefined;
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
        <div
          className="flex flex-col gap-0.5"
          data-story='spec/companion/todayDigest.md, "Story: See at a glance whether Margaret is OK"'
          data-quint="heroLine"
        >
          <h1 className="m-0 text-title-sm font-bold text-foreground">{label || "Home"}</h1>
          <p className="m-0 text-detail text-muted-foreground">
            {topLine(today)}
            {showsBatteryLow(today) ? " · Battery low" : ""}
          </p>
        </div>
      </div>
      {label ? (
        <div className="flex flex-wrap gap-2">
          {onVideoCall ? (
            <Button
              variant="prominent"
              size="sm"
              disabled={busy || isOffline}
              data-story='spec/companion/index.md, "Story: Be in a call with Margaret from my phone"'
              data-quint="callButtonWords"
              className="min-h-11 rounded-full font-bold"
              onClick={onVideoCall}
            >
              <Video aria-hidden size={16} />
              Video call {label}
            </Button>
          ) : null}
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
              data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
              data-quint="askScreen"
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
            data-story='spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"'
            data-quint="sendWords"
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
  onVideoCall,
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
  readonly onVideoCall: (() => void) | undefined;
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
            {onVideoCall ? (
              <Button
                variant="outline"
                size="md"
                className="min-h-12 rounded-full text-control font-bold"
                onClick={() => {
                  onCloseReminder();
                  onVideoCall();
                }}
              >
                <Video aria-hidden size={18} />
                Video call {nameForHer}
              </Button>
            ) : null}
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

// spec/concierge/billPayGuardrails.md, "Story: A bill that needs Susan's OK pauses at the review"
function WebsiteBillNeed({ name }: { readonly name: string }) {
  const { websiteReview } = useBillCoSignState();
  const { run, error, busy } = useActionFeedback();
  const [reviewing, setReviewing] = useState("");
  if (!websiteReview) return null;
  const { requestId, state } = websiteReview;
  const amount = formatCents(state.serverRecord.amountCents);
  const payee = state.serverRecord.payeeRef;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-row border border-border bg-panel px-4 py-3">
      <div className="flex min-w-0 flex-col gap-1">
        <strong className="text-control">Bill for {name} · {amount}</strong>
        <span className="break-all text-detail text-muted-foreground">{payee}</span>
      </div>
      <Button variant="prominent" size="md" onClick={() => setReviewing(requestId)}>Review bill</Button>
      <Dialog open={reviewing === requestId} onOpenChange={(open) => { if (!open) setReviewing(""); }}>
        <DialogContent closeLabel="Close bill review">
          <DialogTitle>Review this bill</DialogTitle>
          <p className="m-0 break-all text-control">{payee}</p>
          <strong className="text-body">{amount} including fees</strong>
          <p className="m-0 text-detail">Your OK lets {name} continue. Only {name} can submit the payment on the website.</p>
          {error ? <Alert variant="caution">{error}</Alert> : null}
          <DialogActions>
            <Button variant="outline" size="md" disabled={busy}
              data-story='spec/concierge/billPayGuardrails.md, "Story: Dispatch portal or Checkbook.io payments with zero server PAN storage"'
              data-quint="haltBillPayment" onClick={() => void run((shell) => shell.decideWebsiteBill(requestId, false))}>Not now</Button>
            <Button variant="prominent" size="md" disabled={busy}
              data-story='spec/concierge/billPayGuardrails.md, "Story: Dispatch portal or Checkbook.io payments with zero server PAN storage"'
              data-quint="caregiverCoSignBill" onClick={() => void run((shell) => shell.decideWebsiteBill(requestId, true))}>Approve</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </div>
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
  const billState = useBillCoSignState();
  const aboutHer = useAboutHerState();
  const uiMeta = useUiMetaState();
  const label = useSeniorLabel();
  const videoCallingEnabled = useVideoCallingEnabled();
  const remoteControlEnabled = useRemoteControlEnabled();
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
  const websiteBill = roleIn(session, "services", EDITOR_ROLES) && billState.websiteReview;
  const nameForHer = label || "her";
  const dimmed = photoDimmed(today);
  const seniorPhoto = personOf(circle, "senior").photo;
  const seniorPhotoSrc = seniorPhoto.tag === "PhotoRef" ? seniorPhoto.hash : undefined;
  const canEditToday = roleIn(session, "today", EDITOR_ROLES) !== undefined;
  const isOffline = heroLine(today) === "HeroOfflineSince";
  const isOnlineReported = today.tabletReported && !isOffline;
  const memberId = resolveMemberId(session, circle);
  const canSeeScreen = videoCallingEnabled && remoteControlEnabled && personOf(circle, memberId).canViewScreen;
  const videoCall = (reason: string) =>
    videoCallingEnabled ? () => void run((shell) => shell.startVideoCall(false, reason)) : undefined;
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
        onVideoCall={videoCall("check-in")}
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
        {websiteBill ? <WebsiteBillNeed key={websiteBill.requestId} name={label || "your family member"} /> : null}
        {nothingNeedsYou(today) ? (
          websiteBill ? null : <p className="m-0 text-detail text-muted-foreground">Nothing needs you</p>
        ) : needs.length === 0 ? (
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
                videoCallingEnabled={videoCallingEnabled}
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
                    billState.bills,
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
          </ul>
        )}
      </section>

      {showsNowCard(today) ? (
        <section aria-label="Now">
          <button
            type="button"
            onClick={() => setNowDialogOpen(true)}
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3 text-left shadow-float"
          >
            <span className="text-control font-bold text-foreground">
              {nowTitle(today.now.nowKind, today.now.nowRef, rides, deliveries, services)}
            </span>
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
                        <Bell aria-hidden size={18} strokeWidth={2.2} />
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
        onVideoCall={videoCall("reminder")}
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
        onVideoCall={
          videoCallingEnabled
            ? () => {
                setNowDialogOpen(false);
                void run((shell) => shell.startVideoCall(false, "now-card"));
              }
            : undefined
        }
      />
      <CoSignSheet target={coSignTarget} onClose={() => setCoSignTarget(null)} />
      <SendMediaSheet open={sendOpen} onOpenChange={setSendOpen} />
    </div>
  );
}
