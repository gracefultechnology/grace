import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { HomeServiceCardProps } from "./HomeServiceCard.tsx";

const openService = fn();

export const callFamilyCard: HomeServiceCardProps = {
  title: "Call Family",
  status: "Trusted circle video & voice",
  badge: "Live captions",
  badgeTone: "info",
  rows: [{ id: "anna", label: "Anna", detail: "Available now", badge: "Online", badgeTone: "ok" }],
  actionLabel: "Call",
  onClick: openService,
};

export const medicationsCard: HomeServiceCardProps = {
  title: "Medications",
  status: "2 of 3 taken today",
  badge: "1 due",
  badgeTone: "signal",
  rows: [
    { id: "lisinopril", label: "Lisinopril 10mg", detail: "Morning · 8:00 am", badge: "Taken", badgeTone: "ok" },
    { id: "atorvastatin", label: "Atorvastatin 20mg", detail: "Evening · 8:00 pm", badge: "Due", badgeTone: "warn" },
  ],
  onClick: openService,
};

export const emergencyHelpCard: HomeServiceCardProps = {
  title: "Emergency Help",
  status: "24/7 SOS & care circle alert",
  badge: "SOS Ready",
  tone: "emergency",
  rows: [{ id: "tier1", label: "Press for immediate help", detail: "Calls responder & alerts family" }],
  actionLabel: "Open SOS",
  onClick: openService,
};

export const meta: ComponentMeta<HomeServiceCardProps> = {
  args: { ...callFamilyCard, className: "h-[270px] w-[511px]" },
  examples: {
    Medications: { ...medicationsCard, className: "h-[270px] w-[511px]" },
    Emergency: { ...emergencyHelpCard, className: "h-[270px] w-[511px]" },
    Compact: { ...callFamilyCard, compact: true, className: "h-[200px] w-[334px]" },
  },
  decorator: (story) => <div className="bg-gradient-frame-soft p-12">{story()}</div>,
  play: {
    Default: tapCalls("Call Family Trusted circle video & voice", openService, { rest: true }),
  },
};
