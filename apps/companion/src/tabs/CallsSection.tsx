// spec/companion/remoteHelp.md, "Story: Place trusted family calls and coordinate emergency response"
import type { CallMedia } from "../nativePlugins.ts";
import { Alert, Button, Input, Panel, SignalBadge } from "@repo/ui";
import { Exit } from "effect";
import { MessageSquare, Phone, PhoneOff, Video } from "lucide-react";
import { useState, type Dispatch, type SetStateAction } from "react";
import { canEndFamilyCall, canStartFamilyCall, type CompanionRemoteHelp } from "../../gen/companion__remoteHelp.ts";
import { FAMILY_ROLES, areaConnected, roleIn } from "../companionTypes.ts";
import { useActionFeedback, useRemoteHelpSelector, useSession } from "../useCompanion.ts";

interface SentMessage {
  readonly seq: number;
  readonly text: string;
}

const selectHelp = (help: CompanionRemoteHelp) => help;

function callStatusLabel(callState: CompanionRemoteHelp["callState"]): string {
  switch (callState) {
    case "CallActive":
      return "On call";
    case "CallRinging":
      return "Ringing";
    case "CallIdle":
      return "Ready";
  }
}

export interface CallTranscript {
  readonly sentMessages: readonly SentMessage[];
  readonly setSentMessages: Dispatch<SetStateAction<readonly SentMessage[]>>;
}

export function CallsSection({
  seniorLabel,
  sentMessages,
  setSentMessages,
}: CallTranscript & { readonly seniorLabel: string }) {
  const session = useSession();
  const help = useRemoteHelpSelector(selectHelp);
  const { error, run } = useActionFeedback();
  const [rttDraft, setRttDraft] = useState("");
  const role = roleIn(session, "calls", FAMILY_ROLES);

  if (!areaConnected(session, "calls")) return null;

  const callState = help.callState;
  const canStartCall = role !== undefined && canStartFamilyCall(help, role);
  const canEndCall = role !== undefined && canEndFamilyCall(help, role);

  const startCall = (media: CallMedia) => {
    void run((shell) => shell.startTrustedCall(media)).then((exit) => {
      if (Exit.isSuccess(exit)) setSentMessages([]);
    });
  };

  return (
    <section aria-label="Family calling" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Family Calling</h2>
        <SignalBadge tone={callState === "CallActive" ? "signal" : "info"} size="sm" dot={callState === "CallActive"}>
          {callStatusLabel(callState)}
        </SignalBadge>
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="prominent"
          size="md"
          disabled={!canStartCall}
          className="min-h-11 rounded-full"
          onClick={() => startCall("VideoCall")}
        >
          <Video aria-hidden size={17} />
          Video Call {seniorLabel}
        </Button>
        <Button
          variant="outline"
          size="md"
          disabled={!canStartCall}
          className="min-h-11 rounded-full"
          onClick={() => startCall("VoiceOnly")}
        >
          <Phone aria-hidden size={17} />
          Voice Call
        </Button>
        {canEndCall ? (
          <Button
            variant="outline"
            size="md"
            className="min-h-11 rounded-full border-destructive/35 text-destructive"
            onClick={() => void run((shell) => shell.endTrustedCall())}
          >
            <PhoneOff aria-hidden size={17} />
            End Call
          </Button>
        ) : null}
      </div>

      {callState === "CallActive" ? (
        <div className="flex items-center gap-2">
          <Input
            aria-label="Live typing message"
            placeholder={`Type a live message for ${seniorLabel}`}
            value={rttDraft}
            onChange={(event) => setRttDraft(event.currentTarget.value)}
            className="h-12 flex-1 text-detail"
          />
          <Button
            variant="outline"
            size="md"
            disabled={rttDraft.trim() === ""}
            className="min-h-12 rounded-full"
            onClick={() => {
              const text = rttDraft;
              void run((shell) => shell.sendRttMessage(text)).then((exit) => {
                if (Exit.isFailure(exit)) return;
                setRttDraft("");
                setSentMessages((sent) => [...sent, exit.value]);
              });
            }}
          >
            <MessageSquare aria-hidden size={16} />
            Send
          </Button>
        </div>
      ) : null}

      {sentMessages.length > 0 ? (
        <Panel variant="tinted" className="flex flex-col gap-1.5 rounded-tile px-4 py-3">
          {sentMessages.map((msg) => (
            <div key={msg.seq} className="text-detail text-foreground">
              {msg.text}
            </div>
          ))}
        </Panel>
      ) : null}
    </section>
  );
}
