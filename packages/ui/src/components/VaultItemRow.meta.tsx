import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { VaultItemRowProps } from "./VaultItemRow.tsx";

const rotateCredential = fn();
const manageDocument = fn();

export const meta: ComponentMeta<VaultItemRowProps> = {
  args: {
    kind: "password",
    title: "City Water Portal",
    subtitle: "billing@example.com · Epoch #2",
    needsRotation: true,
    seniorAutofillOnly: true,
    flagSecure: true,
    scopes: [{ label: "E2EE", tone: "ok" }],
    actionLabel: "Rotate",
    onAction: rotateCredential,
  },
  examples: {
    "Verified Document": {
      kind: "document",
      title: "Medicare Supplement Card",
      subtitle: "Insurance Card · Verified",
      needsRotation: false,
      seniorAutofillOnly: false,
      flagSecure: false,
      scopes: [
        { label: "Senior & Caregiver", tone: "ok" },
        { label: "Agent Context", tone: "info" },
        { label: "External Calls", tone: "lavender" },
      ],
      actionLabel: "Scopes",
      onAction: manageDocument,
    },
    "Quarantined Secret": {
      kind: "document",
      title: "Scanned Notebook Page",
      subtitle: "Blocked from OCR & RAG indexing",
      needsRotation: false,
      seniorAutofillOnly: false,
      flagSecure: true,
      quarantined: true,
      scopes: [{ label: "Caregiver Only", tone: "neutral" }],
      actionLabel: "Move to Vault",
      onAction: manageDocument,
    },
  },
  decorator: (story) => <div className="max-w-[560px] bg-background p-6">{story()}</div>,
  play: {
    Default: tapCalls("Rotate City Water Portal", rotateCredential, { rest: true }),
    "Verified Document": tapCalls("Scopes Medicare Supplement Card", manageDocument, { rest: true }),
  },
};
