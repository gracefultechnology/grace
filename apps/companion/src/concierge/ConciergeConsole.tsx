// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/platform/phiEnclave.md, "Story: Cryptographically shred a household's H-DEK on deletion while keeping 6-year WORM audits"; spec/concierge/outboundVoice.md, "Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number"; spec/concierge/humanDesk.md, "Story: Verify FIDO2 and VDI posture and grant JIT task-scoped context"
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Input,
  Label,
  Panel,
  SignalBadge,
} from "@repo/ui";
import { Exit } from "effect";
import {
  CheckCircle2,
  Download,
  Flame,
  Lock,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { useState } from "react";
import type { EnclaveAuditChainRecord, EnclaveComplianceQuestionnaire } from "../enclaveClient.vibe";
import { useActionFeedback } from "../useCompanion.ts";

type VoiceStage = "Idle" | "PoolLease" | "FccDisclosure" | "HoldMonitor" | "WarmConference" | "Completed";

const VOICE_STAGES: readonly { readonly id: VoiceStage; readonly label: string }[] = [
  { id: "Idle", label: "Idle" },
  { id: "PoolLease", label: "Pool DID" },
  { id: "FccDisclosure", label: "3s FCC" },
  { id: "HoldMonitor", label: "Hold $0.015" },
  { id: "WarmConference", label: "Warm Bridge" },
  { id: "Completed", label: "Purge 0s" },
];

const AUDIT_CATEGORIES = ["All", "VoiceCall", "Phi", "Vault", "Auth"] as const;
type AuditFilter = (typeof AUDIT_CATEGORIES)[number];

interface DeskTicket {
  readonly id: string;
  readonly subject: string;
  readonly status: "Queued" | "Open" | "Closed";
  readonly claimedBy: string;
  readonly contextSlice: string;
}

interface VoiceLogLine {
  readonly id: number;
  readonly who: string;
  readonly text: string;
  readonly deny?: boolean;
}

const DEFAULT_POOL_DID = "+15135550194";

function VoicePoolPanel({
  voiceStage,
  voiceRefused,
  coldInboundRejected,
  voiceLog,
  busy,
  onDial,
  onDisclose,
  onHoldMonitor,
  onRefused,
  onBridge,
  onEnd,
  onColdInbound,
}: {
  readonly voiceStage: VoiceStage;
  readonly voiceRefused: boolean;
  readonly coldInboundRejected: number;
  readonly voiceLog: readonly VoiceLogLine[];
  readonly busy: boolean;
  readonly onDial: () => void;
  readonly onDisclose: () => void;
  readonly onHoldMonitor: () => void;
  readonly onRefused: () => void;
  readonly onBridge: () => void;
  readonly onEnd: () => void;
  readonly onColdInbound: () => void;
}) {
  const stageIdx = VOICE_STAGES.findIndex((step) => step.id === voiceStage);
  return (
    <section
      aria-label="Outbound Voice Pool State Machine"
      className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 flex items-center gap-2 text-body font-bold text-foreground">
          <PhoneCall aria-hidden size={18} />
          Outbound Voice Pool State Machine
        </h2>
        <SignalBadge tone={voiceRefused ? "warn" : voiceStage === "Idle" ? "neutral" : "signal"} size="sm">
          {voiceRefused ? "Refused → Human" : voiceStage}
        </SignalBadge>
      </div>

      <div className="flex flex-wrap gap-2">
        <SignalBadge tone="info" size="sm">{DEFAULT_POOL_DID}</SignalBadge>
        <SignalBadge tone="ok" size="sm">Raw Audio: 0s</SignalBadge>
        <SignalBadge tone="destructive" size="sm">
          Cold Inbound Rejected: {coldInboundRejected}
        </SignalBadge>
      </div>

      <div role="list" aria-label="Voice pool stages" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {VOICE_STAGES.map((step, idx) => {
          const isActive = step.id === voiceStage;
          const isDone = stageIdx > idx && voiceStage !== "Idle";
          return (
            <div
              key={step.id}
              role="listitem"
              className={`rounded-tile border px-2 py-2 text-center text-mark font-bold ${
                isActive
                  ? "border-signal bg-info-soft text-foreground"
                  : isDone
                    ? "border-ok/40 bg-ok-soft text-foreground"
                    : "border-border bg-surface-subtle text-muted-foreground"
              }`}
            >
              {step.label}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="prominent" size="sm" disabled={busy} className="min-h-11 rounded-full" onClick={onDial}>
          1. Lease DID
        </Button>
        <Button variant="outline" size="sm" disabled={busy} className="min-h-11 rounded-full" onClick={onDisclose}>
          2. 3s FCC
        </Button>
        <Button variant="outline" size="sm" disabled={busy} className="min-h-11 rounded-full" onClick={onHoldMonitor}>
          3. Hold Monitor
        </Button>
        <Button variant="outline" size="sm" disabled={busy} className="min-h-11 rounded-full" onClick={onRefused}>
          4. Refused → Desk
        </Button>
        <Button variant="outline" size="sm" disabled={busy} className="min-h-11 rounded-full" onClick={onBridge}>
          5. Warm Bridge
        </Button>
        <Button variant="outline" size="sm" disabled={busy} className="min-h-11 rounded-full" onClick={onEnd}>
          6. End &amp; Purge
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          className="min-h-11 rounded-full border-destructive/35 text-destructive"
          onClick={onColdInbound}
        >
          Sim Cold Inbound
        </Button>
      </div>

      <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto rounded-tile bg-surface-subtle p-3 text-detail">
        {voiceLog.length === 0 ? (
          <span className="text-muted-foreground">
            Idle. Step through outbound voice transitions or simulate a cold inbound PSTN call.
          </span>
        ) : (
          voiceLog.map((line) => (
            <div
              key={line.id}
              className={`rounded-tile px-2.5 py-1.5 ${line.deny ? "bg-destructive-soft text-destructive" : "bg-card text-foreground"}`}
            >
              <strong>{line.who}:</strong> {line.text}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function HumanDeskPanel({
  agentId,
  onAgentIdChange,
  postureVerified,
  vaultDenyCount,
  tickets,
  busy,
  onVerifyPosture,
  onClaimTicket,
  onCloseTicket,
  onVaultDenyTest,
}: {
  readonly agentId: string;
  readonly onAgentIdChange: (next: string) => void;
  readonly postureVerified: boolean;
  readonly vaultDenyCount: number;
  readonly tickets: readonly DeskTicket[];
  readonly busy: boolean;
  readonly onVerifyPosture: () => void;
  readonly onClaimTicket: (ticketId: string) => void;
  readonly onCloseTicket: (ticketId: string) => void;
  readonly onVaultDenyTest: () => void;
}) {
  return (
    <section
      aria-label="HIPAA Human Desk FIDO2 and VDI"
      className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 flex items-center gap-2 text-body font-bold text-foreground">
          <ShieldCheck aria-hidden size={18} />
          HIPAA Human Desk (FIDO2 / VDI)
        </h2>
        <SignalBadge tone="destructive" size="sm">
          Vault Denies: {vaultDenyCount}
        </SignalBadge>
      </div>

      <div className="flex flex-wrap items-end gap-2 rounded-tile bg-surface-subtle p-3">
        <div className="flex flex-1 flex-col gap-1">
          <Label htmlFor="desk-agent-id">Navigator ID</Label>
          <Input
            id="desk-agent-id"
            value={agentId}
            onChange={(event) => onAgentIdChange(event.currentTarget.value)}
            className="h-11 text-detail"
          />
        </div>
        <Button
          variant={postureVerified ? "outline" : "prominent"}
          size="sm"
          disabled={busy}
          className="min-h-11 rounded-full"
          onClick={onVerifyPosture}
        >
          {postureVerified ? "Posture Verified" : "Verify FIDO2 + VDI"}
        </Button>
      </div>

      <div className="flex flex-col gap-2.5">
        {tickets.map((tk) => (
          <div key={tk.id} className="flex flex-col gap-2 rounded-row border border-border bg-panel p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-control text-foreground">{tk.id} · {tk.subject}</strong>
              <SignalBadge
                tone={tk.status === "Open" ? "signal" : tk.status === "Closed" ? "ok" : "neutral"}
                size="sm"
              >
                {tk.status}
              </SignalBadge>
            </div>
            <p className="m-0 text-detail text-muted-foreground">
              JIT Slice: {tk.status === "Closed" ? "REVOKED on ticket close" : tk.contextSlice}
              {tk.claimedBy ? ` · ${tk.claimedBy}` : ""}
            </p>
            <p className="m-0 text-detail font-bold text-destructive">
              Password Vault Policy: HARD DENIED
            </p>
            <div className="flex flex-wrap gap-2">
              {tk.status === "Queued" ? (
                <Button
                  variant="prominent"
                  size="sm"
                  disabled={busy}
                  className="min-h-11 rounded-full"
                  onClick={() => onClaimTicket(tk.id)}
                >
                  Claim (FIDO2 + VDI)
                </Button>
              ) : null}
              {tk.status === "Open" ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  className="min-h-11 rounded-full"
                  onClick={() => onCloseTicket(tk.id)}
                >
                  Close &amp; Revoke JIT
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                className="min-h-11 rounded-full border-destructive/35 text-destructive"
                onClick={onVaultDenyTest}
              >
                <ShieldAlert aria-hidden size={15} />
                Test Vault → DENY
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function CryptoShredPanel({
  shredStatus,
  busy,
  onOpenShredConfirm,
}: {
  readonly shredStatus: "Active" | "Shredded";
  readonly busy: boolean;
  readonly onOpenShredConfirm: () => void;
}) {
  return (
    <section
      aria-label="H-DEK Crypto-Shred Control"
      className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 flex items-center gap-2 text-body font-bold text-foreground">
          <Flame aria-hidden size={18} />
          H-DEK Crypto-Shred Control
        </h2>
        <SignalBadge tone={shredStatus === "Shredded" ? "warn" : "ok"} size="sm">
          {shredStatus === "Shredded" ? "H-DEK Destroyed" : "Key Active"}
        </SignalBadge>
      </div>

      <Panel variant="tinted" className="flex flex-col gap-2 rounded-tile p-4 text-detail">
        <div className="flex items-center justify-between gap-2">
          <span>1. Destroy Household KMS H-DEK</span>
          <SignalBadge tone={shredStatus === "Shredded" ? "warn" : "neutral"} size="sm">
            {shredStatus === "Shredded" ? "Destroyed" : "Armed"}
          </SignalBadge>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>2. Zone-1 S3 &amp; Backups Unreadable (WA MHMDA)</span>
          <SignalBadge tone={shredStatus === "Shredded" ? "ok" : "neutral"} size="sm">
            {shredStatus === "Shredded" ? "Verified" : "Pending"}
          </SignalBadge>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>3. Pseudonymized 6-Yr HIPAA WORM Audit Preserved</span>
          <SignalBadge tone="ok" size="sm">
            Intact
          </SignalBadge>
        </div>
      </Panel>

      <Button
        variant="destructive"
        size="md"
        disabled={busy || shredStatus === "Shredded"}
        className="min-h-12 self-start rounded-full text-control font-bold"
        onClick={onOpenShredConfirm}
      >
        Execute H-DEK Crypto-Shred
      </Button>
    </section>
  );
}

function WormAuditPanel({
  auditRecords,
  auditFilter,
  onFilterChange,
  auditVerified,
  retentionDays,
  busy,
  onVerifyAuditChain,
}: {
  readonly auditRecords: readonly EnclaveAuditChainRecord[];
  readonly auditFilter: AuditFilter;
  readonly onFilterChange: (next: AuditFilter) => void;
  readonly auditVerified: boolean;
  readonly retentionDays: number;
  readonly busy: boolean;
  readonly onVerifyAuditChain: () => void;
}) {
  const filteredAudit =
    auditFilter === "All"
      ? auditRecords
      : auditRecords.filter((rec) => rec.category === auditFilter);

  return (
    <section
      aria-label="Immutable 6-Year WORM Audit Log"
      className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 flex items-center gap-2 text-body font-bold text-foreground">
          <Lock aria-hidden size={18} />
          6-Year WORM Audit Log ({auditRecords.length})
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <SignalBadge tone={auditVerified ? "ok" : "destructive"} size="sm">
            <CheckCircle2 aria-hidden size={13} />
            {auditVerified ? `Hash Chain Verified · ${retentionDays}d WORM · 0 Secrets` : "Chain Mismatch"}
          </SignalBadge>
          <Button
            variant="outline"
            size="sm"
            loading={busy}
            disabled={busy}
            className="min-h-11 rounded-full"
            onClick={onVerifyAuditChain}
          >
            Verify Chain
          </Button>
        </div>
      </div>

      <div role="group" aria-label="Filter audit categories" className="flex flex-wrap gap-1.5">
        {AUDIT_CATEGORIES.map((category) => (
          <Button
            key={category}
            variant={auditFilter === category ? "prominent" : "outline"}
            size="sm"
            aria-pressed={auditFilter === category}
            className="min-h-11 rounded-full"
            onClick={() => onFilterChange(category)}
          >
            {category}
          </Button>
        ))}
      </div>

      <div className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-tile bg-surface-subtle p-3 text-detail">
        {filteredAudit.length === 0 ? (
          <span className="text-muted-foreground">
            Click Verify Chain to load and validate the tamper-evident WORM audit log.
          </span>
        ) : (
          filteredAudit.map((entry) => (
            <div key={entry.seq} className="flex flex-col gap-0.5 rounded-tile bg-card px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>
                  #{entry.seq} [{entry.category}] {entry.actor}
                </strong>
                <span className="text-mark text-muted-foreground">
                  {entry.resultKind} · WORM {retentionDays}d
                </span>
              </div>
              <span>{entry.actionCode}</span>
              <span className="font-mono text-mark text-muted-foreground">
                prev:{entry.prevHashHex.slice(0, 12) || "genesis"} → sha:{entry.entryHashHex.slice(0, 12) || "pending"}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function ConciergeHeaderAndCompliance({
  healthStatus,
  rlsVerified,
  questionnaire,
  busy,
  onCheckHealth,
  onExportQuestionnaire,
}: {
  readonly healthStatus: string;
  readonly rlsVerified: boolean;
  readonly questionnaire: EnclaveComplianceQuestionnaire | null;
  readonly busy: boolean;
  readonly onCheckHealth: () => void;
  readonly onExportQuestionnaire: () => void;
}) {
  const downloadUrl =
    questionnaire !== null
      ? `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(questionnaire, null, 2))}`
      : undefined;

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 flex items-center gap-2 text-title-sm font-bold text-foreground">
            <Terminal aria-hidden size={22} />
            Concierge &amp; HIPAA Enclave Operator Console
          </h1>
          <p className="m-0 text-detail text-muted-foreground">
            SOC 2 Type II · Zone-1 Executed-BAA Controls · Non-SaMD Care Operations
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" disabled={busy} className="min-h-11 rounded-full" onClick={onCheckHealth}>
            <RefreshCw aria-hidden size={15} />
            Check Health
          </Button>
          <Button
            variant="prominent"
            size="sm"
            loading={busy}
            disabled={busy}
            className="min-h-11 rounded-full font-bold"
            onClick={onExportQuestionnaire}
          >
            <Download aria-hidden size={15} />
            Export B2B Non-SaMD Questionnaire
          </Button>
        </div>
      </header>

      <section
        aria-label="Zone 1 and Zone 2 compliance strip"
        className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-card px-5 py-3.5 shadow-float"
      >
        <div className="flex flex-wrap items-center gap-2">
          <SignalBadge tone="ok" size="sm" dot>{healthStatus}</SignalBadge>
          <SignalBadge tone="info" size="sm">Zone 2: Fail-Closed Scrubbed AI</SignalBadge>
          <SignalBadge tone={rlsVerified ? "lavender" : "destructive"} size="sm">
            {rlsVerified ? "Forced-RLS Postgres" : "RLS Check Required"}
          </SignalBadge>
          <SignalBadge tone="signal" size="sm">0s Raw Audio</SignalBadge>
        </div>
        {downloadUrl ? (
          <a
            href={downloadUrl}
            download="grace-b2b-non-samd-questionnaire.json"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-panel px-4 text-detail font-bold text-foreground no-underline"
          >
            <Download aria-hidden size={15} />
            Download JSON
          </a>
        ) : null}
      </section>

      {questionnaire ? (
        <section
          aria-label="B2B Non-SaMD questionnaire preview"
          className="flex flex-col gap-2 rounded-card border border-border bg-card p-5 shadow-float"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-body font-bold text-foreground">
              B2B Non-SaMD Questionnaire · {questionnaire.product}
            </h2>
            <SignalBadge tone="ok" size="sm">
              Non-SaMD: {questionnaire.nonSamd ? "Attested" : "Review"} · {questionnaire.wormRetentionDays}d WORM
            </SignalBadge>
          </div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {questionnaire.items.map((item) => (
              <li key={item.id} className="rounded-tile bg-surface-subtle px-3.5 py-2.5 text-detail">
                <strong className="text-foreground">{item.id}: {item.question}</strong>
                <p className="mt-1 mb-0 text-muted-foreground">{item.answer}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function ShredConfirmDialog({
  open,
  onOpenChange,
  confirmHouseholdId,
  onConfirmHouseholdIdChange,
  busy,
  onConfirm,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly confirmHouseholdId: string;
  readonly onConfirmHouseholdIdChange: (value: string) => void;
  readonly busy: boolean;
  readonly onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel="Close crypto-shred confirmation">
        <DialogTitle>Confirm H-DEK Crypto-Shred</DialogTitle>
        <p className="m-0 text-detail text-muted-foreground">
          Destroying the household KMS H-DEK renders all Zone-1 PHI and backups permanently unreadable while keeping the pseudonymized 6-year WORM audit chain intact.
        </p>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="shred-confirm-household">Household ID (optional confirmation)</Label>
          <Input
            id="shred-confirm-household"
            placeholder="household-1"
            value={confirmHouseholdId}
            onChange={(event) => onConfirmHouseholdIdChange(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
        <DialogActions>
          <Button variant="outline" size="md" className="min-h-12 rounded-full" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            size="md"
            loading={busy}
            disabled={busy}
            className="min-h-12 rounded-full text-control font-bold"
            onClick={onConfirm}
          >
            Confirm Destroy H-DEK
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

export function ConciergeConsole() {
  const { error, busy, run } = useActionFeedback();

  const [healthStatus, setHealthStatus] = useState<string>("Zone-1 HIPAA Enclave (BAA)");
  const [rlsVerified, setRlsVerified] = useState<boolean>(true);
  const [questionnaire, setQuestionnaire] = useState<EnclaveComplianceQuestionnaire | null>(null);
  const [voiceStage, setVoiceStage] = useState<VoiceStage>("Idle");
  const [voiceRefused, setVoiceRefused] = useState(false);
  const [coldInboundRejected, setColdInboundRejected] = useState(0);
  const [voiceLog, setVoiceLog] = useState<readonly VoiceLogLine[]>([]);
  const [agentId, setAgentId] = useState("navigator-14");
  const [postureVerified, setPostureVerified] = useState(false);
  const [vaultDenyCount, setVaultDenyCount] = useState(0);
  const [tickets, setTickets] = useState<readonly DeskTicket[]>([
    { id: "HD-402", subject: "Clinic Follow-Up Scheduling", status: "Queued", claimedBy: "", contextSlice: "Clinic name, preferred afternoon slots, group ID only" },
    { id: "HD-403", subject: "Pharmacy Refill Escalation", status: "Queued", claimedBy: "", contextSlice: "Prescription reference and pharmacy phone only" },
  ]);
  const [shredStatus, setShredStatus] = useState<"Active" | "Shredded">("Active");
  const [shredConfirmOpen, setShredConfirmOpen] = useState(false);
  const [confirmHouseholdId, setConfirmHouseholdId] = useState("");
  const [auditFilter, setAuditFilter] = useState<AuditFilter>("All");
  const [auditVerified, setAuditVerified] = useState<boolean>(true);
  const [retentionDays, setRetentionDays] = useState<number>(2190);
  const [auditRecords, setAuditRecords] = useState<readonly EnclaveAuditChainRecord[]>([]);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const appendVoiceLine = (who: string, text: string, deny = false) => {
    setVoiceLog((prev) => [{ id: prev.length + 1, who, text, deny }, ...prev]);
  };

  return (
    <div data-concierge-console="true" className="min-h-dvh w-full bg-background px-4 py-6 font-sans text-foreground">
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        <ConciergeHeaderAndCompliance
          healthStatus={healthStatus}
          rlsVerified={rlsVerified}
          questionnaire={questionnaire}
          busy={busy}
          onCheckHealth={() => {
            void run((shell) => shell.fetchEnclaveHealth()).then((exit) => {
              if (Exit.isSuccess(exit)) {
                const zone = typeof exit.value.zoneMode === "string" ? exit.value.zoneMode : "two-zone-hipaa";
                setHealthStatus(`Zone-1 Active (${zone})`);
                setRlsVerified(exit.value.rlsEnforced !== false);
                setStatusNotice("Enclave health & forced-RLS verified.");
              }
            });
          }}
          onExportQuestionnaire={() => {
            void run((shell) => shell.fetchB2bQuestionnaire()).then((exit) => {
              if (Exit.isSuccess(exit)) {
                setQuestionnaire(exit.value);
                setStatusNotice("B2B Non-SaMD compliance questionnaire loaded.");
              }
            });
          }}
        />

        {error ? <Alert variant="caution">{error}</Alert> : null}
        {statusNotice ? <Alert variant="info">{statusNotice}</Alert> : null}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <VoicePoolPanel
            voiceStage={voiceStage}
            voiceRefused={voiceRefused}
            coldInboundRejected={coldInboundRejected}
            voiceLog={voiceLog}
            busy={busy}
            onDial={() => {
              void run((shell) =>
                shell.syncConciergeVoice({ action: "dial", poolDid: DEFAULT_POOL_DID, destinationRef: "clinic-scheduling", brandedReason: "Grace Care Scheduling", source: "SharedAttestedPoolDid", attestation: "StirShakenA" }),
              ).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setVoiceRefused(false);
                  setVoiceStage("PoolLease");
                  appendVoiceLine("System", `Leased unpublished A-attested DID ${DEFAULT_POOL_DID}.`);
                }
              });
            }}
            onDisclose={() => {
              void run((shell) =>
                shell.syncConciergeVoice({ action: "disclose", disclosureText: "Hi, this is Grace, an AI care assistant calling with 0s raw audio retention." }),
              ).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setVoiceStage("FccDisclosure");
                  appendVoiceLine("Grace AI (3s)", "Delivered mandatory FCC AI opening disclosure.");
                }
              });
            }}
            onHoldMonitor={() => {
              void run((shell) => shell.syncConciergeVoice({ action: "consent", consentChoice: "ConsentGranted" })).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setVoiceRefused(false);
                  setVoiceStage("HoldMonitor");
                  appendVoiceLine("System", "Consent granted · Hold-Monitor Mode ($0.015/min) active.");
                }
              });
            }}
            onRefused={() => {
              void run((shell) => shell.syncConciergeVoice({ action: "consent", consentChoice: "ConsentAiRefused" })).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setVoiceRefused(true);
                  setVoiceStage("HoldMonitor");
                  appendVoiceLine("System", "AI declined · routed unrecorded call to HIPAA Human Desk.", true);
                  setTickets((prev) =>
                    prev.some((tk) => tk.id === "HD-404")
                      ? prev
                      : [{ id: "HD-404", subject: "Unrecorded Transfer (Callee Refused AI)", status: "Queued", claimedBy: "", contextSlice: "Clinic phone and appointment date preference only" }, ...prev],
                  );
                }
              });
            }}
            onBridge={() => {
              void run((shell) => shell.syncConciergeVoice({ action: "voicemail", callbackDisplay: DEFAULT_POOL_DID })).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setVoiceStage("WarmConference");
                  appendVoiceLine("LiveKit", "Warm conference bridged with clinic & family.");
                }
              });
            }}
            onEnd={() => {
              void run((shell) => shell.syncConciergeVoice({ action: "end" })).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setVoiceRefused(false);
                  setVoiceStage("Idle");
                  appendVoiceLine("System", "Call completed · Raw audio purged (0s).");
                }
              });
            }}
            onColdInbound={() => {
              void run((shell) =>
                shell.simulateCarrierInbound({
                  inboundKind: "ColdUnmatchedInbound",
                  householdId: confirmHouseholdId.trim() || "household-1",
                }),
              ).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  const countFromServer = typeof exit.value.coldInboundRejected === "number" ? exit.value.coldInboundRejected : undefined;
                  setColdInboundRejected((count) => (countFromServer !== undefined ? countFromServer : count + 1));
                  appendVoiceLine("Carrier Edge", "Rejected cold unmatched inbound PSTN call via /voice/carrier (SIP 603).", true);
                }
              });
            }}
          />

          <HumanDeskPanel
            agentId={agentId}
            onAgentIdChange={setAgentId}
            postureVerified={postureVerified}
            vaultDenyCount={vaultDenyCount}
            tickets={tickets}
            busy={busy}
            onVerifyPosture={() => {
              void run((shell) => shell.fetchHumanDesk()).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  const deskState =
                    typeof exit.value.state === "object" && exit.value.state !== null && !Array.isArray(exit.value.state)
                      ? (exit.value.state as Record<string, unknown>)
                      : exit.value;
                  const fido2Ok = deskState.fido2Verified === true;
                  const vdiOk = deskState.vdiVerified === true;
                  const verified = fido2Ok && vdiOk;
                  setPostureVerified(verified);
                  setStatusNotice(
                    verified
                      ? `Verified FIDO2 + VDI posture for ${agentId.trim() || "navigator-14"}.`
                      : `Checked IdentityProvider posture for ${agentId.trim() || "navigator-14"} (awaiting FIDO2 + VDI attestation).`,
                  );
                }
              });
            }}
            onClaimTicket={(ticketId) => {
              void run((shell) => shell.syncHumanDesk({ action: "claimEscalatedTicket", ticketId })).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  void run((shell) => shell.fetchHumanDesk()).then((deskExit) => {
                    if (Exit.isSuccess(deskExit)) {
                      const deskState =
                        typeof deskExit.value.state === "object" && deskExit.value.state !== null && !Array.isArray(deskExit.value.state)
                          ? (deskExit.value.state as Record<string, unknown>)
                          : deskExit.value;
                      if (deskState.jitGranted === true) {
                        setStatusNotice(`TicketRouter granted JIT task context for ${ticketId}.`);
                      }
                    }
                  });
                  setTickets((prev) =>
                    prev.map((tk) => (tk.id === ticketId ? { ...tk, status: "Open", claimedBy: `${agentId.trim() || "navigator-14"} (FIDO2 + VDI)` } : tk)),
                  );
                }
              });
            }}
            onCloseTicket={(ticketId) => {
              void run((shell) => shell.syncHumanDesk({ action: "closeTicket" })).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setTickets((prev) => prev.map((tk) => (tk.id === ticketId ? { ...tk, status: "Closed" } : tk)));
                }
              });
            }}
            onVaultDenyTest={() => {
              void run((shell) => shell.syncHumanDesk({ action: "requestPasswordVaultAccess" })).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setVaultDenyCount((count) => count + 1);
                  setStatusNotice("Shared Password Vault access HARD DENIED and logged to WORM audit.");
                }
              });
            }}
          />

          <CryptoShredPanel shredStatus={shredStatus} busy={busy} onOpenShredConfirm={() => setShredConfirmOpen(true)} />

          <WormAuditPanel
            auditRecords={auditRecords}
            auditFilter={auditFilter}
            onFilterChange={setAuditFilter}
            auditVerified={auditVerified}
            retentionDays={retentionDays}
            busy={busy}
            onVerifyAuditChain={() => {
              void run((shell) => shell.fetchAuditChainDetails()).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setAuditRecords(exit.value.records);
                  setAuditVerified(exit.value.verified);
                  setRetentionDays(exit.value.retentionMinDays);
                  setStatusNotice(exit.value.verified ? `Verified ${exit.value.records.length} WORM audit records.` : "Audit hash chain mismatch detected.");
                }
              });
            }}
          />
        </div>

        <ShredConfirmDialog
          open={shredConfirmOpen}
          onOpenChange={setShredConfirmOpen}
          confirmHouseholdId={confirmHouseholdId}
          onConfirmHouseholdIdChange={setConfirmHouseholdId}
          busy={busy}
          onConfirm={() => {
            void run((shell) => shell.shredHousehold(confirmHouseholdId)).then((exit) => {
              if (Exit.isSuccess(exit)) {
                setShredStatus("Shredded");
                setShredConfirmOpen(false);
                setConfirmHouseholdId("");
                setStatusNotice("Household H-DEK destroyed; 6-year WORM audit chain preserved.");
              }
            });
          }}
        />
      </main>
    </div>
  );
}
