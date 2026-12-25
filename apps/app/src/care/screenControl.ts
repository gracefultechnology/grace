// spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "A remote command acts only when it is current, outside the Stop pill, off protected screens and from the controller"
import type { ScreenMsg, ScreenTarget } from "@repo/shared";
import { Option, Schema } from "effect";

const Percent = Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 100 }));
const Kind = Schema.Literals(["Point", "Tap", "LongPress", "Drag", "Scroll", "TypeText", "PressKey", "Navigate"]);
const Target = Schema.Literals(["PlainTarget", "StopPillZone", "TabletOnlyControl", "SecretField"]);
const KeyName = Schema.Literals([
  "Backspace",
  "Delete",
  "Enter",
  "Tab",
  "Escape",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Back",
  "Home",
]);
const NavTarget = Schema.Literals(["Back", "Home"]);

export type ScreenControlKind = ScreenMsg["kind"];
export type ScreenControlKey = Schema.Schema.Type<typeof KeyName>;
export type ScreenControlNav = Schema.Schema.Type<typeof NavTarget>;

export type ScreenControlMessage = ScreenMsg;

const ScreenControlWire = Schema.fromJsonString(Schema.Struct({
  type: Schema.Literal("screenMsg"),
  requestId: Schema.optionalKey(Schema.String),
  who: Schema.String,
  msg: Schema.Struct({ kind: Kind, targetViewportEpoch: Schema.Int, target: Schema.optionalKey(Target) }),
  x: Percent,
  y: Percent,
  toX: Schema.optionalKey(Percent),
  toY: Schema.optionalKey(Percent),
  x2: Schema.optionalKey(Percent),
  y2: Schema.optionalKey(Percent),
  dx: Schema.optionalKey(Schema.Number),
  dy: Schema.optionalKey(Schema.Number),
  durationMs: Schema.optionalKey(Schema.Number),
  text: Schema.optionalKey(Schema.String),
  key: Schema.optionalKey(KeyName),
  nav: Schema.optionalKey(NavTarget),
}));
const decodeWire = Schema.decodeUnknownOption(ScreenControlWire);

const KillSwitchWire = Schema.fromJsonString(Schema.Struct({
  type: Schema.Literal("killSwitch"),
  who: Schema.String,
  reason: Schema.optionalKey(Schema.String),
}));
const decodeKillSwitch = Schema.decodeUnknownOption(KillSwitchWire);

export type ScreenControl = {
  readonly requestId?: string;
  readonly who: string;
  readonly msg: ScreenControlMessage;
  readonly x: number;
  readonly y: number;
  readonly toX?: number;
  readonly toY?: number;
  readonly dx: number;
  readonly dy: number;
  readonly durationMs?: number;
  readonly text: string;
  readonly key?: ScreenControlKey;
  readonly nav?: ScreenControlNav;
};

export type KillSwitchPacket = {
  readonly who: string;
  readonly reason?: string;
};

export type ScreenAckStatus = "Applied" | "Rejected" | "ProtectedPaused" | "StaleViewport" | "SafeZoneBlocked";

export type ScreenAckPayload = {
  readonly type: "screenAck";
  readonly requestId?: string;
  readonly who: string;
  readonly kind: string;
  readonly status: ScreenAckStatus;
  readonly viewportEpoch: number;
  readonly latencyMs?: number;
  readonly error?: string;
};

export type ViewportSyncPayload = {
  readonly type: "viewportSync";
  readonly viewportEpoch: number;
  readonly width: number;
  readonly height: number;
  readonly scrollX: number;
  readonly scrollY: number;
  readonly protectedScreen: boolean;
  readonly focusedInputMode: string | null;
};

export type RemotePointer = {
  readonly who: string;
  readonly x: number;
  readonly y: number;
  readonly kind?: ScreenControlKind;
};

export type ScreenControlHandlers = {
  readonly onNavigate?: (nav: ScreenControlNav) => boolean;
};

const encoder = new TextEncoder();

/** @throws {never} */
export function currentDocument(): Document | undefined {
  return typeof document === "undefined" ? undefined : document;
}

/** @throws {never} */
export function dispatchWorkspaceNavigate(nav: ScreenControlNav, doc: Document | undefined): boolean {
  const view = doc?.defaultView;
  if (view === undefined || view === null) return false;
  if (nav === "Home") {
    view.dispatchEvent(new CustomEvent("launcher-home"));
    return true;
  }
  view.dispatchEvent(new CustomEvent("hardware-back", { cancelable: true }));
  return true;
}

const safeZoneMarginPx = 24;
const tabletOnlySelector = "[data-tablet-only], [data-safe-zone], [data-protected-screen]";
const secretSelector = "input[type=password], [autocomplete^='cc-'], [autocomplete='one-time-code'], [data-secret]";
const focusableSelector = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [contenteditable='true'], [contenteditable=''], [tabindex]:not([tabindex='-1'])";
const rank: Readonly<Record<ScreenTarget, number>> = { PlainTarget: 0, TabletOnlyControl: 1, SecretField: 2, StopPillZone: 3 };

/** @throws {never} */
export function strictestTarget(a: ScreenTarget, b: ScreenTarget): ScreenTarget {
  return rank[a] >= rank[b] ? a : b;
}

/** @throws {never} */
export function parseKillSwitchMessage(payload: Uint8Array, from: string | undefined): KillSwitchPacket | undefined {
  const decoded = decodeKillSwitch(new TextDecoder().decode(payload));
  if (Option.isNone(decoded)) return undefined;
  const wire = decoded.value;
  const who = from ?? wire.who;
  if (who === "") return undefined;
  return { who, ...(wire.reason !== undefined ? { reason: wire.reason } : {}) };
}

/** @throws {never} */
export function parseScreenControl(payload: Uint8Array, from: string | undefined): ScreenControl | undefined {
  const decoded = decodeWire(new TextDecoder().decode(payload));
  if (Option.isNone(decoded)) return undefined;
  const wire = decoded.value;
  const who = from ?? wire.who;
  if (who === "" || who !== wire.who) return undefined;
  const toX = wire.toX ?? wire.x2;
  const toY = wire.toY ?? wire.y2;
  return {
    ...(wire.requestId !== undefined ? { requestId: wire.requestId } : {}),
    who,
    msg: { kind: wire.msg.kind, targetViewportEpoch: wire.msg.targetViewportEpoch, target: wire.msg.target ?? "PlainTarget" },
    x: wire.x,
    y: wire.y,
    ...(toX !== undefined ? { toX } : {}),
    ...(toY !== undefined ? { toY } : {}),
    dx: wire.dx ?? 0,
    dy: wire.dy ?? 0,
    ...(wire.durationMs !== undefined ? { durationMs: wire.durationMs } : {}),
    text: wire.text ?? "",
    ...(wire.key !== undefined ? { key: wire.key } : {}),
    ...(wire.nav !== undefined ? { nav: wire.nav } : {}),
  };
}

/** @throws {never} */
export function encodeScreenAck(ack: Omit<ScreenAckPayload, "type">): Uint8Array {
  const payload: ScreenAckPayload = { type: "screenAck", ...ack };
  return encoder.encode(JSON.stringify(payload));
}

/** @throws {never} */
export function encodeViewportSync(sync: Omit<ViewportSyncPayload, "type">): Uint8Array {
  const payload: ViewportSyncPayload = { type: "viewportSync", ...sync };
  return encoder.encode(JSON.stringify(payload));
}

function focusedInputModeOf(doc: Document): string | null {
  const active = doc.activeElement;
  if (active === null || active.closest(secretSelector) !== null) return null;
  if (active instanceof HTMLInputElement) {
    if (active.inputMode) return active.inputMode;
    if (active.type === "email") return "email";
    if (active.type === "tel") return "tel";
    if (active.type === "number") return "numeric";
    if (active.type === "url") return "url";
    if (active.type === "search") return "search";
    return "text";
  }
  if (active instanceof HTMLTextAreaElement) return active.inputMode || "text";
  if (active instanceof HTMLElement && active.isContentEditable) return active.inputMode || "text";
  return null;
}

/** @throws {never} */
export function readViewportSync(doc: Document | undefined, viewportEpoch: number, protectedScreen: boolean): Omit<ViewportSyncPayload, "type"> {
  if (doc === undefined) {
    return { viewportEpoch, width: 0, height: 0, scrollX: 0, scrollY: 0, protectedScreen, focusedInputMode: null };
  }
  const view = doc.defaultView;
  const width = Math.round(view?.innerWidth ?? doc.documentElement.clientWidth);
  const height = Math.round(view?.innerHeight ?? doc.documentElement.clientHeight);
  const scroller = doc.scrollingElement;
  const scrollX = Math.round(view?.scrollX ?? scroller?.scrollLeft ?? 0);
  const scrollY = Math.round(view?.scrollY ?? scroller?.scrollTop ?? 0);
  return {
    viewportEpoch,
    width,
    height,
    scrollX,
    scrollY,
    protectedScreen,
    focusedInputMode: protectedScreen ? null : focusedInputModeOf(doc),
  };
}

/** @throws {never} */
export function safeZoneBounds(doc: Document | undefined): readonly [number, number, number, number] | undefined {
  if (doc === undefined) return undefined;
  const zone = doc.querySelector("[data-safe-zone]");
  if (zone === null) return undefined;
  const box = zone.getBoundingClientRect();
  return [
    Math.max(0, Math.floor(box.left - safeZoneMarginPx)),
    Math.max(0, Math.floor(box.top - safeZoneMarginPx)),
    Math.ceil(box.right + safeZoneMarginPx),
    Math.ceil(box.bottom + safeZoneMarginPx),
  ];
}

function pointOf(doc: Document, coords: { readonly x: number; readonly y: number }): { readonly x: number; readonly y: number } {
  const view = doc.defaultView;
  const width = view?.innerWidth ?? doc.documentElement.clientWidth;
  const height = view?.innerHeight ?? doc.documentElement.clientHeight;
  return { x: (coords.x / 100) * width, y: (coords.y / 100) * height };
}

function insideSafeZone(doc: Document, x: number, y: number): boolean {
  for (const zone of doc.querySelectorAll("[data-safe-zone]")) {
    const box = zone.getBoundingClientRect();
    if (x >= box.left - safeZoneMarginPx && x <= box.right + safeZoneMarginPx && y >= box.top - safeZoneMarginPx && y <= box.bottom + safeZoneMarginPx) return true;
  }
  return false;
}

/** @throws {never} */
export function movesAway(control: Pick<ScreenControl, "msg" | "key">): boolean {
  return control.msg.kind === "Navigate" || (control.msg.kind === "PressKey" && (control.key === "Back" || control.key === "Home"));
}

/** @throws {never} */
export function typesIntoLauncher(doc: Document): boolean {
  return doc.hasFocus() && doc.activeElement !== null && doc.activeElement !== doc.body;
}

function dragEnd(doc: Document, control: ScreenControl): { readonly x: number; readonly y: number } {
  const start = pointOf(doc, control);
  return control.toX !== undefined && control.toY !== undefined
    ? pointOf(doc, { x: control.toX, y: control.toY })
    : { x: start.x + control.dx, y: start.y + control.dy };
}

/** @throws {never} */
export function touchPoints(doc: Document, control: ScreenControl): readonly { readonly x: number; readonly y: number }[] {
  const start = pointOf(doc, control);
  return control.msg.kind === "Drag" ? [start, dragEnd(doc, control)] : [start];
}

function targetOfElement(element: Element | null): ScreenTarget {
  if (element === null) return "PlainTarget";
  if (element.closest(secretSelector) !== null) return "SecretField";
  return element.closest(tabletOnlySelector) !== null ? "TabletOnlyControl" : "PlainTarget";
}

function targetOfTyping(element: Element | null, enters: boolean): ScreenTarget {
  const form = enters && (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLButtonElement) ? element.form : null;
  return Array.from(form?.elements ?? [])
    .filter((sent) => (sent instanceof HTMLButtonElement || sent instanceof HTMLInputElement) && sent.type === "submit")
    .map(targetOfElement)
    .reduce(strictestTarget, targetOfElement(element));
}

/** @throws {never} */
export function typesKeysOfTheirOwn(text: string): boolean {
  return /\p{Cc}/u.test(text.replace(/\n$/u, ""));
}

/** @throws {never} */
export function classifyScreenTarget(doc: Document, control: ScreenControl): ScreenTarget {
  const kind = control.msg.kind;
  if (kind === "Navigate" || kind === "PressKey") {
    return strictestTarget(targetOfTyping(doc.activeElement, control.key === "Enter"), control.msg.target);
  }
  const under = touchPoints(doc, control).map(({ x, y }): ScreenTarget =>
    insideSafeZone(doc, x, y) ? "StopPillZone" : targetOfElement(doc.elementFromPoint(x, y)));
  const { x, y } = pointOf(doc, control);
  const typed = kind !== "TypeText" ? "PlainTarget"
    : typesKeysOfTheirOwn(control.text) ? "TabletOnlyControl"
    : targetOfTyping(resolveEditableTarget(doc, doc.elementFromPoint(x, y)) ?? doc.activeElement, control.text.endsWith("\n"));
  return [...under, typed].reduce(strictestTarget, control.msg.target);
}

function scrollableFrom(element: Element | null): Element | null {
  for (let node = element; node !== null; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth) return node;
  }
  return null;
}

function setNativeControlValue(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
  if (descriptor?.set !== undefined) {
    descriptor.set.call(field, value);
  } else {
    field.value = value;
  }
}

function dispatchTextInputEvents(target: EventTarget, inputType: string, data: string | null): void {
  try {
    target.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: false, data, inputType }));
  } catch {
    target.dispatchEvent(new Event("input", { bubbles: true }));
  }
  target.dispatchEvent(new Event("change", { bubbles: true }));
}

function resolveEditableTarget(doc: Document, element: Element | null): HTMLInputElement | HTMLTextAreaElement | HTMLElement | null {
  const fromPoint = element?.closest("input, textarea, [contenteditable]");
  const candidate = fromPoint ?? (doc.activeElement instanceof Element ? doc.activeElement.closest("input, textarea, [contenteditable]") : null);
  if (candidate === null || candidate.closest(secretSelector) !== null) return null;
  if (candidate instanceof HTMLInputElement || candidate instanceof HTMLTextAreaElement) {
    return candidate.disabled || candidate.readOnly ? null : candidate;
  }
  if (candidate instanceof HTMLElement && candidate.isContentEditable) return candidate;
  return null;
}

function insertIntoContentEditable(doc: Document, editable: HTMLElement, text: string): boolean {
  editable.focus();
  const selection = doc.getSelection();
  if (selection !== null && selection.rangeCount > 0 && editable.contains(selection.anchorNode)) {
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const node = doc.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.setEndAfter(node);
    selection.removeAllRanges();
    selection.addRange(range);
  } else {
    const node = doc.createTextNode(text);
    editable.appendChild(node);
    if (selection !== null) {
      const range = doc.createRange();
      range.setStartAfter(node);
      range.setEndAfter(node);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }
  dispatchTextInputEvents(editable, "insertText", text);
  return true;
}

function deleteFromContentEditable(editable: HTMLElement, backward: boolean): boolean {
  editable.focus();
  const current = editable.textContent ?? "";
  if (current.length === 0) return true;
  editable.textContent = backward ? current.slice(0, -1) : current.slice(1);
  dispatchTextInputEvents(editable, backward ? "deleteContentBackward" : "deleteContentForward", null);
  return true;
}

function typeInto(doc: Document, element: Element | null, text: string): boolean {
  const target = resolveEditableTarget(doc, element);
  if (target === null) return false;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    target.focus();
    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? target.value.length;
    const nextValue = target.value.slice(0, start) + text + target.value.slice(end);
    setNativeControlValue(target, nextValue);
    try {
      const caret = start + text.length;
      target.setSelectionRange(caret, caret);
    } catch {
      void 0;
    }
    dispatchTextInputEvents(target, "insertText", text);
    return true;
  }
  return insertIntoContentEditable(doc, target, text);
}

function emitPointer(target: EventTarget, type: string, x: number, y: number, buttons: number): void {
  if (typeof PointerEvent === "function") {
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: "touch", isPrimary: true, button: 0, buttons }));
  }
}

function emitMouse(target: EventTarget, type: string, x: number, y: number, buttons: number): void {
  if (typeof MouseEvent === "function") {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons }));
  }
}

function dispatchTap(element: Element, x: number, y: number): boolean {
  emitPointer(element, "pointerdown", x, y, 1);
  emitMouse(element, "mousedown", x, y, 1);
  emitPointer(element, "pointerup", x, y, 0);
  emitMouse(element, "mouseup", x, y, 0);
  if (element instanceof HTMLElement) {
    const focusable = element.closest("input, textarea, select, button, a[href], [contenteditable], [tabindex]");
    if (focusable instanceof HTMLElement) focusable.focus();
    element.click();
    return true;
  }
  const clickable = element.closest("button, a, label, [role=button]");
  if (clickable instanceof HTMLElement) {
    clickable.focus();
    clickable.click();
    return true;
  }
  return false;
}

function dispatchLongPress(element: Element, x: number, y: number): boolean {
  emitPointer(element, "pointerdown", x, y, 1);
  emitMouse(element, "mousedown", x, y, 1);
  if (typeof MouseEvent === "function") {
    element.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 }));
  }
  emitPointer(element, "pointerup", x, y, 0);
  emitMouse(element, "mouseup", x, y, 0);
  return true;
}

function dispatchDrag(doc: Document, element: Element, start: { readonly x: number; readonly y: number }, end: { readonly x: number; readonly y: number }): boolean {
  emitPointer(element, "pointerdown", start.x, start.y, 1);
  emitMouse(element, "mousedown", start.x, start.y, 1);
  const steps = 5;
  for (let i = 1; i <= steps; i += 1) {
    const ratio = i / steps;
    const cx = start.x + (end.x - start.x) * ratio;
    const cy = start.y + (end.y - start.y) * ratio;
    const currentTarget = doc.elementFromPoint(cx, cy) ?? element;
    emitPointer(currentTarget, "pointermove", cx, cy, 1);
    emitMouse(currentTarget, "mousemove", cx, cy, 1);
  }
  const endTarget = doc.elementFromPoint(end.x, end.y) ?? element;
  emitPointer(endTarget, "pointerup", end.x, end.y, 0);
  emitMouse(endTarget, "mouseup", end.x, end.y, 0);
  if (element instanceof HTMLInputElement && element.type === "range" && !element.disabled) {
    const rect = element.getBoundingClientRect();
    if (rect.width > 0) {
      const pct = Math.min(1, Math.max(0, (end.x - rect.left) / rect.width));
      const min = element.min === "" ? 0 : Number(element.min);
      const max = element.max === "" ? 100 : Number(element.max);
      if (Number.isFinite(min) && Number.isFinite(max)) {
        setNativeControlValue(element, String(min + pct * (max - min)));
        dispatchTextInputEvents(element, "insertReplacementText", null);
      }
    }
  }
  return true;
}

function advanceTabFocus(doc: Document): boolean {
  const candidates = Array.from(doc.querySelectorAll<HTMLElement>(focusableSelector)).filter((el) => {
    if (el.closest(secretSelector) !== null || el.closest(tabletOnlySelector) !== null) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0;
  });
  if (candidates.length === 0) return false;
  const active = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
  const currentIndex = active === null ? -1 : candidates.indexOf(active);
  const next = candidates[(currentIndex + 1) % candidates.length];
  if (next === undefined) return false;
  next.focus();
  return true;
}

function dispatchPressKey(doc: Document, element: Element | null, key: ScreenControlKey, handlers?: ScreenControlHandlers): boolean {
  if (key === "Back" || key === "Home") {
    return dispatchNavigate(doc, key, handlers);
  }
  const active = doc.activeElement instanceof HTMLElement ? doc.activeElement : (element instanceof HTMLElement ? element : doc.body);
  if (active === null || active.closest(secretSelector) !== null) return false;
  const down = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  const notCancelled = active.dispatchEvent(down);
  if (notCancelled) {
    if (key === "Backspace" || key === "Delete") {
      const editable = resolveEditableTarget(doc, active);
      if (editable instanceof HTMLInputElement || editable instanceof HTMLTextAreaElement) {
        const start = editable.selectionStart ?? editable.value.length;
        const end = editable.selectionEnd ?? editable.value.length;
        let nextValue = editable.value;
        let caret = start;
        if (start !== end) {
          nextValue = editable.value.slice(0, start) + editable.value.slice(end);
        } else if (key === "Backspace" && start > 0) {
          nextValue = editable.value.slice(0, start - 1) + editable.value.slice(end);
          caret = start - 1;
        } else if (key === "Delete" && start < editable.value.length) {
          nextValue = editable.value.slice(0, start) + editable.value.slice(start + 1);
        }
        setNativeControlValue(editable, nextValue);
        try {
          editable.setSelectionRange(caret, caret);
        } catch {
          void 0;
        }
        dispatchTextInputEvents(editable, key === "Backspace" ? "deleteContentBackward" : "deleteContentForward", null);
      } else if (editable instanceof HTMLElement && editable.isContentEditable) {
        deleteFromContentEditable(editable, key === "Backspace");
      }
    } else if (key === "Enter") {
      if (active instanceof HTMLTextAreaElement) {
        typeInto(doc, active, "\n");
      } else if (active instanceof HTMLInputElement) {
        if (active.form !== null) {
          if (typeof active.form.requestSubmit === "function") active.form.requestSubmit();
          else active.form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        }
      } else if (active instanceof HTMLButtonElement || active instanceof HTMLAnchorElement || active.getAttribute("role") === "button") {
        active.click();
      } else if (active.isContentEditable) {
        insertIntoContentEditable(doc, active, "\n");
      }
    } else if (key === "Tab") {
      advanceTabFocus(doc);
    } else if (key === "Escape") {
      doc.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    }
  }
  active.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true }));
  return true;
}

function dispatchNavigate(doc: Document, nav: ScreenControlNav, handlers?: ScreenControlHandlers): boolean {
  if (handlers?.onNavigate !== undefined && handlers.onNavigate(nav)) return true;
  if (nav === "Back" && doc.defaultView !== null) {
    doc.defaultView.history.back();
    return true;
  }
  return false;
}

/** @throws {never} */
export function focusForNativeText(doc: Document, control: ScreenControl): boolean {
  const { x, y } = pointOf(doc, control);
  resolveEditableTarget(doc, doc.elementFromPoint(x, y))?.focus();
  return doc.activeElement === null || doc.activeElement.closest(secretSelector) === null;
}

/** @throws {never} */
export function dispatchScreenControl(doc: Document, control: ScreenControl, handlers?: ScreenControlHandlers): boolean {
  const start = pointOf(doc, control);
  const element = doc.elementFromPoint(start.x, start.y);
  switch (control.msg.kind) {
    case "Point":
      return true;
    case "Tap":
      return element !== null && dispatchTap(element, start.x, start.y);
    case "LongPress":
      return element !== null && dispatchLongPress(element, start.x, start.y);
    case "Drag": {
      if (element === null) return false;
      return dispatchDrag(doc, element, start, dragEnd(doc, control));
    }
    case "Scroll": {
      const scroller = scrollableFrom(element) ?? doc.scrollingElement;
      if (element !== null && typeof WheelEvent === "function") {
        element.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaX: control.dx, deltaY: control.dy, clientX: start.x, clientY: start.y }));
      }
      if (scroller !== null) {
        scroller.scrollBy({ left: control.dx, top: control.dy });
        return true;
      }
      if (doc.defaultView !== null) {
        doc.defaultView.scrollBy({ left: control.dx, top: control.dy });
        return true;
      }
      return false;
    }
    case "TypeText":
      return control.text !== "" && typeInto(doc, element, control.text);
    case "PressKey":
      return control.key !== undefined && dispatchPressKey(doc, element, control.key, handlers);
    case "Navigate":
      return control.nav !== undefined && dispatchNavigate(doc, control.nav, handlers);
  }
}
