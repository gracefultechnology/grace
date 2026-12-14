import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { HomeServiceCardProps } from "./HomeServiceCard.tsx";

const openService = fn();

export const videoCallingCard: HomeServiceCardProps = {
  title: "Video calling",
  status: "Susan · available",
  badge: "Ready",
  badgeTone: "ok",
  rows: [{ id: "susan", label: "Susan", detail: "Daughter · video call", badge: "Available", badgeTone: "ok" }],
  actionLabel: "Call",
  onClick: openService,
};

export const remindersCard: HomeServiceCardProps = {
  title: "Reminders",
  status: "2 of 3 done today",
  badge: "1 due",
  badgeTone: "signal",
  rows: [
    { id: "morning-pills", label: "Morning pills", detail: "Done 8:04 am", badge: "Done", badgeTone: "ok" },
    { id: "evening-pills", label: "Evening pills", detail: "8:00 pm", badge: "Next", badgeTone: "warn" },
  ],
  onClick: openService,
};

export const ridesCard: HomeServiceCardProps = {
  title: "Rides",
  status: "To Dr. Patel · 9:20 am",
  badge: "Booked",
  badgeTone: "info",
  rows: [{ id: "ride", label: "Dr. Patel · Main St Clinic", detail: "Pickup 9:20 am" }],
  onClick: openService,
};

export const meta: ComponentMeta<HomeServiceCardProps> = {
  args: { ...videoCallingCard, className: "h-[270px] w-[470px]" },
  examples: {
    Reminders: { ...remindersCard, className: "h-[270px] w-[470px]" },
    Rides: { ...ridesCard, className: "h-[270px] w-[470px]" },
    Compact: { ...videoCallingCard, compact: true, className: "h-[200px] w-[334px]" },
  },
  decorator: (story) => <div className="bg-gradient-frame-soft p-12">{story()}</div>,
  play: {
    Default: tapCalls("Video calling Susan · available", openService, { rest: true }),
  },
};
