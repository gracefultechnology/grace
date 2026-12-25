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
import { Bell, CheckCircle2, Mail, Phone, QrCode, X } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import {
  canAskAgain,
  visibleGrantLines,
  type CompanionPairing,
} from "../../gen/companion.ts";
import {
  useAboutHerState,
  useActionFeedback,
  useIdentitySession,
  usePairingSelector,
} from "../useCompanion.ts";

const selectPairing = (pairing: CompanionPairing) => pairing;

function extractInviteCodeFromQr(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (trimmed === "") return "";
  const parsed = URL.parse(trimmed);
  if (parsed !== null) {
    const fromQuery = parsed.searchParams.get("code") ?? parsed.searchParams.get("invite") ?? "";
    if (fromQuery.trim() !== "") return fromQuery.trim();
    const segment = parsed.pathname.split("/").filter(Boolean).at(-1) ?? "";
    if (segment.trim() !== "") return segment.trim();
  }
  return trimmed;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<ReadonlyArray<{ readonly rawValue?: string }>>;
}

type BarcodeDetectorCtor = new (options?: { readonly formats?: readonly string[] }) => BarcodeDetectorLike;

function getBarcodeDetectorCtor(): BarcodeDetectorCtor | undefined {
  const candidate = (globalThis as unknown as { readonly BarcodeDetector?: unknown }).BarcodeDetector;
  return typeof candidate === "function" ? (candidate as BarcodeDetectorCtor) : undefined;
}

function personalizeGrantLine(line: string, firstName: string): string {
  if (!firstName) return line;
  return line
    .replace("her screen", `${firstName}'s screen`)
    .replace("her calendar", `${firstName}'s calendar`)
    .replace("her alerts", `${firstName}'s alerts`)
    .replace("call her", `call ${firstName}`);
}

function pairingTitle(pairing: CompanionPairing): string {
  switch (pairing.stage) {
    case "Unpaired":
      return "Join a circle";
    case "InviteOpened":
      return `${pairing.invitedBy} invited you to ${pairing.firstName}'s circle`;
    case "PhotoStep":
      return `Ask ${pairing.firstName} to let you in`;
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
          data-story={'spec/companion/index.md, "Story: Join Margaret\'s circle"'}
          data-quint="notificationsAnswered"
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
          data-story={'spec/companion/index.md, "Story: Join Margaret\'s circle"'}
          data-quint="skipNotifications"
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

function UnpairedQrInviteStep({
  busy,
  run,
  inviteCode,
  qrStream,
  qrNotice,
  inviteInputRef,
  onInviteCodeChange,
  onStartQrScanner,
  onStopQrScanner,
  onScanVideoFrame,
}: {
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
  readonly inviteCode: string;
  readonly qrStream: MediaStream | null;
  readonly qrNotice: string | null;
  readonly inviteInputRef: { current: HTMLInputElement | null };
  readonly onInviteCodeChange: (value: string) => void;
  readonly onStartQrScanner: () => void;
  readonly onStopQrScanner: () => void;
  readonly onScanVideoFrame: (videoEl: HTMLVideoElement) => void;
}) {
  return (
    <div
      className="flex flex-col gap-3"
      data-story={'spec/companion/index.md, "Story: Join Margaret\'s circle"'}
    >
      <PairingSignInCard busy={busy} run={run} />
      {qrNotice ? <Alert variant="info">{qrNotice}</Alert> : null}
      {qrStream !== null ? (
        <div className="flex flex-col gap-2 rounded-tile border border-border bg-surface-subtle p-3" data-qr-scanner="active">
          <video
            aria-label="QR invite camera preview"
            autoPlay
            muted
            playsInline
            className="aspect-video w-full rounded-tile bg-sleep object-cover"
            onTimeUpdate={(event) => onScanVideoFrame(event.currentTarget)}
            ref={(el) => {
              if (el !== null && el.srcObject !== qrStream) {
                el.srcObject = qrStream;
                void el.play().catch(() => undefined);
              }
            }}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-detail text-muted-foreground">Point camera at the invite QR code</span>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 rounded-full"
              onClick={onStopQrScanner}
            >
              <X aria-hidden size={16} />
              Stop camera
            </Button>
          </div>
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pairing-invite-code">Invite code</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            ref={inviteInputRef}
            id="pairing-invite-code"
            placeholder="JOIN42"
            value={inviteCode}
            onChange={(event) => onInviteCodeChange(event.currentTarget.value)}
            className="h-12 flex-1 text-detail"
          />
          <Button
            variant="outline"
            size="md"
            disabled={busy}
            data-qr-scan-trigger="true"
            className="min-h-12 rounded-full"
            onClick={qrStream !== null ? onStopQrScanner : onStartQrScanner}
          >
            <QrCode aria-hidden size={18} />
            {qrStream !== null ? "Cancel scan" : "Scan QR"}
          </Button>
        </div>
      </div>
      <DialogActions>
        <Button
          variant="prominent"
          size="md"
          loading={busy}
          disabled={busy || inviteCode.trim() === ""}
          data-story={'spec/companion/index.md, "Story: Join Margaret\'s circle"'}
          data-quint="openInvite"
          className="min-h-12 rounded-full text-control font-bold"
          onClick={() => {
            onStopQrScanner();
            void run((shell) => shell.openInvite(inviteCode));
          }}
        >
          Open invite
        </Button>
      </DialogActions>
    </div>
  );
}

function PairingPhotoStep({
  firstName,
  busy,
  cancelBtn,
  run,
}: {
  readonly firstName: string;
  readonly busy: boolean;
  readonly cancelBtn: ReactNode;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-detail text-muted-foreground">
        {firstName} sees your initials when you ask to join and when you call. Adding a photo isn’t offered yet.
      </p>
      <DialogActions>
        <Button
          variant="prominent"
          size="md"
          loading={busy}
          disabled={busy}
          data-story={'spec/companion/index.md, "Story: Join Margaret\'s circle"'}
          data-quint="skipPhoto"
          className="min-h-12 rounded-full text-control font-bold"
          onClick={() => void run((shell) => shell.skipPairingPhoto())}
        >
          Continue
        </Button>
        {cancelBtn}
      </DialogActions>
    </div>
  );
}

function PairingNotNowStep({
  pairing,
  busy,
  herPhone,
  callingPhoneNotice,
  onCallPhone,
  onAskAgain,
  onClose,
}: {
  readonly pairing: CompanionPairing;
  readonly busy: boolean;
  readonly herPhone: string;
  readonly callingPhoneNotice: boolean;
  readonly onCallPhone: () => void;
  readonly onAskAgain: () => void;
  readonly onClose: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-detail text-muted-foreground">{herPhone !== "" ? "You can call her phone or ask her tablet once more." : "You can ask her tablet once more."}</p>
      {callingPhoneNotice ? (
        <Alert variant="info">Opening your phone dialer to call {pairing.firstName}.</Alert>
      ) : null}
      <DialogActions>
        {herPhone !== "" ? (
          <a
            href={`tel:${herPhone}`}
            onClick={onCallPhone}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-border bg-card px-5 text-control font-bold text-foreground no-underline"
          >
            <Phone aria-hidden size={18} />
            Call her phone
          </a>
        ) : null}
        <Button
          variant="prominent"
          size="md"
          loading={busy}
          disabled={busy || !canAskAgain(pairing, "CaregiverTap")}
          className="min-h-12 rounded-full text-control font-bold"
          onClick={onAskAgain}
        >
          Ask again
        </Button>
        <Button variant="outline" size="md" disabled={busy} className="min-h-12 rounded-full" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </div>
  );
}

export function PairingFlow({
  open,
  onOpenChange,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const pairing = usePairingSelector(selectPairing);
  const aboutHer = useAboutHerState();
  const { error, busy, run } = useActionFeedback();
  const [inviteCode, setInviteCode] = useState("");
  const [callingPhoneNotice, setCallingPhoneNotice] = useState(false);
  const [qrStream, setQrStream] = useState<MediaStream | null>(null);
  const [qrNotice, setQrNotice] = useState<string | null>(null);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const scanningFrameRef = useRef(false);
  const inviteInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const stopQrScanner = () => {
    if (qrStream !== null) {
      for (const track of qrStream.getTracks()) track.stop();
      setQrStream(null);
    }
    detectorRef.current = null;
    scanningFrameRef.current = false;
  };

  const startQrScanner = () => {
    setQrNotice(null);
    const Detector = getBarcodeDetectorCtor();
    const getUserMedia =
      typeof navigator !== "undefined" ? navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices) : undefined;
    if (Detector === undefined || getUserMedia === undefined) {
      setQrNotice("Camera QR scanner isn't available here. Type the invite code below.");
      inviteInputRef.current?.focus();
      return;
    }
    try {
      detectorRef.current = new Detector({ formats: ["qr_code"] });
    } catch {
      setQrNotice("Camera QR scanner isn't available here. Type the invite code below.");
      inviteInputRef.current?.focus();
      return;
    }
    void getUserMedia({ video: { facingMode: "environment" }, audio: false }).then(
      (stream) => {
        setQrStream(stream);
      },
      () => {
        detectorRef.current = null;
        setQrNotice("Camera permission was denied. Type the invite code below.");
        inviteInputRef.current?.focus();
      },
    );
  };

  const scanVideoFrame = (videoEl: HTMLVideoElement) => {
    const detector = detectorRef.current;
    if (detector === null || scanningFrameRef.current || videoEl.readyState < 2) return;
    scanningFrameRef.current = true;
    void detector
      .detect(videoEl)
      .then((barcodes) => {
        const hit = barcodes.find((entry) => typeof entry.rawValue === "string" && entry.rawValue.trim() !== "");
        if (hit?.rawValue !== undefined) {
          const extracted = extractInviteCodeFromQr(hit.rawValue);
          if (extracted !== "") {
            stopQrScanner();
            setInviteCode(extracted);
            void run((shell) => shell.openInvite(extracted));
          }
        }
      })
      .catch(() => undefined)
      .finally(() => {
        scanningFrameRef.current = false;
      });
  };

  const grants = visibleGrantLines(
    pairing.shownGrants,
    pairing.videoCallingEnabled,
    pairing.remoteControlEnabled,
  ).map((line) => personalizeGrantLine(line, pairing.firstName));
  const herPhone = aboutHer.phoneNumber.trim();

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
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) stopQrScanner();
        onOpenChange(next);
      }}
    >
      <DialogContent closeLabel="Close pairing">
        <DialogTitle>{pairingTitle(pairing)}</DialogTitle>

        {error ? <Alert variant="caution">{error}</Alert> : null}

        {pairing.stage === "Unpaired" ? (
          <UnpairedQrInviteStep
            busy={busy}
            run={run}
            inviteCode={inviteCode}
            qrStream={qrStream}
            qrNotice={qrNotice}
            inviteInputRef={inviteInputRef}
            onInviteCodeChange={setInviteCode}
            onStartQrScanner={startQrScanner}
            onStopQrScanner={stopQrScanner}
            onScanVideoFrame={scanVideoFrame}
          />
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
                data-story={'spec/companion/index.md, "Story: Join Margaret\'s circle"'}
                data-quint="joinCircle"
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
          <PairingPhotoStep firstName={pairing.firstName} busy={busy} cancelBtn={cancelBtn} run={run} />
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
          <PairingNotNowStep
            pairing={pairing}
            busy={busy}
            herPhone={herPhone}
            callingPhoneNotice={callingPhoneNotice}
            onCallPhone={() => setCallingPhoneNotice(true)}
            onAskAgain={() => {
              setCallingPhoneNotice(false);
              void run((shell) => shell.askAgainToJoin());
            }}
            onClose={() =>
              void run((shell) => shell.cancelPairing()).then((exit) => {
                if (Exit.isSuccess(exit)) onOpenChange(false);
              })
            }
          />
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
          <div className="flex flex-col gap-3">
            <Alert variant="info">{pairing.notificationsOn ? "Notifications are on." : "Notifications are off."}</Alert>
            <DialogActions>
              <Button variant="prominent" size="md" className="min-h-12 rounded-full text-control font-bold" onClick={() => onOpenChange(false)}>
                Done
              </Button>
            </DialogActions>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
