// spec/companion/servicesHub.md, "Story: Track active concierge requests and inspect itemized quotes"; spec/companion/servicesHub.md, "Story: Enforce caregiver co-sign above spend thresholds and protect home-service addresses"; spec/companion/todayDigest.md, "A primary caregiver changes the care plan only outside Independent"; spec/companion/notifications.md, "Story: Route four alert tiers with zero marketing spam and zero PHI on push relays"
import { Alert, Button, SegmentedControl, SignalBadge, Switch, type SegmentedOption } from "@repo/ui";
import { Car, CheckCircle2, Receipt, ShoppingBasket, Wrench } from "lucide-react";
import { canSetQuietHours, type CompanionNotifications } from "../../gen/companion__notifications.ts";
import { canRejectQuote, canRequestService, type ServiceDomain, type ServicesHub } from "../../gen/companion__servicesHub.ts";
import { canChangeCarePlanMode, type CarePlanMode, type TodayDigest } from "../../gen/companion__todayDigest.ts";
import { EDITOR_ROLES, PRIMARY_ROLES, areaConnected, careModeLabel, formatCents, roleIn, serviceLabel } from "../companionTypes.ts";
import { NotConnected } from "../NotConnected.tsx";
import {
  shallowEqual,
  useActionFeedback,
  useNotificationsSelector,
  useServicesSelector,
  useSession,
  useTodayDigestSelector,
} from "../useCompanion.ts";

const selectServicesState = (services: ServicesHub) => services;
const selectToday = (today: TodayDigest) => today;
const selectQuietHours = (notifications: CompanionNotifications) => ({
  quietHoursActive: notifications.quietHoursActive,
  canToggleQuiet: canSetQuietHours(notifications, !notifications.quietHoursActive, "CompanionUser"),
});

const SERVICE_DOMAINS: readonly ServiceDomain[] = ["BillPayment", "GroceryOrder", "RideTrip", "HomeHandyman"];
const CARE_PLANS: readonly CarePlanMode[] = ["Independent", "Collaborative", "ManagedMemorySupport"];
const CARE_PLAN_OPTIONS: SegmentedOption[] = CARE_PLANS.map((value) => ({ value, label: careModeLabel(value) }));

function VerticalIcon({ domain }: { readonly domain: ServiceDomain }) {
  switch (domain) {
    case "BillPayment":
      return <Receipt aria-hidden size={16} />;
    case "GroceryOrder":
      return <ShoppingBasket aria-hidden size={16} />;
    case "RideTrip":
      return <Car aria-hidden size={16} />;
    default:
      return <Wrench aria-hidden size={16} />;
  }
}

function servicePhaseLabel(services: ServicesHub): string {
  switch (services.phase) {
    case "ApprovedExecution":
      return "Sending";
    case "Dispatched":
      return `In progress · ETA ${services.etaMinutes} min`;
    case "CompletedService":
      return "Completed";
    case "RejectedService":
      return "Declined";
    case "Requested":
      return "Requested";
    case "QuoteReady":
      return "Quote ready";
    case "AwaitingCoSign":
      return "Needs approval";
    case "IdleService":
      return "Ready";
    case "VendorFailed":
      return "Didn't go through";
  }
}

function ConciergeSection() {
  const session = useSession();
  const services = useServicesSelector(selectServicesState);
  const { error, run } = useActionFeedback();
  const requester = roleIn(session, "services", EDITOR_ROLES);
  const decider = roleIn(session, "services", PRIMARY_ROLES);

  return (
    <section aria-label="Concierge requests" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Concierge</h2>
        {services.phase !== "IdleService" ? (
          <SignalBadge
            tone={services.phase === "CompletedService" ? "ok" : services.phase === "RejectedService" ? "destructive" : "info"}
            size="sm"
            icon={<CheckCircle2 size={14} />}
          >
            {servicePhaseLabel(services)}
          </SignalBadge>
        ) : null}
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {services.quoteItemCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-tile bg-surface-subtle px-4 py-3">
          <span className="text-control font-bold text-foreground">{serviceLabel(services.domain)}</span>
          <span className="text-control font-bold text-foreground tabular-nums">{formatCents(services.quotedCents)}</span>
        </div>
      ) : null}

      {decider !== undefined && canRejectQuote(services, decider) ? (
        <Button
          variant="outline"
          size="md"
          className="min-h-11 self-start rounded-full"
          onClick={() => void run((shell) => shell.declineQuote())}
        >
          Decline
        </Button>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {SERVICE_DOMAINS.map((domain) => (
          <Button
            key={domain}
            variant="outline"
            size="md"
            disabled={requester === undefined || !canRequestService(services, domain, requester)}
            className="min-h-11 rounded-full"
            onClick={() => void run((shell) => shell.requestService(domain))}
          >
            <VerticalIcon domain={domain} />
            {serviceLabel(domain)}
          </Button>
        ))}
      </div>
    </section>
  );
}

function SettingsSection() {
  const session = useSession();
  const today = useTodayDigestSelector(selectToday);
  const { quietHoursActive, canToggleQuiet } = useNotificationsSelector(selectQuietHours, shallowEqual);
  const { error, run } = useActionFeedback();
  const changer = roleIn(session, "circle", PRIMARY_ROLES);

  return (
    <section aria-label="Household care settings" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <h2 className="m-0 text-body font-bold text-foreground">Care Plan &amp; Settings</h2>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {areaConnected(session, "circle") ? (
        <SegmentedControl
          aria-label="Care Plan Mode"
          size="sm"
          value={today.careMode}
          onValueChange={(next) => {
            const plan = CARE_PLANS.find((mode) => mode === next);
            if (plan !== undefined) void run((shell) => shell.changeCarePlan(plan));
          }}
          disabled={changer === undefined || !CARE_PLANS.some((mode) => canChangeCarePlanMode(today, mode, changer))}
          options={CARE_PLAN_OPTIONS}
        />
      ) : null}

      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-tile bg-surface-subtle px-3.5 py-2">
        <span className="text-detail font-semibold text-foreground">Quiet hours</span>
        <Switch
          size="sm"
          aria-label="Quiet hours"
          checked={quietHoursActive}
          disabled={!canToggleQuiet}
          onCheckedChange={(checked) => void run((shell) => shell.setQuietHours(checked))}
        />
      </label>
    </section>
  );
}

export function ServicesTab() {
  const session = useSession();
  return (
    <div data-companion-tab="services" className="flex flex-col gap-4">
      {areaConnected(session, "services") ? <ConciergeSection /> : <NotConnected />}
      <SettingsSection />
    </div>
  );
}
