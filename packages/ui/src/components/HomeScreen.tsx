import { useCallback, useMemo, useRef, type ComponentProps, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { cn } from "../lib/cn.ts";
import { play, prefersStill } from "../lib/motion.ts";
import { useSize } from "../lib/observe.ts";
import { FilesCard, type FilesCardProps } from "./FilesCard.tsx";
import { HomeCalendarCard, type HomeCalendarCardProps } from "./HomeCalendarCard.tsx";
import { HomeEmailCard, type HomeEmailCardProps } from "./HomeEmailCard.tsx";
import { HomeGreeting } from "./HomeGreeting.tsx";
import { HomeMusicCard, type HomeMusicCardProps } from "./HomeMusicCard.tsx";
import { HomePager, type HomePagerProps } from "./HomePager.tsx";
import { HomeServiceCard, type HomeServiceCardProps } from "./HomeServiceCard.tsx";
import { InternetCard, type InternetCardProps } from "./InternetCard.tsx";
import { showTurn, type Turning, turningOf, turnsFar } from "./launcherTurn.ts";
import { PasswordsCard, type PasswordsCardProps } from "./PasswordsCard.tsx";

const pages = [
  "MainCards",
  "CallsAndReminders",
  "PhotosAndMusic",
  "DocumentsAndRides",
  "DeliveryAndPasswords",
] as const;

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
  /** Page 1 left: Calendar card with today and next events. */
  calendar: HomeCalendarCardProps;
  /** Page 1 top-right: Email card with newest messages or offline note. */
  email: HomeEmailCardProps;
  /** Page 1 bottom-right: Internet card with browser preview. */
  internet: InternetCardProps;
  /** Page 2 left: Video calling card showing care circle or active call glance. */
  videoCalling: HomeServiceCardProps;
  /** Page 2 right: Reminders card showing today's reminders and medicines. */
  reminders: HomeServiceCardProps;
  /** Page 3 left: Photos card showing the newest saved photos. */
  photos: FilesCardProps;
  /** Page 3 top-right: Music card with station name and inline Play / Pause button. */
  music: HomeMusicCardProps;
  /** Page 3 bottom-right: Videos card showing newest family clip or shows. */
  videos: HomeServiceCardProps;
  /** Page 4 top-left: Documents card showing saved scans and PDFs. */
  documents: HomeServiceCardProps;
  /** Page 4 bottom-left: Benefits card showing programs check status. */
  benefits: HomeServiceCardProps;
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

const slots = {
  calendar: { x: 0, top: 0, w: 480, h: 560 },
  email: { x: 500, top: 0, w: 470, h: 290 },
  internet: { x: 500, top: 310, w: 470, h: 250 },
  videoCalling: { x: PAGE_STEP, top: 0, w: 480, h: 560 },
  reminders: { x: PAGE_STEP + 500, top: 0, w: 470, h: 560 },
  photos: { x: PAGE_STEP * 2, top: 0, w: 480, h: 560 },
  music: { x: PAGE_STEP * 2 + 500, top: 0, w: 470, h: 290 },
  videos: { x: PAGE_STEP * 2 + 500, top: 310, w: 470, h: 250 },
  documents: { x: PAGE_STEP * 3, top: 0, w: 480, h: 290 },
  benefits: { x: PAGE_STEP * 3, top: 310, w: 480, h: 250 },
  rides: { x: PAGE_STEP * 3 + 500, top: 0, w: 470, h: 560 },
  delivery: { x: PAGE_STEP * 4, top: 0, w: 480, h: 290 },
  services: { x: PAGE_STEP * 4, top: 310, w: 480, h: 250 },
  passwords: { x: PAGE_STEP * 4 + 500, top: 0, w: 470, h: 290 },
} satisfies Record<string, SlotRect>;

type Slot = keyof typeof slots;

const pageSlots: Record<HomePage, readonly Slot[]> = {
  MainCards: ["calendar", "email", "internet"],
  CallsAndReminders: ["videoCalling", "reminders"],
  PhotosAndMusic: ["photos", "music", "videos"],
  DocumentsAndRides: ["documents", "benefits", "rides"],
  DeliveryAndPasswords: ["delivery", "services", "passwords"],
};

const slotPage: Record<Slot, HomePage> = {
  calendar: "MainCards",
  email: "MainCards",
  internet: "MainCards",
  videoCalling: "CallsAndReminders",
  reminders: "CallsAndReminders",
  photos: "PhotosAndMusic",
  music: "PhotosAndMusic",
  videos: "PhotosAndMusic",
  documents: "DocumentsAndRides",
  benefits: "DocumentsAndRides",
  rides: "DocumentsAndRides",
  delivery: "DeliveryAndPasswords",
  services: "DeliveryAndPasswords",
  passwords: "DeliveryAndPasswords",
};

const allSlots: readonly Slot[] = [
  "calendar",
  "email",
  "internet",
  "videoCalling",
  "reminders",
  "photos",
  "music",
  "videos",
  "documents",
  "benefits",
  "rides",
  "delivery",
  "services",
  "passwords",
];

const shifts: Record<HomePage, number> = {
  MainCards: 0,
  CallsAndReminders: PAGE_STEP,
  PhotosAndMusic: PAGE_STEP * 2,
  DocumentsAndRides: PAGE_STEP * 3,
  DeliveryAndPasswords: PAGE_STEP * 4,
};

const leftShown = (right: number) => Math.min(1, Math.max(0, (right - LEFT_FADE.gone) / LEFT_FADE.fade));

type Pose = { transform: string; away: number; side: 1 | -1; level: 0 | 1 | 2; hidden: boolean; shown: number };
type CardPose = { rect: SlotRect; frame: HTMLElement; face: HTMLElement; turning: Turning; transform?: string; level?: number; hidden?: boolean; shown?: number };
type Rail = { stage: HTMLElement; cards: CardPose[] };
type CardFrame = { left: number; top: number | string; width: number; height: number | string };
type CardView = { full: boolean; rest: number; viewWidth: number };
type Swipe = { pointer: number; x: number; k: number; from: number; shift: number; moved: boolean; at: number; speed: number };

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

function railOf(stage: HTMLElement): Rail {
  const cards = [...stage.querySelectorAll<HTMLElement>("[data-home-card]")].flatMap((face) => {
    const slot = face.dataset.homeCard as Slot | undefined;
    const rect = slot ? slots[slot] : undefined;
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
 * Home: the greeting, the 14 launcher cards across the 5-page drum carousel (`spec/app/shell.md`),
 * the pager, and a banner when there is news. Each page keeps Camilla's 480 / 20 / 470 column rhythm
 * with 52px of the next page peeking on the right:
 * 1. Calendar + Email/Internet (`MainCards`)
 * 2. Video calling + Reminders (`CallsAndReminders`)
 * 3. Photos + Music/Videos (`PhotosAndMusic`)
 * 4. Documents/Benefits + Rides (`DocumentsAndRides`)
 * 5. Delivery/Services + Passwords (`DeliveryAndPasswords`).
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
  music,
  videos,
  documents,
  benefits,
  rides,
  delivery,
  services,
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
  const [measure, measured] = useSize<HTMLDivElement>();
  const box = measured ?? STAGE;
  const availableHeight = Math.max(0, box.height - bottomInset);
  const across = (box.width - STAGE.rail) / (STAGE.width - STAGE.rail);
  const scale = Math.min(1, across, full ? box.height / STAGE.height : 1);
  const stageWidth = compact ? Math.max(STAGE.width, box.width) : STAGE.width;
  const x = compact ? 0 : Math.max(0, (box.width - STAGE.rail - (STAGE.width - STAGE.rail) * scale) / 2);
  const columnStep = (stageWidth - STAGE.rail + COLUMN_GAP) / COLUMNS_IN_VIEW;
  const viewWidth = compact ? COLUMNS_IN_VIEW * columnStep - COLUMN_GAP : VIEW;
  const committed = pages.includes(page) ? page : "MainCards";
  const activeIndex = pages.indexOf(committed);
  const stopAt = (index: number) => {
    const target = pages[Math.max(0, Math.min(pages.length - 1, index))] ?? "MainCards";
    return compact ? pages.indexOf(target) * COLUMNS_IN_VIEW * columnStep : shifts[target];
  };
  const nearestTo = (at: number) => {
    let best = 0;
    for (let i = 1; i < pages.length; i += 1) {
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
    const rail = entering || layoutChanged || !railRef.current ? railOf(stage) : railRef.current;
    railRef.current = rail;
    if (entering || layoutChanged) {
      delete stage.dataset.turning;
      paint(rail, full, rest);
    } else {
      turnTo(rail, full, rest);
    }
    if (entering) play(stage, [{ opacity: 0 }, { opacity: 1 }], { duration: "quick", ease: "out-cubic" });
  }, [full, layout, rest]);
  const navigateTo = (targetIndex: number): boolean => {
    const clamped = Math.max(0, Math.min(pages.length - 1, targetIndex));
    const target = pages[clamped] ?? "MainCards";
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
    const shift = Math.max(stopAt(0) - SWIPE.overscroll, Math.min(stopAt(pages.length - 1) + SWIPE.overscroll, swipe.from - (event.clientX - swipe.x) / swipe.k));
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
    const onward = near === activeIndex ? Math.max(0, Math.min(pages.length - 1, activeIndex + flick)) : near;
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
  const cards: Record<Slot, ReactNode> = {
    calendar: useMemo(() => <HomeCalendarCard {...calendar} compact={compact} className={cn("size-full", calendar.className)} />, [calendar, compact]),
    email: useMemo(() => <HomeEmailCard {...email} compact={compact} className={cn("size-full", email.className)} />, [email, compact]),
    internet: useMemo(() => <InternetCard {...internet} compact={compact} className={cn("size-full", internet.className)} />, [internet, compact]),
    videoCalling: useMemo(() => <HomeServiceCard size="large" {...videoCalling} compact={compact} className={cn("size-full", videoCalling.className)} />, [videoCalling, compact]),
    reminders: useMemo(() => <HomeServiceCard size="large" {...reminders} compact={compact} className={cn("size-full", reminders.className)} />, [reminders, compact]),
    photos: useMemo(() => <FilesCard title="Photos" {...photos} compact={compact} className={cn("size-full", photos.className)} />, [photos, compact]),
    music: useMemo(() => <HomeMusicCard {...music} compact={compact} className={cn("size-full", music.className)} />, [music, compact]),
    videos: useMemo(() => <HomeServiceCard size="medium" {...videos} compact={compact} className={cn("size-full", videos.className)} />, [videos, compact]),
    documents: useMemo(() => <HomeServiceCard size="medium" {...documents} compact={compact} className={cn("size-full", documents.className)} />, [documents, compact]),
    benefits: useMemo(() => <HomeServiceCard size="medium" {...benefits} compact={compact} className={cn("size-full", benefits.className)} />, [benefits, compact]),
    rides: useMemo(() => <HomeServiceCard size="large" {...rides} compact={compact} className={cn("size-full", rides.className)} />, [rides, compact]),
    delivery: useMemo(() => <HomeServiceCard size="medium" {...delivery} compact={compact} className={cn("size-full", delivery.className)} />, [delivery, compact]),
    services: useMemo(() => <HomeServiceCard size="medium" {...services} compact={compact} className={cn("size-full", services.className)} />, [services, compact]),
    passwords: useMemo(() => passwords && <PasswordsCard {...passwords} compact={compact} className={cn("size-full", passwords.className)} />, [passwords, compact]),
  };
  const view: CardView = { full, rest, viewWidth };
  const frameOf = (slot: Slot): CardFrame => {
    const rect = slots[slot];
    if (full) return { left: rect.x, top: rect.top, width: rect.w, height: rect.h };
    const pageKey = slotPage[slot];
    const pageIndex = pages.indexOf(pageKey);
    const pageCards = pageKey === "DeliveryAndPasswords" && !passwords
      ? pageSlots[pageKey].filter((entry) => entry !== "passwords")
      : pageSlots[pageKey];
    const order = Math.max(0, pageCards.indexOf(slot));
    const width = (viewWidth - COLUMN_GAP * (pageCards.length - 1)) / pageCards.length;
    return {
      left: pageIndex * COLUMNS_IN_VIEW * columnStep + order * (width + COLUMN_GAP),
      top: 0,
      width,
      height: "100%",
    };
  };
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
            key={passwords ? "cards-with-passwords" : "cards"}
            ref={settle}
            onTransitionEnd={(event) => {
              if (event.propertyName === "transform" && event.target instanceof HTMLElement && "homeCard" in event.target.dataset) delete event.currentTarget.dataset.turning;
            }}
            className={cn("group/home absolute", full ? "top-40 left-[182px] h-[560px] w-[1042px]" : "top-2 right-0 bottom-0 left-[138px] overflow-x-clip overflow-y-visible")}>
            {allSlots.map((slot) => (slot === "passwords" && !passwords ? null : placeCard(slot, frameOf(slot), cards[slot], view)))}
          </div>
        )}
        <HomePager data-home-pager page={activeIndex} count={pages.length} compact={compact} arrows={layout !== "greeting"} onPageChange={(i) => { navigateTo(i); }} {...pager} />
      </div>
    </div>
  );
}
