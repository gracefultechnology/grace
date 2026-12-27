import { type ReactNode, type TouchEvent, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { cn, focusRing } from "../lib/cn.ts";
import { Button, type ButtonProps } from "./Button.tsx";

const glyph = { size: 24, strokeWidth: 2.2, "aria-hidden": true } as const;

export type SizeControl = {
  /** How large it is shown, in percent of the size that fits whole. */
  size: number;
  /** The size it fits whole at. */
  smallest: number;
  largest: number;
  /** Makes it larger; without it Bigger cannot be pressed (the largest size). */
  onBigger?: () => void;
  /** Makes it smaller; without it Smaller cannot be pressed (whole). */
  onSmaller?: () => void;
  /** Called with the size two fingers left it at. */
  onPinch?: (size: number) => void;
  biggerLabel?: string;
  smallerLabel?: string;
  /** Extra attributes for both buttons, such as the story they serve. */
  binding?: Record<`data-${string}`, string>;
};

export type SizeButtonsProps = SizeControl & { variant?: ButtonProps["variant"]; className?: string };

/** Smaller and Bigger, large enough to tap, so nobody needs two fingers. */
export function SizeButtons({ onBigger, onSmaller, biggerLabel = "Bigger", smallerLabel = "Smaller", binding, variant = "tinted", className }: SizeButtonsProps) {
  return (
    <div role="group" aria-label="Size" className={cn("flex gap-3", className)}>
      <Button variant={variant} size="pill" disabled={!onSmaller} onClick={onSmaller} {...binding}>
        <ZoomOut {...glyph} />
        {smallerLabel}
      </Button>
      <Button variant={variant} size="pill" disabled={!onBigger} onClick={onBigger} {...binding}>
        <ZoomIn {...glyph} />
        {biggerLabel}
      </Button>
    </div>
  );
}

function apart({ touches }: TouchEvent) {
  const [a, b] = [touches[0], touches[1]];
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

function keepMiddle(content: HTMLDivElement | null) {
  const frame = content?.parentElement;
  if (!content || !frame) return undefined;
  let { offsetWidth: width, offsetHeight: height } = content;
  const observer = new ResizeObserver(() => {
    const { offsetWidth, offsetHeight } = content;
    if (width > 0 && height > 0) {
      frame.scrollLeft = ((frame.scrollLeft + frame.clientWidth / 2) / width) * offsetWidth - frame.clientWidth / 2;
      frame.scrollTop = ((frame.scrollTop + frame.clientHeight / 2) / height) * offsetHeight - frame.clientHeight / 2;
    }
    width = offsetWidth;
    height = offsetHeight;
  });
  observer.observe(content);
  return () => observer.disconnect();
}

export type SizeFrameProps = Pick<SizeControl, "size" | "smallest" | "largest" | "onPinch"> & {
  children: ReactNode;
  /** Fills the frame's height too, for a photo; without it only the width grows and the page is as tall as it needs. */
  fill?: boolean;
  className?: string;
};

/**
 * A photo or a page of a paper at the size she chose: it scrolls inside its frame once larger, and two fingers change
 * the size as `SizeButtons` do.
 * @model spec/app/files.md
 * @design packages/design-system/design.md#windows
 */
export function SizeFrame({ size, smallest, largest, onPinch, fill = false, className, children }: SizeFrameProps) {
  const pinchRef = useRef<{ from: number; size: number }>(undefined);
  const [pinched, setPinched] = useState<number>();
  const shown = pinched ?? size;
  const start = (event: TouchEvent) => {
    if (onPinch && event.touches.length === 2) pinchRef.current = { from: apart(event) / size, size };
  };
  const move = (event: TouchEvent) => {
    const pinch = pinchRef.current;
    if (!pinch || pinch.from <= 0 || event.touches.length !== 2) return;
    pinch.size = Math.max(smallest, Math.min(largest, Math.round(apart(event) / pinch.from)));
    setPinched(pinch.size);
  };
  const end = () => {
    const pinch = pinchRef.current;
    if (!pinch) return;
    pinchRef.current = undefined;
    setPinched(undefined);
    if (pinch.size !== size) onPinch?.(pinch.size);
  };
  return (
    <div role="group" aria-label="Photo or page" tabIndex={0} className={cn(focusRing, "focus-visible:-outline-offset-3 touch-pan-x touch-pan-y overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)} onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}>
      <div ref={keepMiddle} style={{ width: `${shown}%`, ...(fill ? { height: `${shown}%` } : {}) }}>
        {children}
      </div>
    </div>
  );
}
