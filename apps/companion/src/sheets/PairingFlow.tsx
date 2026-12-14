// spec/companion/index.md, "Story: Join Margaret's circle"; spec/companion/index.md, "Accepting a household invite requires a signed-in Grace account and clears incompatible persisted sessions"
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Input,
  Label,
  Panel,
} from "@repo/ui";
import { Exit } from "effect";
import { Bell, Camera, CheckCircle2, Mail, Phone } from "lucide-react";
import { useState } from "react";
import {
  canAskAgain,
  canPhotoStored,
  visibleGrantLines,
  type CompanionPairing,
} from "../../gen/companion.ts";
import { hashPhotoFile } from "../companionTypes.ts";
import {
  useAboutHerState,
  useActionFeedback,
  useIdentitySession,
  usePairingSelector,
} from "../useCompanion.ts";

const selectPairing = (pairing: CompanionPairing) => pairing;

function personalizeGrantLine(line: string, firstName: string): string {
  if (!firstName) return line;
  return line
    .replace("her screen", `${firstName}'s screen`)
    .replace("her calendar", `${firstName}'s calendar`)
    .replace("her alerts", `${firstName}'s alerts`)
    .replace("call her", `call ${firstName}`);
}

function pairingTitle(pairing: CompanionPairing, photoOnly: boolean): string {
  if (photoOnly && pairing.stage === "Paired") {
    return `Add your photo for ${pairing.firstName || "her"}`;
  }
  switch (pairing.stage) {
    case "Unpaired":
      return "Join a circle";
    case "InviteOpened":
      return `${pairing.invitedBy} invited you to ${pairing.firstName}'s circle`;
    case "PhotoStep":
      return `Add your photo for ${pairing.firstName}`;
    case "AwaitingSeniorYes":
      return `Waiting for ${pairing.firstName}`;
    case "SeniorSaidNotNow":
      return `${pairing.firstName} said not now`;
    case "NotificationsStep":
      return "Finish setup";
    case "Paired":
      return `You're in ${pairing.firstName}'s circle`;
  }
}

function PairingNotificationsStep({
  pairing,
  onDone,
  busy,
  run,
}: {
  readonly pairing: CompanionPairing;
  readonly onDone: () => void;
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [callsHerWord, setCallsHerWord] = useState("");
  const nameChoices = ["Mom", pairing.firstName, "Grandma"].filter(
    (value, index, all) => value !== "" && all.indexOf(value) === index,
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <Label htmlFor="pairing-calls-her">What do you call her?</Label>
        <div className="flex flex-wrap gap-2">
          {nameChoices.map((choice) => (
            <Button
              key={choice}
              variant={callsHerWord === choice ? "prominent" : "outline"}
              size="sm"
              className="min-h-11 rounded-full"
              onClick={() => setCallsHerWord(choice)}
            >
              {choice}
            </Button>
          ))}
        </div>
        <Input
          id="pairing-calls-her"
          placeholder="Or type your own word"
          value={callsHerWord}
          onChange={(event) => setCallsHerWord(event.currentTarget.value)}
          className="h-12 text-detail"
        />
      </div>
      <DialogActions>
        <Button
          variant="prominent"
          size="md"
          loading={busy}
          disabled={busy}
          className="min-h-12 rounded-full text-control font-bold"
          onClick={() =>
            void run((shell) => shell.requestPairingNotifications(callsHerWord)).then((exit) => {
              if (Exit.isSuccess(exit)) onDone();
            })
          }
        >
          <Bell aria-hidden size={18} />
          Turn on notifications
        </Button>
        <Button
          variant="outline"
          size="md"
          disabled={busy}
          className="min-h-12 rounded-full"
          onClick={() =>
            void run((shell) => shell.skipPairingNotifications(callsHerWord)).then((exit) => {
              if (Exit.isSuccess(exit)) onDone();
            })
          }
        >
          Not now
        </Button>
      </DialogActions>
    </div>
  );
}

function PairingPairedStep({
  pairing,
  showAddPhotoForPaired,
  photoHash,
  onPhotoHashChange,
  onPickFromCamera,
  onDone,
  run,
}: {
  readonly pairing: CompanionPairing;
  readonly showAddPhotoForPaired: boolean;
  readonly photoHash: string;
  readonly onPhotoHashChange: (value: string) => void;
  readonly onPickFromCamera: () => void;
  readonly onDone: () => void;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  return (
    <div className="flex flex-col gap-3">
      {showAddPhotoForPaired ? (
        <>
          <p className="m-0 text-detail text-muted-foreground">
            Add a photo so {pairing.firstName || "she"} sees your face on calls.
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pairing-postcall-photo">Calling photo</Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="pairing-postcall-photo"
                placeholder="Choose a photo"
                value={photoHash}
                onChange={(event) => onPhotoHashChange(event.currentTarget.value)}
                className="h-12 flex-1 text-detail"
              />
              <Button variant="outline" size="md" className="min-h-12 rounded-full" onClick={onPickFromCamera}>
                <Camera aria-hidden size={18} />
                Choose photo
              </Button>
            </div>
          </div>
          <DialogActions>
            <Button
              variant="prominent"
              size="md"
              disabled={photoHash.trim() === ""}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() =>
                void run((shell) => shell.storeCallingPhoto(photoHash)).then((exit) => {
                  if (Exit.isSuccess(exit)) {
                    onPhotoHashChange("");
                    onDone();
                  }
                })
              }
            >
              <Camera aria-hidden size={18} />
              Save photo
            </Button>
            <Button variant="outline" size="md" className="min-h-12 rounded-full" onClick={onDone}>
              Done
            </Button>
          </DialogActions>
        </>
      ) : (
        <>
          <Alert variant="info">{pairing.notificationsOn ? "Notifications are on." : "Notifications are off."}</Alert>
          <DialogActions>
            <Button variant="prominent" size="md" className="min-h-12 rounded-full text-control font-bold" onClick={onDone}>
              Done
            </Button>
          </DialogActions>
        </>
      )}
    </div>
  );
}

function PairingSignInCard({
  busy,
  run,
}: {
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const identity = useIdentitySession();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);

  if (identity.auth.tag === "IdentitySignedIn") {
    return (
      <Panel variant="tinted" className="flex items-center justify-between gap-2 rounded-tile px-4 py-3">
        <span className="text-detail font-semibold text-foreground">
          Signed in{identity.email ? ` as ${identity.email}` : ""}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          className="min-h-10 rounded-full"
          onClick={() => void run((shell) => shell.signOutAccount())}
        >
          Sign out
        </Button>
      </Panel>
    );
  }

  return (
    <Panel variant="tinted" className="flex flex-col gap-3 rounded-tile px-4 py-3">
      <p className="m-0 text-detail font-semibold text-foreground">Sign in with your Grace account before joining</p>
      <div className="flex flex-col gap-2">
        <Label htmlFor="pairing-signin-email">Email address</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="pairing-signin-email"
            type="email"
            placeholder="susan@example.com"
            value={email}
            onChange={(event) => setEmail(event.currentTarget.value)}
            className="h-12 flex-1 text-detail"
          />
          <Button
            variant="outline"
            size="md"
            disabled={busy || email.trim() === ""}
            className="min-h-12 rounded-full"
            onClick={() =>
              void run((shell) => shell.sendSignInEmailCode(email)).then((exit) => {
                if (Exit.isSuccess(exit)) setCodeSent(true);
              })
            }
          >
            <Mail aria-hidden size={16} />
            Send code
          </Button>
        </div>
      </div>
      {codeSent ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="pairing-signin-code">6-digit code</Label>
          <div className="flex flex-wrap gap-2">
            <Input
              id="pairing-signin-code"
              inputMode="numeric"
              placeholder="123456"
              value={code}
              onChange={(event) => setCode(event.currentTarget.value)}
              className="h-12 flex-1 text-detail"
            />
            <Button
              variant="prominent"
              size="md"
              loading={busy}
              disabled={busy || code.trim() === ""}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() =>
                void run((shell) => shell.verifySignInEmailCode(email, code)).then((exit) => {
                  if (Exit.isSuccess(exit)) {
                    setCode("");
                    setCodeSent(false);
                  }
                })
              }
            >
              Verify code
            </Button>
          </div>
        </div>
      ) : null}
      {identity.providers.google ? (
        <Button
          variant="outline"
          size="md"
          disabled={busy}
          className="min-h-12 self-start rounded-full"
          onClick={() => void run((shell) => shell.signInWithGoogle())}
        >
          Continue with Google
        </Button>
      ) : null}
    </Panel>
  );
}

export function PairingFlow({
  open,
  onOpenChange,
  mode = "pairing",
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly mode?: "pairing" | "add-photo";
}) {
  const pairing = usePairingSelector(selectPairing);
  const aboutHer = useAboutHerState();
  const { error, busy, run } = useActionFeedback();
  const [inviteCode, setInviteCode] = useState("");
  const [photoHash, setPhotoHash] = useState("");
  const [callingPhoneNotice, setCallingPhoneNotice] = useState(false);
  const [photoFileName, setPhotoFileName] = useState("");

  if (!open) return null;

  const grants = visibleGrantLines(pairing.shownGrants, pairing.videoCallingEnabled).map((line) =>
    personalizeGrantLine(line, pairing.firstName),
  );
  const showAddPhotoForPaired =
    pairing.stage === "Paired" && !pairing.hasPhoto && (mode === "add-photo" || canPhotoStored(pairing, "EnclaveRelay"));
  const telHref = aboutHer.phoneNumber.trim() !== "" ? `tel:${aboutHer.phoneNumber.trim()}` : "tel:";

  const pickFromCamera = () => {
    void run((shell) => shell.pickCallingPhoto()).then((exit) => {
      if (Exit.isSuccess(exit) && exit.value.trim() !== "") {
        setPhotoHash(exit.value);
      }
    });
  };

  const cancelBtn = (
    <Button
      variant="outline"
      size="md"
      disabled={busy}
      className="min-h-12 rounded-full"
      onClick={() => void run((shell) => shell.cancelPairing())}
    >
      Cancel
    </Button>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel="Close pairing">
        <DialogTitle>{pairingTitle(pairing, mode === "add-photo")}</DialogTitle>

        {error ? <Alert variant="caution">{error}</Alert> : null}

        {pairing.stage === "Unpaired" ? (
          <div className="flex flex-col gap-3">
            <PairingSignInCard busy={busy} run={run} />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pairing-invite-code">Invite code</Label>
              <Input
                id="pairing-invite-code"
                placeholder="JOIN42"
                value={inviteCode}
                onChange={(event) => setInviteCode(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <DialogActions>
              <Button
                variant="prominent"
                size="md"
                loading={busy}
                disabled={busy || inviteCode.trim() === ""}
                className="min-h-12 rounded-full text-control font-bold"
                onClick={() => void run((shell) => shell.openInvite(inviteCode))}
              >
                Open invite
              </Button>
            </DialogActions>
          </div>
        ) : null}

        {pairing.stage === "InviteOpened" ? (
          <div className="flex flex-col gap-3">
            <PairingSignInCard busy={busy} run={run} />
            <p className="m-0 text-detail text-muted-foreground">{pairing.firstName} says yes on her tablet</p>
            <Panel variant="tinted" className="flex flex-col gap-2 rounded-tile px-4 py-3">
              {grants.map((line) => (
                <div key={line} className="flex items-center gap-2 text-detail font-semibold text-foreground">
                  <CheckCircle2 aria-hidden size={16} className="text-ok" />
                  <span>{line}</span>
                </div>
              ))}
            </Panel>
            <DialogActions>
              <Button
                variant="prominent"
                size="md"
                loading={busy}
                disabled={busy}
                className="min-h-12 rounded-full text-control font-bold"
                onClick={() => void run((shell) => shell.joinCircle())}
              >
                Join
              </Button>
              {cancelBtn}
            </DialogActions>
          </div>
        ) : null}

        {pairing.stage === "PhotoStep" ? (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-detail text-muted-foreground">
              {pairing.firstName} sees your face when she approves your phone.
            </p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pairing-photo-file">Calling photo</Label>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="pairing-photo-file"
                  type="file"
                  accept="image/*"
                  capture="user"
                  className="block min-h-12 flex-1 rounded-tile border border-border bg-panel px-3 py-2.5 text-detail text-foreground"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (!file) return;
                    setPhotoFileName(file.name);
                    setPhotoHash(hashPhotoFile(file));
                  }}
                />
                <Button variant="outline" size="md" className="min-h-12 rounded-full" onClick={pickFromCamera}>
                  <Camera aria-hidden size={18} />
                  Choose photo
                </Button>
              </div>
              {photoFileName ? (
                <span className="text-detail text-muted-foreground">Selected: {photoFileName}</span>
              ) : null}
            </div>
            <DialogActions>
              <Button
                variant="prominent"
                size="md"
                loading={busy}
                disabled={busy || photoHash.trim() === ""}
                className="min-h-12 rounded-full text-control font-bold"
                onClick={() => void run((shell) => shell.storeCallingPhoto(photoHash))}
              >
                <Camera aria-hidden size={18} />
                Save photo
              </Button>
              <Button
                variant="outline"
                size="md"
                disabled={busy}
                className="min-h-12 rounded-full"
                onClick={() => void run((shell) => shell.skipPairingPhoto())}
              >
                Later
              </Button>
              {cancelBtn}
            </DialogActions>
          </div>
        ) : null}

        {pairing.stage === "AwaitingSeniorYes" ? (
          <div className="flex flex-col gap-3">
            <Alert variant="info">Waiting for {pairing.firstName} to tap Yes on her tablet.</Alert>
            <DialogActions>
              {cancelBtn}
            </DialogActions>
          </div>
        ) : null}

        {pairing.stage === "SeniorSaidNotNow" ? (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-detail text-muted-foreground">You can call her phone or ask her tablet once more.</p>
            {callingPhoneNotice ? (
              <Alert variant="info">Opening your phone dialer to call {pairing.firstName}.</Alert>
            ) : null}
            <DialogActions>
              <a
                href={telHref}
                onClick={() => setCallingPhoneNotice(true)}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-border bg-card px-5 text-control font-bold text-foreground no-underline"
              >
                <Phone aria-hidden size={18} />
                Call her phone
              </a>
              <Button
                variant="prominent"
                size="md"
                loading={busy}
                disabled={busy || !canAskAgain(pairing, "CaregiverTap")}
                className="min-h-12 rounded-full text-control font-bold"
                onClick={() => {
                  setCallingPhoneNotice(false);
                  void run((shell) => shell.askAgainToJoin());
                }}
              >
                Ask again
              </Button>
              <Button
                variant="outline"
                size="md"
                disabled={busy}
                className="min-h-12 rounded-full"
                onClick={() =>
                  void run((shell) => shell.cancelPairing()).then((exit) => {
                    if (Exit.isSuccess(exit)) onOpenChange(false);
                  })
                }
              >
                Close
              </Button>
            </DialogActions>
          </div>
        ) : null}

        {pairing.stage === "NotificationsStep" ? (
          <PairingNotificationsStep
            pairing={pairing}
            busy={busy}
            onDone={() => onOpenChange(false)}
            run={run}
          />
        ) : null}

        {pairing.stage === "Paired" ? (
          <PairingPairedStep
            pairing={pairing}
            showAddPhotoForPaired={showAddPhotoForPaired}
            photoHash={photoHash}
            onPhotoHashChange={setPhotoHash}
            onPickFromCamera={pickFromCamera}
            onDone={() => onOpenChange(false)}
            run={run}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
