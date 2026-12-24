// spec/app/files.md, "Story: Show Grace a photo or a paper"
import type { ReactNode } from "react";
import { cn } from "../lib/cn.ts";
import { GracePill } from "./Button.tsx";
import { Menu, MenuOption, type MenuProps } from "./Menu.tsx";

const paperclip = (
  <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l8.6-8.6a4 4 0 0 1 5.7 5.7l-8.6 8.6a2 2 0 0 1-2.8-2.8l8-8" />
  </svg>
);

export type AttachOption = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** The modeled action this option starts, for its `data-quint`. */
  action?: string;
};

export type GraceAttachMenuProps = Omit<MenuProps, "trigger" | "children"> & {
  /** What Margaret can attach. */
  options: AttachOption[];
  /** Called with the chosen option's `id`. */
  onChoose?: (id: string) => void;
  /** The pill's words. */
  label?: string;
  /** The story the menu belongs to, for its `data-story`. */
  story?: string;
};

/**
 * The Attach pill of Grace's answer row and its menu, opening upward (prototype `#addB`, `.addpop`).
 * @model spec/app/files.md
 * @design packages/design-system/design.md#grace
 */
export function GraceAttachMenu({ options, onChoose, label = "Attach", story, side = "top", align = "start", sideOffset = 16, className, ...props }: GraceAttachMenuProps) {
  return (
    <Menu
      side={side}
      align={align}
      sideOffset={sideOffset}
      className={cn("w-[286px]", className)}
      trigger={
        <GracePill data-story={story}>
          {paperclip}
          {label}
        </GracePill>
      }
      {...props}
    >
      {options.map((option) => (
        <MenuOption key={option.id} icon={option.icon} data-story={story} data-quint={option.action} className="min-w-[280px]" onSelect={() => onChoose?.(option.id)}>
          {option.label}
        </MenuOption>
      ))}
    </Menu>
  );
}
