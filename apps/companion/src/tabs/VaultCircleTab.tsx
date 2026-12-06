// spec/companion/vaultManager.md, "Story: Choose who sees each of Margaret's documents and whether Grace may use it"; spec/companion/vaultManager.md, "Story: Read what happened in the household"; spec/companion/index.md, "Story: Join Margaret's circle"; spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"
import {
  Alert,
  Avatar,
  Button,
  Input,
  Label,
  SignalBadge,
} from "@repo/ui";
import { Exit } from "effect";
import { ArrowLeft, Camera, ChevronRight, Fingerprint, Lock, Send, Smartphone, Trash2 } from "lucide-react";
import { useState } from "react";
import type { CompanionPairing } from "../../gen/companion.ts";
import { vaultGateOpen } from "../../gen/companion__vaultManager.ts";
import { personOf, type CareCircle } from "../../gen/shared__careCircle.ts";
import { areaConnected, memberIdForRole, type CoSignTarget } from "../companionTypes.ts";
import { NotConnected } from "../NotConnected.tsx";
import { CoSignSheet } from "../sheets/CoSignSheet.tsx";
import { PairingFlow } from "../sheets/PairingFlow.tsx";
import { SendMediaSheet } from "../sheets/SendMediaSheet.tsx";
import {
  useActionFeedback,
  useCareCircleSelector,
  usePairingSelector,
  useSeniorLabel,
  useSession,
  useVaultManagerSelector,
} from "../useCompanion.ts";
import { ActivitySection } from "./ActivitySection.tsx";
import { BenefitsSection } from "./BenefitsSection.tsx";
import { CircleSection } from "./CircleSection.tsx";
import { DocumentsSection } from "./DocumentsSection.tsx";
import { ExternalSyncSection } from "./ExternalSyncSection.tsx";
import { NotificationsSection } from "./NotificationsSection.tsx";
import { ServicesSettingsSection } from "./ServicesSettingsSection.tsx";

type PeopleSubPage = "her-page" | "my-page";

const selectPairing = (pairing: CompanionPairing) => pairing;
const selectCircle = (circle: CareCircle) => circle;

export function VaultCircleTab() {
  const session = useSession();
  const vaultOpen = useVaultManagerSelector(vaultGateOpen);
  const pairing = usePairingSelector(selectPairing);
  const circle = useCareCircleSelector(selectCircle);
  const seniorLabel = useSeniorLabel();
  const { error, run } = useActionFeedback();
  const [subPage, setSubPage] = useState<PeopleSubPage>("her-page");
  const [sendOpen, setSendOpen] = useState(false);
  const [pairingOpen, setPairingOpen] = useState(false);
  const [coSignTarget, setCoSignTarget] = useState<CoSignTarget | null>(null);
  const [callsHerDraft, setCallsHerDraft] = useState("");
  const [myPhotoDraft, setMyPhotoDraft] = useState("");

  const connected = areaConnected(session, "vault");

  if (!connected) {
    return (
      <div data-companion-tab="vault-circle" className="flex flex-col gap-4">
        <NotConnected />
        {error ? <Alert variant="caution">{error}</Alert> : null}

        <div className="flex flex-wrap gap-2">
          <Button
            variant="prominent"
            size="md"
            className="min-h-12 rounded-full text-control font-bold"
            onClick={() => setPairingOpen(true)}
          >
            <Smartphone aria-hidden size={18} />
            Join a circle
          </Button>
        </div>

        <PairingFlow open={pairingOpen} onOpenChange={setPairingOpen} />
      </div>
    );
  }

  const herPageLabel = seniorLabel ? `${seniorLabel}'s page` : "Her page";
  const me = session.kind === "Connected" ? personOf(circle, memberIdForRole(session.role)) : undefined;
  const myPhotoSrc = me?.photo.tag === "PhotoRef" && me.photo.hash.startsWith("http") ? me.photo.hash : undefined;
  const nameChoices = ["Mom", personOf(circle, "senior").name, "Grandma"].filter(
    (value, index, all) => value !== "" && all.indexOf(value) === index,
  );

  return (
    <div data-companion-tab="vault-circle" className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}

      {subPage === "her-page" ? (
        <div className="flex flex-col gap-4">
          <button
            type="button"
            aria-label="You — My page"
            onClick={() => setSubPage("my-page")}
            className="flex min-h-16 w-full cursor-pointer items-center justify-between gap-3 rounded-card border border-border bg-card px-5 py-3 text-left shadow-float"
          >
            <div className="flex items-center gap-3">
              <Avatar name={me?.name || "You"} src={myPhotoSrc} size={44} />
              <div className="flex flex-col gap-0.5">
                <span className="text-body font-bold text-foreground">You</span>
                <span className="text-detail text-muted-foreground">
                  My page · services, notifications, calendar sync &amp; this phone
                </span>
              </div>
            </div>
            <ChevronRight aria-hidden size={18} className="text-muted-foreground" />
          </button>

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
                className="min-h-12 self-start rounded-full text-control font-bold"
                onClick={() => void run((shell) => shell.unlockVault())}
              >
                <Fingerprint aria-hidden size={18} />
                Unlock with Face ID
              </Button>
            )}

            <BenefitsSection seniorLabel={seniorLabel} onOpenCoSign={setCoSignTarget} />
            <ActivitySection />
          </section>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 rounded-full"
              onClick={() => setSubPage("her-page")}
            >
              <ArrowLeft aria-hidden size={15} />
              {herPageLabel}
            </Button>
            <span className="text-control font-bold text-foreground">My page</span>
          </div>

          <section aria-label="What my phone calls her" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
            <h2 className="m-0 text-body font-bold text-foreground">What my phone calls her</h2>
            <div className="flex flex-wrap gap-2">
              {nameChoices.map((choice) => (
                <Button
                  key={choice}
                  variant={seniorLabel === choice ? "prominent" : "outline"}
                  size="sm"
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
                disabled={callsHerDraft.trim() === ""}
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
              <SignalBadge tone={me?.photo.tag === "PhotoRef" ? "ok" : "neutral"} size="sm">
                {me?.photo.tag === "PhotoRef" ? "Saved" : "Not added"}
              </SignalBadge>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="md"
                className="min-h-12 rounded-full"
                onClick={() => void run((shell) => shell.pickCallingPhoto())}
              >
                <Camera aria-hidden size={16} />
                Choose photo
              </Button>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex flex-1 flex-col gap-1">
                <Label htmlFor="my-photo-ref">Calling photo</Label>
                <Input
                  id="my-photo-ref"
                  placeholder="Photo reference"
                  value={myPhotoDraft}
                  onChange={(event) => setMyPhotoDraft(event.currentTarget.value)}
                  className="h-12 text-detail"
                />
              </div>
              <Button
                variant="outline"
                size="md"
                disabled={myPhotoDraft.trim() === ""}
                className="min-h-12 rounded-full"
                onClick={() => {
                  void run((shell) => shell.setMyCallingPhoto(myPhotoDraft)).then((exit) => {
                    if (Exit.isSuccess(exit)) setMyPhotoDraft("");
                  });
                }}
              >
                <Camera aria-hidden size={16} />
                Save photo
              </Button>
            </div>
          </section>

          <ServicesSettingsSection seniorLabel={seniorLabel} />
          <ExternalSyncSection />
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
                  onClick={() => void run((shell) => shell.removeThisPhone())}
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

      <SendMediaSheet open={sendOpen} onOpenChange={setSendOpen} />
      <PairingFlow open={pairingOpen} onOpenChange={setPairingOpen} />
      <CoSignSheet target={coSignTarget} onClose={() => setCoSignTarget(null)} />
    </div>
  );
}
