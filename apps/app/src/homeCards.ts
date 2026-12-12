// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/calling.md, "Story: See video calling on Home"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"
import { personOf } from "@repo/shared";
import type { HomeServiceCardProps } from "@repo/ui";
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
