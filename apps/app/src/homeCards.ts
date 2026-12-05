// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/calling.md, "Story: See video calling on Home"; spec/app/music.md, "Story: Listen to the radio"; spec/app/videos.md, "Story: Watch family clips and saved shows"; spec/shared/benefits.md, "Story: Answer questions and see what may help me"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"
import { benefitsGlance, homePaused, personOf } from "@repo/shared";
import type { HomeMusicCardProps, HomeServiceCardProps } from "@repo/ui";
import type { CarePlatformSnapshot } from "./carePlatform.vibe";
import { reminderTabletStatus } from "./care/reminders.ts";
import type { FileHome } from "./fileLibrary.vibe";

const clipTitles: Readonly<Record<string, { readonly title: string; readonly sender: string }>> = {
  "clip-leo-recital": { title: "Leo’s piano recital", sender: "Susan" },
  "clip-garden-tour": { title: "Backyard roses", sender: "David" },
};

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
      status: "Needs the internet",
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
      actionLabel: "Return to call",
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
      actionLabel: "Call back",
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
    actionLabel: names.length > 0 ? "Call" : undefined,
    ...open,
  };
}

export function buildRemindersCard(
  snapshot: CarePlatformSnapshot,
  open: { readonly disabled: boolean; readonly onClick: () => void },
): HomeServiceCardProps {
  const doneCount = snapshot.reminders.filter((r) => r.outcome === "Done").length;
  const due = snapshot.reminders.filter((r) => r.outcome === "Reminded");
  const lowMeds = snapshot.medicines.meds.filter((m) => m.daysSupplyRemaining <= 7);
  return {
    title: "Reminders",
    status: snapshot.reminders.length > 0
      ? `${doneCount} of ${snapshot.reminders.length} done today`
      : "Nothing planned today",
    badge: due.length > 0 ? `${due.length} due` : lowMeds.length > 0 ? "Refill soon" : undefined,
    badgeTone: due.length > 0 ? "signal" : "warn",
    rows: snapshot.reminders.slice(0, 2).map((r) => ({
      id: r.id,
      label: r.title,
      detail: reminderTabletStatus(r),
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
      status: "Needs the internet",
      playing: false,
      toggleDisabled: true,
      onClick: open.onClick,
      onTogglePlay,
    };
  }
  if (music.radioList === "CantReach") {
    return {
      title: "Music",
      status: "Not set up",
      detail: "Tap to try again",
      playing: false,
      toggleDisabled: true,
      onClick: open.onClick,
      onTogglePlay,
    };
  }
  const playing = music.playback === "Playing";
  return {
    title: "Music",
    status: station?.name ?? "Radio",
    detail: playing
      ? (music.title ? `Playing · ${music.title}` : "Playing")
      : music.playback === "PausedForCall"
        ? "Paused for a call"
        : music.playback === "PausedForVideo"
          ? "Paused for video"
          : "Tap Play to listen",
    playing,
    toggleDisabled: music.inCall || music.radioList !== "Reached",
    onClick: open.onClick,
    onTogglePlay,
  };
}

export function buildVideosCard(
  snapshot: CarePlatformSnapshot,
  online: boolean,
  open: { readonly disabled: boolean; readonly onClick: () => void },
): HomeServiceCardProps {
  const { videos } = snapshot;
  if (!videos.configured) {
    return { title: "Videos", status: "Not set up", rows: [], ...open };
  }
  const firstClipId = videos.clips[0];
  if (firstClipId) {
    const info = clipTitles[firstClipId];
    const isNew = !videos.watched.includes(firstClipId);
    return {
      title: "Videos",
      status: info ? `From ${info.sender} · ${info.title}` : "Family clip",
      badge: isNew ? "New" : undefined,
      badgeTone: "info",
      rows: [{ id: firstClipId, label: info?.title ?? firstClipId, detail: info ? `From ${info.sender}` : "Tap to watch" }],
      ...open,
    };
  }
  const firstShow = videos.shows[0];
  return {
    title: "Videos",
    status: firstShow ? (online ? firstShow.title : "Last updated a few minutes ago") : "No videos yet",
    rows: firstShow ? [{ id: firstShow.id, label: firstShow.title, detail: `Added by ${firstShow.addedBy}` }] : [],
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
    status: doc ? doc.name : "Bills, letters & scans",
    rows: doc ? [{ id: doc.name, label: doc.name, detail: "Tap to read or pay" }] : [],
    ...open,
  };
}

export function buildBenefitsCard(
  snapshot: CarePlatformSnapshot,
  open: { readonly disabled: boolean; readonly onClick: () => void },
): HomeServiceCardProps {
  const glance = benefitsGlance(snapshot.benefits);
  if (glance.tag === "BenefitsNotSetUp") {
    return { title: "Benefits", status: "Not set up", rows: [], ...open };
  }
  if (glance.tag === "NothingCheckedYet") {
    return { title: "Benefits", status: "Nothing checked yet", rows: [], ...open };
  }
  if (glance.tag === "MayQualifyFor") {
    return {
      title: "Benefits",
      status: `${glance.mayCount} program${glance.mayCount === 1 ? "" : "s"} may help`,
      badge: `${glance.mayCount} may help`,
      badgeTone: "ok",
      rows: [],
      ...open,
    };
  }
  if (glance.tag === "QuestionsToAnswer") {
    return {
      title: "Benefits",
      status: `${glance.questions} question${glance.questions === 1 ? "" : "s"} to answer`,
      badge: "In progress",
      badgeTone: "info",
      rows: [],
      ...open,
    };
  }
  if (glance.tag === "WaitingToHear") {
    return {
      title: "Benefits",
      status: `${glance.sentCount} application${glance.sentCount === 1 ? "" : "s"} waiting`,
      badge: "Waiting",
      badgeTone: "info",
      rows: [],
      ...open,
    };
  }
  if (glance.tag === "WaitsOnHer") {
    return {
      title: "Benefits",
      status: "Application ready for your tap",
      badge: "Ready",
      badgeTone: "signal",
      rows: [],
      ...open,
    };
  }
  return { title: "Benefits", status: "All checked", rows: [], ...open };
}

export function buildRidesCard(
  snapshot: CarePlatformSnapshot,
  online: boolean,
  open: { readonly disabled: boolean; readonly onClick: () => void },
): HomeServiceCardProps {
  if (!online) {
    return { title: "Rides", status: "Last updated a few minutes ago", rows: [], ...open };
  }
  const active = snapshot.rides.rides.find((r) => r.phase !== "Cancelled" && r.phase !== "Arrived");
  if (active) {
    return {
      title: "Rides",
      status: `To ${active.destination}`,
      badge: active.phase === "AwaitingCoSign" ? "Waiting for Susan" : "Booked",
      badgeTone: active.phase === "AwaitingCoSign" ? "warn" : "ok",
      rows: [{ id: active.id, label: active.destination, detail: active.driver.firstName ? `Driver: ${active.driver.firstName}` : "Ride planned" }],
      ...open,
    };
  }
  return {
    title: "Rides",
    status: "Where to?",
    rows: [{ id: "places", label: "Main St Clinic · Pharmacy · Market", detail: "Tap to book a ride" }],
    actionLabel: "Get a ride",
    ...open,
  };
}

export function buildDeliveryCard(
  snapshot: CarePlatformSnapshot,
  online: boolean,
  open: { readonly disabled: boolean; readonly onClick: () => void },
): HomeServiceCardProps {
  if (!online) {
    return { title: "Delivery", status: "Last updated a few minutes ago", rows: [], ...open };
  }
  const activeOrder = snapshot.deliveries.orders.find((o) => o.phase !== "Cancelled" && o.phase !== "Delivered" && o.phase !== "Settled");
  const lowMeds = snapshot.medicines.meds.filter((m) => m.daysSupplyRemaining <= 7);
  if (activeOrder) {
    return {
      title: "Delivery",
      status: activeOrder.phase === "AwaitingCoSign" ? "Waiting for Susan" : `${activeOrder.kind} order placed`,
      badge: activeOrder.phase === "AwaitingCoSign" ? "Waiting" : "Active",
      badgeTone: activeOrder.phase === "AwaitingCoSign" ? "warn" : "ok",
      rows: [],
      ...open,
    };
  }
  return {
    title: "Delivery",
    status: lowMeds.length > 0 ? `${lowMeds[0].name} running low` : "Groceries & refills",
    badge: lowMeds.length > 0 ? "Refill" : undefined,
    badgeTone: "warn",
    rows: [],
    ...open,
  };
}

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
  if (!online) {
    return { title: "Services", status: "Last updated a few minutes ago", rows: [], ...open };
  }
  const openJob = snapshot.services.jobs.find((j) => j.phase !== "Cancelled" && j.phase !== "Done");
  if (openJob) {
    return {
      title: "Services",
      status: openJob.summary,
      badge: openJob.phase === "PricesReady" ? "Quote ready" : "Active",
      badgeTone: "info",
      rows: [],
      ...open,
    };
  }
  return {
    title: "Services",
    status: "Help around the house",
    rows: [],
    ...open,
  };
}
