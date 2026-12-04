// spec/companion/vaultManager.md, "Story: Choose who sees each of Margaret's documents and whether Grace may use it"; spec/companion/vaultManager.md, "Story: Read what happened in the household"
import { Alert, Button, SignalBadge } from "@repo/ui";
import { Fingerprint, Lock } from "lucide-react";
import { resolvedSeniorLabel } from "../../gen/companion.ts";
import type { TodayDigest } from "../../gen/companion__todayDigest.ts";
import { vaultGateOpen } from "../../gen/companion__vaultManager.ts";
import { areaConnected } from "../companionTypes.ts";
import { NotConnected } from "../NotConnected.tsx";
import { useActionFeedback, useSession, useTodayDigestSelector, useVaultManagerSelector } from "../useCompanion.ts";
import { ActivitySection } from "./ActivitySection.tsx";
import { DocumentsSection } from "./DocumentsSection.tsx";

const selectSeniorName = (today: TodayDigest) => today.seniorName;

export function VaultCircleTab() {
  const session = useSession();
  const vaultOpen = useVaultManagerSelector(vaultGateOpen);
  const seniorName = useTodayDigestSelector(selectSeniorName);
  const { error, run } = useActionFeedback();

  return (
    <div data-companion-tab="vault-circle" className="flex flex-col gap-4">
      {areaConnected(session, "vault") ? null : <NotConnected />}
      {error ? <Alert variant="caution">{error}</Alert> : null}

      {vaultOpen ? (
        <>
          <div className="flex items-center justify-between gap-2 rounded-card border border-border bg-card px-5 py-3 shadow-float">
            <SignalBadge tone="ok" size="sm" dot>
              Unlocked
            </SignalBadge>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 rounded-full"
              onClick={() => void run((shell) => shell.lockVault())}
            >
              <Lock aria-hidden size={15} />
              Lock
            </Button>
          </div>

          <DocumentsSection seniorLabel={resolvedSeniorLabel("", seniorName)} />
        </>
      ) : (
        <section aria-label="Unlock her things" className="flex flex-col gap-4 rounded-card border border-border bg-card p-6 shadow-float">
          <h2 className="m-0 text-body font-bold text-foreground">Her things</h2>
          <Button
            variant="prominent"
            size="md"
            className="min-h-12 self-start rounded-full text-control font-bold"
            onClick={() => void run((shell) => shell.unlockVault())}
          >
            <Fingerprint aria-hidden size={18} />
            Unlock with Face ID
          </Button>
        </section>
      )}
      {areaConnected(session, "vault") ? <ActivitySection /> : null}
    </div>
  );
}
