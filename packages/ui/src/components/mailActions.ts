import { createElement, type ReactNode } from "react";
import { cn } from "../lib/cn.ts";
import { press } from "./buttonStyles.ts";
import { Spinner } from "./Spinner.tsx";

export type MailSaveStatus = "saving" | "saved" | "failed";

export type MailActionStatusLabels = Record<MailSaveStatus, string> & { retry: string };

export const mailActionStatusLabels: MailActionStatusLabels = {
  saving: "Saving to Files…",
  saved: "Saved to Files",
  failed: "Couldn’t save. Try again.",
  retry: "Try again",
};

export const appButton = "leading-none transition-none disabled:text-grace-ink disabled:opacity-40";

export const appProminent = "leading-none active:scale-100 active:bg-primary";

export const headerPill = cn(press, "text-grace-ink active:scale-97 active:bg-transparent");

export const pendingMark = (pending: boolean, icon: ReactNode) => (pending ? createElement(Spinner, { size: "md", "aria-hidden": true }) : icon);
