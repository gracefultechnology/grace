import type { ComponentProps } from "react";
import { cn } from "../lib/cn.ts";
import { fieldCapsule, inputWords } from "./inputStyles.ts";

export type InputProps = Omit<ComponentProps<"input">, "children"> & {
  /** Marks the value as refused, visibly and through `aria-invalid`. */
  invalid?: boolean;
};

/**
 * A single-line text field. Name it with a `Label` or `aria-label`.
 * @design packages/design-system/design.md#buttons
 */
export function Input({ invalid = false, className, ...props }: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn(fieldCapsule, inputWords, "focus:shadow-field-focus disabled:opacity-40 aria-invalid:shadow-field-error aria-invalid:focus:shadow-field-error", className)}
      {...props}
    />
  );
}
