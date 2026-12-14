// spec/companion/vaultManager.md, "Story: Read what happened in the household"
import { Alert, Button } from "@repo/ui";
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
    default:
      return "Activity";
  }
}

export function ActivitySection() {
  const auditLogOpen = useVaultManagerSelector(selectAuditLogOpen);
  const { records } = useActivityLogState();
  const { error, busy, run } = useActionFeedback();

  return (
    <section aria-label="Activity log" className="flex flex-col gap-3">
      <h3 className="m-0 text-control font-bold text-foreground">Activity Log</h3>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      <Button
        variant="outline"
        size="md"
        loading={busy}
        disabled={busy}
        className="min-h-11 self-start rounded-full"
        onClick={() => void run((shell) => shell.readActivityLog())}
      >
        View Activity Log
      </Button>

      {auditLogOpen && records !== undefined ? (
        <div className="flex flex-col gap-1.5">
          {records.length === 0 ? <p className="m-0 text-detail text-muted-foreground">No activity recorded.</p> : null}
          {records.map((entry) => (
            <div
              key={entry.seq}
              className="flex flex-col gap-0.5 rounded-tile bg-surface-subtle px-3.5 py-2.5 text-detail"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-foreground">{formatAuditAction(entry.actionCode)}</span>
                <span className="text-mark text-muted-foreground">{auditCategoryLabel(entry.category)}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-mark text-muted-foreground">
                <span>{formatAuditActor(entry.actor)}</span>
                <span>{formatIsoTimestamp(entry.timestampIso)}</span>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
