// spec/shared/calling.md, "A helper's tap on a button only Margaret may press shows as a point and is never dispatched"; spec/shared/calling.md, "Remote input into a password, card-number or security-code field on a website is always dropped"
import type { ScreenTarget } from "@repo/shared";
import type { Point, Rect } from "../../gen/app__surface.ts";
import { finalPaymentButtons } from "../billPage.ts";
import type { LinkObservation } from "../nativePage.schema.ts";
import { classifyControl, collectPrivateFormContext, isEditableControl, isPrivateInputElement } from "../walkthrough.schema.ts";
import { type ScreenControl, strictestTarget } from "./screenControl.ts";

type PageResult = LinkObservation["result"];
type PageElement = PageResult["elements"][number];

const fingerReachPx = 24;
const touchSlopPx = 8;
const unseen: ScreenTarget = "TabletOnlyControl";

function onPage(result: PageResult, page: Rect, at: Point): Point | undefined {
  const viewport = result.viewport;
  if (viewport === undefined || viewport.scale <= 0 || page.width <= 0) return undefined;
  const ratio = viewport.width / viewport.scale / page.width;
  return { x: viewport.offsetLeft + (at.x - page.x) * ratio, y: viewport.offsetTop + (at.y - page.y) * ratio };
}

const covers = (bounds: Rect, at: Point, reach: number) =>
  at.x >= bounds.x - reach && at.x <= bounds.x + bounds.width + reach && at.y >= bounds.y - reach && at.y <= bounds.y + bounds.height + reach;

const sameForm = (a: PageElement, b: PageElement) =>
  a.form != null && b.form != null && a.form.index === b.form.index && a.frame?.index === b.frame?.index;

const pressedByEnter = (element: PageElement) =>
  ["a", "button"].includes(element.tag) || ["button", "link"].includes(element.role ?? "") ||
  (element.tag === "input" && ["submit", "button", "image", "reset"].includes(element.type ?? ""));

const maySettleAsTap = ({ msg, dx, dy }: Pick<ScreenControl, "msg" | "dx" | "dy">) =>
  msg.kind !== "Scroll" || Math.hypot(dx, dy) <= touchSlopPx * globalThis.devicePixelRatio;

function pageTargets(observation: LinkObservation) {
  const result = observation.result;
  const context = collectPrivateFormContext(result);
  const payments = new Set(finalPaymentButtons(observation));
  const hiddenFrames = (result.childFrames ?? []).filter((frame) => !frame.read && frame.reason !== "not-rendered");
  const controls = result.elements.filter((element) => element.scrollOnly !== true);

  const targetOf = (element: PageElement): ScreenTarget => {
    if (isPrivateInputElement(element)) return "SecretField";
    if (isEditableControl(element)) return "PlainTarget";
    const { consequence } = classifyControl(element, context);
    return consequence === "Commit" || consequence === "PersonOnly" || element.consequence === "commit" || element.actionTier === "commit" || payments.has(element.id)
      ? "TabletOnlyControl"
      : "PlainTarget";
  };
  const guarded = controls.filter((element) => targetOf(element) !== "PlainTarget");
  const unplaced = guarded.some((element) => element.bounds === undefined && element.inViewport);
  const strictest = (elements: readonly PageElement[]) => elements.map(targetOf).reduce(strictestTarget, "PlainTarget");

  const enterIsHarmless = (element: PageElement) =>
    isEditableControl(element) ? classifyControl(element, context).consequence === "Routine" : pressedByEnter(element);

  return {
    places: guarded.filter((element) => element.inViewport).map(({ label, bounds }) => [label, bounds?.x, bounds?.y, bounds?.width, bounds?.height]),
    touched: (at: Point, pressing: boolean): ScreenTarget => {
      const under = (reach: number) => controls.filter((element) => element.bounds !== undefined && covers(element.bounds, at, reach));
      if (pressing && (unplaced || hiddenFrames.some((frame) => covers(frame.bounds, at, 0)))) return unseen;
      const direct = under(0);
      return strictest(direct.length > 0 ? direct : under(fingerReachPx));
    },
    typed: (enters: boolean, needsField: boolean): ScreenTarget => {
      const focused = controls.filter((element) => element.focused === true);
      if (focused.length === 0) return enters || needsField || hiddenFrames.length > 0 ? unseen : "PlainTarget";
      const sent = enters ? controls.filter((element) => element.submits === true && focused.some((field) => isEditableControl(field) && sameForm(field, element))) : [];
      return strictestTarget(strictest([...focused, ...sent]), enters && !focused.every(enterIsHarmless) ? unseen : "PlainTarget");
    },
  };
}

export function classifyWebsiteTarget(
  observation: LinkObservation | undefined,
  page: Rect,
  control: Pick<ScreenControl, "msg" | "key" | "text" | "dx" | "dy">,
  points: readonly Point[],
): { readonly target: ScreenTarget; readonly mark: string } {
  if (observation?.result.readyState !== "complete") return { target: unseen, mark: "" };
  const { places, touched, typed } = pageTargets(observation);
  const kind = control.msg.kind;
  const under = points.map((point) => {
    const at = onPage(observation.result, page, point);
    return at === undefined ? unseen : touched(at, maySettleAsTap(control));
  });
  const focus = kind === "TypeText" ? [typed(control.text.endsWith("\n"), true)]
    : kind === "PressKey" ? [typed(control.key === "Enter", false)] : [];
  return { target: [...under, ...focus].reduce(strictestTarget, "PlainTarget"), mark: JSON.stringify([observation.documentId, kind === "Scroll" ? [] : places]) };
}
