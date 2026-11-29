// spec/companion/vaultManager.md, "Story: Gate all vault operations on biometrics and device attestation while isolating raw secrets"; spec/companion/vaultManager.md, "Story: Scan, verify and configure 5-scope document sharing and inspect the household audit log"
import {
  Alert,
  Button,
  Checkbox,
  Input,
  Label,
  Panel,
  SegmentedControl,
  SignalBadge,
  VaultItemRow,
  type VaultScopeBadge,
} from "@repo/ui";
import { Exit } from "effect";
import {
  FileCheck2,
  FileWarning,
  Fingerprint,
  History,
  KeyRound,
  Lock,
  ShieldCheck,
  UserMinus,
} from "lucide-react";
import { useState } from "react";
import { vaultGateOpen } from "../../gen/companion__vaultManager.ts";
import {
  resolvedSeniorLabel,
  type CompanionSnapshot,
  type DocVisibility,
  type VaultMode,
} from "../companion.vibe";
import {
  useCompanionAction,
  useCompanionSelector,
  useTodayDigest,
  useVaultManager,
} from "../useCompanion.ts";

const selectVaultCrypto = (snapshot: CompanionSnapshot) => snapshot.vaultCrypto;
const selectAuditChain = (snapshot: CompanionSnapshot) => snapshot.auditChain;
const selectAuditVerified = (snapshot: CompanionSnapshot) => snapshot.auditVerified;

function DocumentVaultSection() {
  const { state: vault, can } = useVaultManager();
  const runAction = useCompanionAction();

  const canScanClean = can(
    { type: "scanDocument", docId: "doc-insurance-1", ocrResult: "ExtractedUnverified" },
    "PrimaryCaregiver",
  );
  const canScanLeak = can(
    { type: "scanDocument", docId: "doc-leak-test", ocrResult: "QuarantinedSecret" },
    "PrimaryCaregiver",
  );
  const canVerify = can({ type: "verifyScannedDocument" }, "PrimaryCaregiver");

  const doc = vault.doc;
  const updateScope = (
    visibility: DocVisibility,
    allowAgent: boolean,
    allowExternalCall: boolean,
    requireHighSensitivity: boolean,
  ) => {
    if (
      can(
        {
          type: "updateDocumentScopes",
          visibility,
          allowAgent,
          allowExternalCall,
          requireHighSensitivity,
        },
        "PrimaryCaregiver",
      )
    ) {
      void runAction((shell) =>
        shell.updateVaultDocScopes({
          visibility,
          allowAgent,
          allowExternalCall,
          requireHighSensitivity,
        }),
      );
    }
  };

  const scopeBadges: VaultScopeBadge[] =
    doc.ocrStatus === "DocNone"
      ? []
      : [
          {
            label: doc.visibility === "SeniorAndCaregiver" ? "Senior + Caregiver" : "Caregiver Only",
            tone: doc.visibility === "SeniorAndCaregiver" ? "ok" : "neutral",
          },
          { label: doc.agentContextAllowed ? "Agent Context: On" : "Agent Context: Off", tone: doc.agentContextAllowed ? "info" : "neutral" },
          { label: doc.externalCallShareable ? "External Call: On" : "External Call: Off", tone: doc.externalCallShareable ? "warn" : "neutral" },
          { label: doc.highSensitivityRequired ? "Step-Up Lease: 15m" : "Standard Access", tone: "lavender" },
          { label: `OCR: ${doc.ocrStatus}`, tone: doc.ocrStatus === "VerifiedDoc" ? "ok" : "neutral" },
        ];

  return (
    <section aria-label="Document vault and five scopes" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Document Vault &amp; 5 Scopes</h2>
        <SignalBadge tone="info" size="sm">OCR Quarantine Guard</SignalBadge>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="md"
          disabled={!canScanClean}
          className="min-h-11 rounded-full"
          onClick={() =>
            void runAction((shell) =>
              shell.scanVaultDocument("doc-insurance-1", "Medicare Supplement Card Member Group 88412"),
            )
          }
        >
          <FileCheck2 aria-hidden size={16} />
          Scan Insurance Card
        </Button>
        <Button
          variant="outline"
          size="md"
          disabled={!canScanLeak}
          className="min-h-11 rounded-full border-destructive/35 text-destructive"
          onClick={() =>
            void runAction((shell) =>
              shell.scanVaultDocument("doc-leak-test", "Bank Password: BlueHorse99 PIN: 4829"),
            )
          }
        >
          <FileWarning aria-hidden size={16} />
          Test Secret-Leak Quarantine
        </Button>
        <Button
          variant="prominent"
          size="md"
          disabled={!canVerify}
          className="min-h-11 rounded-full"
          onClick={() => void runAction((shell) => shell.verifyVaultDocument())}
        >
          Verify OCR
        </Button>
      </div>

      {doc.ocrStatus !== "DocNone" ? (
        <div className="flex flex-col gap-3">
          <VaultItemRow
            kind="document"
            title={doc.docId === "doc-leak-test" ? "Quarantined Password Sheet" : "Household Insurance Card"}
            subtitle={`Document ID: ${doc.docId}`}
            quarantined={doc.ocrStatus === "QuarantinedSecret"}
            flagSecure={doc.highSensitivityRequired}
            scopes={scopeBadges}
          />
          <div className="grid grid-cols-1 gap-2 rounded-tile bg-surface-subtle p-3.5 sm:grid-cols-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
              <Checkbox
                aria-label="Share document with senior"
                checked={doc.visibility === "SeniorAndCaregiver"}
                disabled={
                  !can(
                    {
                      type: "updateDocumentScopes",
                      visibility: doc.visibility === "SeniorAndCaregiver" ? "CaregiverOnly" : "SeniorAndCaregiver",
                      allowAgent: doc.agentContextAllowed,
                      allowExternalCall: doc.externalCallShareable,
                      requireHighSensitivity: doc.highSensitivityRequired,
                    },
                    "PrimaryCaregiver",
                  )
                }
                onCheckedChange={(checked) =>
                  updateScope(
                    checked === true ? "SeniorAndCaregiver" : "CaregiverOnly",
                    doc.agentContextAllowed,
                    doc.externalCallShareable,
                    doc.highSensitivityRequired,
                  )
                }
              />
              <span>Senior &amp; Caregiver</span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
              <Checkbox
                aria-label="Allow agent context"
                checked={doc.agentContextAllowed}
                disabled={
                  !can(
                    {
                      type: "updateDocumentScopes",
                      visibility: doc.visibility,
                      allowAgent: !doc.agentContextAllowed,
                      allowExternalCall: !doc.agentContextAllowed ? doc.externalCallShareable : false,
                      requireHighSensitivity: doc.highSensitivityRequired,
                    },
                    "PrimaryCaregiver",
                  )
                }
                onCheckedChange={(checked) =>
                  updateScope(
                    doc.visibility,
                    checked === true,
                    checked === true ? doc.externalCallShareable : false,
                    doc.highSensitivityRequired,
                  )
                }
              />
              <span>Grace Agent Context</span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
              <Checkbox
                aria-label="Allow external call sharing"
                checked={doc.externalCallShareable}
                disabled={
                  !can(
                    {
                      type: "updateDocumentScopes",
                      visibility: doc.visibility,
                      allowAgent: doc.agentContextAllowed,
                      allowExternalCall: !doc.externalCallShareable,
                      requireHighSensitivity: doc.highSensitivityRequired,
                    },
                    "PrimaryCaregiver",
                  )
                }
                onCheckedChange={(checked) =>
                  updateScope(
                    doc.visibility,
                    doc.agentContextAllowed,
                    checked === true,
                    doc.highSensitivityRequired,
                  )
                }
              />
              <span>External Call Shareable</span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
              <Checkbox
                aria-label="Require high sensitivity step-up"
                checked={doc.highSensitivityRequired}
                disabled={
                  !can(
                    {
                      type: "updateDocumentScopes",
                      visibility: doc.visibility,
                      allowAgent: doc.agentContextAllowed,
                      allowExternalCall: doc.externalCallShareable,
                      requireHighSensitivity: !doc.highSensitivityRequired,
                    },
                    "PrimaryCaregiver",
                  )
                }
                onCheckedChange={(checked) =>
                  updateScope(
                    doc.visibility,
                    doc.agentContextAllowed,
                    doc.externalCallShareable,
                    checked === true,
                  )
                }
              />
              <span>High-Sensitivity 15m Lease</span>
            </label>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function ShamirAndCircleSection({ seniorLabel }: { readonly seniorLabel: string }) {
  const { state: vault, can } = useVaultManager();
  const recovery = useCompanionSelector(selectVaultCrypto);
  const auditChain = useCompanionSelector(selectAuditChain);
  const auditVerified = useCompanionSelector(selectAuditVerified);
  const runAction = useCompanionAction();

  const vaultOpen = vaultGateOpen(vault);
  const canInitiateRecovery =
    vaultOpen && (recovery.recoveryPhase === "RecoveryIdle" || recovery.recoveryPhase === "RecoveryVetoed");
  const recoveryPending = recovery.recoveryPhase === "RecoveryPending72h";
  const canRevoke = can({ type: "revokeMemberAccess" }, "PrimaryCaregiver");
  const canInspectAudit = can({ type: "inspectAuditLog" }, "PrimaryCaregiver");

  return (
    <>
      <section aria-label="72-hour Shamir executor recovery" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">72h Shamir Executor Recovery</h2>
          <SignalBadge
            tone={recoveryPending ? "warn" : recovery.recoveryPhase === "RecoveryVetoed" ? "ok" : "neutral"}
            size="sm"
          >
            {recovery.recoveryPhase} · {recovery.recoveryElapsedHours}h / 72h
          </SignalBadge>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="md"
            disabled={!canInitiateRecovery}
            className="min-h-11 rounded-full"
            onClick={() => void runAction((shell) => shell.initiateShamirRecovery())}
          >
            Initiate 72h Recovery
          </Button>
          <Button
            variant="outline"
            size="md"
            disabled={!vaultOpen || !recoveryPending}
            className="min-h-11 rounded-full"
            onClick={() => void runAction((shell) => shell.advanceShamirClock(24))}
          >
            Advance +24h
          </Button>
          <Button
            variant="destructive"
            size="md"
            disabled={!vaultOpen || !recoveryPending}
            className="min-h-11 rounded-full"
            onClick={() => void runAction((shell) => shell.vetoShamirRecovery())}
          >
            Instant Veto Recovery
          </Button>
        </div>
        {recovery.recoveryVetoCount > 0 ? (
          <Alert variant="ok">
            Executor recovery vetoed instantly ({recovery.recoveryVetoCount} veto recorded).
          </Alert>
        ) : null}
      </section>

      <section aria-label="Care circle roles" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">Care Circle Roles</h2>
          <SignalBadge tone="lavender" size="sm">KEK Epoch #{vault.vaultEpoch}</SignalBadge>
        </div>

        <div className="flex flex-col gap-2">
          <Panel variant="tinted" className="flex items-center justify-between rounded-tile px-4 py-3">
            <span className="text-control font-bold text-foreground">{seniorLabel} · SeniorOwner</span>
            <SignalBadge tone="ok" size="sm">Active · Veto Authority</SignalBadge>
          </Panel>
          <Panel variant="tinted" className="flex items-center justify-between rounded-tile px-4 py-3">
            <span className="text-control font-bold text-foreground">Primary Caregiver</span>
            <SignalBadge tone="ok" size="sm">Active · Co-Sign</SignalBadge>
          </Panel>
          <Panel variant="tinted" className="flex flex-wrap items-center justify-between gap-2 rounded-tile px-4 py-3">
            <span className="text-control font-bold text-foreground">Caregiver Editor</span>
            <div className="flex items-center gap-2">
              <SignalBadge tone={vault.memberActive ? "ok" : "destructive"} size="sm">
                {vault.memberActive ? "ActiveMember" : "Revoked"}
              </SignalBadge>
              <Button
                variant="outline"
                size="sm"
                disabled={!canRevoke}
                className="min-h-11 rounded-full border-destructive/35 text-destructive"
                onClick={() => void runAction((shell) => shell.revokeCareCircleMember())}
              >
                <UserMinus aria-hidden size={15} />
                Revoke &amp; Rotate KEK
              </Button>
            </div>
          </Panel>
        </div>
      </section>

      <section aria-label="Household audit log" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">Household Audit Log</h2>
          <SignalBadge tone={auditVerified ? "ok" : "destructive"} size="sm" icon={<History size={14} />}>
            {auditVerified ? "SHA-256 Chain Verified" : "Chain Alert"}
          </SignalBadge>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="md"
            disabled={!canInspectAudit}
            className="min-h-11 rounded-full"
            onClick={() => void runAction((shell) => shell.inspectHouseholdAuditLog())}
          >
            Inspect Audit Log ({vault.auditInspectionCount})
          </Button>
          <Button
            variant="outline"
            size="md"
            disabled={!vaultOpen}
            className="min-h-11 rounded-full"
            onClick={() => void runAction((shell) => shell.sealAuditBatch())}
          >
            Seal Merkle Batch
          </Button>
        </div>

        {vault.auditLogOpen ? (
          <div className="flex flex-col gap-1.5">
            {auditChain.slice(-6).map((entry) => (
              <div
                key={entry.seq}
                className="flex flex-wrap items-center justify-between gap-2 rounded-tile bg-surface-subtle px-3.5 py-2 text-detail"
              >
                <span className="font-semibold text-foreground">
                  #{entry.seq} · {entry.actionCode}
                </span>
                <span className="font-mono text-mark text-muted-foreground">
                  {entry.category} · {entry.entryHashHex.slice(0, 10)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <Alert variant="info">
            Unlock the vault and tap Inspect Audit Log to review immutable household activity.
          </Alert>
        )}
      </section>
    </>
  );
}

export function VaultCircleTab() {
  const { state: vault, can } = useVaultManager();
  const { state: today } = useTodayDigest();
  const vaultCrypto = useCompanionSelector(selectVaultCrypto);
  const runAction = useCompanionAction();

  const seniorLabel = resolvedSeniorLabel(today.seniorName);
  const [itemLabel, setItemLabel] = useState("Utility Portal");
  const [secretDraft, setSecretDraft] = useState("");
  const [rotationDraft, setRotationDraft] = useState("");
  const [shareWithEditor, setShareWithEditor] = useState(true);

  const vaultOpen = vaultGateOpen(vault);
  const canUnlock = can({ type: "unlockVault" }, "PrimaryCaregiver");
  const canLock = can({ type: "lockVault" }, "PrimaryCaregiver");
  const canSave = can(
    {
      type: "savePasswordItem",
      itemId: "login-utility",
      label: itemLabel.trim(),
      secretInput: secretDraft,
      shareWithMember: shareWithEditor && vault.memberActive,
    },
    "PrimaryCaregiver",
  );
  const canRotate = can(
    { type: "rotateFlaggedPassword", secretInput: rotationDraft },
    "PrimaryCaregiver",
  );
  const seniorVaultMode: VaultMode = vaultCrypto.seniorVaultMode;

  return (
    <div data-companion-tab="vault-circle" className="flex flex-col gap-4">
      <section aria-label="E2EE password vault" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">Zero-Knowledge Password Vault</h2>
          <div className="flex items-center gap-2">
            <SignalBadge tone={vault.attestation === "AttestationVerified" ? "ok" : "warn"} size="sm" icon={<ShieldCheck size={14} />}>
              {vault.attestation === "AttestationVerified" ? "Attested" : vault.attestation}
            </SignalBadge>
            <SignalBadge tone={vault.biometricUnlocked ? "signal" : "neutral"} size="sm">
              {vault.biometricUnlocked ? "Unlocked" : "Locked"}
            </SignalBadge>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="prominent"
            size="md"
            disabled={!canUnlock}
            className="min-h-11 rounded-full"
            onClick={() => void runAction((shell) => shell.unlockVault())}
          >
            <Fingerprint aria-hidden size={17} />
            Biometric Unlock
          </Button>
          <Button
            variant="outline"
            size="md"
            disabled={!canLock}
            className="min-h-11 rounded-full"
            onClick={() => void runAction((shell) => shell.lockVault())}
          >
            <Lock aria-hidden size={16} />
            Lock Vault
          </Button>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>Senior tablet password mode ({seniorLabel})</Label>
          <SegmentedControl
            aria-label="Senior vault protection mode"
            size="sm"
            disabled={!vaultOpen}
            value={seniorVaultMode}
            onValueChange={(next) => {
              if (vaultOpen && (next === "SeniorAutofillOnly" || next === "SeniorFull") && next !== seniorVaultMode) {
                void runAction((shell) => shell.setSeniorVaultMode(next));
              }
            }}
            options={[
              { value: "SeniorAutofillOnly", label: "Autofill Only" },
              { value: "SeniorFull", label: "Senior Full" },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2.5 rounded-tile bg-surface-subtle p-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Input
              aria-label="Credential label"
              placeholder="Utility Portal"
              value={itemLabel}
              onChange={(event) => setItemLabel(event.currentTarget.value)}
              className="h-12 text-detail"
            />
            <Input
              aria-label="Credential secret"
              type="password"
              placeholder="Enter password to seal"
              value={secretDraft}
              onChange={(event) => setSecretDraft(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
              <Checkbox
                aria-label="Share with CaregiverEditor"
                checked={shareWithEditor && vault.memberActive}
                disabled={!vault.memberActive}
                onCheckedChange={(checked) => setShareWithEditor(checked === true)}
              />
              <span>Share with CaregiverEditor</span>
            </label>
            <Button
              variant="prominent"
              size="md"
              disabled={!canSave}
              className="min-h-11 rounded-full"
              onClick={() => {
                const payload = secretDraft;
                void runAction((shell) =>
                  shell.saveVaultPassword({
                    itemId: "login-utility",
                    label: itemLabel,
                    secretInput: payload,
                    shareWithMember: shareWithEditor && vault.memberActive,
                  }),
                ).then((exit) => {
                  if (Exit.isSuccess(exit)) setSecretDraft("");
                });
              }}
            >
              <KeyRound aria-hidden size={16} />
              Seal Credential
            </Button>
          </div>
        </div>

        {vault.item.hasItem ? (
          <div className="flex flex-col gap-2.5">
            <VaultItemRow
              kind="password"
              title={vault.item.label}
              subtitle={`Epoch #${vault.item.itemEpoch} · Rev ${vault.item.revision}`}
              needsRotation={vault.item.needsRotation}
              seniorAutofillOnly={seniorVaultMode === "SeniorAutofillOnly"}
              flagSecure={true}
              scopes={[{ label: vault.item.viewableByMember ? "Shared with Editor" : "Primary Only", tone: "lavender" }]}
            />
            {vault.item.needsRotation ? (
              <div className="flex flex-wrap items-center gap-2 rounded-tile bg-warn-soft/45 p-3">
                <Input
                  aria-label="Rotated credential secret"
                  type="password"
                  placeholder="Enter new rotated password"
                  value={rotationDraft}
                  onChange={(event) => setRotationDraft(event.currentTarget.value)}
                  className="h-12 min-w-44 flex-1 text-detail"
                />
                <Button
                  variant="prominent"
                  size="md"
                  disabled={!canRotate}
                  className="min-h-11 rounded-full"
                  onClick={() => {
                    const secret = rotationDraft;
                    void runAction((shell) => shell.rotateFlaggedPassword(secret)).then((exit) => {
                      if (Exit.isSuccess(exit)) setRotationDraft("");
                    });
                  }}
                >
                  Rotate {vault.item.label}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <DocumentVaultSection />
      <ShamirAndCircleSection seniorLabel={seniorLabel} />
    </div>
  );
}
