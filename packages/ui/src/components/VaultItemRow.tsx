import type { ComponentProps } from "react";
import { FileText, KeyRound, Lock, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { cn, withKeys } from "../lib/cn.ts";
import { Button } from "./Button.tsx";
import { SignalBadge, type SignalBadgeTone } from "./SignalBadge.tsx";

export type VaultItemKind = "password" | "document";

export type VaultScopeBadge = {
  /** Short sharing or visibility scope label, such as `"Caregiver Only"` or `"Agent Context"`. */
  readonly label: string;
  /** Semantic tone for the scope badge; defaults to `"neutral"`. */
  readonly tone?: SignalBadgeTone;
};

export type VaultItemRowProps = Omit<ComponentProps<"div">, "title" | "children"> & {
  /** Whether this row displays a zero-knowledge password entry or a scoped household document. */
  kind: VaultItemKind;
  /** Non-secret item label, never a plaintext credential. */
  title: string;
  /** Optional non-secret metadata line such as username, vault epoch, or document category. */
  subtitle?: string;
  /** Explicit sharing and visibility scope pills for this vault item. */
  scopes?: readonly VaultScopeBadge[];
  /** Flags a credential previously viewable by a revoked member that requires external rotation. */
  needsRotation?: boolean;
  /** Indicates anti-scam `SeniorAutofillOnly` mode where the senior autofills without plaintext reveal. */
  seniorAutofillOnly?: boolean;
  /** Indicates hardware `FLAG_SECURE` screen-capture protection on this entry. */
  flagSecure?: boolean;
  /** Indicates a scanned document quarantined away from OCR/RAG due to a detected secret leak. */
  quarantined?: boolean;
  /** Optional trailing action button label, such as `"Rotate"` or `"Scopes"`. */
  actionLabel?: string;
  /** Called when the trailing action button is activated. */
  onAction?: () => void;
};

/**
 * Zero-knowledge password or scoped document row for the Vault & Circle screen.
 * Displays non-secret metadata, explicit sharing scope badges, `needsRotation` alerts,
 * `SeniorAutofillOnly` anti-scam badges, `FLAG_SECURE` protection indicators, and secret quarantine states.
 * @model spec/companion/vaultManager.md
 * @design packages/design-system/design.md#windows
 */
export function VaultItemRow({
  kind,
  title,
  subtitle,
  scopes = [],
  needsRotation = false,
  seniorAutofillOnly = false,
  flagSecure = false,
  quarantined = false,
  actionLabel,
  onAction,
  className,
  ...props
}: VaultItemRowProps) {
  const Icon = kind === "password" ? KeyRound : FileText;
  const iconTone = quarantined
    ? "bg-destructive-soft text-destructive"
    : kind === "password"
      ? "bg-lavender-soft text-primary"
      : "bg-info-soft text-info";

  return (
    <div
      className={cn(
        "box-border flex flex-wrap items-center gap-4 rounded-row border px-4 py-3.5 font-sans text-foreground",
        quarantined
          ? "border-destructive/35 bg-destructive-soft/45"
          : needsRotation
            ? "border-warn/40 bg-warn-soft/45"
            : "border-border bg-panel",
        className,
      )}
      {...props}
    >
      <span aria-hidden className={cn("flex size-12 shrink-0 items-center justify-center rounded-tile", iconTone)}>
        <Icon size={22} strokeWidth={2.2} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="truncate text-control leading-6 font-bold text-foreground">{title}</div>
        {subtitle ? <div className="mt-0.5 truncate text-detail leading-5 font-medium text-muted-foreground">{subtitle}</div> : null}
        {(needsRotation || quarantined || seniorAutofillOnly || flagSecure || scopes.length > 0) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {needsRotation ? (
              <SignalBadge tone="warn" size="sm" icon={<RefreshCw size={13} strokeWidth={2.2} />}>
                Needs rotation
              </SignalBadge>
            ) : null}
            {quarantined ? (
              <SignalBadge tone="destructive" size="sm" icon={<ShieldAlert size={13} strokeWidth={2.2} />}>
                Quarantined secret
              </SignalBadge>
            ) : null}
            {seniorAutofillOnly ? (
              <SignalBadge tone="info" size="sm" icon={<ShieldCheck size={13} strokeWidth={2.2} />}>
                SeniorAutofillOnly
              </SignalBadge>
            ) : null}
            {flagSecure ? (
              <SignalBadge tone="lavender" size="sm" icon={<Lock size={13} strokeWidth={2.2} />}>
                FLAG_SECURE
              </SignalBadge>
            ) : null}
            {withKeys(scopes, (scope) => scope.label).map(({ item, key }) => (
              <SignalBadge key={key} tone={item.tone ?? "neutral"} size="sm">
                {item.label}
              </SignalBadge>
            ))}
          </div>
        )}
      </div>

      {actionLabel && onAction ? (
        <Button
          variant={needsRotation || quarantined ? "prominent" : "outline"}
          aria-label={`${actionLabel} ${title}`}
          onClick={onAction}
          className="min-h-11 shrink-0 rounded-full px-4 text-detail font-bold"
        >
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}
