// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/concierge/groceryAndErrands.md, "Story: See delivery on Home"; spec/shared/calling.md, "Story: See video calling on Home"; spec/app/music.md, "Story: Listen to the radio"; spec/app/music.md, "Story: See the radio on Home"; spec/app/videos.md, "Story: Watch what my family sent"; spec/app/videos.md, "Story: See videos on Home"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"
import { deliveryGlance, rideGlance, servicesGlance, stapleDue } from "@repo/concierge";
import { homePaused, personOf } from "@repo/shared";
import type { HomeMusicCardProps, HomeServiceCardProps } from "@repo/ui";
import { deliveryLineIsLive, rideLineIsLive, servicesLineIsLive } from "../gen/app__shell.ts";
import { musicGlance } from "../gen/app__music.ts";
import { videoGlance } from "../gen/app__videos.ts";
import { type CarePlatformSnapshot, primaryHelperNameOf } from "./carePlatform.vibe";
import { reminderSummary, reminderTabletStatus } from "./care/reminders.ts";
import { dayOf } from "./calendarWindow.vibe";
import type { FileHome } from "./fileLibrary.vibe";

export function greetingNameOf(snapshot: CarePlatformSnapshot): string | undefined {
  const fact = snapshot.savedDetails.facts.find((f) => f.factKey === "name" && f.status === "Stored");
  return fact && fact.value.trim() !== "" ? fact.value.trim() : undefined;
}

export function activeCallNameOf(snapshot: CarePlatformSnapshot): string {
  const { remote, circle } = snapshot;
  const other = remote.joined.find((id) => id !== "senior") ?? remote.withWhom;
  if (other === "graceHelp") return "Grace Help";
  const found = other ? personOf(circle, other).name : "";
  if (found !== "") return found;
  return other ? other.charAt(0).toUpperCase() + other.slice(1) : "Family";
}

export function buildVideoCallingCard(
  snapshot: CarePlatformSnapshot,
  online: boolean,
  open: { readonly disabled: boolean; readonly onClick: () => void },
): HomeServiceCardProps {
  const { remote, circle } = snapshot;
  if (!online) {
    return {
      title: "Video calling",
      status: "Last updated a few minutes ago",
      rows: [],
      ...open,
    };
  }
  if (remote.phase === "Live") {
    const name = activeCallNameOf(snapshot);
    return {
      title: "Video calling",
      status: `On call with ${name}`,
      badge: "On call",
      badgeTone: "ok",
      rows: [{ id: "live", label: name, detail: "Tap to return to your call", badge: "Live", badgeTone: "ok" }],
      ...open,
    };
  }
  if (remote.missedFrom !== "") {
    const missedName = personOf(circle, remote.missedFrom).name;
    const name = missedName !== "" ? missedName : remote.missedFrom;
    return {
      title: "Video calling",
      status: `Missed call from ${name}`,
      badge: "Missed",
      badgeTone: "signal",
      rows: [{ id: remote.missedFrom, label: name, detail: "Tap to call back" }],
      ...open,
    };
  }
  const names = remote.callable.map((id) => {
    const label = personOf(circle, id).name;
    return label !== "" ? label : id;
  });
  return {
    title: "Video calling",
    status: names.length > 0 ? `${names.slice(0, 2).join(" & ")} · ready` : "Not set up",
    rows: names.slice(0, 2).map((name, idx) => ({
      id: remote.callable[idx] ?? name,
      label: name,
      detail: "Tap to video call",
    })),
    ...open,
  };
}

// spec/app/calendars.md, "Story: See today's reminders at a glance on Home"
export function buildRemindersCard(
  snapshot: CarePlatformSnapshot,
  open: { readonly disabled: boolean; readonly onClick: () => void },
  today = dayOf(Date.now()),
): HomeServiceCardProps {
  const helperName = primaryHelperNameOf(snapshot.circle);
  const { glance } = reminderSummary(snapshot.reminders, today, today);
  const focus = "id" in glance ? snapshot.reminders.filter((r) => r.id === glance.id) : [];
  const status = glance.tag === "NoRemindersYet" || glance.tag === "NoRemindersToday" ? snapshot.reminders.length ? "Nothing today" : "No reminders yet"
    : glance.tag === "AllRemindersDone" ? "All done"
    : glance.tag === "ReminderDueNow" ? "Due now"
    : glance.tag === "ReminderNotDoneYet" ? "Not done yet"
    : glance.tag === "ReminderAsksAgain" ? "Asks again later"
    : glance.more === 0 ? "Last one today" : `${glance.more} more today`;
  return {
    title: "Reminders",
    status,
    badge: glance.tag === "ReminderDueNow" ? "Due" : undefined,
    badgeTone: "signal",
    rows: focus.map((r) => ({
      id: r.id,
      label: r.title,
      detail: reminderTabletStatus(r, helperName),
      badge: r.outcome === "Done" ? "Done" : r.outcome === "Reminded" ? "Due" : undefined,
      badgeTone: r.outcome === "Done" ? "ok" : "warn",
    })),
    ...open,
  };
}

export function buildMusicCard(
  snapshot: CarePlatformSnapshot,
  online: boolean,
  open: { readonly onClick: () => void },
  onTogglePlay: () => void,
): HomeMusicCardProps {
  const { music } = snapshot;
  const station = music.stations.find((s) => s.id === music.station) ?? music.stations[0];
  if (!online) {
    return {
      title: "Music",
      status: "Last updated a few minutes ago",
      playing: false,
      toggleDisabled: true,
      onClick: open.onClick,
      onTogglePlay,
    };
  }
  const glance = musicGlance(music);
  if (glance.tag === "MusicNotSetUp") {
    return {
      title: "Music",
      status: "Not set up",
      detail: glance.tryAgain ? "Can’t load your stations" : undefined,
      playing: false,
      toggleDisabled: true,
      onClick: open.onClick,
      onTogglePlay,
    };
  }
  if (glance.tag === "MusicStarting") {
    return {
      title: "Music",
      status: station?.name ?? "Radio",
      detail: "Starting…",
      playing: true,
      toggleDisabled: true,
      onClick: open.onClick,
      onTogglePlay,
    };
  }
  if (glance.tag === "StationNotWorking") {
    return {
      title: "Music",
      status: station?.name ?? "Radio",
      detail: "This station isn’t working",
      playing: false,
      toggleDisabled: music.inCall,
      onClick: open.onClick,
      onTogglePlay,
    };
  }
  const playing = glance.tag === "MusicPlaying";
  return {
    title: "Music",
    status: station?.name ?? "Radio",
    detail: playing
      ? (glance.title ? `Playing · ${glance.title}` : "Playing")
      : glance.tag === "MusicPausedForCall"
        ? "Paused for a call"
        : glance.tag === "MusicPausedForVideo"
          ? "Paused for video"
          : glance.tag === "MusicPaused"
            ? "Paused"
            : "Not playing",
    playing,
    toggleDisabled: music.inCall,
    onClick: open.onClick,
    onTogglePlay,
  };
}

export function buildVideosCard(
  snapshot: CarePlatformSnapshot,
  online: boolean,
  open: { readonly disabled: boolean; readonly onClick: () => void },
): HomeServiceCardProps {
  const { videos, clipsMeta } = snapshot;
  const glance = videoGlance(videos);
  if (glance.tag === "VideosNotSetUp") {
    return { title: "Videos", status: "Not set up", rows: [], ...open };
  }
  if (glance.tag === "NoVideos") {
    return {
      title: "Videos",
      status: "No videos yet",
      rows: [{ id: "empty-videos", label: "Videos your family sends will appear here.", detail: "" }],
      ...open,
    };
  }
  if (glance.tag === "LatestVideo") {
    const info = clipsMeta[glance.clip];
    const fallbackLabel = glance.clip.replace(/^clip-/, "").replace(/-/g, " ");
    const display = info?.title ?? (fallbackLabel.charAt(0).toUpperCase() + fallbackLabel.slice(1));
    return {
      title: "Videos",
      status: glance.isNew ? "New from family" : display,
      badge: glance.isNew ? "New" : undefined,
      badgeTone: "info",
      rows: [{ id: glance.clip, label: display, detail: info?.sender ? `From ${info.sender}` : "Family clip" }],
      ...open,
    };
  }
  const show = videos.shows.find((s) => s.id === glance.show);
  return {
    title: "Videos",
    status: online ? (show?.title ?? glance.show) : "Last updated a few minutes ago",
    rows: show ? [{ id: show.id, label: show.title, detail: `Added by ${show.addedBy}` }] : [],
    ...open,
  };
}

export function buildDocumentsCard(
  files: FileHome | undefined,
  open: { readonly disabled: boolean; readonly onClick: () => void },
): HomeServiceCardProps {
  const doc = files?.document;
  return {
    title: "Documents",
    status: doc ? doc.name : "No documents yet",
    rows: doc ? [{ id: doc.name, label: doc.name, detail: "Saved paper" }] : [],
    ...open,
  };
}

type OpenCard = { readonly disabled: boolean; readonly onClick: () => void };

// spec/app/shell.md, "Offline, the Rides, Delivery, Services and Video calling cards hide every line that says something is happening now"
function offlineServiceCard(title: string, live: boolean, open: OpenCard): HomeServiceCardProps {
  return { title, status: live ? "Last updated a few minutes ago" : "Needs the internet", rows: [], ...open };
}

// spec/concierge/ridePlanning.md, "Story: See my ride on Home and on my calendar"
export function buildRidesCard(
  snapshot: CarePlatformSnapshot,
  online: boolean,
  open: OpenCard,
): HomeServiceCardProps {
  const helperName = primaryHelperNameOf(snapshot.circle);
  const glance = rideGlance(snapshot.rides);
  if (!online && (glance.rank === 0 || rideLineIsLive(glance.kind))) return offlineServiceCard("Rides", rideLineIsLive(glance.kind), open);
  const ride = snapshot.rides.rides.find((item) => item.id === glance.rideId);
  const status = {
    GlanceNotSetUp: "Where to?", GlanceIdle: "No rides booked", GlanceOffer: "Ride available",
    GlanceArrived: "Got there", GlanceBooked: "Ride booked", GlanceBooking: "Booking your ride…",
    GlanceCarComing: "Car on the way", GlanceOnTheWay: "On your way", GlanceCaregiverSaidNo: `${helperName} said not now`,
    GlanceWaitingForCaregiver: `Waiting for ${helperName}`, GlanceDoesNotFit: "Check the pickup time",
    GlanceNotBooked: "Ride not booked", GlanceNoCar: "No car came", GlanceCarHere: "Your car is here",
  }[glance.kind];
  return {
    title: "Rides", status,
    badge: glance.kind === "GlanceNotSetUp" ? "Not set up" : undefined,
    rows: ride ? [{ id: ride.id, label: ride.destination, detail: ride.driver.firstName ? `Driver: ${ride.driver.firstName}` : status }] : [],
    ...open,
  };
}

// spec/concierge/groceryAndErrands.md, "Story: See delivery on Home"
export function buildDeliveryCard(
  snapshot: CarePlatformSnapshot,
  online: boolean,
  open: OpenCard,
): HomeServiceCardProps {
  const helperName = primaryHelperNameOf(snapshot.circle);
  const glance = deliveryGlance(snapshot.deliveries);
  if (!online && (glance.rank === 0 || deliveryLineIsLive(glance.kind))) return offlineServiceCard("Delivery", deliveryLineIsLive(glance.kind), open);
  const line = (status: string, badge?: string, badgeTone?: HomeServiceCardProps["badgeTone"]): HomeServiceCardProps => ({
    title: "Delivery",
    status,
    ...(badge === undefined ? {} : { badge, badgeTone }),
    rows: [],
    ...open,
  });
  switch (glance.kind) {
    case "DeliveryNotSetUp":
      return { ...line("Not set up"), rows: [{ id: "set-up", label: "Tap to set up groceries." }] };
    case "FinishYourOrder":
      return line("Finish your order", "Waiting", "warn");
    case "ProblemWithOrder":
      return line("Problem with your order", "Problem", "warn");
    case "DidItCome":
      return line("Did your groceries come?", "Answer", "signal");
    case "WaitingForCaregiver":
      return line(`Waiting for ${helperName}`, "Waiting", "warn");
    case "CaregiverSaidNo":
      return line(`${helperName} said not now`);
    case "Arriving":
      return line("Arriving", "Ordered", "ok");
    case "CameToday":
      return line("Came today", "Delivered", "ok");
    case "ReadyToCheckOut":
      return line("Ready to check out");
    case "RestockDue":
      return line(dueLine(snapshot, glance.dueCount));
    case "NothingOnTheWay":
      return line("Nothing on the way");
  }
}

function dueLine(snapshot: CarePlatformSnapshot, dueCount: number): string {
  const d = snapshot.deliveries;
  const names = d.staples.filter((s) => stapleDue(d, s)).map((s) => s.name);
  if (names.length === 0) return `${dueCount} due`;
  const shown = names.slice(0, 2).join(", ");
  return names.length > 2 ? `${shown} and ${names.length - 2} more are due` : `${shown} ${names.length === 1 ? "is" : "are"} due`;
}

// spec/concierge/homeServices.md, "Story: See Services on Home"
export function buildServicesCard(
  snapshot: CarePlatformSnapshot,
  online: boolean,
  open: { readonly disabled: boolean; readonly onClick: () => void },
): HomeServiceCardProps {
  if (homePaused(snapshot.circle)) {
    return {
      title: "Services",
      status: "Home problem open — visits paused",
      badge: "Paused",
      badgeTone: "warn",
      rows: [],
      ...open,
    };
  }
  const helperName = primaryHelperNameOf(snapshot.circle);
  const glance = servicesGlance(snapshot.services);
  if (!online && (glance.rank === 0 || servicesLineIsLive(glance.kind))) return offlineServiceCard("Services", servicesLineIsLive(glance.kind), open);
  const status = {
    ServicesNotSetUp: "Not set up", NothingBooked: "Nothing booked", AskingPros: "Calling around",
    DeskLooking: "Getting prices", PricesIn: "Prices are in", VisitBooked: "Visit booked", BookingPro: "Booking…",
    VisitArrived: "They’re here", CancellingVisit: "Cancelling…", WaitingForCaregiverOk: `Waiting for ${helperName}`,
    CaregiverSaidNoJob: `${helperName} said not now`, NoOneFree: "No one free", NoShowJob: "No one came",
    NotConnectedYet: "Not connected yet", HomePaused: "Home paused",
  }[glance.kind];
  return { title: "Services", status, rows: [], ...open };
}
