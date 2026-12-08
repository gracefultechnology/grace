// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/calling.md, "Story: See video calling on Home"; spec/app/music.md, "Story: Listen to the radio"; spec/app/music.md, "Story: See the radio on Home"; spec/app/videos.md, "Story: Watch what my family sent"; spec/app/videos.md, "Story: See videos on Home"; spec/shared/benefits.md, "Story: Find help I may qualify for"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/concierge/groceryAndErrands.md, "Story: See delivery on Home"
import { deliveryGlance } from "@repo/concierge"
import { benefitsGlance, homePaused, personOf } from "@repo/shared";
import type { HomeMusicCardProps, HomeServiceCardProps } from "@repo/ui";
import { musicGlance } from "../gen/app__music.ts";
import { videoGlance } from "../gen/app__videos.ts";
import { type CarePlatformSnapshot, primaryHelperNameOf } from "./carePlatform.vibe";
import { reminderTabletStatus } from "./care/reminders.ts";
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

export function buildRemindersCard(
  snapshot: CarePlatformSnapshot,
  open: { readonly disabled: boolean; readonly onClick: () => void },
): HomeServiceCardProps {
  const helperName = primaryHelperNameOf(snapshot.circle);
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
      detail: glance.tryAgain ? "Can’t reach the radio list" : undefined,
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

export function buildBenefitsCard(
  snapshot: CarePlatformSnapshot,
  online: boolean,
  open: { readonly disabled: boolean; readonly onClick: () => void },
): HomeServiceCardProps {
  if (!online) {
    return { title: "Benefits", status: "Needs the internet", rows: [], ...open };
  }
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

type OpenCard = { readonly disabled: boolean; readonly onClick: () => void };

function offlineServiceCard(title: string, open: OpenCard): HomeServiceCardProps {
  return { title, status: "Needs the internet", rows: [], ...open };
}

export function buildRidesCard(
  snapshot: CarePlatformSnapshot,
  online: boolean,
  open: OpenCard,
): HomeServiceCardProps {
  if (!online) return offlineServiceCard("Rides", open);
  const helperName = primaryHelperNameOf(snapshot.circle);
  const active = snapshot.rides.rides.find((r) => r.phase !== "Cancelled" && r.phase !== "Arrived");
  if (active) {
    return {
      title: "Rides",
      status: `To ${active.destination}`,
      badge: active.phase === "AwaitingCoSign" ? `Waiting for ${helperName}` : "Booked",
      badgeTone: active.phase === "AwaitingCoSign" ? "warn" : "ok",
      rows: [{ id: active.id, label: active.destination, detail: active.driver.firstName ? `Driver: ${active.driver.firstName}` : "Ride planned" }],
      ...open,
    };
  }
  return { title: "Rides", status: "Where to?", rows: [], ...open };
}

export function buildDeliveryCard(
  snapshot: CarePlatformSnapshot,
  online: boolean,
  open: OpenCard,
): HomeServiceCardProps {
  if (!online) return offlineServiceCard("Delivery", open);
  const helperName = primaryHelperNameOf(snapshot.circle);
  const glance = deliveryGlance(snapshot.deliveries);
  const order = glance.orderId !== ""
    ? snapshot.deliveries.orders.find((o) => o.id === glance.orderId)
    : undefined;
  const meta = order ? snapshot.groceryUi.orderMetaById[order.id] : undefined;
  const storeLabel = meta?.storeName || (order ? order.kind : "Delivery");
  const lowMeds = snapshot.medicines.meds.filter((m) => m.daysSupplyRemaining <= 7);

  switch (glance.kind) {
    case "CheckingOrderStatus":
      return {
        title: "Delivery",
        status: "Checking order status…",
        badge: "Checking",
        badgeTone: "warn",
        rows: order ? [{ id: order.id, label: storeLabel, detail: "Confirming with store" }] : [],
        ...open,
      };
    case "SubstitutionAlert": {
      const sub = snapshot.deliveries.substitutions.find((s) => s.orderId === glance.orderId && s.status === "SubPending");
      return {
        title: "Delivery",
        status: sub ? `Swap: ${sub.originalItem}` : "Shopper asked about a swap",
        badge: "Action needed",
        badgeTone: "signal",
        rows: sub ? [{ id: sub.subId, label: `${sub.originalItem} → ${sub.replacementItem}`, detail: "Tap to approve or refund" }] : [],
        ...open,
      };
    }
    case "FinishYourOrder":
      return {
        title: "Delivery",
        status: "Finish your order",
        badge: "Tap to finish",
        badgeTone: "signal",
        rows: order ? [{ id: order.id, label: storeLabel, detail: "Ready for your tap" }] : [],
        ...open,
      };
    case "ProblemWithOrder":
      return {
        title: "Delivery",
        status: order?.phase === "Failed" ? "Order didn’t go through" : "Problem with your order",
        badge: "Needs help",
        badgeTone: "warn",
        rows: order ? [{ id: order.id, label: storeLabel, detail: "Tap to review" }] : [],
        ...open,
      };
    case "DidItCome":
      return {
        title: "Delivery",
        status: "Did your order come?",
        badge: "Check in",
        badgeTone: "warn",
        rows: order ? [{ id: order.id, label: storeLabel, detail: "Tap to let Grace know" }] : [],
        ...open,
      };
    case "WaitingForCaregiver":
      return {
        title: "Delivery",
        status: `Waiting for ${helperName}`,
        badge: "Waiting",
        badgeTone: "warn",
        rows: order ? [{ id: order.id, label: storeLabel, detail: `Asked ${helperName} to OK it` }] : [],
        ...open,
      };
    case "CaregiverSaidNo":
      return {
        title: "Delivery",
        status: `${helperName} said not now`,
        badge: "Not placed",
        badgeTone: "info",
        rows: order ? [{ id: order.id, label: storeLabel, detail: "Cart saved for review" }] : [],
        ...open,
      };
    case "Arriving":
      return {
        title: "Delivery",
        status: order && order.courierEtaMin > 0 ? `Arriving in ${String(order.courierEtaMin)} min` : "On the way",
        badge: "On the way",
        badgeTone: "ok",
        rows: order
          ? [{ id: order.id, label: storeLabel, detail: meta?.courierName ? `Courier: ${meta.courierName}` : "Out for delivery" }]
          : [],
        ...open,
      };
    case "PreparingOrder":
      return {
        title: "Delivery",
        status: order?.phase === "Shopping" ? "Shopper is picking items" : order?.phase === "StoreAccepted" ? "Store accepted order" : `${order?.kind ?? "Delivery"} order placed`,
        badge: order?.phase === "Shopping" ? "Shopping" : "Active",
        badgeTone: "ok",
        rows: order ? [{ id: order.id, label: storeLabel, detail: order.courierEtaMin > 0 ? `Est. ${String(order.courierEtaMin)} min` : "Preparing your order" }] : [],
        ...open,
      };
    case "CameToday":
      return {
        title: "Delivery",
        status: "Delivered today",
        badge: "Delivered",
        badgeTone: "ok",
        rows: order ? [{ id: order.id, label: storeLabel, detail: "Tap to view receipt or reorder" }] : [],
        ...open,
      };
    case "ReadyToCheckOut":
      return {
        title: "Delivery",
        status: "Cart ready to review",
        badge: "Ready",
        badgeTone: "info",
        rows: order ? [{ id: order.id, label: storeLabel, detail: `${String(order.itemCount)} item${order.itemCount === 1 ? "" : "s"}` }] : [],
        ...open,
      };
    case "RestockDue":
      return {
        title: "Delivery",
        status: `${String(glance.dueCount)} usual${glance.dueCount === 1 ? "" : "s"} due to restock`,
        badge: "Restock",
        badgeTone: "info",
        rows: [],
        ...open,
      };
    case "DeliveryNotSetUp":
      return {
        title: "Delivery",
        status: lowMeds.length > 0 ? `${lowMeds[0].name} running low` : "Not set up",
        badge: lowMeds.length > 0 ? "Refill" : undefined,
        badgeTone: "warn",
        rows: [],
        ...open,
      };
    case "NothingOnTheWay":
      return {
        title: "Delivery",
        status: lowMeds.length > 0 ? `${lowMeds[0].name} running low` : "Groceries & refills",
        badge: lowMeds.length > 0 ? "Refill" : undefined,
        badgeTone: "warn",
        rows: [],
        ...open,
      };
  }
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
    return { title: "Services", status: "Needs the internet", rows: [], ...open };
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
