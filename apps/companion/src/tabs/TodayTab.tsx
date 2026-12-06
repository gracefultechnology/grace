// spec/companion/todayDigest.md, "Story: See Margaret's day: her reminders and appointments, and how each went"; spec/companion/todayDigest.md, "Story: See at a glance whether Margaret is OK"; spec/companion/todayDigest.md, "Story: See first what needs me, and what is happening now"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"
import {
  Alert,
  Avatar,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  SignalBadge,
} from "@repo/ui";
import { Exit } from "effect";
import { CalendarDays, Camera, Check, Monitor, Pill, Send, Smartphone, Video } from "lucide-react";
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
import type { Benefits } from "../../gen/shared__benefits.ts";
import { personOf, type CareCircle } from "../../gen/shared__careCircle.ts";
import {
  EDITOR_ROLES,
  areaConnected,
  formatMinuteOfDay,
  roleIn,
  type CoSignTarget,
} from "../companionTypes.ts";
import { NotConnected } from "../NotConnected.tsx";
import { CoSignSheet } from "../sheets/CoSignSheet.tsx";
import { PairingFlow } from "../sheets/PairingFlow.tsx";
import { SendMediaSheet } from "../sheets/SendMediaSheet.tsx";
import {
  useActionFeedback,
  useBenefitsSelector,
  useBillPaySelector,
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
      return `Talked to Grace at ${formatMinuteOfDay(today.health.lastGraceTalkMin)}`;
  }
}

function resolveCoSignTarget(
  refId: string,
  rides: Rides,
  deliveries: Deliveries,
  services: Services,
  billPay: BillPayPolicy,
  benefits: Benefits,
): CoSignTarget | null {
  const trimmed = refId.trim();
  if (trimmed === "") return null;
  const ride = rides.rides.find((item) => item.id === trimmed);
  if (ride) return { kind: "ride", id: ride.id };
  const order = deliveries.orders.find((item) => item.id === trimmed);
  if (order) return { kind: "order", id: order.id };
  const job = services.jobs.find((item) => item.id === trimmed);
  if (job) return { kind: "hire", jobId: job.id, proId: job.pickedPro };
  const benefitCase = benefits.cases.find((item) => item.caseId === trimmed);
  if (benefitCase) return { kind: "application", caseId: benefitCase.caseId };
  if (
    billPay.phase !== "BillIdle" &&
    (trimmed === "bill" || trimmed === billPay.serverRecord.payeeRef)
  ) {
    return { kind: "bill" };
  }
  return null;
}

function entryDisplayTitle(
  entry: DigestEntry,
  entryTitles: Readonly<Record<number, string>>,
  calendar: SharedCalendar,
): string {
  const custom = entryTitles[entry.seqNum];
  if (custom) return custom;
  if (calendar.phase === "ActiveEvent") {
    if (entry.kind === "ReminderItem" && calendar.kind === "Reminder") return calendar.title;
    if (entry.kind === "AppointmentItem" && calendar.kind !== "Reminder") return calendar.title;
  }
  return entry.kind === "ReminderItem" ? "Reminder" : "Appointment";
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
  const { error, run } = useActionFeedback();
  if (!open || !showsNowCard(today)) return null;

  const editor = roleIn(session, "services", EDITOR_ROLES);
  const nameForHer = seniorLabel || "her";
  const ride = today.now.nowKind === "RideOnItsWay" ? rides.rides.find((item) => item.id === today.now.nowRef) : undefined;
  const order =
    today.now.nowKind === "DeliveryArriving" ? deliveries.orders.find((item) => item.id === today.now.nowRef) : undefined;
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
              {order.kind} ({order.itemCount} items) · {order.channel}
            </span>
            {order.deliveryNote ? <span>Note: {order.deliveryNote}</span> : null}
            {order.receiptRef ? <span>Reference: #{order.receiptRef}</span> : null}
          </div>
        ) : null}
        {job ? (
          <div className="flex flex-col gap-1.5 text-detail text-muted-foreground">
            <span className="font-bold text-foreground">{job.summary}</span>
            {job.pickedPro ? <span>Business: {job.pickedPro}</span> : null}
          </div>
        ) : null}
        <DialogActions>
          {ride && editor !== undefined && canCancelRide(rides, ride.id, editor) ? (
            <Button
              variant="destructive"
              size="md"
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

function EntryDetailDialogs({
  today,
  calendar,
  entryTitles,
  selectedReminder,
  selectedAppointment,
  canEditToday,
  nameForHer,
  onCloseReminder,
  onCloseAppointment,
  onMarkDone,
  onOpenCalendar,
  onVideoCall,
}: {
  readonly today: TodayDigest;
  readonly calendar: SharedCalendar;
  readonly entryTitles: Readonly<Record<number, string>>;
  readonly selectedReminder: DigestEntry | null;
  readonly selectedAppointment: DigestEntry | null;
  readonly canEditToday: boolean;
  readonly nameForHer: string;
  readonly onCloseReminder: () => void;
  readonly onCloseAppointment: () => void;
  readonly onMarkDone: (seqNum: number) => void;
  readonly onOpenCalendar?: () => void;
  readonly onVideoCall: () => void;
}) {
  return (
    <>
      <Dialog open={selectedReminder !== null} onOpenChange={(open) => { if (!open) onCloseReminder(); }}>
        <DialogContent closeLabel="Close reminder details">
          <DialogTitle>
            {selectedReminder ? `${entryDisplayTitle(selectedReminder, entryTitles, calendar)} · ${formatMinuteOfDay(selectedReminder.minuteOfDay)}` : "Reminder"}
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
                onVideoCall();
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
              ? `${entryDisplayTitle(selectedAppointment, entryTitles, calendar)} · ${formatMinuteOfDay(selectedAppointment.minuteOfDay)}`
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
    </>
  );
}

export function TodayTab({ onOpenCalendar }: { readonly onOpenCalendar?: () => void } = {}) {
  const session = useSession();
  const today = useTodayDigestSelector(selectToday);
  const circle = useCareCircleSelector(selectCircle);
  const pairing = usePairingSelector(selectPairing);
  const calendar = useCalendarSelector(selectCalendar);
  const rides = useRidesSelector(selectRides);
  const deliveries = useDeliveriesSelector(selectDeliveries);
  const services = useServicesSelector(selectServices);
  const billPay = useBillPaySelector(selectBillPay);
  const benefits = useBenefitsSelector(selectBenefits);
  const uiMeta = useUiMetaState();
  const label = useSeniorLabel();
  const { error, run } = useActionFeedback();

  const [coSignTarget, setCoSignTarget] = useState<CoSignTarget | null>(null);
  const [coSignMissingNotice, setCoSignMissingNotice] = useState<string | null>(null);
  const [nowDialogOpen, setNowDialogOpen] = useState(false);
  const [selectedReminder, setSelectedReminder] = useState<DigestEntry | null>(null);
  const [selectedAppointment, setSelectedAppointment] = useState<DigestEntry | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const [pairingOpen, setPairingOpen] = useState(false);
  const [pairingMode, setPairingMode] = useState<"pairing" | "add-photo">("pairing");

  if (!areaConnected(session, "today")) {
    return (
      <div data-companion-tab="today" className="flex flex-col gap-4">
        <NotConnected />
        <Button
          variant="prominent"
          size="md"
          className="min-h-12 self-start rounded-full text-control font-bold"
          onClick={() => {
            setPairingMode("pairing");
            setPairingOpen(true);
          }}
        >
          <Smartphone aria-hidden size={18} />
          Join a circle
        </Button>
        <PairingFlow open={pairingOpen} onOpenChange={setPairingOpen} mode={pairingMode} />
      </div>
    );
  }

  const needs = needsShown(today);
  const nameForHer = label || "her";
  const dimmed = photoDimmed(today);
  const seniorPhoto = personOf(circle, "senior").photo;
  const seniorPhotoSrc = seniorPhoto.tag === "PhotoRef" ? seniorPhoto.hash : undefined;
  const canEditToday = roleIn(session, "today", EDITOR_ROLES) !== undefined;

  return (
    <div data-companion-tab="today" className="flex flex-col gap-6">
      {error ? <Alert variant="caution">{error}</Alert> : null}
      {coSignMissingNotice ? <Alert variant="info">{coSignMissingNotice}</Alert> : null}

      <section aria-label={label || "Home"} className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          {label ? (
            <div data-photo-dimmed={dimmed ? "true" : "false"} className={dimmed ? "opacity-50" : undefined}>
              <Avatar name={label} src={seniorPhotoSrc} size={48} tone={4} />
            </div>
          ) : null}
          <div className="flex flex-col gap-0.5">
            <h2 className="m-0 text-title-sm font-bold text-foreground">{label}</h2>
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
              className="min-h-11 rounded-full font-bold"
              onClick={() => void run((shell) => shell.startVideoCall(false, "check-in"))}
            >
              <Video aria-hidden size={16} />
              Video call {label}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 rounded-full font-bold"
              onClick={() => setSendOpen(true)}
            >
              <Send aria-hidden size={16} />
              Send to {label}
            </Button>
          </div>
        ) : null}
      </section>

      {pairing.stage === "Paired" && !pairing.hasPhoto && pairing.photoNudgeCount === 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-row border border-border bg-info-soft px-4 py-3">
          <span className="text-detail font-semibold text-foreground">
            {label || "She"} saw your initials on this call.
          </span>
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 rounded-full"
            onClick={() => {
              setPairingMode("add-photo");
              setPairingOpen(true);
            }}
          >
            <Camera aria-hidden size={15} />
            Add photo
          </Button>
        </div>
      ) : null}

      <section aria-label="Needs you" className="flex flex-col gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Needs you</h2>
        {nothingNeedsYou(today) ? (
          <p className="m-0 text-detail text-muted-foreground">Nothing needs you</p>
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
                  const target = resolveCoSignTarget(need.refId, rides, deliveries, services, billPay, benefits);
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
            {today.entries.map((entry) => (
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
                    {entryDisplayTitle(entry, uiMeta.entryTitles, calendar)}
                  </span>
                  <span className="text-detail text-muted-foreground tabular-nums">
                    {entry.kind === "ReminderItem"
                      ? outcomeText(shownWord(today, entry), entry.minuteOfDay)
                      : formatMinuteOfDay(entry.minuteOfDay)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <EntryDetailDialogs
        today={today}
        calendar={calendar}
        entryTitles={uiMeta.entryTitles}
        selectedReminder={selectedReminder}
        selectedAppointment={selectedAppointment}
        canEditToday={canEditToday}
        nameForHer={nameForHer}
        onCloseReminder={() => setSelectedReminder(null)}
        onCloseAppointment={() => setSelectedAppointment(null)}
        onMarkDone={(seq) => {
          void run((shell) => shell.markReminderDone(seq)).then((exit) => {
            if (Exit.isSuccess(exit)) setSelectedReminder(null);
          });
        }}
        onOpenCalendar={onOpenCalendar}
        onVideoCall={() => void run((shell) => shell.startVideoCall(false, "reminder"))}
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
      <PairingFlow open={pairingOpen} onOpenChange={setPairingOpen} mode={pairingMode} />
    </div>
  );
}
