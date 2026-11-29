// spec/companion/servicesHub.md, "Story: Track active concierge requests and inspect itemized quotes"; spec/companion/servicesHub.md, "Story: Enforce caregiver co-sign above spend thresholds and protect home-service addresses"; spec/companion/todayDigest.md, "The senior's display name is dynamic and never blank"; spec/companion/todayDigest.md, "Tightening CarePlanMode or pausing sharing purges out-of-scope timeline entries"
import {
  Alert,
  ApprovalCard,
  Button,
  Input,
  Label,
  Panel,
  SegmentedControl,
  SignalBadge,
} from "@repo/ui";
import { Car, CheckCircle2, Receipt, Shield, ShoppingBasket, Wrench } from "lucide-react";
import { useState } from "react";
import {
  resolvedSeniorLabel,
  type CompanionSnapshot,
  type ServiceDomain,
} from "../companion.vibe";
import { formatCents } from "../companionTypes.ts";
import {
  useCompanionAction,
  useCompanionSelector,
  useServicesHub,
  useTodayDigest,
} from "../useCompanion.ts";

const selectQuoteMeta = (snapshot: CompanionSnapshot) => snapshot.quoteMeta;

const SERVICE_VERTICALS: readonly {
  readonly domain: ServiceDomain;
  readonly label: string;
}[] = [
  { domain: "BillPayment", label: "Bill Pay" },
  { domain: "GroceryOrder", label: "Groceries" },
  { domain: "RideTrip", label: "Rides" },
  { domain: "HomeHandyman", label: "Home Services" },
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

export function ServicesTab() {
  const { state: services, can: canServices } = useServicesHub();
  const { state: today, can: canToday } = useTodayDigest();
  const quoteMeta = useCompanionSelector(selectQuoteMeta);
  const runAction = useCompanionAction();

  const seniorLabel = resolvedSeniorLabel(today.seniorName);
  const [nameDraft, setNameDraft] = useState(today.seniorName);

  const inApprovalPhase = services.phase === "QuoteReady" || services.phase === "AwaitingCoSign";
  const canInspect = canServices({ type: "inspectQuote" }, "PrimaryCaregiver");
  const canApprove =
    canServices({ type: "coSignApprove" }, "PrimaryCaregiver") ||
    canServices({ type: "approveWithinThreshold" }, "PrimaryCaregiver");
  const canDecline = canServices({ type: "rejectQuote" }, "PrimaryCaregiver");
  const canDispatch = canServices({ type: "dispatchService", etaMinutes: 15 }, "ConciergeEngine");
  const canComplete = canServices({ type: "completeService" }, "ConciergeEngine");
  const canRename = canToday(
    { type: "renameSeniorProfile", nextName: nameDraft.trim() },
    "PrimaryCaregiver",
  );

  return (
    <div data-companion-tab="services" className="flex flex-col gap-4">
      <section aria-label="Concierge verticals" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">Concierge Hub</h2>
          <SignalBadge tone="lavender" size="sm">
            Spend cap {formatCents(services.spendThresholdCents)}
          </SignalBadge>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {SERVICE_VERTICALS.map((vertical) => {
            const allowed = canServices({ type: "requestService", domain: vertical.domain }, "PrimaryCaregiver");
            return (
              <Button
                key={vertical.domain}
                variant={services.domain === vertical.domain && !allowed ? "primary" : "outline"}
                size="md"
                disabled={!allowed}
                className="min-h-11 rounded-full"
                onClick={() => void runAction((shell) => shell.startConciergeRequest(vertical.domain))}
              >
                <VerticalIcon domain={vertical.domain} />
                {vertical.label}
              </Button>
            );
          })}
        </div>
      </section>

      {inApprovalPhase ? (
        <ApprovalCard
          category={quoteMeta.category}
          title={quoteMeta.title}
          vendor={quoteMeta.vendor}
          amount={formatCents(services.quotedCents)}
          anomalyLabel={quoteMeta.anomalyLabel}
          items={quoteMeta.items}
          privacyNote={quoteMeta.privacyNote}
          requireInspection={true}
          inspected={services.quoteInspected}
          approveLabel={services.phase === "AwaitingCoSign" ? "Co-Sign & Approve" : "Approve"}
          onInspect={canInspect ? () => void runAction((shell) => shell.inspectActiveQuote()) : undefined}
          onApprove={canApprove ? () => void runAction((shell) => shell.approveActiveQuote()) : undefined}
          onDecline={canDecline ? () => void runAction((shell) => shell.declineActiveQuote()) : undefined}
        />
      ) : (
        <section aria-label="Active concierge task" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-control font-bold text-foreground">{quoteMeta.title}</h3>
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
              {services.phase}
            </SignalBadge>
          </div>
          <Panel variant="tinted" className="flex flex-wrap items-center justify-between gap-2 rounded-tile px-4 py-3">
            <span className="text-detail font-medium text-foreground">
              {quoteMeta.vendor} · {formatCents(services.quotedCents)}
            </span>
            <SignalBadge tone={services.addressReleasedToVendor ? "warn" : "ok"} size="sm">
              {services.domain === "HomeHandyman"
                ? services.addressReleasedToVendor
                  ? "Address Released (Approved)"
                  : "Address Withheld"
                : services.caregiverCoSigned
                  ? "Caregiver Co-Signed"
                  : "Ready"}
            </SignalBadge>
          </Panel>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="prominent"
              size="md"
              disabled={!canDispatch}
              className="min-h-11 rounded-full"
              onClick={() => void runAction((shell) => shell.dispatchActiveQuote(15))}
            >
              Dispatch Concierge
            </Button>
            <Button
              variant="outline"
              size="md"
              disabled={!canComplete}
              className="min-h-11 rounded-full"
              onClick={() => void runAction((shell) => shell.completeActiveQuote())}
            >
              Complete Service
            </Button>
          </div>
        </section>
      )}

      <section aria-label="Household care settings" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">Care Plan &amp; Profile</h2>
          <SignalBadge tone="lavender" size="sm" icon={<Shield size={14} />}>
            {today.careMode}
          </SignalBadge>
        </div>

        <SegmentedControl
          aria-label="Care Plan Mode"
          size="sm"
          value={today.careMode}
          onValueChange={(next) => {
            if (
              (next === "Independent" || next === "Collaborative" || next === "ManagedMemorySupport") &&
              canToday({ type: "changeCarePlanMode", nextMode: next }, "PrimaryCaregiver")
            ) {
              void runAction((shell) => shell.changeCarePlan(next));
            }
          }}
          options={[
            { value: "Independent", label: "Independent" },
            { value: "Collaborative", label: "Collaborative" },
            { value: "ManagedMemorySupport", label: "Managed" },
          ]}
        />

        <div className="flex flex-col gap-2">
          <Label htmlFor="senior-display-name">Senior display name ({seniorLabel})</Label>
          <div className="flex items-center gap-2">
            <Input
              id="senior-display-name"
              value={nameDraft}
              placeholder="Care recipient name"
              onChange={(event) => setNameDraft(event.currentTarget.value)}
              className="h-12 flex-1 text-detail"
            />
            <Button
              variant="prominent"
              size="md"
              disabled={!canRename}
              className="min-h-12 rounded-full px-5"
              onClick={() => void runAction((shell) => shell.renameSenior(nameDraft))}
            >
              Save Name
            </Button>
          </div>
        </div>

        {today.careMode === "Independent" ? (
          <Alert variant="info">
            Independent mode hides detailed timeline history and keeps {seniorLabel} in full control.
          </Alert>
        ) : null}
      </section>
    </div>
  );
}
