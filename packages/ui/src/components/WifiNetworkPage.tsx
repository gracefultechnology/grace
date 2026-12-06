import type { ComponentProps } from "react";
import { TrashIcon } from "../icons.tsx";
import { cn } from "../lib/cn.ts";
import { Button } from "./Button.tsx";
import { Dialog, DialogActions, DialogClose, DialogContent, DialogTitle } from "./Dialog.tsx";
import { PageText } from "./PageHeading.tsx";
import { WifiNetworkRow } from "./WifiNetworkRow.tsx";

const strengths = ["No", "Weak", "Good", "Strong"];

export type WifiNetworkPageProps = ComponentProps<"section"> & {
  /** The network the tablet is on. */
  name: string;
  /** Measured signal strength, from 0 to 3 bars. */
  signal?: number;
  /** The network asks for a password, so joining again needs it. */
  locked?: boolean;
  /** The question before forgetting is open. */
  forgetAsked?: boolean;
  /** Called by Forget this network: asks first. */
  onAskForget?: () => void;
  /** Called by Forget network in the question; this is the person's approval. */
  onForget?: () => void;
  /** Called by Keep it, and when the question is dismissed. */
  onKeep?: () => void;
};

/**
 * The connected network's own page in Settings › Wi-Fi: what it is, and its one action, Forget this network, which asks
 * first in a dialog (prototype `wifiPage()` with `W.detail`, and `forgetDlg()`).
 * @model spec/app/network.md
 * @design packages/design-system/design.md#windows
 */
export function WifiNetworkPage({ name, signal, locked = false, forgetAsked = false, onAskForget, onForget, onKeep, className, ...props }: WifiNetworkPageProps) {
  return (
    <section aria-label={name} className={cn("font-sans", className)} {...props}>
      <WifiNetworkRow className="mt-1.5" name={name} signal={signal} state="connected"
        connectedLabel={signal === undefined ? "Connected" : `Connected · ${strengths[signal] ?? "Strong"} signal`} />
      <PageText tone="secondary" className="mt-3.5">The tablet joins this network by itself whenever it’s nearby.</PageText>
      <Button variant="tinted-warn" size="pill" className="mt-[22px]" onClick={onAskForget}>
        <TrashIcon size={22} strokeWidth={2.2} aria-hidden />
        Forget this network
      </Button>
      <Dialog open={forgetAsked} onOpenChange={(open) => { if (!open) onKeep?.(); }}>
        <DialogContent className="gap-0">
          <DialogTitle>Forget {name}?</DialogTitle>
          <PageText className="mt-3.5">The tablet disconnects now and stops joining it by itself. Email and the internet won’t work until you choose a network again.</PageText>
          <PageText tone="secondary" className="mt-3">{locked ? "To join it again, you’ll need its password." : "You can choose it again from the list any time."}</PageText>
          <DialogActions>
            <Button variant="tinted-warn" size="pill" onClick={onForget}>
              <TrashIcon size={22} strokeWidth={2.2} aria-hidden />
              Forget network
            </Button>
            <DialogClose asChild>
              <Button variant="tinted" size="pill">Keep it</Button>
            </DialogClose>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </section>
  );
}
