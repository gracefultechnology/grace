// spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"; spec/app/execution.md, "Story: Get help on the website I chose"
import { Schema } from "effect";
import { LinkObservation } from "../src/nativePage.schema.ts";

export const checkoutFields = ["Card number", "Expiration date", "CVV", "Password", "One-time code"];
export const checkoutCommits = ["Pay", "Place order", "Request Comfort", "Request Black", "Cancel ride", "Cancel booking", "Clear cart", "Cancel task", "Book task", "Remove account", "Post", "Comment", "Share", "Delete", "Repost", "Reshare"];

export function checkoutObservation() {
  const url = "https://another-store.example/checkout";
  const base = { tag: "button", role: "button", type: "button", href: null, inViewport: true, disabled: false, sensitive: null, form: null };
  return Schema.decodeUnknownSync(LinkObservation)({
    documentId: "checkout", frameScope: "main",
    result: {
      snapshotId: "snap-confirm-1", complete: true, readyState: "complete", domRevision: 1,
      url, title: "Payment", blockers: [],
      elements: [
        ...checkoutFields.map((label, i) => ({ ...base, id: `secret-${i}`, type: "text", role: "textbox", tag: "input", label, value: `sensitive-field-canary-${i}` })),
        ...checkoutCommits.map((label, i) => ({ ...base, id: `commit-${i}`, label })),
        { ...base, id: "account", tag: "a", role: "menuitem", label: "Log out" },
        { ...base, id: "save", label: "Save", consequence: "commit" },
        { ...base, id: "send", label: "Send", actionTier: "commit" },
        { ...base, id: "consent", label: "Add to playlist", consequence: "person_only" },
        { ...base, id: "shipping", label: "Edit" },
        { ...base, id: "billing", label: "Edit" },
        { ...base, id: "details", label: "More details", inViewport: false },
        { ...base, id: "unavailable", label: "No longer available", disabled: true },
      ],
    },
  });
}
