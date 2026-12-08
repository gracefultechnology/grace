// spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Input, PageText, Panel, SignalBadge } from "@repo/ui";
import { Check } from "lucide-react";
import { useState } from "react";
import {
  type GroceryCartItem,
  type GroceryCatalogProduct,
  type GrocerySelectedOption,
  type ItemSubstitutionRule,
  formatMoneyCents,
} from "../care/groceryTypes.ts";

export type ItemCustomizationSheetProps = {
  readonly product: GroceryCatalogProduct | null;
  readonly cartItem: GroceryCartItem | undefined;
  readonly onClose: () => void;
  readonly onSave: (result: {
    readonly product: GroceryCatalogProduct;
    readonly selectedOptions: readonly GrocerySelectedOption[];
    readonly notes: string;
    readonly substitutionRule: ItemSubstitutionRule;
    readonly backupItemName: string;
  }) => void;
};

const substitutionChoices: readonly { readonly value: ItemSubstitutionRule; readonly label: string }[] = [
  { value: "Default", label: "Use order default" },
  { value: "PickSimilar", label: "Pick similar" },
  { value: "AskMeFirst", label: "Ask me first" },
  { value: "AskCaregiver", label: "Ask caregiver" },
  { value: "SkipAndRefund", label: "Skip & refund" },
];

function initialOptionsFor(product: GroceryCatalogProduct, cartItem: GroceryCartItem | undefined): readonly GrocerySelectedOption[] {
  if (cartItem !== undefined && cartItem.selectedOptions.length > 0) return cartItem.selectedOptions;
  const defaults: GrocerySelectedOption[] = [];
  for (const group of product.customizations) {
    for (const opt of group.options) {
      if (opt.defaultQty > 0 && opt.isAvailable) {
        defaults.push({ optionId: opt.optionId, name: opt.name, priceCents: opt.priceCents, quantity: opt.defaultQty });
      }
    }
  }
  return defaults;
}

function ItemCustomizationForm({
  product,
  cartItem,
  onClose,
  onSave,
}: {
  readonly product: GroceryCatalogProduct;
  readonly cartItem: GroceryCartItem | undefined;
  readonly onClose: () => void;
  readonly onSave: ItemCustomizationSheetProps["onSave"];
}) {
  const [selected, setSelected] = useState<readonly GrocerySelectedOption[]>(() => initialOptionsFor(product, cartItem));
  const [notes, setNotes] = useState(cartItem?.notes ?? "");
  const [subRule, setSubRule] = useState<ItemSubstitutionRule>(cartItem?.substitutionRule ?? "Default");
  const [backupItem, setBackupItem] = useState(cartItem?.backupItemName ?? "");

  const toggleOption = (groupId: string, optionId: string, name: string, priceCents: number, singleChoice: boolean, maxChoices: number) => {
    setSelected((prev) => {
      const group = product.customizations.find((g) => g.customizationId === groupId);
      const groupOptIds = new Set(group?.options.map((o) => o.optionId) ?? []);
      const exists = prev.some((o) => o.optionId === optionId);
      if (singleChoice) {
        const withoutGroup = prev.filter((o) => !groupOptIds.has(o.optionId));
        return [...withoutGroup, { optionId, name, priceCents, quantity: 1 }];
      }
      if (exists) {
        return prev.filter((o) => o.optionId !== optionId);
      }
      const currentInGroup = prev.filter((o) => groupOptIds.has(o.optionId)).length;
      if (maxChoices > 0 && currentInGroup >= maxChoices) return prev;
      return [...prev, { optionId, name, priceCents, quantity: 1 }];
    });
  };

  return (
    <DialogContent className="max-h-[85vh] max-w-[640px] gap-4 overflow-y-auto">
      <DialogTitle>{product.name}</DialogTitle>
      <PageText tone="secondary">
        {formatMoneyCents(product.priceCents)}{product.unitLabel ? ` · ${product.unitLabel}` : ""}
        {product.isWeighted ? " · Estimated by weight" : ""}
      </PageText>

      {product.customizations.map((group) => {
        const singleChoice = group.maxChoiceOptions === 1;
        return (
          <Panel key={group.customizationId} variant="white" className="flex flex-col gap-2.5 p-4 shadow-tile">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-body font-bold text-foreground">{group.name}</div>
              <div className="flex items-center gap-2">
                {group.minChoiceOptions > 0 ? <SignalBadge tone="info" size="sm">Required</SignalBadge> : null}
                {group.chargeThreshold > 0 ? (
                  <SignalBadge tone="ok" size="sm">{group.chargeThreshold} included free</SignalBadge>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {group.options.map((opt) => {
                const isSelected = selected.some((s) => s.optionId === opt.optionId);
                return (
                  <Button
                    key={opt.optionId}
                    variant="tinted"
                    size="compact"
                    disabled={!opt.isAvailable}
                    aria-pressed={isSelected}
                    className={isSelected ? "bg-card text-primary shadow-raised ring-2 ring-primary" : undefined}
                    onClick={() => toggleOption(group.customizationId, opt.optionId, opt.name, opt.priceCents, singleChoice, group.maxChoiceOptions)}
                  >
                    {isSelected ? <Check size={18} aria-hidden /> : null}
                    {opt.name}
                    {opt.priceCents > 0 ? ` (+${formatMoneyCents(opt.priceCents)})` : ""}
                  </Button>
                );
              })}
            </div>
          </Panel>
        );
      })}

      <Panel variant="white" className="flex flex-col gap-2.5 p-4 shadow-tile">
        <label htmlFor="item-shopper-note" className="text-body font-bold text-foreground">
          Note for your shopper
        </label>
        <Input
          id="item-shopper-note"
          placeholder="For example: slightly green bananas, thin slices"
          value={notes}
          onChange={(event) => setNotes(event.currentTarget.value)}
        />
      </Panel>

      <Panel variant="white" className="flex flex-col gap-3 p-4 shadow-tile">
        <div className="text-body font-bold text-foreground">If this item is out of stock</div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Item substitution preference">
          {substitutionChoices.map((choice) => (
            <Button
              key={choice.value}
              role="radio"
              aria-checked={subRule === choice.value}
              variant="tinted"
              size="compact"
              className={subRule === choice.value ? "bg-card text-primary shadow-raised ring-2 ring-primary" : undefined}
              onClick={() => setSubRule(choice.value)}
            >
              {choice.label}
            </Button>
          ))}
        </div>
        {subRule === "PickSimilar" || subRule === "AskMeFirst" ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="item-backup-name" className="text-detail font-semibold text-muted-foreground">
              Specific backup item (optional)
            </label>
            <Input
              id="item-backup-name"
              placeholder="For example: Organic 2% Milk or Oat Milk"
              value={backupItem}
              onChange={(event) => setBackupItem(event.currentTarget.value)}
            />
          </div>
        ) : null}
      </Panel>

      <DialogActions>
        <Button
          variant="prominent"
          size="pill"
          onClick={() => {
            onSave({
              product,
              selectedOptions: selected,
              notes: notes.trim(),
              substitutionRule: subRule,
              backupItemName: backupItem.trim(),
            });
            onClose();
          }}
        >
          <Check size={20} aria-hidden />
          Save item options
        </Button>
        <Button variant="tinted" size="pill" onClick={onClose}>
          Cancel
        </Button>
      </DialogActions>
    </DialogContent>
  );
}

export function ItemCustomizationSheet({ product, cartItem, onClose, onSave }: ItemCustomizationSheetProps) {
  return (
    <Dialog open={product !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      {product !== null ? (
        <ItemCustomizationForm
          key={product.productId}
          product={product}
          cartItem={cartItem}
          onClose={onClose}
          onSave={onSave}
        />
      ) : null}
    </Dialog>
  );
}
