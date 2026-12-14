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
    privacyNote: "Your street address stays private until you approve.",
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
      privacyNote: "No health details or account passwords are shared with your bank link.",
    },
    "Needs Inspection": {
      category: "grocery",
      title: "Weekly Grocery Cart",
      vendor: "Fresh Market via Instacart",
      amount: "$78.40",
      anomalyLabel: "Over $50 cap",
      requireInspection: true,
      inspected: false,
      privacyNote: "Only the delivery address and items are shared. No health notes.",
    },
    Pharmacy: {
      category: "pharmacy",
      title: "Monthly Refill Pickup",
      vendor: "Corner Pharmacy",
      amount: "$12.00",
      items: [{ id: "copay", label: "Prescription co-pay", amount: "$12.00" }],
      privacyNote: "The pharmacy only sees the pickup name, never the full medication list.",
    },
    Appointment: {
      category: "appointment",
      title: "Eye Check-up Booking",
      vendor: "Lakeside Eye Care",
      amount: "$0.00",
      privacyNote: "Only the date and time are shared with the clinic.",
    },
    Ride: {
      category: "ride",
      title: "Return Ride from Clinic",
      vendor: "Uber Health WAV",
      amount: "$24.50",
      anomalyLabel: undefined,
      items: [{ id: "trip", label: "Wheelchair-accessible curbside pickup", amount: "$24.50" }],
      privacyNote: "Only a curbside pickup note is shared. No medical details.",
    },
  },
  decorator: (story) => <div className="max-w-[460px] bg-surface-subtle p-6">{story()}</div>,
  play: {
    Default: tapCalls("Approve", approveQuote, { rest: true }),
    "Needs Inspection": tapCalls("Inspect Quote", inspectQuote, { rest: true }),
  },
};
