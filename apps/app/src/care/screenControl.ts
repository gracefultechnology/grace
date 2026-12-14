// spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "A remote command acts only when it is current, outside the Stop pill, off protected screens and from the controller"
import type { ScreenMsg, ScreenTarget } from "@repo/shared";
import { Option, Schema } from "effect";

const Percent = Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 100 }));
const Kind = Schema.Literals(["Point", "Tap", "Scroll", "TypeText"]);
const Target = Schema.Literals(["PlainTarget", "StopPillZone", "TabletOnlyControl", "SecretField"]);

const ScreenControlWire = Schema.fromJsonString(Schema.Struct({
  type: Schema.Literal("screenMsg"),
  who: Schema.String,
  msg: Schema.Struct({ kind: Kind, targetViewportEpoch: Schema.Int, target: Schema.optionalKey(Target) }),
  x: Percent,
  y: Percent,
  dx: Schema.optionalKey(Schema.Number),
  dy: Schema.optionalKey(Schema.Number),
  text: Schema.optionalKey(Schema.String),
}));
const decodeWire = Schema.decodeUnknownOption(ScreenControlWire);

export type ScreenControl = {
  readonly who: string;
  readonly msg: ScreenMsg;
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
  readonly text: string;
};

export type RemotePointer = { readonly who: string; readonly x: number; readonly y: number };

/** @throws {never} */
export function currentDocument(): Document | undefined {
  return typeof document === "undefined" ? undefined : document;
}

const safeZoneMarginPx = 24;
const tabletOnlySelector = "[data-tablet-only], [data-safe-zone]";
const secretSelector = "input[type=password], [autocomplete^='cc-'], [autocomplete='one-time-code'], [data-secret]";
const rank: Readonly<Record<ScreenTarget, number>> = { PlainTarget: 0, TabletOnlyControl: 1, SecretField: 2, StopPillZone: 3 };

/** @throws {never} */
export function parseScreenControl(payload: Uint8Array, from: string | undefined): ScreenControl | undefined {
  const decoded = decodeWire(new TextDecoder().decode(payload));
  if (Option.isNone(decoded)) return undefined;
  const wire = decoded.value;
  const who = from ?? wire.who;
  if (who === "" || who !== wire.who) return undefined;
  return {
    who,
    msg: { kind: wire.msg.kind, targetViewportEpoch: wire.msg.targetViewportEpoch, target: wire.msg.target ?? "PlainTarget" },
    x: wire.x,
    y: wire.y,
    dx: wire.dx ?? 0,
    dy: wire.dy ?? 0,
    text: wire.text ?? "",
  };
}

function pointOf(doc: Document, control: Pick<ScreenControl, "x" | "y">): { readonly x: number; readonly y: number } {
  const view = doc.defaultView;
  const width = view?.innerWidth ?? doc.documentElement.clientWidth;
  const height = view?.innerHeight ?? doc.documentElement.clientHeight;
  return { x: (control.x / 100) * width, y: (control.y / 100) * height };
}

function insideSafeZone(doc: Document, x: number, y: number): boolean {
  for (const zone of doc.querySelectorAll("[data-safe-zone]")) {
    const box = zone.getBoundingClientRect();
    if (x >= box.left - safeZoneMarginPx && x <= box.right + safeZoneMarginPx && y >= box.top - safeZoneMarginPx && y <= box.bottom + safeZoneMarginPx) return true;
  }
  return false;
}

/** @throws {never} */
export function classifyScreenTarget(doc: Document, control: Pick<ScreenControl, "x" | "y" | "msg">): ScreenTarget {
  const { x, y } = pointOf(doc, control);
  const local: ScreenTarget = insideSafeZone(doc, x, y)
    ? "StopPillZone"
    : (() => {
        const element = doc.elementFromPoint(x, y);
        if (element === null) return "PlainTarget";
        if (element.closest(secretSelector) !== null) return "SecretField";
        if (element.closest(tabletOnlySelector) !== null || element.closest("[role=dialog]") !== null) return "TabletOnlyControl";
        return "PlainTarget";
      })();
  return rank[local] >= rank[control.msg.target] ? local : control.msg.target;
}

function scrollableFrom(element: Element | null): Element | null {
  for (let node = element; node !== null; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth) return node;
  }
  return null;
}

function typeInto(element: Element, text: string): boolean {
  const field = element.closest("input, textarea");
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) || field.disabled || field.readOnly) return false;
  field.focus();
  const end = field.value.length;
  field.setRangeText(text, end, end, "end");
  field.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}

/** @throws {never} */
export function dispatchScreenControl(doc: Document, control: ScreenControl): boolean {
  const { x, y } = pointOf(doc, control);
  const element = doc.elementFromPoint(x, y);
  if (element === null) return false;
  switch (control.msg.kind) {
    case "Point":
      return false;
    case "Tap":
      if (element instanceof HTMLElement) {
        element.click();
        return true;
      }
      return false;
    case "Scroll": {
      const scroller = scrollableFrom(element) ?? doc.scrollingElement;
      scroller?.scrollBy({ left: control.dx, top: control.dy });
      return scroller !== null;
    }
    case "TypeText":
      return control.text !== "" && typeInto(element, control.text);
  }
}
