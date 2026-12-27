import type { ComponentProps } from "react";
import { cn } from "../lib/cn.ts";
import { PageText } from "./PageHeading.tsx";
import { Panel } from "./Panel.tsx";

export type SettingsAboutProps = ComponentProps<"section"> & {
  /** The tablet and its version, such as "Grace tablet · version 0.1". */
  device: string;
  /** Optional update check line when the host actually checked; omitted when no check happened. */
  status?: string;
};

/**
 * Settings' About page: the tablet's name and version, and an update line only when the host reported a check.
 * @model spec/app/shell.md
 * @design packages/design-system/design.md#windows
 */
export function SettingsAbout({ device, status, className, ...props }: SettingsAboutProps) {
  return (
    <section aria-label="About this tablet" className={cn("font-sans", className)} {...props}>
      <Panel className="mt-[18px]">
        <PageText>{device}</PageText>
        {status ? <PageText tone="secondary" className="mt-1.5">{status}</PageText> : null}
      </Panel>
    </section>
  );
}
