// spec/companion/vaultManager.md, "Story: Scan, verify and configure 5-scope document sharing and inspect the household audit log"
import { Alert, Button, Checkbox, VaultItemRow } from "@repo/ui";
import { FileCheck2 } from "lucide-react";
import {
  canScanDocument,
  canUpdateDocumentScopes,
  canVerifyScannedDocument,
  type CompanionVaultManager,
  type DocVisibility,
  type OcrStatus,
} from "../../gen/companion__vaultManager.ts";
import { EDITOR_ROLES, PRIMARY_ROLES, areaConnected, roleIn } from "../companionTypes.ts";
import { useActionFeedback, useSession, useVaultManagerSelector } from "../useCompanion.ts";

const selectVault = (vault: CompanionVaultManager) => vault;

function docStatusLabel(status: OcrStatus): string {
  switch (status) {
    case "VerifiedDoc":
      return "Confirmed";
    case "ExtractedUnverified":
      return "Needs review";
    case "QuarantinedSecret":
      return "Held back for safety";
    case "DocNone":
      return "";
  }
}

export function DocumentsSection({ seniorLabel }: { readonly seniorLabel: string }) {
  const session = useSession();
  const vault = useVaultManagerSelector(selectVault);
  const { error, run } = useActionFeedback();
  const scanner = roleIn(session, "documents", EDITOR_ROLES);
  const owner = roleIn(session, "documents", PRIMARY_ROLES);
  const doc = vault.doc;

  if (!areaConnected(session, "documents")) return null;

  const canSet = (visibility: DocVisibility, allowAgent: boolean, allowExternalCall: boolean, highSensitivity: boolean) =>
    owner !== undefined && canUpdateDocumentScopes(vault, visibility, allowAgent, allowExternalCall, highSensitivity, owner);
  const agentOff = !doc.agentContextAllowed;
  const callsOff = !doc.externalCallShareable;
  const highSensitivity = doc.highSensitivityRequired;
  const otherVisibility = doc.visibility === "SeniorAndCaregiver" ? "CaregiverOnly" : "SeniorAndCaregiver";

  const updateScope = (
    visibility: DocVisibility,
    allowAgent: boolean,
    allowExternalCall: boolean,
    requireHighSensitivity: boolean,
  ) => {
    void run((shell) =>
      shell.updateDocumentScopes({
        visibility,
        allowAgent,
        allowExternalCall,
        requireHighSensitivity,
      }),
    );
  };

  return (
    <section aria-label="Household documents" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <h2 className="m-0 text-body font-bold text-foreground">Household Documents</h2>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="md"
          disabled={scanner === undefined || !canScanDocument(vault, "new", "ExtractedUnverified", scanner)}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.scanDocument())}
        >
          <FileCheck2 aria-hidden size={16} />
          Scan Document
        </Button>
        {owner !== undefined && canVerifyScannedDocument(vault, owner) ? (
          <Button
            variant="prominent"
            size="md"
            className="min-h-11 rounded-full"
            onClick={() => void run((shell) => shell.verifyDocument())}
          >
            Confirm Details
          </Button>
        ) : null}
      </div>

      {doc.ocrStatus !== "DocNone" ? (
        <div className="flex flex-col gap-3">
          <VaultItemRow
            kind="document"
            title={doc.ocrStatus === "QuarantinedSecret" ? "Held-Back Document" : "Scanned Document"}
            subtitle={docStatusLabel(doc.ocrStatus)}
            quarantined={doc.ocrStatus === "QuarantinedSecret"}
          />
          <div className="grid grid-cols-1 gap-2 rounded-tile bg-surface-subtle p-3.5 sm:grid-cols-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
              <Checkbox
                aria-label={`Share document with ${seniorLabel}`}
                checked={doc.visibility === "SeniorAndCaregiver"}
                disabled={!canSet(otherVisibility, doc.agentContextAllowed, doc.externalCallShareable, highSensitivity)}
                onCheckedChange={(checked) =>
                  updateScope(
                    checked === true ? "SeniorAndCaregiver" : "CaregiverOnly",
                    doc.agentContextAllowed,
                    doc.externalCallShareable,
                    doc.highSensitivityRequired,
                  )
                }
              />
              <span>Share with {seniorLabel}</span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
              <Checkbox
                aria-label="Allow Grace to reference"
                checked={doc.agentContextAllowed}
                disabled={!canSet(doc.visibility, agentOff, agentOff && doc.externalCallShareable, highSensitivity)}
                onCheckedChange={(checked) =>
                  updateScope(
                    doc.visibility,
                    checked === true,
                    checked === true ? doc.externalCallShareable : false,
                    doc.highSensitivityRequired,
                  )
                }
              />
              <span>Allow Grace to reference</span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
              <Checkbox
                aria-label="Allow on calls"
                checked={doc.externalCallShareable}
                disabled={!canSet(doc.visibility, doc.agentContextAllowed, callsOff, highSensitivity)}
                onCheckedChange={(checked) =>
                  updateScope(
                    doc.visibility,
                    doc.agentContextAllowed,
                    checked === true,
                    doc.highSensitivityRequired,
                  )
                }
              />
              <span>Allow on calls</span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
              <Checkbox
                aria-label="Require Face ID to view"
                checked={doc.highSensitivityRequired}
                disabled={!canSet(doc.visibility, doc.agentContextAllowed, doc.externalCallShareable, !highSensitivity)}
                onCheckedChange={(checked) =>
                  updateScope(
                    doc.visibility,
                    doc.agentContextAllowed,
                    doc.externalCallShareable,
                    checked === true,
                  )
                }
              />
              <span>Require Face ID</span>
            </label>
          </div>
        </div>
      ) : null}
    </section>
  );
}
