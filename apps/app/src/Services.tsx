// spec/concierge/homeServices.md, "Story: Find and hire help"; spec/concierge/homeServices.md, "Story: Margaret sets up Services"; spec/concierge/homeServices.md, "Story: Visit day"; spec/concierge/homeServices.md, "Story: A problem at home pauses other visits and keeps the job that fixes it"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"
import { approvedAhead, hireNeedsCoSign, stillAsking, type Category, type Job, type JobPhase, type ProAsk, type ProSource, type Services as ServicesState } from "@repo/concierge";
import { homePaused, visitPaused } from "@repo/shared";
import { Alert, AppWindow, Button, Dialog, DialogActions, DialogContent, DialogTitle, Input, ListRow, PageHeading, PageText, Panel, SignalBadge } from "@repo/ui";
import { Check, MessageCircleHeart, ShieldAlert, Wrench } from "lucide-react";
import { useRef, useState } from "react";
import { HazardChooserDialog } from "./HazardSheet.tsx";
import { OfflineSurfaceBanner } from "./NoInternet.tsx";
import { ServicesSetUp } from "./ServicesSetUp.tsx";
import { type Covered, useCareSurface } from "./useApp.ts";

const trades: readonly { readonly category: Category; readonly label: string; readonly defaultSummary: string }[] = [
  { category: "Plumber", label: "Plumber", defaultSummary: "Leaky kitchen faucet" },
  { category: "Electrician", label: "Electrician", defaultSummary: "Hallway light switch" },
  { category: "Handyman", label: "Handyman", defaultSummary: "Loose front porch rail" },
  { category: "Cleaner", label: "Cleaner", defaultSummary: "Weekly house cleaning" },
  { category: "YardWork", label: "Yard work", defaultSummary: "Lawn mowing and trimming" },
  { category: "Errands", label: "Errands and help", defaultSummary: "Pick up supplies around town" },
];

function money(cents: number): string {
  return `$${(cents / 100).toFixed(0)}`;
}

function priceWords(ask: ProAsk): string {
  if (ask.priceKind === "PriceRange") return `${money(ask.priceCents)}–${money(ask.priceHiCents)} total`;
  if (ask.priceKind === "VisitFee") return `${money(ask.priceCents)} to come out, plus the repair`;
  return `${money(ask.priceCents)} total`;
}

function foundWords(source: ProSource): string {
  if (source === "TrustedPro") return "On your trusted list";
  if (source === "PlacesSearch") return "Found on Google";
  return "Found by Grace’s team";
}

function pickedName(services: ServicesState, job: Job): string {
  return services.asks.find((a) => a.jobId === job.id && a.proId === job.pickedPro)?.businessName ?? "The business";
}

function jobLine(services: ServicesState, job: Job): string | undefined {
  if (job.cancelling) return `${pickedName(services, job)} hasn’t heard that you cancelled yet. Call them to be sure.`;
  if (job.phase === "Booking") return `Nothing is booked until ${pickedName(services, job)} says yes.`;
  if (job.phase !== "Asking") return undefined;
  if (job.legwork === "DeskCalls") return "A person from Grace’s team is calling around.";
  return stillAsking(services, job.id) ? "Grace is asking around." : "Not connected yet. Grace can’t reach any businesses for you yet.";
}

function jobBadge(phase: JobPhase, cancelling: boolean, helperName: string): { readonly label: string; readonly tone: "ok" | "info" | "warn" | "neutral" } {
  if (cancelling) return { label: "Cancelling…", tone: "warn" };
  switch (phase) {
    case "PricesReady":
      return { label: "Prices in", tone: "info" };
    case "AwaitingCoSign":
      return { label: `Waiting for ${helperName}`, tone: "warn" };
    case "Booking":
      return { label: "Booking…", tone: "info" };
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
      return { label: "Asking", tone: "info" };
  }
}

function tradeForCategory(category: Category): "PlumberVisit" | "ElectricianVisit" | "OtherVisit" {
  if (category === "Plumber") return "PlumberVisit";
  if (category === "Electrician") return "ElectricianVisit";
  return "OtherVisit";
}

export function Services({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const { snapshot, run, online, helperName } = useCareSurface();
  const [selectedCategory, setSelectedCategory] = useState<Category>("Plumber");
  const [summary, setSummary] = useState("");
  const [hazardOpen, setHazardOpen] = useState(false);
  const [hireTarget, setHireTarget] = useState<{ readonly job: Job; readonly ask: ProAsk; readonly overCap: boolean } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Job | null>(null);
  const summaryRef = useRef<HTMLInputElement>(null);

  const selectedTrade = trades.find((t) => t.category === selectedCategory) ?? trades[0];
  const paused = homePaused(snapshot.circle);
  const activeJobs = snapshot.services.jobs.filter((j) => j.phase !== "Cancelled");

  const startFollowUp = (job: Job) => {
    setSelectedCategory(job.category);
    setSummary(`Follow-up: ${job.summary}`);
    summaryRef.current?.focus();
  };

  return (
    <AppWindow
      {...cover}
      title="Services"
      icon={<Wrench size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Services"
      onClose={onClose}
    >
      <div className="flex flex-col gap-6 pb-6">
        <OfflineSurfaceBanner line="Checking prices or booking a visit needs the internet." />

        {paused ? (
          <Alert variant="caution" icon={<ShieldAlert size={24} aria-hidden />}>
            Other visits are paused while your home problem is open. Help that fixes the problem is still available.
          </Alert>
        ) : null}

        {snapshot.lastNotice ? <Alert variant="caution">{snapshot.lastNotice}</Alert> : null}

        <section aria-label="Find help" className="flex flex-col gap-3">
          <PageHeading level="title">What do you need help with?</PageHeading>
          <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Kind of help">
            {trades.map((trade) => {
              const tradeBlocked = paused && visitPaused(snapshot.circle.openProblems, tradeForCategory(trade.category));
              const selected = selectedCategory === trade.category;
              return (
                <Button
                  key={trade.category}
                  role="radio"
                  aria-checked={selected}
                  variant="tinted"
                  size="pill"
                  className={selected ? "ring-2 ring-primary" : undefined}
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
              ref={summaryRef}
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
                data-story='spec/concierge/homeServices.md, "Story: Find and hire help"'
                data-quint="askForHelp"
                onClick={() => {
                  const jobId = `job-${selectedTrade.category.toLowerCase()}-${snapshot.services.jobs.length + 1}`;
                  void run((care) =>
                    care.askForHomeService({
                      jobId,
                      category: selectedTrade.category,
                      summary: summary.trim() || selectedTrade.defaultSummary,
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
                const badge = jobBadge(job.phase, job.cancelling, helperName);
                const line = jobLine(snapshot.services, job);
                const priced = snapshot.services.asks.filter((a) => a.jobId === job.id && a.status === "Priced");
                return (
                  <Panel key={job.id} variant="white" className="flex flex-col gap-3 p-5 shadow-tile">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-body-lg font-bold text-foreground">{job.summary}</div>
                        <div className="text-body text-muted-foreground">
                          {trades.find((t) => t.category === job.category)?.label ?? job.category}
                        </div>
                      </div>
                      <SignalBadge tone={badge.tone} size="sm">{badge.label}</SignalBadge>
                    </div>
                    {line ? <PageText tone="secondary">{line}</PageText> : null}
                    {job.phase === "PricesReady"
                      ? priced.map((ask) => {
                          const askFirst = hireNeedsCoSign(snapshot.services, ask) && !approvedAhead(job, ask);
                          return (
                            <div key={ask.proId} className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <div className="text-body font-bold text-foreground">{ask.businessName}</div>
                                <div className="text-body text-muted-foreground">
                                  {priceWords(ask)} · {foundWords(ask.source)}
                                </div>
                              </div>
                              {snapshot.services.setUp ? (
                                <Button
                                  variant="tinted"
                                  size="pill"
                                  disabled={!online}
                                  onClick={() => setHireTarget({ job, ask, overCap: askFirst })}
                                >
                                  <Check size={20} aria-hidden />
                                  {askFirst ? `Ask ${helperName} to OK it` : "Hire"}
                                </Button>
                              ) : (
                                <PageText tone="secondary">Save your address below to hire.</PageText>
                              )}
                            </div>
                          );
                        })
                      : null}
                    <div className="flex flex-wrap gap-3">
                      {job.phase === "Booked" && !job.cancelling ? (
                        <>
                          <Button
                            variant="tinted"
                            size="pill"
                            data-story='spec/concierge/homeServices.md, "Story: Visit day"'
                            data-quint="markArrived"
                            onClick={() => void run((care) => care.markHomeServiceArrived(job.id))}
                          >
                            They’re here
                          </Button>
                          <Button
                            variant="tinted-warn"
                            size="pill"
                            data-story='spec/concierge/homeServices.md, "Story: Visit day"'
                            data-quint="reportNoShow"
                            onClick={() => void run((care) => care.reportHomeServiceNoShow(job.id))}
                          >
                            They didn’t come
                          </Button>
                        </>
                      ) : null}
                      {job.phase === "Arrived" ? (
                        <>
                          <Button
                            variant="tinted"
                            size="pill"
                            data-story='spec/concierge/homeServices.md, "Story: Visit day"'
                            data-quint="completeService"
                            onClick={() => void run((care) => care.completeHomeService(job.id))}
                          >
                            It’s fixed
                          </Button>
                          <Button variant="tinted" size="pill" onClick={() => startFollowUp(job)}>
                            Not fixed yet
                          </Button>
                        </>
                      ) : null}
                      {job.phase === "NoShow" || job.phase === "NoneFound" ? (
                        <Button variant="tinted" size="pill" onClick={() => startFollowUp(job)}>
                          Check other prices
                        </Button>
                      ) : null}
                      {job.phase !== "Done" && !job.cancelling ? (
                        <Button variant="tinted-warn" size="pill" onClick={() => setCancelTarget(job)}>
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

        <ServicesSetUp services={snapshot.services} />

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
            title={`Ask ${helperName} for help`}
            subtitle={`Sends ${helperName} an alert right away`}
            chevron
            onClick={() => void run((care) => care.askSusanForHelp(online))}
          />
        </section>

        <HazardChooserDialog open={hazardOpen} onOpenChange={setHazardOpen} />
        <ServiceDialogs
          helperName={helperName}
          hireTarget={hireTarget}
          cancelTarget={cancelTarget}
          onCloseHire={() => setHireTarget(null)}
          onConfirmHire={(jobId, proId, overCap) => {
            void run((care) => care.hireHomeService(jobId, proId, overCap));
            setHireTarget(null);
          }}
          onCloseCancel={() => setCancelTarget(null)}
          onConfirmCancel={(jobId) => {
            void run((care) => care.cancelHomeService(jobId));
            setCancelTarget(null);
          }}
        />
      </div>
    </AppWindow>
  );
}

function ServiceDialogs({
  helperName,
  hireTarget,
  cancelTarget,
  onCloseHire,
  onConfirmHire,
  onCloseCancel,
  onConfirmCancel,
}: {
  helperName: string;
  hireTarget: { job: Job; ask: ProAsk; overCap: boolean } | null;
  cancelTarget: Job | null;
  onCloseHire: () => void;
  onConfirmHire: (jobId: string, proId: string, overCap: boolean) => void;
  onCloseCancel: () => void;
  onConfirmCancel: (jobId: string) => void;
}) {
  return (
    <>
      <Dialog open={hireTarget !== null} onOpenChange={(open) => { if (!open) onCloseHire(); }}>
        <DialogContent className="gap-4">
          <DialogTitle>
            {hireTarget?.overCap
              ? `Ask ${helperName} to OK hiring help?`
              : `Hire ${hireTarget?.ask.businessName ?? "help"}?`}
          </DialogTitle>
          <PageText tone="secondary">
            {hireTarget
              ? hireTarget.overCap
                ? `${hireTarget.ask.businessName} said ${priceWords(hireTarget.ask)}. ${helperName} will look before anyone is booked.`
                : `${hireTarget.ask.businessName} said ${priceWords(hireTarget.ask)}. They’ll get your address and phone number when they agree to the visit. You pay them after the work.`
              : ""}
          </PageText>
          <DialogActions>
            <Button
              variant="prominent"
              size="pill"
              data-story='spec/concierge/homeServices.md, "Story: Find and hire help"'
              data-quint="releaseAddressAndDispatch"
              data-tablet-only="true"
              onClick={() => {
                if (hireTarget) onConfirmHire(hireTarget.job.id, hireTarget.ask.proId, hireTarget.overCap);
              }}
            >
              {hireTarget?.overCap ? `Ask ${helperName} to OK it` : "Confirm hire"}
            </Button>
            <Button variant="tinted" size="pill" onClick={onCloseHire}>
              Cancel
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelTarget !== null} onOpenChange={(open) => { if (!open) onCloseCancel(); }}>
        <DialogContent className="gap-4">
          <DialogTitle>Cancel {cancelTarget?.summary}?</DialogTitle>
          <PageText tone="secondary">
            {cancelTarget?.phase === "Booking" || cancelTarget?.phase === "Booked"
              ? "The visit stays on until the business hears. Call them to be sure they know."
              : "This will cancel your service request. You can ask again any time."}
          </PageText>
          <DialogActions>
            <Button
              variant="tinted-warn"
              size="pill"
              onClick={() => {
                if (cancelTarget) onConfirmCancel(cancelTarget.id);
              }}
            >
              Cancel request
            </Button>
            <Button variant="tinted" size="pill" onClick={onCloseCancel}>
              Keep request
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </>
  );
}
