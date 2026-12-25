// spec/shared/careCircle.md, "Story: Invite and verify members of the senior's care circle"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"; spec/companion/todayDigest.md, "The care plan reads On her own, With her OK or Without waiting, each with its one-line meaning, only on her page"
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Input,
  Label,
  SegmentedControl,
  SignalBadge,
  Switch,
  type SegmentedOption,
} from "@repo/ui";
import { Exit } from "effect";
import { Camera, QrCode, UserPlus, UserX } from "lucide-react";
import { useState } from "react";
import {
  canChangeCarePlanMode,
  carePlanMeaning,
  carePlanName,
  type CarePlanMode,
  type TodayDigest,
} from "../../gen/companion__todayDigest.ts";
import {
  canInviteMember,
  canOfferSeniorPhoto,
  canRequestManagedPlan,
  canRevokeMember,
  canSetScreenControl,
  canSetScreenView,
  personOf,
  roleOf,
  statusOf,
  type ActorRole,
  type CareCircle,
} from "../../gen/shared__careCircle.ts";
import { PRIMARY_ROLES, hashPhotoFile, roleIn } from "../companionTypes.ts";
import {
  useActionFeedback,
  useCareCircleSelector,
  useRemoteControlEnabled,
  useSession,
  useTodayDigestSelector,
} from "../useCompanion.ts";

const selectCircle = (circle: CareCircle) => circle;
const selectToday = (today: TodayDigest) => today;

const PLAN_OPTIONS: SegmentedOption[] = [
  { value: "Independent", label: carePlanName("Independent") },
  { value: "Collaborative", label: carePlanName("Collaborative") },
  { value: "ManagedMemorySupport", label: carePlanName("ManagedMemorySupport") },
];

const INVITE_ROLE_OPTIONS: SegmentedOption[] = [
  { value: "CaregiverEditor", label: "Editor" },
  { value: "FamilyMember", label: "Family" },
  { value: "CareHelper", label: "Helper" },
];

function screenPermissionWords(canView: boolean, canControl: boolean, nameForHer: string): string {
  const possessive = nameForHer === "her" ? "her" : `${nameForHer}'s`;
  if (canView && canControl) return `Can see and control ${possessive} screen`;
  if (canView) return `Can see ${possessive} screen`;
  if (canControl) return `Can control ${possessive} screen`;
  return `Can't see ${possessive} screen`;
}

function ScreenPermissionSwitch({
  id,
  label,
  checked,
  enabled,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly checked: boolean;
  readonly enabled: boolean;
  readonly onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <Label htmlFor={id} className="text-detail font-semibold text-foreground">
        {label}
      </Label>
      <Switch id={id} size="md" checked={checked} disabled={!enabled} onCheckedChange={onChange} />
    </div>
  );
}
function statusBadgeTone(status: string): "ok" | "info" | "neutral" {
  if (status === "ActiveMember") return "ok";
  if (status === "InvitedMember") return "info";
  return "neutral";
}

function statusLabel(status: string): string {
  if (status === "ActiveMember") return "Active";
  if (status === "InvitedMember") return "Invited";
  return "Removed";
}

function InviteQrMatrix({ code }: { readonly code: string }) {
  const cells: readonly { readonly x: number; readonly y: number }[] = [];
  const mutable: { readonly x: number; readonly y: number }[] = [...cells];
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 7; col += 1) {
      const charCode = code.charCodeAt((row * 7 + col) % Math.max(1, code.length)) || 42;
      const isCorner = (row < 2 && col < 2) || (row < 2 && col > 4) || (row > 4 && col < 2);
      if (isCorner || ((charCode + row * 3 + col * 5) % 2 === 0)) {
        mutable.push({ x: col * 10 + 4, y: row * 10 + 4 });
      }
    }
  }
  return (
    <svg
      role="img"
      aria-label={`Invite QR code for ${code}`}
      width="120"
      height="120"
      viewBox="0 0 78 78"
      className="rounded-tile border border-border bg-card p-2 text-foreground"
    >
      {mutable.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x}
          y={cell.y}
          width="8"
          height="8"
          rx="1.5"
          fill="currentColor"
        />
      ))}
    </svg>
  );
}

function CircleModals({
  nameForHer,
  qrInvite,
  onCloseQr,
  revokeTarget,
  onCloseRevoke,
  busy,
  onConfirmRevoke,
}: {
  readonly nameForHer: string;
  readonly qrInvite: { readonly name: string; readonly code: string } | null;
  readonly onCloseQr: () => void;
  readonly revokeTarget: { readonly memberId: string; readonly name: string } | null;
  readonly onCloseRevoke: () => void;
  readonly busy: boolean;
  readonly onConfirmRevoke: (memberId: string) => void;
}) {
  return (
    <>
      <Dialog open={qrInvite !== null} onOpenChange={(open) => { if (!open) onCloseQr(); }}>
        <DialogContent closeLabel="Close invite QR">
          <DialogTitle>Invite QR for {qrInvite?.name ?? ""}</DialogTitle>
          {qrInvite ? (
            <div className="flex flex-col items-center gap-3 py-2">
              <InviteQrMatrix code={qrInvite.code} />
              <p className="m-0 text-control font-bold tracking-wider text-foreground">{qrInvite.code}</p>
              <p className="m-0 text-center text-detail text-muted-foreground">
                Have {qrInvite.name} scan this code or enter it on Grace Companion. {nameForHer} still approves on her tablet.
              </p>
            </div>
          ) : null}
          <DialogActions>
            <Button variant="prominent" size="md" className="min-h-12 rounded-full" onClick={onCloseQr}>
              Done
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>

      <Dialog open={revokeTarget !== null} onOpenChange={(open) => { if (!open) onCloseRevoke(); }}>
        <DialogContent closeLabel="Close revoke confirmation">
          <DialogTitle>Remove {revokeTarget?.name ?? "member"} from circle?</DialogTitle>
          <p className="m-0 text-detail text-muted-foreground">
            They will immediately lose access to calls, screen help, and shared updates for {nameForHer}.
          </p>
          <DialogActions>
            <Button
              variant="destructive"
              size="md"
              loading={busy}
              disabled={busy || revokeTarget === null}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                if (revokeTarget) onConfirmRevoke(revokeTarget.memberId);
              }}
            >
              Confirm Revoke
            </Button>
            <Button variant="outline" size="md" className="min-h-12 rounded-full" onClick={onCloseRevoke}>
              Cancel
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SeniorPhotoOfferSection({
  circle,
  primary,
  nameForHer,
  busy,
  run,
}: {
  readonly circle: CareCircle;
  readonly primary: ActorRole;
  readonly nameForHer: string;
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [seniorPhotoHash, setSeniorPhotoHash] = useState("");
  const [seniorPhotoName, setSeniorPhotoName] = useState("");
  return (
    <div className="flex flex-col gap-2 pt-2">
      <Label htmlFor="offer-senior-photo">Offer a calling photo for {nameForHer}</Label>
      <Input
        id="offer-senior-photo"
        type="file"
        accept="image/*"
        className="block min-h-12 w-full rounded-tile border border-border bg-panel px-3 py-2.5 text-detail text-foreground"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (!file) return;
          setSeniorPhotoName(file.name);
          setSeniorPhotoHash(hashPhotoFile(file));
        }}
      />
      {seniorPhotoName ? <span className="text-detail text-muted-foreground">Selected: {seniorPhotoName}</span> : null}
      <Button
        variant="outline"
        size="md"
        loading={busy}
        disabled={busy || !canOfferSeniorPhoto(circle, seniorPhotoHash.trim(), primary)}
        className="min-h-12 self-start rounded-full text-control font-bold"
        onClick={() => {
          void run((shell) => shell.offerSeniorPhoto(seniorPhotoHash)).then((exit) => {
            if (Exit.isSuccess(exit)) {
              setSeniorPhotoHash("");
              setSeniorPhotoName("");
            }
          });
        }}
      >
        <Camera aria-hidden size={16} />
        Offer photo
      </Button>
      {circle.proposedSeniorPhoto ? (
        <p className="m-0 text-detail text-muted-foreground">
          Waiting for {nameForHer} to approve the offered photo on her tablet.
        </p>
      ) : null}
    </div>
  );
}

export function CircleSection({ seniorLabel }: { readonly seniorLabel: string }) {
  const session = useSession();
  const circle = useCareCircleSelector(selectCircle);
  const today = useTodayDigestSelector(selectToday);
  const remoteControlEnabled = useRemoteControlEnabled();
  const { error, busy, run } = useActionFeedback();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState<ActorRole>("CaregiverEditor");
  const [qrInvite, setQrInvite] = useState<{ readonly name: string; readonly code: string } | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<{ readonly memberId: string; readonly name: string } | null>(null);

  const primary = roleIn(session, "circle", PRIMARY_ROLES);
  const canEditAccess = primary !== undefined && circle.carePlan === "ManagedMemorySupport";
  const nameForHer = seniorLabel || "her";

  const handlePlanChange = (next: string) => {
    if (next !== "Independent" && next !== "Collaborative" && next !== "ManagedMemorySupport") return;
    const nextMode: CarePlanMode = next;
    if (nextMode === today.careMode) return;
    if (nextMode === "ManagedMemorySupport" && today.careMode === "Collaborative" && primary !== undefined && canRequestManagedPlan(circle, primary)) {
      void run((shell) => shell.requestManagedPlan());
      return;
    }
    void run((shell) => shell.changeCarePlan(nextMode));
  };

  const generatedMemberId = inviteName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <section
        aria-label={`How ${nameForHer} gets help`}
        data-care-plan-section="her-page"
        data-story='spec/shared/careCircle.md, "Story: Change care plan mode and vault protection mode with proper authority"'
        data-quint="changeCarePlanMode"
        className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
      >
        <h2 className="m-0 text-body font-bold text-foreground">How {nameForHer} gets help</h2>
        <SegmentedControl
          aria-label="Care plan"
          size="sm"
          value={today.careMode}
          onValueChange={handlePlanChange}
          options={PLAN_OPTIONS}
        />
        <p className="m-0 text-detail text-muted-foreground">{carePlanMeaning(today.careMode)}</p>
        {primary !== undefined && today.careMode === "Independent" && !canChangeCarePlanMode(today, "Collaborative", primary) ? (
          <p className="m-0 text-detail text-muted-foreground">Only she can change this while On her own.</p>
        ) : null}
        {circle.managedPlanRequested ? (
          <Alert variant="info">Waiting for {nameForHer} to say yes to Without waiting on her tablet.</Alert>
        ) : null}
      </section>

      <section
        aria-label="Care Circle"
        data-story={'spec/shared/careCircle.md, "Story: Invite and verify members of the senior\'s care circle"'}
        className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">About {nameForHer}</h2>
          {primary !== undefined ? (
            <Button
              variant={inviteOpen ? "outline" : "prominent"}
              size="sm"
              data-story={'spec/shared/careCircle.md, "Story: Invite and verify members of the senior\'s care circle"'}
              data-quint="mayInviteRole"
              className="min-h-11 rounded-full"
              onClick={() => setInviteOpen((open) => !open)}
            >
              <UserPlus aria-hidden size={16} />
              {inviteOpen ? "Close" : "Invite someone"}
            </Button>
          ) : null}
        </div>

        {inviteOpen && primary !== undefined ? (
          <div className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="circle-invite-name">Name</Label>
              <Input
                id="circle-invite-name"
                placeholder="David"
                value={inviteName}
                onChange={(event) => setInviteName(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <SegmentedControl
              aria-label="Role"
              size="sm"
              value={inviteRole}
              onValueChange={(next) => {
                if (next === "CaregiverEditor" || next === "FamilyMember" || next === "CareHelper") setInviteRole(next);
              }}
              options={INVITE_ROLE_OPTIONS}
            />
            <Button
              variant="prominent"
              size="md"
              loading={busy}
              disabled={busy || !canInviteMember(circle, generatedMemberId, inviteName.trim(), inviteRole, primary)}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                const invitedDisplay = inviteName.trim();
                const code = `JOIN-${generatedMemberId.slice(0, 6).toUpperCase()}`;
                void run((shell) =>
                  shell.inviteCircleMember({
                    memberId: generatedMemberId,
                    name: invitedDisplay,
                    role: inviteRole,
                  }),
                ).then((exit) => {
                  if (Exit.isSuccess(exit)) {
                    setInviteName("");
                    setInviteOpen(false);
                    setQrInvite({ name: invitedDisplay, code });
                  }
                });
              }}
            >
              Send invite
            </Button>
          </div>
        ) : null}

        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {circle.knownIds.map((memberId) => {
            const person = personOf(circle, memberId);
            const role = roleOf(circle, memberId);
            const status = statusOf(circle, memberId);
            const canRevoke = primary !== undefined && canRevokeMember(circle, memberId, primary);
            const displayName = person.name || memberId;
            return (
              <li
                key={memberId}
                className="flex flex-col gap-2 rounded-row border border-border bg-panel px-4 py-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-control font-bold text-foreground">{displayName}</span>
                    <SignalBadge tone={statusBadgeTone(status)} size="sm">
                      {statusLabel(status)}
                    </SignalBadge>
                  </div>
                  <div className="flex items-center gap-2">
                    {status === "InvitedMember" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 rounded-full"
                        onClick={() => setQrInvite({ name: displayName, code: `JOIN-${memberId.slice(0, 6).toUpperCase()}` })}
                      >
                        <QrCode aria-hidden size={15} />
                        Invite QR
                      </Button>
                    ) : null}
                    {canRevoke ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 rounded-full border-destructive/35 text-destructive"
                        onClick={() => setRevokeTarget({ memberId, name: displayName })}
                      >
                        <UserX aria-hidden size={15} />
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                </div>
                {role !== "SeniorOwner" && remoteControlEnabled ? (
                  <div
                    className="flex flex-col gap-2 text-detail text-muted-foreground"
                    data-story='spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"'
                  >
                    <span>
                      {screenPermissionWords(person.canViewScreen, person.canControlScreen, nameForHer)}
                      {!canEditAccess ? " · she sets this" : ""}
                    </span>
                    {canEditAccess && primary !== undefined && status !== "RevokedMember" && role !== "ConciergeAgent" ? (
                      <div className="flex flex-col gap-1" role="group" aria-label={`Screen permissions for ${displayName}`}>
                        <ScreenPermissionSwitch
                          id={`screen-view-${memberId}`}
                          label="Can see screen"
                          checked={person.canViewScreen}
                          enabled={!busy && canSetScreenView(circle, memberId, !person.canViewScreen, primary)}
                          onChange={(next) => void run((shell) => shell.setMemberScreenView(memberId, next))}
                        />
                        <ScreenPermissionSwitch
                          id={`screen-control-${memberId}`}
                          label="Can control screen"
                          checked={person.canControlScreen}
                          enabled={!busy && canSetScreenControl(circle, memberId, !person.canControlScreen, primary)}
                          onChange={(next) => void run((shell) => shell.setMemberScreenControl(memberId, next))}
                        />
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        {primary !== undefined ? (
          <SeniorPhotoOfferSection
            circle={circle}
            primary={primary}
            nameForHer={nameForHer}
            busy={busy}
            run={run}
          />
        ) : null}
      </section>

      <CircleModals
        nameForHer={nameForHer}
        qrInvite={qrInvite}
        onCloseQr={() => setQrInvite(null)}
        revokeTarget={revokeTarget}
        onCloseRevoke={() => setRevokeTarget(null)}
        busy={busy}
        onConfirmRevoke={(memberId) => {
          void run((shell) => shell.revokeCircleMember(memberId)).then((exit) => {
            if (Exit.isSuccess(exit)) setRevokeTarget(null);
          });
        }}
      />
    </div>
  );
}
