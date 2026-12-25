import type { ReminderPlugin } from "../src/accountPlugin.ts";

// spec/app/setup.md, "Story: Read the Google mail and calendar I connected"
export const signedInTablet = (accountId: string, leaseVersion: string) => ({
  status: () => Promise.resolve({ kind: "signedIn" as const, voiceDisclosureScope: "verified-owner", mailLease: { accountId, leaseVersion } }),
  beginSignIn: () => Promise.reject(new Error("Already signed in on this device")),
  cleanupLegacySignIn: () => Promise.reject(new Error("Already signed in on this device")),
  signOut: () => Promise.resolve(),
  addListener: () => Promise.resolve({ remove: () => Promise.resolve() }),
});

export const signedOutTablet = {
  status: () => Promise.resolve({ kind: "signedOut" as const }),
  beginSignIn: () => Promise.resolve(),
  cleanupLegacySignIn: () => Promise.resolve(),
  signOut: () => Promise.resolve(),
  addListener: () => Promise.resolve({ remove: () => Promise.resolve() }),
};

const answered = (value: unknown) => Promise.resolve({ status: 200, body: JSON.stringify(value) });

export function accountAnswer(action: string, reader: { readonly id: string; readonly email: string }, snapshot: unknown, refused = false) {
  if (refused) return Promise.resolve({ status: 401, body: "{}" });
  if (action === "profile") return answered({ success: true, data: reader });
  return answered(action === "plans" ? { plans: [{ key: "plus_monthly" }] } : { data: snapshot });
}

// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"
export type AlarmSchedule = Parameters<NonNullable<ReminderPlugin["syncTabletReminders"]>>[0];

export function alarmReceiver(schedules: AlarmSchedule[], rings = new Set<() => void>()): ReminderPlugin {
  return {
    syncTabletReminders: (input) => { schedules.push(input); return Promise.resolve(); },
    enableManagedReminders: () => Promise.reject(new Error("No Google account")),
    managedDue: () => Promise.resolve({ reminders: [] }),
    openManagedDue: () => Promise.reject(new Error("No appointment")),
    dismissManagedDue: () => Promise.reject(new Error("No appointment")),
    addListener: (event, listener) => {
      if (event === "tabletDue") rings.add(listener);
      return Promise.resolve({ remove: () => { rings.delete(listener); return Promise.resolve(); } });
    },
  };
}

export function googleTabletAccount(options: {
  accountId: string;
  leaseVersion: string;
  email: string;
  connectionId: string;
  connected: () => boolean;
  events?: readonly Record<string, unknown>[];
}) {
  return {
    ...signedInTablet(options.accountId, options.leaseVersion),
    readGoogle: (input: { route: string }) => {
      if (input.route === "status") {
        const active = options.connected();
        return answered({
          accountId: options.accountId, provider: "google", side: "owner", mode: "cloud_managed", configured: true, connected: active,
          identity: active ? { email: options.email } : null, connectionId: active ? options.connectionId : null,
          grantedCapabilities: active ? ["google.gmail.triage", "google.calendar.read"] : [],
        });
      }
      if (input.route === "gmail/triage") return answered({ accountId: options.accountId, messages: [], nextPageToken: null });
      return answered({ accountId: options.accountId, events: options.events ?? [], nextPageToken: null });
    },
  };
}
