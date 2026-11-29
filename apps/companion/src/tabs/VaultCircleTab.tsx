// spec/companion/vaultManager.md, "Story: Gate all vault operations on biometrics and device attestation while isolating raw secrets"; spec/companion/vaultManager.md, "Story: Scan, verify and configure 5-scope document sharing and inspect the household audit log"
import {
  Alert,
  Button,
  Checkbox,
  Input,
  Label,
  Panel,
  SecretField,
  SegmentedControl,
  SignalBadge,
  VaultItemRow,
  type SecretFieldHandle,
  type SecretFieldLabels,
  type SegmentedOption,
} from "@repo/ui";
import {
  ChevronDown,
  ChevronUp,
  FileCheck2,
  Fingerprint,
  History,
  KeyRound,
  Lock,
  ShieldCheck,
  UserMinus,
} from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import {
  canInspectAuditLog,
  canLockVault,
  canRevokeMemberAccess,
  canScanDocument,
  canUnlockVault,
  canUpdateDocumentScopes,
  canVerifyScannedDocument,
  vaultGateOpen,
  type OcrStatus,
} from "../../gen/companion__vaultManager.ts";
import {
  resolvedSeniorLabel,
  type CompanionSnapshot,
  type CompanionVaultManager,
  type DocVisibility,
  type TodayDigest,
} from "../companion.vibe";
import { formatAuditAction } from "../companionTypes.ts";
import {
  shallowEqual,
  useActionFeedback,
  useCompanionSelector,
  useTodayDigestSelector,
  useVaultManagerSelector,
} from "../useCompanion.ts";

const selectSeniorName = (today: TodayDigest) => today.seniorName;
const selectSeniorVaultMode = (snapshot: CompanionSnapshot) => snapshot.vaultCrypto.seniorVaultMode;
const selectRecovery = (snapshot: CompanionSnapshot) => ({
  recoveryPhase: snapshot.vaultCrypto.recoveryPhase,
  recoveryElapsedHours: snapshot.vaultCrypto.recoveryElapsedHours,
});
const selectAuditLog = (snapshot: CompanionSnapshot) => ({
  auditChain: snapshot.auditChain,
  auditVerified: snapshot.auditVerified,
});

const selectVaultGate = (vault: CompanionVaultManager) => ({
  attestation: vault.attestation,
  biometricUnlocked: vault.biometricUnlocked,
  vaultOpen: vaultGateOpen(vault),
  canUnlock: canUnlockVault(vault, "PrimaryCaregiver"),
  canLock: canLockVault(vault, "PrimaryCaregiver"),
});

const selectPasswordSection = (vault: CompanionVaultManager) => ({
  memberActive: vault.memberActive,
  item: vault.item,
});

const selectDocumentSection = (vault: CompanionVaultManager) => ({
  doc: vault.doc,
  canScanClean: canScanDocument(vault, "doc-insurance-1", "ExtractedUnverified", "PrimaryCaregiver"),
  canVerify: canVerifyScannedDocument(vault, "PrimaryCaregiver"),
  canToggleVisibility: canUpdateDocumentScopes(
    vault,
    vault.doc.visibility === "SeniorAndCaregiver" ? "CaregiverOnly" : "SeniorAndCaregiver",
    vault.doc.agentContextAllowed,
    vault.doc.externalCallShareable,
    vault.doc.highSensitivityRequired,
    "PrimaryCaregiver",
  ),
  canToggleAgent: canUpdateDocumentScopes(
    vault,
    vault.doc.visibility,
    !vault.doc.agentContextAllowed,
    !vault.doc.agentContextAllowed ? vault.doc.externalCallShareable : false,
    vault.doc.highSensitivityRequired,
    "PrimaryCaregiver",
  ),
  canToggleExternalCall: canUpdateDocumentScopes(
    vault,
    vault.doc.visibility,
    vault.doc.agentContextAllowed,
    !vault.doc.externalCallShareable,
    vault.doc.highSensitivityRequired,
    "PrimaryCaregiver",
  ),
  canToggleHighSensitivity: canUpdateDocumentScopes(
    vault,
    vault.doc.visibility,
    vault.doc.agentContextAllowed,
    vault.doc.externalCallShareable,
    !vault.doc.highSensitivityRequired,
    "PrimaryCaregiver",
  ),
});

const selectCircleAndAudit = (vault: CompanionVaultManager) => ({
  memberActive: vault.memberActive,
  auditLogOpen: vault.auditLogOpen,
  canRevoke: canRevokeMemberAccess(vault, "PrimaryCaregiver"),
  canInspectAudit: canInspectAuditLog(vault, "PrimaryCaregiver"),
});

const VAULT_MODE_OPTIONS: SegmentedOption[] = [
  { value: "SeniorAutofillOnly", label: "Autofill Only" },
  { value: "SeniorFull", label: "Full Access" },
];

const SAVE_SECRET_LABELS: Partial<SecretFieldLabels> = {
  placeholder: "Enter password",
};

const ROTATE_SECRET_LABELS: Partial<SecretFieldLabels> = {
  placeholder: "Enter new password",
  send: "Update Password",
};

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

function recoveryStatusLabel(phase: CompanionSnapshot["vaultCrypto"]["recoveryPhase"], elapsedHours: number): string {
  switch (phase) {
    case "RecoveryPending72h":
      return `In progress (${elapsedHours}h of 72h)`;
    case "RecoveryVetoed":
      return "Cancelled";
    case "RecoveryCompleted":
      return "Completed";
    case "RecoveryIdle":
      return "Ready";
  }
}

function auditCategoryLabel(category: string): string {
  switch (category) {
    case "Auth":
      return "Account";
    case "Vault":
      return "Vault";
    case "Emergency":
      return "Emergency";
    case "BreakGlass":
      return "Medical info";
    case "RemoteControl":
      return "Screen help";
    default:
      return "Activity";
  }
}

function DocumentVaultSection({ seniorLabel }: { readonly seniorLabel: string }) {
  const {
    doc,
    canScanClean,
    canVerify,
    canToggleVisibility,
    canToggleAgent,
    canToggleExternalCall,
    canToggleHighSensitivity,
  } = useVaultManagerSelector(selectDocumentSection, shallowEqual);
  const { error, run } = useActionFeedback();

  const updateScope = (
    visibility: DocVisibility,
    allowAgent: boolean,
    allowExternalCall: boolean,
    requireHighSensitivity: boolean,
  ) => {
    void run((shell) =>
      shell.updateVaultDocScopes({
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
          disabled={!canScanClean}
          className="min-h-11 rounded-full"
          onClick={() =>
            void run((shell) =>
              shell.scanVaultDocument("doc-insurance-1", "Medicare Supplement Card Member Group 88412"),
            )
          }
        >
          <FileCheck2 aria-hidden size={16} />
          Scan Insurance Card
        </Button>
        {canVerify ? (
          <Button
            variant="prominent"
            size="md"
            className="min-h-11 rounded-full"
            onClick={() => void run((shell) => shell.verifyVaultDocument())}
          >
            Confirm Details
          </Button>
        ) : null}
      </div>

      {doc.ocrStatus !== "DocNone" ? (
        <div className="flex flex-col gap-3">
          <VaultItemRow
            kind="document"
            title={doc.ocrStatus === "QuarantinedSecret" ? "Held-Back Document" : "Insurance Card"}
            subtitle={docStatusLabel(doc.ocrStatus)}
            quarantined={doc.ocrStatus === "QuarantinedSecret"}
          />
          <div className="grid grid-cols-1 gap-2 rounded-tile bg-surface-subtle p-3.5 sm:grid-cols-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
              <Checkbox
                aria-label={`Share document with ${seniorLabel}`}
                checked={doc.visibility === "SeniorAndCaregiver"}
                disabled={!canToggleVisibility}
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
                disabled={!canToggleAgent}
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
                disabled={!canToggleExternalCall}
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
                disabled={!canToggleHighSensitivity}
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

function CareCircleAndActivitySection({ seniorLabel }: { readonly seniorLabel: string }) {
  const { memberActive, auditLogOpen, canRevoke, canInspectAudit } = useVaultManagerSelector(
    selectCircleAndAudit,
    shallowEqual,
  );
  const { recoveryPhase, recoveryElapsedHours } = useCompanionSelector(selectRecovery, shallowEqual);
  const { auditChain, auditVerified } = useCompanionSelector(selectAuditLog, shallowEqual);
  const { error, run } = useActionFeedback();
  const [recoveryOpen, setRecoveryOpen] = useState(false);

  const canInitiateRecovery = recoveryPhase === "RecoveryIdle" || recoveryPhase === "RecoveryVetoed";
  const recoveryPending = recoveryPhase === "RecoveryPending72h";
  const recentAuditEntries = useMemo(() => auditChain.slice(-6), [auditChain]);

  return (
    <>
      <section aria-label="Care circle" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <h2 className="m-0 text-body font-bold text-foreground">Care Circle</h2>

        {error ? <Alert variant="caution">{error}</Alert> : null}

        <div className="flex flex-col gap-2">
          <Panel variant="tinted" className="flex items-center justify-between rounded-tile px-4 py-3">
            <span className="text-control font-bold text-foreground">{seniorLabel}</span>
            <SignalBadge tone="ok" size="sm">Owner</SignalBadge>
          </Panel>
          <Panel variant="tinted" className="flex items-center justify-between rounded-tile px-4 py-3">
            <span className="text-control font-bold text-foreground">Primary Caregiver</span>
            <SignalBadge tone="ok" size="sm">Active</SignalBadge>
          </Panel>
          <Panel variant="tinted" className="flex flex-wrap items-center justify-between gap-2 rounded-tile px-4 py-3">
            <span className="text-control font-bold text-foreground">Caregiver</span>
            <div className="flex items-center gap-2">
              <SignalBadge tone={memberActive ? "ok" : "destructive"} size="sm">
                {memberActive ? "Active" : "Removed"}
              </SignalBadge>
              {memberActive ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!canRevoke}
                  className="min-h-11 rounded-full border-destructive/35 text-destructive"
                  onClick={() => void run((shell) => shell.revokeCareCircleMember())}
                >
                  <UserMinus aria-hidden size={15} />
                  Remove Access
                </Button>
              ) : null}
            </div>
          </Panel>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 self-start rounded-full"
            onClick={() => setRecoveryOpen((open) => !open)}
          >
            {recoveryOpen ? <ChevronUp aria-hidden size={15} /> : <ChevronDown aria-hidden size={15} />}
            Account Recovery (72h)
          </Button>
          {recoveryOpen ? (
            <div className="flex flex-col gap-2.5 rounded-tile bg-surface-subtle p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-detail font-semibold text-foreground">Recovery status</span>
                <SignalBadge
                  tone={recoveryPending ? "warn" : recoveryPhase === "RecoveryVetoed" ? "ok" : "neutral"}
                  size="sm"
                >
                  {recoveryStatusLabel(recoveryPhase, recoveryElapsedHours)}
                </SignalBadge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="md"
                  disabled={!canInitiateRecovery}
                  className="min-h-11 rounded-full"
                  onClick={() => void run((shell) => shell.initiateShamirRecovery())}
                >
                  Start 72-Hour Recovery
                </Button>
                {recoveryPending ? (
                  <Button
                    variant="destructive"
                    size="md"
                    className="min-h-11 rounded-full"
                    onClick={() => void run((shell) => shell.vetoShamirRecovery())}
                  >
                    Cancel Recovery
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section aria-label="Activity log" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">Activity Log</h2>
          <SignalBadge tone={auditVerified ? "ok" : "destructive"} size="sm" icon={<History size={14} />}>
            {auditVerified ? "Verified" : "Check needed"}
          </SignalBadge>
        </div>

        <Button
          variant="outline"
          size="md"
          disabled={!canInspectAudit}
          className="min-h-11 self-start rounded-full"
          onClick={() => void run((shell) => shell.inspectHouseholdAuditLog())}
        >
          View Activity Log
        </Button>

        {auditLogOpen ? (
          <div className="flex flex-col gap-1.5">
            {recentAuditEntries.map((entry) => (
              <div
                key={entry.seq}
                className="flex flex-wrap items-center justify-between gap-2 rounded-tile bg-surface-subtle px-3.5 py-2 text-detail"
              >
                <span className="font-semibold text-foreground">{formatAuditAction(entry.actionCode)}</span>
                <span className="text-mark text-muted-foreground">{auditCategoryLabel(entry.category)}</span>
              </div>
            ))}
          </div>
        ) : null}
      </section>
    </>
  );
}

function SharedPasswordsSection({ seniorLabel }: { readonly seniorLabel: string }) {
  const { memberActive, item } = useVaultManagerSelector(selectPasswordSection, shallowEqual);
  const seniorVaultMode = useCompanionSelector(selectSeniorVaultMode);
  const { error, run } = useActionFeedback();

  const vaultModeLabelId = useId();
  const saveSecretRef = useRef<SecretFieldHandle>(null);
  const [itemLabel, setItemLabel] = useState("Utility Portal");
  const [saveSecretFilled, setSaveSecretFilled] = useState(false);
  const [shareWithCaregiver, setShareWithCaregiver] = useState(true);

  const canSaveNow = itemLabel.trim() !== "" && saveSecretFilled;
  const itemScopes = useMemo(
    () => [{ label: item.viewableByMember ? "Shared with caregiver" : "Primary only", tone: "lavender" as const }],
    [item.viewableByMember],
  );

  const handleSaveSecret = (secret: string) => {
    void run((shell) =>
      shell.saveVaultPassword({
        itemId: "login-utility",
        label: itemLabel,
        secretInput: secret,
        shareWithMember: shareWithCaregiver && memberActive,
      }),
    );
  };

  const handleRotateSecret = (secret: string) => {
    void run((shell) => shell.rotateFlaggedPassword(secret));
  };

  return (
    <section aria-label="Shared passwords" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <h2 className="m-0 text-body font-bold text-foreground">Shared Passwords</h2>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      <div className="flex flex-col gap-1.5">
        <Label id={vaultModeLabelId}>{seniorLabel}&rsquo;s tablet password access</Label>
        <SegmentedControl
          aria-labelledby={vaultModeLabelId}
          size="sm"
          value={seniorVaultMode}
          onValueChange={(next) => {
            if ((next === "SeniorAutofillOnly" || next === "SeniorFull") && next !== seniorVaultMode) {
              void run((shell) => shell.setSeniorVaultMode(next));
            }
          }}
          options={VAULT_MODE_OPTIONS}
        />
      </div>

      <div className="flex flex-col gap-3 rounded-tile bg-surface-subtle p-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="vault-item-label">Account name</Label>
          <Input
            id="vault-item-label"
            placeholder="Utility Portal"
            value={itemLabel}
            onChange={(event) => setItemLabel(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="vault-item-secret">Password</Label>
          <SecretField
            id="vault-item-secret"
            label="Password"
            send={false}
            handle={saveSecretRef}
            labels={SAVE_SECRET_LABELS}
            onFilledChange={setSaveSecretFilled}
            onSubmit={handleSaveSecret}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
            <Checkbox
              aria-label="Share with Caregiver"
              checked={shareWithCaregiver && memberActive}
              disabled={!memberActive}
              onCheckedChange={(checked) => setShareWithCaregiver(checked === true)}
            />
            <span>Share with Caregiver</span>
          </label>
          <Button
            variant="prominent"
            size="md"
            disabled={!canSaveNow}
            className="min-h-11 rounded-full"
            onClick={() => saveSecretRef.current?.submit()}
          >
            <KeyRound aria-hidden size={16} />
            Save Password
          </Button>
        </div>
      </div>

      {item.hasItem ? (
        <div className="flex flex-col gap-2.5">
          <VaultItemRow
            kind="password"
            title={item.label}
            subtitle={item.viewableByMember ? "Shared with caregiver" : "Primary caregiver only"}
            needsRotation={item.needsRotation}
            seniorAutofillOnly={seniorVaultMode === "SeniorAutofillOnly"}
            scopes={itemScopes}
          />
          {item.needsRotation ? (
            <div className="flex flex-col gap-2 rounded-tile bg-warn-soft/45 p-3">
              <Label htmlFor="vault-rotate-secret">New password for {item.label}</Label>
              <SecretField
                id="vault-rotate-secret"
                label={`New password for ${item.label}`}
                send={true}
                labels={ROTATE_SECRET_LABELS}
                onSubmit={handleRotateSecret}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function VaultCircleTab() {
  const { attestation, vaultOpen, canUnlock, canLock } = useVaultManagerSelector(selectVaultGate, shallowEqual);
  const seniorName = useTodayDigestSelector(selectSeniorName);
  const { error, run } = useActionFeedback();

  const seniorLabel = resolvedSeniorLabel(seniorName);

  if (!vaultOpen) {
    return (
      <div data-companion-tab="vault-circle" className="flex flex-col gap-4">
        {error ? <Alert variant="caution">{error}</Alert> : null}

        <section aria-label="Unlock household vault" className="flex flex-col gap-4 rounded-card border border-border bg-card p-6 shadow-float">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-body font-bold text-foreground">Household Vault</h2>
            <SignalBadge tone={attestation === "AttestationVerified" ? "ok" : "warn"} size="sm" icon={<ShieldCheck size={14} />}>
              {attestation === "AttestationVerified" ? "Device Verified" : "Needs Verification"}
            </SignalBadge>
          </div>
          <div className="flex flex-wrap gap-2">
            {attestation !== "AttestationVerified" ? (
              <Button
                variant="outline"
                size="md"
                className="min-h-12 rounded-full"
                onClick={() => void run((shell) => shell.verifyVaultAttestation())}
              >
                <ShieldCheck aria-hidden size={18} />
                Verify Device
              </Button>
            ) : null}
            <Button
              variant="prominent"
              size="md"
              disabled={!canUnlock}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => void run((shell) => shell.unlockVault())}
            >
              <Fingerprint aria-hidden size={18} />
              Unlock Vault
            </Button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div data-companion-tab="vault-circle" className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <div className="flex items-center justify-between gap-2 rounded-card border border-border bg-card px-5 py-3 shadow-float">
        <SignalBadge tone="signal" size="sm" dot>
          Unlocked
        </SignalBadge>
        <Button
          variant="outline"
          size="sm"
          disabled={!canLock}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.lockVault())}
        >
          <Lock aria-hidden size={15} />
          Lock
        </Button>
      </div>

      <SharedPasswordsSection seniorLabel={seniorLabel} />
      <DocumentVaultSection seniorLabel={seniorLabel} />
      <CareCircleAndActivitySection seniorLabel={seniorLabel} />
    </div>
  );
}
