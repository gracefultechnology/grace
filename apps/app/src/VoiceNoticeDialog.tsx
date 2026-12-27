// spec/app/conversation.md, "Story: Talk or type without losing the conversation"
import { Button, Dialog, DialogContent, DialogTitle, PageText } from "@repo/ui";
import { voiceDisclosure } from "../gen/app__conversation.ts";
import type { VoiceNotice } from "./graceSpeech.vibe";

export function VoiceNoticeDialog({ notice, continueWith, cancel }: {
  notice: VoiceNotice | undefined;
  continueWith: (acknowledged: VoiceNotice) => void;
  cancel: () => void;
}) {
  return (
    <Dialog open={notice !== undefined} onOpenChange={(open) => { if (!open) cancel(); }}>
      <DialogContent>
        <DialogTitle>Talk to Grace</DialogTitle>
        <PageText>{voiceDisclosure}</PageText>
        {notice?.use === "command" && <PageText>Say a Passwords command, such as “Open Passwords.” Keep saved passwords and codes private. Grace uses this recording to recognize the command.</PageText>}
        <Button
          variant="tinted"
          size="pill"
          data-story='spec/app/conversation.md, "Story: Talk or type without losing the conversation"'
          data-quint="talk"
          onClick={() => { if (notice) continueWith(notice); }}
        >
          Continue to Talk
        </Button>
        <Button variant="plain" size="pill" onClick={cancel}>Cancel</Button>
      </DialogContent>
    </Dialog>
  );
}
