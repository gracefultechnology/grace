import { useRef, type ComponentProps, type ReactNode } from "react";
import * as Popover from "@radix-ui/react-popover";
import { cn } from "../lib/cn.ts";
import { usePortalContainer } from "../lib/portal.tsx";
import { Button } from "./Button.tsx";
import { CalendarGlyph } from "./CalendarIcon.tsx";
import { FieldGroup, FieldRow, rowAction } from "./FieldGroup.tsx";
import { menuOption, menuPanel } from "./Menu.tsx";
import { SegmentedControl } from "./SegmentedControl.tsx";
import { Switch } from "./Switch.tsx";
import { TextField } from "./TextField.tsx";

export interface CalendarChoice {
  value: string;
  label: string;
}

export type CalendarPickerFieldProps = {
  /** The field's name: "Day". */
  label: string;
  /** The value, as the app formats it: "Friday, November 13". */
  value: string;
  /** The icon before it, 24px. */
  icon: ReactNode;
  /** What a person can choose. */
  choices: CalendarChoice[];
  /** The chosen choice's value. */
  selected?: string;
  /** Whether the list is open. */
  open: boolean;
  /** Called when the list opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** Called with the value a person picks. */
  onPick?: (value: string) => void;
  /** The words on the button that opens the list. */
  changeLabel?: string;
  /** The field waits, faded, while the form is being saved. */
  disabled?: boolean;
};

/** A form row whose value is picked from a list under it: Day and Time (prototype `.frow` with `.apop`). */
export function CalendarPickerField({ label, value, icon, choices, selected, open, onOpenChange, onPick, changeLabel = "Change", disabled = false }: CalendarPickerFieldProps) {
  const returnFocusRef = useRef(false);
  const portalContainer = usePortalContainer();
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Anchor asChild>
        <FieldRow
          label={label}
          aria-disabled={disabled || undefined}
          className={cn(disabled && "opacity-40")}
          action={
            <Popover.Trigger asChild>
              <Button variant="tinted" size="compact" className={cn(rowAction, "transition-none disabled:text-grace-ink")} aria-label={`${changeLabel} ${label}`} disabled={disabled}>
                {changeLabel}
              </Button>
            </Popover.Trigger>
          }
        >
          <span className="flex shrink-0">{icon}</span>
          <span className="min-w-0 flex-1 truncate py-1">{value}</span>
        </FieldRow>
      </Popover.Anchor>
      <Popover.Portal container={portalContainer ?? undefined}>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={-12}
          aria-label={label}
          onOpenAutoFocus={(event) => {
            returnFocusRef.current = false;
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          onEscapeKeyDown={() => {
            returnFocusRef.current = true;
          }}
          onCloseAutoFocus={(event) => {
            if (!returnFocusRef.current) event.preventDefault();
            returnFocusRef.current = false;
          }}
          className={cn(menuPanel({ surface: "page" }), "max-h-[376px] overflow-auto font-sans [scrollbar-width:none]")}
        >
          {choices.map((choice) => (
            <button
              key={choice.value}
              type="button"
              aria-pressed={choice.value === selected}
              onClick={() => onPick?.(choice.value)}
              className={cn(menuOption({ surface: "page", selected: choice.value === selected }))}
            >
              {choice.label}
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

type Choices = {
  options: string[];
  value: string;
  onChange?: (value: string) => void;
};

export type CalendarEventFormProps = Omit<ComponentProps<"form">, "title"> & {
  /** The event's name as typed. */
  title: string;
  /** Called as the name is typed. */
  onTitleChange?: (title: string) => void;
  /** The place as typed. */
  where: string;
  /** Called as the place is typed. */
  onWhereChange?: (where: string) => void;
  /** The Day field: its value, choices and list. */
  day: Omit<CalendarPickerFieldProps, "label" | "icon">;
  /** The Time field: its value, choices and list. */
  time: Omit<CalendarPickerFieldProps, "label" | "icon">;
  /** How it repeats: "Never", "Every week", "Every month". */
  repeat: Choices;
  /** When to remind: "No", "Day before", "1 hour before". */
  remind: Choices;
  /** Whether it is marked important, drawn in red on the calendar; without it the switch is not offered. */
  important?: { checked: boolean; onCheckedChange?: (checked: boolean) => void };
  /** Every field waits, faded, while the appointment is being saved. */
  disabled?: boolean;
  /** The fields' names and the title's example. */
  labels?: {
    title: string;
    titlePlaceholder: string;
    day: string;
    time: string;
    where: string;
    wherePlaceholder: string;
    repeat: string;
    remind: string;
    important: string;
    importantLine: string;
  };
};

const defaultLabels = {
  title: "What",
  titlePlaceholder: "For example: Bridge club",
  day: "Day",
  time: "Time",
  where: "Where (optional)",
  wherePlaceholder: "Add a place",
  repeat: "Repeats",
  remind: "Remind me",
  important: "Important",
  importantLine: "Shows in red on your calendar",
};

function ChoiceField({ label, options, value, onChange, disabled }: Choices & { label: string; disabled: boolean }) {
  return (
    <FieldRow label={label}>
      <SegmentedControl
        aria-label={label}
        size="sm"
        className="my-1.5 flex-1 [&>button]:leading-[normal]"
        value={value}
        disabled={disabled}
        onValueChange={(v) => v && onChange?.(v)}
        options={options.map((o) => ({ value: o, label: o }))}
      />
    </FieldRow>
  );
}

function ImportantField({ label, line, checked, onCheckedChange, disabled }: NonNullable<CalendarEventFormProps["important"]> & { label: string; line: string; disabled: boolean }) {
  return (
    <FieldRow
      label={label}
      aria-disabled={disabled || undefined}
      className={cn(disabled && "opacity-40")}
      action={<Switch aria-label={label} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled || !onCheckedChange} />}
    >
      <span aria-hidden className={cn("h-7 w-[3px] rounded-full", checked ? "bg-alert" : "bg-lavender")} />
      {line}
    </FieldRow>
  );
}

/**
 * A new or changed appointment, as three grouped cards in a centred column: what and where, then day and time, then how
 * it repeats, when to remind and whether it is important (prototype `calForm`, with the owner's Important switch for the
 * prototype's red marking). Return moves from What to Where, then submits the form; its window's Save is its main button.
 * @model spec/app/calendar.md
 * @design packages/design-system/design.md#forms
 */
export function CalendarEventForm({ title, onTitleChange, where, onWhereChange, day, time, repeat, remind, important, disabled = false, labels = defaultLabels, className, ...props }: CalendarEventFormProps) {
  return (
    <form tabIndex={disabled ? 0 : undefined} className={cn("mx-auto flex max-w-[620px] flex-col gap-4 font-sans outline-none", className)} {...props}>
      <FieldGroup>
        <TextField variant="row" label={labels.title} placeholder={labels.titlePlaceholder} value={title} disabled={disabled} enterKeyHint="next" autoFocus onChange={(e) => onTitleChange?.(e.target.value)} />
        <TextField variant="row" label={labels.where} placeholder={labels.wherePlaceholder} value={where} disabled={disabled} enterKeyHint="go" onChange={(e) => onWhereChange?.(e.target.value)} />
      </FieldGroup>
      <FieldGroup>
        <CalendarPickerField label={labels.day} icon={<CalendarGlyph name="calendar" strokeWidth={2} />} disabled={disabled} {...day} />
        <CalendarPickerField label={labels.time} icon={<CalendarGlyph name="clock" strokeWidth={2} />} disabled={disabled} {...time} />
      </FieldGroup>
      <FieldGroup>
        <ChoiceField label={labels.repeat} disabled={disabled} {...repeat} />
        <ChoiceField label={labels.remind} disabled={disabled} {...remind} />
        {important && <ImportantField label={labels.important} line={labels.importantLine} disabled={disabled} {...important} />}
      </FieldGroup>
    </form>
  );
}
