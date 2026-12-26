export type Device = "tablet" | "companion";

type Role = "alert" | "banner" | "button" | "checkbox" | "navigation" | "radio" | "region" | "switch";
interface Place {
  readonly in?: Target;
  readonly beside?: string;
}
export type Target = Place &
  (
    | { readonly by: "role"; readonly role: Role; readonly name?: string | RegExp }
    | { readonly by: "text"; readonly text: string | RegExp }
    | { readonly by: "label"; readonly label: string }
  );

export type Expectation =
  | { readonly state: "seen" | "enabled" | "disabled" | "checked" | "current" | "filled"; readonly target: Target }
  | { readonly state: "gone"; readonly target: Target }
  | { readonly state: "count"; readonly target: Target; readonly count: 2 }
  | { readonly state: "appears"; readonly scheme: "light" | "dark" };

type Present = Exclude<Expectation, { readonly state: "gone" }>;

export type Step =
  | { readonly kind: "press"; readonly target: Target; readonly then: Expectation; readonly times?: 2 }
  | { readonly kind: "swipe"; readonly then: Expectation }
  | { readonly kind: "fill"; readonly target: Target; readonly value: string }
  | { readonly kind: "wait"; readonly then: Expectation; readonly timeoutMs: number }
  | { readonly kind: "verify"; readonly that: Present }
  | { readonly kind: "restart" }
  | { readonly kind: "scheme"; readonly scheme: "light" | "dark" }
  | { readonly kind: "still"; readonly name: string };

export type Steps = readonly [Step, ...Step[]];
export interface Unfilmable {
  readonly moment: string;
  readonly reason: string;
}
type Takes =
  | { readonly tablet: Steps; readonly companion?: Steps }
  | { readonly tablet?: never; readonly companion: Steps };
type Gaps = readonly [Unfilmable, ...Unfilmable[]];

export type Scene = { readonly title: string } & (
  | { readonly kind: "live" | "demoData"; readonly takes: Takes; readonly unfilmable?: Gaps }
  | { readonly kind: "staged"; readonly takes: Takes; readonly unfilmable: Gaps }
  | { readonly kind: "unfilmable"; readonly takes?: never; readonly unfilmable: Gaps }
);

const press = (target: Target, then: Expectation): Step => ({ kind: "press", target, then });
const swipe = (then: Expectation): Step => ({ kind: "swipe", then });
const verify = (that: Present): Step => ({ kind: "verify", that });
const still = (name: string): Step => ({ kind: "still", name });
const scheme = (value: "light" | "dark"): Step => ({ kind: "scheme", scheme: value });
const restart: Step = { kind: "restart" };

const role = (kind: Role) => (name: string | RegExp, place: Place = {}): Target => ({ by: "role", role: kind, name, ...place });
const button = role("button");
const region = role("region");
const text = (value: string | RegExp, place: Place = {}): Target => ({ by: "text", text: value, ...place });

const seen = (target: Target): Present => ({ state: "seen", target });
const current = (target: Target): Present => ({ state: "current", target });

const page = (number: number) => press(button(`Page ${String(number)}`), current(button(`Page ${String(number)}`)));
const card = (title: string) => button(new RegExp(`^${title}\\b`));
const open = (pageNumber: number, title: string): readonly [Step, Step] => [
  page(pageNumber),
  press(card(title), seen(region(title))),
];
const navigation: Target = { by: "role", role: "navigation", name: "Companion navigation" };
const tab = (name: string) => button(name, { in: navigation });
const visit = (name: string) => press(tab(name), current(tab(name)));
const notConnected = seen(text("Not connected to a household yet."));
const canJoin = verify(seen(button("Join a circle")));

export const devices = {
  tablet: { app: "apps/app", viewport: { width: 1280, height: 800 }, mobile: false, opens: current(button("Page 1")), alive: { by: "role", role: "navigation", name: "Rail" } },
  companion: { app: "apps/companion", viewport: { width: 390, height: 844 }, mobile: true, opens: current(tab("Home")), alive: navigation },
} as const satisfies Record<Device, {
  readonly app: string;
  readonly viewport: { readonly width: number; readonly height: number };
  readonly mobile: boolean;
  readonly opens: Expectation;
  readonly alive: Target;
}>;

export const scenes = {
  "1.1": {
    title: "Cold open: the tablet, then the Companion",
    kind: "demoData",
    takes: {
      tablet: [verify(current(button("Page 1"))), still("home")],
      companion: [verify(notConnected), still("home")],
    },
  },
  "1.2": {
    title: "Home: the seven pages of cards and shortcuts",
    kind: "live",
    takes: {
      tablet: [
        swipe(current(button("Page 2"))), verify(seen(card("Reminders"))), still("page-2"),
        page(3), verify(seen(card("Photos"))), still("page-3"),
        page(4), verify(seen(card("YouTube"))), verify(seen(card("Spotify"))), verify(seen(card("Instacart"))), verify(seen(card("Uber"))), still("page-4"),
        page(5), verify(seen(card("TaskRabbit"))), verify(seen(card("Facebook"))), verify(seen(card("Instagram"))), verify(seen(card("Wikipedia"))), still("page-5"),
        page(6), verify(seen(card("Documents"))), still("page-6"),
        page(7), verify(seen(card("Passwords"))), still("page-7"),
      ],
    },
    unfilmable: [
      { moment: "Eighth Home stop for Video calling", reason: "Video calling is off by default and adds an eighth stop only when ?calling=1 or videoCallingEnabled is set." },
    ],
  },
  "2.2": {
    title: "Reminders and morning check-in",
    kind: "demoData",
    takes: {
      tablet: [
        ...open(2, "Reminders"), still("open"),
        press(button("Feeling Well"), seen(text(/^Checked in:/))), still("check-in"),
        restart,
        ...open(2, "Reminders"),
        press(button("Snooze"), seen(text("Morning check-in is snoozed for later."))), still("snoozed"),
      ],
    },
    unfilmable: [{ moment: "A reminder coming due", reason: "A new tablet has no reminders, and nothing in the recording waits for a clock time." }],
  },
  "2.3": {
    title: "Rides",
    kind: "demoData",
    takes: { tablet: [...open(6, "Rides"), verify(seen(text("Where to?"))), verify(seen(text("Leave now"))), still("open")] },
    unfilmable: [{ moment: "A price, a driver or a booked ride", reason: "Prices and bookings come from the household's server, which the recording does not contact." }],
  },
  "2.5": {
    title: "Music",
    kind: "demoData",
    takes: { tablet: [...open(3, "Music"), verify(seen(text("Choose a station to listen"))), still("stations")] },
    unfilmable: [{ moment: "A station playing", reason: "Stations stream from the internet, which the recording does not contact." }],
  },
  "2.7": {
    title: "Grace's care actions and privacy",
    kind: "staged",
    takes: { tablet: [press(button("Ask Grace"), seen(region("Grace"))), still("grace-window")] },
    unfilmable: [
      { moment: "Grace offering care action buttons", reason: "Replies need the cloud worker with model credentials; only the empty Grace window is recorded." },
      { moment: "Stop Sharing by pill, voice or volume chord", reason: "There is no remote session to stop, and nothing in the interface can start one." },
      { moment: "The Android privacy bridge blanking protected views", reason: "It exists only in the native Android build." },
    ],
  },
  "3.1": {
    title: "Companion Home before joining a circle",
    kind: "demoData",
    takes: { companion: [verify(notConnected), canJoin, still("home")] },
    unfilmable: [
      { moment: "Her day, what needs you and what is happening now", reason: "They come from her tablet through the household's server, and this Companion has joined no household." },
      { moment: "Joining a circle", reason: "It needs a Grace account and an invite, both checked by the household's server." },
    ],
  },
  "3.2": {
    title: "Shared calendar before joining a circle",
    kind: "demoData",
    takes: { companion: [visit("Calendar"), verify(notConnected), still("calendar")] },
    unfilmable: [{ moment: "Adding, changing or removing a shared event", reason: "The calendar opens only for a phone that has joined a household." }],
  },
  "3.6": {
    title: "People before joining a circle",
    kind: "demoData",
    takes: { companion: [visit("People"), verify(notConnected), canJoin, still("people")] },
    unfilmable: [
      { moment: "Her circle, her papers and my page", reason: "They open only for a phone that has joined a household." },
      { moment: "The Companion on a phone", reason: "This is a mobile-sized browser, not the iOS or Android build." },
    ],
  },
  "4.1": {
    title: "Stuck on a website, and help on screen",
    kind: "staged",
    takes: { tablet: [verify(current(button("Page 1"))), still("home")] },
    unfilmable: [
      { moment: "The Companion hearing that she is stuck", reason: "The Companion has joined no household, so nothing from the tablet reaches it." },
      { moment: "The consent dialog on the tablet", reason: "Nothing in either app's interface can open it, and a Companion request never reaches the tablet." },
      { moment: "Approving a screen sharing request", reason: "Without the dialog nobody can approve it." },
    ],
  },
  "4.4": {
    title: "The calendar on each app, recorded separately",
    kind: "staged",
    takes: {
      tablet: [verify(seen(text("Nothing planned"))), press(button(/\bCalendar\b/), seen(region("Calendar"))), still("calendar")],
      companion: [visit("Calendar"), verify(notConnected), still("calendar")],
    },
    unfilmable: [{ moment: "One event appearing on both", reason: "Nothing connects the two apps while they are recorded." }],
  },
  "5.1": {
    title: "Dark mode",
    kind: "demoData",
    takes: {
      companion: [
        scheme("dark"), still("home-dark"),
        visit("Calendar"), still("calendar-dark"),
        visit("People"), still("people-dark"),
      ],
    },
    unfilmable: [{ moment: "The tablet in dark mode", reason: "The tablet pins its page to the light theme, so switching the device to dark changes nothing on screen." }],
  },
  "5.2": {
    title: "Compliance tooling in the terminal",
    kind: "unfilmable",
    unfilmable: [{ moment: "pnpm cli enclave check and the simulated crypto-shred", reason: "Terminal output, not a page of either app." }],
  },
  "5.3": {
    title: "Scorecard",
    kind: "unfilmable",
    unfilmable: [{ moment: "The completion table and critical path", reason: "A report page, not a page of either app." }],
  },
} as const satisfies Record<string, Scene>;

export type SceneId = keyof typeof scenes;
