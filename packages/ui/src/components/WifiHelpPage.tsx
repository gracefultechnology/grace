import type { ComponentProps } from "react";
import { RotateCw } from "lucide-react";
import { cn } from "../lib/cn.ts";
import { Button } from "./Button.tsx";
import { ListRow } from "./ListRow.tsx";
import { PageHeading, PageText } from "./PageHeading.tsx";
import { WifiNetworkRow } from "./WifiNetworkRow.tsx";

export type WifiHelpStep = { title: string; line: string };

const defaultSteps: WifiHelpStep[] = [
  { title: "Unplug the internet box", line: "Wait 30 seconds, then plug it back in." },
  { title: "Wait two minutes", line: "Its lights settle, and the tablet reconnects by itself." },
  { title: "Still nothing? Call your internet company", line: "There may be an outage. The number is on your bill." },
];

export type WifiHelpPageProps = ComponentProps<"section"> & {
  /** The network the tablet is on. */
  name: string;
  /** What the last Check again found: `checking` while it looks, `still` when there is still no internet. */
  check?: "checking" | "still";
  /** Called by Check again. */
  onCheck?: () => void;
  /** Called by Choose another network. */
  onChooseAnother?: () => void;
  /** What to try, in order. */
  steps?: WifiHelpStep[];
  /** What happened, in plain words. */
  explanation?: string;
  /** The same, once a check found nothing. */
  stillExplanation?: string;
  /** The line under the network while `checking`. */
  checkingLabel?: string;
  /** The line under it when a check found nothing. */
  stillLabel?: string;
  /** The heading over the steps. */
  stepsLabel?: string;
  /** The words of Check again. */
  checkLabel?: string;
  /** The words of Choose another network. */
  chooseAnotherLabel?: string;
  /** Reminder about calling from a phone while offline. */
  callNote?: string;
};

/**
 * Get help, in Settings › Wi-Fi: the tablet is on Wi-Fi and no internet comes through it, so what to try, in order
 * (prototype `wifiPage()` with `W.steps`). The tablet keeps trying by itself.
 * @model spec/app/shell.md
 * @design packages/design-system/design.md#windows
 */
export function WifiHelpPage({
  name,
  check,
  onCheck,
  onChooseAnother,
  steps = defaultSteps,
  explanation = "The tablet is fine, and so is your Wi-Fi. The internet coming into your home has stopped.",
  stillExplanation = "Still no internet. The tablet keeps trying by itself.",
  checkingLabel = "Checking…",
  stillLabel = "Still no internet",
  stepsLabel = "Try this",
  checkLabel = "Check again",
  chooseAnotherLabel = "Choose another network",
  callNote = "Video calls need the internet. You can still call Susan from your phone.",
  className,
  ...props
}: WifiHelpPageProps) {
  return (
    <section aria-label={name} className={cn("font-sans", className)} {...props}>
      {check === "checking" ? (
        <WifiNetworkRow className="mt-1.5" name={name} state="connecting" connectingLabel={checkingLabel} />
      ) : (
        <WifiNetworkRow className="mt-1.5" name={name} state="noInternet" noInternetLabel={check === "still" ? stillLabel : undefined} />
      )}
      <PageText className="mt-[18px]">{check === "still" ? stillExplanation : explanation}</PageText>
      <PageHeading level="section" className="mt-5 mb-2.5">{stepsLabel}</PageHeading>
      <ol className="flex list-none flex-col gap-2.5 p-0">
        {steps.map(({ title, line }, index) => (
          <li key={title}>
            <ListRow title={title} subtitle={line} className="min-h-[84px]"
              leading={<span aria-hidden className="flex size-11 flex-none items-center justify-center rounded-full bg-accent text-body font-bold text-accent-foreground">{index + 1}</span>} />
          </li>
        ))}
      </ol>
      {callNote ? <PageText tone="secondary" className="mt-4">{callNote}</PageText> : null}
      <div className="mt-5 flex flex-wrap gap-3">
        <Button variant="prominent" size="pill" disabled={check === "checking" || !onCheck} onClick={onCheck}>
          <RotateCw aria-hidden size={22} strokeWidth={2.2} />
          {checkLabel}
        </Button>
        <Button variant="tinted" size="pill" disabled={!onChooseAnother} onClick={onChooseAnother}>{chooseAnotherLabel}</Button>
      </div>
    </section>
  );
}
