// spec/companion/servicesHub.md, "Story: Track active concierge requests and inspect itemized quotes"; spec/companion/servicesHub.md, "Story: Enforce caregiver co-sign above spend thresholds and protect home-service addresses"; spec/companion/todayDigest.md, "The senior's display name is dynamic and never blank"; spec/companion/todayDigest.md, "Tightening CarePlanMode or pausing sharing purges out-of-scope timeline entries"; spec/companion/notifications.md, "Story: Route four alert tiers with zero marketing spam and zero PHI on push relays"
import {
  Alert,
  ApprovalCard,
  Button,
  Input,
  Label,
  Panel,
  SegmentedControl,
  SignalBadge,
  Switch,
  type SegmentedOption,
} from "@repo/ui";
import { Car, CheckCircle2, Receipt, ShoppingBasket, Wrench } from "lucide-react";
import { useState } from "react";
import { canSetQuietHours } from "../../gen/companion__notifications.ts";
import {
  canApproveWithinThreshold,
  canCoSignApprove,
  canInspectQuote,
  canRejectQuote,
  canRequestService,
} from "../../gen/companion__servicesHub.ts";
import { canChangeCarePlanMode } from "../../gen/companion__todayDigest.ts";
import {
  resolvedSeniorLabel,
  type CompanionNotifications,
  type CompanionSnapshot,
  type ServiceDomain,
  type ServicesHub,
  type TodayDigest,
} from "../companion.vibe";
import { formatCents } from "../companionTypes.ts";
import {
  shallowEqual,
  useActionFeedback,
  useCompanionSelector,
  useNotificationsSelector,
  useServicesSelector,
  useTodayDigestSelector,
} from "../useCompanion.ts";

const selectQuoteMeta = (snapshot: CompanionSnapshot) => snapshot.quoteMeta;
const selectServicesState = (services: ServicesHub) => services;
const selectProfileSettings = (today: TodayDigest) => ({
  seniorName: today.seniorName,
  careMode: today.careMode,
  canIndependent: canChangeCarePlanMode(today, "Independent", "PrimaryCaregiver"),
  canCollaborative: canChangeCarePlanMode(today, "Collaborative", "PrimaryCaregiver"),
  canManaged: canChangeCarePlanMode(today, "ManagedMemorySupport", "PrimaryCaregiver"),
});
const selectQuietHours = (notifications: CompanionNotifications) => ({
  quietHoursActive: notifications.quietHoursActive,
  canToggleQuiet: canSetQuietHours(notifications, !notifications.quietHoursActive, "CompanionUser"),
});

const SERVICE_VERTICALS: readonly {
  readonly domain: ServiceDomain;
  readonly label: string;
}[] = [
  { domain: "BillPayment", label: "Bill Pay" },
  { domain: "GroceryOrder", label: "Groceries" },
  { domain: "RideTrip", label: "Rides" },
  { domain: "HomeHandyman", label: "Home Services" },
];

const CARE_PLAN_OPTIONS: SegmentedOption[] = [
  { value: "Independent", label: "Independent" },
  { value: "Collaborative", label: "Collaborative" },
  { value: "ManagedMemorySupport", label: "Managed Care" },
];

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
      return "Approved";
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
  }
}

export function ServicesTab() {
  const services = useServicesSelector(selectServicesState);
  const { seniorName, careMode, canIndependent, canCollaborative, canManaged } = useTodayDigestSelector(
    selectProfileSettings,
    shallowEqual,
  );
  const { quietHoursActive, canToggleQuiet } = useNotificationsSelector(selectQuietHours, shallowEqual);
  const quoteMeta = useCompanionSelector(selectQuoteMeta);
  const { error, run } = useActionFeedback();

  const seniorLabel = resolvedSeniorLabel(seniorName);
  const [nameEdit, setNameEdit] = useState<{ readonly synced: string; readonly draft: string }>({
    synced: seniorName,
    draft: seniorName,
  });
  const nameDraft = nameEdit.synced === seniorName ? nameEdit.draft : seniorName;

  const inApprovalPhase = services.phase === "QuoteReady" || services.phase === "AwaitingCoSign";
  const canInspect = canInspectQuote(services, "PrimaryCaregiver");
  const canApprove =
    canCoSignApprove(services, "PrimaryCaregiver") ||
    canApproveWithinThreshold(services, "PrimaryCaregiver");
  const canDecline = canRejectQuote(services, "PrimaryCaregiver");
  const trimmedName = nameDraft.trim();
  const canRename = trimmedName !== "" && trimmedName !== seniorName;

  return (
    <div data-companion-tab="services" className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}

      {inApprovalPhase ? (
        <div className="flex flex-col gap-2">
          {!services.quoteInspected && canInspect ? (
            <Button
              variant="outline"
              size="md"
              className="min-h-11 self-start rounded-full"
              onClick={() => void run((shell) => shell.inspectActiveQuote())}
            >
              Review items ({quoteMeta.items.length})
            </Button>
          ) : null}
          <ApprovalCard
            category={quoteMeta.category}
            title={quoteMeta.title}
            vendor={quoteMeta.vendor}
            amount={formatCents(services.quotedCents)}
            anomalyLabel={quoteMeta.anomalyLabel}
            items={services.quoteInspected ? quoteMeta.items : []}
            privacyNote={quoteMeta.privacyNote}
            requireInspection={true}
            inspected={services.quoteInspected}
            approveLabel={services.phase === "AwaitingCoSign" ? "Co-Sign & Approve" : "Approve"}
            onApprove={canApprove ? () => void run((shell) => shell.approveAndDispatchActiveQuote(15)) : undefined}
            onDecline={canDecline ? () => void run((shell) => shell.declineActiveQuote()) : undefined}
          />
        </div>
      ) : services.phase !== "IdleService" ? (
        <section aria-label="Active concierge task" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-control font-bold text-foreground">{quoteMeta.title}</h2>
            <SignalBadge
              tone={
                services.phase === "CompletedService"
                  ? "ok"
                  : services.phase === "RejectedService"
                    ? "destructive"
                    : "info"
              }
              size="sm"
              icon={<CheckCircle2 size={14} />}
            >
              {servicePhaseLabel(services)}
            </SignalBadge>
          </div>
          <Panel variant="tinted" className="flex flex-wrap items-center justify-between gap-2 rounded-tile px-4 py-3">
            <span className="text-detail font-medium text-foreground">
              {quoteMeta.vendor} · {formatCents(services.quotedCents)}
            </span>
            <SignalBadge tone={services.addressReleasedToVendor ? "warn" : "ok"} size="sm">
              {services.domain === "HomeHandyman"
                ? services.addressReleasedToVendor
                  ? "Address shared after approval"
                  : "Address hidden until approved"
                : services.caregiverCoSigned
                  ? "Approved"
                  : "Ready"}
            </SignalBadge>
          </Panel>
        </section>
      ) : null}

      <section aria-label="Concierge requests" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">Concierge</h2>
          <SignalBadge tone="lavender" size="sm">
            Spend limit {formatCents(services.spendThresholdCents)}
          </SignalBadge>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {SERVICE_VERTICALS.map((vertical) => {
            const allowed = canRequestService(services, vertical.domain, "PrimaryCaregiver");
            return (
              <Button
                key={vertical.domain}
                variant={services.domain === vertical.domain && !allowed ? "primary" : "outline"}
                size="md"
                disabled={!allowed}
                className="min-h-11 rounded-full"
                onClick={() => void run((shell) => shell.startConciergeRequest(vertical.domain))}
              >
                <VerticalIcon domain={vertical.domain} />
                {vertical.label}
              </Button>
            );
          })}
        </div>
      </section>

      <section aria-label="Household care settings" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <h2 className="m-0 text-body font-bold text-foreground">Care Plan &amp; Settings</h2>

        <SegmentedControl
          aria-label="Care Plan Mode"
          size="sm"
          value={careMode}
          onValueChange={(next) => {
            if (next === "Independent" && canIndependent) {
              void run((shell) => shell.changeCarePlan(next));
            } else if (next === "Collaborative" && canCollaborative) {
              void run((shell) => shell.changeCarePlan(next));
            } else if (next === "ManagedMemorySupport" && canManaged) {
              void run((shell) => shell.changeCarePlan(next));
            }
          }}
          options={CARE_PLAN_OPTIONS}
        />

        <div className="flex flex-col gap-2">
          <Label htmlFor="senior-display-name">Display name ({seniorLabel})</Label>
          <div className="flex items-center gap-2">
            <Input
              id="senior-display-name"
              value={nameDraft}
              placeholder="Care recipient name"
              onChange={(event) =>
                setNameEdit({ synced: seniorName, draft: event.currentTarget.value })
              }
              className="h-12 flex-1 text-detail"
            />
            <Button
              variant="prominent"
              size="md"
              disabled={!canRename}
              className="min-h-12 rounded-full px-5"
              onClick={() => void run((shell) => shell.renameSenior(nameDraft))}
            >
              Save Name
            </Button>
          </div>
        </div>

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
    </div>
  );
}
