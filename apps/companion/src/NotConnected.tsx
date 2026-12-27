// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/index.md, "Story: Join Margaret's circle"
import { Alert, Button } from "@repo/ui";
import { Smartphone } from "lucide-react";
import { NOT_CONNECTED } from "./companionTypes.ts";

export function NotConnected() {
  return <Alert variant="info">{NOT_CONNECTED}</Alert>;
}

export function JoinCirclePrompt({ onJoin }: { readonly onJoin: () => void }) {
  return (
    <>
      <NotConnected />
      <Button
        variant="prominent"
        size="md"
        data-story={'spec/companion/index.md, "Story: Join Margaret\'s circle"'}
        data-quint="openInvite"
        className="min-h-12 self-start rounded-full text-control font-bold"
        onClick={onJoin}
      >
        <Smartphone aria-hidden size={18} />
        Join a circle
      </Button>
    </>
  );
}
