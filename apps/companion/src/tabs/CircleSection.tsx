// spec/shared/careCircle.md, "Story: Invite and verify members of the senior's care circle"; spec/shared/careCircle.md, "Story: Choose who can call me and see my screen"; spec/companion/todayDigest.md, "The care plan reads Independent, Together or Managed, each with its one-line meaning, only on her page"
import {
  Alert,
  Button,
  Input,
  Label,
  SegmentedControl,
  SignalBadge,
  type SegmentedOption,
} from "@repo/ui";
import { Exit } from "effect";
import { Camera, UserPlus, UserX } from "lucide-react";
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
  canSetAccess,
  maySetAccess,
  personOf,
  roleOf,
  statusOf,
  type Access,
  type ActorRole,
  type CareCircle,
} from "../../gen/shared__careCircle.ts";
import { PRIMARY_ROLES, roleIn } from "../companionTypes.ts";
import {
  useActionFeedback,
  useCareCircleSelector,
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

const ACCESS_OPTIONS: SegmentedOption[] = [
  { value: "CallOnly", label: "Call only" },
  { value: "SeeScreen", label: "See screen" },
  { value: "HelpOnScreen", label: "Help on screen" },
];

function companionAccessWords(access: Access, nameForHer: string): string {
  const possessive = nameForHer === "her" ? "her" : `${nameForHer}'s`;
  switch (access) {
    case "CallOnly":
      return `Can call ${nameForHer}`;
    case "SeeScreen":
      return `Can see ${possessive} screen`;
    case "HelpOnScreen":
      return `Can help on ${possessive} screen (after Face ID)`;
  }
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

export function CircleSection({ seniorLabel }: { readonly seniorLabel: string }) {
  const session = useSession();
  const circle = useCareCircleSelector(selectCircle);
  const today = useTodayDigestSelector(selectToday);
  const { error, run } = useActionFeedback();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState<ActorRole>("CaregiverEditor");
  const [seniorPhotoHash, setSeniorPhotoHash] = useState("");

  const primary = roleIn(session, "circle", PRIMARY_ROLES);
  const nameForHer = seniorLabel || "her";
  const canEditAccess = primary !== undefined && maySetAccess(circle, primary);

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
          <p className="m-0 text-detail text-muted-foreground">Only she can change this while Independent.</p>
        ) : null}
        {circle.managedPlanRequested ? (
          <Alert variant="info">Waiting for {nameForHer} to say yes to Managed on her tablet.</Alert>
        ) : null}
      </section>

      <section
        aria-label={`About ${nameForHer}`}
        className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">About {nameForHer}</h2>
          {primary !== undefined ? (
            <Button
              variant={inviteOpen ? "outline" : "prominent"}
              size="sm"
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
              disabled={!canInviteMember(circle, generatedMemberId, inviteName.trim(), inviteRole, primary)}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                void run((shell) =>
                  shell.inviteCircleMember({
                    memberId: generatedMemberId,
                    name: inviteName.trim(),
                    role: inviteRole,
                  }),
                ).then((exit) => {
                  if (Exit.isSuccess(exit)) {
                    setInviteName("");
                    setInviteOpen(false);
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
            return (
              <li
                key={memberId}
                className="flex flex-col gap-2 rounded-row border border-border bg-panel px-4 py-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-control font-bold text-foreground">{person.name || memberId}</span>
                    <SignalBadge tone={statusBadgeTone(status)} size="sm">
                      {statusLabel(status)}
                    </SignalBadge>
                  </div>
                  {canRevoke ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-11 rounded-full border-destructive/35 text-destructive"
                      onClick={() => void run((shell) => shell.revokeCircleMember(memberId))}
                    >
                      <UserX aria-hidden size={15} />
                      Revoke
                    </Button>
                  ) : null}
                </div>
                {role !== "SeniorOwner" ? (
                  <div className="flex flex-col gap-2 text-detail text-muted-foreground">
                    <span>
                      {companionAccessWords(person.access, nameForHer)}
                      {!canEditAccess ? " · she sets this" : ""}
                    </span>
                    <span>Benefits: {person.benefitsAccess ? "Can manage" : "Not granted"}</span>
                    {canEditAccess && primary !== undefined && status !== "RevokedMember" && role !== "ConciergeAgent" ? (
                      <SegmentedControl
                        aria-label={`Screen access for ${person.name || memberId}`}
                        size="sm"
                        value={person.access}
                        onValueChange={(next) => {
                          if (next !== "CallOnly" && next !== "SeeScreen" && next !== "HelpOnScreen") return;
                          const level: Access = next;
                          if (canSetAccess(circle, memberId, level, primary)) {
                            void run((shell) => shell.setMemberAccess(memberId, level));
                          }
                        }}
                        options={ACCESS_OPTIONS}
                      />
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        {primary !== undefined ? (
          <div className="flex flex-col gap-2 pt-2">
            <Label htmlFor="offer-senior-photo">Offer a calling photo for {nameForHer}</Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="offer-senior-photo"
                placeholder="Photo reference"
                value={seniorPhotoHash}
                onChange={(event) => setSeniorPhotoHash(event.currentTarget.value)}
                className="h-12 flex-1 text-detail"
              />
              <Button
                variant="outline"
                size="md"
                disabled={!canOfferSeniorPhoto(circle, seniorPhotoHash.trim(), primary)}
                className="min-h-12 rounded-full text-control font-bold"
                onClick={() => {
                  void run((shell) => shell.offerSeniorPhoto(seniorPhotoHash)).then((exit) => {
                    if (Exit.isSuccess(exit)) setSeniorPhotoHash("");
                  });
                }}
              >
                <Camera aria-hidden size={16} />
                Offer photo
              </Button>
            </div>
            {circle.proposedSeniorPhoto ? (
              <p className="m-0 text-detail text-muted-foreground">
                Waiting for {nameForHer} to approve the offered photo on her tablet.
              </p>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
