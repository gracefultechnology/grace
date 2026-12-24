// spec/app/files.md, "Story: Show Grace a photo or a paper"
import { FileText, Image as ImageIcon, X } from "lucide-react";
import type { ComponentProps } from "react";
import { cn, focusRing } from "../lib/cn.ts";
import { PageText } from "./PageHeading.tsx";

export type GraceAttachedItem = { id: string; name: string; detail?: string; picture?: boolean };

export type GraceAttachedProps = Omit<ComponentProps<"div">, "children"> & {
  /** What Grace has been handed, in the order it was attached. */
  items: readonly GraceAttachedItem[];
  /** One is being opened to attach it. */
  busy?: boolean;
  /** Why the last one was not attached, or what leaves the tablet with it. */
  line?: string;
  /** Takes one out, by its `id`. */
  onRemove?: (id: string) => void;
  /** The story these controls belong to, for their `data-story`. */
  story?: string;
};

/**
 * What she has handed Grace, above the answer row: one chip each, whole chip taps it out again, and one plain line.
 * @model spec/app/files.md
 * @design packages/design-system/design.md#grace
 */
export function GraceAttached({ items, busy = false, line, onRemove, story, className, ...props }: GraceAttachedProps) {
  if (items.length === 0 && !busy && !line) return null;
  return (
    <div className={cn("flex flex-col gap-2 rounded-row bg-panel p-3 font-sans shadow-tile", className)} {...props}>
      {items.length > 0 && (
        <ul aria-label="Attached for Grace" className="m-0 flex list-none flex-wrap gap-2 p-0">
          {items.map(({ id, name, detail, picture }) => (
            <li key={id} className="max-w-full">
              <button
                type="button"
                aria-label={`Take out ${name}${detail ? `, ${detail}` : ""}`}
                data-story={story}
                data-quint="detach"
                onClick={() => onRemove?.(id)}
                className={cn(focusRing, "flex min-h-14 max-w-full cursor-pointer items-center gap-3 rounded-row bg-lavender/20 px-4 text-left text-control text-primary active:bg-lavender/30")}
              >
                {picture ? <ImageIcon aria-hidden size={22} className="flex-none" /> : <FileText aria-hidden size={22} className="flex-none" />}
                <span className="min-w-0 truncate font-bold">{name}</span>
                {detail && <span className="flex-none">{detail}</span>}
                <X aria-hidden size={22} strokeWidth={2.4} className="flex-none" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {busy ? <PageText role="status">Opening it…</PageText> : line ? <PageText role="status">{line}</PageText> : null}
    </div>
  );
}
