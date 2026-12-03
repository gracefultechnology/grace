import { cva } from "class-variance-authority";
import { focusRing } from "../lib/cn.ts";

export type MenuSurface = "glass" | "page";

export const menuPanel = cva("z-50 flex flex-col gap-2 rounded-menu p-2 outline-none", {
  variants: {
    surface: {
      glass: "min-w-[286px] bg-glass/86 shadow-menu backdrop-blur-panel backdrop-saturate-160",
      page: "min-w-[336px] bg-glass/95 shadow-elevation-popover",
    },
  },
  defaultVariants: { surface: "glass" },
});

export const menuOption = cva(
  [focusRing, "flex w-full cursor-pointer items-center gap-2 rounded-full px-[22px] text-body font-bold text-grace-ink outline-none select-none data-[disabled]:text-grace-ink/38"],
  {
    variants: {
      surface: {
        glass: "h-16 bg-glass/70 data-[highlighted]:bg-glass",
        page: "h-15 flex-none justify-start bg-panel",
      },
      selected: { true: "bg-card text-primary shadow-raised data-[highlighted]:bg-card", false: "" },
    },
    defaultVariants: { surface: "glass", selected: false },
  },
);
