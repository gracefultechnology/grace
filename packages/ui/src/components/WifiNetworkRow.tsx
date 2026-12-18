import { Check } from "lucide-react";
import { cn } from "../lib/cn.ts";
import { Button } from "./Button.tsx";
import { ListRow, type ListRowProps } from "./ListRow.tsx";
import { WifiSlash } from "./Rail.tsx";
import { Spinner } from "./Spinner.tsx";
import { WifiSignal } from "./WifiSignal.tsx";

/** Where the top card's network stands: joined, joining, refused, or waiting on its sign-in page, or joined with no internet through it. */
export type WifiNetworkState = "connected" | "connecting" | "failed" | "signIn" | "noInternet";

export type WifiNetworkRowProps = Omit<ListRowProps, "title" | "subtitle" | "leading" | "trailing" | "chevron" | "time" | "unread"> & {
  /** The network's name. */
  name: string;
  /** Measured signal strength, from 0 to 3 bars. */
  signal?: number;
  /** The network asks for a password: a lock shows before the chevron. */
  locked?: boolean;
  /** Set on the top card, the one network the tablet is on or joining: a raised white row that says where it stands. Without it the row is one of the list. */
  state?: WifiNetworkState;
  /** Called by Try again while `failed`. */
  onRetry?: () => void;
  /** Called by Sign in while `signIn`. */
  onSignIn?: () => void;
  /** Called by Get help while `noInternet`; without it the row offers none. */
  onGetHelp?: () => void;
  /** The line under a joined network's name. */
  connectedLabel?: string;
  /** The line under a network being joined. */
  connectingLabel?: string;
  /** The line under a network that failed to join. */
  failedLabel?: string;
  /** The line under a network whose sign-in page waits. */
  signInHint?: string;
  /** The lock's accessible name. */
  lockedLabel?: string;
  /** The words of Try again. */
  retryLabel?: string;
  /** The words of Sign in. */
  signInLabel?: string;
  /** The line under a network with no internet through it. */
  noInternetLabel?: string;
  /** The words of Get help. */
  getHelpLabel?: string;
  /** The list row's chevron; set-up leaves it off, since the whole row is the answer. */
  chevron?: boolean;
};

const raised = "bg-card shadow-raised";
const slashed = <WifiSlash size={30} className="flex-none text-destructive" />;

/**
 * One Wi-Fi network in Settings (prototype `wifiPage()` rows). In the list: its signal, its name, a lock when it needs
 * a password, and a chevron. As the top card (`state`): the network the tablet is on or joining, raised, with
 * Connecting…, Connected, Couldn't connect and Try again, or Sign in.
 * @model spec/app/network.md
 * @design packages/design-system/design.md#windows
 */
export function WifiNetworkRow({
  name,
  signal,
  locked = false,
  state,
  onRetry,
  onSignIn,
  onGetHelp,
  onClick,
  connectedLabel = "Connected",
  connectingLabel = "Connecting…",
  failedLabel = "Couldn’t connect. Move closer to the internet box and try again.",
  signInHint = "Sign in on this network’s page to use the internet",
  lockedLabel = "Needs a password",
  retryLabel = "Try again",
  signInLabel = "Sign in",
  noInternetLabel = "Connected, but no internet",
  getHelpLabel = "Get help",
  chevron = true,
  className,
  ...props
}: WifiNetworkRowProps) {
  const signalIcon = signal === undefined ? undefined : <WifiSignal strength={signal} />;
  switch (state) {
    case undefined:
      return (
        <ListRow title={name} leading={signalIcon} chevron={chevron} onClick={onClick} className={cn("min-h-[76px]", className)} {...props}
          trailing={locked ? (
            <svg role="img" aria-label={lockedLabel} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-muted-foreground">
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              <rect x="5" y="11" width="14" height="10" rx="2" />
            </svg>
          ) : undefined} />
      );
    case "connected":
      return (
        <ListRow title={name} subtitle={connectedLabel} leading={<Check aria-hidden size={30} strokeWidth={2.6} className="flex-none text-ok" />}
          trailing={signalIcon} chevron={onClick !== undefined} onClick={onClick} className={cn(raised, className)} {...props} />
      );
    case "connecting":
      return (
        <ListRow role="status" title={name} subtitle={connectingLabel} leading={<Spinner size="lg" aria-hidden />} trailing={signalIcon}
          className={cn(raised, className)} {...props} />
      );
    case "failed":
      return (
        <ListRow role="alert" title={name} subtitle={failedLabel} leading={slashed} className={cn(raised, className)} {...props}
          trailing={<Button variant="prominent" size="pill" onClick={onRetry}>{retryLabel}</Button>} />
      );
    case "signIn":
      return (
        <ListRow title={name} subtitle={signInHint} leading={signalIcon ?? slashed} className={cn(raised, className)} {...props}
          trailing={<Button variant="prominent" size="pill" onClick={onSignIn}>{signInLabel}</Button>} />
      );
    case "noInternet":
      return (
        <ListRow role="status" title={name} subtitle={noInternetLabel} leading={<WifiSignal size={30} strength={3} noInternet />} className={cn(raised, className)} {...props}
          trailing={onGetHelp && <Button variant="prominent" size="pill" onClick={onGetHelp}>{getHelpLabel}</Button>} />
      );
  }
}
