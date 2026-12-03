import { cn } from "../lib/cn.ts";

export const press = "[transition:transform_var(--transition-duration-press)_var(--ease-spring),background-color_var(--transition-duration-press)_ease] active:scale-105 motion-reduce:active:scale-100";

export const pillPress = cn(press, "active:bg-transparent");
