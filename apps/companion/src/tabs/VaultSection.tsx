// spec/companion/vaultManager.md, "Story: Gate all vault operations on biometrics and device attestation while isolating raw secrets"
import {
  Alert,
  Button,
  Checkbox,
  Input,
  Label,
  SecretField,
  VaultItemRow,
  type SecretFieldHandle,
  type SecretFieldLabels,
} from "@repo/ui";
import { KeyRound } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { CompanionVaultManager } from "../../gen/companion__vaultManager.ts";
import { shallowEqual, useActionFeedback, useVaultManagerSelector } from "../useCompanion.ts";

const selectPasswordSection = (vault: CompanionVaultManager) => ({
  memberActive: vault.memberActive,
  item: vault.item,
});

const SAVE_SECRET_LABELS: Partial<SecretFieldLabels> = {
  placeholder: "Enter password",
};

const ROTATE_SECRET_LABELS: Partial<SecretFieldLabels> = {
  placeholder: "Enter new password",
  send: "Update Password",
};

export function VaultSection() {
  const { memberActive, item } = useVaultManagerSelector(selectPasswordSection, shallowEqual);
  const { error, run } = useActionFeedback();

  const saveSecretRef = useRef<SecretFieldHandle>(null);
  const [itemLabel, setItemLabel] = useState("");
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

      <div className="flex flex-col gap-3 rounded-tile bg-surface-subtle p-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="vault-item-label">Account name</Label>
          <Input
            id="vault-item-label"
            placeholder="Website or account"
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
