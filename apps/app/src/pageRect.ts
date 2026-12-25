// spec/app/surface.md, "The page fills the rect the interface measured for it"; spec/app/surface.md, "A Grace control is drawn over the page only after the host routes its rect to Grace"
import type { Rect } from "../gen/app__surface.ts";

/** @throws {never} */
export function rectOf(element: Element, outward: boolean): Rect {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  const [start, end] = outward ? [Math.floor, Math.ceil] : [Math.ceil, Math.floor];
  const x = start(left);
  const y = start(top);
  return { x, y, width: Math.max(0, end(right) - x), height: Math.max(0, end(bottom) - y) };
}

/** @throws {never} */
export function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/** @throws {never} */
export function livePageRect(doc: Document): Rect | undefined {
  const area = doc.querySelector("[data-page-area]");
  return area === null ? undefined : rectOf(area, false);
}

/** @throws {never} */
export function settledControlRects(doc: Document): Rect[] {
  return Array.from(doc.querySelectorAll("[data-settled]"), (control) => rectOf(control, true));
}
