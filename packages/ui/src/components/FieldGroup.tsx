import { useId, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../lib/cn.ts";
import { Label } from "./Label.tsx";

const textInputs = (form: HTMLFormElement) =>
  Array.from(form.elements).filter((element): element is HTMLInputElement => element instanceof HTMLInputElement && !element.disabled && !["hidden", "checkbox", "radio", "button", "submit"].includes(element.type));

const nextOnEnter = (event: KeyboardEvent<HTMLDivElement>) => {
  const field = event.target;
  if (event.key !== "Enter" || event.nativeEvent.isComposing || !(field instanceof HTMLInputElement) || !field.form) return;
  const fields = textInputs(field.form);
  const next = fields[fields.indexOf(field) + 1];
  if (!next) return;
  event.preventDefault();
  next.focus();
};

export type FieldGroupProps = ComponentProps<"div"> & {
  /** The last answer was refused: the card's ring turns `destructive`. */
  invalid?: boolean;
};

/**
 * Fields filled in together, as one grouped card (iOS inset grouped): white, a line between rows, and the focus or
 * error ring on the card, not on a row. Return in a row's field moves to the next field of the form; on the last it
 * submits the form. Its rows are `FieldRow`s or `TextField`s with `variant="row"`.
 * @design packages/design-system/design.md#forms
 */
export function FieldGroup({ invalid = false, className, ...props }: FieldGroupProps) {
  return (
    <div
      onKeyDown={nextOnEnter}
      className={cn("max-w-[620px] divide-y divide-border rounded-window bg-card shadow-raised font-sans", invalid ? "shadow-field-error" : "focus-within:shadow-field-focus", className)}
      {...props}
    />
  );
}

export const rowAction = "-mr-2.5 h-11 px-[18px] text-control leading-none";

export type FieldRowProps = Omit<ComponentProps<"div">, "children"> & {
  /** The row's name, above its value: "Password". */
  label: string;
  /** The id of the row's field: a tap anywhere on the row then puts the cursor in it. Without it the row is a group its label names. */
  htmlFor?: string;
  /** A note under the label, saying only what the row cannot: "The name people see on your emails." */
  hint?: ReactNode;
  /** A word button at the row's end, such as Show or Change; give it the `rowAction` classes. */
  action?: ReactNode;
  /** The row's value: its field, or what was chosen. */
  children: ReactNode;
};

/** One row of a `FieldGroup`: its label over its value, with no edge of its own (prototype `.frow`). */
export function FieldRow({ label, htmlFor, hint, action, children, className, ...props }: FieldRowProps) {
  const id = useId();
  return (
    <div role={htmlFor ? undefined : "group"} aria-labelledby={htmlFor ? undefined : id} className={cn("relative px-[26px] pt-3.5 pb-2.5 has-[input:not([aria-hidden]):disabled]:opacity-40", className)} {...props}>
      <Label id={id} htmlFor={htmlFor} className={cn(htmlFor && "cursor-text after:absolute after:inset-0")}>
        {label}
      </Label>
      {hint !== undefined && <p className="mb-1 text-label font-medium text-muted-foreground">{hint}</p>}
      <div className="relative flex min-h-11 items-center gap-3 text-body-lg leading-none font-normal text-foreground">
        {children}
        {action !== undefined && <span className="ml-auto flex shrink-0">{action}</span>}
      </div>
    </div>
  );
}

/** A form's buttons under its card, each the card's full width: the main one first, a tinted second choice below. */
export function FormActions({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("mt-[22px] flex max-w-[620px] flex-col gap-3 [&>button]:w-full", className)} {...props} />;
}
