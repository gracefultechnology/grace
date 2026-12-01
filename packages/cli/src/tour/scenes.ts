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
const fill = (target: Target, value: string): Step => ({ kind: "fill", target, value });
const wait = (then: Expectation, timeoutMs: number): Step => ({ kind: "wait", then, timeoutMs });
const pressTwice = (target: Target, then: Expectation): Step => ({ kind: "press", target, then, times: 2 });
const swipe = (then: Expectation): Step => ({ kind: "swipe", then });
const verify = (that: Present): Step => ({ kind: "verify", that });
const still = (name: string): Step => ({ kind: "still", name });
const scheme = (value: "light" | "dark"): Step => ({ kind: "scheme", scheme: value });
const restart: Step = { kind: "restart" };

const role = (kind: Role) => (name: string | RegExp, place: Place = {}): Target => ({ by: "role", role: kind, name, ...place });
const button = role("button");
const checkbox = role("checkbox");
const radio = role("radio");
const region = role("region");
const toggle = role("switch");
const text = (value: string | RegExp, place: Place = {}): Target => ({ by: "text", text: value, ...place });
const label = (value: string): Target => ({ by: "label", label: value });

const seen = (target: Target): Present => ({ state: "seen", target });
const gone = (target: Target): Expectation => ({ state: "gone", target });
const enabled = (target: Target): Present => ({ state: "enabled", target });
const disabled = (target: Target): Present => ({ state: "disabled", target });
const checked = (target: Target): Present => ({ state: "checked", target });
const current = (target: Target): Present => ({ state: "current", target });
const filled = (target: Target): Present => ({ state: "filled", target });
const two = (target: Target): Present => ({ state: "count", target, count: 2 });

const page = (number: number) => press(button(`Page ${String(number)}`), current(button(`Page ${String(number)}`)));
const open = (pageNumber: number, title: string): readonly [Step, Step] => [
  page(pageNumber),
  press(button(new RegExp(`^${title}\\b`)), seen(region(title))),
];
const navigation: Target = { by: "role", role: "navigation", name: "Companion navigation" };
const tab = (name: string) => button(new RegExp(`^${name}`), { in: navigation });
const visit = (name: string) => press(tab(name), current(tab(name)));
const header: Target = { by: "role", role: "banner" };
const emergencyBanner = text(/^Emergency Active/, { in: { by: "role", role: "alert" } });
const inEmergency: Place = { in: region("Emergency Help") };
const inCalling: Place = { in: region("Family calling") };
const addEvent: readonly [Step, ...Step[]] = [
  press(button("Add Event"), seen(text("New Shared Event"))),
  fill(label("Event title"), "Lunch with Ruth"),
  press(button("Save Shared Event"), seen(text("Lunch with Ruth"))),
];

export const devices = {
  tablet: { app: "apps/app", viewport: { width: 1280, height: 800 }, mobile: false, opens: current(button("Page 1")), alive: { by: "role", role: "navigation", name: "Rail" } },
  companion: { app: "apps/companion", viewport: { width: 390, height: 844 }, mobile: true, opens: current(tab("Today")), alive: navigation },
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
      companion: [verify(seen(text("Margaret paused on a website prompt"))), still("today")],
    },
  },
  "1.2": {
    title: "Home drum: six new service cards",
    kind: "live",
    takes: {
      tablet: [
        swipe(current(button("Page 3"))), verify(seen(button("Passwords"))), still("page-3"),
        page(4), verify(seen(button(/^Call Family\b/))), verify(seen(button(/^Medications\b/))), still("page-4"),
        page(5), verify(seen(button(/^Rides & Groceries\b/))), verify(seen(button(/^Emergency Help\b/))), still("page-5"),
        page(6), verify(seen(button(/^Music\b/))), verify(seen(button(/^Home & Concierge\b/))), still("page-6"),
      ],
    },
  },
  "2.1": {
    title: "Call Family: video, voice and group",
    kind: "demoData",
    takes: {
      tablet: [
        ...open(4, "Call Family"), still("open"),
        press(button("Video", { beside: "Primary Caregiver" }), seen(text("Connected (Video)"))),
        still("video"),
        press(button("Typed"), filled(button("Typed"))), still("typed-captions"),
        press(button("Add to Group", { beside: "Family Member 1" }), two(text("In Call"))), still("group"),
        press(button("End Call"), seen(text("Who would you like to call?"))), still("ended"),
        press(button("Voice", { beside: "Primary Caregiver" }), seen(text("Connected (Voice)"))), still("voice"),
        press(button("End Call"), seen(text("Who would you like to call?"))),
        press(text("Drop-In Permissions"), seen(button("Turn off Drop-In for Primary Caregiver"))), still("drop-in"),
        press(button("Turn off Drop-In for Primary Caregiver"), seen(button("Allow Drop-In for Primary Caregiver"))),
        press(button("Allow Drop-In for Family Member 1"), seen(button("Turn off Drop-In for Family Member 1"))), still("drop-in-changed"),
      ],
    },
    unfilmable: [
      { moment: "Audio or video of another person", reason: "A call is local state that connects instantly; there is no media or second party." },
      { moment: "Captions of speech", reason: "Choosing Typed only changes the selected button; no speech or typing arrives to caption." },
    ],
  },
  "2.2": {
    title: "Medications and morning check-in",
    kind: "demoData",
    takes: {
      tablet: [
        ...open(4, "Medications"), still("open"),
        press(button("Mark Taken"), seen(text("Taken", { in: region("Medications") }))), still("taken"),
        press(button("Request Refill"), disabled(button("Refill Requested"))), still("refill"),
        press(button("Read Pharmacy Label"), seen(text(/openFDA/))), still("label"),
        press(button("Feeling Well"), gone(button("Feeling Well"))),
        verify(seen(text("Feeling Well"))), still("check-in"),
        restart,
        ...open(4, "Medications"),
        press(button("Snooze"), seen(text("Snoozed", { in: region("Medications") }))),
        press(button("Snooze"), disabled(button("Snooze"))), still("snoozed-twice"),
      ],
    },
    unfilmable: [
      { moment: "The pharmacy label read aloud", reason: "The button only shows mock text; nothing is spoken and no label source is contacted." },
      { moment: "A refill reaching a pharmacy", reason: "The request is local state with no pharmacy behind it." },
    ],
  },
  "2.3": {
    title: "Rides and groceries",
    kind: "demoData",
    takes: {
      tablet: [
        ...open(5, "Rides & Groceries"), still("open"),
        press(button("Book Accessible Ride"), seen(text("Your driver is about 20 min away"))),
        still("booked"),
        pressTwice(button("Try Another Driver"), gone(button("Try Another Driver"))),
        verify(seen(button("I’m Ready to Go Home"))), still("last-driver"),
        press(button("I’m Ready to Go Home"), seen(text("Your ride home is on the way"))), still("ride-home"),
        press(button("Review Cart ($64.00)"), seen(button("Place Order"))), still("cart"),
        press(button("Place Order"), seen(text("Order placed"))), still("ordered"),
      ],
    },
    unfilmable: [
      { moment: "A different driver after the first Try Another Driver", reason: "The first press changes nothing on screen. Only the second, to the last provider, shows: it removes the button." },
      { moment: "Grocery co-sign on the tablet", reason: "The fixed $64 cart is under the $120 limit, so Ask Caregiver to Approve never appears." },
      { moment: "A real driver, pickup or merchant confirmation", reason: "Providers are mocks. The ride home is offered before any pickup, and the order stops at Order placed." },
    ],
  },
  "2.4": {
    title: "Emergency Help: SOS, 911 and medical break-glass",
    kind: "demoData",
    takes: {
      tablet: [
        ...open(5, "Emergency Help"), still("open"),
        press(button("Call for Help (10s)"), seen(text(/^Sending SOS in/, inEmergency))), still("countdown"),
        wait(seen(text("Help is on the way", inEmergency)), 60_000), verify(seen(button("Call 911 Now"))), still("active"),
        press(button("Share Medical Info (15 min)"), disabled(button("Medical Info Shared (15 min)"))), still("break-glass"),
        press(button("Close Emergency Help"), gone(region("Emergency Help"))),
        verify(seen(emergencyBanner)), still("banner"),
        restart,
        ...open(5, "Emergency Help"),
        press(button("Call for Help (10s)"), seen(text(/^Sending SOS in/, inEmergency))),
        press(button(/Cancel Emergency/), seen(text("Do you need help?"))), still("cancelled"),
        press(button("Call 911 Now"), seen(text("Dial 911 on the phone keypad."))), verify(seen(button("Call 911 Now"))), still("911"),
        press(button("End Emergency"), gone(emergencyBanner)),
        verify(seen(text("Do you need help?"))), still("ended"),
        press(button("Call for Help (10s)"), seen(text(/^Sending SOS in/, inEmergency))),
        press(button("Send Now"), seen(text("Help is on the way", inEmergency))), still("send-now"),
      ],
    },
    unfilmable: [
      { moment: "Help actually being called", reason: "No call is placed and nobody is notified: \"Help is on the way\" is local state, and in this browser recording no dialer opens. In a browser Call 911 Now only says \"Dial 911 on the phone keypad.\" and stays on screen." },
      { moment: "Medical access ending after 15 minutes", reason: "Nothing on the tablet advances the break-glass clock, and no medical profile is sent." },
      { moment: "The Android dialer", reason: "The dialer plugin exists only in the native build, where it fills in the number without calling." },
    ],
  },
  "2.5": {
    title: "Music and enrichment",
    kind: "demoData",
    takes: {
      tablet: [
        ...open(6, "Music"), still("open"),
        press(button("Play", { beside: "Golden Jazz Playlist" }), seen(text("Playing", { in: region("Music") }))), still("playing"),
        press(button("Stop"), seen(text("Paused", { in: region("Music") }))), still("stopped"),
      ],
    },
    unfilmable: [{ moment: "Music playing", reason: "The state toggles, but the app has no audio playback." }],
  },
  "2.6": {
    title: "Home and concierge, with a hazard override",
    kind: "demoData",
    takes: {
      tablet: [
        ...open(6, "Home & Concierge"), still("open"),
        press(button("Request Home Help Quote"), seen(text("Quote ready ($185.00) — Waiting for caregiver approval"))), still("quote"),
        press(button("Gas Leak"), seen(emergencyBanner)),
        verify(disabled(button("Gas Leak"))), still("hazard"),
      ],
    },
    unfilmable: [
      { moment: "Emergency services contacted for a hazard", reason: "The override only sets local emergency state; no dialer or SOS request runs." },
      { moment: "Water Flood and Electrical Fire", reason: "Not recorded: they run the same override as Gas Leak, and one hazard disables the other two." },
      { moment: "Sending the pro to the home", reason: "The tablet has no way to receive a caregiver's approval, so it stops at Waiting for caregiver approval." },
    ],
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
    title: "Today: tablet health, daily rhythm and medications",
    kind: "demoData",
    takes: {
      companion: [
        verify(seen(text(/^\d+%$/))), verify(seen(text("Needs help"))), still("today"),
        press(button("Mark Taken"), seen(text("Taken"))), still("taken"),
        press(toggle("Activity sharing"), seen(text("Activity timeline is hidden while Margaret paused sharing."))), still("sharing-off"),
        restart,
        press(button("Snooze"), seen(text("Snoozed"))), still("snoozed"),
      ],
    },
    unfilmable: [
      { moment: "Health, rhythm or doses coming from the tablet", reason: "Every value is seeded in the Companion; the two apps are not connected." },
      { moment: "Margaret turning off sharing herself", reason: "The only switch is in the caregiver's app, which acts as the senior; the tablet has none." },
    ],
  },
  "3.2": {
    title: "Shared calendar",
    kind: "demoData",
    takes: {
      companion: [
        visit("Calendar"), still("calendar"),
        press(radio("Day"), gone(text("Garden Tea Visit"))), still("day"),
        press(radio("Week"), seen(text("Garden Tea Visit"))),
        press(radio("Month"), checked(radio("Month"))), still("month"),
        press(button("Add Event"), seen(text("New Shared Event"))),
        fill(label("Event title"), "Lunch with Ruth"),
        verify(checked(checkbox("Tell Margaret"))), still("composer"),
        press(button("Save Shared Event"), seen(text("Lunch with Ruth"))), still("saved"),
        press(button("Delete Event"), seen(text("Removed: Lunch with Ruth"))),
        press(button(/^History/), seen(text("Primary caregiver removed the event"))), still("deleted"),
        press(button("Connect Google Calendar"), seen(text("Google Calendar"))), still("sync"),
      ],
    },
    unfilmable: [
      { moment: "A real calendar connection", reason: "Connect Google Calendar shows a connected badge without any sign-in or sync." },
      { moment: "Week and Month showing different lists", reason: "All four sample events fall within one week; there is no month grid or date navigation." },
    ],
  },
  "3.3": {
    title: "Services: co-sign above the spend limit",
    kind: "demoData",
    takes: {
      companion: [
        visit("Services"), verify(disabled(button("Co-Sign & Approve"))), still("services"),
        press(button("Review items (2)"), seen(text("Water & Sewer (Monthly)"))),
        verify(seen(text(/45% above average/))), still("bill-items"),
        press(button("Co-Sign & Approve"), seen(text("In progress · ETA 15 min"))), still("bill-approved"),
        restart,
        visit("Services"),
        press(button("Decline"), seen(text("Declined"))), still("bill-declined"),
        press(button("Groceries"), seen(text("$78.50"))), still("groceries"),
        press(button("Decline"), seen(text("Declined"))),
        press(button("Rides"), seen(text("$28.00"))),
        press(button("Review items (2)"), enabled(button("Approve"))), still("ride"),
        press(button("Decline"), seen(text("Declined"))),
        press(button("Rides"), seen(text("$28.00"))),
        press(button("Review items (2)"), enabled(button("Approve"))),
        press(button("Approve"), seen(text("In progress · ETA 15 min"))), still("ride-approved"),
        restart,
        visit("Services"),
        press(button("Decline"), seen(text("Declined"))),
        press(button("Home Services"), seen(text("$44.00"))), still("home-quote"),
        press(button("Review items (2)"), enabled(button("Co-Sign & Approve"))),
        press(button("Co-Sign & Approve"), seen(text("Address shared after approval"))), still("home-approved"),
      ],
    },
    unfilmable: [{ moment: "An approved service being carried out", reason: "Quotes and the 15 minute ETA are seeded; no vendor, payment or tablet receives the approval." }],
  },
  "3.4": {
    title: "Care plan modes and settings",
    kind: "demoData",
    takes: {
      companion: [
        visit("Services"), verify(checked(radio("Collaborative"))),
        press(radio("Managed Care"), seen(text("Managed Care", { in: header }))), still("managed"),
        press(radio("Independent"), seen(text("Independent", { in: header }))), still("independent"),
        press(toggle("Quiet hours"), checked(toggle("Quiet hours"))), still("quiet-hours"),
      ],
    },
    unfilmable: [
      { moment: "Margaret agreeing to a care plan", reason: "The caregiver changes it alone; there is no agreement step on either device." },
      { moment: "The mode changing what needs approval", reason: "Service approvals do not read the care plan mode." },
    ],
  },
  "3.5": {
    title: "Help & Screen: screen help, calls, Drop-In and emergency",
    kind: "staged",
    takes: {
      companion: [
        visit("Help"), verify(checked(toggle("Allow Drop-In"))),
        verify(seen(text("Standby"))), still("help"),
        press(button("Video Call Margaret"), seen(text("Ringing"))), still("video-ringing"),
        press(button("End Call"), seen(text("Ready", inCalling))),
        press(button("Voice Call"), seen(text("Ringing"))), still("voice-ringing"),
        press(button("End Call"), seen(text("Ready", inCalling))),
        press(button("Start Drop-In"), seen(text("Drop-In (10s)"))), still("drop-in"),
        press(button("End Call"), seen(text("Ready", inCalling))),
        press(button("View Screen"), seen(text("Waiting for Margaret to approve"))),
        verify(disabled(button("Guide Pointer"))), verify(disabled(button("Take Control"))), still("waiting"),
        press(button("Stop Sharing"), seen(text("Not sharing right now"))), still("stopped"),
        restart,
        visit("Services"),
        press(radio("Managed Care"), seen(text("Managed Care", { in: header }))),
        visit("Help"),
        press(button("View Screen"), seen(text("Starting in 10 seconds"))), still("managed-care"),
      ],
    },
    unfilmable: [
      { moment: "A live screen mirror, pointer or takeover", reason: "There is no streaming transport and nothing reaches the tablet. A request waits until it is stopped, and under Managed Care its 10 seconds never count down." },
      { moment: "The Drop-In warning counting down", reason: "Drop-In (10s) is a fixed label; no clock runs and the tablet shows nothing." },
      { moment: "Margaret granting Drop-In", reason: "Consent is already on when the app opens, without anyone granting it." },
    ],
  },
  "3.6": {
    title: "Vault & Circle",
    kind: "demoData",
    takes: {
      companion: [
        visit("Vault"), still("locked"),
        press(button("Unlock Vault"), seen(text("Unlocked"))), still("unlocked"),
        press(radio("Full Access"), checked(radio("Full Access"))), still("full-access"),
        press(radio("Autofill Only"), checked(radio("Autofill Only"))),
        fill(label("Account name"), "Civic Utilities"),
        fill(label("Password"), "walkthrough-sample"),
        press(button("Save Password"), seen(text("Civic Utilities"))), still("password"),
        press(button("Scan Insurance Card"), seen(text("Needs review"))),
        press(button("Confirm Details"), seen(text("Confirmed"))),
        press(checkbox("Allow Grace to reference"), checked(checkbox("Allow Grace to reference"))),
        press(checkbox("Allow on calls"), checked(checkbox("Allow on calls"))), still("document"),
        press(button("Account Recovery (72h)"), seen(button("Start 72-Hour Recovery"))),
        press(button("Start 72-Hour Recovery"), seen(text("In progress (0h of 72h)"))),
        press(button("View Activity Log"), seen(text("72-hour account recovery started"))), still("activity"),
        press(button("Remove Access"), seen(text("Removed"))), still("removed"),
        press(button("Lock"), seen(button("Unlock Vault"))),
      ],
    },
    unfilmable: [
      { moment: "A biometric check or a camera scan", reason: "In a browser biometrics always pass and the scan returns fixed text." },
      { moment: "End-to-end encryption between devices", reason: "One process holds everything; there is no second device or key exchange." },
      { moment: "The 72 hour recovery elapsing", reason: "Nothing in the interface advances its clock." },
      { moment: "The Companion on a phone", reason: "It has no iOS or Android project; this is a mobile-sized browser." },
    ],
  },
  "4.1": {
    title: "Stuck on a website, and help on screen",
    kind: "staged",
    takes: {
      tablet: [verify(current(button("Page 1"))), still("home")],
      companion: [
        verify(seen(text("Margaret paused on a website prompt"))), still("stuck"),
        press(button("Help on Screen"), current(tab("Help"))),
        press(button("View Screen"), seen(text("Waiting for Margaret to approve"))), still("waiting"),
        press(button("Stop Sharing"), seen(text("Not sharing right now"))), still("stopped"),
      ],
    },
    unfilmable: [
      { moment: "The consent dialog on the tablet", reason: "Nothing in either app's interface can open it, and a Companion request never reaches the tablet." },
      { moment: "Approving a screen sharing request", reason: "Without the dialog nobody can approve it. Stop Sharing here withdraws a request that was never answered." },
    ],
  },
  "4.2": {
    title: "Emergency: the two apps, recorded separately",
    kind: "staged",
    takes: {
      tablet: [
        ...open(5, "Emergency Help"),
        press(button("Call for Help (10s)"), seen(text(/^Sending SOS in/, inEmergency))), still("countdown"),
        wait(seen(text("Help is on the way", inEmergency)), 60_000),
        press(button("Share Medical Info (15 min)"), disabled(button("Medical Info Shared (15 min)"))),
        press(button("Close Emergency Help"), gone(region("Emergency Help"))),
        verify(seen(emergencyBanner)), still("banner"),
      ],
      companion: [visit("Help"), verify(seen(text("Standby"))), still("standby")],
    },
    unfilmable: [
      { moment: "The Companion receiving the SOS", reason: "Nothing connects the apps; the Companion stays on Standby." },
      { moment: "A responder opening the medical view", reason: "It appears only after an SOS arrives, and none can." },
    ],
  },
  "4.3": {
    title: "Co-sign: the two apps, recorded separately",
    kind: "staged",
    takes: {
      tablet: [
        ...open(6, "Home & Concierge"),
        press(button("Request Home Help Quote"), seen(text("Quote ready ($185.00) — Waiting for caregiver approval"))), still("quote"),
      ],
      companion: [
        visit("Services"),
        press(button("Decline"), seen(text("Declined"))),
        press(button("Home Services"), seen(text("$44.00"))), still("quote"),
        press(button("Review items (2)"), enabled(button("Co-Sign & Approve"))),
        press(button("Co-Sign & Approve"), seen(text("Address shared after approval"))), still("approved"),
      ],
    },
    unfilmable: [{ moment: "The caregiver's approval reaching the tablet", reason: "Nothing connects the apps, and the $185 and $44 quotes are different seeded data." }],
  },
  "4.4": {
    title: "Family calls and shared calendar, recorded separately",
    kind: "staged",
    takes: {
      tablet: [
        verify(seen(text(/Nothing planned/))), still("calendar-empty"),
        ...open(4, "Call Family"),
        press(button("Video", { beside: "Primary Caregiver" }), seen(text("Connected (Video)"))), still("video"),
      ],
      companion: [
        visit("Help"),
        press(button("Video Call Margaret"), seen(text("Ringing"))), still("ringing"),
        visit("Calendar"),
        ...addEvent, still("event"),
      ],
    },
    unfilmable: [
      { moment: "A call connecting the two apps", reason: "Each app keeps its own call state; the Companion rings and the tablet never hears it." },
      { moment: "The event, its told-Margaret receipt or her veto", reason: "Calendar events are not sent to the tablet, which still shows nothing planned." },
    ],
  },
  "5.1": {
    title: "Dark mode",
    kind: "demoData",
    takes: {
      companion: [
        scheme("dark"), still("today-dark"),
        visit("Calendar"), still("calendar-dark"),
        visit("Services"), still("services-dark"),
        visit("Help"), still("help-dark"),
        visit("Vault"), still("vault-dark"),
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
