import { cn } from "../lib/cn.ts";

export const fieldCapsule =
  "flex h-16 w-full items-center gap-3 rounded-full bg-glass/62 px-[26px] text-body-lg leading-none font-normal text-foreground shadow-capsule has-[input:disabled]:opacity-40 has-aria-invalid:shadow-field-error";

export const inputWords =
  "min-w-0 outline-none placeholder:text-field-placeholder disabled:cursor-not-allowed [&::-webkit-search-cancel-button]:appearance-none";

export const bareInput = cn(inputWords, "h-full flex-1 bg-transparent");
