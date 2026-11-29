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
    subtitle: "billing@example.com",
    needsRotation: true,
    seniorAutofillOnly: true,
    scopes: [{ label: "Encrypted", tone: "ok" }],
    actionLabel: "Rotate",
    onAction: rotateCredential,
  },
  examples: {
    "Verified Document": {
      kind: "document",
      title: "Medicare Supplement Card",
      subtitle: "Insurance card",
      needsRotation: false,
      seniorAutofillOnly: false,
      scopes: [
        { label: "Senior & caregiver", tone: "ok" },
        { label: "Grace can use", tone: "info" },
        { label: "Shareable on calls", tone: "lavender" },
      ],
      actionLabel: "Scopes",
      onAction: manageDocument,
    },
    "Quarantined Secret": {
      kind: "document",
      title: "Scanned Notebook Page",
      subtitle: "Grace will not read this page",
      needsRotation: false,
      seniorAutofillOnly: false,
      quarantined: true,
      scopes: [{ label: "Caregiver only", tone: "neutral" }],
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
