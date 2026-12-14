// spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"
import { useCallback, useMemo, useRef, type ComponentProps, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { cn } from "../lib/cn.ts";
import { play, prefersStill } from "../lib/motion.ts";
import { useSize } from "../lib/observe.ts";
import { FilesCard, type FilesCardProps } from "./FilesCard.tsx";
import { HomeCalendarCard, type HomeCalendarCardProps } from "./HomeCalendarCard.tsx";
import { HomeEmailCard, type HomeEmailCardProps } from "./HomeEmailCard.tsx";
import { HomeGreeting } from "./HomeGreeting.tsx";
import { Button } from "./Button.tsx";
import type { HomeMusicCardProps } from "./HomeMusicCard.tsx";
import { HomePager, type HomePagerProps } from "./HomePager.tsx";
import { HomeServiceCard, type HomeServiceCardProps } from "./HomeServiceCard.tsx";
import { HomeShortcutCluster } from "./HomeShortcutCluster.tsx";
import type { HomeShortcutItem } from "./HomeShortcutTile.tsx";
import { InternetCard, type InternetCardProps } from "./InternetCard.tsx";
import { showTurn, type Turning, turningOf, turnsFar } from "./launcherTurn.ts";
import { PasswordsCard, type PasswordsCardProps } from "./PasswordsCard.tsx";

const homePageIds = [
  "MainCards",
  "CallsAndReminders",
  "PhotosAndMusic",
  "DocumentsAndRides",
  "DeliveryAndPasswords",
  "ShortcutOverflow",
] as const;

export type HomePage = (typeof homePageIds)[number];

export type HomeLayout = "full" | "compact" | "greeting";

export type HomeScreenProps = Omit<ComponentProps<"div">, "children"> & {
  reflowPages: readonly ReflowPage[];
  onOpenShortcut?: (shortcut: HomeShortcutItem) => void;
  onEditShortcuts?: () => void;
  /** The greeting for the time of day: "Good evening". */
  greeting: string;
  /** Who it greets, when Grace knows. */
  name?: string;
  /** The line under the greeting: "Here’s your day". */
  line?: string;
  /** A notification at the top right, beside the greeting: a `Banner`. */
  banner?: ReactNode;
  /** Page 1 left: Calendar card with today and next events. */
  calendar: HomeCalendarCardProps;
  /** Page 1 top-right: Email card with newest messages or offline note. */
  email: HomeEmailCardProps;
  /** Page 1 bottom-right: Internet card with browser preview. */
  internet: InternetCardProps;
  /** Page 2 left: Video calling card showing care circle or active call glance (omitted when video calling is disabled). */
  videoCalling?: HomeServiceCardProps;
  /** Page 2 right: Reminders card showing today's reminders. */
  reminders: HomeServiceCardProps;
  /** Page 3 left: Photos card showing the newest saved photos. */
  photos: FilesCardProps;
  /** Page 3 top-right: Music card with station name and inline Play / Pause button. */
  music: HomeMusicCardProps;
  /** Page 3 bottom-right: Videos card showing newest family clip or shows. */
  videos: HomeServiceCardProps;
  /** Page 4 left: Documents card showing saved scans and PDFs. */
  documents: HomeServiceCardProps;
  /** Page 4 right: Rides card showing next ride or Where to? glance. */
  rides: HomeServiceCardProps;
  /** Page 5 top-left: Delivery card showing groceries and medicine refills. */
  delivery: HomeServiceCardProps;
  /** Page 5 bottom-left: Services card showing home services and quotes. */
  services: HomeServiceCardProps;
  /** Page 5 top-right: Passwords card, half height; never previews a sign-in. */
  passwords?: PasswordsCardProps;
  /** How Home fills its space; give a `compact` or `greeting` Home a `bottom` that clears Grace's window. */
  layout?: HomeLayout;
  /** Space reserved at the bottom for Grace's compact window or caption strip while Home stays full-screen so card shadows are never clipped. */
  bottomInset?: number;
  /** The page in view across the 5-page Home carousel. */
  page?: HomePage;
  /** Asks for another page: an arrow or a dot was tapped, or Home was swiped sideways. False refuses it, and a swipe settles back. */
  onPageChange?: (page: HomePage) => boolean | undefined;
  /** The pager's accessible names. */
  pager?: Pick<HomePagerProps, "nextLabel" | "backLabel" | "pageLabel" | "pageLabels">;
};

type SlotRect = { x: number; top: number; w: number; h: number };

type HomeSlot =
  | { tag: "CalendarSlot" }
  | { tag: "EmailInternetSlot" }
  | { tag: "VideoCallingSlot" }
  | { tag: "RemindersSlot" }
  | { tag: "PhotosSlot" }
  | { tag: "ShortcutClusterSlot"; clusterIndex: number; items: readonly HomeShortcutItem[] }
  | { tag: "DocumentsSlot" }
  | { tag: "PasswordsSlot" };

type ReflowPage = {
  index: number;
  left: HomeSlot;
  hasRight: boolean;
  right?: HomeSlot;
};

type PlacedSlot = {
  key: string;
  pageIndex: number;
  rect: SlotRect;
  clusterItems?: readonly HomeShortcutItem[];
};

const VIEW = 1042;
const PAGE_STEP = 990;
const COLUMN_GAP = 20;
const COLUMNS_IN_VIEW = 3;
const SWIPE = { threshold: 6, overscroll: 60, flick: 0.5, stale: 80 };
const DRUM_HIDE_PAST = 420;
const RADIUS = 400;
const LEFT_EYE = 1500;
const LEFT_FADE = { gone: 24, fade: 120 };
const STAGE = { width: 1268, height: 788, rail: 138 };

const leftShown = (right: number) => Math.min(1, Math.max(0, (right - LEFT_FADE.gone) / LEFT_FADE.fade));

type Pose = { transform: string; away: number; side: 1 | -1; level: 0 | 1 | 2; hidden: boolean; shown: number };
type CardPose = { rect: SlotRect; frame: HTMLElement; face: HTMLElement; turning: Turning; transform?: string; level?: number; hidden?: boolean; shown?: number };
type Rail = { stage: HTMLElement; cards: CardPose[] };
type CardFrame = { left: number; top: number | string; width: number; height: number | string };
type Swipe = { pointer: number; x: number; k: number; from: number; shift: number; moved: boolean; at: number; speed: number };

function expandSlot(slot: HomeSlot, pageIndex: number, x: number, w: number): PlacedSlot[] {
  switch (slot.tag) {
    case "CalendarSlot":
      return [{ key: "calendar", pageIndex, rect: { x, top: 0, w, h: 560 } }];
    case "EmailInternetSlot":
      return [
        { key: "email", pageIndex, rect: { x, top: 0, w, h: 290 } },
        { key: "internet", pageIndex, rect: { x, top: 310, w, h: 250 } },
      ];
    case "VideoCallingSlot":
      return [{ key: "videoCalling", pageIndex, rect: { x, top: 0, w, h: 560 } }];
    case "RemindersSlot":
      return [{ key: "reminders", pageIndex, rect: { x, top: 0, w, h: 560 } }];
    case "PhotosSlot":
      return [{ key: "photos", pageIndex, rect: { x, top: 0, w, h: 560 } }];
    case "ShortcutClusterSlot":
      return [{ key: `shortcuts-${slot.clusterIndex}`, pageIndex, rect: { x, top: 0, w, h: 560 }, clusterItems: slot.items }];
    case "DocumentsSlot":
      return [{ key: "documents", pageIndex, rect: { x, top: 0, w, h: 560 } }];
    case "PasswordsSlot":
      return [{ key: "passwords", pageIndex, rect: { x, top: 0, w, h: 290 } }];
  }
}

function indexSlots(slots: readonly PlacedSlot[]) {
  const slotRects = new Map<string, SlotRect>();
  const pageCardKeys = new Map<number, string[]>();
  for (const slot of slots) {
    slotRects.set(slot.key, slot.rect);
    const group = pageCardKeys.get(slot.pageIndex) ?? [];
    group.push(slot.key);
    pageCardKeys.set(slot.pageIndex, group);
  }
  return { slotRects, pageCardKeys };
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

function railOf(stage: HTMLElement, rects: ReadonlyMap<string, SlotRect>): Rail {
  const cards = [...stage.querySelectorAll<HTMLElement>("[data-home-card]")].flatMap((face) => {
    const slot = face.dataset.homeCard;
    const rect = slot ? rects.get(slot) : undefined;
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

function ServiceLink({ card }: { card: HomeServiceCardProps }) {
  return (
    <Button size="compact" variant="tinted" className="w-[136px] flex-col gap-0 px-2" disabled={card.disabled} onClick={card.onClick}>
      <span className="text-control leading-tight">{card.title}</span>
      <span className="w-full truncate text-caption leading-tight font-medium">{card.badge ?? card.status}</span>
    </Button>
  );
}

function placeCard(key: string, frame: CardFrame, content: ReactNode, offPage: boolean, full: boolean) {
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
 * Home: the greeting, core launcher cards and dynamic quarter-tile web app shortcut clusters
 * across the 3-to-6 page drum carousel (`spec/app/shell.md`, `spec/app/shortcuts.md`), the pager,
 * and a banner when there is news. Every page keeps Camilla's 480 / 20 / 470 column rhythm with
 * 52px of the next page peeking on the right.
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
  videoCalling,
  reminders,
  photos,
  reflowPages,
  music,
  videos,
  rides,
  delivery,
  services,
  onOpenShortcut,
  onEditShortcuts,
  documents,
  passwords,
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
  const hasPasswords = passwords !== undefined;
  const [measure, measured] = useSize<HTMLDivElement>();
  const box = measured ?? STAGE;
  const availableHeight = Math.max(0, box.height - bottomInset);
  const across = (box.width - STAGE.rail) / (STAGE.width - STAGE.rail);
  const scale = Math.min(1, across, full ? box.height / STAGE.height : 1);
  const stageWidth = compact ? Math.max(STAGE.width, box.width) : STAGE.width;
  const x = compact ? 0 : Math.max(0, (box.width - STAGE.rail - (STAGE.width - STAGE.rail) * scale) / 2);
  const columnStep = (stageWidth - STAGE.rail + COLUMN_GAP) / COLUMNS_IN_VIEW;
  const viewWidth = compact ? COLUMNS_IN_VIEW * columnStep - COLUMN_GAP : VIEW;

  const activePages = useMemo(() => homePageIds.slice(0, reflowPages.length), [reflowPages.length]);
  const requestedIndex = homePageIds.indexOf(page);
  const activeIndex = Math.max(0, Math.min(activePages.length - 1, requestedIndex < 0 ? 0 : requestedIndex));

  const placedSlots = useMemo(() => {
    const list: PlacedSlot[] = [];
    for (const entry of reflowPages) {
      const baseX = entry.index * PAGE_STEP;
      if (entry.left.tag !== "VideoCallingSlot" || videoCalling) list.push(...expandSlot(entry.left, entry.index, baseX, 480));
      if (entry.hasRight && entry.right) {
        list.push(...expandSlot(entry.right, entry.index, baseX + 500, 470));
      }
    }
    return list;
  }, [reflowPages, videoCalling]);

  const { slotRects, pageCardKeys } = useMemo(() => indexSlots(placedSlots), [placedSlots]);

  const layoutSignature = useMemo(
    () => `${layout}:${hasPasswords ? 1 : 0}:${placedSlots.map((slot) => `${slot.key}@${slot.rect.x}`).join("|")}`,
    [hasPasswords, layout, placedSlots],
  );

  const stopAt = (index: number) => {
    const clamped = Math.max(0, Math.min(activePages.length - 1, index));
    return compact ? clamped * COLUMNS_IN_VIEW * columnStep : clamped * PAGE_STEP;
  };
  const nearestTo = (at: number) => {
    let best = 0;
    for (let i = 1; i < activePages.length; i += 1) {
      if (Math.abs(stopAt(i) - at) < Math.abs(stopAt(best) - at)) best = i;
    }
    return best;
  };
  const rest = stopAt(activeIndex);
  const railRef = useRef<Rail | null>(null);
  const swipeRef = useRef<Swipe | null>(null);
  const swipedRef = useRef(false);
  const lastSignatureRef = useRef<string | undefined>(undefined);
  const clearRail = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    railRef.current = null;
    lastSignatureRef.current = "greeting";
  }, []);
  const settle = useCallback((stage: HTMLDivElement | null) => {
    if (!stage) return;
    const entering = railRef.current?.stage !== stage;
    const signatureChanged = lastSignatureRef.current !== undefined && lastSignatureRef.current !== layoutSignature;
    lastSignatureRef.current = layoutSignature;
    const rail = entering || signatureChanged || !railRef.current ? railOf(stage, slotRects) : railRef.current;
    railRef.current = rail;
    if (entering || signatureChanged) {
      delete stage.dataset.turning;
      paint(rail, full, rest);
    } else {
      turnTo(rail, full, rest);
    }
    if (entering) play(stage, [{ opacity: 0 }, { opacity: 1 }], { duration: "quick", ease: "out-cubic" });
  }, [full, layoutSignature, rest, slotRects]);

  const navigateTo = (targetIndex: number): boolean => {
    const clamped = Math.max(0, Math.min(activePages.length - 1, targetIndex));
    const target = activePages[clamped] ?? "MainCards";
    return onPageChange?.(target) !== false;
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
    const shift = Math.max(stopAt(0) - SWIPE.overscroll, Math.min(stopAt(activePages.length - 1) + SWIPE.overscroll, swipe.from - (event.clientX - swipe.x) / swipe.k));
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
    const onward = near === activeIndex ? Math.max(0, Math.min(activePages.length - 1, activeIndex + flick)) : near;
    const over = cancelled ? activeIndex : flick === 0 ? near : flick === Math.sign(swipe.shift - swipe.from) ? onward : activeIndex;
    const accepted = over === activeIndex || navigateTo(over);
    turnTo(rail, full, stopAt(accepted ? over : activeIndex));
  };
  const swallowSwipeClick = (event: MouseEvent) => {
    if (!swipedRef.current) return;
    swipedRef.current = false;
    if (event.detail === 0) return;
    event.stopPropagation();
    event.preventDefault();
  };

  const calendarNode = useMemo(() => <HomeCalendarCard {...calendar} compact={compact} className={cn("size-full", calendar.className)} />, [calendar, compact]);
  const emailNode = useMemo(() => <HomeEmailCard {...email} compact={compact} className={cn("size-full", email.className)} />, [email, compact]);
  const internetNode = useMemo(() => <InternetCard {...internet} compact={compact} className={cn("size-full", internet.className)} />, [internet, compact]);
  const videoCallingNode = useMemo(() => videoCalling && <HomeServiceCard size="large" {...videoCalling} compact={compact} className={cn("size-full", videoCalling.className)} />, [videoCalling, compact]);
  const remindersNode = useMemo(() => <HomeServiceCard size="large" {...reminders} compact={compact} className={cn("size-full", reminders.className)} />, [reminders, compact]);
  const photosNode = useMemo(() => <FilesCard title="Photos" {...photos} compact={compact} className={cn("size-full", photos.className)} />, [photos, compact]);
  const documentsNode = useMemo(() => <HomeServiceCard size="large" {...documents} compact={compact} className={cn("size-full", documents.className)} />, [documents, compact]);
  const passwordsNode = useMemo(() => passwords && <PasswordsCard {...passwords} compact={compact} className={cn("size-full", passwords.className)} />, [passwords, compact]);

  const cardContent = (slot: PlacedSlot): ReactNode => {
    if (slot.clusterItems) {
      const besideBackArrow = !compact && slot.pageIndex > 0 && slot.rect.x === slot.pageIndex * PAGE_STEP;
      return <HomeShortcutCluster items={slot.clusterItems} compact={compact} className={besideBackArrow ? "[&>div:last-child]:pl-14" : undefined} onOpenShortcut={onOpenShortcut} onEdit={onEditShortcuts} />;
    }
    switch (slot.key) {
      case "calendar": return calendarNode;
      case "email": return emailNode;
      case "internet": return internetNode;
      case "videoCalling": return videoCallingNode;
      case "reminders": return remindersNode;
      case "photos": return photosNode;
      case "documents": return documentsNode;
      case "passwords": return passwordsNode;
      default: return null;
    }
  };

  const frameOf = (slot: PlacedSlot): CardFrame => {
    if (full) return { left: slot.rect.x, top: slot.rect.top, width: slot.rect.w, height: slot.rect.h };
    const pageCards = pageCardKeys.get(slot.pageIndex) ?? [slot.key];
    const order = Math.max(0, pageCards.indexOf(slot.key));
    const width = (viewWidth - COLUMN_GAP * (pageCards.length - 1)) / pageCards.length;
    return {
      left: slot.pageIndex * COLUMNS_IN_VIEW * columnStep + order * (width + COLUMN_GAP),
      top: 0,
      width,
      height: "100%",
    };
  };

  const showMedia = activeIndex === 2;
  const showRides = activeIndex === Math.min(3, activePages.length - 1);
  const showServices = activeIndex === Math.min(4, activePages.length - 1);
  const compactTools = compact && (showMedia || showRides || showServices);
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
        {layout !== "greeting" && showMedia && (
          <div className={cn("absolute left-[182px] flex gap-2", compact ? "top-1" : "bottom-1.5")}>
            <Button size="compact" variant="tinted" onClick={music.onClick}>Music</Button>
            <Button size="compact" variant="tinted" disabled={music.toggleDisabled} onClick={music.onTogglePlay}>{music.playing ? "Pause" : "Play"}</Button>
            <Button size="compact" variant="tinted" disabled={videos.disabled} onClick={videos.onClick}>Videos</Button>
          </div>
        )}
        {layout !== "greeting" && showRides && (
          <div className={cn("absolute", compact ? "top-1" : "bottom-1.5", showMedia ? "right-[344px]" : "left-[182px]")}>
            <ServiceLink card={rides} />
          </div>
        )}
        {layout !== "greeting" && showServices && (
          <div className={cn("absolute right-14 flex gap-2", compact ? "top-1" : "bottom-1.5")}>
            <ServiceLink card={delivery} />
            <ServiceLink card={services} />
          </div>
        )}
        {!compact && banner ? <div className="absolute top-4 right-5 left-[614px] z-[310]">{banner}</div> : null}
        {layout !== "greeting" && (
          <div
            ref={settle}
            onTransitionEnd={(event) => {
              if (event.propertyName === "transform" && event.target instanceof HTMLElement && "homeCard" in event.target.dataset) delete event.currentTarget.dataset.turning;
            }}
            className={cn("group/home absolute", full ? "top-40 left-[182px] h-[560px] w-[1042px]" : "right-0 bottom-0 left-[138px] overflow-x-clip overflow-y-visible", compact && (compactTools ? "top-16" : "top-2"))}>
            {placedSlots.map((slot) => {
              const frame = frameOf(slot);
              const edge = frame.left - rest;
              const offPage = slot.clusterItems || slot.key === "passwords" ? slot.pageIndex !== activeIndex : edge >= viewWidth || edge + frame.width <= (full ? LEFT_FADE.gone : 0);
              return placeCard(slot.key, frame, cardContent(slot), offPage, full);
            })}
          </div>
        )}
        <HomePager data-home-pager page={activeIndex} count={activePages.length} compact={compact} arrows={layout !== "greeting"} onPageChange={(i) => { navigateTo(i); }} {...pager} />
      </div>
    </div>
  );
}
