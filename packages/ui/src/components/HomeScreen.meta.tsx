import { Mail } from "lucide-react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { Banner, BannerButton, type BannerProps } from "./Banner.tsx";
import { Button } from "./Button.tsx";
import { tapCalls } from "./Button.meta.tsx";
import { files, filesEmpty } from "./FilesCard.meta.tsx";
import { calendar, calendarEmpty } from "./HomeCalendarCard.meta.tsx";
import { email, emailOffline } from "./HomeEmailCard.meta.tsx";
import { musicCard } from "./HomeMusicCard.meta.tsx";
import type { HomeScreenProps } from "./HomeScreen.tsx";
import { remindersCard, ridesCard, videoCallingCard } from "./HomeServiceCard.meta.tsx";
import { internet, internetOffline } from "./InternetCard.meta.tsx";
import { passwords, passwordsEmpty } from "./PasswordsCard.meta.tsx";
import { BellIcon } from "../icons.tsx";
import { Rail, WifiSlash } from "./Rail.tsx";
import { homeRail } from "./Rail.meta.tsx";
import { TabletScreen } from "./TabletScreen.tsx";

const onPageChange = fn();

const offlineBanner: BannerProps = {
  tone: "system",
  icon: <WifiSlash size={28} />,
  title: "Not connected to the internet",
  line: "Grace and email need it.",
  actions: <BannerButton>Connect</BannerButton>,
};

const reminder: BannerProps = {
  tone: "dark",
  icon: <BellIcon className="size-7" />,
  title: "Dr. Patel",
  line: "Today at 2:30 pm · Suite 400",
  actions: <BannerButton>See details</BannerButton>,
};

const videosCard = {
  title: "Videos",
  status: "From Susan · Leo's recital",
  badge: "New",
  badgeTone: "info" as const,
};

const documentsCard = {
  title: "Documents",
  status: "2 saved papers",
  rows: [{ id: "visit", label: "Visit form.pdf", detail: "From Dr. Patel" }],
};

const deliveryCard = {
  title: "Delivery",
  status: "Groceries & refills",
  rows: [{ id: "groceries", label: "Whole Foods", detail: "Usual list ready" }],
};

const servicesCard = {
  title: "Services",
  status: "Help around the house",
  rows: [{ id: "plumber", label: "Plumber · Electrician · Handyman" }],
};

const home: HomeScreenProps = {
  panels: [
    { page: "MainCards", slot: { tag: "CalendarSlot" } },
    { page: "MainCards", slot: { tag: "EmailInternetSlot" } },
    { page: "VideoPage", slot: { tag: "VideoCallingSlot" } },
    { page: "CallsAndReminders", slot: { tag: "RemindersSlot" } },
    { page: "PhotosAndMusic", slot: { tag: "PhotosSlot" } },
    { page: "FirstShortcuts", slot: { tag: "ShortcutClusterSlot", clusterIndex: 0, items: [
      { id: "youtube", title: "YouTube", url: "https://www.youtube.com/" }, { id: "spotify", title: "Spotify", url: "https://open.spotify.com/" },
      { id: "instacart", title: "Instacart", url: "https://www.instacart.com/" }, { id: "uber", title: "Uber", url: "https://m.uber.com/" },
    ] } },
    { page: "SecondShortcuts", slot: { tag: "ShortcutClusterSlot", clusterIndex: 1, items: [
      { id: "facebook", title: "Facebook", url: "https://www.facebook.com/" }, { id: "wikipedia", title: "Wikipedia", url: "https://www.wikipedia.org/" },
    ] } },
    { page: "DocumentsAndRides", slot: { tag: "DocumentsSlot" } },
    { page: "DeliveryAndPasswords", slot: { tag: "PasswordsSlot" } },
  ],
  greeting: "Good evening",
  name: "Margaret",
  line: "Here’s your day",
  calendar,
  email,
  internet,
  videoCalling: videoCallingCard,
  reminders: remindersCard,
  photos: { ...files, title: "Photos", document: undefined },
  music: musicCard,
  videos: videosCard,
  documents: documentsCard,
  rides: ridesCard,
  delivery: deliveryCard,
  services: servicesCard,
  passwords,
  onPageChange,
};

const newTablet: HomeScreenProps = {
  ...home,
  calendar: calendarEmpty,
  email: { ...email, notConnected: true, messages: [] },
  photos: { ...filesEmpty, title: "Photos" },
  passwords: passwordsEmpty,
  banner: (
    <Banner
      icon={<Mail aria-hidden size={30} strokeWidth={2} />}
      title="Add your email"
      line="Then your messages, appointments and photos show up here."
      actions={<Button variant="prominent" size="compact">Add email</Button>}
    />
  ),
};

const offline: HomeScreenProps = {
  ...home,
  className: "offline",
  email: emailOffline,
  internet: internetOffline,
  videoCalling: { ...videoCallingCard, status: "Needs the internet", badge: undefined, rows: [], actionLabel: undefined },
  music: { ...musicCard, playing: false, toggleDisabled: true, status: "Needs the internet", detail: undefined },
  banner: <Banner {...offlineBanner} />,
};

const compact: HomeScreenProps = { ...home, layout: "compact", className: "grace-compact bottom-[272px]" };

export const meta: ComponentMeta<HomeScreenProps> = {
  args: home,
  examples: {
    "Page 2 Video calling": { ...home, page: "VideoPage" },
    "Page 3 Calls & Reminders": { ...home, page: "CallsAndReminders" },
    "Page 4 Photos & Music": { ...home, page: "PhotosAndMusic" },
    "Page 5 Photos & Shortcuts": { ...home, page: "FirstShortcuts" },
    "Page 6 Shortcuts": { ...home, page: "SecondShortcuts" },
    "Page 7 Documents & Rides": { ...home, page: "DocumentsAndRides" },
    "Page 8 Delivery & Passwords": { ...home, page: "DeliveryAndPasswords" },
    "Layout Compact": compact,
    "Compact Page Calls": { ...compact, page: "CallsAndReminders" },
    "Layout Greeting": { ...home, layout: "greeting", className: "grace-compact bottom-[578px]" },
    "New Tablet": newTablet,
    Reminder: {
      ...home,
      banner: <Banner {...reminder} />,
    },
  },
  states: { Offline: offline },
  decorator: (story) => (
    <TabletScreen className="group/tablet">
      <Rail
        {...homeRail("Home", {
          offline: { wifi: "group-has-[.offline]/tablet:hidden", slash: "hidden group-has-[.offline]/tablet:block" },
          grace: { rest: "group-has-[.grace-compact]/tablet:hidden", compact: "hidden group-has-[.grace-compact]/tablet:flex" },
        })}
      />
      {story()}
    </TabletScreen>
  ),
  play: {
    Default: tapCalls("More apps", onPageChange, { args: ["VideoPage"], rest: true }),
    "Compact Page Calls": tapCalls("Previous page", onPageChange, { args: ["VideoPage"], rest: true }),
    "Page 8 Delivery & Passwords": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await expect(canvas.getByRole("button", { name: "Page 8" }).getAttribute("aria-current")).toBe("true");
      await userEvent.click(canvas.getByRole("button", { name: "Previous page" }));
      await expect(onPageChange).toHaveBeenCalledWith("DocumentsAndRides");
      (document.activeElement as HTMLElement | null)?.blur();
    },
  },
};
