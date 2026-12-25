// spec/companion/vaultManager.md, "Story: Read what happened in the household"
import { Alert, Button, SignalBadge } from "@repo/ui";
import { ArrowLeft, ChevronRight, DollarSign, Shield } from "lucide-react";
import { useState } from "react";
import type { CompanionVaultManager } from "../../gen/companion__vaultManager.ts";
import { formatAuditAction, formatAuditActor, formatIsoTimestamp } from "../companionTypes.ts";
import { useActionFeedback, useActivityLogState, useVaultManagerSelector } from "../useCompanion.ts";

const selectAuditLogOpen = (vault: CompanionVaultManager) => vault.auditLogOpen;

function auditCategoryLabel(category: string): string {
  switch (category) {
    case "Auth":
      return "Account";
    case "Vault":
      return "Vault";
    case "RemoteControl":
      return "Screen help";
    case "VoiceCall":
      return "Phone call";
    default:
      return "Activity";
  }
}

function isMoneyAction(actionCode: string): boolean {
  const lower = actionCode.toLowerCase();
  return (
    lower.includes("bill") ||
    lower.includes("pay") ||
    lower.includes("ride") ||
    lower.includes("grocery") ||
    lower.includes("home_services") ||
    lower.includes("quote")
  );
}

function isSecurityCategory(category: string): boolean {
  return category === "Auth" || category === "Vault" || category === "RemoteControl";
}

function resultBadgeLabel(resultKind: string): string {
  switch (resultKind) {
    case "AllowAudit":
      return "Allowed";
    case "DenyAudit":
      return "Blocked";
    case "ErrorAudit":
      return "Error";
    default:
      return resultKind;
  }
}

export function ActivitySection() {
  const auditLogOpen = useVaultManagerSelector(selectAuditLogOpen);
  const { records } = useActivityLogState();
  const { error, busy, run } = useActionFeedback();
  const [selectedSeq, setSelectedSeq] = useState<number | null>(null);

  const selectedEntry =
    selectedSeq !== null && records !== undefined ? records.find((entry) => entry.seq === selectedSeq) ?? null : null;

  return (
    <section
      aria-label="Activity log"
      data-story='spec/companion/vaultManager.md, "Story: Read what happened in the household"'
      className="flex flex-col gap-3"
    >
      <h3 className="m-0 text-control font-bold text-foreground">Activity Log</h3>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      <Button
        variant="outline"
        size="md"
        loading={busy}
        disabled={busy}
        data-story='spec/companion/vaultManager.md, "Story: Read what happened in the household"'
        data-quint="inspectAuditLog"
        className="min-h-11 self-start rounded-full"
        onClick={() => {
          setSelectedSeq(null);
          void run((shell) => shell.readActivityLog());
        }}
      >
        View Activity Log
      </Button>

      {auditLogOpen && records !== undefined ? (
        selectedEntry !== null ? (
          <div
            data-activity-detail={selectedEntry.seq}
            className="flex flex-col gap-3 rounded-card border border-border bg-surface-subtle p-4 text-detail"
          >
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 self-start rounded-full"
              onClick={() => setSelectedSeq(null)}
            >
              <ArrowLeft aria-hidden size={16} />
              Back to Activity Log
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="m-0 text-control font-bold text-foreground">
                {formatAuditAction(selectedEntry.actionCode)}
              </h4>
              <SignalBadge
                tone={selectedEntry.resultKind === "AllowAudit" ? "signal" : "warn"}
                size="sm"
              >
                {resultBadgeLabel(selectedEntry.resultKind)}
              </SignalBadge>
            </div>

            <dl className="m-0 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <dt className="text-mark text-muted-foreground">Who</dt>
                <dd className="m-0 font-semibold text-foreground">{formatAuditActor(selectedEntry.actor)}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-mark text-muted-foreground">When</dt>
                <dd className="m-0 font-semibold text-foreground">
                  {formatIsoTimestamp(selectedEntry.timestampIso)}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-mark text-muted-foreground">Category</dt>
                <dd className="m-0 font-semibold text-foreground">{auditCategoryLabel(selectedEntry.category)}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-mark text-muted-foreground">Entry</dt>
                <dd className="m-0 font-semibold text-foreground">#{selectedEntry.seq}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:col-span-2">
                <dt className="text-mark text-muted-foreground">Event code</dt>
                <dd className="m-0 font-mono text-mark text-foreground">{selectedEntry.actionCode}</dd>
              </div>
              {selectedEntry.entryHashHex ? (
                <div className="flex flex-col gap-0.5 sm:col-span-2">
                  <dt className="text-mark text-muted-foreground">Tamper-evident seal</dt>
                  <dd className="m-0 truncate font-mono text-mark text-muted-foreground">
                    {selectedEntry.entryHashHex.slice(0, 24)}…
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {records.length === 0 ? <p className="m-0 text-detail text-muted-foreground">No activity recorded.</p> : null}
            {records.map((entry) => {
              const money = isMoneyAction(entry.actionCode);
              const security = isSecurityCategory(entry.category);
              return (
                <button
                  key={entry.seq}
                  type="button"
                  data-activity-entry={entry.seq}
                  className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-tile border border-transparent bg-surface-subtle px-3.5 py-2.5 text-left text-detail transition-colors hover:border-border"
                  onClick={() => setSelectedSeq(entry.seq)}
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {money ? <DollarSign aria-label="Money activity" size={14} className="text-foreground" /> : null}
                      {security ? <Shield aria-label="Security activity" size={14} className="text-info" /> : null}
                      <span className="font-semibold text-foreground">{formatAuditAction(entry.actionCode)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-mark text-muted-foreground">
                      <span>{formatAuditActor(entry.actor)}</span>
                      <span>·</span>
                      <span>{auditCategoryLabel(entry.category)}</span>
                      <span>·</span>
                      <span>{formatIsoTimestamp(entry.timestampIso)}</span>
                    </div>
                  </div>
                  <ChevronRight aria-hidden size={18} className="shrink-0 text-muted-foreground" />
                </button>
              );
            })}
          </div>
        )
      ) : null}
    </section>
  );
}
