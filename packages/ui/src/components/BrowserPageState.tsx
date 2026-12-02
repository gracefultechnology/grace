import type { ComponentProps, ReactNode } from "react";
import { ArrowLeft, Globe, RotateCw, ShieldAlert, Wifi } from "lucide-react";
import { cn } from "../lib/cn.ts";
import { Button } from "./Button.tsx";
import { WifiSlash } from "./Rail.tsx";
import { Spinner } from "./Spinner.tsx";
import { WifiSignal } from "./WifiSignal.tsx";

export type BrowserPageStateKind = "failed" | "offline" | "noInternet" | "blocked" | "checking";

export type BrowserPageStateLabels = {
  failed: (site: string) => string;
  offline: string;
  noInternet: string;
  getHelp: string;
  blocked: string;
  checking: string;
  retry: string;
  back: string;
  connect: string;
};

export type BrowserPageStateProps = ComponentProps<"div"> & {
  kind: BrowserPageStateKind;
  /** The website, as the address shows it: "chase.com". */
  site?: string;
  /** Why, under the heading: the reason the load failed, or the reason Grace stopped the page. */
  message?: string;
  /** Called by Try again, after a failed load. */
  onRetry?: () => void;
  /** Called by Back, after Grace stopped a page; there is no way past the block. */
  onBack?: () => void;
  /** Called by Connect, when the tablet is offline: opens Settings › Wi-Fi. */
  onConnect?: () => void;
  /** Called by Get help, when the tablet is on Wi-Fi and no internet comes through it. */
  onGetHelp?: () => void;
  /** Words to replace, for another language; the rest keep their defaults. */
  labels?: Partial<BrowserPageStateLabels>;
};

const defaultLabels: BrowserPageStateLabels = {
  failed: (site) => `${site} didn’t open`,
  offline: "Not connected to the internet",
  noInternet: "Connected, but no internet",
  getHelp: "Get help",
  blocked: "Grace stopped this page",
  checking: "Checking website…",
  retry: "Try again",
  back: "Back",
  connect: "Connect",
};

const glyph = { size: 22, strokeWidth: 2.2, "aria-hidden": true } as const;

/**
 * Grace's own page in the browser's content area when no website is drawn: a load that failed, no internet,
 * a page Grace stopped for safety (with Back and no way past it), or a website being checked.
 * @model spec/app/browser.md
 * @design packages/design-system/design.md#windows
 */
export function BrowserPageState({ kind, site = "", message, onRetry, onBack, onConnect, onGetHelp, labels: words, className, ...props }: BrowserPageStateProps) {
  const labels = { ...defaultLabels, ...words };
  const heading = { failed: labels.failed(site), offline: labels.offline, noInternet: labels.noInternet, blocked: labels.blocked, checking: labels.checking }[kind];
  const mark: Record<BrowserPageStateKind, ReactNode> = {
    failed: <Globe size={34} strokeWidth={2} />,
    offline: <WifiSlash size={34} />,
    noInternet: <WifiSignal size={34} strength={3} noInternet />,
    blocked: <ShieldAlert size={34} strokeWidth={2} />,
    checking: <Spinner size="lg" label={labels.checking} className="size-[34px]" />,
  };
  const action = {
    failed: onRetry && <Button variant="prominent" size="pill" onClick={onRetry}><RotateCw {...glyph} />{labels.retry}</Button>,
    offline: onConnect && <Button variant="prominent" size="pill" onClick={onConnect}><Wifi {...glyph} />{labels.connect}</Button>,
    noInternet: onGetHelp && <Button variant="prominent" size="pill" onClick={onGetHelp}>{labels.getHelp}</Button>,
    blocked: onBack && <Button variant="tinted" size="pill" onClick={onBack}><ArrowLeft {...glyph} />{labels.back}</Button>,
    checking: null,
  }[kind];
  return (
    <div
      role={kind === "blocked" ? "alert" : "status"}
      className={cn("flex size-full flex-col items-center overflow-y-auto bg-site px-6 pt-32 pb-6 text-center font-sans text-chrome", className)}
      {...props}
    >
      <span
        aria-hidden
        className={cn("flex size-[72px] items-center justify-center rounded-row", kind === "blocked" ? "bg-caution text-destructive inset-ring-[1.5px] inset-ring-destructive/22" : "bg-card text-primary shadow-elevation-panel")}
      >
        {mark[kind]}
      </span>
      <h2 className="mt-6 text-title leading-[34px] font-semibold">{heading}</h2>
      {message && kind !== "checking" && <p className="mt-2.5 max-w-[640px] text-body leading-[26px] text-address-placeholder">{message}</p>}
      {action && <div className="mt-8">{action}</div>}
    </div>
  );
}
