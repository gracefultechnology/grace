import { useCallback, useMemo, useRef, useState, type ComponentProps, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { cn } from "../lib/cn.ts";
import { play, prefersStill } from "../lib/motion.ts";
import { useSize } from "../lib/observe.ts";
import { FilesCard, type FilesCardProps } from "./FilesCard.tsx";
import { HomeCalendarCard, type HomeCalendarCardProps } from "./HomeCalendarCard.tsx";
import { HomeEmailCard, type HomeEmailCardProps } from "./HomeEmailCard.tsx";
import { HomeGreeting } from "./HomeGreeting.tsx";
import { HomePager, type HomePagerProps } from "./HomePager.tsx";
import { HomeServiceCard, type HomeServiceCardProps } from "./HomeServiceCard.tsx";
import { InternetCard, type InternetCardProps } from "./InternetCard.tsx";
import { showTurn, type Turning, turningOf, turnsFar } from "./LauncherCard.tsx";
import { PasswordsCard, type PasswordsCardProps } from "./PasswordsCard.tsx";

const pages = ["MainCards", "FilesCard", "PasswordsCard"] as const;

export type HomePage = (typeof pages)[number];

export type HomeLayout = "full" | "compact" | "greeting";

export type HomeScreenProps = Omit<ComponentProps<"div">, "children"> & {
  /** The greeting for the time of day: "Good evening". */
  greeting: string;
  /** Who it greets, when Grace knows. */
  name?: string;
  /** The line under the greeting: "Here’s your day". */
  line?: string;
  /** A notification at the top right, beside the greeting: a `Banner`. */
  banner?: ReactNode;
  /** The Calendar card: today and the next events. */
  calendar: HomeCalendarCardProps;
  /** The Email card: the newest emails, or what waits for the internet. */
  email: HomeEmailCardProps;
  /** The Internet card: a preview of the browser's page and Open. */
  internet: InternetCardProps;
  /** The Files card: the newest photos and document. */
  files: FilesCardProps;
  /** The Passwords card, half height on the last page of Home's carousel beside Files; it never previews a sign-in. */
  passwords?: PasswordsCardProps;
  /** Optional service launcher cards arranged in stacked 2-card columns after Passwords on the same drum carousel. */
  serviceCards?: readonly HomeServiceCardProps[];
  /** Controlled 1-based extra service page offset past the last core page (`0` shows the core page); omit to manage locally. */
  extraPage?: number;
  /** Called when the user navigates to or from an extra service page (`0` returns to the core page). */
  onExtraPageChange?: (extraPage: number) => void;
  /** How Home fills its space; give a `compact` or `greeting` Home a `bottom` that clears Grace's window. */
  layout?: HomeLayout;
  /** Space reserved at the bottom for Grace's compact window or caption strip while Home stays full-screen so card shadows are never clipped. */
  bottomInset?: number;
  /** The page in view. */
  page?: HomePage;
  /** Asks for another page: an arrow or a dot was tapped, or Home was swiped sideways. False refuses it, and a swipe settles back. */
  onPageChange?: (page: HomePage) => boolean | undefined;
  /** The pager's accessible names. */
  pager?: Pick<HomePagerProps, "nextLabel" | "backLabel" | "pageLabel">;
};

type SlotRect = { x: number; top: number; w: number; h: number };

const VIEW = 1042;
const columnGap = 20;
const SWIPE = { threshold: 6, overscroll: 60, flick: 0.5, stale: 80 };
const filesSlot: SlotRect = { x: 990, top: 0, w: 520, h: 560 };
const passwordsSlot: SlotRect = { x: filesSlot.x + filesSlot.w + columnGap, top: 0, w: VIEW - filesSlot.w - columnGap, h: 290 };
const SERVICE_W = 511;
const SERVICE_H = 270;
const SERVICE_TOP = [0, 290] as const;
const DRUM_HIDE_PAST = 420;
const slots = {
  calendar: { x: 0, top: 0, w: 480, h: 560 },
  email: { x: 500, top: 0, w: 470, h: 290 },
  internet: { x: 500, top: 310, w: 470, h: 250 },
  files: filesSlot,
  passwords: passwordsSlot,
} satisfies Record<string, SlotRect>;
const endsAt = ({ x, w }: SlotRect) => x + w - VIEW;
const shifts: Record<HomePage, number> = { MainCards: 0, FilesCard: endsAt(filesSlot), PasswordsCard: endsAt(passwordsSlot) };
const columns: Record<keyof typeof slots, number> = { calendar: 0, email: 1, internet: 2, files: 3, passwords: 4 };
const COLUMNS_IN_VIEW = 3;
const columnShifts: Record<HomePage, number> = { MainCards: 0, FilesCard: columns.files + 1 - COLUMNS_IN_VIEW, PasswordsCard: columns.passwords + 1 - COLUMNS_IN_VIEW };
const RADIUS = 400;
/** How far in from its near edge the eye stays for a card turning off the left, so it narrows to a strip that ends at the rail's inner edge rather than hanging across the rail. */
const LEFT_EYE = 1500;
/** A card turning off the left fades out over its last `fade` px in view and is gone with `gone` px still in, so a page never rests on a strip of the card before it. */
const LEFT_FADE = { gone: 24, fade: 120 };
const leftShown = (right: number) => Math.min(1, Math.max(0, (right - LEFT_FADE.gone) / LEFT_FADE.fade));
const STAGE = { width: 1268, height: 788, rail: 138 };

type Slot = keyof typeof slots;
type Pose = { transform: string; away: number; side: 1 | -1; level: 0 | 1 | 2; hidden: boolean; shown: number };
type CardPose = { rect: SlotRect; frame: HTMLElement; face: HTMLElement; turning: Turning; transform?: string; level?: number; hidden?: boolean; shown?: number };
type Rail = { stage: HTMLElement; cards: CardPose[] };
type CardFrame = { left: number; top: number | string; width: number; height: number | string };
type CardView = { full: boolean; rest: number; viewWidth: number };

const EMPTY_SERVICES: readonly HomeServiceCardProps[] = [];
type Swipe = { pointer: number; x: number; k: number; from: number; shift: number; moved: boolean; at: number; speed: number };

function serviceSlotOf(index: number, hasPasswords: boolean): SlotRect {
  const col = Math.floor(index / 2);
  const row = index % 2;
  const startX = (hasPasswords ? passwordsSlot.x + passwordsSlot.w : filesSlot.x + filesSlot.w) + columnGap;
  return { x: startX + col * (SERVICE_W + columnGap), top: SERVICE_TOP[row] ?? 0, w: SERVICE_W, h: SERVICE_H };
}

function buildSlotRects(hasPasswords: boolean, serviceCount: number): Record<string, SlotRect> {
  const rects: Record<string, SlotRect> = { ...slots };
  for (let i = 0; i < serviceCount; i += 1) {
    rects[`service-${i}`] = serviceSlotOf(i, hasPasswords);
  }
  return rects;
}

function drum({ x, top, w }: SlotRect, shift: number): Pose {
  const left = x - shift;
  const right = left + w;
  const onRight = (left + right) / 2 > VIEW / 2;
  const past = onRight ? left - VIEW : -right;
  const over = Math.min(w, onRight ? Math.max(0, right - VIEW) : Math.max(0, -left));
  const side = onRight ? 1 : -1;
  if (past > DRUM_HIDE_PAST) {
    return {
      away: 1,
      side,
      level: 0,
      hidden: true,
      shown: 0,
      transform: `translate3d(${(side * 2400).toFixed(1)}px, 0, -400px)`,
    };
  }
  if (past <= 0 && over === 0) {
    return {
      away: 0,
      side,
      level: 2,
      hidden: false,
      shown: 1,
      transform: `translate3d(${(-shift).toFixed(1)}px, 0, 0)`,
    };
  }
  const theta = Math.min(Math.PI / 2, past > 0 ? (past + w / 2) / RADIUS : over / (2 * RADIUS));
  const phi = Math.min(Math.PI / 2, Math.max(0, past) / RADIUS);
  const nearFlat = onRight ? left : right;
  const nearTo = past > 0 ? (onRight ? VIEW + RADIUS * Math.sin(phi) : -RADIUS * Math.sin(phi)) : nearFlat;
  const depth = past > 0 ? -RADIUS * (1 - Math.cos(phi)) : 0;
  const angle = side * ((theta * 180) / Math.PI);
  const eye = onRight ? VIEW / 2 + shift : Math.max(VIEW / 2 + shift, nearTo + LEFT_EYE);
  const pivot = eye - x;
  const level = 280 - top;
  const near = onRight ? 0 : w;
  return {
    away: Math.min(1, theta / 0.9),
    side,
    level: past > 0 ? 0 : over > 0 ? 1 : 2,
    hidden: false,
    shown: onRight ? 1 : leftShown(right),
    transform: `translate(${pivot.toFixed(1)}px, ${level}px) perspective(1200px) translateX(${(-shift + nearTo - nearFlat).toFixed(1)}px) translateZ(${depth.toFixed(1)}px) translateX(${(near - pivot).toFixed(1)}px) rotateY(${angle.toFixed(2)}deg) translate(${-near}px, ${-level}px)`,
  };
}

const poseAt = (full: boolean, rect: SlotRect, shift: number): Pose =>
  full ? drum(rect, shift) : { transform: `translate3d(${(-shift).toFixed(1)}px, 0, 0)`, away: 0, side: 1, level: 2, hidden: false, shown: 1 };

function railOf(stage: HTMLElement, rects: Record<string, SlotRect>): Rail {
  const cards = [...stage.querySelectorAll<HTMLElement>("[data-home-card]")].flatMap((face) => {
    const slot = face.dataset.homeCard;
    const rect = slot ? rects[slot] : undefined;
    const frame = face.parentElement;
    return rect && frame ? [{ rect, frame, face, turning: turningOf(face) }] : [];
  });
  return { stage, cards };
}

const posed = ({ cards }: Rail) => cards.map((card) => card.face.style.transform).join();

function turnTo(rail: Rail, full: boolean, shift: number) {
  const from = posed(rail);
  paint(rail, full, shift);
  if (!prefersStill() && posed(rail) !== from) rail.stage.dataset.turning = "";
  else delete rail.stage.dataset.turning;
}

function paint({ cards }: Rail, full: boolean, shift: number) {
  for (const card of cards) {
    const { transform, away, side, level, hidden, shown } = poseAt(full, card.rect, shift);
    if (card.shown !== shown) {
      card.shown = shown;
      card.face.style.opacity = shown === 1 ? "" : shown.toFixed(3);
    }
    if (card.transform !== transform) {
      card.transform = transform;
      card.face.style.transform = transform;
    }
    if (card.level !== level) {
      card.level = level;
      card.frame.style.zIndex = String(level);
    }
    if (card.hidden !== hidden) {
      card.hidden = hidden;
      card.frame.style.visibility = hidden ? "hidden" : "";
      card.frame.style.pointerEvents = hidden ? "none" : "";
    }
    showTurn(card.turning, away, side);
  }
}

function placeCard(key: string, frame: CardFrame, content: ReactNode, { full, rest, viewWidth }: CardView) {
  const resting = frame.left - rest;
  const offPage = resting >= viewWidth || resting + frame.width <= (full ? LEFT_FADE.gone : 0);
  return (
    <div key={key} aria-hidden={offPage || undefined} inert={offPage} data-offpage={offPage || undefined} className="group/card absolute" style={frame}>
      <div data-home-card={key} className="size-full origin-top-left backface-hidden transition-[transform,opacity] duration-slow ease-out-cubic will-change-transform group-data-dragging/home:transition-none motion-reduce:transition-none">
        {content}
        {full && <span aria-hidden {...turnsFar} className={cn("pointer-events-none absolute inset-0 rounded-card bg-linear-to-r from-glass/0 from-30% to-glass/70 to-90% data-[side=left]:bg-linear-to-l", turnsFar.className)} />}
      </div>
    </div>
  );
}

/**
 * Home: the greeting, the launcher cards in one carousel that turns them away round its edges like the side of a drum,
 * the pager, and a banner when there is news. Each page shows two neighbouring sections and the next steps on by one:
 * Calendar with Email and Internet, Email and Internet with Files, then Files with Passwords, followed by optional
 * stacked 2-card service columns on the same drum. Above Grace's compact window the cards stand in narrow columns that
 * slide flat, three to a page. With the keyboard up as well, only the greeting stays. It lies under the rail, which is
 * glass, so a card rolling off the left shows through it as it turns and fades out, and a page never rests on a strip of
 * the card before it. Place it on the `TabletScreen` beside the `Rail`. A swipe
 * moves the cards by their transforms until it settles on a page: the nearest, or the next one in the direction of a
 * quick flick. The far side of a turning card dims under one haze that only fades, so the card's content is in the page
 * once and nothing repaints.
 * The prototype's `#home[data-hmode]` control-panel modes A–F and H are experiments; only mode G, progressive blur and
 * its default, is the design.
 * @model spec/app/shell.md
 * @design packages/design-system/design.md#glass
 * @design packages/design-system/design.md#screens
 */
export function HomeScreen({
  greeting,
  name,
  line,
  banner,
  calendar,
  email,
  internet,
  files,
  passwords,
  serviceCards,
  extraPage,
  onExtraPageChange,
  layout = "full",
  bottomInset = 0,
  page = "MainCards",
  onPageChange,
  pager,
  className,
  ...props
}: HomeScreenProps) {
  const full = layout === "full";
  const compact = layout === "compact";
  const [measure, measured] = useSize<HTMLDivElement>();
  const [localExtraPage, setLocalExtraPage] = useState(0);
  const box = measured ?? STAGE;
  const availableHeight = Math.max(0, box.height - bottomInset);
  const across = (box.width - STAGE.rail) / (STAGE.width - STAGE.rail);
  const scale = Math.min(1, across, full ? box.height / STAGE.height : 1);
  const stageWidth = compact ? Math.max(STAGE.width, box.width) : STAGE.width;
  const x = compact ? 0 : Math.max(0, (box.width - STAGE.rail - (STAGE.width - STAGE.rail) * scale) / 2);
  const columnStep = (stageWidth - STAGE.rail + columnGap) / COLUMNS_IN_VIEW;
  const viewWidth = compact ? COLUMNS_IN_VIEW * columnStep - columnGap : VIEW;
  const hasPasswords = Boolean(passwords);
  const serviceList = serviceCards ?? EMPTY_SERVICES;
  const extraCount = Math.ceil(serviceList.length / 2);
  const lastBasePage: HomePage = hasPasswords ? "PasswordsCard" : "FilesCard";
  const shown = pages.slice(0, pages.indexOf(lastBasePage) + 1);
  const totalPages = shown.length + extraCount;
  const committed = shown.includes(page) ? page : "MainCards";
  const rawExtra = extraPage ?? localExtraPage;
  const clampedExtra = Math.max(0, Math.min(extraCount, rawExtra));
  const effectiveExtra = committed === lastBasePage ? clampedExtra : 0;
  const activeIndex = shown.indexOf(committed) + effectiveExtra;
  const slotRects = useMemo(() => buildSlotRects(hasPasswords, serviceList.length), [hasPasswords, serviceList.length]);
  const baseLastColumn = hasPasswords ? columns.passwords : columns.files;
  const stopAt = (index: number) => {
    if (index < shown.length) {
      const base = shown[index] ?? "MainCards";
      return compact ? columnShifts[base] * columnStep : shifts[base];
    }
    const extra = index - (shown.length - 1);
    return compact ? (baseLastColumn + extra + 1 - COLUMNS_IN_VIEW) * columnStep : endsAt(serviceSlotOf((extra - 1) * 2, hasPasswords));
  };
  const nearestTo = (at: number) => {
    let best = 0;
    for (let i = 1; i < totalPages; i += 1) {
      if (Math.abs(stopAt(i) - at) < Math.abs(stopAt(best) - at)) best = i;
    }
    return best;
  };
  const rest = stopAt(activeIndex);
  const railRef = useRef<Rail | null>(null);
  const swipeRef = useRef<Swipe | null>(null);
  const swipedRef = useRef(false);
  const lastLayoutRef = useRef<HomeLayout | undefined>(undefined);
  const clearRail = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    railRef.current = null;
    lastLayoutRef.current = "greeting";
  }, []);
  const settle = useCallback((stage: HTMLDivElement | null) => {
    if (!stage) return;
    const entering = railRef.current?.stage !== stage;
    const layoutChanged = lastLayoutRef.current !== undefined && lastLayoutRef.current !== layout;
    lastLayoutRef.current = layout;
    const rail = entering || layoutChanged || !railRef.current ? railOf(stage, slotRects) : railRef.current;
    railRef.current = rail;
    if (entering || layoutChanged) {
      delete stage.dataset.turning;
      paint(rail, full, rest);
    } else {
      turnTo(rail, full, rest);
    }
    if (entering) play(stage, [{ opacity: 0 }, { opacity: 1 }], { duration: "quick", ease: "out-cubic" });
  }, [full, layout, rest, slotRects]);
  const navigateTo = (targetIndex: number, alwaysNotifyBase: boolean): boolean => {
    const clamped = Math.max(0, Math.min(totalPages - 1, targetIndex));
    const targetBase = shown[Math.min(clamped, shown.length - 1)] ?? "MainCards";
    const targetExtra = Math.max(0, clamped - (shown.length - 1));
    if (targetBase !== committed || (alwaysNotifyBase && targetExtra === 0 && effectiveExtra === 0)) {
      if (onPageChange?.(targetBase) === false) return false;
    }
    if (extraPage === undefined) setLocalExtraPage(targetExtra);
    if (targetExtra !== effectiveExtra) onExtraPageChange?.(targetExtra);
    return true;
  };
  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    swipedRef.current = false;
    if (layout === "greeting" || (event.target instanceof Element && event.target.closest("[data-home-pager] button"))) return;
    const home = event.currentTarget;
    const ratio = measured && home.offsetWidth ? measured.width / home.offsetWidth : (home.getBoundingClientRect().width / home.offsetWidth) || 1;
    const k = ratio * scale;
    swipeRef.current = { pointer: event.pointerId, x: event.clientX, k, from: rest, shift: rest, moved: false, at: event.timeStamp, speed: 0 };
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const swipe = swipeRef.current;
    const rail = railRef.current;
    if (!swipe || !rail || event.pointerId !== swipe.pointer || event.buttons === 0) return;
    if (!swipe.moved) {
      const travelled = (event.clientX - swipe.x) / swipe.k;
      if (Math.abs(travelled) <= SWIPE.threshold) return;
      swipe.moved = true;
      swipe.x += Math.sign(travelled) * SWIPE.threshold * swipe.k;
      event.currentTarget.setPointerCapture(event.pointerId);
      rail.stage.dataset.dragging = "";
    }
    const shift = Math.max(stopAt(0) - SWIPE.overscroll, Math.min(stopAt(totalPages - 1) + SWIPE.overscroll, swipe.from - (event.clientX - swipe.x) / swipe.k));
    const elapsed = event.timeStamp - swipe.at;
    if (elapsed > 0) swipe.speed = (shift - swipe.shift) / elapsed;
    swipe.at = event.timeStamp;
    swipe.shift = shift;
    paint(rail, full, shift);
  };
  const release = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const swipe = swipeRef.current;
    if (swipe?.pointer !== event.pointerId) return;
    const rail = railRef.current;
    swipeRef.current = null;
    if (!swipe?.moved || !rail) return;
    swipedRef.current = true;
    delete rail.stage.dataset.dragging;
    const near = nearestTo(swipe.shift);
    const flick = event.timeStamp - swipe.at <= SWIPE.stale && Math.abs(swipe.speed) >= SWIPE.flick ? Math.sign(swipe.speed) : 0;
    const onward = near === activeIndex ? Math.max(0, Math.min(totalPages - 1, activeIndex + flick)) : near;
    const over = cancelled ? activeIndex : flick === 0 ? near : flick === Math.sign(swipe.shift - swipe.from) ? onward : activeIndex;
    const accepted = over === activeIndex || navigateTo(over, false);
    turnTo(rail, full, stopAt(accepted ? over : activeIndex));
  };
  const swallowSwipeClick = (event: MouseEvent) => {
    if (!swipedRef.current) return;
    swipedRef.current = false;
    if (event.detail === 0) return;
    event.stopPropagation();
    event.preventDefault();
  };
  const cards: Record<Slot, ReactNode> = {
    calendar: useMemo(() => <HomeCalendarCard {...calendar} compact={compact} className={cn("size-full", calendar.className)} />, [calendar, compact]),
    email: useMemo(() => <HomeEmailCard {...email} compact={compact} className={cn("size-full", email.className)} />, [email, compact]),
    internet: useMemo(() => <InternetCard {...internet} compact={compact} className={cn("size-full", internet.className)} />, [internet, compact]),
    files: useMemo(() => <FilesCard {...files} compact={compact} className={cn("size-full", files.className)} />, [files, compact]),
    passwords: useMemo(() => passwords && <PasswordsCard {...passwords} compact={compact} className={cn("size-full", passwords.className)} />, [passwords, compact]),
  };
  const view: CardView = { full, rest, viewWidth };
  const place = (slot: Slot) =>
    placeCard(
      slot,
      full ? { left: slots[slot].x, top: slots[slot].top, width: slots[slot].w, height: slots[slot].h } : { left: columns[slot] * columnStep, top: 0, width: columnStep - columnGap, height: "100%" },
      cards[slot],
      view,
    );
  const services = useMemo(
    () =>
      serviceList.map((card, index) => {
        const rect = serviceSlotOf(index, hasPasswords);
        const col = Math.floor(index / 2);
        const row = index % 2;
        const paired = row === 1 || index + 1 < serviceList.length;
        const frame = full
          ? { left: rect.x, top: rect.top, width: rect.w, height: rect.h }
          : { left: (baseLastColumn + 1 + col) * columnStep, top: paired ? (row === 0 ? 0 : "calc(50% + 6px)") : 0, width: columnStep - columnGap, height: paired ? "calc(50% - 6px)" : "100%" };
        return placeCard(`service-${index}`, frame, <HomeServiceCard {...card} compact={compact} className={cn("size-full", card.className)} />, { full, rest, viewWidth });
      }),
    [serviceList, hasPasswords, full, compact, columnStep, baseLastColumn, rest, viewWidth],
  );
  return (
    <div
      ref={measure}
      onPointerDown={startDrag}
      onPointerMove={drag}
      onPointerUp={(event) => release(event)}
      onPointerCancel={(event) => release(event, true)}
      onLostPointerCapture={(event) => {
        if (event.target === event.currentTarget) release(event, true);
      }}
      onClickCapture={swallowSwipeClick}
      className={cn("absolute inset-1.5 z-[1] touch-none overflow-hidden font-sans", className)}
      {...props}
    >
      <div ref={layout === "greeting" ? clearRail : undefined} className="absolute top-0 left-0" style={{ width: stageWidth, height: full ? STAGE.height : availableHeight / scale, transformOrigin: `${STAGE.rail}px 0`, scale: String(scale), translate: `${x}px 0` }}>
        {!compact && <HomeGreeting greeting={greeting} name={name} line={line} compact={!full} className={cn("absolute left-[182px]", full ? "top-[34px]" : "top-[22px]")} />}
        {!compact && banner ? <div className="absolute top-4 right-5 left-[614px] z-[310]">{banner}</div> : null}
        {layout !== "greeting" && (
          <div
            key={`${hasPasswords ? "cards-with-passwords" : "cards"}-${serviceList.length}`}
            ref={settle}
            onTransitionEnd={(event) => {
              if (event.propertyName === "transform" && event.target instanceof HTMLElement && "homeCard" in event.target.dataset) delete event.currentTarget.dataset.turning;
            }}
            className={cn("group/home absolute", full ? "top-40 left-[182px] h-[560px] w-[1042px]" : "top-2 right-0 bottom-0 left-[138px] overflow-x-clip overflow-y-visible")}>
            {(["calendar", "email", "internet", "files"] as const).map(place)}
            {passwords && place("passwords")}
            {services}
          </div>
        )}
        <HomePager data-home-pager page={activeIndex} count={totalPages} compact={compact} arrows={layout !== "greeting"} onPageChange={(i) => { navigateTo(i, true); }} {...pager} />
      </div>
    </div>
  );
}
