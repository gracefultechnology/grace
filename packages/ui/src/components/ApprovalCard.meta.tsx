import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { ApprovalCardProps } from "./ApprovalCard.tsx";

const approveQuote = fn();
const declineQuote = fn();
const inspectQuote = fn();

export const meta: ComponentMeta<ApprovalCardProps> = {
  args: {
    category: "home-service",
    title: "Kitchen Sink Leak Repair",
    vendor: "Mike’s Plumbing Co.",
    amount: "$145.00",
    anomalyLabel: "Over $50 cap",
    items: [
      { id: "diag", label: "Service call & valve inspection", amount: "$65.00" },
      { id: "parts", label: "Replacement gasket & labor", amount: "$80.00" },
    ],
    privacyNote: "Zone-2 boundary: street address stays withheld until caregiver approval.",
    onApprove: approveQuote,
    onDecline: declineQuote,
    onInspect: inspectQuote,
  },
  examples: {
    "Bill Anomaly": {
      category: "bill",
      title: "City Water Utility Bill",
      vendor: "City Water Dept",
      amount: "$184.20",
      anomalyLabel: "42% above rolling average",
      items: [{ id: "water", label: "November metered service", amount: "$184.20" }],
      privacyNote: "Zone-2 scrubbed: zero PHI or account credentials shared with Plaid.",
    },
    "Needs Inspection": {
      category: "grocery",
      title: "Weekly Grocery Cart",
      vendor: "Fresh Market via Instacart",
      amount: "$78.40",
      anomalyLabel: "Over $50 cap",
      requireInspection: true,
      inspected: false,
      privacyNote: "Zone-2 scrubbed: delivery address and item SKUs only; zero health notes.",
    },
    Ride: {
      category: "ride",
      title: "Return Ride from Clinic",
      vendor: "Uber Health WAV",
      amount: "$24.50",
      anomalyLabel: undefined,
      items: [{ id: "trip", label: "Wheelchair-accessible curbside pickup", amount: "$24.50" }],
      privacyNote: "Curbside mobility note only; zero medical diagnosis shared.",
    },
  },
  decorator: (story) => <div className="max-w-[460px] bg-surface-subtle p-6">{story()}</div>,
  play: {
    Default: tapCalls("Approve", approveQuote, { rest: true }),
    "Needs Inspection": tapCalls("Inspect Quote", inspectQuote, { rest: true }),
  },
};
