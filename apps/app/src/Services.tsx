// spec/concierge/homeServices.md, "Story: Find and hire help"; spec/concierge/homeServices.md, "Story: Visit day"; spec/concierge/homeServices.md, "Story: A problem at home pauses other visits and keeps the job that fixes it"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"
import type { Category, JobPhase } from "@repo/concierge";
import { homePaused, visitPaused } from "@repo/shared";
import { Alert, AppWindow, Button, Input, ListRow, PageHeading, Panel, SignalBadge } from "@repo/ui";
import { Check, MessageCircleHeart, ShieldAlert, WifiOff, Wrench } from "lucide-react";
import { useState } from "react";
import { HazardChooserDialog } from "./HazardSheet.tsx";
import { type Covered, selectOnline, useCarePlatform, useCarePlatformActions, useWorkspaceSelector } from "./useApp.ts";

const trades: readonly { readonly category: Category; readonly label: string; readonly defaultSummary: string; readonly quoteCents: number }[] = [
  { category: "Plumber", label: "Plumber", defaultSummary: "Leaky kitchen faucet", quoteCents: 14500 },
  { category: "Electrician", label: "Electrician", defaultSummary: "Hallway light switch", quoteCents: 16500 },
  { category: "Handyman", label: "Handyman", defaultSummary: "Loose front porch rail", quoteCents: 12000 },
  { category: "Cleaner", label: "Cleaner", defaultSummary: "Weekly house cleaning", quoteCents: 13500 },
  { category: "YardWork", label: "Yard work", defaultSummary: "Lawn mowing and trimming", quoteCents: 9500 },
  { category: "Errands", label: "Errands and help", defaultSummary: "Pick up supplies around town", quoteCents: 7500 },
];

function money(cents: number): string {
  return `$${(cents / 100).toFixed(0)}`;
}

function jobBadge(phase: JobPhase): { readonly label: string; readonly tone: "ok" | "info" | "warn" | "neutral" } {
  switch (phase) {
    case "PricesReady":
      return { label: "Quote ready", tone: "info" };
    case "AwaitingCoSign":
      return { label: "Waiting for Susan", tone: "warn" };
    case "Booking":
    case "Booked":
      return { label: "Booked", tone: "ok" };
    case "Arrived":
      return { label: "Here now", tone: "ok" };
    case "Done":
      return { label: "Completed", tone: "ok" };
    case "NoneFound":
    case "NoShow":
      return { label: "Needs follow-up", tone: "warn" };
    case "Cancelled":
      return { label: "Cancelled", tone: "neutral" };
    case "Asking":
      return { label: "Getting prices", tone: "info" };
  }
}

function tradeForCategory(category: Category): "PlumberVisit" | "ElectricianVisit" | "OtherVisit" {
  if (category === "Plumber") return "PlumberVisit";
  if (category === "Electrician") return "ElectricianVisit";
  return "OtherVisit";
}

export function Services({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const online = useWorkspaceSelector(selectOnline) ?? false;
  const [selectedCategory, setSelectedCategory] = useState<Category>("Plumber");
  const [summary, setSummary] = useState("");
  const [hazardOpen, setHazardOpen] = useState(false);

  const selectedTrade = trades.find((t) => t.category === selectedCategory) ?? trades[0];
  const paused = homePaused(snapshot.circle);
  const activeJobs = snapshot.services.jobs.filter((j) => j.phase !== "Cancelled");

  return (
    <AppWindow
      {...cover}
      title="Services"
      icon={<Wrench size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Services"
      onClose={onClose}
    >
      <div className="flex flex-col gap-6 pb-6">
        {!online ? (
          <Alert variant="caution" icon={<WifiOff size={24} aria-hidden />}>
            Last updated a few minutes ago. Checking prices or booking needs the internet.
          </Alert>
        ) : null}

        {paused ? (
          <Alert variant="caution" icon={<ShieldAlert size={24} aria-hidden />}>
            Other visits are paused while your home problem is open. Help that fixes the problem is still available.
          </Alert>
        ) : null}

        {snapshot.lastNotice ? <Alert variant="caution">{snapshot.lastNotice}</Alert> : null}

        <section aria-label="Find help" className="flex flex-col gap-3">
          <PageHeading level="title">What do you need help with?</PageHeading>
          <div className="flex flex-wrap gap-2.5">
            {trades.map((trade) => {
              const tradeBlocked = paused && visitPaused(snapshot.circle.openProblems, tradeForCategory(trade.category));
              return (
                <Button
                  key={trade.category}
                  variant={selectedCategory === trade.category ? "prominent" : "tinted"}
                  size="compact"
                  disabled={tradeBlocked}
                  onClick={() => setSelectedCategory(trade.category)}
                >
                  {trade.label}
                </Button>
              );
            })}
          </div>

          <Panel className="flex flex-col gap-3">
            <label htmlFor="service-summary" className="text-body-lg font-bold text-foreground">
              Tell Grace what needs doing
            </label>
            <Input
              id="service-summary"
              placeholder={selectedTrade.defaultSummary}
              value={summary}
              onChange={(event) => setSummary(event.currentTarget.value)}
            />
            <div>
              <Button
                variant="prominent"
                size="pill"
                disabled={!online || (paused && visitPaused(snapshot.circle.openProblems, tradeForCategory(selectedTrade.category)))}
                onClick={() => {
                  const jobId = `job-${selectedTrade.category.toLowerCase()}-${snapshot.services.jobs.length + 1}`;
                  void run((care) =>
                    care.askForHomeService({
                      jobId,
                      category: selectedTrade.category,
                      summary: summary.trim() || selectedTrade.defaultSummary,
                      proId: `${selectedTrade.category.toLowerCase()}-1`,
                      priceKind: "PriceRange",
                      priceCents: selectedTrade.quoteCents,
                      slot: 1,
                    }),
                  );
                  setSummary("");
                }}
              >
                Check prices
              </Button>
            </div>
          </Panel>
        </section>

        {activeJobs.length > 0 ? (
          <section aria-label="Active requests" className="flex flex-col gap-3">
            <PageHeading level="title">Your requests</PageHeading>
            <div className="flex flex-col gap-3">
              {activeJobs.map((job) => {
                const badge = jobBadge(job.phase);
                const ask = snapshot.services.asks.find((a) => a.jobId === job.id);
                const askCeiling = ask ? (ask.priceKind === "PriceRange" ? ask.priceHiCents : ask.priceCents) : 0;
                const overCap = askCeiling > snapshot.services.serviceCapCents || snapshot.services.askEveryTime || (ask !== undefined && !snapshot.services.trustedPros.includes(ask.proId));
                return (
                  <Panel key={job.id} variant="white" className="flex flex-col gap-3 p-5 shadow-tile">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-body-lg font-bold text-foreground">{job.summary}</div>
                        <div className="text-body text-muted-foreground">
                          {trades.find((t) => t.category === job.category)?.label ?? job.category}
                          {ask && ask.priceCents > 0 ? ` · Around ${money(ask.priceCents)}–${money(ask.priceHiCents)}` : ""}
                        </div>
                      </div>
                      <SignalBadge tone={badge.tone} size="sm">{badge.label}</SignalBadge>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {job.phase === "PricesReady" && ask ? (
                        <Button
                          variant="prominent"
                          size="compact"
                          disabled={!online}
                          onClick={() => void run((care) => care.hireHomeService(job.id, ask.proId, overCap))}
                        >
                          <Check size={20} aria-hidden />
                          {overCap ? "Ask Susan to OK it" : "Hire"}
                        </Button>
                      ) : null}
                      {job.phase === "Booked" || job.phase === "Arrived" ? (
                        <Button variant="prominent" size="compact" onClick={() => void run((care) => care.completeHomeService(job.id))}>
                          Mark complete
                        </Button>
                      ) : null}
                      {job.phase !== "Done" ? (
                        <Button variant="tinted-warn" size="compact" onClick={() => void run((care) => care.cancelHomeService(job.id))}>
                          Cancel
                        </Button>
                      ) : null}
                    </div>
                  </Panel>
                );
              })}
            </div>
          </section>
        ) : null}

        <section aria-label="Home safety" className="mt-4 flex flex-col gap-3 border-t border-border pt-5">
          <PageHeading level="section">Something urgent at home?</PageHeading>
          <ListRow
            leading={<ShieldAlert size={24} strokeWidth={2.2} className="text-alert" aria-hidden />}
            title="Report a problem at home"
            subtitle="Gas smell, water that won’t stop, or smoke and sparks"
            chevron
            onClick={() => setHazardOpen(true)}
          />
          <ListRow
            leading={<MessageCircleHeart size={24} strokeWidth={2.2} className="text-primary" aria-hidden />}
            title="Ask Susan for help"
            subtitle="Sends Susan an alert right away"
            chevron
            onClick={() => void run((care) => care.askSusanForHelp(online))}
          />
        </section>

        <HazardChooserDialog open={hazardOpen} onOpenChange={setHazardOpen} />
      </div>
    </AppWindow>
  );
}
