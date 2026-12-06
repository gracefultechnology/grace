// spec/companion/vaultManager.md, "Story: Choose who sees each of Margaret's documents and whether Grace may use it"; spec/companion/vaultManager.md, "Story: Read what happened in the household"; spec/companion/index.md, "Story: Join Margaret's circle"; spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"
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
  type SegmentedOption,
} from "@repo/ui";
import { Exit } from "effect";
import { Camera, Fingerprint, HeartHandshake, Lock, Pencil, Send, Smartphone, Trash2 } from "lucide-react";
import { useState } from "react";
import type { CompanionPairing } from "../../gen/companion.ts";
import type { SharedCalendar } from "../../gen/companion__sharedCalendar.ts";
import { vaultGateOpen } from "../../gen/companion__vaultManager.ts";
import { personOf, type CareCircle } from "../../gen/shared__careCircle.ts";
import {
  EDITOR_ROLES,
  areaConnected,
  hashPhotoFile,
  resolveMemberId,
  roleIn,
  type CoSignTarget,
} from "../companionTypes.ts";
import { JoinCirclePrompt } from "../NotConnected.tsx";
import { CoSignSheet } from "../sheets/CoSignSheet.tsx";
import { PairingFlow } from "../sheets/PairingFlow.tsx";
import { SendMediaSheet } from "../sheets/SendMediaSheet.tsx";
import {
  useAboutHerState,
  useActionFeedback,
  useBenefitsState,
  useBillCoSignState,
  useCalendarSelector,
  useCareCircleSelector,
  usePairingSelector,
  useSeniorLabel,
  useSession,
  useVaultManagerSelector,
} from "../useCompanion.ts";
import { ActivitySection } from "./ActivitySection.tsx";
import { CircleSection } from "./CircleSection.tsx";
import { DocumentsSection } from "./DocumentsSection.tsx";
import { ExternalSyncSection } from "./ExternalSyncSection.tsx";
import { NotificationsSection } from "./NotificationsSection.tsx";
import { ServicesSettingsSection } from "./ServicesSettingsSection.tsx";

type PeopleSubPage = "her-page" | "my-page";

const selectPairing = (pairing: CompanionPairing) => pairing;
const selectCircle = (circle: CareCircle) => circle;
const selectCalendar = (calendar: SharedCalendar) => calendar;

function AboutHerSection({
  seniorLabel,
  canEdit,
  run,
  busy,
}: {
  readonly seniorLabel: string;
  readonly canEdit: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
  readonly busy: boolean;
}) {
  const about = useAboutHerState();
  const [editing, setEditing] = useState(false);
  const [address, setAddress] = useState(about.homeAddress);
  const [phone, setPhone] = useState(about.phoneNumber);
  const [doctor, setDoctor] = useState(about.doctorName);
  const [pharmacy, setPharmacy] = useState(about.pharmacyName);
  const [allergies, setAllergies] = useState(about.allergies);
  const nameForHer = seniorLabel || "Her";

  const openEditor = () => {
    setAddress(about.homeAddress);
    setPhone(about.phoneNumber);
    setDoctor(about.doctorName);
    setPharmacy(about.pharmacyName);
    setAllergies(about.allergies);
    setEditing(true);
  };

  return (
    <section
      aria-label={`About ${nameForHer}`}
      className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">About {nameForHer}</h2>
        {canEdit ? (
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 rounded-full"
            onClick={() => (editing ? setEditing(false) : openEditor())}
          >
            <Pencil aria-hidden size={15} />
            {editing ? "Close" : "Edit details"}
          </Button>
        ) : null}
      </div>

      {editing ? (
        <div className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="about-address">Home address</Label>
            <Input
              id="about-address"
              placeholder="120 Oak St"
              value={address}
              onChange={(event) => setAddress(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="about-phone">Phone number</Label>
            <Input
              id="about-phone"
              type="tel"
              placeholder="+1 555 0100"
              value={phone}
              onChange={(event) => setPhone(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="about-doctor">Doctor</Label>
              <Input
                id="about-doctor"
                placeholder="Dr. Patel"
                value={doctor}
                onChange={(event) => setDoctor(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="about-pharmacy">Pharmacy</Label>
              <Input
                id="about-pharmacy"
                placeholder="Main St Pharmacy"
                value={pharmacy}
                onChange={(event) => setPharmacy(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="about-allergies">Allergies</Label>
            <Input
              id="about-allergies"
              placeholder="Penicillin, shellfish"
              value={allergies}
              onChange={(event) => setAllergies(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <Button
            variant="prominent"
            size="md"
            loading={busy}
            disabled={busy}
            className="min-h-12 self-start rounded-full text-control font-bold"
            onClick={() => {
              void run((shell) =>
                shell.updateAboutHer({
                  homeAddress: address.trim(),
                  phoneNumber: phone.trim(),
                  doctorName: doctor.trim(),
                  pharmacyName: pharmacy.trim(),
                  allergies: allergies.trim(),
                }),
              ).then((exit) => {
                if (Exit.isSuccess(exit)) setEditing(false);
              });
            }}
          >
            Save details
          </Button>
        </div>
      ) : (
        <dl className="m-0 grid grid-cols-1 gap-2 text-detail sm:grid-cols-2">
          <div className="rounded-tile bg-surface-subtle px-3.5 py-2.5">
            <dt className="font-bold text-foreground">Home address</dt>
            <dd className="m-0 text-muted-foreground">{about.homeAddress || "Not added yet"}</dd>
          </div>
          <div className="rounded-tile bg-surface-subtle px-3.5 py-2.5">
            <dt className="font-bold text-foreground">Doctor</dt>
            <dd className="m-0 text-muted-foreground">{about.doctorName || "Not added yet"}</dd>
          </div>
          <div className="rounded-tile bg-surface-subtle px-3.5 py-2.5">
            <dt className="font-bold text-foreground">Pharmacy</dt>
            <dd className="m-0 text-muted-foreground">{about.pharmacyName || "Not added yet"}</dd>
          </div>
          <div className="rounded-tile bg-surface-subtle px-3.5 py-2.5">
            <dt className="font-bold text-foreground">Allergies</dt>
            <dd className="m-0 text-muted-foreground">{about.allergies || "None recorded"}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}

function BenefitsSection({
  seniorLabel,
  hasAccess,
  onOpenApplication,
}: {
  readonly seniorLabel: string;
  readonly hasAccess: boolean;
  readonly onOpenApplication: (caseId: string) => void;
}) {
  const benefits = useBenefitsState();
  const billState = useBillCoSignState();
  const nameForHer = seniorLabel || "her";
  const pendingApps = billState.applications.filter((item) => item.status === "NeedsYourOk");

  return (
    <section aria-label="Benefits" className="flex flex-col gap-3 rounded-tile border border-border bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 flex items-center gap-2 text-control font-bold text-foreground">
          <HeartHandshake aria-hidden size={18} />
          Benefits
        </h3>
        <SignalBadge tone={hasAccess || benefits.connected ? "ok" : "neutral"} size="sm">
          {hasAccess || benefits.connected ? `${benefits.activeCases} active` : "Not granted"}
        </SignalBadge>
      </div>
      <p className="m-0 text-detail text-muted-foreground">
        {benefits.connected
          ? `${benefits.activeCases} active benefit case${benefits.activeCases === 1 ? "" : "s"} for ${nameForHer}.`
          : `You can review benefit programs for ${nameForHer} once she grants access on her tablet.`}
      </p>
      {benefits.nextQuestion ? (
        <p className="m-0 text-detail font-semibold text-foreground">Next question: {benefits.nextQuestion}</p>
      ) : null}
      {benefits.programs.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {benefits.programs.map((program) => (
            <li
              key={program.id}
              className="flex items-center justify-between gap-2 rounded-tile bg-surface-subtle px-3 py-2 text-detail"
            >
              <span className="font-semibold text-foreground">{program.name}</span>
              <SignalBadge tone="info" size="sm">
                {program.status}
              </SignalBadge>
            </li>
          ))}
        </ul>
      ) : null}
      {pendingApps.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {pendingApps.map((app) => (
            <Button
              key={app.caseId}
              variant="outline"
              size="sm"
              className="min-h-11 rounded-full"
              onClick={() => onOpenApplication(app.caseId)}
            >
              Review {app.programName}
            </Button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function MyPagePersonalCards({
  seniorLabel,
  mePhotoSaved,
  nameChoices,
  busy,
  run,
}: {
  readonly seniorLabel: string;
  readonly mePhotoSaved: boolean;
  readonly nameChoices: readonly string[];
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [callsHerDraft, setCallsHerDraft] = useState("");
  const [myPhotoHash, setMyPhotoHash] = useState("");
  const [myPhotoName, setMyPhotoName] = useState("");

  return (
    <>
      <section aria-label="What my phone calls her" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <h2 className="m-0 text-body font-bold text-foreground">What my phone calls her</h2>
        <div className="flex flex-wrap gap-2">
          {nameChoices.map((choice) => (
            <Button
              key={choice}
              variant={seniorLabel === choice ? "prominent" : "outline"}
              size="sm"
              disabled={busy}
              className="min-h-11 rounded-full"
              onClick={() => void run((shell) => shell.chooseCallsHer(choice))}
            >
              {choice}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-1 flex-col gap-1">
            <Label htmlFor="my-calls-her">Your word for her</Label>
            <Input
              id="my-calls-her"
              placeholder="Mom"
              value={callsHerDraft}
              onChange={(event) => setCallsHerDraft(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <Button
            variant="outline"
            size="md"
            disabled={busy || callsHerDraft.trim() === ""}
            className="min-h-12 rounded-full"
            onClick={() => {
              void run((shell) => shell.chooseCallsHer(callsHerDraft)).then((exit) => {
                if (Exit.isSuccess(exit)) setCallsHerDraft("");
              });
            }}
          >
            Save name
          </Button>
        </div>
      </section>

      <section aria-label="My calling photo" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">My calling photo</h2>
          <SignalBadge tone={mePhotoSaved ? "ok" : "neutral"} size="sm">
            {mePhotoSaved ? "Saved" : "Not added"}
          </SignalBadge>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="my-photo-file">Choose a calling photo</Label>
          <Input
            id="my-photo-file"
            type="file"
            accept="image/*"
            capture="user"
            className="block min-h-12 w-full rounded-tile border border-border bg-panel px-3 py-2.5 text-detail text-foreground"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (!file) return;
              setMyPhotoName(file.name);
              setMyPhotoHash(hashPhotoFile(file));
            }}
          />
          {myPhotoName ? <span className="text-detail text-muted-foreground">Selected: {myPhotoName}</span> : null}
          <Button
            variant="outline"
            size="md"
            loading={busy}
            disabled={busy || myPhotoHash.trim() === ""}
            className="min-h-12 self-start rounded-full"
            onClick={() => {
              void run((shell) => shell.setMyCallingPhoto(myPhotoHash)).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setMyPhotoHash("");
                  setMyPhotoName("");
                }
              });
            }}
          >
            <Camera aria-hidden size={16} />
            Save photo
          </Button>
        </div>
      </section>
    </>
  );
}

export function VaultCircleTab() {
  const session = useSession();
  const vaultOpen = useVaultManagerSelector(vaultGateOpen);
  const pairing = usePairingSelector(selectPairing);
  const circle = useCareCircleSelector(selectCircle);
  const calendar = useCalendarSelector(selectCalendar);
  const seniorLabel = useSeniorLabel();
  const { error, busy, run } = useActionFeedback();
  const [subPage, setSubPage] = useState<PeopleSubPage>("her-page");
  const [sendOpen, setSendOpen] = useState(false);
  const [pairingOpen, setPairingOpen] = useState(false);
  const [removePhoneConfirmOpen, setRemovePhoneConfirmOpen] = useState(false);
  const [coSignTarget, setCoSignTarget] = useState<CoSignTarget | null>(null);

  const connected = areaConnected(session, "vault");

  if (!connected) {
    return (
      <div data-companion-tab="vault-circle" className="flex flex-col gap-4">
        <h1 className="m-0 text-title-sm font-bold text-foreground">People</h1>
        {error ? <Alert variant="caution">{error}</Alert> : null}
        <JoinCirclePrompt onJoin={() => setPairingOpen(true)} />
        <PairingFlow open={pairingOpen} onOpenChange={setPairingOpen} />
      </div>
    );
  }

  const herPageLabel = seniorLabel ? `${seniorLabel}'s page` : "Her page";
  const subPageOptions: SegmentedOption[] = [
    { value: "her-page", label: herPageLabel },
    { value: "my-page", label: "My page" },
  ];
  const myMemberId = resolveMemberId(session, circle);
  const me = personOf(circle, myMemberId);
  const editor = roleIn(session, "services", EDITOR_ROLES);
  const calendarAuthor = roleIn(session, "calendar", EDITOR_ROLES);
  const nameChoices = ["Mom", personOf(circle, "senior").name, "Grandma"].filter(
    (value, index, all) => value !== "" && all.indexOf(value) === index,
  );

  return (
    <div data-companion-tab="vault-circle" className="flex flex-col gap-4">
      <h1 className="m-0 text-title-sm font-bold text-foreground">People</h1>
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <SegmentedControl
        aria-label="People view"
        size="sm"
        value={subPage}
        onValueChange={(next) => {
          if (next === "her-page" || next === "my-page") setSubPage(next);
        }}
        options={subPageOptions}
      />

      {subPage === "her-page" ? (
        <div className="flex flex-col gap-4">
          <AboutHerSection seniorLabel={seniorLabel} canEdit={editor !== undefined} run={run} busy={busy} />
          <CircleSection seniorLabel={seniorLabel} />

          <section aria-label="Her things" className="flex flex-col gap-4 rounded-card border border-border bg-card p-5 shadow-float">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="m-0 text-body font-bold text-foreground">Her things</h2>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 rounded-full"
                onClick={() => setSendOpen(true)}
              >
                <Send aria-hidden size={15} />
                Send to {seniorLabel || "her"}
              </Button>
            </div>

            {vaultOpen ? (
              <>
                <div className="flex items-center justify-between gap-2 rounded-tile bg-surface-subtle px-4 py-2.5">
                  <SignalBadge tone="ok" size="sm" dot>
                    Unlocked
                  </SignalBadge>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    className="min-h-11 rounded-full"
                    onClick={() => void run((shell) => shell.lockVault())}
                  >
                    <Lock aria-hidden size={15} />
                    Lock
                  </Button>
                </div>

                <DocumentsSection seniorLabel={seniorLabel} />
              </>
            ) : (
              <Button
                variant="prominent"
                size="md"
                loading={busy}
                disabled={busy}
                className="min-h-12 self-start rounded-full text-control font-bold"
                onClick={() => void run((shell) => shell.unlockVault())}
              >
                <Fingerprint aria-hidden size={18} />
                Unlock with Face ID
              </Button>
            )}

            <BenefitsSection
              seniorLabel={seniorLabel}
              hasAccess={me.benefitsAccess}
              onOpenApplication={(caseId) => setCoSignTarget({ kind: "application", caseId })}
            />
          </section>

          <ActivitySection />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <MyPagePersonalCards
            seniorLabel={seniorLabel}
            mePhotoSaved={me.photo.tag === "PhotoRef"}
            nameChoices={nameChoices}
            busy={busy}
            run={run}
          />

          <ServicesSettingsSection seniorLabel={seniorLabel} />
          <ExternalSyncSection calendar={calendar} author={calendarAuthor} />
          <NotificationsSection />

          <section aria-label="This phone" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
            <h2 className="m-0 text-body font-bold text-foreground">This phone</h2>
            {pairing.stage === "Paired" ? (
              <div className="flex flex-col gap-2">
                <p className="m-0 text-detail text-muted-foreground">
                  You&rsquo;ll need a new invite to come back.
                </p>
                <Button
                  variant="outline"
                  size="md"
                  className="min-h-12 self-start rounded-full border-destructive/35 text-destructive"
                  onClick={() => setRemovePhoneConfirmOpen(true)}
                >
                  <Trash2 aria-hidden size={16} />
                  Remove this phone
                </Button>
              </div>
            ) : (
              <Button
                variant="outline"
                size="md"
                className="min-h-12 self-start rounded-full"
                onClick={() => setPairingOpen(true)}
              >
                <Smartphone aria-hidden size={16} />
                Pair this phone
              </Button>
            )}
          </section>
        </div>
      )}

      <Dialog open={removePhoneConfirmOpen} onOpenChange={setRemovePhoneConfirmOpen}>
        <DialogContent closeLabel="Close remove phone confirmation">
          <DialogTitle>Remove this phone?</DialogTitle>
          <p className="m-0 text-detail text-muted-foreground">
            This disconnects your phone from the household. You will need a new invite to join again.
          </p>
          <DialogActions>
            <Button
              variant="destructive"
              size="md"
              loading={busy}
              disabled={busy}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                void run((shell) => shell.removeThisPhone()).then((exit) => {
                  if (Exit.isSuccess(exit)) setRemovePhoneConfirmOpen(false);
                });
              }}
            >
              Confirm Remove Phone
            </Button>
            <Button
              variant="outline"
              size="md"
              className="min-h-12 rounded-full"
              onClick={() => setRemovePhoneConfirmOpen(false)}
            >
              Cancel
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>

      <CoSignSheet target={coSignTarget} onClose={() => setCoSignTarget(null)} />
      <SendMediaSheet open={sendOpen} onOpenChange={setSendOpen} />
      <PairingFlow open={pairingOpen} onOpenChange={setPairingOpen} />
    </div>
  );
}
