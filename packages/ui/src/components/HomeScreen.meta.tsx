import { Mail } from "lucide-react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { Banner, BannerButton, type BannerProps } from "./Banner.tsx";
import { Button } from "./Button.tsx";
import { tapCalls } from "./Button.meta.tsx";
import { files, filesEmpty } from "./FilesCard.meta.tsx";
import { calendar, calendarEmpty } from "./HomeCalendarCard.meta.tsx";
import { email, emailOffline } from "./HomeEmailCard.meta.tsx";
import type { HomeScreenProps } from "./HomeScreen.tsx";
import { documentsCard, remindersCard, videoCallingCard } from "./HomeServiceCard.meta.tsx";
import { defaultShortcutItems } from "./HomeShortcutTile.meta.tsx";
import { internet, internetOffline } from "./InternetCard.meta.tsx";
import { passwords, passwordsEmpty } from "./PasswordsCard.meta.tsx";
import { BellIcon } from "../icons.tsx";
import { Rail, WifiSlash } from "./Rail.tsx";
import { homeRail } from "./Rail.meta.tsx";
import { TabletScreen } from "./TabletScreen.tsx";

const onPageChange = fn();
const onOpenShortcut = fn();
const onEditShortcuts = fn();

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

const home: HomeScreenProps = {
  greeting: "Good evening",
  name: "Margaret",
  line: "Here’s your day",
  calendar,
  email,
  internet,
  videoCalling: videoCallingCard,
  reminders: remindersCard,
  photos: { ...files, title: "Photos", document: undefined },
  shortcuts: defaultShortcutItems,
  onOpenShortcut,
  onEditShortcuts,
  documents: documentsCard,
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
  banner: <Banner {...offlineBanner} />,
};

const compact: HomeScreenProps = { ...home, layout: "compact", className: "grace-compact bottom-[272px]" };

export const meta: ComponentMeta<HomeScreenProps> = {
  args: home,
  examples: {
    "Page 2 Calls & Reminders": { ...home, page: "CallsAndReminders" },
    "Page 3 Photos & Shortcuts": { ...home, page: "Page3" },
    "Page 4 Shortcuts & Documents": { ...home, page: "Page4" },
    "Page 5 Passwords": { ...home, page: "Page5" },
    "Reflow Two Shortcuts": { ...home, shortcuts: defaultShortcutItems.slice(0, 2), page: "Page3" },
    "Reflow Zero Shortcuts": { ...home, shortcuts: [], page: "Page3" },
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
    Default: tapCalls("More apps", onPageChange, { args: ["CallsAndReminders"], rest: true }),
    "Compact Page Calls": tapCalls("Previous page", onPageChange, { args: ["MainCards"], rest: true }),
    "Page 5 Passwords": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await expect(canvas.getByRole("button", { name: "Page 5" }).getAttribute("aria-current")).toBe("true");
      await userEvent.click(canvas.getByRole("button", { name: "Previous page" }));
      await expect(onPageChange).toHaveBeenCalledWith("Page4");
      (document.activeElement as HTMLElement | null)?.blur();
    },
  },
};
